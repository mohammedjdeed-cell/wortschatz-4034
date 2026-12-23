// Synonyms and opposites: tappable words in the word details. A tap opens a small pop-up with the word's meaning
// and a button to its full details. Words outside the dictionary are looked up once by the AI and kept on this device.
import { tt } from "./i18n.js";
import { WORDS, packWords, customWords } from "./state.js";
import { aiCall, getSentences, SENT, pending } from "./ai.js";
import { icon } from "./icons.js";
import { esc, keyOf, wordHTML, tile, isNoun, attachPhotos, sayText } from "./visuals.js";

let H; // UI helpers from main.js: gloss, spkBtn, metaHTML, sTr, toWord, aiWhy, openWord, openFound
const $ = (id) => document.getElementById(id);
const KIND = { syn: "Synonym", ant: "Gegenteil" };

/** "die Hälfte" → { art: "die", key: "Hälfte" }; notes in brackets and "sich" are not part of the word. */
function parse(text) {
  const t = text.replace(/\s*\([^)]*\)/g, "").trim(); const m = /^(der|die|das)\s+(.+)$/.exec(t);
  return { art: m ? m[1] : "", key: (m ? m[2] : t).replace(/^sich\s+/, "") };
}
const split = (text) => String(text || "").split(/[,;/](?![^(]*\))/).map((x) => x.trim()).filter((x) => /\p{L}/u.test(x));

/** One line of tappable words per kind, for the word `w` with the details `s`. */
export function relsHTML(w, s) {
  const line = (k) => {
    const list = split(s?.[k]).filter((x) => parse(x).key !== keyOf(w)); if (!list.length) return "";
    return `<div class="rel rel-${k}"><i>${tt(KIND[k])}</i>${list.map((x) => `<button type="button" class="relw" data-rel="${esc(x)}" data-kind="${k}" data-of="${esc(sayText(w))}" data-p="${esc(w.p)}" data-from="${w.r}" aria-haspopup="dialog">${esc(x)}</button>`).join("")}</div>`;
  };
  const html = line("syn") + line("ant"); return html ? `<div class="rels">${html}</div>` : "";
}

/* ---------- finding the word ---------- */
let index = null; // exact spelling (schon ≠ schön, laut ≠ Laut) → dictionary and pack words, most frequent first
const spellings = (w) => w.w.replace(/\([^)]*\)/g, "").split(/[,/]/).map((x) => x.trim()).filter(Boolean);
function find(text, { p = "", from = 0, art = "" } = {}) {
  if (!index) { index = new Map(); [...WORDS, ...packWords()].forEach((w) => spellings(w).forEach((k) => { if (!index.has(k)) index.set(k, []); index.get(k).push(w); })); }
  const q = parse(text); const a = q.art || art;
  const c = [...(index.get(q.key) || []), ...customWords().filter((w) => keyOf(w) === q.key)].filter((w) => w.r !== from);
  const same = (w) => (isNoun(p) ? isNoun(w.p) : w.p === p);
  return (a && c.find((w) => w.p.split(",").some((x) => x.trim() === a))) || c.find(same) || c[0] || null;
}

const LS = "wz4034-rel", KEEP = 200;
let found = (() => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } })();
function keep(text, data) {
  delete found[text]; found[text] = data;
  found = Object.fromEntries(Object.entries(found).slice(-KEEP));
  try { localStorage.setItem(LS, JSON.stringify(found)); } catch {}
}

