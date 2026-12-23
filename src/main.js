import { tt, tn, locale, uiLang, setUiLang, UI_LANGS } from "./i18n.js";
import "./style.css";
import * as St from "./state.js";
import { BY, WORDS, MAXR, LEVELS, INTERVAL, today, addDays, customWords } from "./state.js";
import { SENT, pending, getSentences, onAI, aiCall } from "./ai.js";
import * as AI from "./ai.js";
import { cloud } from "./cloud.js";
import { createSync } from "./sync.js";
import * as Learn from "./learn.js";
import * as Saetze from "./saetze.js";
import * as Patient from "./patient.js";
import * as Voice from "./voice.js";
import * as Neural from "./neural.js";
import * as Atlas from "./atlas.js";
import { search, norm } from "./search.js";
import { readinessHTML } from "./readiness.js";
import * as Recheck from "./recheck.js";
import * as Related from "./related.js";
import { startTour, tourSeen, markTourSeen, welcomeHTML, helpHTML } from "./tour.js";
import { icon, glyph } from "./icons.js";
import { esc, keyOf, wordHTML, posLabel, isNoun, gender, tile, freqHTML, caseOf, attachPhotos, sayText, hasPicture, photosOn, setPhotos } from "./visuals.js";

window.__BY = BY;
const $ = (id) => document.getElementById(id);
const main = $("main");
const LS = "wz4034", LS_BASE = "wz4034-base"; // progress on this device, and the last cloud copy it has seen
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let view = "";
let dir = lsGet("wz-dir") || "de";
let flipped = false;
let dict = { q: "", pos: "all", st: "all", limit: 120, view: "dict" };
let mine = { text: "", topic: "", n: 20, busy: "", err: "", preview: null };

/* ---------- persistence ---------- */
const sync = createSync({
  get: () => St.S, persist: () => lsSet(LS, St.S),
  apply: (S) => { St.replaceState(S); lsSet(LS, St.S); if (!flipped) render(); },
  store: { load: () => lsGet(LS_BASE), save: (x) => lsSet(LS_BASE, x) },
  tx: (uid, fn) => cloud.progressTx(uid, (remote) => fn(St.migrate(remote))),
  onState: (s) => setSync(s),
});
addEventListener("online", () => { if (sync.dirty()) sync.run(); });
St.onChange((S) => { lsSet(LS, S); sync.changed(); renderBadge(); });
let syncState;
function setSync(s) {
  syncState = s;
  const el = $("sync");
  if (!cloud.enabled || !cloud.user) { el.hidden = true; return; }
  el.hidden = false; el.className = "sync " + (s === "busy" ? "busy" : s === "err" ? "err" : "");
  el.textContent = s === "busy" ? tt("Speichert…") : s === "err" ? tt("Nicht synchron") : tt("Synchron");
}

/* ---------- speech ---------- */
let rate = lsGet("wz-rate") || 0.9;
const speak = (t) => Voice.say(t, rate);
document.addEventListener("pointerover", (e) => { const t = e.target.closest?.("[data-say]"); if (t) Voice.prepare(t.dataset.say, rate); });
const SAMPLE = "Guten Tag. Seit wann haben Sie diese Beschwerden?";
function voiceRow() {
  if (!Voice.canSpeak) return "";
  const list = Voice.germanVoices(); const cur = Voice.chosenVoice(); const gone = Voice.missingVoice();
  if (!list.length && !Neural.supported) return `<li class="stack" id="voiceRow"><div class="lab"><b>${tt("Stimme")}</b><span>${tt`Auf diesem Gerät ist keine deutsche Stimme installiert. ${voiceTip()}`}</span></div></li>`;
  const own = !!cur?.builtin; const opt = (v, label) => `<option value="${esc(Voice.voiceKey(v))}" ${!gone && v === cur ? "selected" : ""}>${label}</option>`;
  const info = own ? [tt("KI-Stimme, auf deinem Gerät erzeugt. Sie klingt in jedem Browser und in der Windows-App gleich.")]
    : [Neural.supported ? tt`Die natürlichen Stimmen der App klingen überall gleich. Beim ersten Auswählen werden einmal etwa ${Neural.SIZE_MB} MB geladen, am besten im WLAN.` : "", gone && cur ? tt`„${esc(gone)}“ ist gerade nicht verfügbar, deshalb spricht „${esc(cur.name)}“.` : "", Neural.supported ? "" : voiceTip(), !Neural.supported || !isAndroid() ? "" : tt("Bei den Stimmen des Geräts entscheidet die Android-Einstellung „Text-in-Sprache“.")];
  return `<li class="stack" id="voiceRow"><div class="lab"><b>${tt("Stimme")}</b><span>${info.filter(Boolean).join(" ")}</span></div>
    <div class="row"><select id="voiceSel" class="input fill" aria-label="${tt("Stimme")}">${gone || !cur ? `<option value="" selected disabled>${gone ? tt`${esc(gone)} (nicht verfügbar)` : tt("Stimme wählen")}</option>` : ""}${Neural.supported ? `<optgroup label="${tt("Natürliche Stimmen der App")}">${Neural.BUILTIN.map((v) => opt(v, `★ ${v.sid < 5 ? tt("Weiblich") : tt("Männlich")} ${(v.sid % 5) + 1}`)).join("")}</optgroup>` : ""}${list.length ? `<optgroup label="${tt("Stimmen dieses Geräts")}">${list.map((v) => opt(v, `${Voice.naturalLabel(v) ? "★ " : ""}${esc(v.name)} (${esc(v.lang)})`)).join("")}</optgroup>` : ""}</select><button class="btn" data-act="voiceTest">${tt("▶ Probe")}</button></div>
    <div id="voiceLoad">${voiceLoad()}</div></li>`;
}
/** Download state and credits of the app's own voices. */
function voiceLoad() {
  const own = !!Voice.chosenVoice()?.builtin, st = Neural.state;
  const credit = `<a href="https://huggingface.co/Supertone/supertonic-3" target="_blank" rel="noopener">Supertonic 3</a> ${tt("von Supertone,")} <a href="https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE" target="_blank" rel="noopener">${tt("Lizenz OpenRAIL-M")}</a>`;
  const del = Neural.stored() ? ` <button class="btn ghost" data-act="voiceDel">${tt("Vom Gerät löschen")}</button>` : "";
  if (!own) return del ? `<div class="row between"><span class="small muted">${tt("Die natürlichen Stimmen sind gespeichert.")}</span>${del}</div>` : "";
  if (st.status === "loading" && !Neural.stored()) return `<div class="small" role="status">${tt`Stimme wird geladen: ${st.pct} %. Bis dahin spricht die Stimme des Geräts.`}</div><progress class="fill" max="100" value="${st.pct}" aria-label="${tt("Stimme wird geladen")}"></progress>`;
  if (st.status === "failed") return `<div class="row between"><span class="small" role="status">${tt("Die Stimme konnte nicht geladen werden. Prüfe die Verbindung und den freien Speicher.")}</span><button class="btn" data-act="voiceLoad">${tt("Nochmal")}</button></div>`;
  if (st.status === "idle" && !Neural.stored()) return `<div class="row between"><span class="small">${tt("Die Stimme ist noch nicht vollständig geladen.")}</span><button class="btn" data-act="voiceLoad">${tt("Weiter laden")}</button></div>`;
  return `<div class="row between"><span class="small muted">${credit}</span>${del}</div>`;
}
let voiceNew = false; // picked just now: say when the download is done
Neural.onState(() => {
  if ($("voiceLoad")) $("voiceLoad").innerHTML = voiceLoad();
  if (Neural.state.status === "ready" && voiceNew) { voiceNew = false; toast(tt("Natürliche Stimme ist bereit")); }
});
async function voiceSample() { if (!(await Voice.sample(SAMPLE, rate))) toast(tt("Die Probe konnte nicht geladen werden – Verbindung?")); }
function pickVoice(key) {
  Voice.setVoice(key); voiceTold = "";
  if (Voice.chosenVoice()?.builtin) { voiceNew = !Neural.stored(); Neural.load(); } else { voiceNew = false; Neural.unload(); }
  const row = $("voiceRow"); if (row) { row.outerHTML = voiceRow(); $("voiceSel").focus(); }
  voiceSample();
}
// A new text takes a moment to make: the pressed button shows it.
let pressed = null, makingT = 0;
document.addEventListener("click", (e) => { pressed = e.target.closest?.("button") || null; }, true);
Neural.onBusy((on) => {
  clearTimeout(makingT); document.querySelectorAll(".making").forEach((x) => { x.classList.remove("making"); x.removeAttribute("aria-busy"); });
  const el = pressed; if (on && el) makingT = setTimeout(() => { el.classList.add("making"); el.setAttribute("aria-busy", "true"); }, 200);
});
setTimeout(Voice.warmUp, 1500);
const isAndroid = () => /Android/i.test(navigator.userAgent);
function voiceTip() {
  const ua = navigator.userAgent;
  // Chrome on Android hands only the language to the system, never the picked voice (Chromium tts_android.cc)
  if (isAndroid()) return tt("Auf Android bestimmt das System, welche Stimme spricht: Android-Einstellungen → Text-in-Sprache → bevorzugte Engine „Google“ → Deutsch (Deutschland) → natürliche Stimme wählen und herunterladen.");
  if (/iPhone|iPad|Mac/i.test(ua)) return tt("Tipp: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Deutsch → eine „Premium“- oder „Erweitert“-Stimme laden.");
  if (/Windows/i.test(ua) && (cloud.desktop || !/Edg\//.test(ua))) return tt("Tipp: Öffne die Seite in Microsoft Edge, dort gibt es sehr natürliche Stimmen (Katja, Conrad, Seraphina).");
  return "";
}
// The browser adds online voices late: refresh only this row, and not while the list is open.
Voice.onVoices(() => { const row = $("voiceRow"); if (row && document.activeElement?.id !== "voiceSel") row.outerHTML = voiceRow(); });
let voiceTold = "";
Voice.onVoiceProblem((bad, used, missing) => { const k = bad + (missing ? "|missing" : ""); if (voiceTold !== k) { voiceTold = k; toast(missing ? tt("Die natürliche Stimme ist noch nicht geladen. Es spricht die Stimme des Geräts.") : tt`„${bad}“ antwortet nicht, es spricht „${used}“`); } });
const SPK = icon("volume-2");
const spkBtn = (text, cls = "") => (Voice.canSpeak ? `<button class="icon-btn ${cls}" data-say="${esc(text)}" aria-label="${tt("Vorlesen")}" title="${tt("Vorlesen")}">${SPK}</button>` : "");

/* ---------- translation language (English or Arabic) ---------- */
const isAr = () => St.S.lang === "ar";
const trW = (w) => (isAr() && w.ar ? w.ar : w.e);
function gloss(w, cls = "gloss") { const a = isAr() && w.ar; return `<span class="${cls}${a ? " ar" : ""}"${a ? ' dir="rtl" lang="ar"' : ""}>${esc(trW(w))}</span>`; }
function sTr(s, kind) {
  const ar = kind === "k" ? s.ar_k : s.ar_s, en = kind === "k" ? s.ken : s.en;
  return isAr() && ar ? `<span class="tr ar" dir="rtl" lang="ar">${esc(ar)}</span>` : `<span class="en">${esc(en)}</span>`;
}
function syncLang() {
  document.querySelectorAll("[data-ui]").forEach((b) => b.setAttribute("aria-pressed", String(uiLang() === b.dataset.ui)));
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String((St.S.lang || "en") === b.dataset.lang)));
}

