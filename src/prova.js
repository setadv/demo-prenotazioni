import { emailPiattaforma, inviaEmail } from "./notifiche.js";
import { PIANI } from "./predefiniti.js";
import { registra } from "./ristoranti.js";
import { emailValida, oraRoma } from "./util.js";

/** Abbonamenti Stripe per cui la fine della prova non richiede più nulla al ristoratore. */
const IN_REGOLA = ["trialing", "active", "past_due", "unpaid", "paused"];

/**
 * Quale avviso spetta, dati i giorni che mancano. Ogni fase dura qualche giorno, così un invio
 * non riuscito si ritenta; chi è scaduto da più di 3 giorni non riceve più nulla.
 */
export function faseAvviso(giorni) {
  if (giorni >= 4 && giorni <= 7) return "sette_giorni";
  if (giorni >= 1 && giorni <= 3) return "tre_giorni";
  if (giorni <= -1 && giorni >= -3) return "finita";
  return null;
}

const euro = (centesimi) => `${(centesimi / 100).toLocaleString("it-IT", { minimumFractionDigits: centesimi % 100 ? 2 : 0 })} €`;
const dataIt = (iso) => new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${iso}T12:00:00Z`));

function componi(env, r, nome, giorni) {
  const finita = giorni < 0;
  const manca = giorni === 1 ? "manca 1 giorno" : `mancano ${giorni} giorni`;
  const p = PIANI[r.piano];
  const righe = [
    `Ciao${nome ? ` ${nome}` : ""},`,
    "",
    finita
      ? `la prova gratuita di ${r.nome} è finita il ${dataIt(r.prova_fino)}. Da allora i tuoi clienti non possono più prenotare online.`
      : `${manca} alla fine della prova gratuita di ${r.nome}. Dopo il ${dataIt(r.prova_fino)}, senza un abbonamento, i tuoi clienti non potranno più prenotare online.`,
    "",
    // Stripe non accetta prove più corte di due giorni: sotto i tre il pagamento può partire subito.
    finita
      ? "Non hai perso nulla: prenotazioni, clienti e menù sono ancora nel pannello. Attiva l'abbonamento e la tua pagina riparte subito."
      : giorni >= 3
        ? "Puoi attivare l'abbonamento già ora: non paghi nulla fino alla fine della prova."
        : "Attiva l'abbonamento per non interrompere le prenotazioni.",
    "",
  ];
  if (p) righe.push(`Il tuo piano: ${p.nome}, ${euro(p.prezzo)} al mese oppure ${euro(p.annuale)} all'anno`, "");
  if (env.SITO_URL) righe.push(`Attiva l'abbonamento: ${String(env.SITO_URL).replace(/\/$/, "")}/admin#account`, "");
  righe.push("Se non vuoi continuare non devi fare nulla: non ti addebitiamo niente.", "", "Hai dubbi? Rispondi a questa email.", "", "Il team di tavoloqui");
  const oggetto = finita ? `La prova di ${r.nome} è finita` : `Prova di ${r.nome}: ${manca}`;
  return { oggetto, testo: righe.join("\n") };
}

/**
 * Avvisa il titolare che la prova sta per finire (7 e 3 giorni prima) o è finita (il giorno dopo).
 * Gira con il Cron Trigger, tra le 10 e le 18. Non scrive a chi ha già un abbonamento
 * né a chi non ha confermato l'email: quell'indirizzo potrebbe non essere suo.
 */
export async function elaboraFineProva(env, quando = new Date()) {
  let inviati = 0;
  try {
    if (!env.RESEND_API_KEY || !env.EMAIL_MITTENTE) return 0;
    const adesso = oraRoma(quando);
    if (adesso.minuti < 10 * 60 || adesso.minuti >= 18 * 60) return 0;
    const { results } = await env.DB.prepare(
      `SELECT r.id, r.nome, r.piano, r.prova_fino, r.abbonamento_stato, r.contatto_nome, r.contatto_email,
         (SELECT u.email FROM utenti u WHERE u.ristorante_id = r.id AND u.ruolo = 'titolare' AND u.attivo = 1 ORDER BY u.creato_il LIMIT 1) AS email,
         (SELECT u.nome FROM utenti u WHERE u.ristorante_id = r.id AND u.ruolo = 'titolare' AND u.attivo = 1 ORDER BY u.creato_il LIMIT 1) AS nome_titolare
       FROM ristoranti r
       WHERE r.stato = 'prova' AND r.prova_fino IS NOT NULL AND r.email_da_confermare = 0`,
    ).all();
    for (const r of results) {
      const giorni = Math.round((Date.parse(r.prova_fino) - Date.parse(adesso.data)) / 86400000);
      const fase = faseAvviso(giorni);
      const email = r.email || r.contatto_email;
      if (!fase || IN_REGOLA.includes(r.abbonamento_stato) || !emailValida(email)) continue;
      // Si prenota l'invio in un'unica istruzione: due esecuzioni contemporanee non mandano due avvisi.
      const presa = await env.DB.prepare("INSERT OR IGNORE INTO avvisi_prova (ristorante_id, prova_fino, fase, inviato_il) VALUES (?, ?, ?, ?)")
        .bind(r.id, r.prova_fino, fase, new Date().toISOString())
        .run();
      if (!presa.meta.changes) continue;
      const { oggetto, testo } = componi(env, r, r.email ? r.nome_titolare : r.contatto_nome, giorni);
      try {
        await inviaEmail(env, email, oggetto, testo, { rispondiA: emailPiattaforma(env) });
      } catch {
        // Il motivo è già nei log (inviaEmail); si libera la prenotazione e si ritenta al prossimo giro.
        await env.DB.prepare("DELETE FROM avvisi_prova WHERE ristorante_id = ? AND prova_fino = ? AND fase = ?").bind(r.id, r.prova_fino, fase).run();
        continue;
      }
      inviati += 1;
      await registra(env, { ristorante: r.id, autore: "Sistema", azione: "avviso_prova", dettaglio: `${r.nome}: «${oggetto}» a ${email}` });
    }
  } catch (e) {
    console.error("Avvisi di fine prova non elaborati", e);
  }
  return inviati;
}
