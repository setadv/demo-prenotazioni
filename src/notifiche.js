import { emailHtml } from "./email.js";
import { linkPubblico } from "./ristoranti.js";
import { LOCALI, dataIn, linguaValida, modelloIn, oggettoEmail, personeIn } from "./lingue.js";
import { base64url, emailValida, giorniDa, hmac, leggiImpostazioni, oraRoma, sha256, spostaData, uguali } from "./util.js";

export const CANALI = ["email", "sms", "whatsapp"];
export const TIPI = ["conferma", "recensione", "sondaggio", "premio", "ordine", "gift"];

/** Token per i link personali (prenotazione, sondaggio, ordine, buono): si ricava dall'id, non va salvato. */
export async function tokenPer(env, prefisso, id) {
  return base64url(await hmac(env.SESSION_SECRET ?? "demo", `${prefisso}:${id}`)).slice(0, 32);
}

export async function tokenPerValido(env, prefisso, id, token) {
  return Boolean(token) && uguali(token, await tokenPer(env, prefisso, id));
}

/** Il link personale del cliente si ricava dall'id: si può rigenerare quando serve senza conservare il token. */
export async function tokenPrenotazione(env, id) {
  return base64url(await hmac(env.SESSION_SECRET ?? "demo", `prenotazione:${id}`)).slice(0, 32);
}

export async function tokenValido(env, id, token, tokenHash) {
  if (!token) return false;
  if (uguali(token, await tokenPrenotazione(env, id))) return true;
  return Boolean(tokenHash) && uguali(await sha256(token), tokenHash);
}

export async function linkPrenotazione(env, origine, id, lingua = "it") {
  const l = lingua && lingua !== "it" ? `&l=${lingua}` : "";
  return linkPubblico(env, "/prenotazione", { origine, frammento: `id=${id}&t=${await tokenPrenotazione(env, id)}${l}` });
}

/** Numero in formato internazionale senza spazi. I cellulari italiani senza prefisso ricevono +39. */
export function numeroInternazionale(tel) {
  const pulito = String(tel ?? "").trim();
  let cifre = pulito.replace(/\D/g, "");
  if (pulito.startsWith("+")) return cifre.length >= 8 ? `+${cifre}` : null;
  if (cifre.startsWith("00")) cifre = cifre.slice(2);
  else if (/^3\d{8,9}$/.test(cifre)) cifre = `39${cifre}`;
  else if (/^0\d{5,10}$/.test(cifre)) cifre = `39${cifre}`;
  return cifre.length >= 10 ? `+${cifre}` : null;
}

const whatsappBase = (env) => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID);

/** Dove arrivano le risposte dei clienti: l'email del ristorante (Impostazioni), altrimenti quella del referente. */
export function emailRistorante(env, imp) {
  return [imp?.email, env.RISTORANTE?.contatto_email].map((e) => String(e ?? "").trim()).find((e) => emailValida(e)) ?? null;
}

const NOMI_OCCASIONE = {
  compleanno: "Compleanno",
  anniversario: "Anniversario",
  romantica: "Cena romantica",
  lavoro: "Pranzo o cena di lavoro",
  famiglia: "In famiglia",
  altro: "Altro",
};

/**
 * Avviso al ristorante per una nuova prenotazione online, all'email del ristorante (Impostazioni).
 * Rispondendo si scrive al cliente. Un errore resta nei log: la prenotazione è già salvata
 * e compare comunque nel pannello.
 */
export async function avvisaRistorante(env, imp, p, origine) {
  const a = emailRistorante(env, imp);
  if (!a || !env.RESEND_API_KEY || !env.EMAIL_MITTENTE) return false;
  const quando = `${dataIn("it", p.data)} alle ${p.ora}`;
  const daConfermare = p.stato === "in_attesa";
  const righe = [
    daConfermare ? "Nuova prenotazione online da confermare." : "Nuova prenotazione online, confermata in automatico.",
    "",
    `Quando: ${quando}`,
    `Persone: ${p.persone}`,
    `Nome: ${p.nome}`,
    `Telefono: ${p.telefono || "–"}`,
    `Email: ${p.email || "–"}`,
    p.occasione ? `Occasione: ${NOMI_OCCASIONE[p.occasione] ?? p.occasione}` : null,
    p.note ? `Richieste: ${p.note}` : null,
    `Codice: ${p.codice}`,
    "",
    daConfermare ? `Confermala dal pannello: ${origine}/admin` : `Apri il pannello: ${origine}/admin`,
    p.email ? "Rispondi a questa email per scrivere al cliente." : null,
  ].filter((r) => r !== null);
  try {
    await inviaEmail(
      env,
      a,
      `${daConfermare ? "Da confermare" : "Nuova prenotazione"}: ${p.nome}, ${quando}, ${personeIn("it", p.persone)}`,
      righe.join("\n"),
      { rispondiA: p.email },
    );
    return true;
  } catch (e) {
    console.error("Avviso al ristorante non inviato", e);
    return false;
  }
}

