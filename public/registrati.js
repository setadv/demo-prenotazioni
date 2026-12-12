const $ = (id) => document.getElementById(id);
let piano = new URLSearchParams(location.search).get("piano") || "pro";

function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo != null) e.textContent = testo;
  return e;
}

function link(href, testo) {
  const a = el("a", null, testo);
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}

/** Centesimi in euro: 900 → "9 €", 1450 → "14,50 €". */
function euro(centesimi) {
  return `${(centesimi / 100).toLocaleString("it-IT", { minimumFractionDigits: centesimi % 100 ? 2 : 0 })} €`;
}

function disegnaPiani(piani) {
  if (!piani[piano]) piano = "base";
  const box = $("piani");
  box.replaceChildren(
    ...Object.entries(piani).map(([k, p]) => {
      const b = el("button", "piano");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(k === piano));
      b.append(el("span", "nome-piano", p.nome));
      if (p.prezzo) {
        const prezzo = el("span", "prezzo-piano");
        prezzo.append(el("strong", null, `${euro(p.prezzo)} al mese`));
        if (p.annuale) prezzo.append(el("span", "annuale-piano", `oppure ${euro(p.annuale)} all'anno: 2 mesi gratis`));
        b.append(prezzo);
      }
      const lista = el("ul", "funzioni-piano");
      for (const f of ["Prenotazioni, menù e QR, CRM, recensioni", ...p.moduli]) lista.append(el("li", null, f));
      b.append(lista);
      b.addEventListener("click", () => {
        piano = k;
        disegnaPiani(piani);
      });
      return b;
    }),
  );
}

async function avvia() {
  const info = await fetch("/api/registrati").then((r) => r.json());
  if (!info.aperte) {
    $("modulo").hidden = true;
    $("chiuse").hidden = false;
    return;
  }
  document.querySelectorAll(".giorni-prova").forEach((e) => (e.textContent = String(info.giorni_prova)));
  disegnaPiani(info.piani);
  if (info.termini || info.privacy) {
    const t = $("testo-consenso");
    t.replaceChildren(info.termini ? "Accetto " : "");
    if (info.termini) t.append(link(info.termini, "le condizioni del servizio"));
    if (info.termini && info.accordo) t.append(", compreso ", link(info.accordo, "l'accordo sul trattamento dei dati dei miei clienti"));
    if (info.privacy) t.append(info.termini ? `${info.accordo ? "," : ""} e dichiaro di aver letto ` : "Dichiaro di aver letto ", link(info.privacy, "l'informativa privacy"));
    t.append(".");
  }
}

/** Cosa non va in un campo, in parole semplici; null se è a posto. */
function problemaCampo(input) {
  const v = input.validity;
  const valore = input.value.trim();
  switch (input.name) {
    case "nome_locale":
      return valore.length < 2 ? "Nome del ristorante: scrivilo (almeno 2 caratteri)." : null;
    case "nome":
      return valore.length < 2 ? "Il tuo nome e cognome: scrivilo (almeno 2 caratteri)." : null;
    case "email":
      if (!valore) return "Email: scrivila, ti serve per entrare nel pannello.";
      return v.typeMismatch ? `Email: «${valore}» non sembra un indirizzo valido (es. nome@ristorante.it).` : null;
    case "password": {
      if (!input.value) return "Password: scegline una di almeno 10 caratteri.";
      const mancano = 10 - input.value.length;
      return mancano > 0 ? `Password: è troppo corta, aggiungi ancora ${mancano} ${mancano === 1 ? "carattere" : "caratteri"} (almeno 10).` : null;
    }
    case "consenso":
      return input.checked ? null : "Accetta le condizioni del servizio per continuare.";
    default:
      return v.valid ? null : `${input.closest("label")?.firstChild?.textContent.replace("*", "").trim() || "Un campo"}: controlla il valore.`;
  }
}

/** Elenca i campi da sistemare, li evidenzia e porta il cursore sul primo. Restituisce true se è tutto a posto. */
function controllaModulo(modulo) {
  const errore = $("errore");
  const campi = [...modulo.querySelectorAll("input[name]:not([name=sito])")];
  const problemi = [];
  for (const input of campi) {
    const p = problemaCampo(input);
    input.toggleAttribute("aria-invalid", Boolean(p));
    if (p) problemi.push({ input, testo: p });
  }
  if (!problemi.length) return true;
  const lista = el("ul");
  for (const p of problemi) lista.append(el("li", null, p.testo));
  errore.replaceChildren(el("strong", null, problemi.length === 1 ? "Da sistemare prima di continuare:" : `Da sistemare prima di continuare (${problemi.length}):`), lista);
  errore.hidden = false;
  problemi[0].input.focus();
  return false;
}

$("modulo").addEventListener("input", (e) => {
  // Il campo smette di essere rosso appena viene corretto.
  if (e.target.hasAttribute("aria-invalid") && !problemaCampo(e.target)) e.target.removeAttribute("aria-invalid");
});

$("modulo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errore = $("errore");
  errore.hidden = true;
  const d = new FormData(e.target);
  const corpo = Object.fromEntries(d);
  corpo.consenso = d.get("consenso") === "on";
  corpo.piano = piano;
  if (!controllaModulo(e.target)) return;
  const bottone = $("invia");
  bottone.disabled = true;
  bottone.textContent = "Creo il tuo ristorante…";
  try {
    const r = await fetch("/api/registrati", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
    const dati = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(dati.errore || "Iscrizione non riuscita. Riprova.");
    // Conversione per Google Analytics, solo se il visitatore ha accettato i cookie di statistica.
    await window.tqEvento?.("sign_up", { method: "prova_gratuita", piano });
    location.href = "/admin#impostazioni";
  } catch (err) {
    errore.textContent = err.message;
    errore.hidden = false;
    bottone.disabled = false;
    bottone.textContent = "Crea il mio account gratis";
  }
});

avvia().catch(() => {});
