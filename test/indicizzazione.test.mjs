import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

// Server separato da api.test.mjs: qui serve DOMINIO_BASE, che cambia gli indirizzi dei ristoranti.
const PORTA = 8796;
const stato = mkdtempSync(join(tmpdir(), "demo-google-"));
const WRANGLER_JS = "node_modules/wrangler/bin/wrangler.js";
const COMUNI = ["--config", "wrangler.test.jsonc", "--persist-to", stato];
const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
let server;

/** Richiesta con l'host indicato: fetch non permette di cambiare l'intestazione Host. */
function apri(host, percorso, { method = "GET", headers = {} } = {}) {
  return new Promise((ok, ko) => {
    const r = request({ host: "127.0.0.1", port: PORTA, path: percorso, method, headers: { host, ...headers } }, (res) => {
      let testo = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (testo += c));
      res.on("end", () => ok({ status: res.statusCode, headers: res.headers, testo }));
    });
    r.on("error", ko);
    r.end();
  });
}

const META = /<meta name="robots" content="noindex">/;
async function esclusa(host, percorso) {
  const r = await apri(host, percorso);
  assert.equal(r.headers["x-robots-tag"], "noindex", `${host}${percorso}: intestazione`);
  assert.match(r.testo, META, `${host}${percorso}: meta`);
  assert.doesNotMatch(r.testo, /rel="canonical"/, `${host}${percorso}: canonical`);
  return r;
}
async function indicizzabile(host, percorso, canonico = `https://${host}${percorso}`) {
  const r = await apri(host, percorso);
  assert.equal(r.status, 200, `${host}${percorso}`);
  assert.equal(r.headers["x-robots-tag"], undefined, `${host}${percorso}: intestazione`);
  assert.doesNotMatch(r.testo, META, `${host}${percorso}: meta`);
  assert.ok(r.testo.includes(`<link rel="canonical" href="${canonico}">`), `${host}${percorso}: canonical`);
  assert.match(r.headers["content-security-policy"], /default-src 'self'/);
  return r;
}

before(async () => {
  execFileSync(process.execPath, [WRANGLER_JS, "d1", "migrations", "apply", "DB", "--local", ...COMUNI], { env, stdio: "pipe" });
  const risto = (id, st, extra = {}) =>
    `INSERT INTO ristoranti (id, slug, nome, stato, piano, moduli, prezzo_mensile, note, creato_il, aggiornato_il, email_da_confermare, prova_fino)
     VALUES ('${id}', '${id}', 'Osteria ${id}', '${st}', 'completo', '${extra.moduli ?? ""}', 0, '', datetime('now'), datetime('now'), ${extra.conferma ?? 0}, '2099-01-01');`;
  const imp = (id, k, v) => `INSERT INTO impostazioni_r (ristorante_id, chiave, valore) VALUES ('${id}', '${k}', '${v}');`;
  const sql = [
    risto("attiva", "attivo", { moduli: "ordini,gift" }),
    risto("spoglia", "attivo"),
    risto("inprova", "prova"),
    risto("sospesa", "sospeso"),
    risto("chiusa", "disattivato"),
    risto("daconfermare", "attivo", { conferma: 1 }),
    risto("nascosta", "attivo"),
    imp("nascosta", "visibile_google", "0"),
    imp("attiva", "nome", `Da "Gino" & Figli </script><b>`),
    imp("attiva", "indirizzo", "Via Roma 1, Aversa"),
    imp("attiva", "descrizione", "Cucina di mare."),
    imp("attiva", "ordini_attivi", "1"),
    imp("attiva", "gift_attive", "1"),
    "INSERT INTO menu_categorie (id, nome, ordine, ristorante_id) VALUES ('cat-g', 'Primi', 1, 'attiva');",
    "INSERT INTO menu_piatti (id, categoria_id, nome, ordine, ristorante_id) VALUES ('piatto-g', 'cat-g', 'Spaghetti', 1, 'attiva');",
  ].join("\n");
  execFileSync(process.execPath, [WRANGLER_JS, "d1", "execute", "DB", "--local", ...COMUNI, "--command", sql], { env, stdio: "pipe" });
  server = spawn(
    process.execPath,
    [WRANGLER_JS, "dev", ...COMUNI, "--port", String(PORTA), "--ip", "127.0.0.1", "--inspector-port", "9331", "--var", "DOMINIO_BASE:tavoloqui.it", "--var", "SESSION_SECRET:segreto-di-test-lungo-trentadue-caratteri"],
    { stdio: "ignore", env },
  );
  for (let i = 0; i < 80; i += 1) {
    try {
      if ((await apri("app.tavoloqui.it", "/accesso")).status === 200) return;
    } catch {}
    await new Promise((f) => setTimeout(f, 500));
  }
  throw new Error("Il server locale non è partito");
});