/* ---------- interface language (German, English or Arabic) ---------- */
/** The learner's choice; without one, the last choice on this device, then the translation language. */
const deviceUi = () => { try { return localStorage.getItem("wz-ui"); } catch { return ""; } };
const chosenUi = () => St.S.ui || deviceUi() || St.S.lang || "en";
/** Bring the page frame (direction, tabs, top bar) in line with the chosen language; the views follow with render(). */
function applyUi() {
  const root = document.documentElement; const l = chosenUi();
  if (l === uiLang() && root.lang === l && !("uiWait" in root.dataset)) return;
  setUiLang(l); root.lang = l; root.dir = l === "ar" ? "rtl" : "ltr"; delete root.dataset.uiWait;
  if (St.S.ui) try { localStorage.setItem("wz-ui", l); } catch {}
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = tt(el.dataset.t)));
  document.querySelectorAll("[data-ta]").forEach((el) => el.setAttribute("aria-label", tt(el.dataset.ta)));
  setSync(syncState);
}
function pickUi(l) {
  St.S.ui = l; if (l !== "de") St.S.lang = l; // someone who reads the app in Arabic wants Arabic meanings too
  St.save(); Patient.leave(); render();
}
const uiSeg = () => `<div class="seg" role="group" aria-label="${tt("Sprache der App")}">${UI_LANGS.map(([k, l]) => `<button data-ui="${k}" lang="${k}">${l}</button>`).join("")}</div>`;
const trSeg = () => `<div class="seg" role="group" aria-label="${tt("Übersetzung")}"><button data-lang="en">${tt("Englisch")}</button><button data-lang="ar">${tt("Arabisch")}</button></div>`;

/* ---------- shared bits ---------- */
function sentHTML(r, { full = true } = {}) {
  const w = BY.get(r); const s = SENT[r] || St.S.custom?.[r]?.s || w?.s;
  if (s && s.de) return detailsHTML(w, s, full);
  if (pending.has(r)) return `<div><div class="skel"></div><div class="skel s2"></div></div>`;
  return "";
}
function detailsHTML(w, s, full = true) {
  const ex = [];
  if (s.pl) ex.push(`<span class="x x-pl"><i>${tt("Plural")}</i><bdi dir="ltr">${plHTML(s.pl)}</bdi></span>`);
  if (s.konj && w.p === "verb") ex.push(`<span class="x x-gram">${esc(s.konj)}</span>`);
  if (s.tip) ex.push(...tipHTML(s.tip, w));
  return (ex.length ? `<div class="extra">${ex.join("")}</div>` : "")
    + Related.relsHTML(w, s)
    + `<div class="sent"><span class="de">${esc(s.de)} ${spkBtn(s.de, "sm")}</span>${sTr(s, "s")}</div>`
    + (s.kde && full ? `<div class="sent klinik"><span class="lbl">${tt("Klinik")}</span><span class="de">${esc(s.kde)} ${spkBtn(s.kde, "sm")}</span>${sTr(s, "k")}</div>` : "");
}
/* Dictionary-style colour coding of the word details: plural, grammar notes, collocations. */
const plHTML = (pl) => { const m = /^(der|die|das)\s+(.+)$/.exec(pl.trim()); return m ? `<b><span class="g-${m[1]}">${m[1]}</span> ${esc(m[2])}</b>` : `<b>${esc(pl)}</b>`; };
const GRAM = /^(perfekt|präteritum|prät\.|partizip|plural|kein plural|no plural|\+|mit (akk|dat|gen)|akk|dat|gen|kasus|case|trennbar|untrennbar|separable|inseparable|reflexiv|reflexive|(un)?regelmäßig|(ir)?regular|stark|schwach|komparativ|comparative|superlative?|only plural|nur plural|always|uncountable|countable)/i;
const ENG = /\b(the|used|use|often|usually|means?|formal|informal|colloquial|common|only|is|are|a|of|for|when|not|more|than|with|without|before|after|in front)\b/i;
function tipHTML(tip, w) {
  return tip.split(/\s*;\s*/).filter(Boolean).map((t) => {
    const g = /\b(masculine|feminine|neuter)\b/i.exec(t);
    if (g && isNoun(w.p)) return `<span class="x x-gram g-${{ masculine: "der", feminine: "die", neuter: "das" }[g[1].toLowerCase()]}">${esc(t)}</span>`;
    if (GRAM.test(t) || /:/.test(t)) return `<span class="x x-gram">${esc(t)}</span>`;
    if (ENG.test(t)) return `<span class="x x-note">${esc(t)}</span>`;
    return `<span class="x x-coll">${esc(t)}</span>`;
  });
}
/** Part-of-speech tag colour: nouns take their article colour, other word classes their own hue. */
const posCls = (w) => (isNoun(w.p) ? `g-${gender(w.p)}` : `pos-${w.p}`);
function metaHTML(w) {
  if (w.pack) return `<div class="meta"><span class="chip mine">${{ "fsp-arzt": tt("FSP Arzt"), "fsp-zahnarzt": tt("FSP Zahnarzt") }[w.pack] || tt("Alltag")}</span><span class="pos ${posCls(w)}">${esc(posLabel(w))}</span></div>`;
  if (w.custom) return `<div class="meta"><span class="chip mine">${tt("Eigenes Wort")}</span><span class="pos ${posCls(w)}">${esc(posLabel(w))}</span>${w.topic ? `<span>· ${esc(w.topic)}</span>` : ""}</div>`;
  const c = caseOf(w);
  return `<div class="meta"><span class="chip">#${w.r}</span><span class="pos ${posCls(w)}">${esc(posLabel(w))}</span>${c ? `<span class="chip case">+ ${c}</span>` : ""}${freqHTML(w.r)}</div>`;
}
function aiNote() {
  const st = AI.aiState;
  if (st === "off") return `<div class="note">${tt("Beispielsätze sind auf diesem Server nicht eingerichtet. Wörter, Bilder und Karten funktionieren trotzdem.")}</div>`;
  if (st === "auth") return `<div class="note"><span>${tt("Melde dich an, um KI-Beispielsätze zu laden.")}</span><button class="btn" data-act="account">${tt("Anmelden")}</button></div>`;
  if (st === "limited") return `<div class="note">${tt("Gerade zu viele Anfragen. Die Sätze erscheinen später.")}</div>`;
  if (st === "err") return `<div class="note"><span>${tt("Beispielsätze konnten nicht geladen werden.")}</span><button class="btn" data-act="retry">${tt("Erneut versuchen")}</button></div>`;
  return "";
}
function levelsHTML() {
  return `<div class="levels">${LEVELS.map(([r, l]) => `<button class="level" data-start="${r}" aria-pressed="${St.S.start === r}"><b>${l}</b><span>${tt`ab Wort ${r.toLocaleString(locale())}`}</span></button>`).join("")}</div><p class="small muted">${tt`Dein jetziges Deutschniveau. Alle ${MAXR.toLocaleString(locale())} Wörter zusammen entsprechen etwa dem Wortschatz für B2; für C1 rechnet die Forschung mit rund 5.000 Wörtern.`}</p>`;
}

/* ---------- Heute ---------- */
function statsHTML() {
  const s = St.stats();
  return `<div class="planstats" id="stats"><span><b class="mono">${s.todayDone}</b> ${tt`/ ${s.todayTotal} Heute`}</span><span><b class="mono">${s.streak}</b> ${tt`${tn(s.streak, "Tag", "Tage")} Serie`}</span><span><b class="mono">${s.learning}</b> ${tt("am Lernen")}</span><span><b class="mono">${s.known}</b> ${tt("bekannt")}</span></div>`;
}
const ring = (pct, label) => { const c = 2 * Math.PI * 26; return `<svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" class="ring-bg"/><circle cx="32" cy="32" r="26" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct))}"/></svg><span class="ringlbl">${label}</span>`; };
/** Today's plan: look at the new words, review due cards, then the lesson (theme path) or a quiz. One "Weiter" button = next open step. */
function planHTML() {
  const s = St.stats(); const lesson = Learn.pathLesson();
  const reviewed = Object.values(St.S.learn).filter((L) => L.lap && new Date(L.lap).toDateString() === new Date().toDateString()).length;
  const practised = St.S.quizDay === today();
  const steps = [
    { done: s.todayTotal > 0 && s.todayDone >= s.todayTotal, icon: "eye", title: tt`${s.todayTotal} neue Wörter ansehen`, sub: tt("Antippen zeigt Beispielsätze"), href: "#todayList", btn: tt("Ansehen") },
    { done: s.due === 0, icon: "layers", title: s.due ? tt`${s.due} ${tn(s.due, "Karte", "Karten")} wiederholen` : tt("Karteikasten erledigt"), sub: s.due ? tt("Im richtigen Abstand (FSRS)") : tt`${reviewed} heute wiederholt`, href: "#karten", btn: tt("Starten") },
    lesson ? { done: practised, icon: "book-open", title: `${tt`Lektion ${lesson.n}`}${lesson.title ? ` · ${esc(tt(lesson.title))}` : ""}`, sub: practised ? tt("Heute schon geübt") : tt("Dein Lernweg"), href: `#lektion/${lesson.id}`, btn: tt("Lernen") }
      : { done: practised, icon: "zap", title: tt("Schnell-Quiz"), sub: practised ? tt("Heute schon geübt") : tt("10 gemischte Fragen"), href: "#quiz", btn: tt("Quiz") },
  ];
  const chk = St.toCheck().length;
  if (chk) steps.splice(2, 0, { done: false, icon: "circle-check", title: chk === 1 ? tt("1 bekanntes Wort prüfen") : tt`${chk} bekannte Wörter prüfen`, sub: tt("Sitzt „Kenne ich“ wirklich?"), href: "#pruefen", btn: tt("Prüfen") });
  const next = steps.find((x, k) => k > 0 && !x.done) || steps.find((x) => !x.done) || steps.at(-1); const all = steps.every((x) => x.done);
  const pct = s.todayTotal ? s.todayDone / s.todayTotal : 1;
  return `<section class="panel plan" aria-label="${tt("Dein Plan für heute")}">
    <div class="planhead"><div class="ringwrap">${ring(pct, `${Math.round(pct * 100)}%`)}</div>
      <div class="fill"><b>${all ? tt("Plan für heute geschafft") : tt("Dein Plan für heute")}</b>${statsHTML()}</div></div>
    <a class="btn primary big block plango" href="${next.href}">${all ? tt("Noch mehr üben") : tt`Weiter: ${next.btn}`}${icon("arrow-right")}</a>
    <ol class="steps">${steps.map((x) => `<li class="${x.done ? "done" : ""}${x === next ? " next" : ""}"><a href="${x.href}" aria-label="${x.btn}: ${x.title}"><span class="stepic">${icon(x.done ? "check" : x.icon)}</span><span class="fill"><b>${x.title}</b><span class="small muted">${x.sub}</span></span>${icon("chevron-right", "chev")}</a></li>`).join("")}</ol>
  </section>`;
}
let openRows = new Set(); let allOpen = false; // Heute: which word rows show their sentences
function wordRow(r) {
  const w = BY.get(r); if (!w) return "";
  const known = !!St.S.known[r]; const open = allOpen || openRows.has(r);
  return `<li class="wrow${known ? " done" : ""}${open ? " open" : ""}" data-r="${r}">
    ${tile(w, "", { photo: true })}
    <button class="wmain" data-exp="${r}" aria-expanded="${open}"><span class="wtitle"><span class="word">${wordHTML(w)}</span>${gloss(w)}</span>${metaHTML(w)}</button>
    <div class="wactions">${spkBtn(sayText(w))}<label class="check" title="${known ? tt("Haken entfernen = wieder lernen") : tt("Kenne ich schon – kommt nicht in den Karteikasten")}"><input type="checkbox" data-know="${r}" ${known ? "checked" : ""}>${icon(known ? "circle-check" : "check")}<span class="cklbl">${known ? tt("Bekannt") : tt("Kenne ich")}</span></label></div>
    <div class="wbody">${sentHTML(r)}</div>
  </li>`;
}
function startHTML() {
  return `<div class="page-head"><div><h1>${tt("Wo möchtest du anfangen?")}</h1>
      <p>${tt`Jeden Tag ${St.S.goal} Wörter aus dem Häufigkeitswörterbuch von Jones &amp; Tschirner, die häufigsten zuerst. Wörter, die du schon kennst, hakst du ab.`}</p></div></div>
    <div class="panel pad">${levelsHTML()}</div>
    ${cloud.enabled && !cloud.user ? `<div class="note mt-m"><span>${tt("Mit Konto wird dein Fortschritt auf allen Geräten gespeichert.")}</span><button class="btn" data-act="account">${tt("Anmelden")}</button></div>` : ""}`;
}
/* ---------- install hint (once, until installed or dismissed) ---------- */
let installEvt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (view === "heute") renderHeute(); });
addEventListener("appinstalled", () => { installEvt = null; lsSet("wz-install", "done"); });
function installHTML() {
  if (cloud.desktop || lsGet("wz-install") || matchMedia("(display-mode: standalone)").matches || navigator.standalone) return "";
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!installEvt && !ios) return "";
  return `<div class="note installnote"><span>${icon("smartphone")} ${tt`<b>Als App installieren</b> – eigenes Symbol, offline nutzbar${ios ? tt(": Teilen → „Zum Home-Bildschirm“") : tt(", Erinnerungen auch auf dem Handy")}.`}</span><span class="row">${installEvt ? `<button class="btn primary" data-act="install">${tt("Installieren")}</button>` : ""}<button class="btn ghost" data-act="installNo">${tt("Später")}</button></span></div>`;
}
function renderHeute() {
  if (!St.S.start) { main.innerHTML = startHTML(); return; }
  const d = new Date();
  main.innerHTML = `<div class="page-head"><div><h1>${tt("Heute")}</h1><p>${d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })} · ${Learn.pathChip()}</p></div></div>
    ${planHTML()}${installHTML()}<div id="aiNote">${aiNote()}</div>
    <div class="section"><div class="row between"><h2 class="m0">${tt("Deine Wörter")} <span class="h-sub">${St.S.today.ranks.length}</span></h2>
      <div class="row"><button class="btn ghost" data-act="expAll">${allOpen ? tt("Sätze ausblenden") : tt("Alle Sätze zeigen")}</button><button class="btn" data-act="more">${tt`+ ${St.S.goal} Wörter`}</button></div></div>
    ${St.S.today.ranks.length ? `<ul class="wlist mt-s" id="todayList">${St.S.today.ranks.map(wordRow).join("")}</ul>`
      : `<div class="panel empty"><div class="big">${glyph("🏆")}</div><h2>${tt("Alle 4034 Wörter geschafft")}</h2><p>${tt("Du hast das ganze Wörterbuch durchgearbeitet.")}</p></div>`}</div>`;
  attachPhotos(main);
}

