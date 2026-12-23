// Layout regressions: no screen scrolls sideways, cards keep sane heights (phone, laptop, wide desktop).
// Usage: APP=http://localhost:4173/ node tests/layout.mjs
import { createRequire } from "module";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/";
const VIEWS = ["heute", "themen", "thema/medizin", "thema/fsp-arzt", "thema/alltag-de", "pruefen", "atlas", "atlas/brust", "ueben", "karten", "quiz", "saetze", "patient", "patient/bauch", "woerter", "stand", "einstellungen"];
let fails = 0; const fail = (m) => { fails++; console.log("✗ " + m); };
const b = await chromium.launch();
for (const [name, opts] of [["phone", { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }], ["laptop", { viewport: { width: 1440, height: 900 } }], ["wide", { viewport: { width: 1920, height: 1000 } }]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.route("**/api/sentences", (r) => r.fulfill({ status: 503, body: "{}" }));
  await p.route(/wikipedia|wikimedia/, (r) => r.abort());
  await p.addInitScript(() => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); });
  await p.goto(APP); await p.click('[data-start="400"]');
  for (const v of VIEWS) {
    await p.goto(APP + "#" + v); await p.waitForTimeout(200);
    const r = await p.evaluate(() => {
      const over = document.documentElement.scrollWidth - innerWidth;
      const wide = [...document.querySelectorAll("#main *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && getComputedStyle(e).position !== "fixed" && !(() => { for (let a = e.parentElement; a && a.id !== "main"; a = a.parentElement) { const o = getComputedStyle(a); if (o.overflowX !== "visible" || o.textOverflow === "ellipsis") return true; } return false; })(); }).slice(0, 3).map((e) => e.className || e.tagName);
      const tall = [...document.querySelectorAll(".level,.mode,.stat,.btn,.opt")].filter((e) => e.offsetHeight > 180).map((e) => e.className);
      const heat = document.querySelector(".heat"); const heatOk = !heat || heat.scrollLeft + heat.clientWidth >= heat.scrollWidth - 2;
      return { over, wide, tall, heatOk };
    });
    if (r.over > 1 || r.wide.length) fail(`${name} #${v}: sideways overflow ${r.over}px ${r.wide.join(" | ")}`);
    if (!r.heatOk) fail(`${name} #${v}: activity grid does not show the current week`);
    if (r.tall.length) fail(`${name} #${v}: stretched elements ${[...new Set(r.tall)].join(", ")}`);
  }
  console.log(`  ${name}: ${VIEWS.length} views checked`);
}
await b.close();
console.log(fails ? `${fails} layout problems` : "layout OK"); process.exit(fails ? 1 : 0);
