// The app's own German voices: natural speech made on the device, the same in every browser and in the Windows app.
// This file talks to src/tts-worker.js and plays the sound; src/voice.js decides which voice speaks.
import workerUrl from "./tts-worker.js?worker&url";
const LS = "wz-stimme"; // "1" once the model is stored on this device
export const RATE = 44100;
export const SIZE_MB = 150;
export const supported = typeof window !== "undefined" && "Worker" in window && "WebAssembly" in window && "caches" in window && "AudioContext" in window;
/** Speakers 0–4 are female, 5–9 male. */
export const BUILTIN = Array.from({ length: 10 }, (_, sid) => ({
  builtin: true, sid, name: `Natürliche Stimme ${(sid % 5) + 1} (${sid < 5 ? "weiblich" : "männlich"})`, lang: "de-DE", voiceURI: `wz:${sid}`, localService: true,
}));
export const otherSex = (v) => BUILTIN[(v.sid + 5) % 10];

let worker = null, ctx = null, seq = 0, now = null;
export const state = { status: "idle", pct: 0 }; // idle | loading | ready | failed
let changed = () => {};
export const onState = (fn) => { changed = fn; };
const set = (status, pct = 0) => { state.status = status; state.pct = pct; changed(); };
export const stored = () => { try { return localStorage.getItem(LS) === "1"; } catch { return false; } };
const mark = (on) => { try { if (on) localStorage.setItem(LS, "1"); else localStorage.removeItem(LS); } catch {} };

let busy = () => {};
/** fn(true) while a text is being made, fn(false) when it is heard or given up. */
export const onBusy = (fn) => { busy = fn; };
const kept = new Map(); // words are often repeated: keep the last short ones
function keep(key, pcm) { kept.delete(key); kept.set(key, pcm); if (kept.size > 60) kept.delete(kept.keys().next().value); }

function receive(m) {
  if (m.type === "progress") { if (stored()) mark(false); set("loading", m.pct); } // the browser had cleared the stored copy: the device voice speaks meanwhile
  else if (m.type === "ready") { tries = 0; mark(true); navigator.storage?.persist?.().catch(() => {}); set("ready"); }
  else if (m.type === "failed") {
    console.warn("voice model", m.error);
    if (tries < WAIT.length) { if (tries === 1) { plain = true; worker?.terminate(); worker = connect(); } again = setTimeout(() => worker?.postMessage({ type: "load" }), WAIT[tries++]); set("loading", state.pct); } else set("failed");
  }
  else if (m.type === "ahead") { ahead.delete(m.key); if (m.pcm) keep(m.key, m.pcm); if (now?.key === m.key && now.waits) { now.waits = false; if (m.pcm) now.push(m.pcm, true); else now.ask(); } }
  else if (m.id === now?.id) { if (m.type === "pcm") now.push(m.pcm, m.last); else now.fail(m.error); }
}
function broken(e) { console.warn("voice worker", e); worker?.terminate(); worker = null; ahead.clear(); set("failed"); now?.fail?.("worker"); }
/** The worker runs in a hidden isolated frame, where it may use several cores; without that (older browsers) directly and slower. */
let plain = false;
function connect() {
  let frame = document.createElement("iframe"), target = null, waiting = [], over = false;
  const direct = () => {
    if (over || target) return;
    frame?.remove(); frame = null; removeEventListener("message", hear);
    const w = new Worker(workerUrl, { type: "module" }); w.onmessage = ({ data }) => receive(data); w.onerror = (e) => broken(e.message);
    use({ post: (m) => w.postMessage(m), end: () => w.terminate() });
  };
  const use = (t) => { target = t; waiting.forEach(t.post); waiting = []; };
  const hear = ({ data, source, origin }) => {
    if (!frame || source !== frame.contentWindow || origin !== location.origin) return;
    if (data.voiceFrame === false) direct();
    else if (data.voiceFrame) { const win = frame.contentWindow; win.postMessage({ type: "boot", url: workerUrl }, origin); use({ post: (m) => win.postMessage(m, origin), end: () => frame.remove() }); }
    else if (data.voiceError) broken(data.voiceError);
    else if (data.voice) receive(data.voice);
  };
  if (plain) { frame = null; direct(); }
  else {
    addEventListener("message", hear); frame.hidden = true; frame.title = "Stimme"; frame.setAttribute("aria-hidden", "true"); frame.src = "/voice-frame.html"; document.body.append(frame);
    setTimeout(direct, 4000);
  }
  return { postMessage: (m) => (target ? target.post(m) : waiting.push(m)), terminate() { over = true; removeEventListener("message", hear); target?.end(); frame?.remove(); } };
}
const WAIT = [3000, 10000, 30000]; // a failed download is repeated by itself; finished files are kept
let tries = 0, again = 0;
if (supported) window.addEventListener("online", () => { if (state.status === "failed") load(); });
export function load() {
  if (!supported || state.status === "loading" || state.status === "ready") return;
  if (!worker) worker = connect();
  tries = 0; set("loading"); worker.postMessage({ type: "load" });
}
/** Stops the download or frees the memory; what is already stored stays. */
export function unload() { stop(); clearTimeout(again); worker?.terminate(); worker = null; ahead.clear(); if (state.status !== "idle") set("idle"); }
export async function remove() { unload(); mark(false); kept.clear(); try { await caches.delete("wz-stimme-1"); } catch {} changed(); }

