// FSP Begriffe-Atlas: every term in four steps — what the patient says (Teil 1), the lay term you explain with (Teil 1/3),
// the medical term (Teil 3) and the wording in the doctor's letter (Teil 2). Grouped by body region, with pictures
// (public/atlas/<region>.webp, emoji until they exist), speech for every step, "Gelernt" synced in S.atlas, and a quiz.
import * as St from "./state.js";
import { esc } from "./visuals.js";
import ATLAS from "./data/atlas.json";

let H; // UI helpers from main.js: gloss, isAr, spkBtn, speak, toast
export function initAtlas(h) { H = h; }
const $ = (id) => document.getElementById(id);
const main = () => $("main");
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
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
let quiz = null; // { region, qs, i, res, sel }

/** Region picture: generated image if present, emoji otherwise (the <img> removes itself when the file is missing). */
const pic = (r, cls = "") => `<span class="atpic ${cls}"><span class="atemo" aria-hidden="true">${r.emoji}</span><img src="/atlas/${r.id}.webp" alt="" loading="lazy" onerror="this.remove()"></span>`;
const trOf = (o) => (H.isAr() ? `<span class="tr ar" dir="rtl" lang="ar">${esc(o.ar)}</span>` : `<span class="en">${esc(o.en)}</span>`);

function termCard(t) {
  const on = learned(t.id);
  const row = ([k, label]) => {
    const text = k === "patient" ? `„${t.patient}“` : t[k];
    return `<div class="atstep at-${k}"><span class="lbl">${label}</span><div class="row" style="gap:6px;align-items:baseline"><span class="${k === "fach" ? "word" : "de"}">${esc(text)}</span>${H.spkBtn(t[k])}</div>${k === "lay" ? trOf(t) : ""}</div>`;
  };
  return `<li class="panel atcard${on ? " done" : ""}" data-term="${t.id}">
    <div class="atsteps">${STEPS.map(row).join("")}</div>
    <div class="row atactions"><label class="check"><input type="checkbox" data-atl-learn="${t.id}" ${on ? "checked" : ""}>${on ? "Gelernt ✓" : "Gelernt"}</label><button class="btn ghost" data-atl-box="${t.id}">In den Karteikasten</button></div></li>`;
}

