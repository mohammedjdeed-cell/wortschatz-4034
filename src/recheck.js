// "Kenne ich" check (#pruefen): a word the learner ticked as known is asked once on a later day (typed recall, or its
// meaning for small words with vague translations). Right → confirmed (S.known = 2). Wrong → card box, unless the
// learner insists; then it stays unconfirmed and comes back another day.
import { tt } from "./i18n.js";
import * as St from "./state.js";
import { BY, WORDS } from "./state.js";
import { icon } from "./icons.js";
import { mainEl as main, shuffle, vib, announce, $ } from "./util.js";
import { checkTyped } from "./learn.js";
import { resultHTML, scoreEmoji } from "./ui.js";
import { esc, wordHTML, keyOf, isNoun, posLabel, sayText } from "./visuals.js";

let H; // UI helpers from main.js: gloss, isAr, spkBtn, speak, sentHTML
export function initRecheck(h) { H = h; }
let run = null; // { list, i, ok, back: [ranks sent to the box], q: { kind, opts, right, input, good } }

const typedKind = (w) => isNoun(w.p) || w.p === "verb" || w.p === "adj";
function question(r) {
  const w = BY.get(r); if (typedKind(w)) return { kind: "type" };
  const text = (x) => (H.isAr() && x.ar ? x.ar : x.e); const seen = new Set([text(w)]);
  const others = shuffle(WORDS.filter((x) => x.p === w.p && x.r !== r)).concat(shuffle(WORDS.filter((x) => !typedKind(x))));
  const opts = [r]; for (const x of others) { if (opts.length === 4) break; if (!seen.has(text(x))) { seen.add(text(x)); opts.push(x.r); } }
  return { kind: "pick", opts: shuffle(opts) };
}
/** Leaving the screen (or a new day) starts the next visit with a fresh list. */
export function leave() { run = null; }
function start(max) { run = { list: St.toCheck(max), i: 0, ok: 0, back: [], q: null }; }

