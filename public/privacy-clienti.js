// Informativa per i clienti di un ristorante: il titolare è il ristorante (nome, indirizzo e telefono
// arrivano da /api/ristorante), tavoloqui è il responsabile del trattamento. Cinque lingue, come le pagine pubbliche.
import { applicaTesti, lingua, quandoCambia, selettoreLingua } from "./lingue.js";

const FORNITORI = "Cloudflare (hosting), Resend (email), Twilio (SMS), Meta (WhatsApp), Stripe (pagamenti online)";

const TESTI = {
  it: {
    titolo: "Informativa privacy",
    sotto: "Per chi prenota, ordina o compra una gift card",
    sezioni: [
      ["Chi tratta i tuoi dati", "Titolare del trattamento è {nome}, {indirizzo}, tel. {telefono}. Il ristorante usa la piattaforma tavoloqui, che tratta i dati solo per suo conto come responsabile del trattamento."],
      ["Quali dati", "Nome, telefono, email, lingua, data, ora e numero di persone, le richieste che scrivi (anche su allergie e intolleranze), gli ordini con l'eventuale indirizzo di consegna, le gift card, i punti fedeltà e le risposte ai sondaggi."],
      ["Perché e su quale base", "Per gestire la tua prenotazione o il tuo ordine e mandarti conferme e promemoria (esecuzione del servizio richiesto). Le note su allergie e intolleranze servono solo a servirti in sicurezza. Con il tuo consenso, facoltativo e revocabile in ogni momento, il ristorante può mandarti novità e offerte e iscriverti alla raccolta punti. Dopo la visita può chiederti un parere o una recensione (legittimo interesse): puoi chiedere di non riceverne più."],
      ["Per quanto tempo", "Per il tempo necessario a gestire la prenotazione o l'ordine e per tenere lo storico delle tue visite, finché non chiedi la cancellazione. I consensi promozionali valgono finché non li revochi. I dati fiscali degli acquisti si conservano per i tempi di legge."],
      ["A chi vanno", "Solo al ristorante e ai fornitori tecnici che lo aiutano a erogare il servizio: tavoloqui e i suoi fornitori " + FORNITORI + ". Alcuni hanno sede negli Stati Uniti: i trasferimenti avvengono con il Data Privacy Framework UE-USA o con le Clausole contrattuali standard. I dati non vengono venduti."],
      ["I tuoi diritti", "Puoi chiedere al ristorante di vedere, correggere o cancellare i tuoi dati, di limitarne l'uso, di riceverli in un formato leggibile e di opporti al loro uso. Puoi revocare il consenso in ogni momento. Puoi anche presentare reclamo al Garante per la protezione dei dati personali (garanteprivacy.it)."],
    ],
    piede: "Informativa ai sensi degli artt. 13 e 14 del Regolamento UE 2016/679.",
    torna: "Torna alla pagina del ristorante",
    ristorante: "il ristorante",
  },
  en: {
    titolo: "Privacy notice",
    sotto: "For guests who book, order or buy a gift card",
    sezioni: [
      ["Who handles your data", "The data controller is {nome}, {indirizzo}, phone {telefono}. The restaurant uses the tavoloqui platform, which processes data only on its behalf as data processor."],
      ["Which data", "Name, phone, email, language, date, time and party size, any requests you write (including allergies and intolerances), orders with any delivery address, gift cards, loyalty points and survey answers."],
      ["Why and on what basis", "To manage your booking or order and send you confirmations and reminders (performance of the service you requested). Notes on allergies and intolerances are used only to serve you safely. With your optional consent, which you can withdraw at any time, the restaurant may send you news and offers and enrol you in its loyalty scheme. After your visit it may ask for your opinion or a review (legitimate interest): you can ask not to receive them."],
      ["How long", "As long as needed to handle the booking or order and to keep your visit history, until you ask for deletion. Marketing consents last until you withdraw them. Tax records of purchases are kept for the period required by law."],
      ["Who receives them", "Only the restaurant and the technical providers that help it run the service: tavoloqui and its providers Cloudflare (hosting), Resend (email), Twilio (SMS), Meta (WhatsApp), Stripe (online payments). Some are based in the United States: transfers rely on the EU-US Data Privacy Framework or Standard Contractual Clauses. Your data is never sold."],
      ["Your rights", "You can ask the restaurant to access, correct or delete your data, restrict or object to its use, and receive it in a readable format. You can withdraw consent at any time. You can also complain to the Italian Data Protection Authority (garanteprivacy.it)."],
    ],
    piede: "Notice under Articles 13 and 14 of Regulation (EU) 2016/679 (GDPR).",
    torna: "Back to the restaurant page",
    ristorante: "the restaurant",
  },
  de: {
    titolo: "Datenschutzhinweis",
    sotto: "Für Gäste, die reservieren, bestellen oder einen Gutschein kaufen",
    sezioni: [
      ["Wer Ihre Daten verarbeitet", "Verantwortlicher ist {nome}, {indirizzo}, Tel. {telefono}. Das Restaurant nutzt die Plattform tavoloqui, die die Daten nur in seinem Auftrag als Auftragsverarbeiter verarbeitet."],
      ["Welche Daten", "Name, Telefon, E-Mail, Sprache, Datum, Uhrzeit und Personenzahl, Ihre Wünsche (auch zu Allergien und Unverträglichkeiten), Bestellungen mit eventueller Lieferadresse, Gutscheine, Treuepunkte und Antworten auf Umfragen."],
      ["Zweck und Rechtsgrundlage", "Zur Verwaltung Ihrer Reservierung oder Bestellung sowie für Bestätigungen und Erinnerungen (Erfüllung des gewünschten Dienstes). Hinweise zu Allergien und Unverträglichkeiten dienen nur dazu, Sie sicher zu bedienen. Mit Ihrer freiwilligen, jederzeit widerrufbaren Einwilligung kann Ihnen das Restaurant Neuigkeiten und Angebote senden und Sie in das Treueprogramm aufnehmen. Nach dem Besuch kann es Sie um eine Meinung oder Bewertung bitten (berechtigtes Interesse): Sie können dem widersprechen."],
      ["Wie lange", "So lange, wie es für die Reservierung oder Bestellung und für Ihre Besuchshistorie nötig ist, bis Sie die Löschung verlangen. Werbeeinwilligungen gelten bis zum Widerruf. Steuerrelevante Daten werden für die gesetzliche Frist aufbewahrt."],
      ["Empfänger", "Nur das Restaurant und die technischen Dienstleister, die den Dienst ermöglichen: tavoloqui und seine Dienstleister Cloudflare (Hosting), Resend (E-Mail), Twilio (SMS), Meta (WhatsApp), Stripe (Online-Zahlungen). Einige haben ihren Sitz in den USA: Übermittlungen erfolgen auf Grundlage des EU-US Data Privacy Framework oder von Standardvertragsklauseln. Ihre Daten werden nicht verkauft."],
      ["Ihre Rechte", "Sie können vom Restaurant Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit verlangen und der Nutzung widersprechen. Sie können Einwilligungen jederzeit widerrufen und sich bei der italienischen Datenschutzbehörde beschweren (garanteprivacy.it)."],
    ],
    piede: "Hinweis gemäß Art. 13 und 14 der Verordnung (EU) 2016/679 (DSGVO).",
    torna: "Zurück zur Seite des Restaurants",
    ristorante: "das Restaurant",
  },
  fr: {
    titolo: "Politique de confidentialité",
    sotto: "Pour les clients qui réservent, commandent ou achètent une carte cadeau",
    sezioni: [
      ["Qui traite vos données", "Le responsable du traitement est {nome}, {indirizzo}, tél. {telefono}. Le restaurant utilise la plateforme tavoloqui, qui traite les données uniquement pour son compte en tant que sous-traitant."],
      ["Quelles données", "Nom, téléphone, e-mail, langue, date, heure et nombre de personnes, vos demandes (y compris allergies et intolérances), les commandes avec l'éventuelle adresse de livraison, les cartes cadeaux, les points de fidélité et les réponses aux enquêtes."],
      ["Pourquoi et sur quelle base", "Pour gérer votre réservation ou commande et vous envoyer confirmations et rappels (exécution du service demandé). Les informations sur les allergies et intolérances servent uniquement à vous servir en sécurité. Avec votre consentement, facultatif et révocable à tout moment, le restaurant peut vous envoyer des nouveautés et des offres et vous inscrire à son programme de fidélité. Après votre visite, il peut vous demander un avis (intérêt légitime) : vous pouvez demander à ne plus en recevoir."],
      ["Combien de temps", "Le temps nécessaire pour gérer la réservation ou la commande et conserver l'historique de vos visites, jusqu'à ce que vous en demandiez la suppression. Les consentements marketing valent jusqu'à leur retrait. Les données fiscales sont conservées pendant la durée légale."],
      ["Destinataires", "Uniquement le restaurant et les prestataires techniques qui l'aident à fournir le service : tavoloqui et ses prestataires Cloudflare (hébergement), Resend (e-mail), Twilio (SMS), Meta (WhatsApp), Stripe (paiements en ligne). Certains sont établis aux États-Unis : les transferts reposent sur le Data Privacy Framework UE-États-Unis ou sur les clauses contractuelles types. Vos données ne sont jamais vendues."],
      ["Vos droits", "Vous pouvez demander au restaurant l'accès, la rectification, l'effacement, la limitation, la portabilité de vos données et vous opposer à leur utilisation. Vous pouvez retirer votre consentement à tout moment et introduire une réclamation auprès de l'autorité italienne de protection des données (garanteprivacy.it)."],
    ],
    piede: "Information au sens des articles 13 et 14 du règlement (UE) 2016/679 (RGPD).",
    torna: "Retour à la page du restaurant",
    ristorante: "le restaurant",
  },
  es: {
    titolo: "Aviso de privacidad",
    sotto: "Para quien reserva, hace un pedido o compra una tarjeta regalo",
    sezioni: [
      ["Quién trata tus datos", "El responsable del tratamiento es {nome}, {indirizzo}, tel. {telefono}. El restaurante usa la plataforma tavoloqui, que trata los datos solo por su cuenta como encargado del tratamiento."],
      ["Qué datos", "Nombre, teléfono, email, idioma, fecha, hora y número de personas, tus peticiones (también sobre alergias e intolerancias), los pedidos con la posible dirección de entrega, las tarjetas regalo, los puntos de fidelidad y las respuestas a las encuestas."],
      ["Para qué y con qué base", "Para gestionar tu reserva o pedido y enviarte confirmaciones y recordatorios (ejecución del servicio solicitado). Las notas sobre alergias e intolerancias sirven solo para atenderte con seguridad. Con tu consentimiento, opcional y revocable en cualquier momento, el restaurante puede enviarte novedades y ofertas e inscribirte en su programa de puntos. Después de la visita puede pedirte tu opinión o una reseña (interés legítimo): puedes pedir no recibirlas."],
      ["Cuánto tiempo", "El tiempo necesario para gestionar la reserva o el pedido y para conservar el historial de tus visitas, hasta que pidas su supresión. Los consentimientos comerciales valen hasta que los retires. Los datos fiscales se conservan durante el plazo legal."],
      ["Quién los recibe", "Solo el restaurante y los proveedores técnicos que le ayudan a prestar el servicio: tavoloqui y sus proveedores Cloudflare (alojamiento), Resend (email), Twilio (SMS), Meta (WhatsApp), Stripe (pagos en línea). Algunos tienen sede en Estados Unidos: las transferencias se basan en el Marco de Privacidad de Datos UE-EE. UU. o en cláusulas contractuales tipo. Tus datos nunca se venden."],
      ["Tus derechos", "Puedes pedir al restaurante acceder a tus datos, rectificarlos, suprimirlos, limitar u oponerte a su uso y recibirlos en un formato legible. Puedes retirar el consentimiento en cualquier momento y presentar una reclamación ante la autoridad italiana de protección de datos (garanteprivacy.it)."],
    ],
    piede: "Información conforme a los artículos 13 y 14 del Reglamento (UE) 2016/679 (RGPD).",
    torna: "Volver a la página del restaurante",
    ristorante: "el restaurante",
  },
};

