// German speech recognition (browser Web Speech API). Edge, Chrome and Safari have it; Firefox doesn't, and in the Windows app
// (WebView2) the interface exists but its online service often refuses with "network" (MicrosoftEdge/WebView2Feedback#5724).
// So support is only known after trying: onError("service") tells the caller to offer another way to speak.
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const canListen = !!SR;
// Android Chrome repeats earlier results in continuous mode, so there we listen phrase by phrase and restart.
const PHRASES = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
const join = (...parts) => parts.map((s) => s.trim()).filter(Boolean).join(" ");

let cur = null;
export const listening = () => !!cur;

/**
 * Start listening. `text` is what the learner already has; onText gets the whole text so far.
 * onError(code): "service" (no recognition here), "denied" (microphone blocked), "nomic" (no microphone).
 */
export function listen({ text = "", onText, onError }) {
  cancelListen(); if (!SR) { onError?.("service"); return; }
  const me = { done: text, now: "", quick: 0, resolve: null }; cur = me;
  const fail = (code) => { if (cur !== me) return; cur = null; me.resolve?.(join(me.done, me.now)); onError?.(code); };
  const start = () => {
    const rec = new SR(); me.rec = rec; const t0 = Date.now();
    rec.lang = "de-DE"; rec.interimResults = true; rec.continuous = !PHRASES;
    rec.onresult = (e) => { me.now = join(...Array.from(e.results, (r) => r[0].transcript)); if (cur === me) onText?.(join(me.done, me.now)); };
    rec.onerror = (e) => {
      if (e.error === "not-allowed") fail("denied");
      else if (e.error === "audio-capture") fail("nomic");
      else if (["network", "service-not-allowed", "language-not-supported"].includes(e.error)) fail("service");
      // "no-speech" and "aborted" just end the phrase; onend restarts
    };
    rec.onend = () => {
      if (cur !== me) return;
      me.done = join(me.done, me.now); me.now = "";
      if (me.resolve) { cur = null; me.resolve(me.done); return; }
      me.quick = Date.now() - t0 < 400 ? me.quick + 1 : 0;
      if (me.quick > 3) return fail("service");
      start(); // the browser stops after a pause; the learner is still thinking
    };
    try { rec.start(); } catch { fail("service"); }
  };
  start();
}
/** Stop and resolve with the text, waiting briefly for the last words to be recognised. */
export function stopListening() {
  const me = cur; if (!me) return Promise.resolve(null);
  return new Promise((resolve) => {
    const t = setTimeout(() => { if (cur === me) cancelListen(); resolve(join(me.done, me.now)); }, 900);
    me.resolve = (text) => { clearTimeout(t); resolve(text); };
    try { me.rec.stop(); } catch { me.resolve(join(me.done, me.now)); cur = null; }
  });
}
export function cancelListen() { const me = cur; cur = null; if (me) try { me.rec.abort(); } catch {} }
