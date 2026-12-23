// Patientengespräch: spoken simulation of the Fachsprachprüfung, Teil 1 (history taken aloud from an AI patient) and Teil 2
// (write-up on the Anamnesebogen), then corrections for both. The running case lives in localStorage on this device;
// a finished case leaves one small entry in the synced state (S.sim).
import { tt, locale, uiLang } from "./i18n.js";
import * as St from "./state.js";
import { icon } from "./icons.js";
import { aiCall } from "./ai.js";
import { cloud } from "./cloud.js";
import { esc } from "./visuals.js";
import { $, mainEl, announce } from "./util.js";
import { PATIENTS, TOPICS, DOC_FIELDS, patientById, ageOf } from "./data/patients.js";
import { listen, stopListening, cancelListen, listening, canListen } from "./speech.js";
import { sayAs, hush, hasVoice } from "./voice.js";

let H; // UI helpers from main.js
export function initPatient(h) { H = h; }
const main = mainEl;

const LS = "wz-patient";
const LIMIT = 20 * 60; // seconds per part, as in the exam
const read = () => { try { return JSON.parse(localStorage.getItem(LS) || "null"); } catch { return null; } };
/** { id, case, phase: "talk"|"doc"|"result", talk: [{role,text}], draft, talkSec, docSec, doc: {}, res: {talk,doc}, saved } */
let ss = read(); if (ss && !patientById(ss.case)) ss = null;
const keep = () => { try { if (ss) localStorage.setItem(LS, JSON.stringify(ss)); else localStorage.removeItem(LS); } catch {} };

let shown = "";        // case id on screen, "" when another view is open
let busy = "";         // "talk" while the patient answers, "review" while corrections load
let note = "";         // problem to show above the input
let noMic = "";        // why speaking doesn't work here: "service" | "denied" | "nomic"
let open = new Set();  // patient lines whose text the learner revealed
let readAlong = false; // show all patient lines as text
let auto = true;       // microphone on again after the patient's answer
let lines = 0;         // lines on screen, to notice new ones
let tick = 0, confirmEnd = false;

