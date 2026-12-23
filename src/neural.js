// The app's own German voices: natural speech made on the device, the same in every browser and in the Windows app.
// This file talks to src/tts-worker.js and plays the sound; src/voice.js decides which voice speaks.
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

const kept = new Map(); // words are often repeated: keep the last short ones
function keep(key, pcm) { kept.delete(key); kept.set(key, pcm); if (kept.size > 60) kept.delete(kept.keys().next().value); }

export function load() {
  if (!supported || state.status === "loading" || state.status === "ready") return;
  if (!worker) {
    worker = new Worker(new URL("./tts-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: m }) => {
      if (m.type === "progress") { if (stored()) mark(false); set("loading", m.pct); } // the browser had cleared the stored copy: the device voice speaks meanwhile
      else if (m.type === "ready") { mark(true); navigator.storage?.persist?.().catch(() => {}); set("ready"); }
      else if (m.type === "failed") { console.warn("voice model", m.error); set("failed"); }
      else if (m.type === "ahead") { ahead.delete(m.key); if (m.pcm) keep(m.key, m.pcm); if (now?.key === m.key && now.waits) { now.waits = false; if (m.pcm) now.push(m.pcm, true); else now.ask(); } }
      else if (m.id === now?.id) { if (m.type === "pcm") now.push(m.pcm, m.last); else now.fail(m.error); }
    };
    worker.onerror = (e) => { console.warn("voice worker", e.message); worker?.terminate(); worker = null; ahead.clear(); set("failed"); now?.fail("worker"); };
  }
  set("loading"); worker.postMessage({ type: "load" });
}
/** Stops the download or frees the memory; what is already stored stays. */
export function unload() { stop(); worker?.terminate(); worker = null; ahead.clear(); if (state.status !== "idle") set("idle"); }
export async function remove() { unload(); mark(false); kept.clear(); try { await caches.delete("wz-stimme-1"); } catch {} changed(); }

/** Call inside the tap: browsers only allow sound that starts from one. */
export function unlock() { try { ctx ||= new AudioContext(); if (ctx.state !== "running") ctx.resume().catch(() => {}); } catch {} }
export function stop() {
  if (!now) return;
  clearTimeout(now.timer); now.nodes.forEach((n) => { n.onended = null; try { n.stop(); } catch {} }); now = null; worker?.postMessage({ type: "stop" });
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
      clearTimeout(me.timer); done = last;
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
  if (ahead.has(key)) me.waits = true; else me.ask(); // already being made: take that one
}