/* ---------- Karten ---------- */
function cardFront(w, mode) {
  if (mode === "en") return `<div class="lbl">${tt("Auf Deutsch?")}</div>${gloss(w, "gloss-big")}<div class="meta center"><span>${esc(posLabel(w))}</span></div>`;
  if (mode === "bild") return `${tile(w, "xl", { photo: true })}<div class="lbl">${tt("Was ist das?")}</div><div class="meta center"><span>${esc(posLabel(w))}</span></div>`;
  return `<div class="lbl">${tt("Was bedeutet …")}</div><div class="word">${wordHTML(w)}</div><div class="meta center"><span>${esc(posLabel(w))}</span></div>${spkBtn(sayText(w))}`;
}
/** FSRS memory state in words: stability (days until recall drops to 90 %) and recall chance now. */
function memLabel(r) {
  const m = St.memory(r); if (!m) return tt("Neue Karte");
  const s = m.stability < 1 ? tt("unter 1 Tag") : `${Math.round(m.stability)} ${tn(Math.round(m.stability), "Tag", "Tage")}`;
  return `${tt`Gedächtnis hält ~${s} · jetzt ${m.recall} % sicher`}${m.lapses ? ` · ${tt`${m.lapses}× vergessen`}` : ""}`;
}
function gradesHTML(r) {
  const p = St.preview(r);
  return St.GRADES.map(([g, l]) => `<button class="btn g${g}${g === 3 ? " primary" : ""}" data-grade="${g}"><span>${tt(l)}</span><small class="mono">${p[g]?.label || ""}</small><span class="kbd">${g}</span></button>`).join("");
}
function cardBack(w, L) {
  return `<div class="wtitle" style="gap:12px;align-items:center">${tile(w, "", { photo: true })}<div class="fill"><div class="word">${wordHTML(w)}</div><div>${gloss(w)}</div></div>${spkBtn(sayText(w))}</div>
    ${metaHTML(w)}${sentHTML(w.r)}
    <div class="lbl mt-auto">${memLabel(w.r)}</div>`;
}
let kDone = 0; // cards answered since opening Karteikarten (session progress bar)
function renderKarten() {
  if (!St.S.start) {
    main.innerHTML = `<div class="page-head"><div><h1>${tt("Karten")}</h1><p>${tt("Wähle zuerst dein Startniveau – dann kommen deine ersten Wörter in den Karteikasten.")}</p></div></div><div class="panel pad">${levelsHTML()}</div>`;
    return;
  }
  const deck = St.dueDeck(); const total = Object.keys(St.S.learn).length;
  if (!deck.length) {
    const next = Object.values(St.S.learn).map((x) => x.due).sort()[0];
    main.innerHTML = `<div class="deck"><div class="panel empty"><div class="big">${glyph("✓")}</div><h2>${tt("Für heute fertig")}</h2><p>${tt("Keine Karten fällig.")}${next ? ` ${tt`Nächste Wiederholung am ${new Date(next).toLocaleDateString(locale(), { day: "numeric", month: "long" })}.`}` : ""}</p><button class="btn primary" data-act="more2">${tt`${St.S.goal} neue Wörter`}</button></div></div>`;
    return;
  }
  const r = deck[0], w = BY.get(r), L = St.S.learn[r];
  const mode = dir === "bild" && !hasPicture(w) ? "de" : dir;
  main.innerHTML = `<div class="deck">
    <div class="deckbar kbar"><a class="icon-btn exit" href="#ueben" aria-label="${tt("Beenden")}" title="${tt("Beenden")}">${icon("x")}</a>
      <div class="sessprog" role="progressbar" aria-label="${tt("Fortschritt")}" aria-valuemin="0" aria-valuemax="${kDone + deck.length}" aria-valuenow="${kDone}"><i style="width:${(kDone / (kDone + deck.length)) * 100}%"></i></div>
      <span class="kcount" title="${tt`${total} Karten im Kasten`}"><b>${deck.length}</b> ${tt("fällig")}</span></div>
    <div class="row center kdir"><div class="seg" role="group" aria-label="${tt("Abfragerichtung")}">${[["de", `DE → ${isAr() ? "AR" : "EN"}`], ["en", `${isAr() ? "AR" : "EN"} → DE`], ["bild", tt("Bild → DE")]].map(([k, l]) => `<button data-dir="${k}" aria-pressed="${dir === k}">${l}</button>`).join("")}</div></div>
    <div class="flip${flipped ? " flipped" : ""}" id="flip">
      <span class="swipe-label l">${tt("Nochmal")}</span><span class="swipe-label r">${tt("Gut")}</span>
      <div class="flip-inner" id="flipInner" role="button" tabindex="0" aria-label="${tt("Karte umdrehen")}">
        <div class="face front">${cardFront(w, mode)}<div class="hint"><span class="hint-key">${tt("Antwort zeigen: klicken oder")} <span class="kbd">${tt("Leertaste")}</span></span><span class="hint-touch">${tt("Antippen, um die Antwort zu sehen")}</span></div></div>
        <div class="face back">${cardBack(w, L)}</div>
      </div>
    </div>
    <div class="answer reveal" id="revealRow" ${flipped ? "hidden" : ""}><button class="btn primary big block" data-act="flip">${tt("Antwort zeigen")}</button></div>
    <div class="answer grades" id="answerRow" ${flipped ? "" : "hidden"}>${gradesHTML(r)}</div>
    <div class="row center" ${flipped ? "" : "hidden"} id="retireRow"><button class="btn ghost" data-act="retire">${icon("circle-check")} ${tt("Kenne ich sicher")}</button></div>
  </div>`;
  attachPhotos(main);
  bindSwipe();
  $("flipInner").focus({ preventScroll: true });
}
function flip() {
  if (flipped || !$("flip")) return; flipped = true;
  $("flip").classList.add("flipped"); $("answerRow").hidden = false; $("retireRow").hidden = false; $("revealRow").hidden = true;
  getSentences(St.dueDeck().slice(0, 8));
  if (navigator.vibrate) navigator.vibrate(8);
}
function doAnswer(grade) {
  const r = St.dueDeck()[0]; if (!r) return;
  St.answer(r, grade); flipped = false; kDone++; if (navigator.vibrate) navigator.vibrate(grade >= 3 ? [10, 30, 10] : 25);
  renderKarten(); getSentences(St.dueDeck().slice(0, 6));
}
function bindSwipe() {
  const el = $("flip"); if (!el) return; let x0 = null, dx = 0, id = null;
  const inner = $("flipInner"); const L = el.querySelector(".swipe-label.l"), R = el.querySelector(".swipe-label.r");
  el.addEventListener("pointerdown", (e) => { if (!flipped || e.target.closest("button")) return; x0 = e.clientX; id = e.pointerId; dx = 0; inner.style.transition = "none"; });
  el.addEventListener("pointermove", (e) => {
    if (x0 === null || e.pointerId !== id) return; dx = e.clientX - x0;
    inner.style.transform = `rotateY(180deg) translateX(${-dx}px)`;
    L.style.opacity = Math.min(1, Math.max(0, -dx / 90)); R.style.opacity = Math.min(1, Math.max(0, dx / 90));
  });
  const end = () => {
    if (x0 === null) return; inner.style.transition = ""; inner.style.transform = ""; L.style.opacity = R.style.opacity = 0;
    const d = dx; x0 = null; dx = 0; if (Math.abs(d) > 90) doAnswer(d > 0 ? 3 : 1);
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}

/* ---------- Wörter ---------- */
let HINT = new Map(); // why a word matched the search (e.g. "Plural"), shown next to the result
function filtered() {
  const raw = dict.q.trim(); const num = /^#?\d+$/.test(raw) ? Number(raw.replace("#", "")) : 0;
  const pool = [...WORDS, ...St.packWords(), ...customWords()].filter((w) => {
    if (dict.pos === "mine") { if (!w.custom) return false; }
    else if (dict.pos !== "all") {
      if (dict.pos === "noun" ? !isNoun(w.p) : dict.pos === "other" ? isNoun(w.p) || ["verb", "adj", "prep"].includes(w.p) : w.p !== dict.pos) return false;
    }
    if (dict.st !== "all") { const s = St.wordState(w.r); if (dict.st === "learn" ? !(s === "learn" || s === "today") : s !== dict.st) return false; }
    return true;
  });
  HINT = new Map();
  if (!raw) return pool;
  if (num) return pool.filter((w) => w.r === num);
  return search(pool, raw).map(({ w, hint }) => { if (hint) HINT.set(w.r, hint); return w; });
}
function itemHTML(w) {
  const s = St.wordState(w.r);
  const label = tt({ new: "neu", learn: "am Lernen", today: "heute", known: "bekannt" }[s]);
  return `<li><button class="item" data-open="${w.r}">${tile(w)}<div><div class="w">${wordHTML(w)}</div>${gloss(w, "e")}</div>${HINT.get(w.r) ? `<span class="badge">${esc(tt(HINT.get(w.r)))}</span>` : ""}<span class="rank">${w.custom ? tt("eigen") : w.pack ? "FSP" : "#" + w.r}</span><span class="dot ${s}" title="${label}"></span></button></li>`;
}
function wordsHead(active) {
  return `<div class="page-head"><div><h1>${active === "mine" ? tt("Meine Wörter") : tt("Wörterbuch")}</h1><p>${active === "mine" ? tt("Eigene Wörter und KI-Wortlisten. Was schon im Wörterbuch steht, wird automatisch zugeordnet.") : tt`${MAXR.toLocaleString(locale())} Wörter nach Häufigkeit, dazu ${St.packWords().length} FSP-Fachwörter und deine eigenen Wörter.`}</p></div>
    <div class="seg" role="group" aria-label="${tt("Ansicht")}"><button data-wview="dict" aria-pressed="${active === "dict"}">${tt("Wörterbuch")}</button><button data-wview="mine" aria-pressed="${active === "mine"}">${tt("Meine Wörter")}${customWords().length ? ` · ${customWords().length}` : ""}</button></div></div>`;
}
function renderWoerter(onlyResults) {
  if (dict.view === "mine") return renderMine();
  const list = filtered();
  const f = (k, v, l) => `<button data-${k}="${v}" aria-pressed="${dict[k] === v}">${l}</button>`;
  const results = `<p class="muted small" style="margin:0 0 8px">${list.length.toLocaleString(locale())} ${tn(list.length, "Wort", "Wörter")}</p>
    ${list.length ? `<ul class="dlist">${list.slice(0, dict.limit).map(itemHTML).join("")}</ul>` : `<div class="panel empty"><p>${tt("Kein Treffer.")}</p></div>`}
    <div id="moreBox">${moreBtn(list)}</div>`;
  if (onlyResults && $("dres")) { $("dres").innerHTML = results; syncFilters(); }
  else main.innerHTML = `${wordsHead("dict")}
    <div class="searchbar"><input id="q" type="search" placeholder="${tt`Deutsch, ${isAr() ? tt("Arabisch") : tt("Englisch")} oder #Rang${matchMedia("(pointer: fine)").matches ? tt(" · Strg K") : ""}`}" value="${esc(dict.q)}" autocomplete="off" enterkeyhint="search" aria-label="${tt("Suchen")}">
    <div class="filters">${f("pos", "all", tt("Alle"))}${f("pos", "mine", tt("Meine Wörter"))}${f("pos", "noun", tt("Nomen"))}${f("pos", "verb", tt("Verben"))}${f("pos", "adj", tt("Adjektive"))}${f("pos", "prep", tt("Präpositionen"))}${f("pos", "other", tt("Andere"))}<span class="sep"></span>${f("st", "all", tt("Jeder Status"))}${f("st", "new", tt("Neu"))}${f("st", "learn", tt("Am Lernen"))}${f("st", "known", tt("Bekannt"))}</div></div>
    <div id="dres">${results}</div>`;
  shown = list; watchMore();
}
let shown = []; // current result list; further words are appended to the page, not rendered again
const moreBtn = (list) => (list.length > dict.limit ? `<div class="row" style="justify-content:center;margin-top:12px"><button class="btn" data-act="moreList" id="moreList">${tt`Weitere ${Math.min(120, list.length - dict.limit)} anzeigen`}</button></div>` : "");
function moreWords() {
  const from = dict.limit; dict.limit += 120; const ul = document.querySelector("#dres .dlist"); if (!ul) return;
  ul.insertAdjacentHTML("beforeend", shown.slice(from, dict.limit).map(itemHTML).join("")); $("moreBox").innerHTML = moreBtn(shown); watchMore();
}
function watchMore() {
  const more = $("moreList");
  if (more && "IntersectionObserver" in window) { const o = new IntersectionObserver((e) => { if (e[0].isIntersecting) { o.disconnect(); moreWords(); } }, { rootMargin: "300px" }); o.observe(more); }
}
function syncFilters() { document.querySelectorAll(".filters button").forEach((b) => { const k = b.dataset.pos ? "pos" : "st"; b.setAttribute("aria-pressed", String(dict[k] === b.dataset[k])); }); }

/* ---------- Meine Wörter: own words, matching, AI topics ---------- */
const TOPICS = ["Körper", "Innere Medizin", "Notaufnahme", "Gynäkologie", "Chirurgie", "Arztbrief", "Medikamente", "Technik", "Alltag", "Behörden"];
const ARTS = /^(der|die|das|den|dem|des)\s+/i;
let DICT_INDEX = null;
function dictIndex() {
  if (!DICT_INDEX) { DICT_INDEX = new Map(); WORDS.forEach((w) => w.w.split(/[,(]/)[0].split("/").forEach((k) => { const n = norm(k.trim()); if (!n) return; if (!DICT_INDEX.has(n)) DICT_INDEX.set(n, []); DICT_INDEX.get(n).push(w); })); }
  return DICT_INDEX;
}
function localMatch(q, art = "") {
  const c = dictIndex().get(norm(String(q).replace(ARTS, "").trim())); if (!c) return null;
  const a = (art || "").split(",")[0].trim().toLowerCase();
  return (a && c.find((w) => w.p.split(",")[0].trim() === a)) || c[0];
}
function parseLine(line) {
  const [left, meaning = ""] = line.split("=").map((x) => x.trim());
  const m = left.match(ARTS); return { raw: line.trim(), q: left.replace(ARTS, "").trim(), art: m ? m[1].toLowerCase() : "", meaning };
}
const ownDup = (w) => customWords().find((c) => norm(c.w) === norm(w));
function dictItem(w, q) {
  const st = St.wordState(w.r);
  return { kind: "dict", r: w.r, q, st, checked: st === "new", disabled: st === "learn" || st === "today" };
}
function newItem(o, { meaning = "", topic = "" } = {}) {
  const dup = ownDup(o.w);
  const s = o.de ? { emoji: o.emoji || "", pl: o.pl || "", de: o.de, en: o.en || "", ar_s: o.ar_s || "", kde: o.kde || "", ken: o.ken || "", ar_k: o.ar_k || "", tip: o.tip || "", syn: o.syn || "", ant: o.ant || "", konj: o.konj || "" } : null;
  return { kind: "new", data: { w: o.w, art: o.art || "", pos: o.pos || (o.art ? "noun" : "phrase"), e: meaning || o.e || "", ar: o.ar || "", topic, s }, checked: !dup, disabled: !!dup, dup: !!dup };
}
const aiWhy = (code) => ({ auth: tt("Für die KI bitte anmelden"), limited: tt("KI gerade ausgelastet – später erneut"), off: tt("KI ist nicht eingerichtet") })[code] || tt("KI nicht erreichbar");
function previewRow(it, i) {
  if (it.kind === "invalid") return `<li class="prow off"><span class="pcheck"></span><div class="pmain"><b>${esc(it.q)}</b><span class="muted small">${esc(it.why || tt("Kein deutsches Wort erkannt"))}</span></div><span class="badge">${tt("nicht erkannt")}</span></li>`;
  const w = it.kind === "dict" ? BY.get(it.r) : { r: -1, w: it.data.w, p: it.data.art || (it.data.pos === "noun" ? "" : it.data.pos), e: it.data.e, ar: it.data.ar, emoji: it.data.s?.emoji || "", custom: true };
  const badge = it.kind === "dict" ? ({ new: tt`Im Wörterbuch #${it.r}`, known: tt("Schon bekannt"), learn: tt("Schon im Kasten"), today: tt("Schon im Kasten") })[it.st] : it.dup ? tt("Schon in deinen Wörtern") : tt("Neues eigenes Wort");
  return `<li class="prow${it.disabled ? " off" : ""}"><label class="pcheck"><input type="checkbox" data-pi="${i}" ${it.checked ? "checked" : ""} ${it.disabled ? "disabled" : ""} aria-label="${tt`${esc(w.w)} auswählen`}"></label>${tile(w)}
    <div class="pmain"><span class="word" style="font-size:1.1rem">${wordHTML(w)}</span>${gloss(w)}</div><span class="badge${it.kind === "dict" && it.st === "new" ? " dict" : ""}">${badge}</span></li>`;
}
function previewHTML() {
  if (mine.busy) return `<div class="panel pad"><div class="row gap-m"><span class="spinner"></span><span class="muted">${esc(mine.busy)}</span></div></div>`;
  if (mine.err) return `<div class="note">${esc(mine.err)}</div>`;
  if (!mine.preview) return "";
  const n = mine.preview.filter((x) => x.checked && !x.disabled && x.kind !== "invalid").length;
  return `<div class="panel"><div class="panel-head" style="padding:14px 16px 0"><h2>${tt`Vorschau · ${mine.preview.length} ${tn(mine.preview.length, "Wort", "Wörter")}`}</h2>
      <div class="row"><button class="btn ghost" data-act="mineClear">${tt("Verwerfen")}</button><button class="btn primary" data-act="mineAdd" ${n ? "" : "disabled"}>${tt`${n} zum Lernen hinzufügen`}</button></div></div>
    <ul class="plist">${mine.preview.map(previewRow).join("")}</ul></div>`;
}
function renderPreview() { const el = $("minePreview"); if (el) { el.innerHTML = previewHTML(); attachPhotos(el); } }
function renderMine() {
  const list = customWords();
  main.innerHTML = `${wordsHead("mine")}
  <div class="grid2 even">
    <div class="panel pad stack"><h2>${tt("Wörter eingeben")}</h2><p class="muted small m0">${tt("Ein Wort pro Zeile, mit oder ohne Artikel – auch falsch geschrieben oder auf Englisch/Arabisch. Optional mit Bedeutung:")} <span class="mono">röntgen = to x-ray</span></p>
      <textarea id="mineText" rows="5" placeholder="die Herzinsuffizienz&#10;Blutdruck&#10;nüchtern">${esc(mine.text)}</textarea>
      <div class="row end"><button class="btn primary" data-act="mineCheck">${tt("Prüfen und zuordnen")}</button></div></div>
    <div class="panel pad stack"><h2>${tt("Wörter zu einem Thema")}</h2><p class="muted small m0">${tt("Die KI schlägt passende Wörter für dein Niveau vor.")}</p>
      <input id="mineTopic" class="input" type="text" maxlength="80" placeholder="${tt("z. B. Körper, Kardiologie, Technik")}" value="${esc(mine.topic)}">
      <div class="filters wrap">${TOPICS.map((t) => `<button data-topic="${esc(t)}" aria-pressed="${mine.topic === t}">${t}</button>`).join("")}</div>
      <div class="row end"><div class="seg" role="group" aria-label="${tt("Anzahl")}">${[10, 20, 30].map((n) => `<button data-mn="${n}" aria-pressed="${mine.n === n}">${n}</button>`).join("")}</div><button class="btn primary" data-act="mineTopic">${tt("Wörter vorschlagen")}</button></div></div>
  </div>
  <div id="minePreview" class="section mt-l">${previewHTML()}</div>
  <div class="section"><h2>${tt("Deine Wörter")} <span class="muted small h-sub">${list.length}</span></h2>
    ${list.length ? `<ul class="dlist">${list.map(itemHTML).join("")}</ul>` : `<div class="panel empty"><p>${tt("Noch keine eigenen Wörter. Gib oben Wörter ein oder lass dir Wörter zu einem Thema vorschlagen.")}</p></div>`}</div>`;
  attachPhotos(main);
}
async function mineCheck() {
  const lines = mine.text.split(/\n|;/).map((x) => x.trim()).filter(Boolean).slice(0, 25);
  if (!lines.length) { toast(tt("Bitte zuerst Wörter eingeben")); return; }
  const items = [], ask = [];
  lines.forEach((line) => { const p = parseLine(line); const m = localMatch(p.q, p.art); if (m) items.push(dictItem(m, line)); else ask.push(p); });
  mine.err = ""; mine.preview = items;
  if (ask.length) {
    mine.busy = tt`Die KI prüft ${ask.length} ${tn(ask.length, "Wort", "Wörter")} …`; renderPreview();
    try {
      const res = await aiCall("words", { words: ask.map((a) => a.raw) });
      ask.forEach((a, i) => {
        const o = res.find((x) => x.q === a.raw) || res[i];
        if (!o || !o.ok || !o.w) { items.push({ kind: "invalid", q: a.raw }); return; }
        const m = localMatch(o.w, o.art); items.push(m ? dictItem(m, a.raw) : newItem(o, { meaning: a.meaning }));
      });
    } catch (e) {
      ask.forEach((a) => items.push(a.meaning ? newItem({ w: a.q, art: a.art, pos: a.art ? "noun" : "phrase" }, { meaning: a.meaning }) : { kind: "invalid", q: a.raw, why: aiWhy(e.message) + tt(" – oder Bedeutung mit „=“ angeben") }));
    }
  }
  mine.busy = ""; mine.preview = items; renderPreview();
}
async function mineTopic() {
  const topic = mine.topic.trim(); if (!topic) { toast(tt("Bitte ein Thema eingeben")); return; }
  const level = (LEVELS.find(([r]) => r === St.S.start) || [0, "B1"])[1];
  mine.err = ""; mine.busy = tt`Die KI sucht ${mine.n} Wörter zum Thema „${topic}“ …`; mine.preview = null; renderPreview();
  try {
    const res = await aiCall("topic", { topic, n: mine.n, level, exclude: customWords().map((w) => w.w).slice(0, 300) });
    const seen = new Set();
    mine.preview = res.filter((o) => o.w && !seen.has(norm(o.w)) && seen.add(norm(o.w))).map((o) => { const m = localMatch(o.w, o.art); return m ? dictItem(m, o.w) : newItem(o, { topic }); });
  } catch (e) { mine.err = aiWhy(e.message) + "."; }
  mine.busy = ""; renderPreview();
}
function mineAdd() {
  const pick = (mine.preview || []).filter((x) => x.checked && !x.disabled && x.kind !== "invalid");
  const dictRanks = [];
  pick.forEach((it) => { if (it.kind === "dict") { St.learnWord(it.r); dictRanks.push(it.r); } else St.addCustom(it.data); });
  St.save(); mine.preview = null; mine.text = "";
  renderMine(); getSentences(dictRanks);
  toast(tt`${pick.length} ${tn(pick.length, "Wort", "Wörter")} in den Karteikasten gelegt`);
}

function openWord(r) {
  const w = BY.get(r); const s = St.wordState(r); const L = St.S.learn[r];
  visit({ r, name: sayText(w) });
  const status = s === "known" ? tt("Bekannt") : L ? tt`Im Karteikasten · fällig ${new Date(L.due).toLocaleDateString(locale())} · ${memLabel(r)}` : tt("Noch nicht gelernt");
  openSheet(`${tile(w, "lg", { photo: true })}
    <div><div class="word" style="font-size:1.8rem">${wordHTML(w)}</div><div style="font-size:1.05rem">${gloss(w)}</div>${isAr() && w.ar ? `<div class="en">${esc(w.e)}</div>` : ""}${metaHTML(w)}</div>
    <div class="row">${spkBtn(sayText(w))}<span class="muted small">${status}${Saetze.usedLevel(r) ? ` · ${tt`im Satz: ${Saetze.canUse(r) ? tt("sicher ✓") : tt("1× richtig")}`}` : ""}</span></div>
    <div id="sheetSent" style="display:flex;flex-direction:column;gap:8px">${sentHTML(r)}</div>
    <div class="row">${s === "known" ? `<button class="btn" data-act="relearn" data-r="${r}">${tt("Wieder lernen")}</button>` : `${!L ? `<button class="btn primary" data-act="learn" data-r="${r}">${tt("In den Karteikasten")}</button>` : ""}<button class="btn" data-act="known" data-r="${r}">${tt("Kenne ich")}</button>`}${L || s === "known" ? `<button class="btn" data-act="ownSentence" data-r="${r}">${tt("Satz bilden ✍️")}</button>` : ""}${w.custom ? `<button class="btn ghost danger" data-act="delCustom" data-r="${r}">${tt("Löschen")}</button>` : ""}</div>
    ${photosOn && isNoun(w.p) ? `<div class="credit">${tt("Fotos: Wikipedia / Wikimedia Commons")}</div>` : ""}`, r);
  getSentences([r]);
}
/** A looked-up word as a word object, like the own words. */
const asWord = (d) => ({ r: -1, w: d.w, p: d.art || (d.pos === "noun" ? "" : d.pos), e: d.e, ar: d.ar, emoji: d.s?.emoji || "", s: d.s, custom: true });
/** Full details of a synonym or opposite that is not in the dictionary; it can become an own word. */
function openFound(data) {
  const w = asWord(data); visit({ data, name: sayText(w) });
  openSheet(`${tile(w, "lg", { photo: true })}
    <div><div class="word" style="font-size:1.8rem">${wordHTML(w)}</div><div style="font-size:1.05rem">${gloss(w)}</div>${isAr() && w.ar ? `<div class="en">${esc(w.e)}</div>` : ""}<div class="meta"><span class="pos ${posCls(w)}">${esc(posLabel(w))}</span></div></div>
    <div class="row">${spkBtn(sayText(w))}<span class="muted small">${tt`Nicht unter den ${MAXR.toLocaleString(locale())} Wörtern`}</span></div>
    ${w.s ? `<div id="sheetSent" style="display:flex;flex-direction:column;gap:8px">${detailsHTML(w, w.s)}</div>` : ""}
    <div class="row"><button class="btn primary" data-act="learnFound">${tt("In den Karteikasten")}</button></div>`, -1);
}
/* From word to word inside the sheet (synonym → synonym …): the words before this one, for the back button. */
let trail = [], here = null;
function visit(next) {
  if (!$("sheet").open || !here) trail = [];
  else if (next.r ? next.r !== here.r : next.data !== here.data) trail.push(here);
  here = next;
}
function sheetBack() { const x = trail.pop(); if (!x) return; here = x; if (x.data) openFound(x.data); else if (BY.has(x.r)) openWord(x.r); else closeSheet(); }

/* ---------- Fortschritt ---------- */
function dictMap() {
  const cols = 82, rows = Math.ceil(MAXR / cols), cell = 6, gap = 1;
  const c = document.createElement("canvas"); c.width = cols * (cell + gap); c.height = rows * (cell + gap); c.className = "dictmap"; c.setAttribute("role", "img");
  const cs = getComputedStyle(document.documentElement);
  const col = { new: cs.getPropertyValue("--g0").trim(), learn: cs.getPropertyValue("--learn").trim(), today: cs.getPropertyValue("--learn").trim(), known: cs.getPropertyValue("--g4").trim() };
  const g = c.getContext("2d");
  for (let r = 1; r <= MAXR; r++) { const i = r - 1; g.fillStyle = col[St.wordState(r)]; g.fillRect((i % cols) * (cell + gap), Math.floor(i / cols) * (cell + gap), cell, cell); }
  const k = Object.keys(St.S.known).length, l = Object.keys(St.S.learn).length;
  c.setAttribute("aria-label", tt`Wörterbuch-Karte: ${k} bekannt, ${l} am Lernen, ${MAXR - k - l} neu`);
  const at = (e) => { const b = c.getBoundingClientRect(); return Math.floor(((e.clientY - b.top) / b.height) * rows) * cols + Math.floor(((e.clientX - b.left) / b.width) * cols) + 1; };
  c.addEventListener("pointermove", (e) => { const w = BY.get(at(e)); if (!w) return hideTip(); showTip(e, `#${w.r} ${w.w} – ${trW(w)}`); });
  c.addEventListener("pointerleave", hideTip);
  c.addEventListener("click", (e) => { const r = at(e); if (BY.has(r)) openWord(r); });
  return c;
}
function heatmap() {
  const weeks = 26; const end = today(); const dow = (new Date().getDay() + 6) % 7; // Monday = 0
  const start = addDays(end, -(weeks - 1) * 7 - dow);
  let cells = "";
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i); const n = St.S.hist[d] || 0;
    const l = n === 0 ? 0 : n < 10 ? 1 : n < 25 ? 2 : n < 50 ? 3 : 4;
    cells += d > end ? `<i style="visibility:hidden"></i>` : `<i data-l="${l}" data-tip="${tt`${new Date(d).toLocaleDateString(locale())}: ${n} Wiederholungen`}"></i>`;
  }
  return `<div class="heat" aria-label="${tt`Aktivität der letzten ${weeks} Wochen`}">${cells}</div>
    <div class="legend mt-s"><span>${tt("weniger")}</span>${[0, 1, 2, 3, 4].map((l) => `<i style="background:var(--g${l});margin:0"></i>`).join("")}<span>${tt("mehr")}</span></div>`;
}
function renderStand() {
  const k = Object.keys(St.S.known).length, l = Object.keys(St.S.learn).length; const seen = k + l;
  const boxes = [0, 0, 0, 0, 0, 0, 0]; Object.values(St.S.learn).forEach((x) => boxes[Math.min(x.b, 6)]++);
  const max = Math.max(1, ...boxes); const s = St.stats();
  const theme = document.documentElement.dataset.theme || "system";
  main.innerHTML = `<div class="page-head"><div><h1>${tt("Fortschritt")}</h1><p>${tt`${seen.toLocaleString(locale())} von ${MAXR.toLocaleString(locale())} Wörtern gesehen (${((seen / MAXR) * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %).`}</p></div><a class="icon-btn" href="#einstellungen" aria-label="${tt("Einstellungen")}" title="${tt("Einstellungen")}">${icon("settings")}</a></div>
  <div class="stats">
    <div class="stat"><span class="k">${tt("Bekannt")}</span><span class="v">${k}</span></div>
    <div class="stat"><span class="k">${tt("Am Lernen")}</span><span class="v">${l}</span></div>
    <div class="stat"><span class="k">${tt("Serie")}</span><span class="v">${s.streak}<small> ${tn(s.streak, "Tag", "Tage")}</small></span></div>
    <div class="stat"><span class="k">${tt("Punkte")}</span><span class="v">${s.xp}</span></div>
    <div class="stat"><span class="k">${tt("Nächstes Wort")}</span><span class="v">#${Math.min(St.S.cursor, MAXR)}</span></div>
  </div>
  ${readinessHTML()}
  <div class="grid2">
    <div class="panel pad"><div class="panel-head"><h2>${tt("Wörterbuch-Karte")}</h2><div class="legend"><span><i style="background:var(--g4)"></i>${tt("Bekannt")}</span><span><i style="background:var(--learn)"></i>${tt("Am Lernen")}</span><span><i style="background:var(--g0);box-shadow:inset 0 0 0 1px var(--line-strong)"></i>${tt("Neu")}</span></div></div>
      <div id="mapHost"></div><p class="muted small mt-s m0b">${tt("Ein Kästchen pro Wort, Rang 1 oben links. Antippen öffnet das Wort.")}</p></div>
    <div style="display:flex;flex-direction:column;gap:16px">
      <div class="panel pad"><div class="panel-head"><h2>${tt("Gedächtnis")}</h2><span class="muted small">${tt("Karten nach Stabilität (FSRS)")}</span></div>
        <div class="bars">${boxes.map((n, i) => `<div class="b" data-tip="${tt`${i ? `${tt`Gedächtnis hält ${INTERVAL[i]}${i < 6 ? `–${INTERVAL[i + 1]}` : "+"} Tage`}` : tt("Neu oder gerade vergessen")}: ${n} Karten`}"><span class="n">${n}</span><i style="height:${Math.round((n / max) * 96)}px"></i><span>${i ? INTERVAL[i] + (i < 6 ? "" : "+") : tt("neu")}</span></div>`).join("")}</div></div>
      <div class="panel pad"><div class="panel-head"><h2>${tt("Aktivität")}</h2><span class="muted small">${tt("26 Wochen")}</span></div>${heatmap()}</div>
    </div>
  </div>
  ${cloud.user ? boardSection() : ""}`;
  $("mapHost").appendChild(dictMap());
  const heat = main.querySelector(".heat"); if (heat) heat.scrollLeft = heat.scrollWidth; // narrow screens: show the current week, older weeks scroll in from the left
  if (cloud.user) loadBoard();
}
/* ---------- Einstellungen (own page; from the profile sheet and Fortschritt) ---------- */
function renderSettings() {
  const theme = document.documentElement.dataset.theme || "system";
  const li = (b, sub, ctrl, stack = false) => `<li${stack ? ' class="stack"' : ""}><div class="lab"><b>${b}</b>${sub ? `<span>${sub}</span>` : ""}</div>${ctrl}</li>`;
  const seg = (items, attr, cur) => `<div class="seg">${items.map(([k2, l2]) => `<button data-${attr}="${k2}" aria-pressed="${String(cur) === String(k2)}">${l2}</button>`).join("")}</div>`;
  main.innerHTML = `<a class="back" href="#stand">${tt("← Fortschritt")}</a><div class="page-head"><div><h1>${tt("Einstellungen")}</h1><p>${tt("Wird auf diesem Gerät und – mit Konto – in deinem Lernstand gespeichert.")}</p></div>
    <button class="btn" data-act="account">${cloud.user ? tt("Konto") : tt("Anmelden")}</button></div>
  <div class="section mt-0"><h2>${tt("Sprache")}</h2><ul class="panel settings">
    ${li(tt("Sprache der App"), tt("Menüs, Knöpfe und Hinweise. Die deutschen Wörter und Sätze bleiben deutsch."), uiSeg())}
    ${li(tt("Übersetzung"), tt("Bedeutungen und Beispielsätze auf Englisch oder Arabisch"), trSeg())}
  </ul></div>
  <div class="section"><h2>${tt("Lernen")}</h2><ul class="panel settings">
    ${li(tt("Startniveau"), tt("Ändert nur, wo neue Wörter herkommen. Gelerntes bleibt erhalten."), levelsHTML(), true)}
    ${li(tt("Neue Wörter pro Tag"), "", seg([5, 10, 15, 20, 30].map((n) => [n, n]), "goal", St.S.goal))}
  </ul></div>
  <div class="section"><h2>${tt("Aussehen")}</h2><ul class="panel settings">
    ${li(tt("Darstellung"), "", seg([["system", tt("System")], ["light", tt("Hell")], ["dark", tt("Dunkel")]], "theme", theme))}
    ${li(tt("Akzentfarbe"), tt("Farbe für Knöpfe, Fortschritt und Auswahl"), `<div class="seg">${[["petrol", tt("Petrol")], ["violett", tt("Violett")], ["tinte", tt("Tinte")]].map(([k2, l2]) => `<button data-accent="${k2}" aria-pressed="${(document.documentElement.dataset.accent || "petrol") === k2}"><i class="swatch sw-${k2}"></i>${l2}</button>`).join("")}</div>`)}
    ${li(tt("Fotos bei Nomen"), tt("Bilder von Wikipedia"), `<div class="seg"><button data-photos="1" aria-pressed="${photosOn}">${tt("An")}</button><button data-photos="0" aria-pressed="${!photosOn}">${tt("Aus")}</button></div>`)}
  </ul></div>
  <div class="section"><h2>${tt("Aussprache &amp; Ton")}</h2><ul class="panel settings">
    ${voiceRow()}
    ${li(tt("Sprechtempo"), "", seg([[0.7, tt("Langsam")], [0.9, tt("Normal")], [1.05, tt("Schnell")]], "rate", rate))}
  </ul></div>
  ${cloud.user ? `<div class="section"><h2>${tt("Erinnerung")}</h2><div class="panel" id="pushBox">${pushHTML()}</div></div>` : ""}
  <div class="section"><h2>${tt("Hilfe &amp; Daten")}</h2><ul class="panel settings">
    ${li(tt("Einführung"), tt("Tour durch die App"), `<div class="row"><button class="btn" data-act="help">${tt("Hilfe zu dieser Seite")}</button><button class="btn primary" data-act="tourStart">${tt("Tour starten")}</button></div>`)}
    ${li(tt("Sicherung"), tt("Fortschritt als Datei speichern oder wiederherstellen"), `<div class="row"><button class="btn" data-act="export">${tt("Exportieren")}</button><label class="btn">${tt("Importieren")}<input type="file" accept="application/json" id="importFile" hidden></label></div>`)}
    ${li(tt("Zurücksetzen"), tt("Löscht deinen gesamten Fortschritt"), `<div class="row" id="resetBox"><button class="btn danger" data-act="reset">${tt("Alles löschen")}</button></div>`)}
  </ul></div>`;
  syncLang();
  if (cloud.user) loadPush();
}
/* ---------- daily reminder ---------- */
let push = { loaded: false, on: false, hour: 18, busy: false, err: "" };
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
function pushHTML() {
  if (!cloud.pushReady) return `<p class="muted small empty-line">${tt("Tägliche Erinnerungen sind auf diesem Server noch nicht eingerichtet.")}</p>`;
  if (isIOS && !standalone()) return `<p class="muted small empty-line">${tt("Auf dem iPhone gibt es Erinnerungen nur in der installierten App: Teilen → „Zum Home-Bildschirm“, dann die App von dort öffnen.")}</p>`;
  if (!push.loaded) return `<div class="pad-s"><div class="skel"></div></div>`;
  return `<ul class="settings"><li><div class="lab"><b>${tt("Tägliche Erinnerung")}</b><span>${push.on ? tt`Jeden Tag um ${push.hour} Uhr, wenn Karten fällig sind oder deine Serie in Gefahr ist.` : tt("Eine Nachricht am Tag, nur wenn es etwas zu tun gibt.")}</span></div><div class="seg"><button data-push="1" aria-pressed="${push.on}" ${push.busy ? "disabled" : ""}>${tt("An")}</button><button data-push="0" aria-pressed="${!push.on}" ${push.busy ? "disabled" : ""}>${tt("Aus")}</button></div></li>
    ${push.on ? `<li><div class="lab"><b>${tt("Uhrzeit")}</b></div><select id="pushHour" class="input w-auto">${Array.from({ length: 17 }, (_, i) => i + 6).map((h) => `<option value="${h}" ${h === push.hour ? "selected" : ""}>${tt`${h}:00 Uhr`}</option>`).join("")}</select></li>` : ""}
    ${push.err ? `<li><div class="note" style="flex:1">${esc(push.err)}</div></li>` : ""}</ul>`;
}
const drawPush = () => { const el = $("pushBox"); if (el) el.innerHTML = pushHTML(); };
async function loadPush() {
  if (!cloud.pushReady || push.loaded) return drawPush();
  try { const p = await cloud.pushGet(); push.on = !!p?.on && "Notification" in window && Notification.permission === "granted"; push.hour = p?.hour ?? 18; } catch (e) { console.warn(e); }
  push.loaded = true; drawPush();
}
async function setPush(on) {
  push.busy = true; push.err = ""; drawPush();
  try { if (on) await cloud.pushOn(push.hour); else await cloud.pushOff(); push.on = on; toast(on ? tt`Erinnerung jeden Tag um ${push.hour} Uhr` : tt("Erinnerung aus")); }
  catch (e) { console.warn(e); push.err = { denied: tt("Benachrichtigungen sind blockiert. Erlaube sie in den Browser-Einstellungen für diese Seite."), unsupported: tt("Dieser Browser unterstützt keine Push-Nachrichten.") }[e.message] || tt("Das hat nicht geklappt – sind die neuesten Firestore-Regeln veröffentlicht?"); }
  push.busy = false; drawPush();
}
const myBoardName = () => St.S.board?.name || cloud.user?.displayName || (cloud.user?.email || "").split("@")[0] || "";
function boardSection() {
  const on = !!St.S.board?.visible;
  return `<div class="section"><h2>${tt("Rangliste")}</h2><div class="panel">
    <ul class="settings"><li><div class="lab"><b>${tt("Auf der Rangliste zeigen")}</b><span>${on ? tt("Andere angemeldete Lernende sehen deinen Namen, deine Punkte und deine Serie.") : tt("Du bist nicht sichtbar. Die Rangliste siehst du trotzdem.")}</span></div><div class="seg"><button data-board="1" aria-pressed="${on}">${tt("An")}</button><button data-board="0" aria-pressed="${!on}">${tt("Aus")}</button></div></li>
    ${on ? `<li><div class="lab"><b>${tt("Anzeigename")}</b><span>${tt("So erscheinst du auf der Rangliste")}</span></div><form id="boardName" class="row"><input class="input" name="n" maxlength="40" value="${esc(myBoardName())}" style="width:200px"><button class="btn" type="submit">${tt("Speichern")}</button></form></li>` : ""}</ul>
    <div id="board"><div class="pad-s"><div class="skel"></div></div></div></div></div>`;
}
async function loadBoard() {
  let all = [];
  try { all = await cloud.leaderboard(); } catch (e) { console.warn(e); }
  const el = $("board"); if (!el) return;
  if (!all.length) { el.innerHTML = `<p class="muted small empty-line">${tt`Noch niemand auf der Rangliste.${St.S.board?.visible ? "" : tt(" Sei die erste Person – schalte oben „An“.")}`}</p>`; return; }
  const me = all.findIndex((p) => p.id === cloud.user?.uid);
  const row = (p, i) => `<li class="${p.id === cloud.user?.uid ? "me" : ""}"><span class="pl">${i + 1}</span><span class="av" style="${p.photo ? `background-image:url('${esc(p.photo)}')` : ""}">${p.photo ? "" : esc((p.name || "?")[0].toUpperCase())}</span><span class="nm">${esc(p.name || "—")}</span><span class="muted small">${tt`${p.known || 0} bekannt · Serie ${p.streak || 0}`}</span><span class="sc">${p.xp || 0}</span></li>`;
  el.innerHTML = `<ol class="board">${all.slice(0, 20).map(row).join("")}${me >= 20 ? `<li class="gap" aria-hidden="true"><span class="pl">…</span></li>${row(all[me], me)}` : ""}</ol>
    <p class="muted small" style="margin:0;padding:8px 14px 12px">${tt`${all.length} ${tn(all.length, "Person", "Personen")} auf der Rangliste`}${St.S.board?.visible && me >= 0 ? ` · ${tt`dein Platz: ${me + 1}`}` : ""}</p>`;
}
/* ---------- Google sign-in for the Windows app (runs in the normal browser) ---------- */
let desk = { busy: false, done: false, err: "" };
function renderDeskLogin(arg) {
  const [port, state] = String(arg || "").split("~");
  if (!/^\d+$/.test(port || "") || !state) { main.innerHTML = `<div class="deck"><div class="panel empty"><h2>${tt("Ungültiger Link")}</h2><p>${tt("Starte die Anmeldung bitte erneut in der Windows-App.")}</p></div></div>`; return; }
  main.innerHTML = `<div class="deck"><div class="panel empty"><div class="big">${glyph(desk.done ? "✓" : "🖥️")}</div><h2>${desk.done ? tt("Angemeldet") : tt("Anmeldung für die Windows-App")}</h2>
    <p>${desk.done ? tt("Du bist jetzt auch in der Windows-App angemeldet. Dieses Fenster kannst du schließen.") : tt("Google erlaubt die Anmeldung nur im Browser. Melde dich hier an – die Windows-App übernimmt die Anmeldung automatisch.")}</p>
    ${desk.done ? "" : `<button class="btn block gbtn" data-act="deskGoogle" ${desk.busy ? "disabled" : ""}>${GLOGO} ${desk.busy ? tt("Wird angemeldet …") : tt("Mit Google anmelden")}</button>
    <p class="small muted">${tt("Fragt der Browser, ob die Seite auf Geräte im lokalen Netzwerk zugreifen darf: <b>Zulassen</b> – so erreicht die Anmeldung die App auf diesem PC.")}</p>`}
    ${desk.err ? `<div class="note">${esc(desk.err)}</div>` : ""}</div></div>`;
}
async function deskGoogle() {
  const [port, state] = viewArg.split("~"); desk = { busy: true, done: false, err: "" }; renderDeskLogin(viewArg);
  try { await cloud.googleHandoff(port, state); desk = { busy: false, done: true, err: "" }; }
  catch (x) { console.warn(x); desk = { busy: false, done: false, err: x?.message === "handoff" || x instanceof TypeError ? tt("Die Windows-App war nicht erreichbar. Ist sie noch geöffnet? Starte die Anmeldung dort bitte erneut.") : authMsg(x) }; }
  renderDeskLogin(viewArg);
}

/* ---------- account ---------- */
const GLOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
function renderAvatar() {
  const b = $("accountBtn"); const u = cloud.user;
  if (u?.photoURL) { b.style.backgroundImage = `url('${u.photoURL}')`; b.textContent = ""; }
  else if (u) { b.style.backgroundImage = ""; b.textContent = (u.displayName || u.email || "?")[0].toUpperCase(); }
  else { b.style.backgroundImage = ""; b.innerHTML = icon("user"); }
}
/** App and translation language inside the profile sheet (on phones the top bar has no language switch). */
const langRow = () => `<div class="row between sheetlang"><span class="row gap-s">${icon("languages")}<b>${tt("Sprache der App")}</b></span>${uiSeg()}</div>
  <div class="row between sheetlang"><b>${tt("Übersetzung")}</b>${trSeg()}</div>`;
function openAccount(mode = "in", err = "") {
  if (!cloud.enabled) { openSheet(`<h2>${tt("Konto")}</h2><p class="muted m0">${tt("Diese Version läuft ohne Firebase. Dein Fortschritt wird nur in diesem Browser gespeichert.")}</p>${langRow()}<a class="btn" href="#einstellungen" data-act="closeSheet">${icon("settings")} ${tt("Einstellungen")}</a>`); return; }
  const u = cloud.user;
  if (u) {
    openSheet(`<h2>${tt("Konto")}</h2><div class="row" style="gap:12px"><span class="avatar" style="width:44px;height:44px;${u.photoURL ? `background-image:url('${esc(u.photoURL)}')` : ""}">${u.photoURL ? "" : esc((u.displayName || u.email || "?")[0].toUpperCase())}</span><div><b>${esc(u.displayName || tt("Ohne Namen"))}</b><div class="muted small">${esc(u.email || "")}</div></div></div>
      <p class="muted small m0">${tt("Dein Fortschritt wird automatisch auf allen Geräten gespeichert, auf denen du angemeldet bist.")}</p>
      ${langRow()}<div class="row between"><a class="btn" href="#einstellungen" data-act="closeSheet">${icon("settings")} ${tt("Einstellungen")}</a><button class="btn" data-act="signout">${tt("Abmelden")}</button></div>`); return;
  }
  const up = mode === "up";
  openSheet(`<h2>${up ? tt("Konto erstellen") : tt("Anmelden")}</h2>
    <button class="btn block gbtn" data-act="google">${GLOGO} ${up ? tt("Mit Google registrieren") : tt("Mit Google anmelden")}</button>
    <div class="divider">${tt("oder mit E-Mail")}</div>
    <form id="authForm" class="form">${up ? `<label class="field">${tt("Name")}<input name="name" autocomplete="name" required maxlength="60"></label>` : ""}
      <label class="field">${tt("E-Mail")}<input name="email" type="email" autocomplete="email" required></label>
      <label class="field">${tt("Passwort")}<input name="pw" type="password" autocomplete="${up ? "new-password" : "current-password"}" minlength="6" required></label>
      ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ""}
      <button class="btn primary block" type="submit">${up ? tt("Konto erstellen") : tt("Anmelden")}</button></form>
    <div class="row between">${up ? `<button class="btn ghost" data-act="mode-in">${tt("Ich habe schon ein Konto")}</button>` : `<button class="btn ghost" data-act="mode-up">${tt("Neues Konto erstellen")}</button><button class="btn ghost" data-act="forgot">${tt("Passwort vergessen?")}</button>`}</div>
    ${langRow()}<a class="btn ghost" href="#einstellungen">${icon("settings")} ${tt("Einstellungen (auch ohne Konto)")}</a>`);
  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { if (up) await cloud.signUpEmail(f.get("name"), f.get("email"), f.get("pw")); else await cloud.signInEmail(f.get("email"), f.get("pw")); closeSheet(); }
    catch (x) { openAccount(mode, authMsg(x)); }
  });
}
const authMsg = (e) => ({
  "auth/invalid-credential": tt("E-Mail oder Passwort ist falsch."), "auth/email-already-in-use": tt("Diese E-Mail ist schon registriert."),
  "auth/weak-password": tt("Das Passwort braucht mindestens 6 Zeichen."), "auth/too-many-requests": tt("Zu viele Versuche. Bitte später erneut."),
  "auth/popup-closed-by-user": tt("Das Google-Fenster wurde geschlossen."), "auth/cancelled-popup-request": tt("Anmeldung abgebrochen."),
  "auth/unauthorized-domain": tt("Diese Adresse ist in Firebase nicht freigegeben."), "auth/network-request-failed": tt("Keine Verbindung."), "auth/timeout": tt("Die Anmeldung im Browser wurde nicht abgeschlossen."),
})[e?.code] || tt`Anmeldung fehlgeschlagen (${e?.code || e?.message || e}).`;

