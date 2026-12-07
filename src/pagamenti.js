import { hmac, uguali } from "./util.js";

/** Versione dell'API Stripe usata in tutte le chiamate (fissata, così un cambio di Stripe non cambia il comportamento). */
export const VERSIONE_STRIPE = "2026-11-18.endive";
export const baseStripe = (env) => env.STRIPE_ENDPOINT ?? "https://api.stripe.com";

/** Stripe Connect configurato sulla piattaforma (chiave e segreto del webhook unico). */
export const connectDisponibile = (env) => Boolean(env.STRIPE_PIATTAFORMA_KEY && env.STRIPE_PIATTAFORMA_WEBHOOK_SECRET);

/** Il ristorante ha collegato il suo account Stripe e Stripe ha attivato i pagamenti con carta. */
const connectPronto = (env) => connectDisponibile(env) && Boolean(env.RISTORANTE?.stripe_account_id && env.RISTORANTE?.stripe_pagamenti);

/** Chiavi del ristorante (sistema precedente a Connect): restano valide finché tutti i ristoranti non sono collegati. */
const chiaviProprie = (env) => Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);

/** Pagamenti online attivi: account collegato con Connect, oppure chiavi proprie del ristorante. */
export const stripeAttivo = (env) => connectPronto(env) || chiaviProprie(env);

const LINGUE_STRIPE = { it: "it", en: "en", de: "de", fr: "fr", es: "es" };

/**
 * Crea una sessione di pagamento e restituisce l'indirizzo della pagina Stripe.
 * Con Connect è un addebito diretto sull'account del ristorante (header Stripe-Account): il cliente paga il ristorante.
 * `metadati.tipo` e `metadati.id` tornano nel webhook e dicono cosa è stato pagato.
 */
export async function creaPagamento(env, { descrizione, importo, email, lingua, successo, annullato, metadati }) {
  const connect = connectPronto(env);
  const campi = new URLSearchParams({
    mode: "payment",
    success_url: successo,
    cancel_url: annullato,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(importo),
    "line_items[0][price_data][product_data][name]": descrizione.slice(0, 120),
    locale: LINGUE_STRIPE[lingua] ?? "auto",
    // La sessione scade dopo 30 minuti: l'orario o il buono non restano bloccati a lungo.
    expires_at: String(Math.floor(Date.now() / 1000) + 30 * 60),
  });
  if (email) campi.set("customer_email", email);
  for (const [k, v] of Object.entries(metadati)) campi.set(`metadata[${k}]`, String(v));
  const r = await fetch(`${baseStripe(env)}/v1/checkout/sessions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${connect ? env.STRIPE_PIATTAFORMA_KEY : env.STRIPE_SECRET_KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": VERSIONE_STRIPE,
      // Ogni ordine o gift card ha una sola sessione: se la richiesta viene ripetuta, Stripe restituisce la stessa.
      "idempotency-key": `checkout-${metadati.tipo}-${metadati.id}`,
      ...(connect ? { "stripe-account": env.RISTORANTE.stripe_account_id } : {}),
    },
    body: campi,
  });
  const dati = await r.json().catch(() => ({}));
  if (!r.ok || !dati.url) throw new Error(`Pagamento non creato (${r.status}): ${dati.error?.message ?? ""}`.slice(0, 200));
  return { id: dati.id, url: dati.url };
}

const esadecimale = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Verifica la firma di un evento Stripe (header Stripe-Signature) con il segreto dell'endpoint.
 * Restituisce l'evento, oppure null se la firma non è valida o è più vecchia di 5 minuti.
 */
export async function verificaEvento(corpo, intestazione, segreto) {
  if (!segreto) return null;
  const testa = intestazione ?? "";
  const parti = Object.fromEntries(testa.split(",").map((p) => p.split("=")).filter((p) => p.length === 2));
  const momento = Number(parti.t);
  if (!momento || Math.abs(Date.now() / 1000 - momento) > 300 || !parti.v1) return null;
  const attesa = esadecimale(await hmac(segreto, `${parti.t}.${corpo}`));
  const firme = testa.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!firme.some((f) => uguali(f, attesa))) return null;
  try {
    return JSON.parse(corpo);
  } catch {
    return null;
  }
}

/** Evento del webhook di un ristorante con chiavi proprie (sistema precedente a Connect). */
export async function eventoStripe(request, env) {
  return verificaEvento(await request.text(), request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET);
}
