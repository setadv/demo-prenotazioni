import { VERSIONE_STRIPE, baseStripe, connectDisponibile } from "./pagamenti.js";
import { eventoAbbonamento } from "./abbonamenti.js";
import { eventoPagamento } from "./ordini.js";
import { contesto, registra } from "./ristoranti.js";
import { ErroreRichiesta, json, leggiImpostazioni } from "./util.js";

/**
 * Stripe Connect: ogni ristorante ha un account Stripe collegato alla piattaforma (Accounts v2).
 * Dashboard Express, commissioni Stripe addebitate al ristorante, saldi negativi a carico di Stripe;
 * i clienti pagano il ristorante con addebiti diretti (vedi creaPagamento).
 */

async function stripeV2(env, metodo, percorso, { corpo, idempotenza } = {}) {
  const r = await fetch(`${baseStripe(env)}${percorso}`, {
    method: metodo,
    headers: {
      authorization: `Bearer ${env.STRIPE_PIATTAFORMA_KEY}`,
      "stripe-version": VERSIONE_STRIPE,
      ...(corpo ? { "content-type": "application/json" } : {}),
      ...(idempotenza ? { "idempotency-key": idempotenza } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dati = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error(`Stripe ${metodo} ${percorso}: ${r.status} ${dati.error?.message ?? ""}`);
    throw new ErroreRichiesta("Stripe non ha risposto come previsto. Riprova tra poco.", 502);
  }
  return dati;
}

/** Stato leggibile dell'account: pagamenti con carta, accrediti sul conto, informazioni ancora da dare. */
function riassunto(account) {
  const capacita = account.configuration?.merchant?.capabilities ?? {};
  return {
    pagamenti: capacita.card_payments?.status === "active",
    accrediti: capacita.stripe_balance?.payouts?.status === "active",
    da_completare: (account.requirements?.entries ?? []).filter((e) => e.awaiting_action_from === "user").length,
  };
}

/** Legge l'account da Stripe e salva nel database se i pagamenti sono attivi. */
async function aggiornaStato(env, r) {
  const account = await stripeV2(env, "GET", `/v2/core/accounts/${r.stripe_account_id}?include=configuration.merchant&include=requirements`);
  const stato = riassunto(account);
  await env.DB.prepare("UPDATE ristoranti SET stripe_pagamenti = ?, stripe_verificato_il = ? WHERE id = ?")
    .bind(stato.pagamenti ? 1 : 0, new Date().toISOString(), r.id)
    .run();
  return stato;
}

const nonDisponibile = () => new ErroreRichiesta("I pagamenti online con Stripe non sono ancora disponibili sulla piattaforma. Contatta l'assistenza.", 409);

/** GET /api/admin/stripe — stato del collegamento, letto da Stripe ogni volta che si apre la pagina. */
export async function statoStripe(env) {
  const r = env.RISTORANTE;
  if (!connectDisponibile(env)) return json({ disponibile: false, collegato: false });
  if (!r.stripe_account_id) return json({ disponibile: true, collegato: false });
  return json({ disponibile: true, collegato: true, ...(await aggiornaStato(env, r)) });
}

/**
 * POST /api/admin/stripe/collega — crea l'account collegato (una volta sola) e restituisce il link
 * alla procedura di Stripe, dove il titolare inserisce i dati dell'attività e il conto per gli accrediti.
 */
export async function collegaStripe(env, { origine, email, autore }) {
  if (!connectDisponibile(env)) throw nonDisponibile();
  const r = env.RISTORANTE;
  let accountId = r.stripe_account_id;
  if (!accountId) {
    const imp = await leggiImpostazioni(env);
    const account = await stripeV2(env, "POST", "/v2/core/accounts", {
      // Un doppio clic non crea due account: Stripe riconosce la stessa richiesta.
      idempotenza: `account-${r.id}`,
      corpo: {
        display_name: String(imp.nome || r.nome).slice(0, 100),
        ...(email || r.contatto_email ? { contact_email: email || r.contatto_email } : {}),
        dashboard: "express",
        identity: { country: "it" },
        configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
        defaults: { currency: "eur", locales: ["it-IT"], responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
        metadata: { ristorante_id: r.id, slug: r.slug },
      },
    });
    accountId = account.id;
    // Solo se nessun altro l'ha già salvato nel frattempo.
    await env.DB.prepare("UPDATE ristoranti SET stripe_account_id = ?, stripe_pagamenti = 0 WHERE id = ? AND stripe_account_id IS NULL").bind(accountId, r.id).run();
    const salvato = await env.DB.prepare("SELECT stripe_account_id FROM ristoranti WHERE id = ?").bind(r.id).first();
    accountId = salvato.stripe_account_id;
    await registra(env, { ristorante: r.id, autore, azione: "stripe_collegato", dettaglio: `Account Stripe ${accountId}` });
  }
  const link = await stripeV2(env, "POST", "/v2/core/account_links", {
    corpo: {
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          return_url: `${origine}/admin?stripe=fatto#account`,
          // Se il link è scaduto o già usato, il pannello ne chiede uno nuovo (con la sessione del titolare).
          refresh_url: `${origine}/admin?stripe=rinnova#account`,
        },
      },
    },
  });
  return json({ url: link.url });
}

/** POST /api/admin/stripe/dashboard — link monouso alla dashboard Stripe del ristorante (incassi, rimborsi, accrediti). */
export async function dashboardStripe(env, { origine }) {
  if (!connectDisponibile(env)) throw nonDisponibile();
  const r = env.RISTORANTE;
  if (!r.stripe_account_id) throw new ErroreRichiesta("Collega prima il tuo account Stripe.", 409);
  const link = await stripeV2(env, "POST", "/v2/core/account_links", {
    corpo: {
      account: r.stripe_account_id,
      use_case: { type: "account_dashboard", account_dashboard: { refresh_url: `${origine}/admin#account` } },
    },
  });
  return json({ url: link.url });
}

/**
 * Evento del webhook unico della piattaforma, già verificato. `evento.account` indica il ristorante:
 * i pagamenti passano alla logica di ordini e gift card, gli aggiornamenti dell'account rinfrescano lo stato.
 * Senza `evento.account` l'evento è dell'account della piattaforma: riguarda gli abbonamenti dei ristoranti.
 */
export async function eventoPiattaforma(env, evento, origine) {
  if (!evento.account) return eventoAbbonamento(env, evento);
  const r = await env.DB.prepare("SELECT * FROM ristoranti WHERE stripe_account_id = ?").bind(evento.account).first();
  if (!r) return json({ ricevuto: true, ignorato: "account" });
  const c = await contesto(env, r, origine);
  if (evento.type === "account.updated") {
    await aggiornaStato(c, r);
    return json({ ricevuto: true });
  }
  return eventoPagamento(c, evento, origine);
}
