-- Abbonamenti dei ristoranti con Stripe Billing (sull'account della piattaforma).
-- Il ristorante è un cliente Stripe; l'abbonamento aggiorna stato, piano, prova_fino e pagato_fino via webhook.
ALTER TABLE ristoranti ADD COLUMN stripe_cliente_id TEXT;
ALTER TABLE ristoranti ADD COLUMN stripe_abbonamento_id TEXT;
-- Stato dell'abbonamento come lo dà Stripe (trialing, active, past_due, canceled, ...).
ALTER TABLE ristoranti ADD COLUMN abbonamento_stato TEXT NOT NULL DEFAULT '';
-- 'mese' o 'anno'.
ALTER TABLE ristoranti ADD COLUMN abbonamento_ciclo TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX idx_ristoranti_cliente_stripe ON ristoranti (stripe_cliente_id) WHERE stripe_cliente_id IS NOT NULL;
