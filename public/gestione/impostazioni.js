import { GIORNI, ORDINE_GIORNI, api, apriDialogo, avviso, chiudiDialogo, condiviso, h, oggiRoma, paginaPubblica, ridimensiona } from "./comune.js";

/** Indirizzo della pagina di prenotazione del ristorante, da aprire in anteprima o da copiare. */
function bloccoPaginaPubblica() {
  const link = new URL(paginaPubblica("/"), location.origin).href;
  const campo = h("input", { id: "link-pagina-pubblica", readonly: true, value: link, "aria-label": "Indirizzo della tua pagina di prenotazione", onfocus: (e) => e.target.select() });
  const copia = h(
    "button",
    {
      type: "button",
      class: "secondario",
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(link);
          copia.textContent = "Link copiato";
        } catch {
          campo.focus();
          copia.textContent = "Premi Ctrl+C per copiare";
        }
        setTimeout(() => (copia.textContent = "Copia il link"), 2500);
      },
    },
    "Copia il link",
  );
  return h(
    "section",
    { class: "blocco pagina-pubblica" },
    h("h2", {}, "La tua pagina di prenotazione"),
    h("p", { class: "legenda" }, "È l'indirizzo da mettere sul sito, sul profilo Google e sui social. L'anteprima mostra le impostazioni salvate."),
    h(
      "div",
      { class: "riga-link" },
      campo,
      copia,
      h("a", { class: "azione compatta pulsante-link", href: link, target: "_blank", rel: "noopener" }, "Apri l'anteprima"),
    ),
  );
}

const LINGUE = { en: "Inglese", de: "Tedesco", fr: "Francese", es: "Spagnolo" };

/** Campi tradotti di un testo (descrizione, messaggi), raccolti in un riquadro che si apre. */
function traduzioni(titolo, chiave, valori, { max = 600, righe = 3, aiuto, automatica = false } = {}) {
  const dettagli = h(
    "details",
    { class: "traduzioni" },
    h("summary", {}, titolo),
    aiuto ? h("p", { class: "aiuto" }, aiuto) : null,
    Object.entries(LINGUE).map(([l, nome]) => h("label", {}, nome, h("textarea", { name: `${chiave}_${l}`, rows: righe, maxlength: max, value: valori[`${chiave}_${l}`] ?? "" }))),
  );
  if (!automatica) return dettagli;

  // Come nel menù: riempie solo le lingue vuote partendo dal testo italiano, poi il gestore rilegge e salva.
  const stato = h("span", { class: "aiuto", role: "status" });
  const pulsante = h(
    "button",
    {
      type: "button",
      class: "secondario compatta",
      onclick: async () => {
        const modulo = pulsante.closest("form");
        const italiano = modulo.elements[chiave]?.value.trim() ?? "";
        if (!italiano) {
          stato.textContent = "Scrivi prima il testo in italiano.";
          return;
        }
        pulsante.disabled = true;
        stato.textContent = "Traduzione in corso…";
        try {
          const { traduzioni: tradotte } = await api("/api/admin/menu/traduci", { metodo: "POST", corpo: { testi: { testo: italiano } } });
          let riempiti = 0;
          for (const l of Object.keys(LINGUE)) {
            const campo = modulo.elements[`${chiave}_${l}`];
            const valore = tradotte[l]?.testo;
            if (campo && valore && !campo.value.trim()) {
              campo.value = valore.slice(0, max);
              riempiti += 1;
            }
          }
          if (riempiti) modulo.dispatchEvent(new Event("input", { bubbles: true }));
          dettagli.open = true;
          stato.textContent = riempiti
            ? "Fatto. Rileggi le traduzioni, correggi se serve e salva."
            : "Le traduzioni erano già scritte. Per rifarne una, svuota il campo e premi di nuovo.";
        } catch (e) {
          stato.textContent = e.message;
        } finally {
          pulsante.disabled = false;
        }
      },
    },
    "Traduci in automatico",
  );
  return h("div", { class: "blocco-traduzioni" }, h("div", { class: "riga-traduci" }, pulsante, stato), dettagli);
}

const NOMI_MODELLI = {
  conferma: "Conferma della prenotazione",
  recensione: "Richiesta di recensione",
  sondaggio: "Sondaggio dopo la visita",
  premio: "Premio fedeltà",
  ordine: "Conferma dell'ordine",
  gift: "Gift card",
};

