import { esc } from "./visuals.js";
import { tt, uiLang } from "./i18n.js";
// Guided tour (spotlight on each part of the screen) and per-page help, in the interface language.
// [[Kenne ich]] in a text stands for the label with that German name, so help and screen always use the same words.
import * as St from "./state.js";

const T = (de, en, ar) => ({ de, en, ar });
const L = uiLang;
const say = (o) => esc(o[L()]).replace(/\[\[(.+?)\]\]/g, (_, k) => tt(k));
const UI = {
  next: T("Weiter", "Next", "التالي"), back: T("Zurück", "Back", "رجوع"), skip: T("Tour überspringen", "Skip tour", "تخطّي الجولة"), done: T("Los geht’s", "Let’s start", "لنبدأ"),
  of: T("von", "of", "من"), tour: T("Geführte Tour starten", "Start the guided tour", "ابدأ الجولة التعريفية"),
};

/* ---------- guided tour ---------- */
const STEPS = [
  { view: "heute", sel: null, t: T("Willkommen bei Wortschatz 4034", "Welcome to Wortschatz 4034", "مرحبًا بك في Wortschatz 4034"), b: T(
    "Du lernst die 4.034 häufigsten deutschen Wörter – rund 85 % alltäglicher Texte – und dazu den Wortschatz für die Fachsprachprüfung. Diese Tour zeigt dir in einer Minute alles Wichtige.",
    "You learn the 4,034 most frequent German words – about 85% of everyday texts – plus exam vocabulary for the Fachsprachprüfung. This tour shows you every part in one minute.",
    "تتعلم هنا أكثر 4034 كلمة ألمانية استخدامًا – وهي تغطي نحو 85% من النصوص اليومية – بالإضافة إلى مفردات امتحان اللغة الطبية (Fachsprachprüfung). هذه الجولة تعرّفك بكل جزء في دقيقة واحدة.") },
  { view: "heute", sel: ".langseg", t: T("Sprache der App", "App language", "لغة التطبيق"), b: T(
    "DE, EN und ع stellen Menüs, Knöpfe und Hinweise um. Mit EN oder ع erscheinen auch die Bedeutungen in dieser Sprache. Auf dem Handy findest du die Wahl hinter dem Profil-Symbol.",
    "DE, EN and ع switch the menus, buttons and hints. With EN or ع the word meanings appear in that language too. On a phone you find this behind the profile icon.",
    "أزرار DE وEN وع تغيّر لغة القوائم والأزرار والإرشادات. ومع EN أو ع تظهر معاني الكلمات بتلك اللغة أيضًا. على الهاتف تجد هذا الخيار خلف أيقونة الحساب.") },
  { view: "heute", sel: "#accountBtn", t: T("Dein Konto", "Your account", "حسابك"), b: T(
    "Melde dich mit Google oder E-Mail an. Dann ist dein Fortschritt auf Handy und Laptop gleich, KI-Beispielsätze werden geladen und du kannst Duelle gegen Freunde spielen. Hier stellst du auch die Sprache ein.",
    "Sign in with Google or e-mail. Then your progress syncs between phone and laptop, AI example sentences load, and you can play duels with friends. The language is set here too.",
    "سجّل الدخول عبر Google أو البريد الإلكتروني. عندها يتزامن تقدّمك بين الهاتف والحاسوب، وتظهر جمل الأمثلة المولّدة بالذكاء الاصطناعي، ويمكنك منافسة أصدقائك. ومن هنا تختار اللغة أيضًا.") },
  { view: "heute", sel: "#dock", t: T("Fünf Bereiche", "Five sections", "خمسة أقسام"), b: T(
    "[[Heute]]: die neuen Wörter des Tages. [[Themen]]: Lektionen nach Thema und die FSP-Pakete. [[Üben]]: Übungen und Spiele. [[Wörter]]: Wörterbuch und eigene Wörter. [[Fortschritt]]: Statistik und Einstellungen.",
    "[[Heute]]: the day’s new words. [[Themen]]: lessons by topic and the FSP packs. [[Üben]]: exercises and games. [[Wörter]]: dictionary and your own words. [[Fortschritt]]: statistics and settings.",
    "[[Heute]]: كلمات اليوم الجديدة. [[Themen]]: دروس حسب الموضوع وحزم امتحان FSP. [[Üben]]: التمارين والألعاب. [[Wörter]]: القاموس وكلماتك الخاصة. [[Fortschritt]]: الإحصائيات والإعدادات.") },
  { view: "heute", sel: ".levels", when: () => !St.S.start, t: T("Wähle dein Startniveau", "Choose your start level", "اختر مستوى البداية"), b: T(
    "Nimm dein jetziges Niveau: A1 beginnt beim häufigsten Wort, B1 bei Wort 900, C1 bei Wort 2.500. Der Start liegt absichtlich niedrig, damit Lücken auffallen. Später änderst du ihn in den Einstellungen.",
    "Pick your present level: A1 starts with the most common word, B1 at word 900, C1 at word 2,500. The start is set low on purpose, so gaps show up. You can change it later in the settings.",
    "اختر مستواك الحالي: A1 يبدأ من أكثر كلمة شيوعًا، وB1 من الكلمة 900، وC1 من الكلمة 2500. البداية منخفضة عمدًا لتظهر الثغرات. ويمكنك تغييره لاحقًا من الإعدادات.") },
  { view: "heute", sel: ".plan", when: () => !!St.S.start, t: T("Dein Plan für heute", "Your plan for today", "خطتك لليوم"), b: T(
    "Neue Wörter ansehen, fällige Karten wiederholen, dann ein Quiz oder die nächste Lektion. Der große Knopf führt immer zum nächsten offenen Schritt. Oben siehst du, wie viel heute geschafft ist und wie viele Tage du in Folge übst.",
    "Look at the new words, review the cards that are due, then take a quiz or the next lesson. The big button always leads to the next open step. Above it you see what is done today and how many days in a row you have practised.",
    "اطّلع على الكلمات الجديدة، وراجع البطاقات المستحقة، ثم خُض اختبارًا أو الدرس التالي. الزر الكبير يأخذك دائمًا إلى الخطوة التالية. وفي الأعلى ترى ما أنجزته اليوم وعدد أيام تدريبك المتتالية.") },
  { view: "heute", sel: ".wrow", when: () => !!St.S.start, t: T("Ein Wort, alles Wichtige", "One word, everything you need", "كل ما تحتاجه عن الكلمة"), b: T(
    "Bild, Artikel in Farbe (der blau · die rot · das gelb), Bedeutung und Häufigkeit. Der Lautsprecher liest vor. [[Kenne ich]] heißt: Du kannst es schon. Das Wort bleibt markiert in der Liste, kommt aber nicht in den Karteikasten. Antippen zeigt einen Alltagssatz und einen Satz aus der Klinik.",
    "Picture, the article in colour (der blue · die red · das yellow), meaning and frequency. The speaker reads it aloud. “[[Kenne ich]]” means you already know it: it stays in the list, marked, but skips the card box. Tap the word for an everyday sentence and one from the hospital.",
    "صورة، وأداة التعريف بلون مميز (der أزرق · die أحمر · das أصفر)، والمعنى ومدى الشيوع. زر السماعة ينطق الكلمة. زر «[[Kenne ich]]» يعني أنك تعرفها: تبقى في القائمة مع علامة لكنها لا تدخل صندوق البطاقات. اضغط الكلمة لرؤية جملة يومية وجملة من المستشفى.") },
  { view: "themen", sel: ".themes", t: T("Themen und Prüfungspakete", "Topics and exam packs", "المواضيع وحزم الامتحان"), b: T(
    "Wörter nach Situation, in Lektionen von etwa 10, von leicht nach schwer. Das bleibt besser hängen als Zufallslisten. Mach ein Thema mit [[Als Lernweg wählen]] zur Quelle deiner neuen Wörter. Hier sind auch die FSP-Pakete, und die KI baut Themen nach deinem Wunsch.",
    "Words grouped by situation, in lessons of about 10 from easy to hard. That sticks better than random lists. “[[Als Lernweg wählen]]” makes a topic the source of your new words. The FSP packs are here too, and the AI can build a topic from your own request.",
    "الكلمات مجمّعة حسب المواقف في دروس من نحو 10 كلمات، من السهل إلى الصعب، وهذا أثبت في الذاكرة من القوائم العشوائية. زر «[[Als Lernweg wählen]]» يجعل الموضوع مصدر كلماتك الجديدة. وهنا أيضًا حزم امتحان FSP، ويمكن للذكاء الاصطناعي بناء موضوع بحسب طلبك.") },
  { view: "ueben", sel: ".modes", t: T("Übungen und Spiele", "Exercises and games", "التمارين والألعاب"), b: T(
    "[[Karteikarten]]: Wiederholung im richtigen Abstand. [[Schreiben]]: Bedeutung sehen, deutsches Wort mit Artikel tippen. [[Schnell-Quiz]]: 10 kurze Fragen. der · die · das: Artikel üben. Zu zweit: [[Erklär’s!]] an einem Handy und [[Wort-Duell]] online.",
    "[[Karteikarten]]: spaced repetition. [[Schreiben]]: see the meaning, type the German word with its article. [[Schnell-Quiz]]: 10 short questions. der · die · das: article training. For two: [[Erklär’s!]] on one phone and [[Wort-Duell]] online.",
    "[[Karteikarten]]: المراجعة المتباعدة. [[Schreiben]]: ترى المعنى وتكتب الكلمة الألمانية مع أداة التعريف. [[Schnell-Quiz]]: عشرة أسئلة قصيرة. der · die · das: تدريب على أدوات التعريف. ولشخصين: [[Erklär’s!]] على هاتف واحد، و[[Wort-Duell]] عبر الإنترنت.") },
  { view: "woerter", sel: "#q", t: T("Wörterbuch und eigene Wörter", "Dictionary and your own words", "القاموس وكلماتك الخاصة"), b: T(
    "Suche auf Deutsch, Englisch oder Arabisch oder nach Rang (#120). Unter [[Meine Wörter]] gibst du eigene Wörter ein. Sie werden automatisch mit dem Wörterbuch verbunden. Oder die KI schlägt Wörter zu einem Thema vor.",
    "Search in German, English or Arabic, or by rank (#120). Under “[[Meine Wörter]]” you add your own words. They are matched to the dictionary automatically. Or let the AI suggest words for a topic.",
    "ابحث بالألمانية أو الإنجليزية أو العربية، أو برقم الترتيب (#120). ومن «[[Meine Wörter]]» تضيف كلماتك الخاصة وتُربط بالقاموس تلقائيًا، أو يقترح الذكاء الاصطناعي كلمات لموضوع ما.") },
  { view: "stand", sel: "#mapHost", t: T("Dein Fortschritt", "Your progress", "تقدّمك"), b: T(
    "Jedes Kästchen ist ein Wort, Rang 1 oben links. Sieh zu, wie sich die Karte füllt. Auf dieser Seite sind auch Gedächtnis, Aktivität und Rangliste, und das Zahnrad öffnet die Einstellungen.",
    "Every square is one word, rank 1 at the top left. Watch the map fill up. This page also shows memory, activity and the leaderboard, and the gear opens the settings.",
    "كل مربع يمثل كلمة، والترتيب 1 في أعلى اليسار. شاهد الخريطة وهي تمتلئ. وفي هذه الصفحة أيضًا الذاكرة والنشاط ولوحة المتصدرين، ورمز الترس يفتح الإعدادات.") },
  { view: "heute", sel: "#helpBtn", t: T("Hilfe ist immer hier", "Help is always here", "المساعدة دائمًا هنا"), b: T(
    "Das Fragezeichen erklärt die Seite, auf der du gerade bist, Knopf für Knopf. Tipp: Jeden Tag 10 neue Wörter und die fälligen Karten bringen mehr als eine lange Sitzung pro Woche.",
    "The question mark explains the page you are on, button by button. Tip: 10 new words plus your due cards every day beats a long session once a week.",
    "علامة الاستفهام تشرح الصفحة التي أنت فيها، زرًا زرًا. نصيحة: عشر كلمات جديدة مع البطاقات المستحقة كل يوم أفضل من جلسة طويلة مرة في الأسبوع.") },
];