/** Call inside the tap: browsers only allow sound that starts from one. */
export function unlock() { try { ctx ||= new AudioContext(); if (ctx.state !== "running") ctx.resume().catch(() => {}); } catch {} }
export function stop() {
  if (!now) return;
  busy(false); clearTimeout(now.timer); now.nodes.forEach((n) => { n.onended = null; try { n.stop(); } catch {} }); now = null; worker?.postMessage({ type: "stop" });
}
const ahead = new Set();
/** Makes a short text in advance, so that it starts at once when it is needed. */
export function prepare(v, text, rate) {
  const key = `${v.sid}|${rate}|${text}`;
  if (state.status !== "ready" || !text || text.length >= 60 || kept.has(key) || ahead.has(key)) return;
  ahead.add(key); worker.postMessage({ type: "ahead", key, text, sid: v.sid, speed: rate });
}
export function speak(v, text, rate, { onend, onfail }) {
  stop(); unlock();
  const key = `${v.sid}|${rate}|${text}`, id = ++seq; let at = 0, open = 0, done = false;
  const me = now = {
    id, key, nodes: [], timer: 0, waits: false,
    ask() { worker.postMessage({ type: "say", id, text, sid: v.sid, speed: rate }); },
    push(pcm, last) {
      clearTimeout(me.timer); busy(false); done = last;
      if (last && !me.nodes.length && text.length < 60) keep(key, pcm);
      const buf = ctx.createBuffer(1, pcm.length, RATE); buf.copyToChannel(pcm, 0);
      const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
      at = Math.max(ctx.currentTime, at); src.start(at); at += buf.duration; open++; me.nodes.push(src);
      src.onended = () => { if (--open === 0 && done && now === me) { now = null; onend?.(); } };
    },
    fail(e) { if (now !== me) return; console.warn("voice", e); stop(); onfail(); },
  };
  if (!ctx) return me.fail("no audio");
  if (kept.has(key)) return me.push(kept.get(key), true);
  if (!worker) load();
  me.timer = setTimeout(() => me.fail("timeout"), 25000);
  busy(true);
  if (ahead.has(key)) me.waits = true; else me.ask(); // already being made: take that one
}
/** Plays the ready-made sample of a voice: at once, and before anything is downloaded. */
export async function sample(v) {
  stop(); unlock();
  const me = now = { id: ++seq, nodes: [], timer: 0 };
  try {
    const r = await fetch(`/stimmen/${v.sid}.mp3`); if (!r.ok) throw new Error("sample " + r.status);
    const buf = await ctx.decodeAudioData(await r.arrayBuffer()); if (now !== me) return true;
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination); src.onended = () => { if (now === me) now = null; }; me.nodes.push(src); src.start();
    return true;
  } catch (e) { console.warn(e); if (now === me) now = null; return false; }
}