/**
 * Casella dell'assistenza (EMAIL_RISPONDI_A): riceve le risposte alle email della piattaforma
 * e gli avvisi interni (nuove iscrizioni). SUPERADMIN_EMAIL serve solo per entrare in /piattaforma.
 */
export const emailPiattaforma = (env) => env.EMAIL_RISPONDI_A || null;

export function canaliAttivi(env) {
  return {
    email: Boolean(env.RESEND_API_KEY && env.EMAIL_MITTENTE),
    sms: Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_NUMERO),
    whatsapp: whatsappBase(env) && Boolean(env.WHATSAPP_MODELLO_CONFERMA),
    whatsapp_recensione: whatsappBase(env) && Boolean(env.WHATSAPP_MODELLO_RECENSIONE),
    whatsapp_modelli: Object.fromEntries(Object.entries(MODELLI_WHATSAPP).map(([tipo, chiave]) => [tipo, whatsappBase(env) && Boolean(env[chiave])])),
  };
}

/** Secret con il nome del modello WhatsApp approvato per ogni tipo di messaggio. */
export const MODELLI_WHATSAPP = {
  conferma: "WHATSAPP_MODELLO_CONFERMA",
  recensione: "WHATSAPP_MODELLO_RECENSIONE",
  sondaggio: "WHATSAPP_MODELLO_SONDAGGIO",
  premio: "WHATSAPP_MODELLO_PREMIO",
  ordine: "WHATSAPP_MODELLO_ORDINE",
  gift: "WHATSAPP_MODELLO_GIFT",
};

/** Ordine dei parametri {{1}}, {{2}}, ... di ogni modello WhatsApp. */
export const PARAMETRI_WHATSAPP = {
  conferma: ["nome", "ristorante", "persone", "data", "ora", "codice", "link"],
  recensione: ["nome", "ristorante", "recensione"],
  sondaggio: ["nome", "ristorante", "sondaggio"],
  premio: ["nome", "soglia", "ristorante", "premio", "codice", "scadenza", "link"],
  ordine: ["nome", "codice", "ristorante", "tipo", "data", "ora", "totale", "link"],
  gift: ["destinatario", "mittente", "importo", "ristorante", "codice", "scadenza", "link"],
};

export function formatoEuro(lingua, centesimi) {
  return new Intl.NumberFormat(LOCALI[linguaValida(lingua)], { style: "currency", currency: "EUR" }).format(centesimi / 100);
}

/** Testo di un modello di messaggio nella lingua del cliente, con i valori sostituiti. */
export function testoModello(imp, chiave, lingua, valori) {
  return sostituisci(modelloIn(imp, chiave, lingua), valori);
}

function valoriMessaggio(imp, p, extra = {}) {
  const lingua = p.lingua ?? "it";
  return {
    nome: String(p.nome ?? "").split(" ")[0],
    ristorante: imp.nome,
    persone: personeIn(lingua, p.persone),
    data: dataIn(lingua, p.data),
    ora: p.ora,
    codice: p.codice,
    telefono: imp.telefono,
    indirizzo: imp.indirizzo,
    link: extra.link ?? "",
    recensione: extra.recensione ?? imp.link_recensioni ?? "",
    sondaggio: extra.sondaggio ?? "",
  };
}

const sostituisci = (modello, valori) => modello.replace(/\{(\w+)\}/g, (tutto, k) => (k in valori ? valori[k] : tutto));

/** Testo pronto del messaggio, nella lingua della prenotazione. */
export function componiMessaggio(tipo, imp, p, extra = {}) {
  const chiave = { promemoria: "messaggio_promemoria", recensione: "messaggio_recensione", sondaggio: "messaggio_sondaggio" }[tipo] ?? "messaggio_conferma";
  return sostituisci(modelloIn(imp, chiave, p.lingua), valoriMessaggio(imp, p, extra));
}

