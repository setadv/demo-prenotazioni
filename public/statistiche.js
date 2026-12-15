// Google Analytics 4 con consenso: niente si carica finché il visitatore non accetta.
// Usato sulla vetrina (www.tavoloqui.it, copia in vetrina/statistiche.js) e su /registrati.
// La scelta vale per tutto tavoloqui.it (cookie sul dominio principale) e dura 6 mesi.
// Finché GA_ID resta il segnaposto lo script non fa nulla: niente banner, niente Google.
const GA_ID = "G-NB4KK8XD4C";

// Versione del testo mostrato: si salva con la scelta e la data, così si sa a cosa è stato dato il consenso.
const VERSIONE = 2;
// Si alza (a VERSIONE) solo se cambiano le condizioni, per esempio un nuovo servizio: allora la scelta va richiesta a tutti.
const VERSIONE_MINIMA = 1;

const attivo = /^G-[A-Z0-9]{6,}$/.test(GA_ID) && GA_ID !== "G-XXXXXXXXXX";
const COOKIE = "tq_consenso";
const SEI_MESI = 60 * 60 * 24 * 182;
const dominio = location.hostname.endsWith("tavoloqui.it") ? "; Domain=tavoloqui.it" : "";

/** Scelta salvata: "si", "no" o null. Il formato è si.v2.2026-12-15; "si" e "no" da soli sono della versione 1. */
function scelta() {
  const m = document.cookie.match(/(?:^|;\s*)tq_consenso=(si|no)(?:\.v(\d+)\.[\d-]+)?(?:;|$)/);
  return m && Number(m[2] ?? 1) >= VERSIONE_MINIMA ? m[1] : null;
}

function salva(valore) {
  const giorno = new Date().toISOString().slice(0, 10);
  document.cookie = `${COOKIE}=${valore}.v${VERSIONE}.${giorno}; Path=/; Max-Age=${SEI_MESI}; SameSite=Lax; Secure${dominio}`;
}

/** Toglie i cookie di Google Analytics (_ga, _ga_XXXX) quando il consenso viene ritirato. */
function cancellaCookieGa() {
  for (const c of document.cookie.split(/;\s*/)) {
    const nome = c.split("=")[0];
    if (!nome.startsWith("_ga")) continue;
    for (const d of ["", "; Domain=tavoloqui.it", `; Domain=${location.hostname}`]) {
      document.cookie = `${nome}=; Path=/; Max-Age=0${d}`;
    }
  }
}

let caricato = false;
function caricaGa() {
  if (caricato) return;
  caricato = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", GA_ID);
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(s);
}

function applica(valore) {
  const prima = scelta();
  salva(valore);
  if (valore === "si") caricaGa();
  else if (prima === "si" || caricato) {
    // Prima si spegne GA, altrimenti riscrive i suoi cookie appena cancellati.
    window[`ga-disable-${GA_ID}`] = true;
    if (caricato) gtag("consent", "update", { analytics_storage: "denied" });
    cancellaCookieGa();
    location.reload();
  }
}

/**
 * Banner secondo il modello del Garante (linee guida 10 giugno 2021): X che lascia solo i cookie tecnici, Accetta e
 * Rifiuta dello stesso peso, scelta per categoria spenta di base. Si riapre dal link "Preferenze cookie" (`daLink`):
 * in quel caso la X chiude senza cambiare la scelta già fatta.
 */
function mostraBanner(daLink = false) {
  document.getElementById("tq-banner")?.remove();
  const attuale = scelta();
  const privacy = location.hostname.startsWith("app.") ? "/privacy#cookie" : "https://app.tavoloqui.it/privacy#cookie";
  const chiusura = attuale
    ? `Ora la statistica è <strong>${attuale === "si" ? "attiva" : "spenta"}</strong>. Se chiudi con la X la scelta non cambia.`
    : "Se chiudi con la X o rifiuti, continui a navigare con i soli cookie tecnici.";
  const banner = document.createElement("div");
  banner.id = "tq-banner";
  banner.className = "tq-banner";
  banner.tabIndex = -1;
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-labelledby", "tq-titolo");
  banner.innerHTML = `
    <button type="button" class="tq-chiudi" data-azione="chiudi" aria-label="${attuale ? "Chiudi senza cambiare la scelta" : "Chiudi e continua con i soli cookie tecnici"}">×</button>
    <p class="tq-titolo" id="tq-titolo">Cookie su tavoloqui</p>
    <p>Usiamo cookie tecnici, necessari al funzionamento del sito. Solo se accetti, usiamo anche Google Analytics per contare visite e pagine viste in forma aggregata. ${chiusura} Puoi cambiare idea quando vuoi da «Preferenze cookie». <a href="${privacy}">Informativa completa</a></p>
    <div class="tq-scelte" id="tq-scelte" ${daLink ? "" : "hidden"}>
      <label><input type="checkbox" checked disabled><span><strong>Tecnici</strong> (sempre attivi). Accesso, ristorante scelto e questa preferenza.</span></label>
      <label><input type="checkbox" name="statistica" ${attuale === "si" ? "checked" : ""}><span><strong>Statistica</strong>. Google Analytics 4, di Google Ireland Ltd. Cookie _ga e _ga_*, durata massima 2 anni.</span></label>
    </div>
    <div class="tq-banner-azioni">
      <button type="button" data-azione="${daLink ? "salva" : "personalizza"}" ${daLink ? "" : 'aria-expanded="false" aria-controls="tq-scelte"'}>${daLink ? "Salva scelte" : "Personalizza"}</button>
      <button type="button" data-azione="no">Rifiuta</button>
      <button type="button" data-azione="si">Accetta</button>
    </div>`;
  banner.addEventListener("click", (e) => {
    const bottone = e.target.closest("button[data-azione]");
    if (!bottone) return;
    const { azione } = bottone.dataset;
    if (azione === "personalizza") {
      banner.querySelector("#tq-scelte").hidden = false;
      bottone.dataset.azione = "salva";
      bottone.textContent = "Salva scelte";
      bottone.removeAttribute("aria-expanded");
      bottone.removeAttribute("aria-controls");
      banner.querySelector("[name=statistica]").focus();
      return;
    }
    const valore = azione === "salva" ? (banner.querySelector("[name=statistica]").checked ? "si" : "no") : azione === "chiudi" ? (attuale ? null : "no") : azione;
    banner.remove();
    if (valore) applica(valore);
  });
  document.body.append(banner);
  if (daLink) banner.focus();
}

/** Evento verso GA (es. sign_up): non fa nulla senza consenso; si risolve quando è partito o dopo 1 secondo. */
export function evento(nome, parametri = {}) {
  if (!caricato || typeof window.gtag !== "function") return Promise.resolve();
  return new Promise((fatto) => {
    const timer = setTimeout(fatto, 1000);
    gtag("event", nome, { ...parametri, transport_type: "beacon", event_callback: () => { clearTimeout(timer); fatto(); } });
  });
}
window.tqEvento = evento;

if (attivo) {
  const s = scelta();
  if (s === "si") caricaGa();
  else {
    cancellaCookieGa(); // senza consenso: via eventuali _ga rimasti da prima
    if (s === null) mostraBanner();
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-preferenze-cookie]")) return;
    e.preventDefault();
    mostraBanner(true);
  });
} else {
  for (const el of document.querySelectorAll("[data-preferenze-cookie]")) el.hidden = true;
}