export async function vistaImpostazioni(contenitore) {
  let conf = await api("/api/admin/configurazione");
  let modificato = false;
  const modulo = h("form", { class: "impostazioni", novalidate: true });
  const salva = h("button", { type: "submit", class: "azione compatta" }, "Salva le impostazioni");
  const errore = h("p", { class: "messaggio", role: "alert", hidden: true });

  const segna = (e) => {
    if (e?.target?.type === "file") return;
    modificato = true;
  };
  modulo.addEventListener("input", segna);
  modulo.addEventListener("change", segna);

  function campo(etichetta, nome, valore, attributi = {}, aiuto) {
    return h(
      "label",
      { class: attributi.largo ? "largo" : null },
      etichetta,
      attributi.multiriga
        ? h("textarea", { name: nome, rows: 3, maxlength: attributi.maxlength, value: valore ?? "" })
        : h("input", { name: nome, value: valore ?? "", ...Object.fromEntries(Object.entries(attributi).filter(([k]) => !["largo", "multiriga"].includes(k))) }),
      aiuto ? h("span", { class: "aiuto" }, aiuto) : null,
    );
  }

  const orari = h("div", { class: "righe" });
  const chiusure = h("div", { class: "righe" });
  const promozioni = h("div", { class: "righe" });

  function rigaOrario(o = { giorno: 2, servizio: "Cena", inizio: "19:30", fine: "22:00" }) {
    const riga = h(
      "div",
      { class: "riga-modifica orario-riga" },
      h("label", {}, "Giorno", h("select", { name: "giorno" }, ORDINE_GIORNI.map((g) => h("option", { value: g, selected: g === o.giorno }, GIORNI[g])))),
      h("label", {}, "Servizio", h("input", { name: "servizio", value: o.servizio, maxlength: 30, required: true })),
      h("label", {}, "Primo orario", h("input", { type: "time", name: "inizio", value: o.inizio, step: 900, required: true })),
      h("label", {}, "Ultimo orario", h("input", { type: "time", name: "fine", value: o.fine, step: 900, required: true })),
      h("button", { type: "button", class: "secondario pericolo", onclick: () => { riga.remove(); segna(); } }, "Rimuovi"),
    );
    return riga;
  }

  /**
   * Compilazione rapida: giorni di apertura, solo pranzo / solo cena / entrambi e gli orari una volta sola.
   * Genera le righe qui sotto, che restano modificabili per le eccezioni (es. domenica solo pranzo).
   * I campi non hanno name: il salvataggio legge solo le righe.
   */
  function compilazioneRapida() {
    const esistenti = conf.orari;
    const primo = (re) => esistenti.find((o) => re.test(o.servizio));
    const pranzo0 = primo(/pranzo/i) ?? { inizio: "12:30", fine: "14:00" };
    const cena0 = primo(/cena/i) ?? { inizio: "19:30", fine: "22:00" };
    const haPranzo = esistenti.some((o) => /pranzo/i.test(o.servizio));
    const haCena = esistenti.some((o) => /cena/i.test(o.servizio));
    const aperti = new Set(esistenti.map((o) => o.giorno));

    const giorni = ORDINE_GIORNI.map((g) => {
      const casella = h("input", { type: "checkbox", value: g, checked: esistenti.length ? aperti.has(g) : g !== 1 });
      return { g, casella, etichetta: h("label", { class: "spunta" }, casella, GIORNI[g].slice(0, 3)) };
    });
    const scelta = h(
      "select",
      { "aria-label": "Servizi" },
      [["entrambi", "Pranzo e cena"], ["pranzo", "Solo pranzo"], ["cena", "Solo cena"]].map(([v, t]) =>
        h("option", { value: v, selected: v === (haPranzo && !haCena ? "pranzo" : haCena && !haPranzo ? "cena" : "entrambi") }, t),
      ),
    );
    const ora = (valore, etichetta) => h("input", { type: "time", step: 900, value: valore, "aria-label": etichetta });
    const pDa = ora(pranzo0.inizio, "Pranzo, primo orario");
    const pA = ora(pranzo0.fine, "Pranzo, ultimo orario");
    const cDa = ora(cena0.inizio, "Cena, primo orario");
    const cA = ora(cena0.fine, "Cena, ultimo orario");
    const bloccoPranzo = h("div", { class: "fascia-rapida" }, h("strong", {}, "Pranzo"), h("label", {}, "dalle", pDa), h("label", {}, "alle", pA));
    const bloccoCena = h("div", { class: "fascia-rapida" }, h("strong", {}, "Cena"), h("label", {}, "dalle", cDa), h("label", {}, "alle", cA));
    const stato = h("span", { class: "aiuto", role: "status" });
    const aggiorna = () => {
      bloccoPranzo.hidden = scelta.value === "cena";
      bloccoCena.hidden = scelta.value === "pranzo";
    };
    scelta.addEventListener("change", aggiorna);
    aggiorna();

    const applica = () => {
      const scelti = giorni.filter((x) => x.casella.checked).map((x) => x.g);
      const fasce = [];
      if (scelta.value !== "cena") fasce.push({ servizio: "Pranzo", inizio: pDa.value, fine: pA.value });
      if (scelta.value !== "pranzo") fasce.push({ servizio: "Cena", inizio: cDa.value, fine: cA.value });
      if (fasce.some((f) => !f.inizio || !f.fine || f.fine < f.inizio)) {
        stato.textContent = "Controlla gli orari: l'ultimo deve venire dopo il primo.";
        return;
      }
      if (!scelti.length) {
        stato.textContent = "Scegli almeno un giorno di apertura.";
        return;
      }
      orari.replaceChildren(...scelti.flatMap((g) => fasce.map((f) => rigaOrario({ giorno: g, ...f }))));
      const chiusi = ORDINE_GIORNI.filter((g) => !scelti.includes(g));
      giorniChiusi.textContent = chiusi.length ? `Giorni di chiusura settimanale: ${chiusi.map((g) => GIORNI[g].toLowerCase()).join(", ")}.` : "Aperto tutti i giorni.";
      segna();
      stato.textContent = `Fatto: ${orari.children.length} servizi qui sotto. Correggi i giorni particolari, poi premi Salva le impostazioni.`;
    };

    return h(
      "div",
      { class: "compilazione-rapida" },
      h("h3", {}, "Compila in un colpo"),
      h("fieldset", { class: "giorni-promo" }, h("legend", { class: "piccola" }, "Giorni di apertura"), giorni.map((x) => x.etichetta)),
      h("label", { class: "scelta-servizi" }, "Servizi", scelta),
      bloccoPranzo,
      bloccoCena,
      h(
        "div",
        { class: "riga-traduci" },
        h("button", { type: "button", class: "secondario compatta", onclick: applica }, "Applica a tutti i giorni scelti"),
        stato,
      ),
      h("p", { class: "aiuto" }, "Sostituisce i servizi qui sotto. Le eccezioni (per esempio la domenica solo a pranzo) le sistemi poi riga per riga."),
    );
  }

  function rigaChiusura(c = { data: oggiRoma(), motivo: "" }) {
    const riga = h(
      "div",
      { class: "riga-modifica" },
      h("label", {}, "Data", h("input", { type: "date", name: "data", value: c.data, min: oggiRoma(), required: true })),
      h("label", { class: "cresce" }, "Motivo (lo vedono i clienti)", h("input", { name: "motivo", value: c.motivo, maxlength: 80, placeholder: "Ferie, evento privato" })),
      h("button", { type: "button", class: "secondario pericolo", onclick: () => { riga.remove(); segna(); } }, "Rimuovi"),
    );
    return riga;
  }

  function rigaPromo(p = { giorni: [2, 3, 4], ora_da: "19:30", ora_a: "20:00", sconto: 20, attiva: true }) {
    const riga = h(
      "div",
      { class: "riga-modifica promo-riga" },
      h(
        "fieldset",
        { class: "giorni-promo" },
        h("legend", { class: "piccola" }, "Giorni"),
        ORDINE_GIORNI.map((g) =>
          h("label", { class: "spunta" }, h("input", { type: "checkbox", name: "giorni", value: g, checked: p.giorni.includes(g) }), GIORNI[g].slice(0, 3)),
        ),
      ),
      h("label", {}, "Dalle", h("input", { type: "time", name: "ora_da", value: p.ora_da, step: 900, required: true })),
      h("label", {}, "Alle", h("input", { type: "time", name: "ora_a", value: p.ora_a, step: 900, required: true })),
      h("label", {}, "Sconto %", h("input", { type: "number", name: "sconto", value: p.sconto, min: 5, max: 50, required: true })),
      h("label", { class: "spunta" }, h("input", { type: "checkbox", name: "attiva", checked: p.attiva }), "Attiva"),
      h("button", { type: "button", class: "secondario pericolo", onclick: () => { riga.remove(); segna(); } }, "Rimuovi"),
    );
    return riga;
  }

  function riempi() {
    const i = conf.impostazioni;
    orari.replaceChildren(...[...conf.orari].sort((a, b) => ORDINE_GIORNI.indexOf(a.giorno) - ORDINE_GIORNI.indexOf(b.giorno) || a.inizio.localeCompare(b.inizio)).map(rigaOrario));
    chiusure.replaceChildren(...conf.chiusure.map(rigaChiusura));
    promozioni.replaceChildren(...conf.promozioni.map(rigaPromo));
    const chiusi = [0, 1, 2, 3, 4, 5, 6].filter((g) => !conf.orari.some((o) => o.giorno === g));
    giorniChiusi.textContent = chiusi.length ? `Giorni di chiusura settimanale: ${chiusi.map((g) => GIORNI[g].toLowerCase()).join(", ")}.` : "Aperto tutti i giorni.";
    const sezioni = [
      h(
        "section",
        { class: "blocco" },
        h("h2", {}, "Il ristorante"),
        h("p", { class: "legenda" }, "Questi dati compaiono nella pagina di prenotazione."),
        h(
          "div",
          { class: "campi" },
          campo("Nome", "nome", i.nome, { required: true, maxlength: 60 }),
          campo("Telefono", "telefono", i.telefono, { maxlength: 30 }),
          campo(
            "Email del ristorante",
            "email",
            i.email,
            { type: "email", maxlength: 120 },
            "Non compare ai clienti. Riceve l'avviso di ogni nuova prenotazione e ordine online, e le risposte dei clienti alle email di conferma, recensione e ordine.",
          ),
          campo("Indirizzo", "indirizzo", i.indirizzo, { maxlength: 120, largo: true }),
          campo("Descrizione", "descrizione", i.descrizione, { maxlength: 500, multiriga: true, largo: true }),
          campo("Prezzo medio a persona (€)", "prezzo_medio", i.prezzo_medio, { type: "number", min: 0, max: 500 }),
          h(
            "label",
            { class: "spunta largo" },
            h("input", { type: "checkbox", name: "visibile_google", checked: Boolean(i.visibile_google) }),
            h("span", {}, "Fai comparire la tua pagina e il menù su Google. Vale con l'abbonamento attivo: durante la prova restano fuori dalle ricerche."),
          ),
        ),
        traduzioni("Descrizione per i clienti stranieri", "descrizione", i, {
          max: 500,
          automatica: true,
          aiuto: "Pulsanti, date e messaggi del sito si traducono da soli nella lingua del cliente (inglese, tedesco, francese, spagnolo). La descrizione invece la scrivi tu: traducila qui o con «Traduci in automatico». Se lasci vuota una lingua, quel cliente legge la descrizione in italiano.",
        }),
      ),
      h(
        "section",
        { class: "blocco" },
        h("h2", {}, "Regole di prenotazione"),
        h(
          "div",
          { class: "campi" },
          campo("Durata di un tavolo (minuti)", "durata", i.durata, { type: "number", min: 30, max: 300, step: 15 }, "Per quanto tempo un tavolo resta occupato."),
          h(
            "label",
            {},
            "Orari proposti ogni",
            h("select", { name: "intervallo" }, [15, 30, 60].map((m) => h("option", { value: m, selected: m === i.intervallo }, `${m} minuti`))),
          ),
          campo("Preavviso minimo (minuti)", "anticipo", i.anticipo, { type: "number", min: 0, max: 1440, step: 15 }, "Quanto prima del pasto si può prenotare online."),
          campo("Prenotabile fino a (giorni)", "giorni_prenotabili", i.giorni_prenotabili, { type: "number", min: 1, max: 365 }, "183 giorni sono circa sei mesi."),
          campo("Persone massime online", "max_persone_online", i.max_persone_online, { type: "number", min: 1, max: 30 }, "Gruppi più grandi devono telefonare."),
          h(
            "label",
            { class: "spunta largo" },
            h("input", { type: "checkbox", name: "conferma_automatica", checked: Boolean(i.conferma_automatica) }),
            h("span", {}, "Conferma automaticamente le prenotazioni online. Se disattivato, le confermi tu dall'agenda."),
          ),
        ),
      ),
      h(
        "section",
        { class: "blocco" },
        h("h2", {}, "Orari dei servizi"),
        h("p", { class: "legenda" }, "Per ogni giorno indica il primo e l'ultimo orario in cui si può prenotare. Un giorno senza servizi è un giorno di chiusura."),
        compilazioneRapida(),
        giorniChiusi,
        orari,
        h("button", { type: "button", class: "secondario", onclick: () => { orari.append(rigaOrario()); segna(); } }, "Aggiungi un servizio"),
      ),
      h(
        "section",
        { class: "blocco" },
        h("h2", {}, "Chiusure straordinarie"),
        chiusure,
        h("button", { type: "button", class: "secondario", onclick: () => { chiusure.append(rigaChiusura()); segna(); } }, "Aggiungi una chiusura"),
      ),
      h(
        "section",
        { class: "blocco" },
        h("h2", {}, "Promozioni"),
        h("p", { class: "legenda" }, "Uno sconto sul conto alla carta, mostrato sugli orari che vuoi riempire. Se più promozioni coprono lo stesso orario vale la più alta."),
        promozioni,
        h("button", { type: "button", class: "secondario", onclick: () => { promozioni.append(rigaPromo()); segna(); } }, "Aggiungi una promozione"),
      ),
      sezioneMessaggi(),
      sezioneRecensioni(),
      sezioneWhatsApp(),
      sezioneImmagini(),
    ].filter(Boolean);
    modulo.replaceChildren(...schede(sezioni), errore, h("div", { class: "barra-salva" }, salva));
  }

  /**
   * Le sezioni sono divise in schede: si vede un argomento alla volta.
   * Le schede nascoste restano nel modulo, quindi "Salva" salva sempre tutto.
   */
  const SCHEDE = [
    { id: "ristorante", titolo: "Ristorante", sotto: "Nome, contatti, logo e foto", sezioni: ["Il ristorante", "Logo e foto"] },
    { id: "prenotazioni", titolo: "Orari e prenotazioni", sotto: "Servizi, chiusure, regole", sezioni: ["Orari dei servizi", "Chiusure straordinarie", "Regole di prenotazione"] },
    { id: "promozioni", titolo: "Promozioni", sotto: "Sconti sugli orari da riempire", sezioni: ["Promozioni"] },
    { id: "messaggi", titolo: "Messaggi ai clienti", sotto: "Conferma, recensione, sondaggio", sezioni: ["Messaggio di conferma", "Messaggi dopo la visita"] },
    { id: "whatsapp", titolo: "WhatsApp", sotto: "Invio automatico con Meta", sezioni: ["WhatsApp"] },
  ];
  function schede(sezioni) {
    const titolo = (el) => el.querySelector(":scope > h2")?.textContent ?? "";
    const attiva = SCHEDE.some((t) => t.id === condiviso.schedaImpostazioni) ? condiviso.schedaImpostazioni : SCHEDE[0].id;
    const pannelli = SCHEDE.map((t) => {
      const proprie = t.sezioni.map((nome) => sezioni.find((el) => titolo(el) === nome)).filter(Boolean);
      return h("div", { class: "scheda-impostazioni", id: `scheda-${t.id}`, role: "tabpanel", "aria-labelledby": `linguetta-${t.id}`, hidden: t.id !== attiva }, proprie);
    });
    // Una sezione non prevista nell'elenco finisce nella prima scheda, così non sparisce.
    const assegnate = new Set(SCHEDE.flatMap((t) => t.sezioni));
    pannelli[0].append(...sezioni.filter((el) => !assegnate.has(titolo(el))));
    const linguette = SCHEDE.map((t) =>
      h(
        "button",
        {
          type: "button",
          role: "tab",
          id: `linguetta-${t.id}`,
          "aria-controls": `scheda-${t.id}`,
          "aria-selected": String(t.id === attiva),
          tabindex: t.id === attiva ? "0" : "-1",
          onclick: () => scegli(t.id),
        },
        h("strong", {}, t.titolo),
        h("span", {}, t.sotto),
      ),
    );
    function scegli(id, fuoco = false) {
      condiviso.schedaImpostazioni = id;
      SCHEDE.forEach((t, n) => {
        const scelta = t.id === id;
        linguette[n].setAttribute("aria-selected", String(scelta));
        linguette[n].tabIndex = scelta ? 0 : -1;
        pannelli[n].hidden = !scelta;
        if (scelta && fuoco) linguette[n].focus();
      });
      window.scrollTo({ top: 0 });
    }
    const elenco = h("div", { class: "linguette-impostazioni", role: "tablist", "aria-label": "Argomenti delle impostazioni", "aria-orientation": "vertical" }, linguette);
    elenco.addEventListener("keydown", (e) => {
      const n = SCHEDE.findIndex((t) => t.id === condiviso.schedaImpostazioni);
      const passo = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (passo === undefined) return;
      e.preventDefault();
      scegli(SCHEDE[(n + passo + SCHEDE.length) % SCHEDE.length].id, true);
    });
    return [h("div", { class: "layout-impostazioni" }, elenco, h("div", { class: "pannelli-impostazioni" }, pannelli))];
  }

  function sezioneMessaggi() {
    const c = conf.canali;
    const statoCanale = (attivo, nome, aiuto) =>
      h("li", {}, h("strong", {}, nome), attivo ? " parte da solo quando la prenotazione è confermata." : ` si invia con un clic dall'agenda. ${aiuto}`);
    return h(
      "section",
      { class: "blocco" },
      h("h2", {}, "Messaggio di conferma"),
      h("p", { class: "legenda" }, "Il cliente lo riceve quando la prenotazione è confermata, sia in automatico sia quando la confermi tu dall'agenda."),
      h(
        "ul",
        { class: "canali-stato" },
        statoCanale(c.email, "Email", "Per l'invio automatico servono un account Resend e i secret RESEND_API_KEY ed EMAIL_MITTENTE."),
        statoCanale(c.sms, "SMS", "Per l'invio automatico servono un account Twilio e i secret TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN e TWILIO_NUMERO."),
        statoCanale(c.whatsapp, "WhatsApp", "Per l'invio automatico configura l'API WhatsApp Business: trovi i passaggi nella scheda WhatsApp."),
      ),
      h(
        "label",
        {},
        "Testo del messaggio",
        h("textarea", { name: "messaggio_conferma", rows: 4, maxlength: 600, value: conf.impostazioni.messaggio_conferma ?? "" }),
        h("span", { class: "aiuto" }, "Puoi usare: {nome}, {ristorante}, {persone}, {data}, {ora}, {codice}, {link}, {telefono}, {indirizzo}. Lascia {link}: serve al cliente per vedere o annullare."),
      ),
      h(
        "label",
        { class: "spunta" },
        h("input", { type: "checkbox", name: "promemoria_automatici", checked: Boolean(conf.impostazioni.promemoria_automatici) }),
        h("span", {}, "Manda un promemoria via email il giorno prima, con il link per annullare. Lo ricevono i clienti con prenotazione confermata che hanno lasciato l'email."),
      ),
      traduzioni("Messaggio per i clienti stranieri", "messaggio_conferma", conf.impostazioni, {
        aiuto: "Il cliente riceve il messaggio nella lingua in cui ha prenotato, con data e numero di persone scritti nella sua lingua. Il testo qui sotto è già tradotto: se cambi quello italiano, aggiorna anche questi. Lascia i segnaposto tra graffe come sono, per esempio {nome} e {link}.",
      }),
    );
  }

  function sezioneRecensioni() {
    const i = conf.impostazioni;
    return h(
      "section",
      { class: "blocco" },
      h("h2", {}, "Messaggi dopo la visita"),
      h(
        "p",
        { class: "legenda" },
        "Ai clienti segnati come Arrivati partono due messaggi, una volta sola: la richiesta di recensione qualche ora dopo l'arrivo (se hai inserito il link qui sotto) e, se è attivo nella sezione Sondaggi, il sondaggio dopo la fine del pasto. Partono sul canale scelto dal cliente; chi ha scelto WhatsApp senza invio automatico compare in agenda con il pulsante per mandarli a mano.",
      ),
      h(
        "div",
        { class: "campi" },
        campo("Link per le recensioni", "link_recensioni", i.link_recensioni, { type: "url", maxlength: 400, largo: true, placeholder: "https://g.page/r/.../review" },
          "Su Google: apri il Profilo dell'attività, scegli Chiedi recensioni e copia il link. Va bene anche il link di TripAdvisor o di un altro sito."),
        h(
          "label",
          { class: "spunta largo" },
          h("input", { type: "checkbox", name: "recensioni_automatiche", checked: Boolean(i.recensioni_automatiche) }),
          h("span", {}, "Invia i messaggi in automatico. Se disattivato, li mandi tu dall'agenda con un clic."),
        ),
        campo("Recensione: ore dopo l'arrivo", "recensione_dopo_arrivo_ore", i.recensione_dopo_arrivo_ore ?? 3, { type: "number", min: 1, max: 72 }, "Si contano da quando segni il cliente come Arrivato."),
        campo("Sondaggio: ore dopo la fine del pasto", "recensione_dopo_ore", i.recensione_dopo_ore, { type: "number", min: 1, max: 72 }, "La fine del pasto è l'orario più la durata del tavolo. Vale solo se il sondaggio è attivo."),
        h(
          "label",
          { class: "largo" },
          "Testo della richiesta di recensione",
          h("textarea", { name: "messaggio_recensione", rows: 3, maxlength: 600, value: i.messaggio_recensione ?? "" }),
          h("span", { class: "aiuto" }, "Puoi usare: {nome}, {ristorante}, {data}, {recensione}. {recensione} è il link e deve restare nel testo. Lo stesso link va a tutti i clienti: Google non permette di invitare solo quelli soddisfatti."),
        ),
      ),
      traduzioni("Messaggio per i clienti stranieri", "messaggio_recensione", i, {
        aiuto: "Il cliente riceve il messaggio nella lingua in cui ha prenotato. Il testo qui sotto è già tradotto: se cambi quello italiano, aggiorna anche questi. Lascia i segnaposto tra graffe come sono, per esempio {nome} e {recensione}.",
      }),
    );
  }

  function sezioneWhatsApp() {
    const box = h("div", { class: "stato-whatsapp" }, h("p", { class: "legenda" }, "Carico lo stato di WhatsApp."));
    const copiaTesto = (testo) => async (e) => {
      try {
        await navigator.clipboard.writeText(testo);
        e.target.textContent = "Copiato";
      } catch {
        e.target.textContent = "Copia non riuscita";
      }
    };
    Promise.all([api("/api/admin/whatsapp"), api("/api/admin/moduli")])
      .then(([w, moduli]) => {
        const c = w.configurazione;
        const voce = (ok, testo) => h("li", { class: ok ? "ok" : "manca" }, h("span", { class: "segno-stato", "aria-hidden": "true" }, ok ? "✓" : "–"), testo);
        const ora = (iso) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(new Date(iso));
        box.replaceChildren(
          h(
            "ul",
            { class: "lista-controllo" },
            voce(c.token && c.numero, "Numero collegato all'API Cloud (secret WHATSAPP_TOKEN e WHATSAPP_PHONE_ID)"),
            ...Object.entries(moduli.modelli_whatsapp).map(([tipo, m]) =>
              voce(c.modelli?.[tipo], `${NOMI_MODELLI[tipo]}: ${c.modelli?.[tipo] ? "invio automatico" : `secret ${m.secret}`}`),
            ),
            voce(c.webhook, "Webhook per ricevere risposte e stati di consegna (secret WHATSAPP_VERIFY_TOKEN e WHATSAPP_APP_SECRET)"),
          ),
          h("p", { class: "legenda" }, `Lingue dei modelli approvati: ${c.lingue}. Per le altre lingue si usa il primo modello dell'elenco.`),
          h(
            "div",
            { class: "copia-riga" },
            h("label", { class: "cresce" }, "URL del webhook da inserire nell'app Meta", h("input", { value: w.webhook_url, readonly: true })),
            h("button", { type: "button", class: "secondario", onclick: copiaTesto(w.webhook_url) }, "Copia"),
          ),
          h(
            "details",
            { class: "traduzioni" },
            h("summary", {}, "Testi dei modelli da far approvare a Meta"),
            h("p", { class: "aiuto" }, "In WhatsApp Manager crea i modelli in italiano con questi testi, presi dai tuoi messaggi. I numeri tra parentesi sono i dati che l'app inserisce, in quest'ordine. Se cambi un messaggio, aggiorna anche il modello."),
            Object.entries(moduli.modelli_whatsapp).map(([k, m]) =>
              h(
                "div",
                { class: "modello-wa" },
                h("p", {}, h("strong", {}, NOMI_MODELLI[k]), h("span", { class: "legenda" }, ` · nome del modello nel secret ${m.secret}`)),
                h("pre", {}, m.testo),
                h("button", { type: "button", class: "secondario", onclick: copiaTesto(m.testo) }, "Copia il testo"),
              ),
            ),
          ),
          h("h3", {}, "Ultimi messaggi ricevuti"),
          w.ricevuti.length
            ? h("ul", { class: "messaggi-wa" }, w.ricevuti.map((m) => h("li", {}, h("strong", {}, m.cliente || m.nome || m.numero), h("span", { class: "legenda" }, ` ${ora(m.creato_il)}`), h("p", {}, m.testo))))
            : h("p", { class: "legenda" }, c.webhook ? "Nessun messaggio ricevuto finora." : "Si vedono qui quando il webhook è configurato."),
          w.inviati.length
            ? h(
                "details",
                { class: "traduzioni" },
                h("summary", {}, `Ultimi ${w.inviati.length} messaggi inviati in automatico`),
                h("ul", { class: "messaggi-wa" }, w.inviati.map((m) => h("li", {}, h("strong", {}, m.cliente || m.numero), h("span", { class: "legenda" }, ` ${ora(m.creato_il)}, stato: ${m.stato}`)))),
              )
            : "", // non null: replaceChildren lo scriverebbe come testo "null"
        );
      })
      .catch((e) => box.replaceChildren(h("p", { class: "messaggio" }, e.message)));
    return h(
      "section",
      { class: "blocco" },
      h("h2", {}, "WhatsApp"),
      h(
        "p",
        { class: "legenda" },
        "Senza configurazione i messaggi WhatsApp partono dall'agenda con un clic, dal telefono del ristorante. Con l'API Cloud di Meta conferme e richieste di recensione partono da sole e le risposte dei clienti compaiono qui.",
      ),
      h(
        "p",
        { class: "guida-link" },
        h("a", { class: "azione compatta pulsante-link", href: "/guida-whatsapp", target: "_blank", rel: "noopener" }, "Guida passo passo per collegare WhatsApp"),
        h("span", { class: "aiuto" }, "Circa un'ora: account Meta, numero, token e modelli. Le chiavi le inserisce poi l'assistenza di tavoloqui."),
      ),
      box,
    );
  }

  function sezioneImmagini() {
    const blocco = (chiave, titolo, aiuto, maxKB, maxLato, femminile = false) => {
      const anteprima = h("img", { class: `anteprima-${chiave}`, alt: titolo, hidden: true });
      const esito = h("p", { class: "legenda", role: "status" });
      const rimuovi = h("button", { type: "button", class: "secondario pericolo", hidden: true }, "Rimuovi");
      const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", "aria-label": `Scegli ${titolo.toLowerCase()}` });
      const mostra = () => {
        anteprima.hidden = true;
        anteprima.onload = () => {
          anteprima.hidden = false;
          rimuovi.hidden = false;
        };
        anteprima.onerror = () => {
          rimuovi.hidden = true;
        };
        anteprima.src = `/api/media/${chiave}?v=${Date.now()}`;
      };
      file.addEventListener("change", async () => {
        const scelto = file.files[0];
        if (!scelto) return;
        esito.textContent = "Preparo l'immagine.";
        try {
          const dati = await ridimensiona(scelto, maxLato, maxKB * 1024);
          esito.textContent = "Carico l'immagine.";
          await api(`/api/admin/media/${chiave}`, { metodo: "PUT", corpo: dati, grezzo: true });
          esito.textContent = `${titolo} ${femminile ? "aggiornata" : "aggiornato"}. ${femminile ? "La" : "Lo"} vedi già nella pagina di prenotazione.`;
          mostra();
        } catch (e) {
          esito.textContent = e.message;
        }
        file.value = "";
      });
      rimuovi.addEventListener("click", async () => {
        try {
          await api(`/api/admin/media/${chiave}`, { metodo: "DELETE" });
          anteprima.hidden = true;
          rimuovi.hidden = true;
          esito.textContent = `${titolo} ${femminile ? "rimossa" : "rimosso"}.`;
        } catch (e) {
          esito.textContent = e.message;
        }
      });
      mostra();
      return h("div", { class: "immagine" }, h("h3", {}, titolo), h("p", { class: "legenda" }, aiuto), anteprima, h("div", { class: "azioni" }, file, rimuovi), esito);
    };
    return h(
      "section",
      { class: "blocco" },
      h("h2", {}, "Logo e foto"),
      h(
        "div",
        { class: "immagini" },
        blocco(
          "logo",
          "Logo",
          "Compare in cima alla pagina di prenotazione. Formato consigliato: PNG con sfondo trasparente, orizzontale, circa 440 × 220 px (proporzione 2:1). Va bene anche JPG o WebP, fino a 500 KB.",
          500,
          800,
        ),
        blocco(
          "foto",
          "Foto del locale",
          "Compare sotto il nome del ristorante. Formato consigliato: JPG orizzontale, almeno 1600 × 1067 px (proporzione 3:2), con il soggetto al centro: i bordi possono essere tagliati su computer e telefono. Le foto più grandi vengono ridotte in automatico.",
          1500,
          1600,
          true,
        ),
      ),
    );
  }

  const giorniChiusi = h("p", { class: "legenda" });

  function leggi() {
    const f = new FormData(modulo);
    const righe = (box, fn) => [...box.querySelectorAll(":scope > .riga-modifica")].map(fn);
    const val = (r, n) => r.querySelector(`[name=${n}]`).value;
    return {
      impostazioni: {
        nome: f.get("nome"),
        telefono: f.get("telefono"),
        email: f.get("email"),
        indirizzo: f.get("indirizzo"),
        descrizione: f.get("descrizione"),
        prezzo_medio: Number(f.get("prezzo_medio")),
        visibile_google: f.get("visibile_google") === "on",
        durata: Number(f.get("durata")),
        intervallo: Number(f.get("intervallo")),
        anticipo: Number(f.get("anticipo")),
        giorni_prenotabili: Number(f.get("giorni_prenotabili")),
        max_persone_online: Number(f.get("max_persone_online")),
        conferma_automatica: f.get("conferma_automatica") === "on",
        messaggio_conferma: f.get("messaggio_conferma"),
        promemoria_automatici: f.get("promemoria_automatici") === "on",
        link_recensioni: f.get("link_recensioni"),
        recensioni_automatiche: f.get("recensioni_automatiche") === "on",
        recensione_dopo_ore: Number(f.get("recensione_dopo_ore")),
        recensione_dopo_arrivo_ore: Number(f.get("recensione_dopo_arrivo_ore")),
        messaggio_recensione: f.get("messaggio_recensione"),
        ...Object.fromEntries(
          Object.keys(LINGUE).flatMap((l) => ["descrizione", "messaggio_conferma", "messaggio_recensione"].map((k) => [`${k}_${l}`, f.get(`${k}_${l}`) ?? ""])),
        ),
      },
      orari: righe(orari, (r) => ({ giorno: Number(val(r, "giorno")), servizio: val(r, "servizio"), inizio: val(r, "inizio"), fine: val(r, "fine") })),
      chiusure: righe(chiusure, (r) => ({ data: val(r, "data"), motivo: val(r, "motivo") })),
      promozioni: righe(promozioni, (r) => ({
        giorni: [...r.querySelectorAll("[name=giorni]:checked")].map((x) => Number(x.value)),
        ora_da: val(r, "ora_da"),
        ora_a: val(r, "ora_a"),
        sconto: Number(val(r, "sconto")),
        attiva: r.querySelector("[name=attiva]").checked,
      })),
    };
  }

  modulo.addEventListener("submit", async (e) => {
    e.preventDefault();
    errore.hidden = true;
    salva.disabled = true;
    try {
      conf = await api("/api/admin/configurazione", { metodo: "PUT", corpo: leggi() });
      modificato = false;
      riempi();
      document.getElementById("nome-locale").textContent = conf.impostazioni.nome;
      avviso("Impostazioni salvate. La pagina di prenotazione è già aggiornata.");
    } catch (err) {
      errore.textContent = err.message;
      errore.hidden = false;
      errore.scrollIntoView({ block: "center" });
    } finally {
      salva.disabled = false;
    }
  });

  contenitore.append(h("div", { class: "testata-vista" }, h("h1", {}, "Impostazioni")), bloccoPaginaPubblica(), modulo);
  riempi();

  return {
    esci(destinazione) {
      if (!modificato) return true;
      apriDialogo(
        h(
          "div",
          { class: "modulo-dialogo" },
          h("h2", {}, "Hai modifiche non salvate"),
          h("p", {}, "Se cambi sezione ora, le modifiche alle impostazioni andranno perse."),
          h(
            "div",
            { class: "pulsanti-dialogo" },
            h("button", {
              type: "button",
              class: "secondario pericolo",
              onclick: () => {
                modificato = false;
                chiudiDialogo();
                location.hash = destinazione;
              },
            }, "Esci senza salvare"),
            h("button", { type: "button", class: "azione", onclick: chiudiDialogo }, "Resta qui"),
          ),
        ),
      );
      return false;
    },
  };
}
