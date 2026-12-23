// FSP Begriffe-Atlas: every term in four steps — what the patient says (Teil 1), the lay term you explain with (Teil 1/3),
// the medical term (Teil 3) and the wording in the doctor's letter (Teil 2). Grouped by body region, with pictures
// (public/atlas/<region>.webp, emoji until they exist), speech for every step, "Gelernt" synced in S.atlas, and a quiz.
import { tt } from "./i18n.js";
import * as St from "./state.js";
import { icon, glyph } from "./icons.js";
import { esc } from "./visuals.js";
import ATLAS from "./data/atlas.json";
import { $, mainEl, shuffle, vib, announce } from "./util.js";
import { resultHTML, scoreEmoji } from "./ui.js";

let H; // UI helpers from main.js: gloss, isAr, spkBtn, speak, toast
export function initAtlas(h) { H = h; }
const main = mainEl;
export const REGIONS = ATLAS.regions;
export const TERMS = ATLAS.terms;
const REGION = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
const TERM = Object.fromEntries(TERMS.map((t) => [t.id, t]));
const learned = (id) => !!(St.S.atlas || {})[id];
const STEPS = [
  ["patient", "Teil 1 · Patient sagt"],
  ["lay", "Teil 1/3 · Laienbegriff"],
  ["fach", "Teil 3 · Fachbegriff"],
  ["brief", "Teil 2 · Arztbrief"],
];
let filter = { open: false }; // only not-yet-learned terms
let fig = { id: "", sel: -1, quiz: null }; // infographic: selected label, "Wo ist …?" quiz { order, i, ok, wrong }

/* ---------- infographic: region picture with numbered anatomy labels ---------- */
const artWord = (w) => { const m = w.match(/^(der|die|das)\s+(.+)$/); return m ? `<span class="art g-${m[1]}">${m[1]}</span> ${esc(m[2])}` : esc(w); };
function figHTML(id) {
  const labels = id === "koerper" ? ATLAS.body.labels : REGION[id].labels; if (!labels?.length) return "";
  if (fig.id !== id) fig = { id, sel: -1, quiz: null };
  const q = fig.quiz; const target = q && q.i < q.order.length ? q.order[q.i] : -1;
  const dot = (l, i) => `<button class="atdot${fig.sel === i ? " on" : ""}${q && q.wrong === i ? " no" : ""}${q && q.done?.includes(i) ? " ok" : ""}" style="left:${l.x}%;top:${l.y}%" data-atl-dot="${i}" aria-label="${q ? tt`Punkt ${i + 1}` : esc(l.w)}">${q && !q.done?.includes(i) ? "" : i + 1}</button>`;
  const legend = q
    ? (target >= 0 ? `<div class="atask"><span class="lbl">${tt`Wo ist …? ${q.i + 1}/${q.order.length}`}</span><div class="word qword">${artWord(labels[target].w)}</div>${H.spkBtn(labels[target].w)}<span class="small muted">${tt("Tippe den richtigen Punkt im Bild an.")}</span></div>`
      : `<div class="atask"><div class="big">${glyph(q.ok === q.order.length ? "🏆" : "💪")}</div><b>${tt`${q.ok} von ${q.order.length} beim ersten Versuch richtig`}</b><button class="btn" data-atl-figquiz="0">${tt("Beschriftung zeigen")}</button></div>`)
    : `<ol class="atlegend">${labels.map((l, i) => `<li class="${fig.sel === i ? "on" : ""}"><button class="atleg" data-atl-leg="${i}"><span class="atnum">${i + 1}</span><span class="atw"><span class="word">${artWord(l.w)}</span>${H.isAr() ? `<span class="tr ar" dir="rtl" lang="ar">${esc(l.ar)}</span>` : `<span class="en">${esc(l.en)}</span>`}</span></button>${H.spkBtn(l.w)}</li>`).join("")}</ol>`;
  return `<div class="panel atinfo" id="atinfo"><div class="atfig">${q ? "" : `<button class="atzoombtn" data-atl-zoom="1" aria-label="${tt("Bild vergrößern")}" title="${tt("Vergrößern")}">⤢</button>`}<img src="/atlas/${id}.webp" alt="" onerror="this.closest('.atinfo').remove()">${labels.map(dot).join("")}</div>
    <div class="atside"><div class="row between"><b>${tt`Anatomie · ${id === "koerper" ? tt("Überblick") : esc(tt(REGION[id].name))}`}</b>${q ? `<button class="btn ghost" data-atl-figquiz="0">${tt("Beenden")}</button>` : `<button class="btn" data-atl-figquiz="1">${tt("Wo ist …? Abfragen")}</button>`}</div>${legend}</div></div>`;
}
const drawFig = () => { const el = $("atinfo"); if (el) el.outerHTML = figHTML(fig.id); };
/* full-screen view with zoom: the same picture and markers, large, scrollable; legend below */
let zoom = 1;
function openZoom() {
  const labels = fig.id === "koerper" ? ATLAS.body.labels : REGION[fig.id].labels;
  let d = $("atzoom"); if (!d) { d = document.createElement("dialog"); d.id = "atzoom"; d.className = "atzoom"; document.body.append(d); d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); }
  const title = fig.id === "koerper" ? tt("Überblick") : tt(REGION[fig.id].name);
  d.innerHTML = `<div class="atzhead"><b>${esc(title)}</b><div class="row"><button class="btn" data-atl-z="-1" aria-label="${tt("Verkleinern")}">−</button><button class="btn" data-atl-z="1" aria-label="${tt("Vergrößern")}">+</button><button class="btn" data-atl-zclose="1">${tt("Schließen")}</button></div></div>
    <div class="atzscroll"><div class="atfig atzfig" style="width:${zoom * 100}%"><img src="/atlas/${fig.id}.webp" alt="">${labels.map((l, i) => `<button class="atdot${fig.sel === i ? " on" : ""}" style="left:${l.x}%;top:${l.y}%" data-atl-zdot="${i}" aria-label="${esc(l.w)}">${i + 1}</button>`).join("")}</div></div>
    <ol class="atlegend atzleg">${labels.map((l, i) => `<li class="${fig.sel === i ? "on" : ""}"><button class="atleg" data-atl-zdot="${i}"><span class="atnum">${i + 1}</span><span class="atw"><span class="word">${artWord(l.w)}</span>${H.isAr() ? `<span class="tr ar" dir="rtl" lang="ar">${esc(l.ar)}</span>` : `<span class="en">${esc(l.en)}</span>`}</span></button>${H.spkBtn(l.w)}</li>`).join("")}</ol>`;
  if (!d.open) d.showModal();
}
let quiz = null; // { region, qs, i, res, sel }