/* ---------- sheet, toast, tooltip ---------- */
let sheetWord = 0;
function openSheet(html, r = 0) {
  const moved = r < 0 || r !== sheetWord; sheetWord = r; if (!r) { trail = []; here = null; }
  $("sheetBody").innerHTML = `<button class="icon-btn sheet-close" data-act="closeSheet" aria-label="${tt("Schließen")}">${icon("x")}</button>`
    + (trail.length ? `<button class="btn ghost sheet-back" data-act="sheetBack" aria-label="${tt`Zurück zu ${esc(trail.at(-1).name)}`}">${icon("chevron-left")}${esc(trail.at(-1).name)}</button>` : "") + html;
  const d = $("sheet"); if (!d.open) d.showModal(); else if (moved) { $("sheetBody").scrollTop = 0; $("sheetBody").querySelector("button").focus(); } attachPhotos(d); syncLang();
}
function closeSheet() { $("sheet").close(); sheetWord = 0; }
$("sheet").addEventListener("click", (e) => { if (e.target === $("sheet") || e.target.closest('a[href^="#"]')) closeSheet(); });
$("sheet").addEventListener("close", () => { sheetWord = 0; trail = []; here = null; if (welcomeOpen) { welcomeOpen = false; markTourSeen(); } });
let tT; function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tT); tT = setTimeout(() => (t.hidden = true), 2400); }
function showTip(e, text) { const t = $("tip"); t.textContent = text; t.hidden = false; t.style.left = Math.min(innerWidth - t.offsetWidth - 8, e.clientX + 12) + "px"; t.style.top = e.clientY - 34 + "px"; }
function hideTip() { $("tip").hidden = true; }
document.addEventListener("pointerover", (e) => { const el = e.target.closest?.("[data-tip]"); if (el) showTip(e, el.dataset.tip); });
document.addEventListener("pointerout", (e) => { if (e.target.closest?.("[data-tip]")) hideTip(); });