/* ---------- pop-up ---------- */
let cur = null; // { text, kind, of, w: word or null, data: AI entry of a word outside the dictionary, err, busy }
function draw() {
  if (!cur) return; const { text, kind, of, w, err, busy } = cur;
  const s = w && (SENT[w.r] || w.s);
  const body = w
    ? `<div class="pophead">${tile(w, "", { photo: true })}<div class="fill"><h2 class="word" id="popTitle">${wordHTML(w)}</h2><div>${H.gloss(w)}</div></div>${H.spkBtn(sayText(w))}</div>
      ${cur.data ? "" : H.metaHTML(w)}
      ${s?.de ? `<div class="sent"><span class="de">${esc(s.de)}</span>${H.sTr(s, "s")}</div>` : pending.has(w.r) ? `<div><div class="skel"></div><div class="skel s2"></div></div>` : ""}
      <button class="btn primary block" data-act="relMore">${tt("Alle Details")}${icon("arrow-right")}</button>`
    : `<div class="pophead"><h2 class="word fill" id="popTitle">${esc(text)}</h2>${H.spkBtn(parse(text).key)}</div>
      ${busy ? `<div role="status" aria-label="${tt("Wird nachgeschlagen")}"><div class="skel"></div><div class="skel s2"></div></div>`
        : `<p class="muted m0">${esc(err)}</p>${cur.auth ? `<button class="btn primary block" data-act="account">${tt("Anmelden")}</button>` : cur.retry ? `<button class="btn block" data-act="relRetry">${tt("Erneut versuchen")}</button>` : ""}`}`;
  $("popBody").innerHTML = `<div class="row between"><span class="lbl rel-${kind}">${tt`${tt(KIND[kind])} von „${esc(of)}“`}</span><button class="icon-btn" data-act="relClose" aria-label="${tt("Schließen")}">${icon("x")}</button></div>${body}`;
  attachPhotos($("popBody"));
}
async function lookUp() {
  const me = cur; const { text } = me; const { art, key } = parse(text);
  Object.assign(me, { busy: true, err: "", retry: false, auth: false }); draw();
  try {
    const q = (art ? art + " " : "") + key; const items = await aiCall("words", { words: [q] });
    const o = items.find((x) => x.q === q) || items[0];
    if (!o?.ok || !o.w) me.err = tt("Zu diesem Wort gibt es keinen Eintrag.");
    else {
      const known = find(o.w, { art: String(o.art || "").split(",")[0].trim(), from: me.from }); // "Klänge" → der Klang
      if (known) me.w = known; else { me.data = H.toData(o); me.w = H.toWord(me.data); keep(text, me.data); }
    }
  } catch (e) { me.err = `${H.aiWhy(e.message)}.`; me.auth = e.message === "auth"; me.retry = !me.auth && e.message !== "off"; }
  me.busy = false; if (cur !== me) return; // closed, or another word opened meanwhile
  if (me.w && !me.data) getSentences([me.w.r]);
  draw();
}
function open(d) {
  cur = { text: d.rel, kind: d.kind, of: d.of, from: Number(d.from), w: find(d.rel, { p: d.p, from: Number(d.from) }), data: null };
  if (!cur.w && found[cur.text]) { cur.data = found[cur.text]; cur.w = H.toWord(cur.data); }
  if (cur.w) { draw(); if (!cur.data) getSentences([cur.w.r]); } else lookUp();
  if (!$("pop").open) $("pop").showModal();
}
export const closePop = () => { if ($("pop").open) $("pop").close(); cur = null; };
/** New sentences arrived: the word in the pop-up may have its example now. */
export const refreshPop = () => { if (cur?.w && !cur.data) draw(); };

export function onClick(t) {
  if (t.dataset.rel) { open(t.dataset); return true; }
  switch (t.dataset.act) {
    case "relClose": closePop(); return true;
    case "relRetry": lookUp(); return true;
    case "relMore": { const { w, data } = cur; closePop(); if (data) H.openFound(data); else H.openWord(w.r); return true; }
    case "account": closePop(); return false; // the sign-in sheet opens instead
  }
  return false;
}
export function initRelated(helpers) {
  H = helpers;
  $("pop").addEventListener("click", (e) => { if (e.target === $("pop")) closePop(); });
  $("pop").addEventListener("close", () => { cur = null; });
}
