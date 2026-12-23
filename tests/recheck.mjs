// "Kenne ich" is checked once on a later day; the FSP score counts only what was checked or practised; level labels.
// Usage: APP=http://localhost:4173/ node tests/recheck.mjs [outDir for screenshots]
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/"; const OUT = process.argv[2];
const b = await chromium.launch();
for (const [name, opts] of [["phone", { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }], ["laptop", { viewport: { width: 1440, height: 900 } }]]) {
  const page = await (await b.newContext(opts)).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  await page.addInitScript(() => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); });
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("wz4034")));
  const patch = async (fn, arg) => { await page.evaluate(([src, x]) => { const s = JSON.parse(localStorage.getItem("wz4034")); new Function("s", "x", `(${src})(s, x)`)(s, x); localStorage.setItem("wz4034", JSON.stringify(s)); }, [fn.toString(), arg]); await page.reload(); await page.waitForTimeout(200); };
  await page.goto(APP); await page.click('[data-start="1600"]');
  const first = await page.$$eval("#todayList .wrow", (x) => x.map((e) => Number(e.dataset.r)));
  await page.click(`.wrow[data-r="${first[0]}"] .check`);
  assert.equal(await page.$('.steps a[href="#pruefen"]'), null, `${name}: no check on the day of the tick`);
  // Jahr, Zeit, Mensch, Kind, Tag … known since an earlier day, plus one small word (weil/ob are conjunctions)
  const known = [51, 22]; // das Jahr (typed), dass (meaning)
  await patch((s, x) => { s.known = Object.fromEntries(x.map((r) => [r, 1])); }, known);
  assert.match(await page.textContent('.steps a[href="#pruefen"]'), /2 bekannte Wörter/, `${name}: plan step`);
  await page.goto(APP + "#pruefen");
  for (let i = 0; i < 2; i++) {
    await page.waitForSelector("#chkIn:enabled, .opt:enabled");
    if (OUT) await page.screenshot({ path: `${OUT}/${name}-check-${i}.png` });
    if (await page.$("#chkIn")) { await page.fill("#chkIn", "das Jahr"); await page.press("#chkIn", "Enter"); await page.click('[data-chk="ok"]'); }
    else { // a wrong meaning sends the word back to the cards
      const n = await page.$$eval(".opt", (x) => x.length); assert.equal(n, 4, `${name}: 4 options`);
      const wrong = await page.$$eval(".opt .gloss", (x) => x.findIndex((e) => e.textContent !== "that")); await page.click(`.opt >> nth=${wrong}`);
      if (OUT) await page.screenshot({ path: `${OUT}/${name}-check-wrong.png` });
      await page.click('[data-chk="learn"]');
    }
  }
  assert.match(await page.textContent(".result"), /1 von 2 richtig/);
  let s = await state();
  assert.equal(s.known[51], 2, `${name}: confirmed`); assert.ok(!s.known[22] && s.learn[22], `${name}: back in the box`);
  // "Kannte ich doch": stays known but unconfirmed and is not asked again today
  await patch((s) => { s.known = { 103: 1 }; s.today.chk = []; });
  await page.goto(APP + "#pruefen"); await page.click('[data-chk="skip"]'); await page.click('[data-chk="later"]');
  s = await state(); assert.equal(s.known[103], 1); assert.deepEqual(s.today.chk, [103]);
  assert.equal(await page.$('[data-chk="more"]'), null, `${name}: nothing left today`);

  // FSP score: ticks and a single "Leicht" don't count; confirmed words, quiz answers do
  const score = async () => { await page.goto(APP + "#stand"); await page.waitForTimeout(150); return page.$$eval(".readylist .mono", (x) => x.map((e) => parseInt(e.textContent))); };
  const ids = Array.from({ length: 300 }, (_, i) => 200001 + i);
  const card = (n) => ({ b: 4, due: "2099-01-01", d: "2026-01-01", f: { s: 8, d: 5, st: 2, n, l: 0, t: 1, due: 4e12, ls: 0 } });
  await patch((s, x) => { s.known = Object.fromEntries(x.map((r) => [r, 1])); s.atlas = Object.fromEntries(Array.from({ length: 65 }, (_, i) => ["t" + (i + 1), 1])); }, ids);
  assert.deepEqual(await score(), [0, 0, 0, 0], `${name}: ticks alone give nothing`);
  await patch((s, x) => { s.known = {}; s.learn = Object.fromEntries(x[0].map((r) => [r, x[1]])); }, [ids, card(1)]);
  assert.deepEqual((await score()).slice(0, 3), [0, 0, 0], `${name}: one "Leicht" is not enough`);
  await patch((s, x) => { s.learn = Object.fromEntries(x[0].map((r) => [r, x[1]])); s.atlas = { t1: 2 }; }, [ids, card(2)]);
  let r = await score(); assert.ok(r[0] > 20 && r[0] <= 35 && r[3] === 2, `${name}: words count up to 35 % (${r})`);
  await patch((s) => { s.sim = { 1: { c: "x", t: "sicher", d: "knapp" }, 2: { c: "x", t: "sicher" }, 3: { c: "x", t: "sicher" } }; });
  const r2 = await score(); assert.equal(r2[0] - r[0], 50, `${name}: three good talks = 50 %`); assert.ok(r2[1] > r[1] && r2[2] === r[2]);
  if (OUT) await page.screenshot({ path: `${OUT}/${name}-ready.png`, fullPage: true });

  // levels: the word bands follow the research, the learner's own level stays what they chose
  await page.goto(APP + "#thema/zeit"); await page.waitForTimeout(150);
  assert.match(await page.textContent(".curband h2"), /1001–2000\s*Wortschatz etwa A2\s*Dein Startpunkt/);
  assert.ok(!(await page.textContent("#main")).includes("C1"));
  if (OUT) await page.screenshot({ path: `${OUT}/${name}-theme.png` });
  await page.goto(APP + "#themen"); await page.waitForTimeout(150);
  assert.match(await page.textContent("#main"), /Niveau B2/); assert.match(await page.textContent("#main"), /Alltag in Deutschland/);
  if (OUT) await page.screenshot({ path: `${OUT}/${name}-themen.png`, fullPage: true });
  assert.deepEqual(errs, []); console.log(`${name}: checks, score and levels OK`);
}
await b.close();
console.log("recheck OK");
