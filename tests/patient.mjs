// Patient simulation in the browser with a mocked AI and a fake microphone: speak → answer → write-up → corrections,
// plus the Windows app (recognition fails with "network"), errors, pausing, and what is saved.
// Usage: APP=http://localhost:4173/ node tests/patient.mjs [outDir for screenshots]
import { createRequire } from "module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const APP = process.env.APP || "http://localhost:4173/"; const OUT = process.argv[2];
const TALK = { level: "knapp", good: "Du hast dich klar vorgestellt und freundlich gefragt.", next: "Übe Fragen mit „seit wann“ und dem Präsens.",
  topics: [["begruessung", "ja"], ["person", "teils"], ["beschwerden", "ja"], ["begleit", "ja"], ["vegetativ", "teils"], ["medikamente", "ja"], ["familie", "nein"]].map(([id, done]) => ({ id, done })),
  errors: [{ wrong: "Seit wann Sie haben die Schmerzen?", right: "Seit wann haben Sie die Schmerzen?", why: "verb in second position after the question word", why_ar: "الفعل في الموقع الثاني بعد أداة الاستفهام" }],
  jargon: [{ term: "Appendizitis", lay: "Blinddarmentzündung" }], ask: ["Vertragen Sie irgendwelche Medikamente nicht?"] };
const DOC = { level: "unter", good: "Der Aufnahmegrund ist kurz und klar.", next: "Schreibe die aktuelle Anamnese in ganzen Sätzen.", corrected: [{ id: "grund", text: "V. a. akute Appendizitis" }],
  errors: [{ wrong: "seit gestern Schmerz", right: "seit gestern Schmerzen", why: "plural is usual here", why_ar: "الجمع هو المعتاد" }], missing: ["Fieber 38,2 °C"], contradictions: [{ written: "links", said: "rechts unten" }], terms: [{ lay: "Blinddarmentzündung", term: "Appendizitis" }] };
const b = await chromium.launch();
async function open(opts, { mic = "ok", desktop = false } = {}) {
  const ctx = await b.newContext({ serviceWorkers: "block", ...opts }); const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const st = { calls: [], failNext: 0, errs };
  await page.route("**/api/sentences", async (r) => {
    const body = JSON.parse(r.request().postData() || "{}"); if (!["patient", "reviewTalk", "reviewDoc"].includes(body.mode)) return r.fulfill({ status: 503, body: "{}" });
    st.calls.push(body); if (st.failNext === body.mode) { st.failNext = 0; return r.fulfill({ status: 502, body: "{}" }); }
    const json = body.mode === "patient" ? { reply: "Ich habe seit gestern Abend starke Bauchschmerzen." } : { review: body.mode === "reviewTalk" ? TALK : DOC };
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(json) });
  });
  await page.route(/wikipedia|wikimedia/, (r) => r.abort());
  await page.addInitScript(([mic, desktop]) => {
    localStorage.setItem("wz-tour", "1"); localStorage.setItem("wz-ui", "de"); localStorage.setItem("wz-photos", "0"); if (desktop) window.__WZ_DESKTOP = { port: 1 };
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } }; window.__spoken = [];
    speechSynthesis.getVoices = () => ["Katja", "Conrad"].map((n) => ({ name: `Microsoft ${n} Online (Natural)`, lang: "de-DE", voiceURI: n, localService: false }));
    speechSynthesis.speak = (u) => { window.__spoken.push(`${u.voice?.name}|${u.text}`); setTimeout(() => u.onend?.(), 60); };
    window.__recs = []; window.SpeechRecognition = undefined;
    window.webkitSpeechRecognition = mic === "none" ? undefined : class {
      start() { window.__recs.push(this); this.res = []; if (mic === "network") setTimeout(() => { this.onerror({ error: "network" }); this.onend(); }, 30); }
      say(t, final = true) { const x = [{ transcript: t }]; x.isFinal = final; this.res = [...this.res.filter((y) => y.isFinal), x]; this.onresult({ results: this.res }); }
      stop() { setTimeout(() => this.onend?.(), 20); } abort() { setTimeout(() => this.onend?.(), 5); }
    };
  }, [mic, desktop]);
  await page.goto(APP); await page.click('[data-start="900"]');
  return { ctx, page, st, shot: async (n) => { if (OUT) await page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true }); } };
}
const say = (page, t) => page.evaluate((x) => window.__recs.at(-1).say(x), t);
const begin = async (page, id) => { await page.goto(APP + "#patient/" + id); await page.click('[data-sim="start"]'); };

