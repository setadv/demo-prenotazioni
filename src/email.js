/**
 * Versione HTML delle email, ricavata dal testo semplice (che resta come alternativa).
 * Grafica dal brand book Tavoloqui: Verde Tavolo, Corallo, Menta, Notte; Fraunces e Inter
 * con Georgia e Helvetica come riserva, perché quasi nessun programma di posta carica i font web.
 * Solo tabelle e stili in linea: è l'unico modo per avere lo stesso aspetto in Gmail, Outlook e Apple Mail.
 *
 * Dal testo si riconoscono:
 * - righe «Etichetta: valore» consecutive → riquadro dei dettagli;
 * - righe che iniziano con «- » → elenco (il prezzo dopo due spazi va a destra);
 * - righe che finiscono con un link → pulsante (il primo pieno, gli altri a contorno);
 * - gli altri link nel testo → collegamenti.
 */

const C = {
  verde: "#14523f",
  verdeScuro: "#0d3a2c",
  corallo: "#f06a4b",
  menta: "#eaf3ee",
  notte: "#10231c",
  grigio: "#4a5c54",
  linea: "#c5d6cc",
  fondo: "#f4f8f5",
};
const SERIF = "Fraunces, Georgia, 'Times New Roman', serif";
const SANS = "Inter, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g;

export const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function conLink(testo) {
  let out = "";
  let da = 0;
  for (const m of testo.matchAll(URL_RE)) {
    out += esc(testo.slice(da, m.index));
    out += `<a href="${esc(m[0])}" style="color:${C.verde};text-decoration:underline;word-break:break-all">${esc(m[0])}</a>`;
    da = m.index + m[0].length;
  }
  return out + esc(testo.slice(da));
}

const KV_RE = /^([A-ZÀ-Ýa-zà-ý][^:\n]{0,30}):\s+(\S.*)$/;
const LINK_FINALE_RE = /^(.*?)\s*(https?:\/\/\S+)$/;

/** Divide il testo in blocchi: paragrafi, dettagli, elenchi e pulsanti. */
export function blocchi(testo, { pulsante } = {}) {
  const out = [];
  const aggiungi = (tipo, voce) => {
    const ultimo = out[out.length - 1];
    if (ultimo?.tipo === tipo && tipo !== "pulsante") ultimo.voci.push(voce);
    else out.push({ tipo, voci: [voce] });
  };
  for (const paragrafo of String(testo ?? "").replace(/\r/g, "").split(/\n{2,}/)) {
    for (const riga of paragrafo.split("\n")) {
      const r = riga.trimEnd();
      if (!r.trim()) continue;
      const link = r.match(LINK_FINALE_RE);
      if (link) {
        const prima = link[1].replace(/[:\s]+$/, "").trim();
        const breve = prima && prima.length <= 48 && !/[.!?]/.test(prima);
        if (prima && !breve) aggiungi("testo", `${prima}:`);
        out.push({ tipo: "pulsante", url: link[2], etichetta: breve ? prima : (pulsante ?? "Apri") });
        continue;
      }
      if (/^- /.test(r)) {
        const [voce, prezzo] = r.slice(2).split(/\s{2,}/);
        aggiungi("elenco", { voce, prezzo: prezzo ?? "" });
        continue;
      }
      const kv = r.match(KV_RE);
      if (kv && !/[.!?]$/.test(kv[1])) {
        aggiungi("dettagli", { etichetta: kv[1], valore: kv[2] });
        continue;
      }
      aggiungi("testo", r);
    }
    out.push({ tipo: "fine" });
  }
  // Un solo «Etichetta: valore» isolato si legge meglio come testo normale.
  return out
    .map((b) => (b.tipo === "dettagli" && b.voci.length === 1 ? { tipo: "testo", voci: [`${b.voci[0].etichetta}: ${b.voci[0].valore}`] } : b))
    .filter((b, i, a) => b.tipo !== "fine" || (i > 0 && a[i - 1].tipo === "testo" && a[i + 1]?.tipo === "testo"));
}

