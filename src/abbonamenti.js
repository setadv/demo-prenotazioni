import { VERSIONE_STRIPE, baseStripe, connectDisponibile } from "./pagamenti.js";
import { PIANI } from "./predefiniti.js";
import { registra } from "./ristoranti.js";
import { ErroreRichiesta, json, leggiImpostazioni, leggiJson, sha256 } from "./util.js";

/**
 * Abbonamenti dei ristoranti a TavoloQui con Stripe Billing, sull'account della piattaforma.
 * Regime forfettario: i prezzi di PIANI sono finali, senza IVA (niente Stripe Tax). Stripe incassa e basta:
 * la fattura elettronica (SDI) la emette SetADV con Fatture in Cloud.
 * Lo stato dell'abbonamento arriva dal webhook e aggiorna stato, piano, moduli, prova_fino e pagato_fino.
 */

const CICLI = { mese: "month", anno: "year" };
const chiavePrezzo = (piano, ciclo) => `tavoloqui_${piano}_${ciclo}`;
const importo = (piano, ciclo) => (ciclo === "anno" ? PIANI[piano].annuale : PIANI[piano].prezzo);
const giornoRoma = (secondi) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(secondi * 1000));

/** Chiamata all'API v1 di Stripe con la chiave della piattaforma (corpo form-encoded). */
async function stripe(env, metodo, percorso, campi, { idempotenza, tollera = [] } = {}) {
  const r = await fetch(`${baseStripe(env)}${percorso}`, {
    method: metodo,
    headers: {
      authorization: `Bearer ${env.STRIPE_PIATTAFORMA_KEY}`,
      "stripe-version": VERSIONE_STRIPE,
      ...(campi ? { "content-type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotenza ? { "idempotency-key": idempotenza } : {}),
    },
    body: campi ? new URLSearchParams(campi) : undefined,
  });
  const dati = await r.json().catch(() => ({}));
  if (!r.ok && !tollera.includes(dati.error?.code)) {
    console.error(`Stripe ${metodo} ${percorso}: ${r.status} ${dati.error?.message ?? ""}`);
    throw new ErroreRichiesta("Stripe non ha risposto come previsto. Riprova tra poco.", 502);
  }
  return dati;
}

/**
 * Prezzi Stripe dei piani, trovati per lookup_key (tavoloqui_<piano>_<mese|anno>).
 * Se mancano, o se l'importo in PIANI è cambiato, li crea: il nuovo prezzo prende la lookup_key,
 * i vecchi abbonati restano al prezzo che avevano.
 */
async function prezziPiani(env) {
  const chiavi = Object.keys(PIANI).flatMap((p) => Object.keys(CICLI).map((c) => chiavePrezzo(p, c)));
  const q = new URLSearchParams({ active: "true", limit: "100" });
  for (const k of chiavi) q.append("lookup_keys[]", k);
  const trovati = Object.fromEntries((await stripe(env, "GET", `/v1/prices?${q}`)).data.map((p) => [p.lookup_key, p]));
  const prezzi = {};
  for (const [piano, info] of Object.entries(PIANI)) {
    for (const [ciclo, intervallo] of Object.entries(CICLI)) {
      const k = chiavePrezzo(piano, ciclo);
      if (trovati[k]?.unit_amount === importo(piano, ciclo)) {
        prezzi[k] = trovati[k].id;
        continue;
      }
      const prodotto = `tavoloqui_${piano}`;
      await stripe(env, "POST", "/v1/products", { id: prodotto, name: `TavoloQui ${info.nome}`, "metadata[piano]": piano }, { tollera: ["resource_already_exists"] });
      const nuovo = await stripe(
        env,
        "POST",
        "/v1/prices",
        {
          product: prodotto,
          currency: "eur",
          unit_amount: String(importo(piano, ciclo)),
          "recurring[interval]": intervallo,
          lookup_key: k,
          transfer_lookup_key: "true",
          "metadata[piano]": piano,
          "metadata[ciclo]": ciclo,
        },
        { idempotenza: `prezzo-${k}-${importo(piano, ciclo)}` },
      );
      prezzi[k] = nuovo.id;
    }
  }
  return prezzi;
}

/**
 * Configurazione del portale clienti di Stripe: cambio carta, cambio piano, disdetta a fine periodo, storico pagamenti.
 * Una sola, riconosciuta da metadata[tavoloqui]; si aggiorna se cambiano i prezzi.
 */
async function configurazionePortale(env, prezzi) {
  const firma = Object.values(prezzi).sort().join(",");
  const campi = {
    "business_profile[headline]": "TavoloQui: gestisci il tuo abbonamento",
    "features[payment_method_update][enabled]": "true",
    "features[invoice_history][enabled]": "true",
    "features[subscription_cancel][enabled]": "true",
    "features[subscription_cancel][mode]": "at_period_end",
    "features[subscription_update][enabled]": "true",
    "features[subscription_update][default_allowed_updates][0]": "price",
    "features[subscription_update][proration_behavior]": "create_prorations",
    "metadata[tavoloqui]": "1",
    "metadata[prezzi]": firma.slice(0, 500),
  };
  Object.keys(PIANI).forEach((piano, i) => {
    campi[`features[subscription_update][products][${i}][product]`] = `tavoloqui_${piano}`;
    Object.keys(CICLI).forEach((ciclo, j) => {
      campi[`features[subscription_update][products][${i}][prices][${j}]`] = prezzi[chiavePrezzo(piano, ciclo)];
    });
  });
  const elenco = await stripe(env, "GET", "/v1/billing_portal/configurations?active=true&limit=100");
  const esistente = elenco.data.find((c) => c.metadata?.tavoloqui === "1");
  if (esistente?.metadata?.prezzi === campi["metadata[prezzi]"]) return esistente.id;
  const conf = await stripe(env, "POST", esistente ? `/v1/billing_portal/configurations/${esistente.id}` : "/v1/billing_portal/configurations", campi);
  return conf.id;
}

const nonDisponibile = () => new ErroreRichiesta("I pagamenti dell'abbonamento non sono ancora attivi. Contatta l'assistenza.", 409);

/** Abbonamento ancora in corso (anche in prova o con un pagamento da recuperare): non se ne crea un altro. */
const inCorso = (stato) => ["trialing", "active", "past_due", "unpaid", "incomplete", "paused"].includes(stato);

/**
 * Riporta nel database lo stato di un abbonamento letto da Stripe.
 * - in prova: stato "prova" fino alla fine della prova;
 * - attivo: stato "attivo", pagato fino alla fine del periodo;
 * - pagamento non riuscito (past_due): nulla cambia, la scadenza passa e la piattaforma la segnala;
 * - terminato: il ristorante viene sospeso con un motivo che rimanda alla pagina Account.
 * Una sospensione decisa dalla piattaforma per altri motivi e un account disattivato non vengono toccati.
 */
const MOTIVO_TERMINATO = "Abbonamento terminato: riattivalo dalla pagina Account.";

async function sincronizza(env, abbonamento, { autore = "Stripe" } = {}) {
  const id = abbonamento.metadata?.ristorante_id;
  const r = id
    ? await env.DB.prepare("SELECT * FROM ristoranti WHERE id = ?").bind(id).first()
    : await env.DB.prepare("SELECT * FROM ristoranti WHERE stripe_cliente_id = ?").bind(abbonamento.customer).first();
  if (!r) return null;
  // Un abbonamento vecchio che termina non deve sospendere chi ne ha già uno nuovo.
  if (r.stripe_abbonamento_id && r.stripe_abbonamento_id !== abbonamento.id && inCorso(r.abbonamento_stato) && !inCorso(abbonamento.status)) return r;

  const voce = abbonamento.items?.data?.[0] ?? {};
  const [, piano, ciclo] = String(voce.price?.lookup_key ?? "").match(/^tavoloqui_([a-z]+)_(mese|anno)$/) ?? [];
  const fine = voce.current_period_end ?? abbonamento.current_period_end;
  const cambi = {
    stripe_abbonamento_id: abbonamento.id,
    stripe_cliente_id: abbonamento.customer,
    abbonamento_stato: abbonamento.status,
  };
  if (PIANI[piano] && inCorso(abbonamento.status)) {
    Object.assign(cambi, {
      piano,
      abbonamento_ciclo: ciclo,
      moduli: PIANI[piano].moduli.join(","),
      prezzo_mensile: ciclo === "anno" ? Math.round(PIANI[piano].annuale / 12) : PIANI[piano].prezzo,
    });
  }
  const modificabile = r.stato !== "disattivato" && (r.stato !== "sospeso" || r.motivo_sospensione === MOTIVO_TERMINATO);
  if (modificabile) {
    if (abbonamento.status === "trialing" && abbonamento.trial_end) {
      Object.assign(cambi, { stato: "prova", prova_fino: giornoRoma(abbonamento.trial_end), motivo_sospensione: "" });
    } else if (abbonamento.status === "active") {
      Object.assign(cambi, { stato: "attivo", motivo_sospensione: "", ...(fine ? { pagato_fino: giornoRoma(fine) } : {}) });
    } else if (["canceled", "unpaid", "incomplete_expired"].includes(abbonamento.status) && r.stato !== "sospeso") {
      Object.assign(cambi, { stato: "sospeso", motivo_sospensione: MOTIVO_TERMINATO });
    }
  }
  const campi = Object.keys(cambi);
  await env.DB.prepare(`UPDATE ristoranti SET ${campi.map((c) => `${c} = ?`).join(", ")}, aggiornato_il = ? WHERE id = ?`)
    .bind(...campi.map((c) => cambi[c]), new Date().toISOString(), r.id)
    .run();
  if (cambi.stato && cambi.stato !== r.stato) {
    await registra(env, { ristorante: r.id, autore, azione: `abbonamento_${abbonamento.status}`, dettaglio: `${r.nome}: ${r.stato} → ${cambi.stato}` });
  }
  return { ...r, ...cambi };
}

/** GET /api/admin/abbonamento — piano, stato e prezzi; se c'è un abbonamento lo rilegge da Stripe. */
export async function statoAbbonamento(env) {
  let r = env.RISTORANTE;
  const piani = Object.fromEntries(Object.entries(PIANI).map(([k, p]) => [k, { nome: p.nome, mese: p.prezzo, anno: p.annuale }]));
  if (!connectDisponibile(env)) return json({ disponibile: false, piani });
  let disdetta = null;
  if (r.stripe_abbonamento_id) {
    const abbonamento = await stripe(env, "GET", `/v1/subscriptions/${r.stripe_abbonamento_id}`);
    r = (await sincronizza(env, abbonamento)) ?? r;
    if (abbonamento.cancel_at_period_end || abbonamento.cancel_at) disdetta = giornoRoma(abbonamento.cancel_at ?? (abbonamento.items?.data?.[0]?.current_period_end ?? 0));
  }
  return json({
    disponibile: true,
    piani,
    piano: r.piano,
    ciclo: r.abbonamento_ciclo || null,
    stato: r.abbonamento_stato || null,
    in_corso: inCorso(r.abbonamento_stato),
    prova_fino: r.prova_fino,
    pagato_fino: r.pagato_fino,
    disdetta,
  });
}

/** Fine della prova in corso (secondi), se mancano almeno 2 giorni: Stripe non accetta una prova più corta. */
function fineProva(r) {
  if (r.stato !== "prova" || !r.prova_fino) return null;
  const fine = Math.floor(Date.parse(`${r.prova_fino}T21:00:00Z`) / 1000);
  return fine - Date.now() / 1000 > 2 * 86400 + 600 ? fine : null;
}

/**
 * POST /api/admin/abbonamento/attiva — pagina di Stripe per inserire la carta e attivare il piano scelto.
 * Se il ristorante è in prova, il primo addebito parte alla fine della prova (nessuna prova in più).
 */
export async function attivaAbbonamento(request, env, { origine, autore }) {
  if (!connectDisponibile(env)) throw nonDisponibile();
  const corpo = await leggiJson(request);
  const piano = PIANI[corpo.piano] ? corpo.piano : null;
  const ciclo = CICLI[corpo.ciclo] ? corpo.ciclo : null;
  if (!piano || !ciclo) throw new ErroreRichiesta("Scegli il piano e se pagare ogni mese o ogni anno.");
  let r = env.RISTORANTE;
  if (r.stato === "disattivato") throw new ErroreRichiesta("Questo account è disattivato. Contatta l'assistenza.", 403);
  if (inCorso(r.abbonamento_stato)) throw new ErroreRichiesta("Hai già un abbonamento: per cambiarlo usa «Gestisci abbonamento».", 409);

  const prezzi = await prezziPiani(env);
  let cliente = r.stripe_cliente_id;
  if (!cliente) {
    const imp = await leggiImpostazioni(env);
    const nuovo = await stripe(
      env,
      "POST",
      "/v1/customers",
      {
        name: String(r.ragione_sociale || imp.nome || r.nome).slice(0, 200),
        ...(r.contatto_email ? { email: r.contatto_email } : {}),
        "preferred_locales[0]": "it",
        "metadata[ristorante_id]": r.id,
        "metadata[slug]": r.slug,
      },
      { idempotenza: `cliente-${r.id}` },
    );
    await env.DB.prepare("UPDATE ristoranti SET stripe_cliente_id = ? WHERE id = ? AND stripe_cliente_id IS NULL").bind(nuovo.id, r.id).run();
    cliente = (await env.DB.prepare("SELECT stripe_cliente_id FROM ristoranti WHERE id = ?").bind(r.id).first()).stripe_cliente_id;
  }

  const prova = fineProva(r);
  const campi = {
    mode: "subscription",
    customer: cliente,
    client_reference_id: r.id,
    "line_items[0][price]": prezzi[chiavePrezzo(piano, ciclo)],
    "line_items[0][quantity]": "1",
    "subscription_data[metadata][ristorante_id]": r.id,
    success_url: `${origine}/admin?abbonamento=fatto#account`,
    cancel_url: `${origine}/admin#account`,
    locale: "it",
    payment_method_collection: "always",
    // Il venditore è SetADV, che fattura da sé (forfettario, Fatture in Cloud): niente Managed Payments di Stripe,
    // che farebbe di Stripe il venditore e chiederebbe i codici fiscali dei prodotti.
    "managed_payments[enabled]": "false",
    ...(prova ? { "subscription_data[trial_end]": String(prova) } : {}),
  };
  const sessione = await stripe(env, "POST", "/v1/checkout/sessions", campi, {
    // Un doppio clic nello stesso minuto restituisce la stessa pagina; parametri diversi danno una chiave diversa.
    idempotenza: `abbonamento-${r.id}-${(await sha256(`${JSON.stringify(campi)}|${Math.floor(Date.now() / 60000)}`)).slice(0, 32)}`,
  });
  await registra(env, { ristorante: r.id, autore, azione: "abbonamento_checkout", dettaglio: `Piano ${PIANI[piano].nome}, ${ciclo === "anno" ? "annuale" : "mensile"}` });
  return json({ url: sessione.url });
}

/** POST /api/admin/abbonamento/portale — portale Stripe per carta, cambio piano, disdetta e ricevute. */
export async function portaleAbbonamento(env, { origine }) {
  if (!connectDisponibile(env)) throw nonDisponibile();
  const r = env.RISTORANTE;
  if (!r.stripe_cliente_id) throw new ErroreRichiesta("Attiva prima l'abbonamento.", 409);
  const configurazione = await configurazionePortale(env, await prezziPiani(env));
  const sessione = await stripe(env, "POST", "/v1/billing_portal/sessions", {
    customer: r.stripe_cliente_id,
    configuration: configurazione,
    return_url: `${origine}/admin#account`,
    locale: "it",
  });
  return json({ url: sessione.url });
}

/**
 * Ferma subito ogni addebito al ristorante: chiude le pagine di pagamento ancora aperte (che potrebbero creare un
 * abbonamento più tardi) e annulla tutti gli abbonamenti in corso del suo cliente Stripe, senza rimborsi.
 * Si cercano per cliente e non per l'id salvato: così si trovano anche quelli di cui non è arrivato il webhook.
 * Se Stripe non risponde lancia un errore: chi chiama non deve proseguire.
 */
export async function fermaAbbonamenti(env, r) {
  if (!r.stripe_cliente_id) return 0;
  if (!connectDisponibile(env)) {
    if (!inCorso(r.abbonamento_stato)) return 0;
    throw new ErroreRichiesta("Il ristorante ha un abbonamento Stripe, ma Stripe non è configurato: annullalo prima dalla Dashboard di Stripe.", 409);
  }
  const q = (stato) => new URLSearchParams({ customer: r.stripe_cliente_id, status: stato, limit: "100" });
  // Un cliente che Stripe non conosce più (cancellato a mano) non può avere addebiti.
  const tollera = ["resource_missing"];
  const pagine = await stripe(env, "GET", `/v1/checkout/sessions?${q("open")}`, null, { tollera });
  for (const s of pagine.data ?? []) await stripe(env, "POST", `/v1/checkout/sessions/${s.id}/expire`);
  const abbonamenti = ((await stripe(env, "GET", `/v1/subscriptions?${q("all")}`, null, { tollera })).data ?? []).filter((a) => inCorso(a.status));
  for (const a of abbonamenti) await sincronizza(env, await stripe(env, "DELETE", `/v1/subscriptions/${a.id}`));
  return abbonamenti.length;
}

/**
 * Evento del webhook della piattaforma senza account collegato: riguarda gli abbonamenti.
 * L'abbonamento si rilegge sempre da Stripe, così l'ordine di arrivo degli eventi non conta.
 */
export async function eventoAbbonamento(env, evento) {
  const o = evento.data?.object ?? {};
  let id = null;
  if (evento.type?.startsWith("customer.subscription.")) id = o.id;
  else if (evento.type === "checkout.session.completed" && o.mode === "subscription") id = o.subscription;
  else if (evento.type?.startsWith("invoice.")) id = o.parent?.subscription_details?.subscription ?? o.subscription;
  if (!id) return json({ ricevuto: true });
  const r = await sincronizza(env, await stripe(env, "GET", `/v1/subscriptions/${id}`));
  return json({ ricevuto: true, ...(r ? {} : { ignorato: "ristorante" }) });
}
