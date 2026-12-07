-- Stripe Connect: ogni ristorante ha un account collegato alla piattaforma, al posto delle proprie chiavi segrete.
-- stripe_account_id non è un segreto (acct_...); stripe_pagamenti vale 1 quando Stripe ha attivato i pagamenti con carta.
ALTER TABLE ristoranti ADD COLUMN stripe_account_id TEXT;
ALTER TABLE ristoranti ADD COLUMN stripe_pagamenti INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ristoranti ADD COLUMN stripe_verificato_il TEXT;
CREATE UNIQUE INDEX idx_ristoranti_stripe ON ristoranti (stripe_account_id) WHERE stripe_account_id IS NOT NULL;
