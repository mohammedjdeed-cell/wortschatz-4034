// Phone header, signed in: help, avatar and sync state never cover the title or the page's own buttons, and the tab bar is opaque.
// Starts its own dev server with a stand-in for src/cloud.js. Usage: node tests/header.mjs [screenshotDir]
import { createRequire } from "module";
import { createServer } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");
const OUT = process.argv[2];

const FAKE = `
let user = JSON.parse(localStorage.getItem("fake-user") || "null"), ready = false; const fns = new Set();
const known = { enabled: true, desktop: false, pushReady: false,
  get user() { return ready ? user : null; },
  async init() { await new Promise((r) => setTimeout(r, 150)); ready = true; },
  onUser(fn) { fns.add(fn); fn(user); }, async authReady() { return user; }, async redirectResult() {}, async idToken() { return ""; },
  async signInEmail(email) { user = { uid: email, email }; localStorage.setItem("fake-user", JSON.stringify(user)); fns.forEach((f) => f(user)); },
  async signOut() { user = null; localStorage.removeItem("fake-user"); fns.forEach((f) => f(null)); }, async pushForget() {},
  async progressTx() {},
  watchProgress(cb) { window.__remote = cb; }, async leaderboard() { return []; }, async readSentences() { return {}; }, async writeSentences() {} };
export const cloud = known;`;
const server = await createServer({ mode: "test", logLevel: "error", server: { port: 4198, hmr: false }, plugins: [{ name: "fake-cloud", enforce: "pre", load: (id) => (id.split("?")[0].endsWith("/src/cloud.js") ? FAKE : null) }] });
await server.listen(); const APP = server.resolvedUrls.local[0];
const VIEWS = ["heute", "themen", "thema/medizin", "atlas", "ueben", "karten", "quiz", "saetze", "patient", "woerter", "stand", "einstellungen"];
let fails = 0; const fail = (m) => { fails++; console.log("✗ " + m); };
const b = await chromium.launch();
await Promise.all(["de", "en", "ar"].map(async (ui) => {
  const p = await (await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: OUT ? 2 : 1, isMobile: true, hasTouch: true, colorScheme: "dark" })).newPage();
  p.on("pageerror", (e) => fail(`${ui}: ${e.message}`));
  await p.route("**/api/**", (r) => r.fulfill({ status: 503, body: "{}" })); await p.route(/wikipedia|wikimedia|fonts\.g/, (r) => r.abort());
  await p.addInitScript((l) => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", l); localStorage.setItem("wz-photos", "0"); localStorage.setItem("fake-user", JSON.stringify({ uid: "a", email: "a@example.org" })); }, ui);
  await p.goto(APP); await p.click('[data-start="400"]'); await p.waitForSelector("#sync:not([hidden])");
  for (const width of [320, 360, 412]) {
    await p.setViewportSize({ width, height: 780 });
    for (const v of VIEWS) {
      await p.evaluate((h) => { location.hash = h; }, v); await p.waitForTimeout(300);
      const hits = await p.evaluate(() => {
        scrollTo(0, 0);
        const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, n: e.id || e.getAttribute("class") || e.tagName }; };
        // line boxes are taller than the letters, hence the 4px
        const text = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = []; while (w.nextNode()) { const g = document.createRange(); g.selectNodeContents(w.currentNode); rs.push(...g.getClientRects()); } return rs.map((r) => ({ l: r.left, r: r.right, t: r.top + 4, b: r.bottom - 4, n: `${e.tagName} "${e.textContent.slice(0, 24)}"` })); };
        const seen = (e) => e.getClientRects().length;
        const bar = [...document.querySelectorAll("#sync, #helpBtn svg, #accountBtn")].filter(seen).map(box);
        const page = [...[...document.querySelectorAll("#main h1, #main .page-head p, #main .back")].filter(seen).flatMap(text), ...[...document.querySelectorAll("#main button, #main .btn, #main .icon-btn")].filter(seen).map(box)];
        const out = []; for (const x of bar) for (const y of page) if (x.l < y.r - 1 && y.l < x.r - 1 && x.t < y.b - 1 && y.t < x.b - 1) out.push(`${x.n} covers ${y.n} by ${Math.round(Math.min(x.b, y.b) - Math.max(x.t, y.t))}px`);
        const gear = document.querySelector("#main .page-head > .icon-btn"); if (gear && Math.abs(box(gear).t - box(document.getElementById("helpBtn")).t) > 1) out.push("settings button is not level with help");
        for (const x of bar) if (x.l < 0 || x.r > innerWidth) out.push(`${x.n} leaves the screen`);
        const bg = getComputedStyle(document.getElementById("dock")).backgroundColor; if (/rgba|\/|transparent/.test(bg)) out.push(`tab bar is see-through: ${bg}`);
        return out;
      });
      hits.forEach((h) => fail(`${ui} ${width}px #${v}: ${h}`));
      if (OUT && width === 412) await p.screenshot({ path: `${OUT}/${ui}-${v.replace("/", "-")}.png` });
    }
  }
  await p.click("#accountBtn"); if (!(await p.textContent("#sheetBody .sync")).trim()) fail(`${ui}: profile sheet does not name the sync state`);
  if (OUT) { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${ui}-konto.png` }); }
}));
await b.close(); await server.close();
console.log(fails ? `${fails} header problems` : "header OK"); process.exit(fails ? 1 : 0);