Learn.initLearn({ gloss, trW, isAr, spkBtn, speak, prepare: (t) => Voice.prepare(t, rate), toast, sentHTML, openWord });
Saetze.initSaetze({ gloss, isAr, spkBtn, speak, toast });
Patient.initPatient({ isAr, spkBtn, toast, rate: () => rate });
Atlas.initAtlas({ gloss, isAr, spkBtn, speak, toast });
Related.initRelated({ gloss, spkBtn, metaHTML, sTr, aiWhy, openWord, openFound, toWord: asWord, toData: (o) => newItem(o).data });
Recheck.initRecheck({ gloss, isAr, spkBtn, speak, sentHTML });

/* ---------- routing / render ---------- */
const TAB_OF = { einstellungen: "stand", thema: "themen", lektion: "themen", atlas: "themen", saetze: "ueben", patient: "ueben", karten: "ueben", schreiben: "ueben", pruefen: "heute", quiz: "ueben", artikel: "ueben", erklaer: "ueben", duell: "ueben" };
const VIEWS = {
  heute: () => renderHeute(), karten: () => renderKarten(), woerter: () => renderWoerter(), stand: () => renderStand(), einstellungen: () => renderSettings(),
  themen: () => Learn.renderThemen(), thema: () => Learn.renderThema(viewArg), lektion: () => Learn.renderLektion(viewArg), ueben: () => Learn.renderUeben(),
  schreiben: () => Learn.renderSchreiben(), quiz: () => Learn.renderQuiz(), artikel: () => Learn.renderArtikel(),
  "desktop-login": () => renderDeskLogin(viewArg), pruefen: () => Recheck.renderRecheck(), atlas: () => Atlas.renderAtlas(viewArg),
  erklaer: () => Learn.renderErklaer(), duell: () => Learn.renderDuell(viewArg), saetze: () => Saetze.renderSaetze(viewArg), patient: () => Patient.renderPatient(viewArg),
};
let viewArg = "", lastRoute = "";
function render() {
  applyUi();
  const route = view + "/" + viewArg; // a new screen fades in; re-renders of the same screen don't
  if (route !== lastRoute) { lastRoute = route; if (view === "karten") kDone = 0; main.classList.remove("enter"); void main.offsetWidth; main.classList.add("enter"); }
  const tab = TAB_OF[view] || view;
  document.querySelectorAll("#dock a").forEach((a) => (a.dataset.v === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  (VIEWS[view] || VIEWS.heute)();
  renderBadge(); syncLang();
}
function renderBadge() { const n = St.S.start ? St.dueDeck().length : 0; const b = $("dueBadge"); b.hidden = !n; b.textContent = n > 99 ? "99+" : n; }
let rs = 0; function renderSoon() { cancelAnimationFrame(rs); rs = requestAnimationFrame(() => {
  if (view === "heute") {
    document.querySelectorAll("#todayList .wrow[data-r]").forEach((c) => {
      const r = Number(c.dataset.r); const sig = SENT[r] ? "f" : pending.has(r) ? "p" : "n";
      if (c.dataset.sig === sig) return; c.dataset.sig = sig; c.querySelector(".wbody").innerHTML = sentHTML(r);
    });
    const note = AI.aiState; if (note !== renderSoon.last) { renderSoon.last = note; const el = $("aiNote"); if (el) el.innerHTML = aiNote(); }
  } else if (view === "karten") { const r = St.dueDeck()[0]; const b = document.querySelector(".face.back"); if (r && b) { b.innerHTML = cardBack(BY.get(r), St.S.learn[r]); attachPhotos(b); } }
  Learn.refreshSentences(view);
  if (sheetWord > 0 && $("sheetSent")) $("sheetSent").innerHTML = sentHTML(sheetWord);
  Related.refreshPop();
}); }
onAI(renderSoon);
document.addEventListener("click", (e) => { const a = e.target.closest('a[href="#todayList"]'); if (!a) return; e.preventDefault(); $("todayList")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
function route() {
  let hash = (location.hash || "#heute").slice(1); try { hash = decodeURIComponent(hash); } catch {} // a stray % in the link
  const [h, arg = ""] = hash.split("/");
  const v = VIEWS[h] ? h : "heute";
  if (v !== view || arg !== viewArg) { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); Learn.leave(); Patient.leave(); Recheck.leave(); view = v; viewArg = arg; flipped = false; window.scrollTo({ top: 0 }); }
  render();
  if (view === "karten") getSentences(St.dueDeck().slice(0, 8));
  if (view === "heute" && St.S.start) getSentences([...St.S.today.ranks, ...St.peek(4)]);
}
addEventListener("hashchange", route);

/* ---------- events ---------- */
document.addEventListener("change", (e) => {
  if (Atlas.onChange(e)) return;
  const r = Number(e.target.dataset?.know);
  if (r) {
    const row = e.target.closest(".wrow"); const on = e.target.checked;
    if (on) St.markKnown(r); else St.unmarkKnown(r);
    row.outerHTML = wordRow(r); attachPhotos(document.querySelector(`.wrow[data-r="${r}"]`));
    const plan = main.querySelector(".plan"); if (plan) plan.outerHTML = planHTML();
    toast(on ? tt`„${BY.get(r).w}“ als bekannt markiert – wird später einmal geprüft` : tt`„${BY.get(r).w}“ wieder im Karteikasten`);
  }
  if (e.target.id === "importFile") importBackup(e.target.files[0]);
  if (e.target.id === "voiceSel") pickVoice(e.target.value);
  if (e.target.id === "pushHour") { push.hour = Number(e.target.value); cloud.pushHour(push.hour).then(() => { toast(tt`Erinnerung um ${push.hour} Uhr`); drawPush(); }).catch(() => toast(tt("Nicht gespeichert – Verbindung?"))); }
  if (e.target.dataset?.pi && mine.preview) { mine.preview[Number(e.target.dataset.pi)].checked = e.target.checked; renderPreview(); }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "q") { dict.q = e.target.value; dict.limit = 120; renderWoerter(true); }
  if (e.target.id === "mineText") mine.text = e.target.value;
  Learn.onInput(e); Saetze.onInput(e); Patient.onInput(e);
  if (e.target.id === "mineTopic") mine.topic = e.target.value;
});
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "mineTopic") { e.preventDefault(); mineTopic(); } });
document.addEventListener("click", async (e) => {
  const t = e.target.closest("button,[data-open],#flipInner"); if (!t) return;
  if (t.dataset.say) { e.stopPropagation(); speak(t.dataset.say); return; }
  if (Related.onClick(t)) return;
  if (t.id === "flipInner") { flip(); return; }
  if (t.dataset.open) { openWord(Number(t.dataset.open)); return; }
  if (t.dataset.exp) { const r = Number(t.dataset.exp); const row = t.closest(".wrow"); const open = !row.classList.contains("open"); row.classList.toggle("open", open); t.setAttribute("aria-expanded", String(open)); if (open) { openRows.add(r); getSentences([r]); } else openRows.delete(r); return; }
  if (t.dataset.welcome) {
    const w = t.dataset.welcome; closeSheet();
    if (w === "skip") { markTourSeen(); return; }
    pickUi(w); setTimeout(() => startTour(), 150); return;
  }
  if (Learn.onClick(t, e)) return;
  if (Patient.onClick(t) || Saetze.onClick(t) || Atlas.onClick(t) || Recheck.onClick(t)) return;
  if (t.dataset.start) {
    const r = Number(t.dataset.start); const first = !St.S.start; St.setStart(r);
    if (first) { render(); getSentences([...St.S.today.ranks, ...St.peek(6)]); } else { toast(tt`Neue Wörter ab Rang ${r}`); render(); }
    return;
  }
  if (t.dataset.ui) {
    const up = !!document.querySelector('#authForm [name="name"]'), inSheet = $("sheet").open; flipped = false; pickUi(t.dataset.ui);
    if (inSheet) { openAccount(up ? "up" : "in"); $("sheet").querySelector(`[data-ui="${uiLang()}"]`)?.focus(); } return;
  }
  if (t.dataset.lang) { St.S.ui ||= uiLang(); St.S.lang = t.dataset.lang; St.save(); syncLang(); flipped = false; render(); return; }
  if (t.dataset.wview) { dict.view = t.dataset.wview; renderWoerter(); return; }
  if (t.dataset.topic) { mine.topic = t.dataset.topic; const i = $("mineTopic"); if (i) i.value = mine.topic; document.querySelectorAll("[data-topic]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.topic === mine.topic))); return; }
  if (t.dataset.mn) { mine.n = Number(t.dataset.mn); document.querySelectorAll("[data-mn]").forEach((b) => b.setAttribute("aria-pressed", String(b === t))); return; }
  if (t.dataset.dir) { dir = t.dataset.dir; lsSet("wz-dir", dir); flipped = false; renderKarten(); return; }
  if (t.dataset.pos) { dict.pos = t.dataset.pos; dict.limit = 120; renderWoerter(true); return; }
  if (t.dataset.st) { dict.st = t.dataset.st; dict.limit = 120; renderWoerter(true); return; }
  if (t.dataset.goal) { St.S.goal = Number(t.dataset.goal); St.save(); render(); return; }
  if (t.dataset.theme) { const th = t.dataset.theme; if (th === "system") { delete document.documentElement.dataset.theme; try { localStorage.removeItem("wz-theme"); } catch {} } else { document.documentElement.dataset.theme = th; try { localStorage.setItem("wz-theme", th); } catch {} } render(); return; }
  if (t.dataset.accent) { const a = t.dataset.accent; if (a === "petrol") { delete document.documentElement.dataset.accent; try { localStorage.removeItem("wz-accent"); } catch {} } else { document.documentElement.dataset.accent = a; try { localStorage.setItem("wz-accent", a); } catch {} } render(); return; }
  if (t.dataset.photos) { setPhotos(t.dataset.photos === "1"); location.reload(); return; }
  if (t.dataset.push) { setPush(t.dataset.push === "1"); return; }
  if (t.dataset.board) { St.S.board = { ...(St.S.board || {}), visible: t.dataset.board === "1", name: St.S.board?.name || myBoardName() }; St.save(); renderStand(); toast(St.S.board.visible ? tt("Du bist jetzt auf der Rangliste") : tt("Du bist nicht mehr auf der Rangliste")); setTimeout(loadBoard, 1500); return; }
  if (t.dataset.grade) { doAnswer(Number(t.dataset.grade)); return; }
  if (t.dataset.rate) { rate = Number(t.dataset.rate); lsSet("wz-rate", rate); speak("Guten Tag"); render(); return; }
  const r = Number(t.dataset.r);
  switch (t.dataset.act) {
    case "install": if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; renderHeute(); }); } break;
    case "installNo": lsSet("wz-install", "later"); renderHeute(); break;
    case "expAll": allOpen = !allOpen; openRows = new Set(); renderHeute(); break;
    case "more": { const n = St.moreWords(St.S.goal); renderHeute(); getSentences([...n, ...St.peek(4)]); break; }
    case "more2": St.moreWords(St.S.goal); location.hash = "heute"; break;
    case "practice": location.hash = "karten"; break;
    case "retry": AI.resetAI(); render(); getSentences([...St.S.today.ranks]); break;
    case "again": doAnswer(1); break;
    case "good": doAnswer(3); break;
    case "flip": flip(); break;
    case "retire": { const x = St.dueDeck()[0]; St.retire(x); flipped = false; renderKarten(); toast(tt`„${BY.get(x).w}“ als bekannt markiert`); break; }
    case "learn": St.learnWord(r); openWord(r); toast(tt("In den Karteikasten gelegt")); break;
    case "learnFound": { if (!here?.data) break; const id = St.addCustom(here.data); St.save(); here = { r: id, name: here.name }; openWord(id); if (view === "woerter") renderWoerter(true); toast(tt("In den Karteikasten gelegt")); break; }
    case "sheetBack": sheetBack(); break;
    case "known": St.retire(r); openWord(r); if (view === "woerter") renderWoerter(true); break;
    case "relearn": St.unmarkKnown(r); openWord(r); if (view === "woerter") renderWoerter(true); break;
    case "moreList": moreWords(); break;
    case "mineCheck": mineCheck(); break;
    case "mineTopic": mineTopic(); break;
    case "mineAdd": mineAdd(); break;
    case "mineClear": mine.preview = null; mine.err = ""; renderPreview(); break;
    case "delCustom": { const w = BY.get(r); St.removeCustom(r); closeSheet(); if (view === "woerter") renderWoerter(); toast(tt`„${w?.w}“ gelöscht`); break; }
    case "ownSentence": closeSheet(); location.hash = `saetze/eigen~${r}`; break;
    case "deskGoogle": deskGoogle(); break;
    case "account": openAccount(); break;
    case "mode-up": openAccount("up"); break;
    case "mode-in": openAccount("in"); break;
    case "closeSheet": closeSheet(); break;
    case "google": t.disabled = true; if (cloud.desktop) toast(tt("Google-Anmeldung im Browser – danach geht es hier automatisch weiter")); try { await cloud.signInGoogle(); closeSheet(); } catch (x) { console.warn(x); openAccount("in", authMsg(x)); } break;
    case "forgot": { const em = document.querySelector('#authForm [name="email"]')?.value; if (!em) { openAccount("in", tt("Bitte zuerst deine E-Mail-Adresse eintragen.")); break; } try { await cloud.resetPassword(em); toast(tt("E-Mail zum Zurücksetzen verschickt")); } catch (x) { openAccount("in", authMsg(x)); } break; }
    case "signout": case "signoutForce":
      t.disabled = true;
      if (t.dataset.act === "signout" && !(await sync.flush())) {
        openSheet(`<h2>${tt("Noch nicht gespeichert")}</h2><p class="muted m0">${tt("Deine letzten Antworten sind noch nicht in deinem Konto. Prüfe die Internetverbindung und versuche es erneut. Wenn du dich trotzdem abmeldest, gehen sie verloren.")}</p><div class="row end"><button class="btn danger" data-act="signoutForce">${tt("Trotzdem abmelden")}</button><button class="btn primary" data-act="signout">${tt("Erneut versuchen")}</button></div>`); break;
      }
      sync.stop(); await cloud.pushForget(); push = { loaded: false, on: false, hour: 18, busy: false, err: "" }; await cloud.signOut(); closeSheet(); St.replaceState(St.fresh()); lsSet(LS, St.S); toast(tt("Abgemeldet")); render(); break;
    case "voiceTest": voiceSample(); break;
    case "voiceLoad": voiceNew = true; Neural.load(); break;
    case "voiceDel": await Neural.remove(); Voice.setVoice(""); $("voiceRow").outerHTML = voiceRow(); toast(tt("Natürliche Stimmen gelöscht")); break;
    case "export": exportBackup(); break;
    case "tourStart": closeSheet(); startTour(); break;
    case "help": openSheet(helpHTML(view)); break;
    case "reset": $("resetBox").innerHTML = `<span class="small">${tt("Wirklich alles löschen?")}</span><button class="btn danger" data-act="resetYes">${tt("Ja, löschen")}</button><button class="btn ghost" data-act="resetNo">${tt("Abbrechen")}</button>`; break;
    case "resetYes": { const g = St.S.goal, rev = St.S.rev; St.replaceState({ ...St.fresh(), rev }); St.S.goal = g; St.save(); location.hash = "heute"; render(); break; }
    case "resetNo": render(); break;
  }
});
$("accountBtn").addEventListener("click", () => openAccount());
$("helpBtn").addEventListener("click", () => openSheet(helpHTML(view)));
document.addEventListener("submit", (e) => {
  if (e.target.id === "boardName") { e.preventDefault(); const n = String(new FormData(e.target).get("n") || "").trim().slice(0, 40); if (!n) return toast(tt("Bitte einen Namen eingeben")); St.S.board = { ...(St.S.board || {}), name: n }; St.save(); toast(tt("Name gespeichert")); setTimeout(loadBoard, 1500); return; }
  if (!Saetze.onSubmit(e) && !Recheck.onSubmit(e)) Learn.onSubmit(e);
});
document.addEventListener("keydown", (e) => {
  // Ctrl/⌘+K (or "/" outside text fields): search the dictionary from anywhere
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing && !document.querySelector("dialog[open]"))) {
    e.preventDefault(); dict.view = "dict"; if (view !== "woerter") location.hash = "woerter"; setTimeout(() => { const q = $("q"); q?.focus(); q?.select(); }, 60); return;
  }
  if (document.querySelector("dialog[open]")) return; // the screen behind a sheet or pop-up takes no keys
  if (Learn.onKey(e, view) || Saetze.onKey(e, view) || Patient.onKey(e, view) || Atlas.onKey(e, view) || Recheck.onKey(e, view)) return;
  if (view !== "karten" || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if ((e.key === " " || e.key === "Enter") && e.target.closest?.("a, button")) return; // the focused button or link does its own job
  if ((e.key === " " || e.key === "Enter") && !flipped && $("flip")) { e.preventDefault(); flip(); }
  else if (flipped && e.key === "ArrowLeft") doAnswer(1);
  else if (flipped && e.key === "ArrowRight") doAnswer(3);
  else if (flipped && /^[1-4]$/.test(e.key)) doAnswer(Number(e.key));
});