let ristorante = null;

function crea(tag, testo) {
  const el = document.createElement(tag);
  if (testo != null) el.textContent = testo;
  return el;
}

function disegna() {
  const T = TESTI[lingua()] ?? TESTI.it;
  const dati = {
    nome: ristorante?.nome || T.ristorante,
    indirizzo: ristorante?.indirizzo || "—",
    telefono: ristorante?.telefono || "—",
  };
  const riempi = (s) => s.replace(/\{(\w+)\}/g, (_, k) => dati[k] ?? "");
  document.title = ristorante?.nome ? `${T.titolo} · ${ristorante.nome}` : T.titolo;
  document.getElementById("titolo").textContent = T.titolo;
  document.getElementById("sottotitolo").textContent = ristorante?.nome ? `${ristorante.nome} · ${T.sotto}` : T.sotto;
  document.getElementById("testo").replaceChildren(...T.sezioni.flatMap(([h, p]) => [crea("h2", h), crea("p", riempi(p))]));
  const torna = crea("a", T.torna);
  torna.href = "/";
  document.getElementById("piede").replaceChildren(crea("p", T.piede), torna);
}

quandoCambia(disegna);
selettoreLingua(document.getElementById("scelta-lingua"));
applicaTesti();
disegna();
fetch("/api/ristorante")
  .then((r) => (r.ok ? r.json() : null))
  .then((r) => {
    ristorante = r;
    disegna();
  })
  .catch(() => {});
