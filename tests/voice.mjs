// Voice choice: the most natural German voice is used by default, and the picker in Fortschritt switches it.
// Usage: APP=http://localhost:4173/ node tests/voice.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/";
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
await page.addInitScript(() => {
  localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0");
  const V = (name, lang, local = true) => ({ name, lang, voiceURI: name, localService: local, default: false });
  const list = [V("Microsoft Hedda - German (Germany)", "de-DE"), V("eSpeak German", "de"), V("Microsoft Katja Online (Natural) - German (Germany)", "de-DE", false), V("Google Deutsch", "de-DE", false), V("Microsoft Jan Online (Natural) - German (Austria)", "de-AT", false), V("Google US English", "en-US", false)];
  window.__spoken = []; window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  speechSynthesis.getVoices = () => list;
  speechSynthesis.speak = (u) => window.__spoken.push(`${u.voice?.name}|${u.text}|${u.lang}`);
});
await page.goto(APP); await page.click('[data-start="900"]');
await page.click(".wrow [data-say]");
let last = await page.evaluate(() => window.__spoken.at(-1));
assert.match(last, /^Microsoft Katja Online \(Natural\)/, "best voice by default: " + last);
await page.goto(APP + "#einstellungen"); await page.waitForTimeout(200);
const opts = await page.$$eval("#voiceSel optgroup:last-of-type option", (x) => x.map((o) => o.textContent));
console.log("picker:", opts.join(" | "));
assert.equal(opts.length, 5, "only German voices"); assert.ok(opts[0].startsWith("★ Microsoft Katja") && opts.at(-1).includes("eSpeak"));
const pick = (pg, label) => pg.$eval("#voiceSel", (el, l) => { el.value = [...el.options].find((o) => o.textContent.includes(l)).value; el.dispatchEvent(new Event("change", { bubbles: true })); }, label);
await pick(page, "Google Deutsch");
assert.match(await page.evaluate(() => window.__spoken.at(-1)), /^Google Deutsch\|Guten Tag/, "sample with the picked voice");
await page.goto(APP + "#heute"); await page.click(".wrow [data-say]");
assert.match(await page.evaluate(() => window.__spoken.at(-1)), /^Google Deutsch\|/, "choice persists");
assert.deepEqual(errs, []);

// A browser that behaves like Edge: local voices first, online voices later, voices that fail, voices that share a voiceURI.
async function fake({ list, late = [], delay = 0, broken = "", silent = "", saved = "" }) {
  const pg = await (await b.newContext({ serviceWorkers: "block" })).newPage(); pg.on("pageerror", (e) => errs.push(e.message));
  await pg.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  await pg.addInitScript(({ list, late, delay, broken, silent, saved }) => {
    localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); if (saved && !localStorage.getItem("wz-voice")) localStorage.setItem("wz-voice", saved);
    const V = ([name, lang, uri]) => ({ name, lang, voiceURI: uri || name, localService: !/Online|Google/.test(name) });
    let now = list.map(V); const later = [...list, ...late].map(V); window.__spoken = []; let changed;
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    speechSynthesis.getVoices = () => now; speechSynthesis.cancel = () => {};
    speechSynthesis.addEventListener = (_, fn) => { changed = fn; };
    window.__arrive = () => { now = later; changed(); };
    speechSynthesis.speak = (u) => { const n = u.voice?.name || "default"; window.__spoken.push(`${n}|${u.lang}`);
      if (silent && n.includes(silent)) return;
      setTimeout(() => { if (broken && n.includes(broken)) u.onerror?.({ error: "synthesis-failed" }); else { u.onstart?.(); u.onend?.(); } }, 5); };
    if (delay) document.addEventListener("click", () => setTimeout(window.__arrive, delay), { once: true, capture: true });
  }, { list, late, delay, broken, silent, saved });
  await pg.goto(APP + "#einstellungen"); if (await pg.locator('[data-start="900"]').isVisible()) { await pg.click('[data-start="900"]'); await pg.goto(APP + "#einstellungen"); }
  await pg.waitForSelector("#voiceRow"); return pg;
}
const HEDDA = ["Microsoft Hedda - German (Germany)", "de-DE"], KATJA = ["Microsoft Katja Online (Natural) - German (Germany)", "de-DE"], SERA = ["Microsoft Seraphina Online (Natural) - German (Germany)", "de-DE"];
const heard = (pg) => pg.evaluate(() => window.__spoken);
const label = (pg) => pg.$eval("#voiceSel", (x) => x.selectedOptions[0].textContent);
{ // saved natural voice arrives late: the picker says so, then refreshes by itself
  const pg = await fake({ list: [HEDDA], late: [KATJA, SERA], saved: SERA[0] });
  assert.match(await label(pg), /Seraphina.*nicht verfügbar/, "missing choice is shown, not replaced silently");
  await pg.evaluate(() => window.__arrive()); assert.match(await label(pg), /^★ Microsoft Seraphina/, "picker refreshes"); assert.equal(await pg.locator("#voiceSel optgroup:last-of-type option").count(), 3);
  await pg.click('[data-act="voiceTest"]'); assert.match((await heard(pg)).at(-1), /Seraphina/); await pg.context().close();
}
{ // the first word waits for the list instead of using the robotic voice
  const pg = await fake({ list: [HEDDA], late: [KATJA, SERA], saved: SERA[0] });
  await pg.evaluate(() => { window.__spoken.length = 0; setTimeout(window.__arrive, 300); }); await pg.click('[data-act="voiceTest"]'); await pg.waitForFunction(() => window.__spoken.length);
  assert.match((await heard(pg))[0], /Seraphina/, "waits for the picked voice"); await pg.context().close();
}
for (const how of ["broken", "silent"]) { // online voice fails or never starts: say it and speak with a local one, keep the choice
  const pg = await fake({ list: [HEDDA, KATJA, SERA], saved: SERA[0], [how]: "Seraphina" });
  await pg.click('[data-act="voiceTest"]'); await pg.waitForFunction(() => /Hedda/.test(window.__spoken.at(-1)), null, { timeout: 9000 });
  assert.match(await pg.textContent("#toast"), /Seraphina.*antwortet nicht/); assert.match(await label(pg), /Seraphina/, how + ": choice kept"); await pg.context().close();
}
{ // two voices with one voiceURI: the second can be picked
  const pg = await fake({ list: [["Deutsch A", "de-DE", "same"], ["Deutsch B", "de-DE", "same"]] });
  await pick(pg, "Deutsch B"); await pg.waitForFunction(() => window.__spoken.length); assert.match((await heard(pg)).at(-1), /^Deutsch B/);
  assert.match(await label(pg), /Deutsch B/); await pg.context().close();
}
{ // Edge 150: nameless entries are left out
  const pg = await fake({ list: [HEDDA, ["Microsoft undefined Online (Natural) - undefined", "de-DE"]] });
  assert.equal(await pg.locator("#voiceSel optgroup:last-of-type option").count(), 1); assert.doesNotMatch(await pg.textContent("#voiceRow"), /undefined/); await pg.context().close();
}
assert.deepEqual(errs, []);
await b.close();
console.log("voice OK");
