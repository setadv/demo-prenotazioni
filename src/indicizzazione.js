import { moduliDi, operativo, ristorantePerSlug, ristoranteRichiesta, sottodominioRistorante } from "./ristoranti.js";
import { leggiImpostazioni } from "./util.js";

/**
 * Cosa può comparire su Google.
 *
 * La regola di base è "noindex": public/_headers la mette su tutte le pagine e ogni file HTML ha il suo meta robots.
 * Qui si toglie solo alle pagine autorizzate, quindi una pagina nuova resta fuori da Google finché non la si aggiunge:
 * i link personali (prenotazioni, ordini, buoni, sondaggi), il pannello e le anteprime non sono mai indicizzabili.
 */
const PAGINE_RISTORANTE = new Set(["/", "/menu", "/ordina", "/regalo"]);
const PAGINE_PIATTAFORMA = new Set(["/registrati"]);

const taglia = (t, max) => {
  const pulito = String(t ?? "").replace(/\s+/g, " ").trim();
  return pulito.length <= max ? pulito : `${pulito.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
};
const xml = (t) => String(t).replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
const attributo = xml;

const hostPiattaforma = (env) => (env.DOMINIO_BASE ? `app.${String(env.DOMINIO_BASE).toLowerCase()}` : null);
const suPiattaforma = (url, env) => Boolean(env.DOMINIO_BASE) && url.hostname.toLowerCase() === hostPiattaforma(env);
const baseRistorante = (env, r) => `https://${r.slug}.${env.DOMINIO_BASE}`;

/** Il ristorante può comparire su Google: abbonato (non in prova), email confermata, non la demo, e non ha scelto di restare fuori. */
export function visibileSuGoogle(r, imp) {
  return Boolean(r) && r.id !== "demo" && r.stato === "attivo" && operativo(r) && !r.email_da_confermare && Boolean(imp.visibile_google);
}

/** Pagine del ristorante che hanno davvero un contenuto: senza piatti niente menù, senza modulo niente asporto o gift card. */
async function pagineConContenuto(env, r, imp) {
  const pagine = ["/"];
  if (await env.DB.prepare("SELECT 1 FROM menu_piatti WHERE ristorante_id = ? LIMIT 1").bind(r.id).first()) pagine.push("/menu");
  if (imp.ordini_attivi && (imp.asporto_attivo || imp.consegna_attiva)) pagine.push("/ordina");
  if (imp.gift_attive) pagine.push("/regalo");
  return pagine;
}

const impostazioniDi = (env, r) => leggiImpostazioni({ ...env, RID: r.id, RISTORANTE: r, MODULI: moduliDi(r) });

function testiPagina(percorso, imp) {
  const dove = imp.indirizzo ? `${imp.nome}, ${imp.indirizzo}` : imp.nome;
  // I titoli sono quelli che le pagine mettono poi da sole in italiano (public/lingue.js).
  if (percorso === "/menu") return { titolo: `${imp.nome}, menù`, descrizione: taglia(`Il menù di ${dove}. Consulta i piatti e prenota un tavolo online.`, 160) };
  if (percorso === "/ordina") return { titolo: `${imp.nome}, ordina`, descrizione: taglia(`Ordina online da ${dove}.`, 160) };
  if (percorso === "/regalo") return { titolo: `${imp.nome}, regala una gift card`, descrizione: taglia(`Regala una gift card di ${dove}.`, 160) };
  return {
    titolo: `${imp.nome}, prenota un tavolo`,
    descrizione: taglia(`Prenota un tavolo online da ${dove}. ${imp.descrizione}`, 160),
  };
}

/**
 * Dati strutturati della pagina principale. Gli orari non ci sono di proposito: nel database c'è l'ultimo orario
 * prenotabile, non quello di chiusura, e Google mostrerebbe un orario sbagliato.
 */
function datiStrutturati(env, r, imp, pagine) {
  const base = baseRistorante(env, r);
  const dati = { "@context": "https://schema.org", "@type": "Restaurant", name: imp.nome, url: `${base}/`, acceptsReservations: `${base}/` };
  if (imp.indirizzo) dati.address = imp.indirizzo;
  if (imp.telefono) dati.telephone = imp.telefono;
  if (imp.descrizione) dati.description = imp.descrizione;
  if (imp.prezzo_medio) dati.priceRange = `circa ${imp.prezzo_medio} € a persona`;
  if (pagine.includes("/menu")) dati.hasMenu = `${base}/menu`;
  // "<" va protetto: un nome con "</script>" chiuderebbe il blocco.
  return JSON.stringify(dati).replaceAll("<", "\\u003c");
}

/** La pagina cambia con i dati del ristorante, non solo con il file: niente 304 basati sull'ETag del file. */
function senzaCondizioni(request) {
  const headers = new Headers(request.headers);
  headers.delete("if-none-match");
  headers.delete("if-modified-since");
  return new Request(request, { headers });
}

function copia(risposta, status = risposta.status) {
  const nuova = new Response(risposta.body, { status, headers: risposta.headers });
  nuova.headers.delete("etag");
  nuova.headers.delete("last-modified");
  nuova.headers.set("cache-control", "private, no-cache");
  return nuova;
}

const paginaHtml = (risposta) => risposta.status === 200 && (risposta.headers.get("content-type") ?? "").includes("text/html");

/** Toglie il noindex: va tolto sia dall'intestazione sia dal meta, perché a Google ne basta uno. */
function rendiIndicizzabile(risposta, riscrittore, canonico) {
  risposta.headers.delete("x-robots-tag");
  return riscrittore
    .on('meta[name="robots"]', { element: (e) => { e.remove(); } })
    .on("head", { element: (e) => { e.append(`<link rel="canonical" href="${attributo(canonico)}">\n`, { html: true }); } });
}

/**
 * Serve una pagina pubblica con nome, indirizzo e descrizione del ristorante già nell'HTML, e senza noindex se è autorizzata.
 * Restituisce null per tutto il resto, che viene servito com'è (quindi con il noindex).
 */
export async function servePagina(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;

  if (PAGINE_PIATTAFORMA.has(url.pathname) && suPiattaforma(url, env)) {
    const originale = await env.ASSETS.fetch(senzaCondizioni(request));
    if (!paginaHtml(originale)) return originale;
    const risposta = copia(originale);
    return rendiIndicizzabile(risposta, new HTMLRewriter(), `https://${hostPiattaforma(env)}${url.pathname}`).transform(risposta);
  }

  if (!PAGINE_RISTORANTE.has(url.pathname)) return null;
  const sotto = sottodominioRistorante(url, env);
  const originale = await env.ASSETS.fetch(senzaCondizioni(request));
  if (!paginaHtml(originale)) return originale;

  let r;
  let imp;
  let pagine = [];
  try {
    r = sotto ? await ristorantePerSlug(env, sotto) : await ristoranteRichiesta(request, url, env);
    if (!r || r.stato === "disattivato") return copia(originale);
    imp = await impostazioniDi(env, r);
    // Solo sul sottodominio del ristorante: app.tavoloqui.it/?r=… e le anteprime sarebbero copie della stessa pagina.
    if (sotto && visibileSuGoogle(r, imp)) pagine = await pagineConContenuto(env, r, imp);
  } catch (e) {
    console.error(e);
    // Database non raggiungibile: la pagina si apre lo stesso, ma con 503 Google riprova invece di leggere il noindex.
    const risposta = copia(originale, sotto ? 503 : 200);
    if (sotto) risposta.headers.set("retry-after", "600");
    return risposta;
  }

  const risposta = copia(originale);
  const { titolo, descrizione } = testiPagina(url.pathname, imp);
  const testo = (valore) => ({ element: (e) => { if (valore) e.setInnerContent(valore); } });
  const teste = [
    `<meta name="description" content="${attributo(descrizione)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${attributo(titolo)}">`,
    `<meta property="og:description" content="${attributo(descrizione)}">`,
  ];
  let riscrittore = new HTMLRewriter()
    .on("title", testo(titolo))
    .on('meta[name="description"]', { element: (e) => { e.remove(); } });
  if (url.pathname === "/" || url.pathname === "/menu") riscrittore = riscrittore.on("h1#nome-ristorante", testo(imp.nome));
  if (url.pathname === "/") riscrittore = riscrittore.on("p#indirizzo", testo(imp.indirizzo)).on("p#descrizione", testo(imp.descrizione));
  if (pagine.includes(url.pathname)) {
    const canonico = `${baseRistorante(env, r)}${url.pathname}`;
    teste.push(`<meta property="og:url" content="${attributo(canonico)}">`);
    if (url.pathname === "/") teste.push(`<script type="application/ld+json">${datiStrutturati(env, r, imp, pagine)}</script>`);
    riscrittore = rendiIndicizzabile(risposta, riscrittore, canonico);
  }
  return riscrittore.on("head", { element: (e) => { e.append(`${teste.join("\n")}\n`, { html: true }); } }).transform(risposta);
}

function rispostaSitemap(indirizzi) {
  const voci = indirizzi.map((i) => `  <url><loc>${xml(i)}</loc></url>\n`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${voci}</urlset>\n`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" },
  });
}

/**
 * /robots.txt e /sitemap.xml. Il robots.txt non blocca nulla di proposito: se Google non può aprire una pagina
 * non ne vede nemmeno il noindex. Ogni ristorante visibile ha la sua sitemap; quella di app.tavoloqui.it contiene solo
 * la pagina di iscrizione: è pubblica, e non deve diventare l'elenco dei clienti.
 */
export async function serveRobotsSitemap(request, env, url) {
  if (url.pathname !== "/robots.txt" && url.pathname !== "/sitemap.xml") return null;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const piattaforma = suPiattaforma(url, env);
  const sotto = sottodominioRistorante(url, env);
  if (!piattaforma && !sotto) return null;

  if (url.pathname === "/robots.txt") {
    const host = url.hostname.toLowerCase();
    return new Response(`User-agent: *\nAllow: /\n\nSitemap: https://${host}/sitemap.xml\n`, {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
    });
  }
  if (piattaforma) return rispostaSitemap([...PAGINE_PIATTAFORMA].map((p) => `https://${hostPiattaforma(env)}${p}`));
  const r = await ristorantePerSlug(env, sotto);
  const imp = r && (await impostazioniDi(env, r));
  if (!r || !visibileSuGoogle(r, imp)) return new Response("Non trovato", { status: 404, headers: { "x-robots-tag": "noindex" } });
  return rispostaSitemap((await pagineConContenuto(env, r, imp)).map((p) => `${baseRistorante(env, r)}${p}`));
}
