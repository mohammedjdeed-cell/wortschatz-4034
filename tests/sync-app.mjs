// Two devices, one account, in the real app: src/cloud.js is replaced by a small stand-in whose "cloud" lives in this script.
// Starts its own dev server. Usage: node tests/sync-app.mjs
import { createRequire } from "module";
import assert from "node:assert/strict";
import { createServer } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const FAKE = `
let user = JSON.parse(localStorage.getItem("fake-user") || "null"), ready = false; const fns = new Set();
const known = { enabled: true, desktop: false, pushReady: false,
  get user() { return ready ? user : null; },
  async init() { await new Promise((r) => setTimeout(r, 150)); ready = true; },
  onUser(fn) { fns.add(fn); fn(user); }, async authReady() { return user; }, async redirectResult() {}, async idToken() { return ""; },
  async signInEmail(email) { user = { uid: email, email }; localStorage.setItem("fake-user", JSON.stringify(user)); fns.forEach((f) => f(user)); },
  async signOut() { user = null; localStorage.removeItem("fake-user"); fns.forEach((f) => f(null)); }, async pushForget() {},
  async progressTx(uid, fn) { for (;;) { const cur = await window.cloudGet(uid); const next = fn(cur); if (!next || await window.cloudSet(uid, cur, JSON.parse(JSON.stringify(next)))) return; } },
  watchProgress(cb) { window.__remote = cb; }, async leaderboard() { return []; }, async readSentences() { return {}; }, async writeSentences() {} };
export const cloud = known;`;
const server = await createServer({ mode: "test", logLevel: "error", server: { port: 4199, hmr: false }, plugins: [{ name: "fake-cloud", enforce: "pre", load: (id) => (id.split("?")[0].endsWith("/src/cloud.js") ? FAKE : null) }] });
await server.listen(); const APP = server.resolvedUrls.local[0];

const docs = {}; const pages = new Set();
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv"); };
const state = (n, date, o = {}) => ({ v: 2, start: 1, cursor: n + 1, goal: 10, known: {}, learn: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { b: 2, due: day(3), d: date, lap: 1 }])), today: { date, ranks: [1, 2, 3] }, hist: {}, streak: { n: 1, last: date }, xp: n, updated: Date.now() - 36e5, lang: "en", custom: {}, nextCustom: 100001, path: { mode: "freq", theme: "" }, themes: {}, used: {}, pats: {}, atlas: {}, onboarded: 1, ...o });
const n = (S) => Object.keys(S.learn).length;
const b = await chromium.launch(); const errs = [];
async function device(local, uid) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } }); const p = await ctx.newPage(); pages.add(p);
  p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" })); await p.route(/wikipedia|fonts\.g/, (r) => r.abort());
  await p.exposeFunction("cloudGet", (id) => docs[id] || null);
  await p.exposeFunction("cloudSet", (id, seen, next) => {
    if ((docs[id]?.rev || 0) !== (seen?.rev || 0)) return false; // someone else wrote meanwhile: the transaction runs again
    docs[id] = next; pages.forEach((q) => q.evaluate((d) => window.__remote?.(d), next).catch(() => {})); return true;
  });
  await p.addInitScript(([s, u]) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); if (s) localStorage.setItem("wz4034", JSON.stringify(s)); if (u) localStorage.setItem("fake-user", JSON.stringify({ uid: u, email: u })); }, [local, uid]);
  await p.goto(APP); await p.waitForTimeout(500); return p;
}
const local = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("wz4034")));
const signIn = async (p, mail) => { await p.click("#accountBtn"); await p.fill("[name=email]", mail); await p.fill("[name=pw]", "secret1"); await p.click("#authForm [type=submit]"); };
const settled = async (check, what) => { for (let i = 0; i < 40; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 150)); } assert.fail(what); };

try {
  // 1. A phone with an old copy, already signed in, is opened on a new day
  docs["a@x.de"] = state(200, day(-1));
  const phone = await device(state(50, day(-1), { updated: Date.now() - 864e5 }), "a@x.de");
  await settled(() => n(docs["a@x.de"]) === 210, "200 cards + 10 new words in the cloud");
  let S = await local(phone); assert.equal(n(S), 210); assert.equal(S.today.ranks.length, 10); assert.ok(S.today.ranks.every((r) => r > 200), "new words continue after the laptop's");

  // 2. Second device follows live, and both keep each other's answers
  const laptop = await device(null, "a@x.de"); assert.equal(n(await local(laptop)), 210); assert.equal((await local(laptop)).today.ranks.length, 10, "the day is not filled twice");
  const grade = async (p) => { await p.evaluate(() => (location.hash = "karten")); await p.click('[data-act="flip"]'); await p.click('[data-grade="4"]'); };
  await Promise.all([grade(phone), laptop.evaluate(() => (location.hash = "woerter")).then(() => laptop.fill("#q", "#3000")).then(() => laptop.click('[data-open="3000"]')).then(() => laptop.click('[data-act="learn"]'))]);
  const both = (x) => !!x.learn[3000] && Object.values(x.learn).some((L) => L.f);
  await settled(async () => both(docs["a@x.de"]) && both(await local(phone)) && both(await local(laptop)), "both changes on both devices");

  // 3. Used without an account first, then signed in, restarted, one card answered
  docs["b@x.de"] = state(200, day(-1));
  const fresh = await device(null); await fresh.click('[data-start="900"]'); await signIn(fresh, "b@x.de");
  await settled(() => n(docs["b@x.de"]) >= 210, "local words are added to the account");
  await fresh.reload(); await fresh.waitForTimeout(600); await grade(fresh); await fresh.waitForTimeout(1300);
  assert.ok(n(docs["b@x.de"]) >= 210 && n(await local(fresh)) >= 210); assert.equal(docs["b@x.de"].start, 1, "the account's level stays");

  // 4. Sign out right after an answer
  const before = Object.values(docs["b@x.de"].learn).filter((L) => L.f).length; await grade(fresh);
  await fresh.click("#accountBtn"); await fresh.click('[data-act="signout"]'); await settled(async () => !(await local(fresh)).start, "signed out");
  assert.equal(Object.values(docs["b@x.de"].learn).filter((L) => L.f).length, before + 1, "the last answer is saved");
  assert.deepEqual(errs, []);
  console.log("sync-app OK");
} finally { await b.close(); await server.close(); }