export function renderRecheck() {
  if (!run) start();
  const r = run.list[run.i];
  if (!r) return renderEnd();
  const w = BY.get(r); const q = (run.q ||= question(r)); const done = q.good !== undefined;
  const head = `<div class="deckbar"><span><b>${tt("Kenne ich wirklich?")}</b> · ${run.i + 1}/${run.list.length}</span><a class="icon-btn exit" href="#heute" aria-label="${tt("Beenden")}" title="${tt("Beenden")}">${icon("x")}</a></div>`;
  const ask = q.kind === "type"
    ? `<div class="panel qcard"><span class="lbl">${esc(posLabel(w))}${isNoun(w.p) ? tt(" · mit Artikel") : ""}</span>${H.gloss(w, "gloss-big")}</div>
      <form id="chkForm" class="typeform" autocomplete="off"><input id="chkIn" class="input big" lang="de" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="${tt("Deutsches Wort")}" placeholder="${isNoun(w.p) ? tt("z. B. der Tisch") : tt("Deutsches Wort")}" ${done ? "disabled" : ""} value="${esc(q.input || "")}">
        ${done ? "" : `<div class="umlauts">${["ä", "ö", "ü", "ß"].map((c) => `<button type="button" class="btn" data-chk-ins="${c}">${c}</button>`).join("")}<button class="btn primary" type="submit">${tt("Prüfen")}</button></div>`}</form>
      ${done ? "" : `<div class="row center"><button class="btn ghost" data-chk="skip">${tt("Weiß ich nicht")}</button></div>`}`
    : `<div class="panel qcard"><span class="lbl">${tt("Was bedeutet …")}</span><div class="word qword">${wordHTML(w)}</div></div>
      <div class="opts">${q.opts.map((o, k) => `<button class="opt${done ? (o === r ? " right" : o === q.sel ? " wrong" : "") : ""}" data-chk-opt="${k}" ${done ? "disabled" : ""}><span class="kbd">${k + 1}</span>${H.gloss(BY.get(o))}</button>`).join("")}</div>`;
  const res = !done ? "" : `<div class="panel pad tres ${q.good ? "good" : "bad"}"><b>${q.good ? tt("Sitzt!") : tt("Noch nicht sicher")}</b><div class="row gap-s"><span class="word">${wordHTML(w)}</span>${H.spkBtn(sayText(w))}</div>${H.sentHTML(r, { full: false })}</div>
    <div class="answer">${q.good ? `<span></span><button class="btn primary" data-chk="ok">${tt("Weiter")}</button>` : `<button class="btn" data-chk="later">${tt("Kannte ich doch")}</button><button class="btn primary" data-chk="learn">${tt("In den Karteikasten")}</button>`}</div>`;
  main().innerHTML = `<div class="deck">${head}${ask}${res}</div>`;
  (done ? document.querySelector(".answer .primary") : $("chkIn"))?.focus();
}
function renderEnd() {
  const n = run.list.length;
  if (!n) { main().innerHTML = `<div class="deck"><div class="panel empty"><h2>${tt("Nichts zu prüfen")}</h2><p>${tt("Wörter, die du mit „Kenne ich“ markierst, werden an einem späteren Tag einmal abgefragt.")}</p><a class="btn primary" href="#heute">${tt("Heute")}</a></div></div>`; return; }
  main().innerHTML = resultHTML({ emoji: scoreEmoji(run.ok, n), title: tt("Bekannte Wörter geprüft"), ok: run.ok, total: n, from: "#pruefen",
    text: run.back.length ? tt("Diese Wörter liegen jetzt im Karteikasten:") : "",
    extra: run.back.length ? `<div class="chips-list">${run.back.map((r) => `<button class="chipbtn" data-open="${r}">${wordHTML(BY.get(r))}</button>`).join("")}</div>` : "",
    actions: `${St.toCheck(1).length ? `<button class="btn" data-chk="more">${tt`${St.CHECKS} weitere prüfen`}</button>` : ""}<a class="btn primary" href="#heute">${tt("Fertig")}</a>` });
}
function judge(good) {
  const r = run.list[run.i]; run.q.good = good; vib(good ? 15 : [30, 40, 30]); announce(good ? tt("Richtig") : tt`Richtig wäre: ${sayText(BY.get(r))}`);
  H.speak(sayText(BY.get(r))); renderRecheck();
}
export function onClick(t) {
  const d = t.dataset;
  if (d.chkIns) { const i = $("chkIn"); if (i && !i.disabled) { const p = i.selectionStart ?? i.value.length; i.setRangeText(d.chkIns, p, i.selectionEnd ?? p, "end"); i.focus(); } return true; }
  if (d.chkOpt !== undefined) { if (run?.q && run.q.good === undefined) { run.q.sel = run.q.opts[Number(d.chkOpt)]; judge(run.q.sel === run.list[run.i]); } return true; }
  if (!d.chk) return false;
  if (d.chk === "more") { start(St.CHECKS); renderRecheck(); return true; }
  if (!run?.q) return true;
  if (d.chk === "skip") { judge(false); return true; }
  const r = run.list[run.i]; St.checked(r, d.chk);
  if (d.chk === "ok") run.ok++; if (d.chk === "learn") run.back.push(r);
  run.i++; run.q = null; renderRecheck(); return true;
}
export function onSubmit(e) {
  if (e.target.id !== "chkForm") return false;
  e.preventDefault(); if (!run?.q || run.q.good !== undefined) return true;
  const v = $("chkIn").value; if (!v.trim()) return true;
  run.q.input = v; judge(checkTyped(BY.get(run.list[run.i]), v).good); return true;
}
export function onKey(e, view) {
  if (view !== "pruefen" || !/^[1-4]$/.test(e.key) || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return false;
  const b = document.querySelector(`[data-chk-opt="${Number(e.key) - 1}"]:not([disabled])`); if (b) b.click(); return !!b;
}
