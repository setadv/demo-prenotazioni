# Demo prenotazioni SETADV

Sistema di prenotazione tavoli per un ristorante inventato, su Cloudflare Workers e D1. Non inserire dati reali.

- Pagina pubblica: `/` con scelta di persone, giorno e orario, promozioni e dati del cliente.
- Menù online: `/menu`, con allergeni (Reg. UE 1169/2011) e filtro per chi ha allergie. Con `?t=<id tavolo>` mostra il numero del tavolo: è l'indirizzo dei QR code.
- Asporto e consegna: `/ordina` (carrello, fasce orarie, zone per CAP, minimo d'ordine) e `/ordine` per seguire lo stato. Nessuna commissione di piattaforma.
- Gift card: `/regalo` per l'acquisto online, `/buono` per la carta con saldo e QR del codice.
- Sondaggio dopo la visita: `/sondaggio`.
- Lingue: tutte le pagine pubbliche sono in italiano, inglese, tedesco, francese e spagnolo. I messaggi al cliente partono nella lingua in cui ha prenotato.
- Gestione della prenotazione da parte del cliente: `/prenotazione` (link con token ricevuto alla conferma).
- Pannello del gestore: `/admin` con agenda, sala in tempo reale, mappa dei tavoli, clienti (CRM), menù con QR code, statistiche, impostazioni e account.
- Piattaforma: `/piattaforma`, per chi vende il servizio. Crea ristoranti, li attiva, sospende o disattiva, gestisce piani, accessi e integrazioni.

## Come funziona la disponibilità

Ogni prenotazione occupa un tavolo per la durata impostata (90 minuti di base). Un orario è prenotabile online se esiste un tavolo prenotabile online, con posti minimi e massimi adatti al gruppo, libero per tutta la durata. Il tavolo viene scelto e bloccato nella stessa istruzione SQL, quindi due richieste simultanee non possono prenderlo entrambe.

## Impostazioni Cloudflare

| Impostazione | Valore |
|---|---|
| Comando di build | `npm run migrate` |
| Comando di deploy | `npm run deploy` |
| Branch di produzione | `main` |

`npm run migrate` applica le migrazioni ai database di produzione e Preview. Le build delle Preview non eseguono né il comando di build né quello di deploy, ma solo `npx wrangler preview`: una nuova migrazione arriva al database di Preview solo con un deploy da `main`.

Procedura per una modifica che cambia il database:

1. Pubblica su `main` **solo** il file della migrazione. Deve essere additiva: aggiungere tabelle o colonne, mai rimuoverle o rinominarle finché il codice in produzione le usa.
2. Sviluppa e prova il nuovo codice su un branch, nella sua Preview.
3. Unisci il branch a `main`. La pulizia delle tabelle vecchie va in una migrazione successiva.

Il token di build deve avere il permesso D1 Edit, oltre ai permessi per i Workers.

### Domini

| Indirizzo | Cosa c'è | Dove |
|---|---|---|
| `app.tavoloqui.it` | la piattaforma (produzione, ramo `main`): pannello, /registrati, /piattaforma; `?r=slug` continua a funzionare | Worker, dominio personalizzato in `wrangler.jsonc` (`routes`) |
| `<indirizzo>.tavoloqui.it` | pagine pubbliche di ogni ristorante (es. `melograno.tavoloqui.it`) | Worker: route `*.tavoloqui.it/*` e `DOMINIO_BASE` in `wrangler.jsonc`, record DNS jolly `*` |
| `tavoloqui.it`, `www` | sito vetrina | hosting Serverplan; i file sono nella cartella `vetrina/`, da caricare in `public_html` |
| `*.workers.dev` | produzione e anteprime | Worker, restano attive |

Il dominio personalizzato si crea al primo deploy da `main`: Cloudflare aggiunge da solo il record DNS `app` e il certificato. Se il deploy si ferma per un errore di permessi sul dominio, il token di build non ha accesso alla zona `tavoloqui.it`: dagli i permessi sulla zona, oppure aggiungi il dominio a mano da Worker › Settings › Domains & Routes › Add › Custom domain. Le anteprime non usano il dominio personalizzato: restano sul loro indirizzo `workers.dev`.

**Sottodomini dei ristoranti.** Con `DOMINIO_BASE` = `tavoloqui.it` ogni ristorante risponde su `<indirizzo>.tavoloqui.it` e tutti i link (pannello, email, QR) usano quell'indirizzo. Una volta sola, su Cloudflare › `tavoloqui.it` › DNS, aggiungi un record `AAAA` con nome `*`, valore `100::` e proxy attivo (nuvola arancione): i record che esistono già (radice, `www`, `mail`, `app`) hanno la precedenza e non cambiano. Il certificato SSL universale copre già `*.tavoloqui.it`. I nomi riservati (`app`, `www`, `mail`, `admin`, `api`… in `src/ristoranti.js`) non diventano mai ristoranti. Le anteprime non hanno `DOMINIO_BASE` e restano su `workers.dev` con `?r=`.

`SITO_URL` (in `wrangler.jsonc`) è l'indirizzo dei link nei messaggi che partono dal Cron Trigger, dove non c'è una richiesta da cui ricavarlo.

## Secret obbligatori

Impostali sia per Produzione sia per Previews Base:

- `ADMIN_PASSWORD`: password dell'area riservata.
- `SESSION_SECRET`: stringa casuale di almeno 32 caratteri. Usa un valore diverso per Preview e produzione.
- `SUPERADMIN_EMAIL`: la tua email, solo per entrare in `/piattaforma` (non riceve email: avvisi e risposte vanno a `EMAIL_RISPONDI_A`).

## Piattaforma con più ristoranti

Una sola app e un solo database: ogni riga porta l'id del ristorante (`ristorante_id`) e ogni query lo filtra. Il ristorante `demo` (indirizzo `melograno`) è quello di prima.

**Come si trova il ristorante.** Pagine pubbliche: sottodominio di `DOMINIO_BASE` (es. `osteria.tavoloqui.it`), poi `?r=indirizzo` (ricordato con un cookie), poi il ristorante di chi è collegato, poi la demo. I link personali (prenotazione, ordine, buono, sondaggio) portano il ristorante con sé. Pannello: il ristorante è quello della sessione, mai quello dell'indirizzo.

**Stati.** In prova (fino a una data), Attivo, Sospeso (con motivo), Disattivato. Prova scaduta o sospeso: le pagine pubbliche rispondono "non disponibile" e il pannello è in sola consultazione. Disattivato: niente pagine e niente accesso; solo da qui si può cancellare, scrivendo l'indirizzo per conferma. Disattivando o cancellando, l'abbonamento Stripe del ristorante viene annullato subito (senza rimborsi); se Stripe non risponde, l'operazione si ferma. La sospensione invece non ferma gli addebiti.

**Piani e funzioni.** Base (prenotazioni, menù e QR, CRM, recensioni), Pro (+ WhatsApp, fidelity, gift card, sondaggi), Completo (+ asporto e consegna). Le funzioni si scelgono ristorante per ristorante; quelle non incluse restano spente anche se attivate nelle impostazioni. Prezzi di listino in `src/predefiniti.js`.

**Accessi.** Ognuno entra con email e password (PBKDF2). Ruoli: Titolare (tutto, comprese le persone), Staff (servizio: agenda, sala, ordini, clienti, buoni), Sola lettura. Inviti e "password dimenticata" passano da un link monouso a `/accesso` (7 giorni l'invito, 2 ore il recupero), inviato con Resend se configurato, altrimenti mostrato da copiare. La sola password `ADMIN_PASSWORD` funziona ancora, ma solo per il ristorante predefinito.

**Super amministratore.** `/piattaforma` con `SUPERADMIN_EMAIL` e `ADMIN_PASSWORD`, oppure con un account amministratore creato in Amministratori. Da qui: cruscotto (ricavo mensile, prove e pagamenti in scadenza), elenco e ricerca, nuovo ristorante (con sala e orari di partenza e invito al titolare), dati di fatturazione, "pagato fino al", uso degli ultimi 30 giorni, esportazione dei dati in JSON, "Entra come assistenza" (resta nel registro), registro di tutte le operazioni.

**Integrazioni per ristorante.** Le chiavi Stripe e WhatsApp di ogni ristorante si inseriscono nella sua scheda e si salvano cifrate (AES-GCM, chiave da `CHIAVE_CIFRATURA` o da `SESSION_SECRET`). I secret dell'app valgono solo per il ristorante predefinito. Webhook per ristorante: `/api/stripe/webhook/<id>` e `/api/whatsapp/webhook/<indirizzo>`, mostrati nella scheda.

**Iscrizione dal sito.** `/registrati`: il ristorante sceglie il piano, crea l'account e entra subito nel pannello, in prova per 30 giorni (`GIORNI_PROVA`) con tutte le funzioni del piano. Riceve un'email di benvenuto; l'assistenza riceve un avviso su `EMAIL_RISPONDI_A` e lo trovi nel registro. Massimo 3 iscrizioni l'ora dalla stessa connessione e un campo trappola contro i programmi automatici. A fine prova il ristorante resta in sola consultazione finché non attiva l'abbonamento dalla pagina Account, oppure finché non lo attivi tu.

**Conferma dell'email (leggera).** Chi si iscrive dal sito entra subito nel pannello, ma la sua pagina pubblica non accetta prenotazioni né ordini finché non apre il link «Conferma la tua email» (primo pulsante dell'email di benvenuto, valido 7 giorni, pagina `/accesso#c=…`). Nel frattempo il pannello mostra un avviso con il pulsante «Rimanda il link» (solo il titolare, massimo 3 l'ora; ogni nuovo link annulla il precedente) e in /piattaforma il ristorante ha l'etichetta «Email da confermare». Anche un link di invito o di «password dimenticata» usato con successo vale come conferma. Il link non compare mai nelle risposte del server: arriva solo per email. I ristoranti creati da /piattaforma e quelli già esistenti non sono toccati (migrazione 0012).

Variabili aggiuntive (facoltative):

- `ISCRIZIONI`: `chiuse` per spegnere l'iscrizione dal sito.
- `GIORNI_PROVA`: durata della prova per chi si iscrive (di base 30).
- `LINK_TERMINI`, `LINK_PRIVACY`: indirizzi delle condizioni del servizio e dell'informativa, mostrati nella casella del consenso.

- `SUPERADMIN_EMAIL`: email per il primo accesso a `/piattaforma`. Se perdi `ADMIN_PASSWORD`, «Password dimenticata» con questa email crea un account amministratore e manda il link per sceglierne una nuova.
- `DOMINIO_BASE`: in produzione `tavoloqui.it` (vedi "Sottodomini dei ristoranti"). Serve un record DNS jolly con proxy e una route del Worker `*.<dominio>/*`. Senza, gli indirizzi sono `/?r=indirizzo`.
- `RISTORANTE_PREDEFINITO`: indirizzo del ristorante mostrato senza sottodominio né `?r=` (di base la demo).
- `CHIAVE_CIFRATURA`: chiave per cifrare le integrazioni. Se la imposti dopo aver salvato delle chiavi, vanno reinserite.

## Google: cosa è indicizzabile

La regola di base è il `noindex`: `public/_headers` lo mette su tutte le pagine e ogni file HTML ha il suo meta robots. Lo toglie solo `src/indicizzazione.js`, e solo con `DOMINIO_BASE` (quindi mai nelle anteprime), per:

- `app.tavoloqui.it/registrati`;
- la pagina di prenotazione, il menù (se ha piatti), l'asporto e le gift card (se attivi) dei ristoranti **attivi**, sul loro sottodominio.

Restano fuori la demo, i ristoranti in prova, sospesi o con l'email da confermare, e chi disattiva «Fai comparire la tua pagina e il menù su Google» in Impostazioni (`visibile_google`). Pannello, accesso, pagine legali e link personali non sono mai indicizzabili: una pagina nuova va aggiunta a mano all'elenco.

Il Worker scrive già nell'HTML nome, indirizzo, descrizione, canonical e dati strutturati del ristorante. Gli orari non sono nei dati strutturati perché nel database c'è l'ultimo orario prenotabile, non quello di chiusura.

Ogni ristorante visibile ha la sua `/sitemap.xml` (per esempio `https://osteria.tavoloqui.it/sitemap.xml`), da inviare in Search Console nella proprietà di dominio `tavoloqui.it` quando il ristorante diventa attivo. `https://app.tavoloqui.it/sitemap.xml` contiene solo la pagina di iscrizione: è pubblica, e non deve elencare i clienti.

## Banner dei cookie

`public/statistiche.js` e `.css` gestiscono il consenso a Google Analytics su `/registrati` e, in copia identica, sulla vetrina (`vetrina/`, da caricare a mano su Serverplan; un test controlla che le copie siano uguali). Il banner segue il modello del Garante del 10 giugno 2021. La scelta sta nel cookie `tq_consenso`, per esempio `si.v2.2026-12-15`: valore, versione del testo, data.

Se cambia solo il testo si alza `VERSIONE`. Se si aggiunge un servizio (per esempio il Pixel di Meta) va aggiunta una categoria, aggiornata l'informativa in `privacy.html` e alzata anche `VERSIONE_MINIMA`, così la scelta viene richiesta a tutti.

## Test locali

```sh
npm install
npm test
```

## Traduzione automatica del menù

Nel pannello, sezione Menù, il pulsante **Traduci in automatico** traduce dall'italiano in inglese, tedesco, francese e spagnolo:

- nella testata: tutte le categorie e i piatti a cui manca qualche traduzione, poi salva;
- nella scheda di un piatto o di una categoria: riempie i campi delle traduzioni, che il gestore rilegge prima di salvare.

Riempie solo le traduzioni vuote: quelle già scritte, anche a mano, non vengono toccate. Usa Workers AI (modello `@cf/meta/m2m100-1.2b`, binding `AI` in `wrangler.jsonc`), senza chiavi da impostare; il consumo rientra nel piano Workers AI dell'account Cloudflare. In `wrangler dev` il binding `AI` si collega a Cloudflare e richiede `wrangler login`. Nei test un server finto prende il suo posto tramite la variabile `TRADUZIONE_ENDPOINT`.

## Logo e foto del locale

Si caricano da Impostazioni nel pannello e sono salvati nel database D1: non serve un bucket R2. Le foto troppo grandi vengono ridotte nel browser prima del caricamento.

## Foto dei piatti

Ogni piatto può avere una foto facoltativa. Si carica, si sostituisce o si toglie dalla scheda del piatto nel pannello Menù, dopo aver salvato il piatto almeno una volta. Il browser la riduce a 1200 px sul lato lungo e la converte in JPG; il server accetta JPG, PNG o WebP fino a 400 KB. Le foto stanno nella tabella D1 `menu_foto` (migrazione 0009) e spariscono con il piatto. Nel menù pubblico la foto compare accanto al piatto; i piatti senza foto restano come prima, senza spazi vuoti.

## Messaggi di conferma

Il cliente sceglie se ricevere la conferma via email, SMS o WhatsApp. Il messaggio parte quando la prenotazione diventa confermata, in automatico o dall'agenda, e una sola volta. Il testo si modifica in Impostazioni.

- **Email automatica:** secret `RESEND_API_KEY` ed `EMAIL_MITTENTE` (vedi "Email da tavoloqui.it" qui sotto). Il dominio del mittente va verificato su Resend.
- **SMS automatico:** secret `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` e `TWILIO_NUMERO`.
- **WhatsApp:** senza configurazione il gestore lo invia dall'agenda con un clic, con il testo già pronto. Per l'invio automatico vedi più sotto.

Senza secret, l'agenda segna la conferma come da inviare e propone i pulsanti WhatsApp, SMS ed email. Se il canale scelto fallisce si prova l'altro canale automatico; chi sceglie WhatsApp non riceve SMS a pagamento al suo posto.

Il link personale del cliente deriva da `SESSION_SECRET`: se cambi questo secret, i link già inviati smettono di funzionare.

### Email da tavoloqui.it (Resend)

Tutte le email partono da un solo indirizzo della piattaforma, sul sottodominio `mail.tavoloqui.it`: la posta delle caselle di `tavoloqui.it` resta su Serverplan e i suoi record (MX, SPF della radice, DKIM `default._domainkey`, autodiscover, webmail) non si toccano.

1. **Resend:** account `setadv`, dominio `mail.tavoloqui.it` in regione Ireland (eu-west-1), verificato.
2. **Cloudflare › tavoloqui.it › DNS**, tutti "Solo DNS" (non toccare il CNAME `mail` → `tavoloqui.it`):

   | Tipo | Nome | Contenuto |
   |---|---|---|
   | CNAME | `send.mail` | `send.forge.rmta.net` (SPF del return-path) |
   | CNAME | `rsend.mail` | `rsend-euw1.forge.rmta.net` |
   | TXT | `resend._domainkey.mail` | chiave DKIM indicata da Resend |
   | TXT | `_dmarc` | `v=DMARC1; p=none;` |

   Resend ora usa questi due CNAME al posto dei record MX e TXT SPF delle guide più vecchie. DMARC: quando c'è una casella per i report aggiungi `rua=mailto:<casella>`; dopo qualche settimana di report puliti passa a `p=quarantine`.
3. **Worker › Settings › Variables and Secrets:**
   - `RESEND_API_KEY`: la chiave Resend, come segreto (mai nel codice). Va messa in tre posti: **Produzione** (serve al merge in `main`; senza la chiave le email restano "da inviare", senza errori), **Base delle anteprime** e in ogni **anteprima già esistente**. La Base vale solo per le anteprime create dopo: un'anteprima come `prenotazioni-v2` ha segreti propri, da impostare con il selettore in alto del Worker › `prenotazioni-v2` › Impostazioni. In Resend › API Keys tieni solo la chiave in uso;
   - `EMAIL_MITTENTE` è già in `wrangler.jsonc` (`tavoloqui <notifiche@mail.tavoloqui.it>`): non va messo nel pannello come variabile, perché a ogni build le `vars` del file sostituiscono quelle in chiaro del pannello;
   - `EMAIL_RISPONDI_A` (in `wrangler.jsonc` per lo stesso motivo): la casella dell'assistenza, `assistenza@tavoloqui.it`. Riceve le risposte alle email della piattaforma e gli avvisi di nuova iscrizione. Deve essere una casella vera (sul server di posta di tavoloqui.it).
   - `notifiche@mail.tavoloqui.it` invece **non va creata**: serve solo come mittente, Resend la usa grazie ai record DNS di `mail.tavoloqui.it`. Le risposte non arrivano lì ma all'indirizzo «Rispondi a» della tabella.

Chi le riceve e a chi risponde:

| Email | Mittente | Rispondi a |
|---|---|---|
| Conferma, recensione, sondaggio, premio, ordine, gift card | `"Nome del ristorante" <notifiche@mail.tavoloqui.it>` | email del ristorante (Impostazioni › Il ristorante), altrimenti l'email del referente nella scheda in /piattaforma |
| Avviso al ristorante di una nuova prenotazione online o di un nuovo ordine d'asporto o consegna (all'email del ristorante, se impostata; un ordine pagato online si avvisa solo a pagamento riuscito) | `"Nome del ristorante" <notifiche@mail.tavoloqui.it>` | l'email del cliente |
| Invito utente e "password dimenticata" | `tavoloqui` (il testo nomina il pannello del ristorante) | `EMAIL_RISPONDI_A` |
| Benvenuto dopo l'iscrizione, con il link di conferma dell'email | `tavoloqui` | `EMAIL_RISPONDI_A` |
| Nuovo link di conferma dell'email (dal pannello) | `tavoloqui` | `EMAIL_RISPONDI_A` |
| Avviso di nuova iscrizione (a `EMAIL_RISPONDI_A`) | `tavoloqui` | l'email del nuovo iscritto |

**Grafica.** Ogni email parte in due versioni: testo semplice e HTML (`src/email.js`), ricavata dal testo. Le email della piattaforma e gli avvisi ai ristoranti hanno il logo tavoloqui (`public/marchio/logo-email.png`, PNG perché Gmail e Outlook non mostrano gli SVG) e i colori del brand book; quelle ai clienti hanno in testa il nome o il logo del ristorante e in fondo indirizzo, telefono e «Inviato con tavoloqui». Nel testo, le righe «Etichetta: valore» diventano un riquadro di dettagli, le righe che finiscono con un link diventano pulsanti.

L'email del ristorante non compare nelle pagine pubbliche. Le consegne e i rimbalzi si controllano in Resend › Logs.

### Limite di email

L'app conta le email mandate oggi e nel mese rispetto a `LIMITE_EMAIL_GIORNO` e `LIMITE_EMAIL_MESE` (`wrangler.jsonc`, predefiniti 100 e 3000 come il piano gratuito di Resend; `0` = nessun limite). All'80% parte un avviso a `EMAIL_RISPONDI_A`. Il consumo si controlla su Resend (pulsante «Controlla le email» nel cruscotto di `/piattaforma`). Giorni e mesi sono UTC, come per Resend. Le email mandate dalle Preview non sono contate. Cambiando piano su Resend, aggiorna i due valori.

## Promemoria

Il giorno prima, tra le 10 e le 21, chi ha una prenotazione confermata e ha lasciato l'email riceve un promemoria con il link per annullare. Lo manda il Cron Trigger (quindi non nelle Preview). Non parte per chi ha prenotato il giorno stesso dell'invio, che ha appena ricevuto la conferma. Si spegne in Impostazioni, Messaggi. Ogni promemoria conta nel limite di invii di Resend.

## Avvisi di fine prova

Il titolare di un ristorante in prova riceve un'email 7 giorni prima della scadenza, una 3 giorni prima e una il giorno dopo la fine, con il link alla pagina Account per abbonarsi (`src/prova.js`). Li manda il Cron Trigger tra le 10 e le 18, una volta per scadenza: se la prova viene prolungata ripartono. Non li riceve chi ha già un abbonamento o non ha confermato l'email. Ogni invio compare nel Registro di `/piattaforma`.

## Richiesta di recensione

In Impostazioni si inserisce il link per le recensioni (per Google: Profilo dell'attività, Chiedi recensioni). Qualche ora dopo la fine del pasto, le prenotazioni segnate come Arrivati ricevono un solo messaggio con il link, sul canale scelto dal cliente. Non si usa l'SMS se il cliente non l'ha scelto. Il controllo gira ogni 15 minuti con un Cron Trigger e anche quando il gestore apre l'agenda, così funziona pure nelle Preview. Tutti ricevono lo stesso link: le regole di Google vietano di invitare solo i clienti soddisfatti.

## WhatsApp automatico (API Cloud di Meta)

1. In Meta Business crea un'app con il prodotto WhatsApp e collega il numero del ristorante.
2. In WhatsApp Manager fai approvare due modelli in italiano. I testi esatti sono in Impostazioni, sezione WhatsApp. Parametri in ordine:
   - conferma: `{{1}}` nome, `{{2}}` ristorante, `{{3}}` persone, `{{4}}` data, `{{5}}` ora, `{{6}}` codice, `{{7}}` link;
   - recensione: `{{1}}` nome, `{{2}}` ristorante, `{{3}}` link per la recensione.
3. Imposta i secret:
   - `WHATSAPP_TOKEN`: token di accesso permanente di un utente di sistema;
   - `WHATSAPP_PHONE_ID`: ID del numero di telefono;
   - `WHATSAPP_MODELLO_CONFERMA` e `WHATSAPP_MODELLO_RECENSIONE`: nomi dei modelli approvati;
   - `WHATSAPP_LINGUE` (facoltativo): codici dei modelli approvati, per esempio `it,en_GB,de`. Ai clienti di altre lingue va il primo;
   - `WHATSAPP_VERIFY_TOKEN` e `WHATSAPP_APP_SECRET`: per il webhook.
4. Nell'app Meta registra il webhook `https://<dominio>/api/whatsapp/webhook` con lo stesso verify token e iscriviti al campo `messages`. Le risposte dei clienti e gli stati di consegna compaiono in Impostazioni.

Senza `WHATSAPP_MODELLO_CONFERMA` le conferme WhatsApp restano manuali; lo stesso vale per le recensioni. L'indirizzo dell'API è `https://graph.facebook.com/v23.0`: per un'altra versione imposta `WHATSAPP_ENDPOINT`.

## CRM

I clienti sono riconosciuti da telefono o email. Il gestore aggiunge etichette (per esempio VIP), compleanno e note; l'agenda mostra etichette, compleanni vicini e lingua del cliente. Il consenso alle promozioni è una casella facoltativa nel modulo di prenotazione e viene salvato con la data; si revoca dalla scheda del cliente. I gruppi (abituali, VIP, nuovi, da riconquistare, con assenze, compleanno del mese, con consenso) si esportano in CSV per Excel. Comunicazioni promozionali solo ai clienti con consenso.

## Fidelity

Il cliente si iscrive con una casella nel modulo di prenotazione o d'ordine (oppure dal gestore, nella sua scheda). Riceve punti quando la prenotazione passa ad Arrivati e quando un ordine è completato; ogni visita e ogni ordine contano una volta sola, e annullare l'arrivo toglie i punti. Alla soglia il premio nasce da solo, i punti vengono scalati e il cliente riceve un messaggio con il codice `PR-...`. In Fidelity il gestore verifica il codice e lo segna come consegnato.

## Gift card

Il gestore emette dal pannello le gift card vendute al banco. Con Stripe configurato i clienti le comprano online da `/regalo`: la carta si attiva quando arriva il pagamento e il messaggio parte a chi la riceve. Si spendono a scalare: in Fidelity il gestore scrive il codice `GC-...` e l'importo da togliere dal saldo.

## Sondaggio dopo la visita

Se è attivo, il messaggio dopo la visita porta al sondaggio (quattro voti, consiglio da 0 a 10, commento) invece che direttamente alla recensione. Alla fine a tutti compare il link per la recensione, qualunque voto abbiano dato. In Sondaggi ci sono medie, NPS e le risposte da richiamare. Per i messaggi partiti dal Cron Trigger l'app usa l'indirizzo con cui il gestore ha aperto l'agenda; in alternativa imposta la variabile `SITO_URL`.

## Asporto e consegna

I piatti ordinabili sono quelli del menù con prezzo e la spunta "Ordinabile da asporto". Gli orari seguono quelli dei servizi, con il tempo di preparazione e un massimo di ordini per orario. Il gestore accetta l'ordine nella sezione Ordini (parte la conferma al cliente), lo segna pronto o in consegna e poi completato; può stampare la comanda.

## Pagamenti online (Stripe)

Facoltativi: senza Stripe le gift card si vendono al banco e gli ordini si pagano al ritiro o alla consegna.

**Stripe Connect (consigliato).** Ogni ristorante collega il proprio account Stripe dal pannello (Account → "Collega Stripe"): la piattaforma crea un account collegato (Accounts v2, dashboard Express, commissioni Stripe addebitate al ristorante, saldi negativi a carico di Stripe) e il titolare completa i dati sulla pagina di Stripe. I clienti pagano direttamente il ristorante (addebiti diretti con l'header `Stripe-Account`). Per attivarlo sulla piattaforma:

1. Nel Dashboard Stripe attiva Connect e il profilo della piattaforma; attiva anche Radar.
2. Crea un endpoint webhook verso `https://<dominio>/api/stripe/webhook` che ascolta gli eventi **degli account collegati**: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `account.updated`.
3. Imposta i secret `STRIPE_PIATTAFORMA_KEY` (chiave segreta della piattaforma) e `STRIPE_PIATTAFORMA_WEBHOOK_SECRET` (signing secret di quell'endpoint).

I pagamenti si attivano quando Stripe rende attiva la capability `card_payments` dell'account (lo stato si rilegge a ogni apertura della pagina Account e con `account.updated`). Il pagamento viene accettato solo se l'importo coincide con quello dell'ordine o della gift card. Tutte le chiamate usano la versione API `2026-11-18.endive` e una chiave di idempotenza.

**Chiavi proprie del ristorante (sistema precedente).** Restano valide finché un ristorante non ha attivato Connect: secret `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` del ristorante (o dell'app per il ristorante predefinito), con webhook verso `/api/stripe/webhook/<id>`.

Non ci sono commissioni di piattaforma; restano le commissioni di Stripe sui pagamenti con carta. I rimborsi si fanno dalla dashboard di Stripe del ristorante.

## Abbonamenti dei ristoranti (Stripe Billing)

Il ristorante paga TavoloQui dalla pagina Account → "Attiva l'abbonamento": sceglie piano (Base, Pro, Completo) e pagamento mensile o annuale (10 mensilità) e sceglie come pagare su Stripe Checkout. I metodi (carta, PayPal e gli altri) si attivano dalla Dashboard di Stripe, Impostazioni → Metodi di pagamento → account della piattaforma: non serve toccare il codice. Si paga l'account della piattaforma, non quello collegato del ristorante. Se il ristorante è in prova, il primo addebito parte alla fine della prova (Stripe accetta una prova solo se mancano almeno 2 giorni). Con "Gestisci abbonamento" si apre il portale clienti di Stripe: metodo di pagamento, cambio piano, storico dei pagamenti e disdetta a fine periodo.

- **Prezzi**: quelli di `PIANI` in `src/predefiniti.js`. Sono finali, senza IVA, perché SetADV è in regime forfettario; Stripe Tax non si usa. I prezzi Stripe si creano da soli al primo uso, con `lookup_key` `tavoloqui_<piano>_<mese|anno>`. Se un importo cambia, se ne crea uno nuovo e chi è già abbonato resta al prezzo vecchio. Anche la configurazione del portale si crea e si aggiorna da sola.
- **Stato**: il webhook rilegge l'abbonamento da Stripe e aggiorna `stato`, `piano`, `moduli`, `prova_fino`, `pagato_fino` e `prezzo_mensile` (per l'annuale, un dodicesimo).
  - In prova resta "prova"; attivo diventa "attivo", con il pagamento fino alla fine del periodo.
  - Con un pagamento non riuscito non cambia nulla: Stripe riprova e la scadenza passata si vede nella piattaforma.
  - Un abbonamento terminato sospende il ristorante con un motivo che rimanda alla pagina Account, da cui si può riattivare.
  - Una sospensione decisa dalla piattaforma per altri motivi e un account disattivato non vengono toccati.
- **Fatture**: Stripe incassa e basta. La fattura elettronica (SDI) la emette SetADV con Fatture in Cloud, con i dati di fatturazione della scheda del ristorante. Le ricevute di Stripe non sono fatture.
- **Webhook**: stesso indirizzo `https://<dominio>/api/stripe/webhook`, con gli eventi **del proprio account**: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Se nel Dashboard è un endpoint separato da quello degli account collegati, il suo signing secret va in `STRIPE_ABBONAMENTI_WEBHOOK_SECRET`.
- **Dashboard Stripe**: in Billing imposta i tentativi sui pagamenti non riusciti e cosa fare alla fine (consigliato: annullare l'abbonamento). Disattiva le email di Stripe con le "fatture", per non confonderle con quelle di Fatture in Cloud; lascia invece le ricevute.

Il Super Admin vede nella scheda del ristorante lo stato dell'abbonamento Stripe e può ancora correggere a mano le date.

Modelli WhatsApp aggiuntivi (facoltativi): `WHATSAPP_MODELLO_SONDAGGIO`, `WHATSAPP_MODELLO_PREMIO`, `WHATSAPP_MODELLO_ORDINE`, `WHATSAPP_MODELLO_GIFT`. I testi da far approvare, con i parametri numerati, sono in Impostazioni, sezione WhatsApp.
