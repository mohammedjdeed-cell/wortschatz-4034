// Screenshot every main screen (phone light + phone dark + laptop) for visual review. Usage: node tests/screens.mjs <outDir>
import { createRequire } from "module";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/"; const OUT = process.argv[2];
const VIEWS = ["heute", "themen", "thema/medizin", "atlas/brust", "ueben", "karten", "quiz", "saetze", "saetze/bau", "woerter", "stand"];
const b = await chromium.launch();
for (const [name, opts, theme] of [["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, "light"], ["dark", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" }, "dark"], ["laptop", { viewport: { width: 1440, height: 900 } }, "light"]]) {
  const p = await (await b.newContext(opts)).newPage();
  await p.route("**/api/sentences", async (r) => { const { words = [] } = JSON.parse(r.request().postData() || "{}"); await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: words.map((w) => ({ r: w.r, de: `Heute sehe ich ${w.w.split(/[,(]/)[0]} im Krankenhaus.`, en: "Today I see it in hospital.", kde: "Der Patient erwähnt es.", ken: "The patient mentions it.", pl: "", tip: "" })) }) }); });
  await p.route(/wikipedia|wikimedia/, (r) => r.abort());
  await p.addInitScript(() => { localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); });
  await p.goto(APP); await p.click('[data-start="900"]'); await p.waitForTimeout(600);
  for (const v of VIEWS) { await p.goto(APP + "#" + v); await p.waitForTimeout(350); if (v === "karten") { await p.click("#flipInner"); await p.waitForTimeout(500); } await p.screenshot({ path: `${OUT}/${name}-${v.replace("/", "_")}.png`, fullPage: name !== "laptop" }); }
}
await b.close(); console.log("screens done");