export function renderAtlas(arg = "") {
  const [mode, sub] = String(arg || "").split("~");
  if (mode === "quiz") return renderQuiz(sub || "");
  const region = REGION[mode] ? mode : "";
  const terms = TERMS.filter((t) => (!region || t.region === region) && (!filter.open || !learned(t.id)));
  const count = (id) => { const ts = TERMS.filter((t) => !id || t.region === id); return `${ts.filter((t) => learned(t.id)).length}/${ts.length}`; };
  main().innerHTML = `<a class="back" href="#themen">← Themen</a>
  <div class="page-head"><div><h1>FSP Begriffe-Atlas</h1><p>Vom Patientenwort zum Arztbrief: jeder Begriff in vier Stufen – was der Patient sagt, wie Sie es erklären, der Fachbegriff und die Formulierung im Arztbrief.</p></div>
    <div class="row"><a class="btn primary" href="#atlas/quiz${region ? "~" + region : ""}">Abfragen</a></div></div>
  <div class="atregions" role="list">
    <a class="atregion${region ? "" : " on"}" href="#atlas" role="listitem"><span class="atpic"><span class="atemo">🧍</span><img src="/atlas/koerper.webp" alt="" loading="lazy" onerror="this.remove()"></span><b>Alle</b><span class="small muted mono">${count("")}</span></a>
    ${REGIONS.map((r) => `<a class="atregion${region === r.id ? " on" : ""}" href="#atlas/${r.id}" role="listitem">${pic(r)}<b>${esc(r.name)}</b><span class="small muted mono">${count(r.id)}</span></a>`).join("")}
  </div>
  <div class="row" style="justify-content:space-between;margin:16px 0 8px"><h2 style="margin:0">${region ? `${REGION[region].emoji} ${esc(REGION[region].name)}` : "Alle Begriffe"} <span class="muted small" style="font-weight:400">${terms.length}</span></h2>
    <div class="seg"><button data-atl-filter="all" aria-pressed="${!filter.open}">Alle</button><button data-atl-filter="open" aria-pressed="${filter.open}">Noch offen</button></div></div>
  ${terms.length ? `<ul class="atlist">${terms.map(termCard).join("")}</ul>` : `<div class="panel empty"><div class="big">✓</div><p>Alle Begriffe hier sind gelernt.</p></div>`}`;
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
    main().innerHTML = `<div class="deck"><div class="panel empty"><div class="big">${ok >= 8 ? "🏆" : "💪"}</div><h2>${ok} von ${quiz.qs.length} richtig</h2><p>Richtig beantwortete Begriffe sind jetzt als gelernt markiert.</p>
      <div class="row" style="justify-content:center"><a class="btn" href="${back}">Zum Atlas</a><button class="btn primary" data-atl-again="${region}">Nochmal</button></div></div></div>`;
    return;
  }
  const q = quiz.qs[quiz.i]; const done = quiz.sel !== null;
  const prompt = q.kind === "p2f"
    ? `<span class="lbl">Der Patient sagt … Fachbegriff?</span><p class="cloze">„${esc(q.t.patient)}“</p>${H.spkBtn(q.t.patient)}`
    : `<span class="lbl">Fachbegriff … wie erklären Sie es dem Patienten?</span><div class="word qword">${esc(q.t.fach)}</div>${H.spkBtn(q.t.fach)}`;
  main().innerHTML = `<div class="deck"><div class="deckbar"><span><b>Begriffe-Atlas</b> · ${region ? esc(REGION[region].name) : "Alle Regionen"} · ${quiz.i + 1}/${quiz.qs.length}</span><a class="btn ghost" href="${back}">Beenden</a></div>
    <div class="panel qcard">${prompt}</div>
    <div class="opts">${q.opts.map((o, k) => `<button class="opt${done ? (o.id === q.t.id ? " right" : k === quiz.sel ? " wrong" : "") : ""}" data-atl-opt="${k}" ${done ? "disabled" : ""}><span class="kbd">${k + 1}</span><span class="word">${esc(o[q.key])}</span></button>`).join("")}</div>
    ${done ? `<ul class="atlist">${termCard(q.t)}</ul><div class="answer"><span></span><button class="btn primary" data-atl-next="1">Weiter →</button></div>` : ""}</div>`;
  if (done) document.querySelector("[data-atl-next]")?.focus();
}

/* ---------- events from main.js ---------- */
export function onClick(t) {
  const d = t.dataset;
  if (d.atlFilter) { filter.open = d.atlFilter === "open"; renderAtlas(location.hash.split("/")[1] || ""); return true; }
  if (d.atlBox) {
    const x = TERM[d.atlBox]; const dup = Object.values(St.S.custom || {}).some((c) => c.w === x.fach);
    if (dup) { H.toast(`„${x.fach}“ ist schon in deinen Wörtern`); return true; }
    St.addCustom({ w: x.fach, art: "", pos: "noun", e: `${x.lay.replace(/^(der|die|das)\s+/, "")} – ${x.en}`, ar: x.ar, topic: "FSP Begriffe-Atlas", s: { emoji: REGION[x.region].emoji, de: x.brief, en: `Patient: „${x.patient}“`, pl: "", ar_s: "", kde: "", ken: "", ar_k: "", tip: x.lay, syn: "", ant: "", konj: "" } });
    St.save(); H.toast(`„${x.fach}“ liegt jetzt im Karteikasten`); t.disabled = true; return true;
  }
  if (d.atlOpt !== undefined && quiz && quiz.sel === null) {
    const q = quiz.qs[quiz.i]; quiz.sel = Number(d.atlOpt); const ok = q.opts[quiz.sel].id === q.t.id;
    quiz.res.push(ok ? 1 : 0); if (ok) { (St.S.atlas ||= {})[q.t.id] = 1; St.logPractice(1); } else St.save();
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