/** Codice lingua del modello WhatsApp: quello approvato per la lingua del cliente, altrimenti il primo dell'elenco. */
export function linguaWhatsApp(env, lingua) {
  const approvate = String(env.WHATSAPP_LINGUE ?? "it")
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);
  return approvate.find((l) => l.slice(0, 2).toLowerCase() === lingua) ?? approvate[0] ?? "it";
}

const PULSANTI = {
  promemoria: { it: "Vedi o annulla", en: "View or cancel", de: "Ansehen oder stornieren", fr: "Voir ou annuler", es: "Ver o cancelar" },
  conferma: { it: "Vedi la prenotazione", en: "View your booking", de: "Reservierung ansehen", fr: "Voir la réservation", es: "Ver la reserva" },
  recensione: { it: "Lascia una recensione", en: "Leave a review", de: "Bewertung schreiben", fr: "Laisser un avis", es: "Dejar una reseña" },
  sondaggio: { it: "Rispondi al sondaggio", en: "Take the survey", de: "Zur Umfrage", fr: "Répondre au sondage", es: "Responder a la encuesta" },
  premio: { it: "Vedi il premio", en: "View your reward", de: "Prämie ansehen", fr: "Voir la récompense", es: "Ver el premio" },
  ordine: { it: "Vedi l'ordine", en: "View your order", de: "Bestellung ansehen", fr: "Voir la commande", es: "Ver el pedido" },
  gift: { it: "Apri la gift card", en: "Open the gift card", de: "Gutschein öffnen", fr: "Ouvrir la carte cadeau", es: "Abrir la tarjeta regalo" },
};
const etichettaPulsante = (tipo, lingua) => (PULSANTI[tipo] ?? PULSANTI.conferma)[linguaValida(lingua)];

/** Intestazione e piede delle email ai clienti: nome (o logo) del ristorante, indirizzo e telefono. */
async function marchioRistorante(env, imp) {
  let logo = null;
  try {
    const c = await env.DB.prepare("SELECT 1 FROM media_r WHERE ristorante_id = ? AND chiave = 'logo'").bind(env.RID).first();
    const url = c ? linkPubblico(env, "/api/media/logo", { origine: origineSito(env, imp) }) : "";
    if (url.startsWith("https://")) logo = url;
  } catch {}
  return { tipo: "ristorante", nome: imp.nome, logo, righe: [imp.indirizzo, imp.telefono] };
}

/**
 * Email via Resend. `rispondiA` riceve le risposte del destinatario: per i clienti è l'email
 * del ristorante, per le email della piattaforma EMAIL_RISPONDI_A (assistenza).
 * Oltre al testo semplice parte sempre la versione HTML con la grafica (src/email.js).
 * Un indirizzo non valido si scarta: meglio una risposta senza destinatario che un'email rifiutata.
 */
export async function inviaEmail(env, destinatario, oggetto, testo, { rispondiA, marchio, pulsante, lingua = "it" } = {}) {
  const rispondi = String(rispondiA ?? "").trim();
  const r = await fetch(env.RESEND_ENDPOINT ?? "https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
      "user-agent": "demo-prenotazioni/1.0",
    },
    body: JSON.stringify({
      from: env.EMAIL_MITTENTE,
      to: [destinatario],
      subject: oggetto,
      text: testo,
      html: emailHtml(testo, { oggetto, lingua, pulsante, marchio: marchio ?? { tipo: "piattaforma", sito: env.SITO_URL } }),
      ...(emailValida(rispondi) ? { reply_to: rispondi } : {}),
    }),
  });
  if (!r.ok) {
    // Il motivo di Resend (chiave non valida, mittente non verificato, limite…) va scritto qui in chiaro:
    // nei log di Cloudflare l'errore rilanciato arriva spesso solo come stack, senza il messaggio.
    const motivo = `Email non inviata (${r.status}): ${(await r.text()).slice(0, 300)}`;
    if (r.status === 429 && /quota_exceeded/.test(motivo)) await contaEmail(env, "rifiutate");
    console.error(`Resend: ${motivo} [mittente ${env.EMAIL_MITTENTE}, oggetto "${oggetto}"]`);
    throw new Error(motivo);
  }
  await contaEmail(env, "inviate");
}