const LEVEL = { unter: ["Noch unter der Bestehensgrenze", "bad"], knapp: ["Knapp an der Bestehensgrenze", "mid"], sicher: ["Über der Bestehensgrenze", "good"] };
const errText = (code) => ({ auth: tt("Für das Gespräch mit dem KI-Patienten bitte anmelden."), limited: tt("Gerade zu viele Anfragen. Bitte in ein paar Minuten nochmal."), off: tt("Die KI ist auf diesem Server nicht eingerichtet.") })[code] || tt("Keine Antwort bekommen. Bitte nochmal versuchen.");
const hearable = hasVoice;
const clock = (sec) => { const s = Math.max(0, LIMIT - sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/* ---------- list of cases ---------- */
export function renderPatient(arg = "") {
  const c = patientById(arg);
  if (!c) return renderList();
  if (!ss || ss.case !== c.id) return renderIntro(c);
  // Progress from another device or a new day redraws the current view: don't take the cursor away while someone is writing.
  if (shown === c.id && $(ss.phase === "doc" ? "simForm" : ss.phase === "talk" ? "simText" : "")) return;
  shown = c.id; startClock();
  if (ss.phase === "doc") return renderDoc(c);
  if (ss.phase === "result") return renderResult(c);
  renderTalk(c);
}
function renderList() {
  shown = "";
  const runs = Object.entries(St.S.sim || {}).sort((a, b) => Number(b[0]) - Number(a[0]));
  const live = ss && ss.phase !== "result" ? patientById(ss.case) : null;
  const badge = (p) => { const r = runs.find(([, x]) => x.c === p.id); return live?.id === p.id ? `<span class="badge dict">${tt("läuft")}</span>` : r ? `<span class="badge">${tt`geübt ${new Date(Number(r[0])).toLocaleDateString(locale(), { day: "numeric", month: "numeric" })}`}</span>` : ""; };
  main().innerHTML = `<a class="back" href="#ueben">${tt("← Üben")}</a><div class="page-head"><div><h1>${tt("Patientengespräch")}</h1><p>${tt("Teil 1 und 2 der Fachsprachprüfung: Du erhebst die Anamnese laut mit einem KI-Patienten, schreibst sie auf und bekommst Korrekturen.")}</p></div></div>
    ${cloud.enabled && !cloud.user ? `<div class="note"><span>${errText("auth")}</span><button class="btn" data-act="account">${tt("Anmelden")}</button></div>` : ""}
    <div class="section mt-0"><h2>${tt("Wähle einen Patienten")}</h2><div class="modes">${PATIENTS.map((p) => `<a class="mode" href="#patient/${p.id}"><span class="memo">${icon("user")}</span><span class="mbody"><b>${esc(p.title)}, ${ageOf(p)}</b><span class="muted small">${esc(tt(p.complaint))} · ${esc(tt(p.place))}</span></span>${badge(p)}${icon("chevron-right", "chev")}</a>`).join("")}</div></div>`;
}
function renderIntro(c) {
  shown = "";
  const other = ss && ss.phase !== "result" ? patientById(ss.case) : null;
  main().innerHTML = `<div class="deck"><div class="deckbar"><span><b>${tt("Patientengespräch")}</b></span><a class="icon-btn exit" href="#patient" aria-label="${tt("Zurück")}" title="${tt("Zurück")}">${icon("x")}</a></div>
    <div class="panel pad stack simintro"><div><h2>${esc(c.title)}, ${ageOf(c)}</h2><p class="muted m0">${esc(tt(c.complaint))} · ${esc(tt(c.place))}</p></div>
      <ol><li><b>${tt("Anamnese, 20 Minuten.")}</b> ${tt`Begrüße ${c.sex === "m" ? tt("den Patienten") : tt("die Patientin")}, stelle dich vor und frage. Erkläre am Ende deinen Verdacht und wie es weitergeht.`}</li>
      <li><b>${tt("Dokumentation, 20 Minuten.")}</b> ${tt("Schreib alles in den Anamnesebogen. Das Gespräch siehst du dann nicht mehr: Mach dir Notizen auf Papier.")}</li>
      <li><b>${tt("Korrektur.")}</b> ${tt("Sprachfehler, vergessene Fragen, Fachbegriffe. Bewertet wird die Sprache, nicht deine Diagnose.")}</li></ol>
      <p class="small muted m0">${tt("Die Spracherkennung läuft über den Dienst deines Browsers, die Antworten kommen von einer KI. Der Patient ist erfunden. Nenne keine echten Patientendaten.")}</p></div>
    ${other ? `<div class="note">${tt`Dein Gespräch mit ${esc(other.title)} ist noch offen. Ein neues Gespräch ersetzt es.`}</div>` : ""}
    <div class="answer reveal"><button class="btn primary big block" data-sim="start" data-case="${c.id}">${tt("Gespräch beginnen")}</button></div></div>`;
}

/* ---------- part 1: the conversation ---------- */
function bubble(m, k, c) {
  if (m.role === "user") return `<li class="me"><span class="sr-only">${tt("Du:")} </span>${esc(m.text)}</li>`;
  const text = readAlong || open.has(k) || !hearable();
  return `<li class="pt"><span class="sr-only">${esc(c.title)}: </span>${text ? `<span lang="de">${esc(m.text)}</span>` : `<span class="muted">${tt("Antwort nur gesprochen")}</span>`}
    <span class="simtools">${hearable() ? `<button class="icon-btn sm" data-sim="replay" data-k="${k}" aria-label="${tt("Nochmal anhören")}" title="${tt("Nochmal anhören")}">${icon("volume-2")}</button>` : ""}${hearable() && !readAlong ? `<button class="icon-btn sm" data-sim="reveal" data-k="${k}" aria-label="${text ? tt("Text verbergen") : tt("Text zeigen")}" title="${text ? tt("Text verbergen") : tt("Text zeigen")}">${icon(text ? "eye-off" : "eye")}</button>` : ""}</span></li>`;
}
/** What to do when the microphone can't be used here. */
function micHelp(c) {
  if (!noMic) return "";
  const win = /Windows/i.test(navigator.userAgent);
  const why = noMic === "denied" ? tt("Das Mikrofon ist blockiert. Erlaube es in den Einstellungen dieser Seite.") : noMic === "nomic" ? tt("Kein Mikrofon gefunden.") : cloud.desktop ? tt("Die Windows-App erreicht hier keine Spracherkennung.") : tt("Dieser Browser hat keine Spracherkennung. In Edge oder Chrome geht es.");
  return `<div class="note simnote"><span><b>${why}</b> ${tt`${win && noMic !== "nomic" ? `${tt("Klick ins Textfeld und drück")} <span class="kbd">Windows</span> + <span class="kbd">H</span>: ${tt("Dann schreibt Windows mit, was du sagst.")} ` : ""}Tippen geht auch.`}</span>
    ${cloud.desktop && noMic === "service" ? `<button class="btn" data-sim="browser" data-case="${c.id}">${icon("external-link")} ${tt("Im Browser sprechen")}</button>` : `<button class="btn" data-sim="micRetry">${tt("Nochmal versuchen")}</button>`}</div>`;
}
function renderTalk(c) {
  const n = ss.talk.length;
  main().innerHTML = `<div class="deck simdeck"><div class="deckbar"><span><b>${esc(c.title)}</b> · ${esc(tt(c.complaint))}</span><span class="mono" id="simClock">${clock(ss.talkSec)}</span><a class="icon-btn exit" href="#patient" aria-label="${tt("Pause")}" title="${tt("Pause: Das Gespräch bleibt gespeichert")}">${icon("x")}</a></div>
    <div class="row between simopts">${hearable() ? `<button class="btn ghost" data-sim="along" aria-pressed="${readAlong}">${icon(readAlong ? "eye-off" : "eye")} ${readAlong ? tt("Nur hören") : tt("Mitlesen")}</button>` : "<span></span>"}
      ${confirmEnd ? `<span class="row"><button class="btn ghost" data-sim="endNo">${tt("Weiter fragen")}</button><button class="btn tonal" data-sim="endYes">${tt("Ja, beenden")}</button></span>` : `<button class="btn tonal" data-sim="end" ${n > 1 && !busy ? "" : "disabled"}>${icon("clipboard-list")} ${tt("Zur Dokumentation")}</button>`}</div>
    <ol class="chat" id="simChat">${n ? ss.talk.map((m, k) => bubble(m, k, c)).join("") : `<li class="hintline">${tt`${esc(c.title)} sitzt vor dir. Du beginnst: „Guten Tag, mein Name ist …“`}</li>`}${busy === "talk" ? `<li class="pt wait"><span class="spinner"></span><span class="muted">${tt`${esc(c.title)} überlegt …`}</span></li>` : ""}</ol>
    ${micHelp(c)}${note ? `<div class="note">${esc(note)}${note === errText("auth") ? `<button class="btn" data-act="account">${tt("Anmelden")}</button>` : ""}</div>` : ""}
    <div class="simbar"><textarea id="simText" rows="2" maxlength="1200" lang="de" placeholder="${noMic || !canListen ? tt("Schreib oder diktiere deine Frage") : tt("Sprich oder schreib deine Frage")}" aria-label="${tt("Deine Frage")}" ${busy ? "disabled" : ""}>${esc(ss.draft)}</textarea>
      <div class="simbtns" id="simBtns">${barBtns()}</div></div></div>`;
  if (n + (busy ? 1 : 0) !== lines) { lines = n + (busy ? 1 : 0); window.scrollTo({ top: document.documentElement.scrollHeight }); } // new line: keep the end in view
  if (!busy && !listening() && matchMedia("(pointer: fine)").matches && (noMic || !canListen || ss.draft)) $("simText").focus({ preventScroll: true });
}
/** One filled button: speak first, then send. */
function barBtns() {
  const on = listening(), has = !!ss.draft.trim(), speakable = canListen && !noMic, off = busy ? "disabled" : "";
  const mic = speakable ? `<button class="btn big${on ? " rec" : has ? "" : " primary"}" data-sim="mic" aria-pressed="${on}" ${off}>${icon(on ? "square" : "mic")} ${on ? tt("Stopp") : has ? tt("Weitersprechen") : tt("Sprechen")}</button>` : "";
  return `${mic}<button class="btn big${on || has || !speakable ? " primary" : ""}" data-sim="send" ${off || (has || on ? "" : "disabled")}>${icon("send-horizontal")} ${tt("Senden")}</button>`;
}
const drawBtns = () => { const el = $("simBtns"); if (el) el.innerHTML = barBtns(); };
const redraw = () => { if (ss && shown === ss.case && ss.phase === "talk") renderTalk(patientById(ss.case)); };

function micOn({ quiet = false } = {}) {
  hush(); note = ""; const me = ss;
  listen({
    text: ss.draft,
    onText: (t) => { if (me !== ss) return; ss.draft = t.slice(0, 1200); const el = $("simText"); if (el) { el.value = ss.draft; el.scrollTop = el.scrollHeight; } drawBtns(); },
    onError: (code) => { if (me !== ss) return; if (quiet && code === "denied") { auto = false; drawBtns(); return; } noMic = code; redraw(); },
  });
  drawBtns();
}
async function micOff() { const t = await stopListening(); if (t !== null && ss) { ss.draft = t.slice(0, 1200); keep(); } }

async function send() {
  const me = ss, c = patientById(me.case); if (busy) return;
  busy = "talk"; await micOff(); // locked while the last words come in
  const text = me.draft.trim(); if (!text || me !== ss) { busy = ""; redraw(); return; }
  me.talk.push({ role: "user", text }); me.draft = ""; note = ""; confirmEnd = false; keep(); redraw();
  try {
    const reply = await aiCall("patient", { case: me.case, talk: me.talk });
    if (typeof reply !== "string" || !reply) throw new Error("err");
    me.talk.push({ role: "assistant", text: reply });
  } catch (e) { me.talk.pop(); me.draft = text; if (me === ss) note = errText(e.message); }
  if (me !== ss) return; // another case was started meanwhile
  busy = ""; keep(); redraw();
  if (note || shown !== me.case) return;
  announce(tt`${c.title} hat geantwortet`); play(me.talk.length - 1, true);
}
function play(k, then = false) {
  const me = ss, c = patientById(me.case); cancelListen(); drawBtns();
  sayAs(c.sex, me.talk[k].text, { rate: H.rate(), onend: () => { if (then && auto && canListen && !noMic && me === ss && shown === me.case && me.phase === "talk" && !busy && !me.draft && !confirmEnd) micOn({ quiet: true }); } });
}

/* ---------- part 2: the write-up ---------- */
function renderDoc(c) {
  const val = (id) => esc(ss.doc[id] || "");
  main().innerHTML = `<div class="deck simdoc"><div class="deckbar"><span><b>${tt("Anamnesebogen")}</b> · ${esc(c.title)}</span><span class="mono" id="simClock">${clock(ss.docSec)}</span><a class="icon-btn exit" href="#patient" aria-label="${tt("Pause")}" title="${tt("Pause: Dein Text bleibt gespeichert")}">${icon("x")}</a></div>
    <form id="simForm" class="panel pad stack">${DOC_FIELDS.map(([id, label, hint, rows]) => `<label class="field"><span><b>${esc(label)}</b>${uiLang() === "de" ? "" : ` <span class="muted small">${esc(tt(label))}${hint ? " ·" : ""}</span>`}${hint ? ` <span class="muted small">${esc(tt(hint))}</span>` : ""}</span><textarea data-doc="${id}" rows="${rows}" maxlength="3000" lang="de" spellcheck="false" ${busy ? "disabled" : ""}>${val(id)}</textarea></label>`).join("")}</form>
    ${note ? `<div class="note">${esc(note)}</div>` : ""}
    <div class="answer"><button class="btn" data-sim="skipDoc" ${busy ? "disabled" : ""}>${tt("Nur Gespräch auswerten")}</button><button class="btn primary" data-sim="review" ${busy ? "disabled" : ""}>${busy ? `<span class="spinner"></span> ${tt("Wird korrigiert …")}` : tt("Auswerten")}</button></div></div>`;
}
/** Both reviews at once; what already succeeded is kept, so a retry only asks for the missing one. */
async function review(withDoc) {
  const me = ss, c = patientById(me.case); if (busy) return;
  if (withDoc && !Object.values(me.doc).some((v) => v.trim())) { H.toast(tt("Der Anamnesebogen ist noch leer")); return; }
  busy = "review"; note = ""; me.withDoc = withDoc; me.res ||= {}; renderDoc(c);
  const jobs = [["talk", "reviewTalk", { talk: me.talk }], ...(withDoc ? [["doc", "reviewDoc", { talk: me.talk, doc: me.doc }]] : [])].filter(([k]) => !me.res[k]);
  const out = await Promise.allSettled(jobs.map(async ([k, mode, data]) => { const r = await aiCall(mode, { case: me.case, ...data }); if (!r || !LEVEL[r.level]) throw new Error("err"); me.res[k] = r; }));
  if (me !== ss) return;
  busy = ""; const bad = out.find((x) => x.status === "rejected");
  if (bad) note = errText(bad.reason?.message);
  else {
    me.phase = "result"; // one small entry per finished case; the synced record has a size limit
    const errs = (r) => (r?.errors || []).length;
    (St.S.sim ||= {})[Date.now()] = { c: me.case, t: me.res.talk.level, ...(withDoc ? { d: me.res.doc.level } : {}), e: errs(me.res.talk) + errs(me.res.doc), min: Math.round((me.talkSec + me.docSec) / 60) };
    St.logPractice(withDoc ? 10 : 5);
  }
  keep(); if (shown !== me.case) return;
  if (bad) renderDoc(c); else { stopClock(); window.scrollTo({ top: 0 }); renderResult(c); announce(tt("Die Korrektur ist da")); }
}

/* ---------- corrections ---------- */
const why = (e) => (H.isAr() && e.why_ar ? `<span class="tr ar" dir="rtl" lang="ar">${esc(e.why_ar)}</span>` : `<span class="en">${esc(e.why)}</span>`);
const errList = (list) => (list?.length ? `<h3>${tt("Sprachfehler")}</h3><ul class="errlist">${list.map((e) => `<li><s>${esc(e.wrong)}</s> → <b>${esc(e.right)}</b> ${H.spkBtn(e.right, "sm")} ${why(e)}</li>`).join("")}</ul>` : `<p class="m0">${tt("Keine klaren Sprachfehler gefunden.")}</p>`);
const pairs = (title, list, a, b) => (list?.length ? `<h3>${title}</h3><ul class="errlist">${list.map((x) => `<li>${esc(x[a])} → <b>${esc(x[b])}</b></li>`).join("")}</ul>` : "");
const items = (title, list, say) => (list?.length ? `<h3>${title}</h3><ul class="errlist">${list.map((x) => `<li>${esc(x)}${say ? ` ${H.spkBtn(x, "sm")}` : ""}</li>`).join("")}</ul>` : "");
const levelHTML = (r) => `<span class="simlevel ${LEVEL[r.level][1]}">${tt(LEVEL[r.level][0])}</span>`;
const tips = (r) => `${r.good ? `<p class="m0"><b>${tt("Gut:")}</b> ${esc(r.good)}</p>` : ""}${r.next ? `<p class="m0"><b>${tt("Als Nächstes üben:")}</b> ${esc(r.next)}</p>` : ""}`;
function renderResult(c) {
  const { talk: t, doc: d } = ss.res; const by = Object.fromEntries((t.topics || []).map((x) => [x.id, x.done]));
  const ic = { ja: ["check", "good", "ja"], teils: ["circle-help", "mid", "teils"], nein: ["x", "bad", "fehlt"] };
  const hits = TOPICS.filter(([id]) => by[id] === "ja").length;
  main().innerHTML = `<div class="deck simres"><div class="deckbar"><span><b>${tt("Korrektur")}</b> · ${esc(c.title)}</span><a class="icon-btn exit" href="#patient" aria-label="${tt("Zur Übersicht")}" title="${tt("Zur Übersicht")}">${icon("x")}</a></div>
    <p class="small muted m0">${tt("Die Einstufung ist eine Schätzung der KI, kein Prüfungsergebnis. Die Kammer bewertet nur die Sprache; 60 % reichen zum Bestehen.")}</p>
    <section class="panel pad stack"><div class="row between"><h2 class="m0">${tt("Gespräch")}</h2>${levelHTML(t)}</div>${tips(t)}${errList(t.errors)}${pairs(tt("Für Patienten verständlicher"), t.jargon, "term", "lay")}${items(tt("Diese Fragen haben gefehlt"), t.ask, true)}
      <h3>${tt`Anamnese: ${hits} von ${TOPICS.length} Punkten vollständig`}</h3><ul class="simtopics">${TOPICS.map(([id, l]) => { const [i, cls, w] = ic[by[id]] || ic.nein; return `<li class="${cls}">${icon(i)}<span class="fill">${esc(tt(l))}</span><span class="small">${tt(w)}</span></li>`; }).join("")}</ul></section>
    ${d ? `<section class="panel pad stack"><div class="row between"><h2 class="m0">${tt("Anamnesebogen")}</h2>${levelHTML(d)}</div>${tips(d)}${errList(d.errors)}${pairs(tt("Hier passt der Fachbegriff"), d.terms, "lay", "term")}${items(tt("Im Bogen fehlt"), d.missing)}${pairs(tt("Der Patient hat etwas anderes gesagt"), d.contradictions, "written", "said")}
      ${d.corrected?.length ? `<details><summary>${tt("Korrigierte Fassung lesen")}</summary><dl class="simclean">${DOC_FIELDS.map(([id, l]) => { const x = d.corrected.find((y) => y.id === id); return x?.text ? `<dt>${esc(l)}</dt><dd lang="de">${esc(x.text)}</dd>` : ""; }).join("")}</dl></details>` : ""}</section>` : ""}
    <details class="panel pad"><summary>${tt("Gespräch nachlesen")}</summary><ol class="chat full">${ss.talk.map((m) => `<li class="${m.role === "user" ? "me" : "pt"}">${esc(m.text)}</li>`).join("")}</ol></details>
    <div class="answer"><button class="btn" data-sim="start" data-case="${c.id}">${tt("Nochmal")}</button><a class="btn primary" href="#patient">${tt("Nächster Patient")}</a></div></div>`;
}

/* ---------- clock: counts only while the part is on screen ---------- */
function startClock() {
  stopClock(); if (ss.phase === "result") return;
  tick = setInterval(() => {
    if (busy === "review") return;
    const k = ss.phase === "doc" ? "docSec" : "talkSec"; ss[k]++; if (ss[k] % 5 === 0) keep();
    const el = $("simClock"); if (el) { el.textContent = clock(ss[k]); el.classList.toggle("over", ss[k] >= LIMIT); }
    if (ss[k] === LIMIT) H.toast(tt("20 Minuten sind um. In der Prüfung wäre jetzt Schluss."));
  }, 1000);
}
function stopClock() { clearInterval(tick); tick = 0; }
/** Called by the router whenever the view changes. */
export function leave() { if (!shown) return; stopClock(); cancelListen(); hush(); keep(); shown = ""; confirmEnd = false; note = ""; }

/* ---------- events from main.js ---------- */
export function onClick(t) {
  const d = t.dataset; if (!d.sim) return false;
  const c = ss && patientById(ss.case);
  switch (d.sim) {
    case "start":
      ss = { id: Date.now(), case: d.case, phase: "talk", talk: [], draft: "", talkSec: 0, docSec: 0, doc: {}, res: null };
      busy = ""; note = ""; noMic = canListen ? "" : "service"; open = new Set(); confirmEnd = false; auto = true; keep(); renderPatient(d.case); window.scrollTo({ top: 0 }); break;
    case "mic": if (listening()) micOff().then(redraw); else { auto = true; micOn(); } break;
    case "micRetry": noMic = ""; redraw(); micOn(); break;
    case "send": send(); break;
    case "replay": play(Number(d.k)); break;
    case "reveal": { const k = Number(d.k); if (open.has(k)) open.delete(k); else open.add(k); redraw(); break; }
    case "along": readAlong = !readAlong; redraw(); break;
    case "end": cancelListen(); hush(); confirmEnd = true; redraw(); break;
    case "endNo": confirmEnd = false; redraw(); break;
    case "endYes": cancelListen(); hush(); confirmEnd = false; note = ""; ss.phase = "doc"; keep(); window.scrollTo({ top: 0 }); renderDoc(c); break;
    case "review": review(true); break;
    case "skipDoc": review(false); break;
    case "browser": location.href = "/__desktop_open?u=" + encodeURIComponent(`${location.origin}/#patient/${d.case}`); break; // the Windows app opens this in the normal browser
  }
  return true;
}
export function onInput(e) {
  if (!ss) return false;
  if (e.target.id === "simText") { if (listening()) cancelListen(); ss.draft = e.target.value; keep(); drawBtns(); return true; } // typing takes over from the microphone
  if (e.target.dataset?.doc) { ss.doc[e.target.dataset.doc] = e.target.value; if (ss.res) delete ss.res.doc; keep(); return true; }
  return false;
}
/** Enter sends; Space outside the text field works the main button (speak, then send). */
export function onKey(e, view) {
  if (view !== "patient" || !shown || ss?.phase !== "talk" || busy) return false;
  if (e.target.id === "simText") { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (ss.draft.trim()) send(); return true; } return false; }
  if (e.key === " " && !/INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY/.test(document.activeElement?.tagName)) { const b = document.querySelector("#simBtns .primary:not([disabled])"); if (b) { e.preventDefault(); b.click(); return true; } }
  return false;
}