function exportBackup() {
  const blob = new Blob([JSON.stringify(St.S, null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `wortschatz-4034-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importBackup(file) {
  try { const raw = JSON.parse(await file.text()); if (!St.validBackup(raw)) throw 0; const x = St.migrate(raw); St.replaceState({ ...x, rev: St.S.rev }); St.save(); toast(tt("Sicherung wiederhergestellt")); render(); }
  catch { toast(tt("Diese Datei ist keine gültige Sicherung")); }
}

/* ---------- boot ---------- */
const local = St.migrate(lsGet(LS)); if (local) St.replaceState(local);
// The day's new words wait for the cloud copy: added to an old copy they would repeat words already learned on another device.
let dayReady = !cloud.enabled;
function startDay() { dayReady = true; return St.ensureToday(); }
if (dayReady) St.ensureToday(); else setTimeout(() => { if (!dayReady && startDay()) render(); }, 6000); // offline or Firebase slow
route(); renderAvatar(); setSync();
/* Welcome (language choice → tour) only for someone new. When signed in, wait until the cloud copy is in:
   a fresh device or a cleared webview (the Windows app clears it on every update) has no local flag yet. */
let welcomeOpen = false, welcomeChecked = false;
function maybeWelcome() {
  if (welcomeChecked) return; welcomeChecked = true;
  if (tourSeen()) return;
  setTimeout(() => { if (tourSeen() || $("sheet").open) return; openSheet(welcomeHTML()); welcomeOpen = true; }, 300);
}
if (!cloud.enabled) maybeWelcome();
else setTimeout(maybeWelcome, 6000); // offline or Firebase slow: don't wait forever
if (cloud.enabled) {
  cloud.init().then(() => {
    cloud.redirectResult().catch((x) => openAccount("in", authMsg(x)));
    cloud.onUser(async (u) => {
      renderAvatar();
      if (!u) { sync.pause(); setSync(); if (await cloud.authReady()) return; if (startDay()) render(); maybeWelcome(); return; }
      await sync.start(u.uid);
      if (cloud.user?.uid !== u.uid) return; // signed out meanwhile
      if (St.S.onboarded || St.S.start) markTourSeen();
      if (welcomeOpen && tourSeen()) closeSheet(); // the account already knows this learner
      maybeWelcome();
      cloud.watchProgress((d) => sync.remote(St.migrate(d)));
      AI.resetAI(); startDay(); render();
      if (St.S.start) getSentences([...St.S.today.ranks, ...St.peek(6)]);
    });
  }).catch((e) => { console.warn("Firebase init failed", e); if (startDay()) render(); });
}
setInterval(() => { if (dayReady && St.ensureToday()) render(); }, 60_000);