for (const [name, opts] of [["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ["laptop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]]) {
  const { ctx, page, st, shot } = await open(opts);
  await page.goto(APP + "#ueben"); await page.click('a[href="#patient"]'); await page.waitForSelector('a[href="#patient/bauch"]'); assert.equal(await page.locator("#main .mode").count(), 6); await shot(`${name}-1-liste`);
  await page.click('a[href="#patient/bauch"]'); await page.waitForSelector(".simintro"); await shot(`${name}-2-start`); await page.click('[data-sim="start"]');
  assert.equal(await page.locator("#main .btn.primary").count(), 1, "one filled button");
  // speak in two phrases with a pause in which the browser stops listening
  await page.click('[data-sim="mic"]'); await say(page, "Guten Tag mein Name ist Jdeed"); await page.evaluate(() => window.__recs.at(-1).onend()); await say(page, "was führt Sie zu uns");
  assert.equal(await page.inputValue("#simText"), "Guten Tag mein Name ist Jdeed was führt Sie zu uns"); await shot(`${name}-3-sprechen`);
  await page.click('[data-sim="send"]'); await page.waitForSelector(".chat .pt:not(.wait)");
  assert.equal(st.calls[0].case, "bauch"); assert.equal(st.calls[0].talk.at(-1).text, "Guten Tag mein Name ist Jdeed was führt Sie zu uns");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /Katja.*\|Ich habe seit gestern/, "a woman's voice for a female patient");
  assert.doesNotMatch(await page.textContent("#simChat"), /Bauchschmerzen/, "answer is only heard at first");
  await page.waitForSelector('[data-sim="mic"][aria-pressed="true"]'); // microphone on again by itself
  await say(page, "Seit wann Sie haben die Schmerzen"); await page.click('[data-sim="reveal"]');
  assert.match(await page.textContent("#simChat"), /Bauchschmerzen/); assert.equal(await page.inputValue("#simText"), "Seit wann Sie haben die Schmerzen", "revealing keeps the draft");
  // a failed answer gives the question back
  st.failNext = "patient"; await page.click('[data-sim="send"]'); await page.waitForSelector(".note"); assert.equal(await page.inputValue("#simText"), "Seit wann Sie haben die Schmerzen");
  await page.click('[data-sim="send"]'); await page.waitForFunction(() => document.querySelectorAll(".chat .pt:not(.wait)").length === 2); await shot(`${name}-4-gespraech`);
  // a long conversation keeps the newest line above the input
  for (let k = 0; k < 6; k++) { await page.fill("#simText", `Frage ${k}: Haben Sie noch andere Beschwerden bemerkt?`); await page.click('[data-sim="send"]'); await page.waitForFunction((n) => document.querySelectorAll(".chat .pt:not(.wait)").length === n, 3 + k); }
  const gap = await page.evaluate(() => document.querySelector(".simbar").getBoundingClientRect().top - document.querySelector(".chat li:last-child").getBoundingClientRect().bottom); assert.ok(gap >= 0, `newest line hidden (${gap}px)`);
  // pause and come back, even after a reload
  await page.goto(APP + "#heute"); await page.waitForTimeout(80); assert.equal(await page.evaluate(() => { const r = window.__recs.at(-1); r.onresult({ results: [[{ transcript: "zu spät" }]] }); return JSON.parse(localStorage.getItem("wz-patient")).draft; }), "", "microphone is off after leaving");
  await page.reload(); await page.goto(APP + "#patient/bauch"); assert.equal(await page.locator(".chat .me").count(), 8);
  await page.click('[data-sim="end"]'); await page.click('[data-sim="endYes"]');
  await page.click('[data-sim="review"]'); assert.ok(await page.isVisible("#simForm"), "empty form is not sent");
  await page.fill('[data-doc="grund"]', "Blinddarmentzündung"); await page.fill('[data-doc="anamnese"]', "Die Patientin hat seit gestern Schmerz links."); await shot(`${name}-5-bogen`);
  if (name === "laptop") { // a redraw from outside (sync, new day) must not replace the field being written in
    const kept = await page.evaluate(() => { const el = document.querySelector('[data-doc="anamnese"]'); const t = document.body.appendChild(document.createElement("button")); t.dataset.lang = "en"; t.click(); t.remove(); return el.isConnected && el === document.activeElement; }); assert.ok(kept, "cursor lost on redraw");
    // changing the app language redraws the labels but keeps what was written
    await page.click(".langseg [data-ui=en]"); assert.equal(await page.inputValue('[data-doc="grund"]'), "Blinddarmentzündung"); assert.match(await page.textContent(".tabs"), /Today/); await page.click(".langseg [data-ui=de]");
  }
  // one review fails: only that one is asked again
  st.failNext = "reviewDoc"; await page.click('[data-sim="review"]'); await page.waitForSelector(".note"); await page.click('[data-sim="review"]'); await page.waitForSelector(".simres");
  assert.deepEqual(st.calls.filter((c) => c.mode !== "patient").map((c) => c.mode).sort(), ["reviewDoc", "reviewDoc", "reviewTalk"]);
  const res = await page.textContent("#main"); for (const x of ["Knapp an der Bestehensgrenze", "Noch unter der Bestehensgrenze", "Blinddarmentzündung", "4 von 14", "Fieber 38,2", "rechts unten", "Vertragen Sie irgendwelche"]) assert.ok(res.includes(x), x);
  await shot(`${name}-6-korrektur`);
  const sim = await page.evaluate(() => JSON.parse(localStorage.getItem("wz4034")).sim); assert.equal(Object.keys(sim).length, 1); assert.deepEqual({ ...Object.values(sim)[0], min: 0 }, { c: "bauch", t: "knapp", d: "unter", e: 2, min: 0 });
  await page.reload(); await page.waitForSelector(".simres"); await page.click('.simres a[href="#patient"].primary'); await page.waitForSelector('a[href="#patient/bauch"]'); assert.match(await page.textContent("#main"), /geübt/);
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  assert.deepEqual(st.errs, []); await ctx.close(); console.log(`${name}: speak → answer → write-up → corrections`);
}
{ // Windows app: the interface exists, the service refuses
  const { ctx, page, st, shot } = await open({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/158 Edg/158" }, { mic: "network", desktop: true });
  await begin(page, "brust"); await page.click('[data-sim="mic"]'); await page.waitForSelector('[data-sim="browser"]');
  assert.match(await page.textContent(".simnote"), /Windows \+ H/); assert.equal(await page.evaluate(() => document.activeElement.id), "simText", "ready to dictate"); await shot("windows-app");
  let opened = ""; await page.route("**/__desktop_open**", (r) => { opened = r.request().url(); return r.fulfill({ status: 204 }); });
  await page.fill("#simText", "Guten Tag"); await page.keyboard.press("Enter"); await page.waitForSelector(".chat .pt:not(.wait)");
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /Conrad/, "a man's voice for a male patient");
  await page.click('[data-sim="browser"]').catch(() => {}); await page.waitForTimeout(100); assert.match(decodeURIComponent(opened), /u=http.*#patient\/brust$/);
  assert.deepEqual(st.errs, []); await ctx.close(); console.log("Windows app: fallback offered");
}
{ // no recognition at all (Firefox); skipping the write-up; Arabic explanations
  const { ctx, page, st, shot } = await open({ viewport: { width: 390, height: 844 }, colorScheme: "dark", deviceScaleFactor: 2, isMobile: true, hasTouch: true }, { mic: "none" });
  await page.click("#accountBtn"); await page.click('dialog [data-lang="ar"]'); await begin(page, "kopf"); assert.equal(await page.locator('[data-sim="mic"]').count(), 0);
  await page.fill("#simText", "Guten Tag"); await page.click('[data-sim="send"]'); await page.waitForSelector(".chat .pt:not(.wait)"); await page.click('[data-sim="end"]'); await page.click('[data-sim="endYes"]');
  await page.click('[data-sim="skipDoc"]'); await page.waitForSelector(".simres"); assert.match(await page.textContent(".simres"), /أداة الاستفهام/); assert.doesNotMatch(await page.textContent(".simres"), /Anamnesebogen/);
  await shot("dark-korrektur"); assert.deepEqual(st.errs, []); await ctx.close(); console.log("no speech recognition: typing works");
}
await b.close(); console.log("patient OK");
