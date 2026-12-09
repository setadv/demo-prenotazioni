-- Conferma dell'email per chi si iscrive dal sito ("conferma leggera").
-- Il titolare entra subito nel pannello, ma la pagina pubblica non accetta prenotazioni né ordini
-- finché non apre il link che riceve per email.
ALTER TABLE utenti ADD COLUMN email_confermata_il TEXT;
-- 1 = ristorante iscritto dal sito con l'email del titolare ancora da confermare.
-- I ristoranti già esistenti e quelli creati dalla piattaforma restano a 0.
ALTER TABLE ristoranti ADD COLUMN email_da_confermare INTEGER NOT NULL DEFAULT 0;

CREATE TABLE conferme_email (
  id TEXT PRIMARY KEY,
  utente_id TEXT NOT NULL REFERENCES utenti (id),
  token_hash TEXT NOT NULL UNIQUE,
  scade_il TEXT NOT NULL,
  usato_il TEXT,
  creato_il TEXT NOT NULL
);
CREATE INDEX idx_conferme_email_utente ON conferme_email (utente_id);
