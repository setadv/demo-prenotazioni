// Dati del fornitore usati nelle pagine legali (termini, privacy, accordo di trattamento).
// Compila qui una volta sola: le pagine li inseriscono dove c'è data-dato="...".
// Finché un campo è vuoto la pagina mostra "da completare" evidenziato.
export const FORNITORE = {
  ragione_sociale: "SETADV di Scarano Silvano Saverio",
  sede: "Via Monsignor Pascarella 42, 81023 Cervino (CE)",
  piva: "04463250615",
  cf: "SCRSVN70S29Z133U",
  pec: "sscarano@messaggipec.it",
  email: "assistenza@tavoloqui.it", // richieste privacy e assistenza
  foro: "Santa Maria Capua Vetere",
  aggiornamento: "12 dicembre 2026", // data di ultima modifica dei documenti
};

for (const el of document.querySelectorAll("[data-dato]")) {
  const valore = FORNITORE[el.dataset.dato];
  if (valore) el.textContent = valore;
  else {
    el.textContent = "da completare";
    el.classList.add("da-completare");
  }
}
