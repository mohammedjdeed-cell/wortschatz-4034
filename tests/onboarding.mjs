// Welcome (language choice) and guided tour appear once per learner: skip, close, choose or quit mid-tour all stick across reloads.
// Usage: APP=http://localhost:4173/ node tests/onboarding.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/";
const b = await chromium.launch();
const welcome = (p) => p.locator(".welcome").isVisible();
const tour = (p) => p.locator("#tourCard").isVisible();
async function fresh(seed) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.errs = errs;
  await p.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  await p.addInitScript(() => localStorage.setItem("wz-photos", "0"));
  if (seed) await p.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("wz4034", JSON.stringify(s)); } }, seed);
  await p.goto(APP); await p.waitForTimeout(900); return p;
}
const again = async (p) => { await p.reload(); await p.waitForTimeout(900); };

// 1. skip
let p = await fresh(); assert.ok(await welcome(p), "new learner sees welcome");
await p.click('[data-welcome="skip"]'); await again(p); assert.ok(!(await welcome(p)), "skip remembered");
// 2. close by Escape
p = await fresh(); await p.keyboard.press("Escape"); await p.waitForTimeout(200); await again(p); assert.ok(!(await welcome(p)), "closing the welcome remembered");
// 3. choose a language, leave mid-tour
p = await fresh(); await p.click('[data-welcome="ar"]'); await p.waitForTimeout(500); assert.ok(await tour(p), "tour starts");
await again(p); assert.ok(!(await welcome(p)) && !(await tour(p)), "quitting mid-tour remembered");
assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("wz4034")).lang), "ar", "language kept");
// 4. finish the tour via Skip tour
p = await fresh(); await p.click('[data-welcome="en"]'); await p.waitForTimeout(500); await p.click('#tourCard [data-tour="end"]'); await again(p);
assert.ok(!(await welcome(p)) && !(await tour(p)), "skip tour remembered");
// 5. lost device flag (cleared webview / new browser) but learner already has progress → no welcome
p = await fresh({ v: 2, start: 900, cursor: 910, learn: { 900: { b: 0, due: "2026-01-01", d: "2026-01-01" } }, onboarded: 1, lang: "en" });
assert.ok(!(await welcome(p)), "existing learner without local flag sees no welcome");
// 6. tour can still be replayed from settings
await p.goto(APP + "#einstellungen"); await p.waitForTimeout(400); await p.click('[data-act="tourStart"]'); await p.waitForTimeout(500);
assert.ok(await tour(p), "tour replay from settings");
assert.deepEqual(p.errs, []);
await b.close();
console.log("onboarding OK");