/** Limiti di Resend (piano gratuito: 100 al giorno e 3.000 al mese); 0 = nessun limite. Giorni e mesi sono UTC. */
const limitiEmail = (env) => ({ giorno: Number(env.LIMITE_EMAIL_GIORNO ?? 100), mese: Number(env.LIMITE_EMAIL_MESE ?? 3000) });
const SOGLIA_EMAIL = 0.8;

/** Email mandate oggi e nel mese, con i limiti: per il cruscotto della piattaforma. */
export async function statoEmail(env) {
  const oggi = new Date().toISOString().slice(0, 10);
  const r = await env.DB.prepare(
    `SELECT COALESCE(SUM(inviate), 0) AS mese, COALESCE(SUM(rifiutate), 0) AS rifiutate_mese,
       COALESCE(SUM(CASE WHEN giorno = ?1 THEN inviate END), 0) AS oggi, COALESCE(SUM(CASE WHEN giorno = ?1 THEN rifiutate END), 0) AS rifiutate_oggi
     FROM email_contatore WHERE substr(giorno, 1, 7) = ?2`,
  )
    .bind(oggi, oggi.slice(0, 7))
    .first();
  const limiti = limitiEmail(env);
  const vicino = (n, limite) => limite > 0 && n >= limite * SOGLIA_EMAIL;
  return { ...r, limite_giorno: limiti.giorno, limite_mese: limiti.mese, vicino: vicino(r.oggi, limiti.giorno) || vicino(r.mese, limiti.mese) };
}

/**
 * Conta un'email e, all'80% di un limite, avvisa l'assistenza: una volta al giorno per il limite giornaliero,
 * una volta al mese per quello mensile. Il contatore non deve mai bloccare un'email: gli errori restano nei log.
 */
async function contaEmail(env, colonna) {
  try {
    const oggi = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(`INSERT INTO email_contatore (giorno, ${colonna}) VALUES (?, 1) ON CONFLICT (giorno) DO UPDATE SET ${colonna} = ${colonna} + 1`).bind(oggi).run();
    const a = emailPiattaforma(env);
    if (colonna !== "inviate" || !a) return;
    const s = await statoEmail(env);
    if (!s.vicino) return;
    // L'avviso si prenota in un'unica istruzione: due email contemporanee non ne mandano due.
    const prenota = async (sql, ...valori) => Boolean((await env.DB.prepare(sql).bind(...valori).run()).meta.changes);
    const avvisa = (n, limite, periodo) =>
      inviaEmail(
        env,
        a,
        `Limite email vicino: ${n} su ${limite} ${periodo}`,
        [
          `TavoloQui ha mandato ${n} email ${periodo}, su un limite di ${limite}.`,
          "",
          "Raggiunto il limite, conferme, promemoria e avvisi non partono più e non vengono rimandati.",
          "Controlla il consumo e, se serve, passa a un piano superiore: https://resend.com/settings/usage",
        ].join("\n"),
      );
    if (s.limite_giorno > 0 && s.oggi >= s.limite_giorno * SOGLIA_EMAIL
      && (await prenota("UPDATE email_contatore SET avviso_giorno = 1 WHERE giorno = ? AND avviso_giorno = 0", oggi))) await avvisa(s.oggi, s.limite_giorno, "oggi");
    if (s.limite_mese > 0 && s.mese >= s.limite_mese * SOGLIA_EMAIL
      && (await prenota(
        "UPDATE email_contatore SET avviso_mese = 1 WHERE giorno = ?1 AND NOT EXISTS (SELECT 1 FROM email_contatore WHERE substr(giorno, 1, 7) = substr(?1, 1, 7) AND avviso_mese = 1)",
        oggi,
      ))) await avvisa(s.mese, s.limite_mese, "questo mese");
  } catch (e) {
    console.error("Contatore email non aggiornato", e);
  }
}