function rendiBlocchi(lista) {
  let primo = true;
  let html = "";
  let testo = [];
  const chiudiTesto = () => {
    if (testo.length) html += `<p style="margin:0 0 16px;font:400 16px/1.6 ${SANS};color:${C.notte}">${testo.join("<br>")}</p>`;
    testo = [];
  };
  for (const b of lista) {
    if (b.tipo === "testo") {
      testo.push(...b.voci.map(conLink));
      continue;
    }
    chiudiTesto();
    if (b.tipo === "fine") continue;
    if (b.tipo === "dettagli") {
      const righe = b.voci
        .map(
          (v, i) =>
            `<tr><td style="padding:9px 0;${i ? `border-top:1px solid ${C.linea};` : ""}font:500 13px/1.4 ${SANS};color:${C.grigio};width:38%;vertical-align:top">${esc(v.etichetta)}</td>` +
            `<td style="padding:9px 0 9px 12px;${i ? `border-top:1px solid ${C.linea};` : ""}font:600 15px/1.4 ${SANS};color:${C.notte};vertical-align:top">${conLink(v.valore)}</td></tr>`,
        )
        .join("");
      html += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.menta};border-radius:12px;margin:4px 0 20px"><tr><td style="padding:10px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${righe}</table></td></tr></table>`;
    } else if (b.tipo === "elenco") {
      const righe = b.voci
        .map(
          (v) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.linea};font:400 15px/1.4 ${SANS};color:${C.notte}">${conLink(v.voce)}</td>` +
            `<td align="right" style="padding:8px 0 8px 12px;border-bottom:1px solid ${C.linea};font:600 15px/1.4 ${SANS};color:${C.notte};white-space:nowrap">${esc(v.prezzo)}</td></tr>`,
        )
        .join("");
      html += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${righe}</table>`;
    } else if (b.tipo === "pulsante") {
      const stile = primo
        ? `background:${C.verde};color:#ffffff;border:2px solid ${C.verde}`
        : `background:#ffffff;color:${C.verde};border:2px solid ${C.verde}`;
      html +=
        `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr><td style="border-radius:10px;${primo ? `background:${C.verde}` : ""}">` +
        `<a href="${esc(b.url)}" style="${stile};display:inline-block;padding:13px 26px;border-radius:10px;font:600 15px/1.2 ${SANS};text-decoration:none">${esc(b.etichetta)}</a>` +
        `</td></tr></table>`;
      primo = false;
    }
  }
  chiudiTesto();
  return html;
}

const FIRMATO = { it: "Inviato con", en: "Sent with", de: "Gesendet mit", fr: "Envoyé avec", es: "Enviado con" };

/**
 * Pagina HTML completa.
 * marchio: { tipo: "piattaforma", sito } per le email di tavoloqui;
 *          { tipo: "ristorante", nome, logo, righe: [indirizzo, telefono], sito } per quelle ai clienti di un locale.
 */
export function emailHtml(testo, { oggetto = "", marchio = { tipo: "piattaforma" }, pulsante, lingua = "it", anteprima = "" } = {}) {
  const sito = String(marchio.sito || "https://app.tavoloqui.it").replace(/\/$/, "");
  const ristorante = marchio.tipo === "ristorante";
  const testa = ristorante
    ? marchio.logo
      ? `<img src="${esc(marchio.logo)}" alt="${esc(marchio.nome)}" height="56" style="display:block;height:56px;width:auto;max-width:240px;border:0;margin:0 auto">`
      : `<div style="font:600 26px/1.2 ${SERIF};color:${C.verde};text-align:center;letter-spacing:-.01em">${esc(marchio.nome)}</div>`
    : `<a href="${esc(sito)}" style="text-decoration:none"><img src="${esc(sito)}/marchio/logo-email.png" alt="tavoloqui" width="160" height="35" style="display:block;width:160px;height:auto;border:0"></a>`;
  const piede = ristorante
    ? `<div style="font:600 14px/1.5 ${SANS};color:${C.notte}">${esc(marchio.nome)}</div>` +
      (marchio.righe ?? []).filter(Boolean).map((r) => `<div style="font:400 13px/1.5 ${SANS};color:${C.grigio}">${esc(r)}</div>`).join("") +
      `<div style="margin-top:14px;font:400 12px/1.5 ${SANS};color:${C.grigio}">${FIRMATO[lingua] ?? FIRMATO.it} <a href="https://tavoloqui.it" style="color:${C.verde};font-weight:600;text-decoration:none">tavoloqui</a></div>`
    : `<div style="font:400 13px/1.6 ${SANS};color:${C.grigio}">tavoloqui · prenotazioni, ordini e fidelity per ristoranti</div>` +
      `<div style="font:400 13px/1.6 ${SANS};color:${C.grigio}">Hai domande? Rispondi a questa email.</div>`;
  const corpo = rendiBlocchi(blocchi(testo, { pulsante }));
  const nascosto = esc(anteprima || String(testo).split("\n").find((r) => r.trim()) || "").slice(0, 140);
  return `<!DOCTYPE html>
<html lang="${esc(lingua)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(oggetto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${nascosto}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 8px 20px"${ristorante ? ' align="center"' : ""}>${testa}</td></tr>
<tr><td style="background:#ffffff;border-radius:16px;border:1px solid ${C.linea};border-top:4px solid ${ristorante ? C.verde : C.corallo};padding:32px 32px 16px">${corpo}</td></tr>
<tr><td style="padding:24px 8px 0"${ristorante ? ' align="center"' : ""}>${piede}</td></tr>
</table></td></tr></table></body></html>`;
}
