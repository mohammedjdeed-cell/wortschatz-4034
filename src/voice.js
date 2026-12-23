// German text-to-speech with the most natural voice the device offers (browser Web Speech API, free, works offline for local voices).
// Neural voices (Edge "Natural"/"Online", Google network voices, Apple "Premium/Enhanced") sound far better than the default
// compact voices, but browsers list them in arbitrary order. We rank them, and the learner can pick one in Fortschritt.
// Besides those there are the app's own natural voices (src/neural.js), which the learner downloads once by picking one.
import * as Neural from "./neural.js";
const LS = "wz-voice";
export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
let voices = [];
const listeners = new Set();
function load() {
  if (!canSpeak) return;
  // Edge 150 sometimes lists "Microsoft undefined Online (Natural)": unusable, it would speak with the system default
  voices = speechSynthesis.getVoices().filter((v) => /^de([-_]|$)/i.test(v.lang || "") && !/\bundefined\b/.test(v.name));
  listeners.forEach((fn) => fn());
}
if (canSpeak) { load(); speechSynthesis.addEventListener?.("voiceschanged", load); }
export const onVoices = (fn) => listeners.add(fn);

/** Higher = more natural. Exported for tests. */
export function voiceScore(v) {
  const n = `${v.name} ${v.voiceURI || ""}`;
  let s = 0;
  if (/natural|neural|wavenet|journey|studio|chirp/i.test(n)) s += 100; // Edge "Microsoft Katja Online (Natural)", cloud-backed neural voices
  else if (/online/i.test(n)) s += 80;
  if (/premium|enhanced|erweitert|hohe qualit/i.test(n)) s += 70; // Apple premium/enhanced voices (downloaded in iOS/macOS settings)
  if (/google/i.test(n)) s += 60; // Chrome/Android Google voices (network, decent quality)
  if (/samsung/i.test(n)) s += 30;
  if (/compact|espeak|e-speak|robot|novelty|grandma|grandpa|bubbles|bad news|good news|jester|organ|trinoids|whisper|zarvox/i.test(n)) s -= 100;
  if (/^de[-_]de$/i.test(v.lang)) s += 10; // standard German over Austrian/Swiss
  if (v.localService === false) s += 5; // network voices are usually the neural ones
  return s;
}
export const naturalLabel = (v) => voiceScore(v) >= 60;
/** German voices, best first. */
export function germanVoices() { return [...voices].sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name)); }
/** Several voices can share one voiceURI (Android names them after the language), so a voice is identified by all three. */
export const voiceKey = (v) => JSON.stringify([v.voiceURI, v.name, v.lang]);
function saved() { try { return localStorage.getItem(LS) || ""; } catch { return ""; } }
function savedVoice() {
  const id = saved(); if (!id) return null;
  return (Neural.supported && Neural.BUILTIN.find((v) => voiceKey(v) === id)) || voices.find((v) => voiceKey(v) === id) || voices.find((v) => v.voiceURI === id) || null; // plain voiceURI: saved before December 2026
}
/** Name of the picked voice while the browser does not offer it (offline, or its list is not complete yet), else "". */
export function missingVoice() {
  const id = saved(); if (!id || savedVoice()) return "";
  try { return JSON.parse(id)[1] || id; } catch { return id; }
}
/** Can this device read German aloud? */
export const hasVoice = () => canSpeak && (voices.length > 0 || (!!chosenVoice()?.builtin && Neural.stored()));
export const chosenVoice = () => savedVoice() || germanVoices()[0] || null;
export function setVoice(key) { try { if (key) localStorage.setItem(LS, key); else localStorage.removeItem(LS); } catch {} }

/* ---------- speaking ---------- */
let problem = () => {};
/** fn(name of the voice that failed, name of the voice used instead, true: not downloaded yet) */
export const onVoiceProblem = (fn) => { problem = fn; };
let job = 0;      // newest request; events of older ones are ignored
let current = null; // keep a reference: Chrome can drop an utterance (and its end event) that nobody holds
let waited = false;
const START_MS = 6000; // an online voice that has not started by then is not coming

/** Browsers fill the voice list late, online voices last. Speaking before that would use the wrong voice. Waits once per page. */
function whenListed(go) {
  if (waited || (voices.length && !missingVoice())) return go();
  let t = 0;
  const done = () => { waited = true; listeners.delete(check); clearTimeout(t); go(); };
  const check = () => { if (voices.length && !missingVoice()) done(); };
  listeners.add(check); t = setTimeout(done, 1500);
}

