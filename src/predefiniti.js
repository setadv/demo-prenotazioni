/**
 * Impostazioni predefinite di un ristorante. Nel database si salvano solo quelle cambiate:
 * un ristorante nuovo parte da qui, e una chiave aggiunta in futuro non richiede una migrazione.
 */
export const PREDEFINITE = {
  anticipo: "60",
  asporto_attivo: "1",
  conferma_automatica: "1",
  consegna_attiva: "0",
  consegna_cap: "",
  consegna_costo: "300",
  consegna_gratis_da: "4000",
  consegna_minimo: "1500",
  descrizione: "",
  descrizione_de: "",
  descrizione_en: "",
  descrizione_es: "",
  descrizione_fr: "",
  durata: "90",
  fidelity_attiva: "0",
  gift_attive: "0",
  gift_importi: "25,50,100",
  gift_validita_mesi: "12",
  giorni_prenotabili: "183",
  indirizzo: "",
  intervallo: "15",
  link_recensioni: "",
  max_persone_online: "8",
  menu_nota: "",
  menu_nota_de: "",
  menu_nota_en: "",
  menu_nota_es: "",
  menu_nota_fr: "",
  messaggio_conferma: "Ciao {nome}, la tua prenotazione da {ristorante} per {persone} {data} alle {ora} è confermata. Codice {codice}. Per vederla o annullarla: {link}",
  messaggio_conferma_de: "Hallo {nome}, Ihre Reservierung im {ristorante} für {persone} am {data} um {ora} ist bestätigt. Code {codice}. Ansehen oder stornieren: {link}",
  messaggio_conferma_en: "Hi {nome}, your table at {ristorante} for {persone} on {data} at {ora} is confirmed. Code {codice}. To view or cancel: {link}",
  messaggio_conferma_es: "Hola {nome}, tu reserva en {ristorante} para {persone} el {data} a las {ora} está confirmada. Código {codice}. Para verla o cancelarla: {link}",
  messaggio_conferma_fr: "Bonjour {nome}, votre réservation chez {ristorante} pour {persone} le {data} à {ora} est confirmée. Code {codice}. Pour la consulter ou l'annuler : {link}",
  messaggio_gift: "Ciao {destinatario}, {mittente} ti ha regalato una gift card da {importo} da {ristorante}! Codice {codice}, valida fino al {scadenza}: {link}",
  messaggio_gift_de: "Hallo {destinatario}, {mittente} schenkt Ihnen einen Gutschein über {importo} für das {ristorante}! Code {codice}, gültig bis {scadenza}: {link}",
  messaggio_gift_en: "Hi {destinatario}, {mittente} has given you a {importo} gift card for {ristorante}! Code {codice}, valid until {scadenza}: {link}",
  messaggio_gift_es: "Hola {destinatario}, ¡{mittente} te ha regalado una tarjeta regalo de {importo} en {ristorante}! Código {codice}, válida hasta el {scadenza}: {link}",
  messaggio_gift_fr: "Bonjour {destinatario}, {mittente} vous offre une carte cadeau de {importo} chez {ristorante} ! Code {codice}, valable jusqu'au {scadenza} : {link}",
  messaggio_ordine: "Ciao {nome}, il tuo ordine {codice} da {ristorante} è confermato: {tipo} {data} alle {ora}. Totale {totale}. Segui l'ordine: {link}",
  messaggio_ordine_de: "Hallo {nome}, Ihre Bestellung {codice} beim {ristorante} ist bestätigt: {tipo} am {data} um {ora}. Gesamt {totale}. Bestellung verfolgen: {link}",
  messaggio_ordine_en: "Hi {nome}, your order {codice} from {ristorante} is confirmed: {tipo} {data} at {ora}. Total {totale}. Track your order: {link}",
  messaggio_ordine_es: "Hola {nome}, tu pedido {codice} de {ristorante} está confirmado: {tipo} el {data} a las {ora}. Total {totale}. Sigue tu pedido: {link}",
  messaggio_ordine_fr: "Bonjour {nome}, votre commande {codice} chez {ristorante} est confirmée : {tipo} le {data} à {ora}. Total {totale}. Suivre la commande : {link}",
  messaggio_premio: "Ciao {nome}, hai raggiunto {soglia} punti da {ristorante}! Il tuo premio: {premio}. Codice {codice}, valido fino al {scadenza}: {link}",
  messaggio_premio_de: "Hallo {nome}, Sie haben {soglia} Punkte im {ristorante} gesammelt! Ihre Prämie: {premio}. Code {codice}, gültig bis {scadenza}: {link}",
  messaggio_premio_en: "Hi {nome}, you reached {soglia} points at {ristorante}! Your reward: {premio}. Code {codice}, valid until {scadenza}: {link}",
  messaggio_premio_es: "Hola {nome}, ¡has llegado a {soglia} puntos en {ristorante}! Tu premio: {premio}. Código {codice}, válido hasta el {scadenza}: {link}",
  messaggio_premio_fr: "Bonjour {nome}, vous avez atteint {soglia} points chez {ristorante} ! Votre cadeau : {premio}. Code {codice}, valable jusqu'au {scadenza} : {link}",
  messaggio_promemoria: "Ciao {nome}, ti aspettiamo da {ristorante} {data} alle {ora}, {persone}. Se non puoi venire, annulla qui con un clic: così il tavolo si libera. {link}",
  messaggio_promemoria_de: "Hallo {nome}, wir freuen uns auf Sie im {ristorante}: {data} um {ora}, {persone}. Falls Sie nicht kommen können, stornieren Sie bitte hier: {link}",
  messaggio_promemoria_en: "Hi {nome}, we look forward to seeing you at {ristorante}: {data} at {ora}, {persone}. If you can't make it, please cancel here: {link}",
  messaggio_promemoria_es: "Hola {nome}, te esperamos en {ristorante}: {data} a las {ora}, {persone}. Si no puedes venir, cancela aquí: {link}",
  messaggio_promemoria_fr: "Bonjour {nome}, nous vous attendons chez {ristorante} : {data} à {ora}, {persone}. En cas d'empêchement, annulez ici : {link}",
  messaggio_recensione: "Ciao {nome}, grazie per essere stati da {ristorante}! Se ti va, lasciaci una recensione: ci aiuta molto. {recensione}",
  messaggio_recensione_de: "Hallo {nome}, vielen Dank für Ihren Besuch im {ristorante}! Über eine Bewertung würden wir uns sehr freuen: {recensione}",
  messaggio_recensione_en: "Hi {nome}, thank you for dining at {ristorante}! If you have a moment, we would love a review: {recensione}",
  messaggio_recensione_es: "Hola {nome}, ¡gracias por visitar {ristorante}! Si tienes un momento, nos encantaría tu reseña: {recensione}",
  messaggio_recensione_fr: "Bonjour {nome}, merci d'être venus chez {ristorante} ! Si vous avez un instant, laissez-nous un avis : {recensione}",
  messaggio_sondaggio: "Ciao {nome}, grazie per essere stati da {ristorante}! Ci dici com'è andata? Bastano 30 secondi: {sondaggio}",
  messaggio_sondaggio_de: "Hallo {nome}, vielen Dank für Ihren Besuch im {ristorante}! Wie war es? Es dauert nur 30 Sekunden: {sondaggio}",
  messaggio_sondaggio_en: "Hi {nome}, thank you for dining at {ristorante}! How was it? It only takes 30 seconds: {sondaggio}",
  messaggio_sondaggio_es: "Hola {nome}, ¡gracias por visitar {ristorante}! ¿Qué tal fue? Solo 30 segundos: {sondaggio}",
  messaggio_sondaggio_fr: "Bonjour {nome}, merci d'être venus chez {ristorante} ! Comment cela s'est-il passé ? 30 secondes suffisent : {sondaggio}",
  nome: "",
  ordini_attivi: "0",
  ordini_max_fascia: "4",
  ordini_preparazione: "30",
  pagamento_alla_consegna: "1",
  premio_descrizione: "Un dolce o un calice di vino offerto",
  premio_descrizione_de: "Ein Dessert oder ein Glas Wein aufs Haus",
  premio_descrizione_en: "A dessert or a glass of wine on us",
  premio_descrizione_es: "Un postre o una copa de vino por cuenta de la casa",
  premio_descrizione_fr: "Un dessert ou un verre de vin offert",
  premio_soglia: "100",
  premio_validita_giorni: "90",
  prezzo_medio: "0",
  punti_euro: "1",
  punti_visita: "10",
  recensione_dopo_ore: "2",
  recensione_dopo_arrivo_ore: "3",
  promemoria_automatici: "1",
  recensioni_automatiche: "1",
  sondaggio_attivo: "0",
  telefono: "",
  // Pagina e menù possono comparire su Google (vedi indicizzazione.js).
  visibile_google: "1",
  email: "",
};

