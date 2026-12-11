import { api, apriDialogo, avviso, chiudiDialogo, corrente, h, testoData } from "./comune.js";

export const RUOLI = {
  titolare: { nome: "Titolare", aiuto: "Tutto, comprese impostazioni, sala, esportazioni e persone." },
  staff: { nome: "Staff", aiuto: "Agenda, sala, ordini, clienti e buoni. Non cambia impostazioni né persone." },
  lettura: { nome: "Sola lettura", aiuto: "Vede tutto ma non modifica nulla. Utile per un commercialista o un socio." },
};
const STATI = {
  attivo: "Attivo",
  prova: "In prova",
  prova_scaduta: "Prova scaduta",
  sospeso: "Sospeso",
  disattivato: "Disattivato",
};
const MODULI = { whatsapp: "WhatsApp automatico", fidelity: "Raccolta punti", gift: "Gift card", sondaggi: "Sondaggi dopo la visita", ordini: "Asporto e consegna" };

const quando = (iso) => (iso ? new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" }).format(new Date(iso)) : "mai");

/** Mostra il link di invito: se l'email è partita basta un avviso, altrimenti il gestore lo copia e lo manda lui. */
export function mostraInvito(esito, email) {
  if (esito.inviata) {
    avviso(`Invito inviato a ${email}.`);
    return;
  }
  const campo = h("input", { value: esito.link, readonly: true, class: "largo", "aria-label": "Link di invito" });
  apriDialogo(
    h("h2", {}, "Link di accesso"),
    h("p", {}, `Manda questo link a ${email}: con il link sceglie la sua password. Vale 7 giorni ed è personale.`),
    campo,
    h(
      "div",
      { class: "pulsanti-dialogo" },
      h("button", {
        type: "button",
        class: "azione compatta",
        onclick: async () => {
          campo.select();
          await navigator.clipboard?.writeText(esito.link).catch(() => {});
          avviso("Link copiato.");
        },
      }, "Copia il link"),
      h("button", { type: "button", class: "secondario", onclick: chiudiDialogo }, "Chiudi"),
    ),
  );
}

export async function vistaAccount(contenitore) {
  const s = corrente.sessione;
  const r = s.ristorante;
  const titolare = s.utente.ruolo === "titolare";

  const errorePw = h("p", { class: "messaggio", role: "alert", hidden: true });
  const formPw = h(
    "form",
    {
      class: "campi",
      onsubmit: async (e) => {
        e.preventDefault();
        errorePw.hidden = true;
        const d = new FormData(e.target);
        if (d.get("nuova") !== d.get("ripeti")) {
          errorePw.textContent = "Le due password nuove non coincidono.";
          errorePw.hidden = false;
          return;
        }
        try {
          await api("/api/admin/password", { metodo: "POST", corpo: { attuale: d.get("attuale"), nuova: d.get("nuova") } });
          e.target.reset();
          avviso("Password cambiata.");
        } catch (err) {
          errorePw.textContent = err.message;
          errorePw.hidden = false;
        }
      },
    },
    h("label", {}, "Password attuale", h("input", { type: "password", name: "attuale", autocomplete: "current-password", required: true })),
    h("label", {}, "Nuova password", h("input", { type: "password", name: "nuova", autocomplete: "new-password", minlength: 10, required: true })),
    h("label", {}, "Ripeti la nuova password", h("input", { type: "password", name: "ripeti", autocomplete: "new-password", minlength: 10, required: true })),
    errorePw,
    h("button", { type: "submit", class: "azione compatta" }, "Cambia password"),
  );

  const persone = h("div", {});
  const pagamenti = h("div", {});
  const abbonamento = h("div", {});
  contenitore.append(
    h("div", { class: "testata-vista" }, h("h1", {}, "Account")),
    h(
      "section",
      { class: "blocco" },
      h("h2", {}, "Il tuo accesso"),
      h(
        "dl",
        { class: "scheda-dati" },
        h("div", {}, h("dt", {}, "Nome"), h("dd", {}, s.utente.nome || "–")),
        h("div", {}, h("dt", {}, "Email"), h("dd", {}, s.utente.email || "Accesso con la password principale")),
        h("div", {}, h("dt", {}, "Ruolo"), h("dd", {}, RUOLI[s.utente.ruolo]?.nome ?? s.utente.ruolo)),
      ),
      s.assistenza
        ? h("p", { class: "legenda" }, "Sei entrato come assistenza dalla piattaforma: le modifiche restano nel registro.")
        : s.utente.id
          ? formPw
          : h("p", { class: "legenda" }, "Stai usando la password principale. Per un accesso personale chiedi un invito con la tua email."),
    ),
    h(
      "section",
      { class: "blocco" },
      h("h2", {}, "Abbonamento"),
      h(
        "dl",
        { class: "scheda-dati" },
        h("div", {}, h("dt", {}, "Piano"), h("dd", {}, r.piano)),
        h("div", {}, h("dt", {}, "Stato"), h("dd", {}, STATI[r.stato] ?? r.stato, r.stato === "prova" && r.prova_fino ? ` fino al ${testoData(r.prova_fino, { day: "numeric", month: "long", year: "numeric" })}` : "")),
        h("div", {}, h("dt", {}, "Funzioni incluse"), h("dd", {}, ["Prenotazioni, menù, QR, CRM, recensioni", ...r.moduli.map((m) => MODULI[m] ?? m)].join(" · "))),
        h("div", {}, h("dt", {}, "Indirizzo pubblico"), h("dd", {}, h("a", { href: r.indirizzo, target: "_blank", rel: "noopener" }, r.indirizzo))),
      ),
      titolare ? abbonamento : h("p", { class: "legenda" }, "Il piano lo gestisce il titolare del ristorante."),
    ),
    h("section", { class: "blocco", hidden: !titolare }, h("h2", {}, "Pagamenti online (Stripe)"), pagamenti),
    h("section", { class: "blocco", hidden: !titolare }, h("h2", {}, "Persone che usano il pannello"), persone),
  );

  if (!titolare) return {};

  /** Apre una pagina di Stripe (procedura di collegamento o dashboard) chiedendo un link nuovo al server. */
  async function vaiA(percorso, pulsante) {
    if (pulsante) pulsante.disabled = true;
    try {
      const { url } = await api(percorso, { metodo: "POST" });
      location.assign(url);
    } catch (err) {
      avviso(err.message, "errore");
      if (pulsante) pulsante.disabled = false;
    }
  }

  async function caricaPagamenti() {
    // Ritorno dalla procedura di Stripe: ?stripe=fatto (finita o interrotta) o ?stripe=rinnova (link scaduto).
    const ritorno = new URLSearchParams(location.search).get("stripe");
    if (ritorno) history.replaceState(null, "", `${location.pathname}${location.hash}`);
    if (ritorno === "rinnova") return vaiA("/api/admin/stripe/collega");
    let st;
    try {
      st = await api("/api/admin/stripe");
    } catch (err) {
      pagamenti.replaceChildren(h("p", { class: "messaggio", role: "alert" }, err.message));
      return;
    }
    const collega = h("button", { type: "button", class: "azione compatta", onclick: (e) => vaiA("/api/admin/stripe/collega", e.target) }, st.collegato ? "Completa i dati su Stripe" : "Collega Stripe");
    const dashboard = h("button", { type: "button", class: "secondario", onclick: (e) => vaiA("/api/admin/stripe/dashboard", e.target) }, "Apri la dashboard Stripe");
    const stato = (attivo, si, no) => h("dd", {}, attivo ? `✓ ${si}` : no);
    const guida = h("a", { class: "secondario pulsante-link", href: "/guida-stripe", target: "_blank", rel: "noopener" }, "Guida passo passo");
    if (!st.disponibile) {
      pagamenti.replaceChildren(h("p", { class: "legenda" }, "I pagamenti online con Stripe non sono ancora attivi sulla piattaforma. Per ora gli ordini si pagano al ritiro o alla consegna."));
    } else if (!st.collegato) {
      pagamenti.replaceChildren(
        h("p", {}, "Collega un account Stripe per incassare online gli ordini da asporto e le gift card. I clienti pagano direttamente il tuo ristorante; le commissioni di Stripe sono a carico tuo, TavoloQui non trattiene nulla."),
        h("p", { class: "legenda" }, "Ti servono i dati dell'attività, un documento del titolare e l'IBAN per gli accrediti. Ci vogliono pochi minuti."),
        h("div", { class: "pulsanti-dialogo" }, guida, collega),
      );
    } else {
      pagamenti.replaceChildren(
        h(
          "dl",
          { class: "scheda-dati" },
          h("div", {}, h("dt", {}, "Pagamenti con carta"), stato(st.pagamenti, "Attivi", "Non ancora attivi")),
          h("div", {}, h("dt", {}, "Accrediti sul conto"), stato(st.accrediti, "Attivi", "Non ancora attivi")),
          st.da_completare ? h("div", {}, h("dt", {}, "Da completare"), h("dd", {}, `${st.da_completare} informazioni richieste da Stripe`)) : null,
        ),
        st.pagamenti && !st.da_completare
          ? h("p", { class: "legenda" }, "Dalla dashboard Stripe vedi incassi e accrediti e fai i rimborsi.")
          : h("p", { class: "legenda" }, "Stripe attiva i pagamenti dopo aver verificato i dati. Se mancano informazioni, completale con il pulsante qui sotto."),
        h("div", { class: "pulsanti-dialogo" }, st.pagamenti && !st.da_completare ? null : guida, st.pagamenti && !st.da_completare ? null : collega, dashboard),
      );
    }
    if (ritorno === "fatto") avviso(st.pagamenti ? "Stripe è collegato: i pagamenti online sono attivi." : "Dati inviati a Stripe. I pagamenti si attivano appena Stripe completa la verifica.");
  }
  caricaPagamenti();

  const euro = (centesimi) => new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(centesimi / 100);
  const giorno = (data) => testoData(data, { day: "numeric", month: "long", year: "numeric" });
  const STATI_ABBONAMENTO = {
    trialing: "In prova: il primo addebito parte alla fine della prova",
    active: "Attivo",
    past_due: "Pagamento non riuscito: Stripe riprova nei prossimi giorni. Controlla il metodo di pagamento.",
    unpaid: "Non pagato",
    paused: "In pausa",
    incomplete: "Pagamento da completare",
  };

  async function caricaAbbonamento() {
    const ritorno = new URLSearchParams(location.search).get("abbonamento");
    if (ritorno) history.replaceState(null, "", `${location.pathname}${location.hash}`);
    let st;
    try {
      st = await api("/api/admin/abbonamento");
    } catch (err) {
      abbonamento.replaceChildren(h("p", { class: "messaggio", role: "alert" }, err.message));
      return;
    }
    const fiscale = h("p", { class: "legenda" }, "Prezzi finali, senza IVA (regime forfettario). La fattura elettronica ti arriva tramite SDI; le ricevute di Stripe non sono fatture.");
    if (!st.disponibile) {
      abbonamento.replaceChildren(h("p", { class: "legenda" }, "Per attivare o cambiare il piano contatta l'assistenza."));
      return;
    }
    if (st.in_corso) {
      const gestisci = h("button", { type: "button", class: "secondario", onclick: (e) => vaiA("/api/admin/abbonamento/portale", e.target) }, "Gestisci abbonamento");
      const piano = st.piani[st.piano];
      abbonamento.replaceChildren(
        h(
          "dl",
          { class: "scheda-dati" },
          h("div", {}, h("dt", {}, "Abbonamento"), h("dd", {}, STATI_ABBONAMENTO[st.stato] ?? st.stato)),
          piano && st.ciclo ? h("div", {}, h("dt", {}, "Prezzo"), h("dd", {}, st.ciclo === "anno" ? `${euro(piano.anno)} all'anno` : `${euro(piano.mese)} al mese`)) : null,
          st.stato === "active" && st.pagato_fino && !st.disdetta ? h("div", {}, h("dt", {}, "Prossimo rinnovo"), h("dd", {}, giorno(st.pagato_fino))) : null,
          st.disdetta ? h("div", {}, h("dt", {}, "Disdetto"), h("dd", {}, `resta attivo fino al ${giorno(st.disdetta)}`)) : null,
        ),
        h("p", { class: "legenda" }, "Da «Gestisci abbonamento» cambi metodo di pagamento o piano, vedi i pagamenti e puoi disdire: la disdetta vale dalla fine del periodo già pagato."),
        fiscale,
        h("div", { class: "pulsanti-dialogo" }, gestisci),
      );
    } else {
      const inProva = r.stato === "prova";
      const scelta = h(
        "form",
        {
          class: "campi",
          onsubmit: async (e) => {
            e.preventDefault();
            const d = Object.fromEntries(new FormData(e.target));
            const pulsante = e.target.querySelector("button[type=submit]");
            pulsante.disabled = true;
            try {
              const { url } = await api("/api/admin/abbonamento/attiva", { metodo: "POST", corpo: d });
              location.assign(url);
            } catch (err) {
              avviso(err.message, "errore");
              pulsante.disabled = false;
            }
          },
        },
        h(
          "label",
          {},
          "Piano",
          h("select", { name: "piano" }, Object.entries(st.piani).map(([k, p]) => h("option", { value: k, selected: k === st.piano }, `${p.nome}: ${euro(p.mese)} al mese o ${euro(p.anno)} all'anno`))),
        ),
        h("label", {}, "Pagamento", h("select", { name: "ciclo" }, h("option", { value: "mese" }, "Ogni mese"), h("option", { value: "anno" }, "Ogni anno (2 mesi gratis)"))),
        h("button", { type: "submit", class: "azione compatta" }, "Attiva l'abbonamento"),
      );
      abbonamento.replaceChildren(
        h(
          "p",
          {},
          inProva && r.prova_fino
            ? `Scegli ora come pagare: non paghi nulla fino al ${giorno(r.prova_fino)}, poi l'abbonamento si rinnova da solo.`
            : "Scegli il piano e come pagare su Stripe: l'account si attiva appena il pagamento va a buon fine.",
        ),
        scelta,
        fiscale,
      );
    }
    if (ritorno === "fatto") avviso(st.in_corso ? "Abbonamento attivato. Grazie!" : "Stiamo ricevendo la conferma da Stripe: ricarica la pagina tra qualche secondo.");
  }
  caricaAbbonamento();

  async function carica() {
    const { utenti, io } = await api("/api/admin/utenti");
    const errore = h("p", { class: "messaggio", role: "alert", hidden: true });
    const nuovo = h(
      "form",
      {
        class: "riga-modifica invito",
        onsubmit: async (e) => {
          e.preventDefault();
          errore.hidden = true;
          const d = Object.fromEntries(new FormData(e.target));
          try {
            const esito = await api("/api/admin/utenti", { metodo: "POST", corpo: d });
            e.target.reset();
            mostraInvito(esito, d.email);
            carica();
          } catch (err) {
            errore.textContent = err.message;
            errore.hidden = false;
          }
        },
      },
      h("label", { class: "cresce" }, "Email", h("input", { type: "email", name: "email", required: true, autocomplete: "off" })),
      h("label", {}, "Nome", h("input", { name: "nome", maxlength: 80 })),
      h("label", {}, "Ruolo", h("select", { name: "ruolo" }, Object.entries(RUOLI).map(([k, v]) => h("option", { value: k, selected: k === "staff" }, v.nome)))),
      h("button", { type: "submit", class: "azione compatta" }, "Invita"),
    );
    persone.replaceChildren(
      h("p", { class: "legenda" }, "Ognuno entra con la propria email e password. ", Object.values(RUOLI).map((v) => `${v.nome}: ${v.aiuto} `)),
      h(
        "div",
        { class: "tabella-scorre" },
        h(
          "table",
          { class: "tabella" },
          h("thead", {}, h("tr", {}, h("th", {}, "Persona"), h("th", {}, "Ruolo"), h("th", {}, "Ultimo accesso"), h("th", {}, "Stato"), h("th", {}, ""))),
          h(
            "tbody",
            {},
            utenti.map((u) => {
              const io_ = u.id === io;
              const cambia = async (corpo) => {
                try {
                  await api(`/api/admin/utenti/${u.id}`, { metodo: "PATCH", corpo });
                  avviso("Fatto.");
                } catch (err) {
                  avviso(err.message, "errore");
                }
                carica();
              };
              return h(
                "tr",
                { class: u.attivo ? "" : "spento" },
                h("td", {}, h("strong", {}, u.nome || u.email), u.nome ? h("br") : null, u.nome ? h("small", {}, u.email) : null),
                h(
                  "td",
                  {},
                  h(
                    "select",
                    { "aria-label": `Ruolo di ${u.email}`, disabled: io_, onchange: (e) => cambia({ ruolo: e.target.value }) },
                    Object.entries(RUOLI).map(([k, v]) => h("option", { value: k, selected: k === u.ruolo }, v.nome)),
                  ),
                ),
                h("td", {}, u.attivato ? quando(u.ultimo_accesso) : "Invito in attesa"),
                h("td", {}, u.attivo ? "Attivo" : "Disattivato"),
                h(
                  "td",
                  { class: "azioni-riga" },
                  u.attivo
                    ? h("button", {
                        type: "button",
                        class: "secondario",
                        onclick: async () => {
                          try {
                            mostraInvito(await api(`/api/admin/utenti/${u.id}/invito`, { metodo: "POST" }), u.email);
                          } catch (err) {
                            avviso(err.message, "errore");
                          }
                        },
                      }, u.attivato ? "Reimposta password" : "Nuovo invito")
                    : null,
                  io_ ? h("span", { class: "legenda" }, "Sei tu") : h("button", { type: "button", class: `secondario${u.attivo ? " pericolo" : ""}`, onclick: () => cambia({ attivo: !u.attivo }) }, u.attivo ? "Disattiva" : "Riattiva"),
                ),
              );
            }),
          ),
        ),
      ),
      h("h3", { class: "titolo-sezione-piccolo" }, "Invita una persona"),
      nuovo,
      errore,
    );
  }
  await carica();
  return {};
}