/** Region picture: generated image if present, emoji otherwise (the <img> removes itself when the file is missing). */
const pic = (r, cls = "") => `<span class="atpic ${cls}"><span class="atemo" aria-hidden="true">${r.emoji}</span><img src="/atlas/${r.id}.webp" alt="" loading="lazy" onerror="this.remove()"></span>`;
const trOf = (o) => (H.isAr() ? `<span class="tr ar" dir="rtl" lang="ar">${esc(o.ar)}</span>` : `<span class="en">${esc(o.en)}</span>`);

function termCard(t) {
  const on = learned(t.id);
  const row = ([k, label]) => {
    const text = k === "patient" ? `„${t.patient}“` : t[k];
    return `<div class="atstep at-${k}"><span class="lbl">${tt(label)}</span><div class="row" style="gap:6px;align-items:baseline"><span class="${k === "fach" ? "word" : "de"}">${esc(text)}</span>${H.spkBtn(t[k])}</div>${k === "lay" ? trOf(t) : ""}</div>`;
  };
  return `<li class="panel atcard${on ? " done" : ""}" data-term="${t.id}">
    <div class="atsteps">${STEPS.map(row).join("")}</div>
    <div class="row atactions"><label class="check"><input type="checkbox" data-atl-learn="${t.id}" ${on ? "checked" : ""}>${on ? tt("Gelernt ✓") : tt("Gelernt")}</label><button class="btn ghost" data-atl-box="${t.id}">${tt("In den Karteikasten")}</button></div></li>`;
}

export function renderAtlas(arg = "") {
  const [mode, sub] = String(arg || "").split("~");
  if (mode === "quiz") return renderQuiz(sub || "");
  const region = REGION[mode] ? mode : "";
  const terms = TERMS.filter((t) => (!region || t.region === region) && (!filter.open || !learned(t.id)));
  const count = (id) => { const ts = TERMS.filter((t) => !id || t.region === id); return `${ts.filter((t) => learned(t.id)).length}/${ts.length}`; };
  main().innerHTML = `<a class="back" href="#themen">${tt("← Themen")}</a>
  <div class="page-head"><div><h1>${tt("FSP Begriffe-Atlas")}</h1><p>${tt("Vom Patientenwort zum Arztbrief: jeder Begriff in vier Stufen – was der Patient sagt, wie Sie es erklären, der Fachbegriff und die Formulierung im Arztbrief.")}</p></div>
    <div class="row"><a class="btn primary" href="#atlas/quiz${region ? "~" + region : ""}">${tt("Abfragen")}</a></div></div>
  <div class="atregions" role="list">
    <a class="atregion${region ? "" : " on"}" href="#atlas" role="listitem"><span class="atpic"><span class="atemo">🧍</span><img src="/atlas/koerper.webp" alt="" loading="lazy" onerror="this.remove()"></span><b>${tt("Alle")}</b><span class="small muted mono">${count("")}</span></a>
    ${REGIONS.map((r) => `<a class="atregion${region === r.id ? " on" : ""}" href="#atlas/${r.id}" role="listitem">${pic(r)}<b>${esc(tt(r.name))}</b><span class="small muted mono">${count(r.id)}</span></a>`).join("")}
  </div>
  ${figHTML(region || "koerper")}
  <div class="row" style="justify-content:space-between;margin:16px 0 8px"><h2 class="m0">${region ? `${esc(tt(REGION[region].name))}` : tt("Alle Begriffe")} <span class="muted small h-sub">${terms.length}</span></h2>
    <div class="seg"><button data-atl-filter="all" aria-pressed="${!filter.open}">${tt("Alle")}</button><button data-atl-filter="open" aria-pressed="${filter.open}">${tt("Noch offen")}</button></div></div>
  ${terms.length ? `<ul class="atlist">${terms.map(termCard).join("")}</ul>` : `<div class="panel empty"><div class="big">${glyph("✓")}</div><p>${tt("Alle Begriffe hier sind gelernt.")}</p></div>`}`;
}

