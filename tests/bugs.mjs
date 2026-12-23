// Regressions from the December 2026 bug check. Usage: APP=http://localhost:4173/ node tests/bugs.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/";
const b = await chromium.launch();
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv"); };
const ids = (n, from = 900) => Array.from({ length: n }, (_, i) => from + i);
const base = (o = {}) => ({ v: 2, start: 900, cursor: 920, goal: 10, known: {}, learn: Object.fromEntries(ids(20).map((r) => [r, { b: 0, due: day(), d: day() }])), today: { date: day(), ranks: ids(10) }, hist: {}, streak: { n: 1, last: day() }, xp: 1, updated: 1, lang: "en", custom: {}, nextCustom: 100001, path: { mode: "freq", theme: "" }, themes: {}, onboarded: 1, ...o });
async function check(name, state, fn, { errors = 0, clock = false } = {}) {
  const page = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  page.ai = () => ({ status: 503, body: "{}" }); page.calls = 0;
  await page.route("**/api/sentences", (r) => { page.calls++; r.fulfill({ contentType: "application/json", ...page.ai() }); }); await page.route(/wikipedia|fonts\.g/, (r) => r.abort());
  await page.addInitScript((s) => { if (!localStorage.getItem("wz4034")) { localStorage.setItem("wz4034", JSON.stringify(s)); localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); } }, state);
  if (clock) await page.clock.install();
  page.open = async (h) => { if (page.url() === "about:blank") await page.goto(APP + "#" + h); else await page.evaluate((x) => (location.hash = x), h); await page.waitForTimeout(250); };
  page.saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("wz4034")));
  try { await fn(page); assert.equal(errs.length, errors, errs.join(" | ")); console.log(`✓ ${name}`); } catch (e) { console.log(`✗ ${name}: ${e.message}`); process.exitCode = 1; }
  await page.context().close();
}
const words = { custom: { 100001: { w: "Testwort", art: "das", pos: "noun", e: "test" }, 100002: { w: "Zweitwort", art: "das", pos: "noun", e: "second" } }, nextCustom: 100003 };
await Promise.all([
  check("own theme opens after one of its words is deleted", base({ ...words, themes: { u1: { name: "Mein Thema", emoji: "x", desc: "", units: [{ title: "A", ids: [100001, 100002, 900] }, { title: "B", ids: [100099, 901] }] } } }), async (p) => {
    await p.open("woerter"); await p.click('[data-wview="mine"]'); await p.click('[data-open="100001"]'); await p.click('[data-act="delCustom"]');
    await p.open("thema/u1"); assert.equal(await p.innerText("main h1"), "Mein Thema"); assert.match(await p.innerText(".units"), /Zweitwort/);
  }),
  check("Erklär's! goes on after leaving, and can be ended", base(), async (p) => {
    await p.open("erklaer"); await p.click('[data-act="exStart"]'); await p.click('[data-act="exGo"]'); await p.waitForTimeout(1300);
    await p.open("heute"); await p.open("erklaer"); const t = Number(await p.innerText("#exTimer")); await p.waitForTimeout(2300);
    const left = Number(await p.innerText("#exTimer")); assert.ok(t - left >= 2 && t - left <= 3, `one second per second (${t} → ${left})`);
    await p.click('[data-act="exSetup"]'); assert.ok(await p.$("#exSrc"));
  }),
  check("Enter on a focused control in Karteikarten", base(), async (p) => {
    await p.open("karten"); await p.focus('[data-dir="en"]'); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    assert.equal(await p.getAttribute('[data-dir="en"]', "aria-pressed"), "true"); assert.equal(await p.$(".flipped"), null);
    await p.focus("#flipInner"); await p.keyboard.press("Space"); assert.ok(await p.$(".flipped"));
    assert.match(await p.innerText('[data-grade="1"]'), /gleich/); await p.keyboard.press("3"); await p.focus(".kbar .exit"); await p.keyboard.press("Enter"); await p.waitForTimeout(200); assert.match(p.url(), /#ueben$/);
  }),
  check("sentences load by themselves after \"too many requests\"", base(), async (p) => {
    p.ai = () => (p.calls === 1 ? { status: 429, body: "{}" } : { status: 200, body: JSON.stringify({ items: ids(10).map((r) => ({ r, de: "Das ist ein Satz.", en: "x" })) }) });
    await p.open("heute"); await p.waitForTimeout(300); assert.match(await p.innerText("#aiNote"), /zu viele Anfragen/);
    await p.clock.runFor(61_000); await p.waitForTimeout(300); assert.ok(p.calls >= 2); assert.equal(await p.innerText("#aiNote"), ""); assert.match(await p.textContent("#todayList"), /Das ist ein Satz/);
  }, { clock: true }),
  check("today's plan can be completed", base({ learn: Object.fromEntries(ids(10).map((r) => [r, { b: 2, due: day(3), d: day(), lap: Date.now() }])) }), async (p) => {
    await p.open("heute"); assert.equal(await p.locator(".steps li.done").count(), 2);
    await p.open("quiz"); for (let i = 0; i < 200 && !(await p.$(".result")); i++) { const o = await p.$(".opt:not([disabled])"); if (o) await o.click().catch(() => {}); await p.waitForTimeout(200); }
    await p.open("heute"); assert.equal(await p.locator(".steps li.done").count(), 3); assert.match(await p.innerText(".plan"), /Plan für heute geschafft/);
  }),
  check("der/die/das starts a new round after a finished one", base(), async (p) => {
    await p.open("artikel"); for (let i = 0; i < 400 && !(await p.$(".result")); i++) { const o = await p.$(".artbtn:not([disabled])"); if (o) await o.click().catch(() => {}); await p.waitForTimeout(150); }
    assert.ok(await p.$(".result")); await p.open("heute"); await p.open("artikel"); assert.match(await p.innerText(".deckbar"), /1\/20/);
  }),
  check("a stray % in the address", base(), async (p) => { await p.open("heute%"); assert.equal(await p.innerText("main h1"), "Heute"); }),
  check("a damaged backup is refused and changes nothing", base(), async (p) => {
    await p.open("einstellungen"); const before = await p.saved();
    for (const x of ['{"v":2,"learn":null,"start":1}', '{"v":2,"learn":{"5":null}}', '{"v":2,"today":{}}', "[]", "nope"]) { await p.setInputFiles("#importFile", { name: "a.json", mimeType: "application/json", buffer: Buffer.from(x) }); await p.waitForTimeout(80); assert.match(await p.innerText("#toast"), /keine gültige/); }
    assert.deepEqual(await p.saved(), before);
    await p.setInputFiles("#importFile", { name: "a.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...before, xp: 77 })) }); await p.waitForTimeout(150); assert.equal((await p.saved()).xp, 77, "a good one works");
  }),
  check("damaged local data doesn't leave a blank page", { ...base(), learn: null, today: null }, async (p) => { await p.open("heute"); assert.equal(await p.innerText("main h1"), "Heute"); }),
  check("undoing \"Kenne ich\" keeps the review history", base({ learn: { 900: { b: 5, due: day(20), d: day(-60), lap: 1, f: { s: 30, d: 5, st: 2, n: 9, l: 0, t: 1, due: 2, ls: 0 } } } }), async (p) => {
    await p.open("heute"); await p.click('.wrow[data-r="900"] .check'); assert.ok((await p.saved()).known[900]); await p.click('.wrow[data-r="900"] .check'); const S = await p.saved(); assert.equal(S.learn[900].f.s, 30); assert.ok(!S.known[900]);
  }),
  check("dictionary scrolling adds words without rebuilding the list", base(), async (p) => {
    await p.open("woerter"); await p.evaluate(() => (document.querySelector(".dlist li").dataset.first = "1"));
    for (let i = 0; i < 60 && (await p.$("#moreList")); i++) { await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(80); }
    const r = await p.evaluate(() => { const x = [...document.querySelectorAll(".dlist [data-open]")].map((e) => e.dataset.open); return { n: x.length, uniq: new Set(x).size, first: !!document.querySelector("[data-first]") }; });
    assert.ok(r.n > 4200 && r.n === r.uniq && r.first, JSON.stringify(r));
    await p.fill("#q", "Aids"); await p.waitForTimeout(100); assert.match(await p.innerText(".dlist"), /das\s+Aids/);
  }),
  check("sentence messages leave the install hint alone", base(), async (p) => {
    await p.open("woerter"); await p.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => {}; dispatchEvent(e); }); p.ai = () => ({ status: 401, body: "{}" });
    await p.open("heute"); await p.click('[data-act="more"]'); await p.waitForTimeout(300); assert.ok(await p.$(".installnote")); assert.match(await p.innerText("#aiNote"), /Melde dich an/);
  }),
]);
await b.close();
console.log(process.exitCode ? "bugs FAILED" : "bugs OK");
