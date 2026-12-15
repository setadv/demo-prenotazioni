// Google Analytics 4 con consenso: niente si carica finché il visitatore non accetta.
// Usato sulla vetrina (www.tavoloqui.it, copia in vetrina/statistiche.js) e su /registrati.
// La scelta vale per tutto tavoloqui.it (cookie sul dominio principale) e dura 6 mesi.
// Finché GA_ID resta il segnaposto lo script non fa nulla: niente banner, niente Google.
const GA_ID = "G-NB4KK8XD4C";

const attivo = /^G-[A-Z0-9]{6,}$/.test(GA_ID) && GA_ID !== "G-XXXXXXXXXX";
const COOKIE = "tq_consenso";
const SEI_MESI = 60 * 60 * 24 * 182;
const dominio = location.hostname.endsWith("tavoloqui.it") ? "; Domain=tavoloqui.it" : "";

function scelta() {
  const m = document.cookie.match(/(?:^|;\s*)tq_consenso=(si|no)/);
  return m ? m[1] : null;
}

function salva(valore) {
  document.cookie = `${COOKIE}=${valore}; Path=/; Max-Age=${SEI_MESI}; SameSite=Lax; Secure${dominio}`;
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

/** Banner con Accetta e Rifiuta dello stesso peso; si riapre dal link "Preferenze cookie". */
function mostraBanner() {
  if (document.getElementById("tq-banner")) return;
  const privacy = location.hostname.startsWith("app.") ? "/privacy#cookie" : "https://app.tavoloqui.it/privacy#cookie";
  const banner = document.createElement("div");
  banner.id = "tq-banner";
  banner.className = "tq-banner";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-label", "Cookie di statistica");
  banner.innerHTML = `
    <p>Usiamo Google Analytics per capire, in forma aggregata, come viene usato il sito. Lo attiviamo solo se accetti. <a href="${privacy}">Informativa</a></p>
    <div class="tq-banner-azioni">
      <button type="button" data-scelta="no">Rifiuta</button>
      <button type="button" data-scelta="si">Accetta</button>
    </div>`;
  banner.addEventListener("click", (e) => {
    const valore = e.target.closest("button")?.dataset.scelta;
    if (!valore) return;
    const prima = scelta();
    salva(valore);
    banner.remove();
    if (valore === "si") caricaGa();
    else if (prima === "si" || caricato) {
      // Prima si spegne GA, altrimenti riscrive i suoi cookie appena cancellati.
      window[`ga-disable-${GA_ID}`] = true;
      if (caricato) gtag("consent", "update", { analytics_storage: "denied" });
      cancellaCookieGa();
      location.reload();
    }
  });
  document.body.append(banner);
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
  else if (s === null) mostraBanner();
  else cancellaCookieGa(); // consenso negato: via eventuali _ga rimasti da prima
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-preferenze-cookie]")) return;
    e.preventDefault();
    mostraBanner();
  });
} else {
  for (const el of document.querySelectorAll("[data-preferenze-cookie]")) el.hidden = true;
}