/* ---------- quiz: patient phrase → medical term, or medical term → lay term ---------- */
function newQuiz(region) {
  const pool = TERMS.filter((t) => !region || t.region === region);
  const qs = shuffle([...shuffle(pool.filter((t) => !learned(t.id))), ...shuffle(pool.filter((t) => learned(t.id)))].slice(0, 10)).map((t, i) => {
    const kind = i % 2 ? "f2l" : "p2f"; const key = kind === "p2f" ? "fach" : "lay";
    const near = shuffle(TERMS.filter((x) => x.id !== t.id && x.region === t.region)), far = shuffle(TERMS.filter((x) => x.region !== t.region));
    const opts = shuffle([t, ...[...near, ...far].filter((x, k, a) => a.findIndex((y) => y[key] === x[key]) === k && x[key] !== t[key]).slice(0, 3)]);
    return { t, kind, key, opts };
  });
  return { region, qs, i: 0, res: [], sel: null };
}
function renderQuiz(region) {
  if (!quiz || quiz.region !== region || quiz.ended) quiz = newQuiz(region);
  const back = `#atlas${region ? "/" + region : ""}`;
  if (quiz.i >= quiz.qs.length) {
    quiz.ended = true; const ok = quiz.res.filter(Boolean).length;
    main().innerHTML = resultHTML({ emoji: scoreEmoji(ok, quiz.qs.length), title: tt("Begriffe-Atlas geschafft"), ok, total: quiz.qs.length, text: tt("Richtig beantwortete Begriffe sind jetzt als gelernt markiert."),
      actions: `<a class="btn" href="${back}">${tt("Zum Atlas")}</a><button class="btn primary" data-atl-again="${region}">${tt("Nochmal")}</button>`, from: "#atlas" });
    return;
  }
  const q = quiz.qs[quiz.i]; const done = quiz.sel !== null;
  const prompt = q.kind === "p2f"
    ? `<span class="lbl">${tt("Der Patient sagt … Fachbegriff?")}</span><p class="cloze">„${esc(q.t.patient)}“</p>${H.spkBtn(q.t.patient)}`
    : `<span class="lbl">${tt("Fachbegriff … wie erklären Sie es dem Patienten?")}</span><div class="word qword">${esc(q.t.fach)}</div>${H.spkBtn(q.t.fach)}`;
  main().innerHTML = `<div class="deck"><div class="deckbar"><span><b>${tt("Begriffe-Atlas")}</b> · ${region ? esc(tt(REGION[region].name)) : tt("Alle Regionen")} · ${quiz.i + 1}/${quiz.qs.length}</span><a class="btn ghost" href="${back}">${tt("Beenden")}</a></div>
    <div class="panel qcard">${prompt}</div>
    <div class="opts">${q.opts.map((o, k) => `<button class="opt${done ? (o.id === q.t.id ? " right" : k === quiz.sel ? " wrong" : "") : ""}" data-atl-opt="${k}" ${done ? "disabled" : ""}><span class="kbd">${k + 1}</span><span class="word">${esc(o[q.key])}</span></button>`).join("")}</div>
    ${done ? `<ul class="atlist">${termCard(q.t)}</ul><div class="answer"><span></span><button class="btn primary" data-atl-next="1">${tt("Weiter →")}</button></div>` : ""}</div>`;
  if (done) document.querySelector("[data-atl-next]")?.focus();
}