async function inviaSms(env, numero, testo) {
  const base = env.TWILIO_ENDPOINT ?? "https://api.twilio.com";
  const r = await fetch(`${base}/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: numero, From: env.TWILIO_NUMERO, Body: testo }),
  });
  if (!r.ok) throw new Error(`SMS non inviato (${r.status}): ${(await r.text()).slice(0, 160)}`);
}

/** Messaggio con modello approvato tramite l'API Cloud di WhatsApp (Meta). */
async function inviaWhatsApp(env, { numero, modello, lingua, parametri, testo, prenotazioneId }) {
  const base = env.WHATSAPP_ENDPOINT ?? "https://graph.facebook.com/v23.0";
  const r = await fetch(`${base}/${env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: numero.replace(/^\+/, ""),
      type: "template",
      template: {
        name: modello,
        language: { code: linguaWhatsApp(env, lingua) },
        components: [{ type: "body", parameters: parametri.map((t) => ({ type: "text", text: String(t) })) }],
      },
    }),
  });
  const risposta = await r.text();
  if (!r.ok) throw new Error(`WhatsApp non inviato (${r.status}): ${risposta.slice(0, 160)}`);
  let id = null;
  try {
    id = JSON.parse(risposta).messages?.[0]?.id ?? null;
  } catch {}
  if (id) {
    const adesso = new Date().toISOString();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO whatsapp_messaggi (id, direzione, numero, testo, stato, prenotazione_id, creato_il, aggiornato_il, ristorante_id)
       VALUES (?, 'out', ?, ?, 'accettato', ?, ?, ?, ?)`,
    )
      .bind(id, numero, testo.slice(0, 1000), prenotazioneId, adesso, adesso, env.RID)
      .run();
  }
}

async function registra(env, id, canale, esito, dettaglio = "", tipo = "conferma") {
  await env.DB.prepare("INSERT INTO notifiche (prenotazione_id, canale, esito, dettaglio, creata_il, tipo, ristorante_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, canale, esito, dettaglio.slice(0, 300), new Date().toISOString(), tipo, env.RID)
    .run();
}

/**
 * Consegna un messaggio sul canale scelto dal cliente, poi prova gli altri canali automatici.
 * Chi preferisce WhatsApp non riceve SMS a pagamento al suo posto; se WhatsApp non è
 * automatico il messaggio resta da inviare con un clic dal pannello.
 * I messaggi che non sono una conferma (dopo la visita, premi, buoni) non usano l'SMS se il cliente non l'ha scelto.
 * `rif` è l'id dell'oggetto a cui si riferisce (prenotazione, ordine, premio, gift card).
 */
export async function consegna(env, imp, { rif, tipo, registro = tipo, canale, telefono, email, lingua = "it", valori, testo }) {
  const attivi = canaliAttivi(env);
  const numero = numeroInternazionale(telefono);
  const possibili = {
    whatsapp: attivi.whatsapp_modelli[tipo] && numero,
    email: attivi.email && email,
    sms: attivi.sms && numero,
  };
  let ordine;
  if (canale === "whatsapp") ordine = possibili.whatsapp ? ["whatsapp", "email"] : [];
  else ordine = [canale, "email", "sms"];
  if (!["conferma", "ordine"].includes(tipo)) ordine = ordine.filter((c) => c !== "sms" || canale === "sms");
  ordine = ordine.filter((c, i, a) => a.indexOf(c) === i && possibili[c]);

  for (const c of ordine) {
    try {
      if (c === "email") {
        await inviaEmail(env, email, oggettoEmail(tipo, lingua, imp.nome), testo, {
          rispondiA: emailRistorante(env, imp),
          lingua,
          marchio: await marchioRistorante(env, imp),
          pulsante: etichettaPulsante(tipo, lingua),
        });
      }
      else if (c === "sms") await inviaSms(env, numero, testo);
      else {
        await inviaWhatsApp(env, {
          numero,
          modello: env[MODELLI_WHATSAPP[tipo]],
          lingua,
          parametri: PARAMETRI_WHATSAPP[tipo].map((k) => valori[k] ?? ""),
          testo,
          prenotazioneId: rif,
        });
      }
      await registra(env, rif, c, "inviata", c === "email" ? email : numero, registro);
      return true;
    } catch (e) {
      await registra(env, rif, c, "errore", e.message, registro);
    }
  }
  await registra(env, rif, canale, "da_inviare", ordine.length ? "Invio automatico non riuscito" : "Invio automatico non configurato per questo canale", registro);
  return false;
}

async function invia(env, imp, p, tipo, extra, registro = tipo) {
  return consegna(env, imp, {
    rif: p.id,
    tipo,
    registro,
    canale: p.canale,
    telefono: p.telefono,
    email: p.email,
    lingua: p.lingua ?? "it",
    valori: valoriMessaggio(imp, p, extra),
    testo: componiMessaggio(tipo, imp, p, extra),
  });
}

export async function inviaConferma(env, imp, p, origine) {
  try {
    const gia = await env.DB.prepare(
      "SELECT 1 FROM notifiche WHERE prenotazione_id = ? AND tipo = 'conferma' AND esito IN ('inviata', 'manuale') LIMIT 1",
    )
      .bind(p.id)
      .first();
    if (gia) return;
    await invia(env, imp, p, "conferma", { link: await linkPrenotazione(env, origine, p.id, p.lingua) });
  } catch (e) {
    console.error("Notifica non registrata", e);
  }
}

/** Indirizzo pubblico del sito, per i link nei messaggi che partono dal Cron Trigger. */
export function origineSito(env, imp) {
  if (env.DOMINIO_BASE && env.SLUG) return `https://${env.SLUG}.${env.DOMINIO_BASE}`;
  return env.SITO_URL?.replace(/\/$/, "") || imp.url_sito || null;
}

