// Vercel Serverless Function: POST /api/remind — daily study reminders via Firebase Cloud Messaging (web push).
// Called every hour by .github/workflows/remind.yml (Vercel Hobby crons run at most once a day, so GitHub Actions does the hourly tick).
// Sends to every learner whose chosen reminder hour (in their time zone) is now, or up to two hours ago, and who has not been reminded today:
//   in the app language: "N cards due" when cards are due, otherwise a streak reminder if they have not practised today.
// Env: CRON_SECRET (shared with the GitHub workflow), FIREBASE_SERVICE_ACCOUNT (service-account JSON, server only).
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { readRecord } from "../src/pack.js";

const APP_URL = process.env.APP_URL || "https://wortschatz-4034.vercel.app";

function admin() {
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  return { db: getFirestore(), fcm: getMessaging() };
}
/** Local date "YYYY-MM-DD" and hour 0–23 in a time zone (falls back to Europe/Berlin). */
export function localNow(tz, now = new Date()) {
  let zone = tz; try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { zone = "Europe/Berlin"; }
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
const LATE = 2; // GitHub often starts the hourly run late or drops one, so a missed hour is caught up for this long
/** Is the chosen hour now, or was it missed a moment ago? */
export const isDue = (hour, chosen) => hour >= chosen && hour <= chosen + LATE;

const TEXT = {
  de: {
    cards: (n) => `${n} ${n === 1 ? "Karte" : "Karten"} fällig`, almost: "Noch ein paar Minuten – dann ist der Kasten leer.",
    keep: (n) => `Halte deine Serie von ${n} Tagen. 5 Minuten reichen.`, start: "5 Minuten reichen – los geht’s.",
    streak: (n) => `Deine Serie: ${n} Tage`, quiz: "Heute noch nicht geübt – ein kurzes Quiz hält sie am Leben.",
  },
  en: {
    cards: (n) => `${n} ${n === 1 ? "card" : "cards"} due`, almost: "A few more minutes and the box is empty.",
    keep: (n) => `Keep your ${n}-day streak. 5 minutes are enough.`, start: "5 minutes are enough – let’s go.",
    streak: (n) => `Your streak: ${n} days`, quiz: "No practice yet today – a short quiz keeps it alive.",
  },
  ar: {
    cards: (n) => `البطاقات المستحقة: ${n}`, almost: "بضع دقائق أخرى ويفرغ الصندوق.",
    keep: (n) => `حافظ على أيامك المتتالية (${n}). تكفي 5 دقائق.`, start: "تكفي 5 دقائق – هيا نبدأ.",
    streak: (n) => `أيامك المتتالية: ${n}`, quiz: "لم تتدرّب اليوم بعد – اختبار قصير يحافظ عليها.",
  },
};
/** What to say in the learner's app language (chosen as in src/main.js: S.ui, else S.lang), or null when there is nothing worth a notification. */
export function messageFor(S, date) {
  const lang = [S?.ui, S?.lang].find((l) => Object.hasOwn(TEXT, l || "")) || "en"; const T = TEXT[lang];
  const due = Object.values(S?.learn || {}).filter((L) => L && L.due <= date).length;
  const practised = (S?.hist || {})[date] > 0;
  const y = new Date(date + "T12:00:00Z"); y.setUTCDate(y.getUTCDate() - 1); const yesterday = y.toISOString().slice(0, 10);
  const streak = [date, yesterday].includes(S?.streak?.last) ? S.streak.n || 0 : 0; // a streak older than yesterday is already broken
  if (due > 0) return { lang, title: T.cards(due), body: practised ? T.almost : streak > 1 ? T.keep(streak) : T.start, url: "/#karten" };
  if (!practised && streak > 1) return { lang, title: T.streak(streak), body: T.quiz, url: "/#quiz" };
  return null;
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || (req.headers.authorization || "") !== `Bearer ${secret}`) return res.status(401).json({ error: "unauthorized" });
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return res.status(503).json({ error: "push_not_configured" });
  const { db, fcm } = admin();
  const now = new Date(); const out = { checked: 0, sent: 0, skipped: 0, removedTokens: 0 };
  const subs = await db.collection("push").where("on", "==", true).get();
  for (const doc of subs.docs) {
    out.checked++;
    const p = doc.data(); const { date, hour } = localNow(p.tz, now);
    const tokens = (p.tokens || []).filter(Boolean);
    if (!isDue(hour, Number(p.hour)) || p.last === date || !tokens.length) { out.skipped++; continue; }
    const user = await db.collection("users").doc(doc.id).get();
    const msg = messageFor(user.exists ? await readRecord(user.data()).catch(() => null) : null, date);
    if (!msg) { await doc.ref.update({ last: date }); out.skipped++; continue; }
    const r = await fcm.sendEachForMulticast({
      tokens,
      data: { title: msg.title, body: msg.body, url: msg.url, lang: msg.lang },
      webpush: { headers: { Urgency: "normal", TTL: "21600" }, fcmOptions: { link: APP_URL + msg.url } },
    });
    const dead = r.responses.map((x, i) => (!x.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(x.error?.code || "") ? tokens[i] : null)).filter(Boolean);
    out.sent += r.successCount; out.removedTokens += dead.length;
    await doc.ref.update({ last: date, tokens: tokens.filter((t) => !dead.includes(t)) });
  }
  return res.status(200).json(out);
}