after(async () => {
  if (server && server.exitCode === null) {
    const uscito = new Promise((f) => server.once("exit", f));
    if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill("SIGTERM");
    await uscito;
  }
  rmSync(stato, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
});

test("le pagine di un ristorante attivo sono indicizzabili, con i suoi dati già nell'HTML", async () => {
  const r = await indicizzabile("attiva.tavoloqui.it", "/");
  assert.match(r.testo, /<title>Da "Gino" &amp; Figli &lt;\/script&gt;&lt;b&gt;, prenota un tavolo<\/title>/);
  assert.match(r.testo, /<p id="indirizzo">Via Roma 1, Aversa<\/p>/);
  assert.doesNotMatch(r.testo, /Ristorante inventato/);
  assert.equal(r.testo.match(/<meta name="description"/g).length, 1);
  const dati = JSON.parse(r.testo.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(dati.name, `Da "Gino" & Figli </script><b>`);
  assert.equal(dati.address, "Via Roma 1, Aversa");
  assert.equal(dati.hasMenu, "https://attiva.tavoloqui.it/menu");
  assert.equal(dati.openingHours, undefined);
  for (const p of ["/menu", "/ordina", "/regalo"]) await indicizzabile("attiva.tavoloqui.it", p);
  // Lingua e tavolo non creano copie: il canonical è senza parametri.
  await indicizzabile("attiva.tavoloqui.it", "/menu?lang=en&t=1", "https://attiva.tavoloqui.it/menu");
  assert.equal((await apri("attiva.tavoloqui.it", "/", { method: "HEAD" })).headers["x-robots-tag"], undefined);
});

test("pannello, pagine legali e link personali restano fuori da Google anche per un ristorante attivo", async () => {
  for (const p of ["/admin", "/accesso", "/piattaforma", "/registrati", "/prenotazione", "/ordine", "/buono", "/sondaggio", "/termini", "/privacy", "/privacy-clienti"]) {
    const r = await apri("attiva.tavoloqui.it", p);
    assert.equal(r.headers["x-robots-tag"], "noindex", p);
  }
  assert.equal((await apri("attiva.tavoloqui.it", "/api/ristorante")).headers["x-robots-tag"], "noindex");
});

test("menù vuoto e moduli spenti non finiscono su Google", async () => {
  await indicizzabile("spoglia.tavoloqui.it", "/");
  for (const p of ["/menu", "/ordina", "/regalo"]) await esclusa("spoglia.tavoloqui.it", p);
});

test("demo, prova, sospesi, email da confermare, chi non vuole e indirizzi inesistenti restano fuori", async () => {
  for (const s of ["melograno", "inprova", "sospesa", "chiusa", "daconfermare", "nascosta", "inesistente"]) {
    for (const p of ["/", "/menu"]) await esclusa(`${s}.tavoloqui.it`, p);
    assert.equal((await apri(`${s}.tavoloqui.it`, "/sitemap.xml")).status, 404, s);
  }
});

test("della piattaforma è indicizzabile solo l'iscrizione, e solo su app.tavoloqui.it", async () => {
  const r = await indicizzabile("app.tavoloqui.it", "/registrati?piano=pro", "https://app.tavoloqui.it/registrati");
  assert.match(r.headers["content-security-policy"], /googletagmanager/);
  for (const p of ["/", "/menu", "/admin", "/accesso", "/piattaforma", "/?r=attiva"]) await esclusa("app.tavoloqui.it", p);
  for (const p of ["/", "/registrati", "/?r=attiva"]) await esclusa("prova.workers.dev", p);
});

test("robots.txt e sitemap elencano solo le pagine visibili", async () => {
  const indirizzi = (r) => [...r.testo.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const app = await apri("app.tavoloqui.it", "/sitemap.xml");
  assert.match(app.headers["content-type"], /application\/xml/);
  assert.deepEqual(indirizzi(app), ["https://app.tavoloqui.it/registrati"], "la sitemap pubblica non elenca i clienti");
  assert.deepEqual(indirizzi(await apri("attiva.tavoloqui.it", "/sitemap.xml")), ["/", "/menu", "/ordina", "/regalo"].map((p) => `https://attiva.tavoloqui.it${p}`));
  const robots = await apri("attiva.tavoloqui.it", "/robots.txt");
  assert.match(robots.testo, /Sitemap: https:\/\/attiva\.tavoloqui\.it\/sitemap\.xml/);
  assert.doesNotMatch(robots.testo, /Disallow/);
});

test("il browser non riceve una copia vecchia quando cambiano i dati del ristorante", async () => {
  const prima = await apri("attiva.tavoloqui.it", "/");
  assert.equal(prima.headers.etag, undefined);
  const file = await apri("attiva.tavoloqui.it", "/termini");
  const r = await apri("attiva.tavoloqui.it", "/", { headers: { "if-none-match": file.headers.etag ?? '"x"', "if-modified-since": new Date().toUTCString() } });
  assert.equal(r.status, 200);
});

test("il banner dei cookie della vetrina è la copia di quello dell'iscrizione", () => {
  for (const f of ["statistiche.js", "statistiche.css"]) assert.equal(readFileSync(`vetrina/${f}`, "utf8"), readFileSync(`public/${f}`, "utf8"), f);
});
