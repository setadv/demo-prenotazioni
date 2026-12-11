-- Avvisi email di fine prova già mandati. La data di fine prova fa parte della chiave:
-- se la prova viene prolungata, gli avvisi ripartono per la nuova scadenza.
CREATE TABLE avvisi_prova (
  ristorante_id TEXT NOT NULL,
  prova_fino TEXT NOT NULL,
  fase TEXT NOT NULL,
  inviato_il TEXT NOT NULL,
  PRIMARY KEY (ristorante_id, prova_fino, fase)
);