/** Sondaggio dopo la visita (se attivo): a fine sondaggio il link per la recensione compare a tutti, qualunque voto abbiano dato. */
export async function messaggioSondaggio(env, imp, p, origine) {
  if (!imp.sondaggio_attivo || !origine) return null;
  const l = p.lingua && p.lingua !== "it" ? `&l=${p.lingua}` : "";
  const sondaggio = linkPubblico(env, "/sondaggio", { origine, frammento: `id=${p.id}&t=${await tokenPer(env, "sondaggio", p.id)}${l}` });
  return { tipo: "sondaggio", extra: { sondaggio }, testo: componiMessaggio("sondaggio", imp, p, { sondaggio }) };
}

/** Richiesta di recensione: parte solo se il ristorante ha inserito il link per le recensioni. */
export function messaggioRecensione(imp, p) {
  if (!imp.link_recensioni) return null;
  return { tipo: "recensione", extra: {}, testo: componiMessaggio("recensione", imp, p) };
}

/** Prenota l'invio in un'unica istruzione: due esecuzioni contemporanee non mandano due messaggi. */
async function prenotaInvio(env, p, registro) {
  const presa = await env.DB.prepare(
    `INSERT INTO notifiche (prenotazione_id, canale, esito, dettaglio, creata_il, tipo, ristorante_id)
     SELECT ?1, ?2, 'da_inviare', 'In preparazione', ?3, ?5, ?4
     WHERE NOT EXISTS (SELECT 1 FROM notifiche WHERE prenotazione_id = ?1 AND tipo = ?5)`,
  )
    .bind(p.id, p.canale, new Date().toISOString(), env.RID, registro)
    .run();
  return Boolean(presa.meta.changes);
}

/**
 * Messaggi dopo la visita ai clienti arrivati, una sola volta ciascuno:
 * - la richiesta di recensione, N ore dopo che il cliente è stato segnato Arrivato (predefinito 3);
 * - il sondaggio, se attivo, N ore dopo la fine del pasto.
 * Gira ogni 15 minuti (Cron Trigger) e quando il gestore apre l'agenda.
 * Tutti ricevono lo stesso link: Google vieta di filtrare chi è invitato a recensire.
 */
