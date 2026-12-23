// Runs the built-in German voices (Supertonic 3, 10 speakers) on the device with onnxruntime-web, away from the page's thread.
// The model (145 MB) is fetched once from a CDN, checked against known SHA-256 sums and kept in Cache Storage.
// Only data is read from the CDN files (base64 inside a JS module): nothing from there is executed.
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

const CDN = ["https://cdn.jsdelivr.net/npm/", "https://unpkg.com/"];
const P1 = "@3sln/donki-lle-voice-multi@0.1.1/c/", P2 = "@3sln/donki-lle-voice-multi-2@0.1.1/c/", P3 = "@3sln/donki-lle-voice-multi-3@0.1.1/c/";
const n = (p, from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${p}${String(from + i).padStart(3, "0")}.js`);
const FILES = {
  duration: { size: 3700147, sha: "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db", parts: n(P1, 0, 0) },
  text: { size: 36416150, sha: "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff", parts: n(P1, 1, 4) },
  vector: { size: 78400833, sha: "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd", parts: [...n(P1, 5, 7), ...n(P2, 0, 5)] },
  vocoder: { size: 25991073, sha: "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152", parts: [...n(P2, 6, 7), ...n(P3, 0, 0)] },
  chars: { size: 262144, sha: "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30", parts: n(P3, 2, 2) },
  voices: { size: 517168, sha: "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8", parts: n(P3, 3, 3) },
};
const TOTAL = Object.values(FILES).reduce((s, f) => s + f.size, 0);
const CACHE = "wz-stimme-1";
const RATE = 44100, CHUNK = 512 * 6, DIM = 144;
const STEPS = 4; // time grows with it: 8 sound slightly cleaner but took 2.5 s for one word on a laptop

/* ---------- download ---------- */
let have = 0;
const progress = () => postMessage({ type: "progress", pct: Math.min(99, Math.floor((have / TOTAL) * 100)) });
function decode(js) {
  const a = js.indexOf('"') + 1, b64 = js.slice(a, js.indexOf('"', a));
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function part(path) {
  let err;
  for (const [i, base] of [...CDN, ...CDN].entries()) { // a short network drop must not end a long download
    if (i > 1) await new Promise((r) => setTimeout(r, 2000 * i));
    try { const r = await fetch(base + path); if (!r.ok) throw new Error("HTTP " + r.status); return decode(await r.text()); } catch (e) { err = e; }
  }
  throw err;
}
async function file(key, cache) {
  const f = FILES[key], url = `/__stimme/${key}`;
  const hit = await cache?.match(url);
  if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); if (b.length === f.size) { have += f.size; return b; } }
  const out = new Uint8Array(f.size); let at = 0;
  for (const p of f.parts) {
    const b = await part(p); if (at + b.length > f.size) throw new Error("size " + key);
    out.set(b, at); at += b.length; have += b.length; progress();
  }
  const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", out))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (at !== f.size || sum !== f.sha) throw new Error("checksum " + key);
  try { await cache?.put(url, new Response(out)); } catch (e) { console.warn("voice not stored", e); } // storage full: works until the page closes
  return out;
}
async function wasm(cache) {
  const hit = await cache?.match(wasmUrl); if (hit) return hit.arrayBuffer();
  const r = await fetch(wasmUrl); if (!r.ok) throw new Error("wasm " + r.status);
  const b = await r.arrayBuffer();
  try {
    for (const k of (await cache?.keys()) || []) if (k.url.endsWith(".wasm")) await cache.delete(k); // runtime of an older app version
    await cache?.put(wasmUrl, new Response(b));
  } catch {}
  return b;
}

/* ---------- model ---------- */
let S = null;
async function load() {
  const cache = await caches.open(CACHE).catch(() => null);
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1; // isolated: see public/voice-frame.html
  ort.env.wasm.wasmBinary = await wasm(cache);
  const session = async (key) => ort.InferenceSession.create(await file(key, cache), { executionProviders: ["wasm"] });
  const s = {}; // one after the other keeps the memory peak low on phones
  for (const k of ["chars", "voices"]) s[k] = await file(k, cache);
  for (const k of ["duration", "text", "vocoder", "vector"]) s[k] = await session(k);
  s.chars = new Int32Array(s.chars.buffer);
  s.styles = new Float32Array(s.voices.buffer, 48); // header: 6 × int64 (10,50,256,10,8,16)
  S = s;
}

/** The model knows decomposed letters only (ü = u + ¨) and expects <de>…</de> around text that ends in punctuation. */
export function clean(t) {
  t = t.normalize("NFKD").replace(/\p{Extended_Pictographic}/gu, "").replace(/[„“”«»]/g, '"').replace(/[‚‘’´`]/g, "'").replace(/[–—‑]/g, "-")
    .replace(/[_|[\]#→]/g, " ").replace(/\//g, ", ").replace(/\s+/g, " ").trim();
  return t && !/[.!?;:,'")\]}…]$/.test(t) ? t + "." : t;
}
/** Long texts are spoken sentence by sentence, so the first one is heard early. "Dr. Meier" and "z. B." stay together. */
export function pieces(t) {
  if (t.length <= 45) return [t];
  const out = [];
  for (const p of t.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ"„])/)) {
    const last = out.at(-1);
    if (last && (last.length < 25 || /(?:^|\s)(?:\p{L}{1,2}|Prof|med|bzw|ca|Nr|Str|evtl|ggf|usw)\.$/u.test(last))) out[out.length - 1] = `${last} ${p}`; else out.push(p);
  }
  return out;
}
const F = (d, dims) => new ort.Tensor("float32", d, dims);
async function synth(text, sid, speed, alive) {
  const ids = [...`<de>${clean(text)}</de>`].map((c) => S.chars[c.charCodeAt(0)]).filter((x) => x >= 0);
  const L = ids.length, text_ids = new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, L]), text_mask = F(new Float32Array(L).fill(1), [1, 1, L]);
  const style_ttl = F(S.styles.slice(sid * 12800, (sid + 1) * 12800), [1, 50, 256]);
  const style_dp = F(S.styles.slice(128000 + sid * 128, 128000 + (sid + 1) * 128), [1, 8, 16]);
  const dur = (await S.duration.run({ text_ids, style_dp, text_mask })).duration.data[0] / speed;
  const { text_emb } = await S.text.run({ text_ids, style_ttl, text_mask });
  const len = Math.max(1, Math.floor(dur * RATE)), T = Math.ceil(len / CHUNK);
  const noise = new Float32Array(DIM * T);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  let x = F(noise, [1, DIM, T]); const latent_mask = F(new Float32Array(T).fill(1), [1, 1, T]), total_step = F(new Float32Array([STEPS]), [1]);
  for (let i = 0; i < STEPS; i++) {
    if (!alive()) return null;
    x = (await S.vector.run({ noisy_latent: x, text_emb, style_ttl, latent_mask, text_mask, current_step: F(new Float32Array([i]), [1]), total_step })).denoised_latent;
  }
  const pcm = (await S.vocoder.run({ latent: x })).wav_tts.data.slice(0, len);
  let peak = 0; for (const v of pcm) peak = Math.max(peak, Math.abs(v)); // the speakers differ a lot in loudness
  if (peak > 0.01) { const g = Math.min(4, 0.7 / peak); for (let i = 0; i < pcm.length; i++) pcm[i] *= g; }
  return pcm;
}