function play(text, rate, pick, onend) {
  if (!canSpeak || !text) return;
  const me = ++job; Neural.stop();
  const busy = speechSynthesis.speaking || speechSynthesis.pending;
  speechSynthesis.cancel();
  const attempt = (v, retries) => {
    if (me !== job) return;
    const u = current = new SpeechSynthesisUtterance(text);
    u.lang = v?.lang || "de-DE"; if (v) try { u.voice = v; } catch {} // the language still picks a German voice
    u.rate = rate; u.pitch = 1;
    let over = false, timer = 0;
    const live = () => me === job && !over;
    const failed = () => {
      if (!live()) return;
      over = true; clearTimeout(timer); speechSynthesis.cancel();
      if (retries > 0) return void setTimeout(attempt, 250, v, retries - 1);
      const local = v && v.localService === false ? germanVoices().find((x) => x.localService !== false) : null;
      if (local) { problem(v.name, local.name); setTimeout(attempt, 60, local, 0); } else { current = null; onend?.(); }
    };
    u.onstart = () => clearTimeout(timer);
    u.onend = () => { if (!live()) return; over = true; clearTimeout(timer); current = null; onend?.(); };
    u.onerror = (e) => {
      if (!live()) return;
      if (/^(canceled|interrupted|not-allowed)$/.test(e.error)) { over = true; clearTimeout(timer); current = null; return; }
      failed();
    };
    if (v?.localService === false) timer = setTimeout(() => { retries = 0; failed(); }, START_MS);
    try { speechSynthesis.speak(u); } catch { failed(); }
  };
  const own = pick();
  if (own?.builtin) {
    const device = () => germanVoices()[0] || null;
    if (Neural.state.status === "ready" || Neural.stored()) {
      return Neural.speak(own, text, rate, { onend, onfail: () => { if (me !== job) return; const d = device(); problem(own.name, d?.name || "Standardstimme"); attempt(d, 1); } });
    }
    const d = device(); problem(own.name, d?.name || "Standardstimme", true); return attempt(d, 1); // not downloaded yet
  }
  const go = () => whenListed(() => attempt(pick(), 1));
  if (busy) setTimeout(go, 60); else go(); // speak() right after cancel() of a running text can be swallowed
}
export const say = (text, rate = 0.9) => play(text, rate, chosenVoice);

/** The sample sentence with the picked voice; false when a built-in one has no sample and is not loaded. */
export async function sample(text, rate) {
  const v = chosenVoice(); if (!v?.builtin) return say(text, rate), true;
  job++; if (canSpeak) speechSynthesis.cancel();
  if (await Neural.sample(v)) return true;
  if (Neural.state.status !== "ready") return false;
  say(text, rate); return true;
}

/* ---------- a patient's voice (spoken simulation) ---------- */
const FEMALE = /katja|seraphina|amala|elke|gisela|klarissa|louisa|maja|tanja|hedda|anna|petra|helena|marlene|vicki|female|weiblich|frau/i;
const MALE = /conrad|killian|florian|bernd|christoph|kasper|klaus|ralf|stefan|jonas|markus|yannick|viktor|hans|daniel|\bmale|männlich/i;
/** The learner's own voice, unless it is clearly of the other sex and an equally natural one of the right sex exists. */
export function voiceFor(sex) {
  const own = chosenVoice(); const [want, other] = sex === "m" ? [MALE, FEMALE] : [FEMALE, MALE];
  if (own?.builtin) return want.test(own.name) ? own : Neural.otherSex(own);
  if (own && (want.test(own.name) || (naturalLabel(own) && !other.test(own.name)))) return own;
  const v = germanVoices().find((x) => want.test(x.name));
  return v && (naturalLabel(v) || !own || !naturalLabel(own)) ? v : own;
}
export const sayAs = (sex, text, { rate = 1, onend } = {}) => play(text, rate, () => voiceFor(sex), onend);
export function hush() { job++; current = null; Neural.stop(); if (canSpeak) try { speechSynthesis.cancel(); } catch {} }
/** At start: get a picked built-in voice ready, so the first word does not wait for it. Goes on with an interrupted download. */
export function warmUp() { if (chosenVoice()?.builtin) Neural.load(); }
/** This text is probably needed next. */
export function prepare(text, rate = 0.9) { const v = chosenVoice(); if (v?.builtin) Neural.prepare(v, text, rate); }
