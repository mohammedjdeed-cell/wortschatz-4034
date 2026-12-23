// The app's own natural voices: pick → download → speak, patient voices, failure, deleting. The voice worker is a fake;
// MODEL=<folder with the three unpacked @3sln/donki-lle-voice-multi* packages> also runs the real model in the browser.
// Usage: APP=http://localhost:4173/ node tests/neural.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/", MODEL = process.env.MODEL;
const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const errs = [];
async function open({ fake = true, ls = {} } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }); const page = await ctx.newPage(); page.on("pageerror", (e) => errs.push(e.message));
  await page.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  if (fake) await page.route("**/voice-frame.html", (r) => r.fulfill({ contentType: "text/html", body: "<script>parent.postMessage({ voiceFrame: false }, location.origin)</script>" })); // no isolation: the worker runs directly
  await page.addInitScript(({ fake, ls }) => {
    if (!localStorage.getItem("wz-tour")) { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); for (const k in ls) localStorage.setItem(k, ls[k]); }
    window.__device = []; window.__made = []; window.__played = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    speechSynthesis.getVoices = () => [{ name: "Microsoft Hedda", lang: "de-DE", voiceURI: "Hedda", localService: true }];
    speechSynthesis.speak = (u) => { window.__device.push(u.text); setTimeout(() => u.onend?.(), 5); };
    const copy = AudioBuffer.prototype.copyToChannel; AudioBuffer.prototype.copyToChannel = function (d, c) { window.__played.push(d.slice()); return copy.call(this, d, c); };
    window.__samples = 0; const dec = AudioContext.prototype.decodeAudioData; AudioContext.prototype.decodeAudioData = function (x) { window.__samples++; return dec.call(this, x); };
    if (fake) window.Worker = class {
      constructor() { window.__w = this; } terminate() { this.dead = true; }
      out(data) { if (!this.dead) this.onmessage({ data }); }
      postMessage(m) {
        if (m.type === "load") window.__loads = (window.__loads || 0) + 1;
        if (m.type === "ahead") { window.__ahead = m.text; window.__give = (ok) => this.out({ type: "ahead", key: m.key, pcm: ok ? new Float32Array(2205) : null }); }
        if (m.type === "say") { window.__made.push(`${m.sid}|${m.speed}|${m.text}`); setTimeout(() => this.out(window.__break ? { type: "error", id: m.id, error: "x" } : { type: "pcm", id: m.id, pcm: new Float32Array(2205), last: true }), window.__slow || 5); }
      }
    };
  }, { fake, ls });
  await page.goto(APP); await page.click('[data-start="900"]'); await page.goto(APP + "#einstellungen"); await page.waitForSelector("#voiceSel");
  return page;
}
const get = (p, k) => p.evaluate((x) => window[x], k);
const key = (sid) => JSON.stringify([`wz:${sid}`, `Natürliche Stimme ${(sid % 5) + 1} (${sid < 5 ? "weiblich" : "männlich"})`, "de-DE"]);
{
  const p = await open(); const samples = []; p.on("request", (r) => { if (r.url().includes("/stimmen/")) samples.push(r.url().match(/(\d)\.mp3/)[1]); });
  assert.match(await p.$eval("#voiceSel", (x) => x.selectedOptions[0].textContent), /Hedda/, "nothing is downloaded or switched without asking"); assert.equal(await p.evaluate(() => !!window.__w), false);
  await p.selectOption("#voiceSel", key(1)); await p.waitForFunction(() => window.__samples === 1); await p.waitForFunction(() => window.__w); await p.evaluate(() => window.__w.out({ type: "progress", pct: 42 }));
  assert.match(await p.textContent("#voiceLoad"), /42 %/); await p.selectOption("#voiceSel", key(8)); await p.waitForFunction(() => window.__samples === 2); await p.selectOption("#voiceSel", key(1)); await p.click('[data-act="voiceTest"]'); await p.waitForFunction(() => window.__samples >= 3);
  assert.deepEqual(samples.slice(0, 3), ["1", "8", "1"], "the sample is the picked voice, before the download is done"); assert.equal((await get(p, "__device")).length, 0, "the sample is never the device voice");
  await p.goto(APP + "#heute"); await p.click(".wrow [data-say]"); assert.equal((await get(p, "__device")).length, 1, "words: device voice while loading"); assert.match(await p.textContent("#toast"), /noch nicht geladen/);
  await p.evaluate(() => window.__w.out({ type: "ready" })); assert.match(await p.textContent("#toast"), /ist bereit/);
  await p.evaluate(() => { window.__slow = 400; }); const first = p.locator(".wrow [data-say]").first(); await first.click(); await p.waitForSelector(".wrow [data-say].making"); await p.waitForFunction(() => window.__played.length === 1);
  assert.match((await get(p, "__made"))[0], /^1\|0\.9\|/); assert.equal(await p.locator(".making").count(), 0, "sign gone when it speaks"); await p.evaluate(() => { window.__slow = 0; });
  await p.goto(APP + "#einstellungen"); assert.match(await p.textContent("#voiceLoad"), /OpenRAIL-M/);
  { // hovering prepares; the tap uses what is being made, or asks again when it was given up
    await p.goto(APP + "#heute"); const n = (await get(p, "__made")).length, btn = p.locator(".wrow [data-say]");
    const played = async () => (await get(p, "__played")).length; let k = await played();
    await btn.nth(2).hover(); await p.waitForFunction(() => window.__ahead); await btn.nth(2).click(); assert.equal((await get(p, "__made")).length, n); await p.evaluate(() => window.__give(true)); await p.waitForFunction((x) => window.__played.length > x, k);
    await btn.nth(3).hover(); await btn.nth(3).click(); await p.evaluate(() => window.__give(false)); await p.waitForFunction((x) => window.__made.length === x + 1, n);
  }
  await p.evaluate(() => { window.__break = true; }); await p.goto(APP + "#heute"); await p.click(".wrow [data-say]"); await p.waitForFunction(() => window.__device.length === 2);
  assert.match(await p.textContent("#toast"), /Natürliche Stimme 2.*antwortet nicht.*Hedda/);
  await p.goto(APP + "#einstellungen"); await p.click('[data-act="voiceDel"]'); await p.waitForFunction(() => /Hedda/.test(document.querySelector("#voiceSel").selectedOptions[0].textContent)); assert.equal(await p.evaluate(() => localStorage.getItem("wz-stimme")), null);
  await p.context().close();
}
{ // failed download can be repeated; an interrupted one continues after a reload
  const p = await open(); await p.clock.install(); await p.selectOption("#voiceSel", key(6)); await p.waitForFunction(() => window.__w); const fail = () => p.evaluate(() => window.__w.out({ type: "failed", error: "offline" }));
  for (const [i, ms] of [3000, 10000, 30000].entries()) { await fail(); assert.match(await p.textContent("#voiceLoad"), /wird geladen/); await p.clock.runFor(ms + 100); assert.equal(await p.evaluate(() => window.__loads), i + 2, "repeats by itself"); }
  await fail();
  assert.match(await p.textContent("#voiceLoad"), /konnte nicht geladen/); await p.click('[data-act="voiceLoad"]'); assert.match(await p.textContent("#voiceLoad"), /wird geladen/);
  await p.reload(); await p.waitForSelector("#voiceLoad"); await p.clock.runFor(2000); assert.match(await p.textContent("#voiceLoad"), /wird geladen/, "goes on after a restart"); await p.context().close();
}
if (MODEL) {
  const p = await open({ fake: false });
  await p.route("https://cdn.jsdelivr.net/npm/**", (r) => { const [, pack, f] = r.request().url().match(/npm\/@3sln\/([^@]+)@[^/]+\/(.*)/); return r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(`${MODEL}/_3sln_${pack}/package/${f}`) }); });
  let t = Date.now(); await p.selectOption("#voiceSel", key(0)); await p.waitForFunction(() => localStorage.getItem("wz-stimme") === "1", null, { timeout: 80000 }); console.log("download + load", Date.now() - t, "ms, isolated frame:", await p.locator('iframe[src="/voice-frame.html"]').count(), "top isolated:", await p.evaluate(() => crossOriginIsolated));
  const secs = (i) => p.evaluate((k) => window.__played.at(k).length / 44100, i);
  const word = async (label) => { t = Date.now(); const n = (await p.evaluate(() => window.__played.length)); await p.goto(APP + "#heute"); await p.click(".wrow [data-say]"); await p.waitForFunction((x) => window.__played.length > x, n, { timeout: 30000 }); console.log(label, Date.now() - t, "ms,", (await secs(-1)).toFixed(2), "s of sound"); };
  await word("one word"); await word("same word again");
  await p.unroute("https://cdn.jsdelivr.net/npm/**"); await p.route("https://cdn.jsdelivr.net/**", (r) => r.abort()); await p.route("https://unpkg.com/**", (r) => r.abort());
  await p.reload(); await word("after a reload without the CDN"); assert.equal((await get(p, "__device")).length, 0);
  if (process.env.OUT) { await p.goto(APP + "#einstellungen"); await p.screenshot({ path: process.env.OUT + "/stimme.png" }); fs.writeFileSync(process.env.OUT + "/web.f32", Buffer.from(await p.evaluate(async () => { const a = window.__played.at(-1); return [...new Uint8Array(a.buffer)]; }))); }
  await p.context().close();
}
assert.deepEqual(errs, []); await b.close(); console.log("neural OK");