/* ---------- messages ---------- */
let newest = 0, loading = null, queue = Promise.resolve();
const init = () => (loading ||= load().then(() => postMessage({ type: "ready" }), (e) => { loading = null; have = 0; postMessage({ type: "failed", error: String(e?.message || e) }); throw e; }));
// onnxruntime starts this same file again for its helper threads; those have their own handler
if (typeof WorkerGlobalScope !== "undefined" && !self.name?.startsWith("em-pthread")) self.onmessage = ({ data: m }) => {
  if (m.type === "load") return void init().catch(() => {});
  if (m.type === "stop") { newest = -1; return; }
  if (m.type === "ahead") { // likely needed next: made only while nothing else is asked for
    const at = newest;
    queue = queue.then(async () => {
      const pcm = S && newest === at ? await synth(m.text, m.sid, m.speed, () => newest === at).catch(() => null) : null;
      postMessage({ type: "ahead", key: m.key, pcm }, pcm ? [pcm.buffer] : []); // null: given up for something newer
    });
    return;
  }
  newest = m.id;
  queue = queue.then(async () => {
    const alive = () => newest === m.id;
    if (!alive()) return;
    try {
      await init();
      const list = pieces(m.text);
      for (const [i, t] of list.entries()) {
        const pcm = await synth(t, m.sid, m.speed, alive); if (!pcm || !alive()) return;
        postMessage({ type: "pcm", id: m.id, pcm, last: i === list.length - 1 }, [pcm.buffer]);
      }
    } catch (e) { postMessage({ type: "error", id: m.id, error: String(e?.message || e) }); }
  });
};
