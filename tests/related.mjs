// Synonyms and opposites: a tap opens a pop-up with the word, "Alle Details" opens its sheet; words outside the
// dictionary are looked up by the (mocked) AI once and can go into the card box. Usage: APP=http://localhost:4173/ node tests/related.mjs [screenshotDir]
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/"; const OUT = process.argv[2];
const REL = { syn: "schön, das Zeitalter (formal)", ant: "Klänge; siegen" };
const LOOK = {
  "das Zeitalter": { ok: true, w: "Zeitalter", art: "das", pos: "noun", e: "age, era", ar: "عصر", emoji: "⏳", pl: "die Zeitalter", de: "Wir leben im digitalen Zeitalter.", en: "We live in the digital age.", syn: "die Zeit", ant: "" },
  Klänge: { ok: true, w: "Klang", art: "der", pos: "noun", e: "sound", ar: "صوت", de: "Der Klang ist gut.", en: "The sound is good." },
};
const b = await chromium.launch();
for (const [name, opts] of [["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ["laptop", { viewport: { width: 1440, height: 900 }, colorScheme: "dark" }]]) {
  const p = await (await b.newContext({ ...opts, deviceScaleFactor: OUT ? 2 : 1 })).newPage();
  p.setDefaultTimeout(5000); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); const asked = []; let fail = true;
  await p.route("**/api/sentences", (r) => {
    const { mode, words = [] } = JSON.parse(r.request().postData() || "{}");
    if (mode === "words") {
      asked.push(words[0]);
      if (!LOOK[words[0]] && fail) return r.fulfill({ status: 429, body: "{}" });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: words.map((q) => ({ q, ...(LOOK[q] || { ok: false, w: "" }) })) }) });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: words.map((w) => ({ r: w.r, de: `Heute sehe ich ${w.w} im Krankenhaus.`, en: "I see it today.", ...REL })) }) });
  });
  await p.route(/wikipedia|wikimedia/, (r) => r.abort());
  await p.addInitScript(() => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); });
  await p.goto(APP); await p.click('[data-start="900"]');
  const open = (sel) => p.$eval(sel, (d) => d.open); const title = () => p.innerText("#popTitle");
  const shot = (x) => OUT && p.waitForTimeout(250).then(() => p.screenshot({ path: `${OUT}/${name}-${x}.png` }));

  // Heute: words in the details of a row
  const row = p.locator("#todayList .wrow").first(); await row.locator(".wmain").click();
  await row.locator(".relw").first().waitFor();
  assert.deepEqual(await row.locator(".relw").allInnerTexts(), ["schön", "das Zeitalter (formal)", "Klänge", "siegen"]);
  await shot("1-row");
  await row.locator(".relw").first().click();
  assert.equal(await title(), "schön", `${name}: schön, not schon`);
  assert.match(await p.innerText("#popBody"), /beautiful/); await p.locator("#popBody .sent").waitFor();
  await shot("2-popup");
  await p.keyboard.press("Escape"); assert.equal(await open("#pop"), false); assert.equal(await open("#sheet"), false);

  // full details, then on from the sheet and back
  await row.locator(".relw").first().click(); await p.click('[data-act="relMore"]');
  assert.equal(await open("#pop"), false); assert.match(await p.innerText("#sheetBody .word"), /schön/);
  assert.equal(await p.locator(".sheet-back").count(), 0);
  assert.ok(!(await p.locator("#sheetSent .relw").allInnerTexts()).includes("schön"), "a word is not its own synonym");
  await p.locator("#sheetSent .relw", { hasText: "Zeitalter" }).click(); await p.locator("#pop .gloss").waitFor();
  assert.match(await p.innerText("#popBody"), /age, era/); await shot("3-popup-over-sheet");
  await p.click('[data-act="relMore"]'); assert.match(await p.innerText("#sheetBody"), /Nicht unter den 4\.034 Wörtern/); await shot("4-found");
  await p.click(".sheet-back"); assert.match(await p.innerText("#sheetBody .word"), /schön/);
  // asked once only, then from this device; into the card box
  await p.locator("#sheetSent .relw", { hasText: "Zeitalter" }).click(); await p.click('[data-act="relMore"]');
  assert.equal(asked.filter((x) => x === "das Zeitalter").length, 1, "looked up once");
  await p.click('[data-act="learnFound"]'); assert.match(await p.innerText("#sheetBody"), /Im Karteikasten/);
  assert.equal(await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem("wz4034")).custom).map((c) => c.w).join()), "Zeitalter");
  await p.click(".sheet-back"); assert.match(await p.innerText("#sheetBody .word"), /schön/, "back after adding");
  await p.click('#sheet [data-act="closeSheet"]');

  // inflected form → dictionary word; failure → try again; unknown word
  await row.locator(".relw", { hasText: "Klänge" }).click(); await p.locator("#pop .gloss").waitFor(); assert.match(await title(), /der\s+Klang/);
  await p.click('[data-act="relClose"]');
  await row.locator(".relw", { hasText: "siegen" }).click(); await p.locator('[data-act="relRetry"]').waitFor(); assert.match(await p.innerText("#popBody"), /ausgelastet/);
  fail = false; await p.click('[data-act="relRetry"]'); await p.getByText("keinen Eintrag").waitFor();
  await p.mouse.click(5, 5); assert.equal(await open("#pop"), false, "tap outside closes");

  // flashcard: the pop-up neither flips nor grades the card
  await p.goto(APP + "#karten"); await p.click("#flipInner"); await p.locator(".face.back .relw").first().waitFor(); await p.waitForTimeout(600);
  const n = await p.innerText(".kcount"); await p.locator(".face.back .relw").first().click(); assert.equal(await open("#pop"), true);
  await p.keyboard.press("3"); await p.keyboard.press("ArrowRight"); assert.equal(await open("#pop"), true); await shot("5-card");
  await p.click('[data-act="relClose"]'); assert.equal(await p.innerText(".kcount"), n); assert.ok(await p.locator("#flip.flipped").count());
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways overflow");
  assert.deepEqual(errs, []); console.log(`${name}: pop-up, details, back, look-up, card OK`);
}
await b.close(); console.log("related OK");
