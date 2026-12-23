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
  await page.addInitScript(({ fake, ls }) => {
    if (!localStorage.getItem("wz-tour")) { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); for (const k in ls) localStorage.setItem(k, ls[k]); }
    window.__device = []; window.__made = []; window.__played = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    speechSynthesis.getVoices = () => [{ name: "Microsoft Hedda", lang: "de-DE", voiceURI: "Hedda", localService: true }];
    speechSynthesis.speak = (u) => { window.__device.push(u.text); setTimeout(() => u.onend?.(), 5); };
    const copy = AudioBuffer.prototype.copyToChannel; AudioBuffer.prototype.copyToChannel = function (d, c) { window.__played.push(d.slice()); return copy.call(this, d, c); };
    if (fake) window.Worker = class {
      constructor() { window.__w = this; } terminate() { this.dead = true; }
      out(data) { if (!this.dead) this.onmessage({ data }); }
      postMessage(m) {
        if (m.type === "load" && window.__auto) setTimeout(() => this.out({ type: "ready" }), 5);
        if (m.type === "ahead") { window.__ahead = m.text; window.__give = (ok) => this.out({ type: "ahead", key: m.key, pcm: ok ? new Float32Array(2205) : null }); }
        if (m.type === "say") { window.__made.push(`${m.sid}|${m.speed}|${m.text}`); setTimeout(() => this.out(window.__break ? { type: "error", id: m.id, error: "x" } : { type: "pcm", id: m.id, pcm: new Float32Array(2205), last: true }), 5); }
      }
    };
  }, { fake, ls });
  await page.goto(APP); await page.click('[data-start="900"]'); await page.goto(APP + "#einstellungen"); await page.waitForSelector("#voiceSel");
  return page;
}
const get = (p, k) => p.evaluate((x) => window[x], k);
const key = (sid) => JSON.stringify([`wz:${sid}`, `Natürliche Stimme ${(sid % 5) + 1} (${sid < 5 ? "weiblich" : "männlich"})`, "de-DE"]);
{
  const p = await open();
  assert.match(await p.$eval("#voiceSel", (x) => x.selectedOptions[0].textContent), /Hedda/, "nothing is downloaded or switched without asking"); assert.equal(await p.evaluate(() => !!window.__w), false);
  await p.selectOption("#voiceSel", key(1)); await p.evaluate(() => window.__w.out({ type: "progress", pct: 42 }));
  assert.match(await p.textContent("#voiceLoad"), /42 %/); await p.click('[data-act="voiceTest"]'); assert.equal((await get(p, "__device")).length, 1, "device voice while loading");
  await p.evaluate(() => window.__w.out({ type: "ready" })); await p.waitForFunction(() => window.__made.length === 1 && window.__played.length === 1);
  assert.match((await get(p, "__made"))[0], /^1\|0\.9\|Guten Tag/, "sample when ready"); assert.match(await p.textContent("#voiceLoad"), /OpenRAIL-M/);
  await p.click('[data-act="voiceTest"]'); await p.waitForFunction(() => window.__made.length + window.__played.length >= 3);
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
  const p = await open(); await p.selectOption("#voiceSel", key(6)); await p.evaluate(() => window.__w.out({ type: "failed", error: "offline" }));
  assert.match(await p.textContent("#voiceLoad"), /konnte nicht geladen/); await p.click('[data-act="voiceLoad"]'); assert.match(await p.textContent("#voiceLoad"), /wird geladen/);
  await p.reload(); await p.waitForSelector("#voiceLoad"); assert.match(await p.textContent("#voiceLoad"), /Weiter laden/); await p.context().close();
}
if (MODEL) {
  const p = await open({ fake: false });
  await p.route("https://cdn.jsdelivr.net/npm/**", (r) => { const [, pack, f] = r.request().url().match(/npm\/@3sln\/([^@]+)@[^/]+\/(.*)/); return r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(`${MODEL}/_3sln_${pack}/package/${f}`) }); });
  let t = Date.now(); await p.selectOption("#voiceSel", key(0)); await p.waitForFunction(() => window.__played.length === 1, null, { timeout: 80000 }); console.log("download + load + first sentence", Date.now() - t, "ms");
  const secs = (i) => p.evaluate((k) => window.__played.at(k).length / 44100, i); console.log("sentence", (await secs(-1)).toFixed(2), "s at rate 0.9");
  const word = async (label) => { t = Date.now(); const n = (await p.evaluate(() => window.__played.length)); await p.goto(APP + "#heute"); await p.click(".wrow [data-say]"); await p.waitForFunction((x) => window.__played.length > x, n, { timeout: 30000 }); console.log(label, Date.now() - t, "ms,", (await secs(-1)).toFixed(2), "s of sound"); };
  await word("one word"); await word("same word again");
  await p.unroute("https://cdn.jsdelivr.net/npm/**"); await p.route("https://cdn.jsdelivr.net/**", (r) => r.abort()); await p.route("https://unpkg.com/**", (r) => r.abort());
  await p.reload(); await word("after a reload without the CDN"); assert.equal((await get(p, "__device")).length, 0);
  if (process.env.OUT) { await p.goto(APP + "#einstellungen"); const c = (await get(p, "__played")).length; await p.click('[data-act="voiceTest"]'); await p.waitForFunction((x) => window.__played.length > x, c, { timeout: 30000 }); await p.screenshot({ path: process.env.OUT + "/stimme.png" }); fs.writeFileSync(process.env.OUT + "/web.f32", Buffer.from(await p.evaluate(async () => { const a = window.__played.at(-1); return [...new Uint8Array(a.buffer)]; }))); }
  await p.context().close();
}
assert.deepEqual(errs, []); await b.close(); console.log("neural OK");