let step = -1, steps = [], onEnd = null;
/** First match that is actually on screen (e.g. the language switch is only in the top bar on wider screens). */
const visibleEl = (sel) => [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length) || null;
const $ = (id) => document.getElementById(id);
export function startTour(after) {
  steps = STEPS.filter((s) => !s.when || s.when()); step = 0; onEnd = after || null;
  markTourSeen(); // remembered as soon as it starts: closing the app mid-tour must not bring it back
  if (!$("tour")) {
    const el = document.createElement("div"); el.id = "tour"; el.className = "tour";
    el.innerHTML = `<div class="tour-hole" id="tourHole"></div><div class="tour-card" id="tourCard" role="dialog" aria-modal="true" aria-live="polite"></div>`;
    document.body.appendChild(el);
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-tour]"); if (b) go(b.dataset.tour); });
    addEventListener("resize", () => place()); addEventListener("scroll", () => place(), { passive: true });
    document.addEventListener("keydown", (e) => { if (step < 0) return; if (e.key === "Escape") go("end"); if (e.key === "ArrowRight") go(L() === "ar" ? "prev" : "next"); if (e.key === "ArrowLeft") go(L() === "ar" ? "next" : "prev"); });
  }
  $("tour").hidden = false; show();
}
function go(a) {
  if (a === "next") step++; else if (a === "prev") step = Math.max(0, step - 1); else step = steps.length;
  if (step >= steps.length) { $("tour").hidden = true; step = -1; markTourSeen(); onEnd?.(); return; }
  show();
}
function show() {
  const s = steps[step]; const cur = (location.hash || "#heute").slice(1).split("/")[0] || "heute";
  if (s.view && s.view !== cur) { location.hash = s.view; setTimeout(show, 260); return; }
  const card = $("tourCard");
  card.innerHTML = `<div class="tour-top"><span class="small muted">${step + 1} ${say(UI.of)} ${steps.length}</span><button class="btn ghost" data-tour="end">${say(UI.skip)}</button></div>
    <h3>${say(s.t)}</h3><p>${say(s.b)}</p>
    <div class="tour-nav">${step ? `<button class="btn" data-tour="prev">${say(UI.back)}</button>` : "<span></span>"}<button class="btn primary" data-tour="next">${step === steps.length - 1 ? say(UI.done) : say(UI.next)}</button></div>`;
  const target = s.sel && visibleEl(s.sel);
  if (target) target.scrollIntoView({ block: "center", behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
  requestAnimationFrame(() => place());
  card.querySelector('[data-tour="next"]').focus({ preventScroll: true });
}
function place() {
  if (step < 0 || !steps[step]) return;
  const s = steps[step]; const hole = $("tourHole"), card = $("tourCard");
  const target = s.sel && visibleEl(s.sel);
  const tour = $("tour"); tour.classList.toggle("dim", !target);
  if (!target) { hole.style.display = "none"; card.style.cssText = ""; card.classList.add("center"); return; }
  card.classList.remove("center");
  const r = target.getBoundingClientRect(); const pad = 6;
  Object.assign(hole.style, { display: "block", left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
  if (innerWidth <= 720) { card.style.cssText = ""; card.classList.add("sheet-mode"); if (r.top > innerHeight / 2) card.classList.add("top"); else card.classList.remove("top"); return; }
  card.classList.remove("sheet-mode", "top");
  const cw = Math.min(380, innerWidth - 32); const ch = card.offsetHeight || 220;
  let top = r.bottom + 12; if (top + ch > innerHeight - 12) top = Math.max(12, r.top - ch - 12);
  let left = Math.min(Math.max(16, r.left + r.width / 2 - cw / 2), innerWidth - cw - 16);
  card.style.cssText = `width:${cw}px;left:${left}px;top:${top}px`;
}
/** Welcome + tour run once per learner, not per device or app version: the flag lives in this browser
 *  (localStorage) and in the synced learning state (S.onboarded), and anyone with progress has clearly started already. */
const hasProgress = () => !!(St.S.start || St.S.onboarded || Object.keys(St.S.learn || {}).length || Object.keys(St.S.known || {}).length);
export const tourSeen = () => { try { if (localStorage.getItem("wz-tour") === "1") return true; } catch { return true; } return hasProgress(); };
export function markTourSeen() {
  try { localStorage.setItem("wz-tour", "1"); } catch {}
  if (St.S.onboarded) return;
  St.S.onboarded = 1;
  // Only sync when there is real progress: saving a blank state would look newer than the cloud copy on a new device.
  if (St.S.start) St.save();
}

/* ---------- welcome: pick the language of the app ---------- */
export function welcomeHTML() {
  return `<div class="welcome"><img src="/icons/icon.svg" alt="" width="56" height="56"><h2>Wortschatz 4034</h2>
    <p class="muted">Choose your language<br><span class="ar" lang="ar" dir="rtl">اختر لغتك</span><br><span lang="de">Wähle deine Sprache</span></p>
    <div class="welcome-langs"><button class="btn big" lang="en" data-welcome="en">English</button><button class="btn big ar" lang="ar" data-welcome="ar">العربية</button><button class="btn big" lang="de" data-welcome="de">Deutsch</button></div>
    <button class="btn ghost" data-welcome="skip">${tt("Ohne Einführung starten")}</button></div>`;
}

/* ---------- help per page: what each button does ---------- */
const HELP = {
  heute: { t: T("Heute: die Wörter des Tages", "Today: the day’s words", "اليوم: كلمات اليوم"), items: [
    ["[[Kenne ich]]", T("Du kannst das Wort schon. Es bleibt markiert in der Liste und wird an einem späteren Tag einmal geprüft. Weißt du es dann nicht, kommt es in deine Karten.", "You already know the word. It stays in the list, marked, and is checked once on a later day. If you miss it then, it goes to your cards.", "تعرف الكلمة مسبقًا. تبقى في القائمة مع علامة ويُتحقّق منها مرة في يوم لاحق، وإذا أخطأت فيها تنتقل إلى بطاقاتك.")],
    ["[[Vorlesen]]", T("Der Lautsprecher liest Wort oder Satz vor. Stimme und Tempo stellst du in den Einstellungen ein.", "The speaker reads the word or sentence aloud. Voice and speed are in the settings.", "زر السماعة ينطق الكلمة أو الجملة. الصوت والسرعة في الإعدادات.")],
    ["+ 10", T("Noch mehr neue Wörter für heute.", "More new words for today.", "كلمات جديدة إضافية لليوم.")],
    ["[[Dein Plan für heute]]", T("Die Schritte des Tages. Der große Knopf öffnet den nächsten offenen Schritt, zum Beispiel deine fälligen Karten.", "The steps of the day. The big button opens the next open step, for example the cards that are due.", "خطوات اليوم. الزر الكبير يفتح الخطوة التالية، مثل البطاقات المستحقة.")],
    ["[[Lernweg]]", T("Woher neue Wörter kommen: aus der Häufigkeitsliste oder aus einem Thema. Antippen ändert ihn.", "Where new words come from: the frequency list or a topic you chose. Tap it to change.", "مصدر الكلمات الجديدة: قائمة الشيوع أو موضوع اخترته. اضغط عليه للتغيير.")],
    ["[[Klinik]]", T("Ein Satz aus dem Krankenhaus oder dem Arztgespräch, passend zur FSP.", "A sentence from the hospital or a doctor–patient talk, made for the FSP.", "جملة من المستشفى أو من حوار الطبيب مع المريض، مفيدة لامتحان FSP.")],
    ["A1–C1", T("Dein Startpunkt in der Häufigkeitsliste. Du wählst ihn einmal und änderst ihn in den Einstellungen.", "Your starting point in the frequency list. You choose it once and can change it in the settings.", "نقطة بدايتك في قائمة الشيوع. تختارها مرة واحدة ويمكنك تغييرها من الإعدادات.")],
  ] },
  themen: { t: T("Themen: nach Situation lernen", "Topics: learn by situation", "المواضيع: التعلّم حسب الموقف"), items: [
    ["[[Prüfungsvorbereitung]]", T("FSP-Pakete für Ärzte (Ärztekammer Nordrhein) und Zahnärzte (Zahnärztekammer Nordrhein), nach Prüfungsteilen geordnet.", "FSP packs for doctors (Ärztekammer Nordrhein) and dentists (Zahnärztekammer Nordrhein), ordered by exam part.", "حزم امتحان FSP للأطباء (Ärztekammer Nordrhein) ولأطباء الأسنان (Zahnärztekammer Nordrhein)، مرتبة حسب أجزاء الامتحان.")],
    ["[[Thema erstellen]]", T("Beschreib, was du brauchst. Die KI baut Lektionen, bekannte Wörter werden verknüpft. Sieh dir die Vorschau an, dann [[Thema speichern]].", "Describe what you need. The AI builds lessons; words already in the dictionary are linked. Check the preview, then “[[Thema speichern]]”.", "صف ما تحتاجه. يبني الذكاء الاصطناعي الدروس، وتُربط الكلمات الموجودة في القاموس. راجع المعاينة ثم اضغط «[[Thema speichern]]».")],
    ["[[Nach Häufigkeit lernen]]", T("Neue Wörter kommen wieder in der normalen Reihenfolge, die häufigsten zuerst.", "Your daily new words go back to the plain frequency order.", "تعود الكلمات اليومية الجديدة إلى ترتيب الشيوع العادي.")],
    ["[[Lernen]]", T("Zeigt die rund 10 Wörter einer Lektion nacheinander, dann ein kurzes Quiz. Die Wörter kommen in den Karteikasten.", "Shows the lesson’s roughly 10 words one by one, then a mini-quiz. The words go into your card box.", "يعرض كلمات الدرس (نحو 10) واحدة تلو الأخرى، ثم اختبارًا قصيرًا. تُضاف الكلمات إلى صندوق البطاقات.")],
    ["[[Als Lernweg wählen]]", T("Ab jetzt kommen die neuen Wörter des Tages aus diesem Thema.", "From now on your daily new words come from this topic.", "من الآن تأتي كلماتك اليومية الجديدة من هذا الموضوع.")],
    ["[[Quiz zum Thema]]", T("Gemischte Fragen: Bedeutung, Hören, Lückensätze, Artikel und Plural. Was du zweimal richtig hattest, musst du tippen.", "Mixed questions: meaning, listening, sentence gaps, article and plural. A word you got right twice has to be typed.", "أسئلة متنوعة: المعنى، الاستماع، الفراغ في الجملة، الأداة والجمع. الكلمة التي أصبت فيها مرتين تُطلب كتابتها.")],
  ] },
  ueben: { t: T("Üben", "Practice", "التدريب"), items: [
    ["[[Karteikarten]]", T("Wiederholung im richtigen Abstand (FSRS): umdrehen, dann bewerten: [[Nochmal]], [[Schwer]], [[Gut]] oder [[Leicht]].", "Spaced repetition (FSRS): flip the card, then rate how well you knew it: [[Nochmal]], [[Schwer]], [[Gut]] or [[Leicht]].", "مراجعة متباعدة (FSRS): اقلب البطاقة ثم قيّم معرفتك بها: [[Nochmal]] أو [[Schwer]] أو [[Gut]] أو [[Leicht]].")],
    ["[[Schreiben]]", T("Bedeutung sehen, deutsches Wort tippen, Nomen mit Artikel. Kleine Tippfehler und richtige Synonyme zählen.", "See the meaning, type the German word, nouns with their article. Small typos and correct synonyms count.", "ترى المعنى وتكتب الكلمة الألمانية، والأسماء مع أداة التعريف. تُقبل الأخطاء الإملائية البسيطة والمرادفات الصحيحة.")],
    ["[[Schnell-Quiz]]", T("10 Fragen mit 4 Antworten. Die falschen Antworten stammen aus demselben Thema, Raten hilft also nicht.", "10 questions, 4 answers. Wrong answers come from the same topic, so guessing does not help.", "عشرة أسئلة بأربعة خيارات. الخيارات الخاطئة من الموضوع نفسه، فلا يفيد التخمين.")],
    ["[[Sätze]]", T("Vom Wort zum Satz: Reihenfolge, Lücken mit Artikel und Kasus, eigene Sätze mit KI-Korrektur und FSP-Satzmuster.", "From word to sentence: put words in order, fill article and case gaps, write your own sentence and get it corrected by the AI, and drill FSP sentence patterns.", "من الكلمة إلى الجملة: رتّب الكلمات، واملأ فراغات الأداة والإعراب، واكتب جملتك ليصحّحها الذكاء الاصطناعي، وتدرّب على أنماط جمل FSP.")],
    ["der · die · das", T("20 Nomen: Wähle den richtigen Artikel (Tasten 1, 2, 3 am Laptop).", "20 nouns: pick the right article (keys 1, 2, 3 on a laptop).", "عشرون اسمًا: اختر أداة التعريف الصحيحة (المفاتيح 1 و2 و3 على الحاسوب).")],
    ["[[Patientengespräch]]", T("Anamnese mit einem KI-Patienten sprechen, aufschreiben und korrigieren lassen, wie in Teil 1 und 2 der FSP.", "Take a history aloud from an AI patient, write it up and get corrections, as in parts 1 and 2 of the FSP.", "خذ السيرة المرضية شفهيًا من مريض افتراضي ثم اكتبها واحصل على التصحيح، كما في الجزأين 1 و2 من FSP.")],
    ["[[Erklär’s!]]", T("Zwei Teams, ein Handy: Erklär das Wort auf Deutsch, ohne es zu sagen. Dein Team rät, bis die Zeit um ist.", "Two teams, one phone: explain the word in German without saying it. Your team guesses before time runs out.", "فريقان وهاتف واحد: اشرح الكلمة بالألمانية دون أن تذكرها، ويخمّن فريقك قبل انتهاء الوقت.")],
    ["[[Wort-Duell]]", T("Duell erstellen und Link oder Code teilen. Beide beantworten dieselben 10 Fragen. Dafür brauchst du ein Konto.", "Create a duel and share the link or the 6-letter code. Both answer the same 10 questions. Needs an account.", "أنشئ مبارزة وشارك الرابط أو الرمز. يجيب الطرفان عن الأسئلة العشرة نفسها. يتطلب حسابًا.")],
  ] },
  patient: { t: T("Patientengespräch: Simulation", "Patient interview: spoken simulation", "محادثة مع مريض: محاكاة شفهية"), items: [
    ["[[Sprechen]] / [[Senden]]", T("Tippe auf [[Sprechen]], stell deine Frage laut, dann [[Senden]]. Nach der Antwort geht das Mikrofon wieder an. Du kannst den Text vorher verbessern oder tippen.", "Tap “[[Sprechen]]”, ask your question aloud, then “[[Senden]]”. After the answer the microphone switches on again. You can correct the text before sending, or type.", "اضغط «[[Sprechen]]» واطرح سؤالك بصوت مسموع ثم «[[Senden]]». بعد الإجابة يعمل الميكروفون من جديد. يمكنك تصحيح النص قبل الإرسال أو الكتابة.")],
    ["[[Mitlesen]]", T("Antworten hörst du zuerst nur, wie in der Prüfung. Das Auge zeigt den Text einer Antwort, [[Mitlesen]] zeigt alle.", "Answers are only spoken at first, as in the exam. The eye shows the text of one answer, “[[Mitlesen]]” shows all.", "الإجابات مسموعة فقط في البداية كما في الامتحان. رمز العين يُظهر نص إجابة واحدة، و«[[Mitlesen]]» يُظهر الكل.")],
    ["[[Zur Dokumentation]]", T("Beendet das Gespräch und öffnet den Anamnesebogen. Das Gespräch siehst du dann nicht mehr. Mach dir Notizen auf Papier.", "Ends the conversation and opens the history form (Anamnesebogen). You no longer see the conversation, so take notes on paper.", "ينهي المحادثة ويفتح نموذج السيرة المرضية (Anamnesebogen). لن ترى المحادثة بعدها، فدوّن ملاحظاتك على ورقة.")],
    ["[[Korrektur]]", T("Fehler mit Regel, vergessene Fragen, Fachbegriffe und eine korrigierte Fassung. Die Einstufung schätzt die KI, sie ist kein Prüfungsergebnis.", "Mistakes with the rule, questions you missed, medical terms and a corrected version. The level is an AI estimate, not an exam result.", "الأخطاء مع القاعدة، والأسئلة التي نسيتها، والمصطلحات الطبية، ونسخة مصحّحة. المستوى تقدير من الذكاء الاصطناعي وليس نتيجة امتحان.")],
    ["Windows + H", T("Geht die Spracherkennung in der Windows-App nicht: ins Textfeld klicken und mit Windows + H diktieren, oder die Seite in Edge öffnen.", "If speech recognition does not work in the Windows app: click the text field and press Windows + H to dictate, or open the page in Edge.", "إذا لم يعمل التعرف على الكلام في تطبيق ويندوز: انقر حقل النص واضغط Windows + H للإملاء، أو افتح الصفحة في Edge.")],
  ] },
  karten: { t: T("Karteikarten", "Flashcards", "البطاقات التعليمية"), items: [
    ["DE → EN / EN → DE", T("Richtung der Frage: zuerst Deutsch, zuerst die Übersetzung oder zuerst das Bild.", "Direction of the question: German first, translation first, or picture first.", "اتجاه السؤال: الألمانية أولًا، أو الترجمة أولًا، أو الصورة أولًا.")],
    ["[[Antwort zeigen]]", T("Karte antippen oder Leertaste drücken.", "Tap the card or press Space.", "اضغط على البطاقة أو مفتاح المسافة.")],
    ["[[Nochmal]] · [[Schwer]] · [[Gut]] · [[Leicht]]", T("Bewerte deine Antwort. Unter jedem Knopf steht, wann die Karte wiederkommt. Tasten 1 bis 4. Auf dem Handy: nach links wischen = [[Nochmal]], nach rechts = [[Gut]].", "Rate your answer. Each button shows when the card comes back. Keys 1 to 4. On a phone: swipe left = [[Nochmal]], swipe right = [[Gut]].", "قيّم إجابتك. تحت كل زر موعد عودة البطاقة. المفاتيح من 1 إلى 4. وعلى الهاتف: السحب يسارًا = [[Nochmal]]، ويمينًا = [[Gut]].")],
    ["[[Kenne ich sicher]]", T("Nimmt die Karte aus dem Karteikasten und markiert das Wort als bekannt.", "Removes the card from the box and marks the word as known.", "يزيل البطاقة من الصندوق ويضع الكلمة ضمن المعروفة.")],
  ] },
  woerter: { t: T("Wörterbuch und eigene Wörter", "Dictionary and your own words", "القاموس وكلماتك"), items: [
    ["[[Suchen]]", T("Auf Deutsch, Englisch oder Arabisch oder mit #Rang. Dazu Filter für Wortart und Status.", "In German, English or Arabic, or by #rank. With filters for word type and status.", "بالألمانية أو الإنجليزية أو العربية، أو برقم الترتيب. مع مرشحات لنوع الكلمة وحالتها.")],
    ["[[Wort]]", T("Antippen öffnet die Details: Bild, Sätze, [[In den Karteikasten]] oder [[Kenne ich]].", "Tap a word for its details: picture, sentences, “[[In den Karteikasten]]” or “[[Kenne ich]]”.", "اضغط على الكلمة لرؤية التفاصيل: الصورة والجمل وزر «[[In den Karteikasten]]» أو «[[Kenne ich]]».")],
    ["[[Prüfen und zuordnen]]", T("Unter [[Meine Wörter]]: ein Wort pro Zeile, auch auf Englisch oder Arabisch. Bekannte Wörter werden verknüpft, den Rest ergänzt die KI.", "Under “[[Meine Wörter]]”: one word per line, even in English or Arabic. Dictionary words are linked; the AI fills in the rest.", "في «[[Meine Wörter]]»: كلمة في كل سطر، حتى بالإنجليزية أو العربية. تُربط كلمات القاموس ويكمل الذكاء الاصطناعي الباقي.")],
    ["[[Wörter vorschlagen]]", T("Die KI schlägt 10 bis 30 Wörter zu einem Thema auf deinem Niveau vor.", "The AI suggests 10 to 30 words for a topic at your level.", "يقترح الذكاء الاصطناعي من 10 إلى 30 كلمة لموضوع ما بحسب مستواك.")],
  ] },
  stand: { t: T("Fortschritt und Einstellungen", "Progress and settings", "التقدّم والإعدادات"), items: [
    ["[[Wörterbuch-Karte]]", T("Ein Kästchen pro Wort, gefärbt nach bekannt, am Lernen und neu. Antippen öffnet das Wort.", "One square per word, coloured by known, learning and new. Tap a square to open the word.", "مربع لكل كلمة، ملوّن حسب المعروفة وقيد التعلّم والجديدة. اضغط على مربع لفتح الكلمة.")],
    ["[[Gedächtnis]]", T("Wie viele Karten wie lange im Gedächtnis halten.", "How many cards last how long in your memory.", "عدد البطاقات بحسب مدة بقائها في ذاكرتك.")],
    ["[[Rangliste]]", T("Punkte der anderen Lernenden (nur mit Konto).", "Points of the other learners (only with an account).", "نقاط المتعلّمين الآخرين (مع الحساب فقط).")],
    ["[[Einstellungen]]", T("Das Zahnrad: Sprache der App, Übersetzung, Startniveau, Wörter pro Tag, Aussehen, Stimme, Sicherung und diese Tour.", "The gear: app language, translation, start level, words per day, look, voice, backup, and this tour.", "رمز الترس: لغة التطبيق، الترجمة، مستوى البداية، عدد الكلمات يوميًا، الشكل، الصوت، النسخ الاحتياطي، وهذه الجولة.")],
  ] },
};
const HELP_ALIAS = { einstellungen: "stand", thema: "themen", lektion: "themen", atlas: "themen", saetze: "ueben", schreiben: "ueben", quiz: "ueben", artikel: "ueben", erklaer: "ueben", duell: "ueben" };
export function helpHTML(view) {
  const h = HELP[HELP_ALIAS[view] || view] || HELP.heute;
  return `<div class="help"><h2>${say(h.t)}</h2>
    <dl>${h.items.map(([k, v]) => `<div><dt>${say({ [L()]: k })}</dt><dd>${say(v)}</dd></div>`).join("")}</dl>
    <button class="btn primary block" data-act="tourStart">${say(UI.tour)}</button></div>`;
}
