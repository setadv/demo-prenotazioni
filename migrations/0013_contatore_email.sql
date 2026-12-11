-- Email mandate dalla piattaforma giorno per giorno (giorno UTC, come i limiti di Resend).
-- rifiutate = non partite perché il limite era già raggiunto.
-- avviso_giorno / avviso_mese = 1 quando in quel giorno è partito l'avviso all'assistenza.
CREATE TABLE email_contatore (
  giorno TEXT PRIMARY KEY,
  inviate INTEGER NOT NULL DEFAULT 0,
  rifiutate INTEGER NOT NULL DEFAULT 0,
  avviso_giorno INTEGER NOT NULL DEFAULT 0,
  avviso_mese INTEGER NOT NULL DEFAULT 0
);
