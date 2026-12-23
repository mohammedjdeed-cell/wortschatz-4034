// The app language (German, English, Arabic): default, switching, mirroring, staying chosen, and its link to the translation language.
// Usage: APP=http://localhost:4173/ node tests/language.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/";
const b = await chromium.launch(); const errs = [];
const TABS = { de: ["Heute", "Themen", "Üben", "Wörter", "Fortschritt"], en: ["Today", "Topics", "Practice", "Words", "Progress"], ar: ["اليوم", "المواضيع", "التدريب", "الكلمات", "التقدّم"] };
const VIEWS = ["heute", "themen", "thema/medizin", "atlas/brust", "ueben", "karten", "quiz", "artikel", "saetze", "patient", "patient/bauch", "schreiben", "erklaer", "duell", "woerter", "stand", "einstellungen"];
async function open(opts, seed) {
  const p = await (await b.newContext(opts)).newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/api/**", (r) => r.fulfill({ status: 503, body: "{}" })); await p.route(/wikipedia|wikimedia/, (r) => r.abort());
  await p.addInitScript((s) => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-photos", "0"); if (s && !localStorage.getItem("wz4034")) localStorage.setItem("wz4034", JSON.stringify(s)); }, seed);
  await p.goto(APP); await p.waitForTimeout(300); return p;
}
const shows = async (p, l, why) => {
  assert.deepEqual((await p.locator("#dock a span").allTextContents()).map((t) => t.trim()), TABS[l], why);
  assert.deepEqual(await p.evaluate(() => [document.documentElement.lang, document.documentElement.dir || "ltr"]), [l, l === "ar" ? "rtl" : "ltr"], why);
};
const state = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem("wz4034")); return [s.ui, s.lang]; });
const laptop = { viewport: { width: 1280, height: 860 } }, phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const old = { v: 2, start: 900, cursor: 910, learn: { 900: { b: 0, due: "2026-01-01", d: "2026-01-01" } }, onboarded: 1 };

// 1. nothing chosen yet: the translation language decides
let p = await open(laptop, { ...old, lang: "en" }); await shows(p, "en", "English meanings, English app");
p = await open(laptop, { ...old, lang: "ar" }); await shows(p, "ar", "Arabic meanings, Arabic app");
// 2. switching in the sidebar: at once, and still there after a reload
await p.click('.langseg [data-ui="de"]'); await shows(p, "de", "switched to German"); assert.deepEqual(await state(p), ["de", "ar"], "German app keeps Arabic meanings");
await p.reload(); await p.waitForTimeout(300); await shows(p, "de", "kept after a reload");
await p.click('.langseg [data-ui="en"]'); await shows(p, "en", "switched to English"); assert.deepEqual(await state(p), ["en", "en"]);
// 3. changing only the translation leaves the app language alone
await p.goto(APP + "#einstellungen"); await p.click('#main [data-lang="ar"]'); await shows(p, "en", "translation changed only"); assert.deepEqual(await state(p), ["en", "ar"]);
// 4. phone: the switch in the account sheet; the open sheet changes too
p = await open(phone, { ...old, lang: "en" }); await p.click("#accountBtn"); await p.click('dialog[open] [data-ui="ar"]'); await shows(p, "ar", "phone switch");
assert.match(await p.textContent("dialog[open]"), /لغة التطبيق/); await p.keyboard.press("Escape");
// 5. every screen in every language: no sideways scrolling, German words left to right
for (const l of ["en", "ar", "de"]) {
  p = await open(phone, { ...old, ui: l, lang: l === "ar" ? "ar" : "en" });
  for (const v of VIEWS) {
    await p.goto(APP + "#" + v); await p.waitForTimeout(150);
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${l} ${v} scrolls sideways`);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#main .word, #main .de")].filter((e) => getComputedStyle(e).direction !== "ltr").length), 0, `${l} ${v}: German text mirrored`);
    if (l !== "de") assert.doesNotMatch(await p.evaluate(() => document.querySelector("#main h1")?.textContent || ""), /Heute|Themen|Üben|Wörter|Fortschritt|Einstellungen/, `${l} ${v}: German title`);
  }
}
assert.deepEqual(errs, []);
await b.close(); console.log("language OK");