/** Moduli a pagamento e piani: ogni piano accende un gruppo di moduli. */
export const MODULI = {
  whatsapp: "WhatsApp automatico",
  fidelity: "Raccolta punti",
  gift: "Gift card",
  sondaggi: "Sondaggi dopo la visita",
  ordini: "Asporto e consegna",
};

/**
 * Piani e prezzi in centesimi. Regime forfettario: prezzi finali, senza IVA.
 * prezzo = al mese; annuale = all'anno, pari a 10 mensilità (2 mesi gratis).
 */
export const PIANI = {
  base: { nome: "Base", moduli: [], prezzo: 900, annuale: 9000 },
  pro: { nome: "Pro", moduli: ["whatsapp", "fidelity", "gift", "sondaggi"], prezzo: 1400, annuale: 14000 },
  completo: { nome: "Completo", moduli: ["whatsapp", "fidelity", "gift", "sondaggi", "ordini"], prezzo: 1900, annuale: 19000 },
};

/** Sala e orari di partenza di un ristorante nuovo, da sistemare poi nella Mappa tavoli. */
export const TAVOLI_INIZIALI = [
  ["1", 1, 2, "quadrato", 80, 80, 90, 90],
  ["2", 1, 2, "quadrato", 80, 260, 90, 90],
  ["3", 2, 4, "tondo", 300, 80, 120, 120],
  ["4", 2, 4, "tondo", 300, 300, 120, 120],
  ["5", 4, 6, "rettangolo", 540, 90, 220, 100],
  ["6", 4, 6, "rettangolo", 540, 300, 220, 100],
];

export const ORARI_INIZIALI = [2, 3, 4, 5, 6, 0].flatMap((g) => [
  [g, "Pranzo", "12:30", "14:00"],
  [g, "Cena", "19:30", "22:00"],
]);
