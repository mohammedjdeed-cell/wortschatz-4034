// FSP Begriffe-Atlas: regions filter, four steps with speech, "Gelernt" persists, quiz marks learned, add to card box.
// Usage: APP=http://localhost:4173/ node tests/atlas.mjs [outDir for screenshots]
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/"; const OUT = process.argv[2];
const b = await chromium.launch();
for (const [name, opts] of [["phone", { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }], ["laptop", { viewport: { width: 1440, height: 900 } }]]) {
  const page = await (await b.newContext(opts)).newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  await page.addInitScript(() => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); window.__s = []; speechSynthesis.getVoices = () => [{ name: "Test", lang: "de-DE", voiceURI: "Test", localService: true }]; speechSynthesis.speak = (u) => window.__s.push(u.text); });
  await page.goto(APP); await page.click('[data-start="900"]');
  await page.goto(APP + "#themen"); await page.click('a[href="#atlas"]'); await page.waitForTimeout(200);
  assert.equal(await page.$$eval(".atcard", (x) => x.length), 65, "all terms");
  if (OUT) await page.screenshot({ path: `${OUT}/${name}-atlas.png` });
  await page.click('a[href="#atlas/bauch"]'); await page.waitForTimeout(150);
  assert.equal(await page.$$eval(".atcard", (x) => x.length), 10, "region filter");
  const first = page.locator(".atcard").first();
  assert.equal(await first.locator(".atstep").count(), 4, "four steps");
  await first.locator(".at-brief [data-say]").click(); assert.match(await page.evaluate(() => window.__s.at(-1)), /Nausea/);
  await first.locator(".check").click(); await page.waitForTimeout(100);
  await page.reload(); await page.waitForTimeout(200);
  assert.equal(await page.$$eval(".atcard.done", (x) => x.length), 1, "Gelernt persists");
  await page.click('[data-atl-filter="open"]'); assert.equal(await page.$$eval(".atcard", (x) => x.length), 9, "open filter");
  await page.click('[data-atl-box="t24"]'); assert.ok(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem("wz4034")).custom).some((c) => c.w === "Emesis")), "added to box");
  // infographic: numbered labels, legend, "Wo ist …?"
  await page.goto(APP + "#atlas/brust"); await page.waitForTimeout(200);
  assert.equal(await page.$$eval(".atdot", (x) => x.length), 8, "8 labels on Herz & Lunge");
  await page.click('[data-atl-dot="0"]'); assert.match(await page.evaluate(() => window.__s.at(-1)), /Herz/);
  assert.equal(await page.$$eval(".atlegend li.on", (x) => x.length), 1, "legend highlight");
  if (OUT) await page.screenshot({ path: `${OUT}/${name}-atlas-fig.png` });
  await page.click('[data-atl-figquiz="1"]');
  for (let k = 0; k < 8; k++) { const want = await page.evaluate(() => window.__s.at(-1)); const idx = await page.evaluate((w) => ["das Herz","die rechte Lunge","die linke Lunge","die Aorta","die Luftröhre","das Schlüsselbein","die Rippen","das Brustbein"].indexOf(w), want); await page.click(`[data-atl-dot="${idx}"]`); }
  assert.match(await page.textContent(".atask"), /8 von 8/, "where-is quiz");
  await page.goto(APP + "#atlas/quiz"); await page.waitForTimeout(150);
  for (let i = 0; i < 10; i++) {
    assert.equal(await page.$$eval("[data-atl-opt]", (x) => x.length), 4, "4 options");
    if (OUT && i === 0) await page.screenshot({ path: `${OUT}/${name}-atlas-quiz.png` });
    await page.click('[data-atl-opt="0"]'); await page.click("[data-atl-next]");
  }
  assert.match(await page.textContent(".result .score"), /von 10 richtig/);
  assert.deepEqual(errs, []); console.log(`${name}: atlas OK`);
}
await b.close(); console.log("atlas OK");