export async function elaboraRecensioni(env, origineRichiesta = null) {
  try {
    const imp = await leggiImpostazioni(env);
    const origine = origineRichiesta ?? origineSito(env, imp);
    const recensione = Boolean(imp.link_recensioni);
    const sondaggio = Boolean(imp.sondaggio_attivo && origine);
    if (!imp.recensioni_automatiche || !(recensione || sondaggio)) return 0;
    const adesso = oraRoma();
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.codice, p.data, p.ora, p.inizio_min, p.durata, p.persone, p.nome, p.telefono, p.email, p.canale, p.lingua, p.arrivata_il,
         EXISTS (SELECT 1 FROM notifiche n WHERE n.prenotazione_id = p.id AND n.tipo = 'recensione') AS ha_recensione,
         EXISTS (SELECT 1 FROM notifiche n WHERE n.prenotazione_id = p.id AND n.tipo = 'sondaggio') AS ha_sondaggio
       FROM prenotazioni_v2 p
       WHERE p.ristorante_id = ? AND p.stato = 'arrivata' AND p.data BETWEEN ? AND ? AND (p.telefono <> '' OR p.email <> '')
       ORDER BY p.data, p.inizio_min LIMIT 50`,
    )
      .bind(env.RID, spostaData(adesso.data, -2), adesso.data)
      .all();
    let inviate = 0;
    for (const p of results) {
      const dallaFine = giorniDa(p.data, adesso.data) * 1440 + adesso.minuti - (p.inizio_min + p.durata);
      // Se l'arrivo è stato segnato dopo la fine del pasto (registrazione a posteriori), si conta dalla fine del pasto.
      const dallArrivo = p.arrivata_il ? Math.max((Date.now() - Date.parse(p.arrivata_il)) / 60000, dallaFine) : dallaFine;
      if (recensione && !p.ha_recensione && dallArrivo >= imp.recensione_dopo_arrivo_ore * 60 && (await prenotaInvio(env, p, "recensione"))) {
        const m = messaggioRecensione(imp, p);
        if (await invia(env, imp, p, m.tipo, m.extra, "recensione")) inviate += 1;
      }
      // Le visite segnate prima di questa versione (senza ora di arrivo) avevano un solo messaggio: non se ne manda un secondo.
      const vecchia = !p.arrivata_il && p.ha_recensione;
      if (sondaggio && !p.ha_sondaggio && !vecchia && dallaFine >= imp.recensione_dopo_ore * 60 && (await prenotaInvio(env, p, "sondaggio"))) {
        const m = await messaggioSondaggio(env, imp, p, origine);
        if (await invia(env, imp, p, m.tipo, m.extra, "sondaggio")) inviate += 1;
      }
    }
    return inviate;
  } catch (e) {
    console.error("Messaggi dopo la visita non elaborati", e);
    return 0;
  }
}

/**
 * Promemoria via email il giorno prima, con il link per annullare: solo prenotazioni confermate di clienti con l'email.
 * Parte tra le 10 e le 21 (ora di Roma). Chi ha prenotato oggi per domani ha appena ricevuto la conferma: niente promemoria.
 * Una volta sola; se però la prenotazione viene spostata a un altro giorno, il promemoria riparte per la nuova data.
 * Gira ogni 15 minuti (Cron Trigger).
 */
export async function elaboraPromemoria(env, quando = new Date()) {
  try {
    if (!canaliAttivi(env).email) return 0;
    const adesso = oraRoma(quando);
    if (adesso.minuti < 10 * 60 || adesso.minuti >= 21 * 60) return 0;
    const imp = await leggiImpostazioni(env);
    const origine = origineSito(env, imp);
    if (!imp.promemoria_automatici || !origine) return 0;
    const recente = new Date(quando.getTime() - 36 * 3600000).toISOString();
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.codice, p.data, p.ora, p.persone, p.nome, p.email, p.lingua, p.creata_il
       FROM prenotazioni_v2 p
       WHERE p.ristorante_id = ?1 AND p.stato = 'confermata' AND p.data = ?2 AND p.email <> ''
         AND NOT EXISTS (SELECT 1 FROM notifiche n WHERE n.prenotazione_id = p.id AND n.tipo = 'promemoria' AND n.creata_il > ?3)
       ORDER BY p.inizio_min`,
    )
      .bind(env.RID, spostaData(adesso.data, 1), recente)
      .all();
    let inviati = 0;
    for (const p of results.filter((r) => oraRoma(new Date(r.creata_il)).data !== adesso.data).slice(0, 30)) {
      // Si prenota l'invio in un'unica istruzione: due esecuzioni contemporanee non mandano due promemoria.
      const presa = await env.DB.prepare(
        `INSERT INTO notifiche (prenotazione_id, canale, esito, dettaglio, creata_il, tipo, ristorante_id)
         SELECT ?1, 'email', 'da_inviare', 'In preparazione', ?2, 'promemoria', ?3
         WHERE NOT EXISTS (SELECT 1 FROM notifiche WHERE prenotazione_id = ?1 AND tipo = 'promemoria' AND creata_il > ?4)`,
      )
        .bind(p.id, new Date().toISOString(), env.RID, recente)
        .run();
      if (!presa.meta.changes) continue;
      const link = await linkPrenotazione(env, origine, p.id, p.lingua);
      if (await invia(env, imp, { ...p, canale: "email", telefono: "" }, "promemoria", { link })) inviati += 1;
    }
    return inviati;
  } catch (e) {
    console.error("Promemoria non elaborati", e);
    return 0;
  }
}

export async function registraInvioManuale(env, id, canale, tipo = "conferma") {
  await registra(env, id, canale, "manuale", "Inviato dal gestore", tipo);
}