/* ---------- events from main.js ---------- */
export function onClick(t) {
  const d = t.dataset;
  if (d.atlLeg !== undefined || (d.atlDot !== undefined && !fig.quiz)) {
    const i = Number(d.atlLeg ?? d.atlDot); fig.sel = fig.sel === i ? -1 : i;
    const labels = fig.id === "koerper" ? ATLAS.body.labels : REGION[fig.id].labels; if (fig.sel >= 0) H.speak(labels[i].w);
    drawFig(); return true;
  }
  if (d.atlDot !== undefined && fig.quiz) {
    const q = fig.quiz; const i = Number(d.atlDot); const target = q.order[q.i]; if (target === undefined) return true;
    if (i === target) { if (q.wrong === null || q.wrong === undefined) q.ok++; (q.done ||= []).push(i); q.wrong = null; q.i++; vib(15); }
    else { q.wrong = i; q.missed = true; vib([30, 40, 30]); }
    if (q.wrong === null && q.i < q.order.length) { const labels = fig.id === "koerper" ? ATLAS.body.labels : REGION[fig.id].labels; H.speak(labels[q.order[q.i]].w); }
    drawFig(); return true;
  }
  if (d.atlZoom) { zoom = 1; openZoom(); return true; }
  if (d.atlZ) { zoom = Math.min(3, Math.max(1, zoom + Number(d.atlZ) * 0.5)); openZoom(); return true; }
  if (d.atlZclose) { $("atzoom")?.close(); drawFig(); return true; }
  if (d.atlZdot !== undefined) { const i = Number(d.atlZdot); fig.sel = fig.sel === i ? -1 : i; const labels = fig.id === "koerper" ? ATLAS.body.labels : REGION[fig.id].labels; if (fig.sel >= 0) H.speak(labels[i].w); openZoom(); return true; }
  if (d.atlFigquiz !== undefined) {
    if (d.atlFigquiz === "1") { const labels = fig.id === "koerper" ? ATLAS.body.labels : REGION[fig.id].labels; fig.quiz = { order: shuffle(labels.map((_, i) => i)), i: 0, ok: 0, wrong: null, done: [] }; fig.sel = -1; H.speak(labels[fig.quiz.order[0]].w); }
    else fig.quiz = null;
    drawFig(); return true;
  }
  if (d.atlFilter) { filter.open = d.atlFilter === "open"; renderAtlas(location.hash.split("/")[1] || ""); return true; }
  if (d.atlBox) {
    const x = TERM[d.atlBox]; const dup = Object.values(St.S.custom || {}).some((c) => c.w === x.fach);
    if (dup) { H.toast(tt`„${x.fach}“ ist schon in deinen Wörtern`); return true; }
    St.addCustom({ w: x.fach, art: "", pos: "noun", e: `${x.lay.replace(/^(der|die|das)\s+/, "")} – ${x.en}`, ar: x.ar, topic: "FSP Begriffe-Atlas", s: { emoji: REGION[x.region].emoji, de: x.brief, en: `Patient: „${x.patient}“`, pl: "", ar_s: "", kde: "", ken: "", ar_k: "", tip: x.lay, syn: "", ant: "", konj: "" } });
    St.save(); H.toast(tt`„${x.fach}“ liegt jetzt im Karteikasten`); t.disabled = true; return true;
  }
  if (d.atlOpt !== undefined && quiz && quiz.sel === null) {
    const q = quiz.qs[quiz.i]; quiz.sel = Number(d.atlOpt); const ok = q.opts[quiz.sel].id === q.t.id;
    quiz.res.push(ok ? 1 : 0); announce(ok ? tt("Richtig") : tt`Falsch. Richtig: ${q.t[q.key]}`); if (ok) { (St.S.atlas ||= {})[q.t.id] = 2; /* 1 = ticked by the learner, 2 = answered right */ St.logPractice(1); } else St.save();
    H.speak(q.t[q.key]); renderQuiz(quiz.region); return true;
  }
  if (d.atlNext && quiz) { quiz.i++; quiz.sel = null; renderQuiz(quiz.region); return true; }
  if (d.atlAgain !== undefined) { quiz = null; renderQuiz(d.atlAgain); return true; }
  return false;
}
/** "Gelernt" checkbox (change event). */
export function onChange(e) {
  const id = e.target.dataset?.atlLearn; if (!id) return false;
  const m = (St.S.atlas ||= {}); if (e.target.checked) m[id] = 1; else delete m[id]; St.save();
  const card = e.target.closest(".atcard"); if (card) card.outerHTML = termCard(TERM[id]);
  return true;
}
export function onKey(e, view) {
  if (view !== "atlas" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return false;
  if (/^[1-4]$/.test(e.key)) { const b = document.querySelector(`[data-atl-opt="${Number(e.key) - 1}"]:not([disabled])`); if (b) { b.click(); return true; } }
  return false;
}
