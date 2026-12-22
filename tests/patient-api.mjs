// api/sentences.js, patient simulation modes, against a stand-in for the Claude API: what is sent, what comes back, bad input.
import assert from "node:assert/strict";
import { createServer } from "node:http";
const sent = []; let answer = "Seit gestern Abend.";
const srv = createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { sent.push(JSON.parse(b)); r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", content: [{ type: "text", text: answer }], usage: { input_tokens: 1, output_tokens: 1 } })); }); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
Object.assign(process.env, { ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://127.0.0.1:${srv.address().port}`, NO_PROXY: "127.0.0.1", REQUIRE_AUTH: "false" });
delete process.env.ANTHROPIC_MODEL; delete process.env.ANTHROPIC_MODEL_REVIEW;
const { default: handler } = await import("../api/sentences.js");
const { PATIENTS, ageOf, TOPICS, DOC_FIELDS } = await import("../src/data/patients.js");
async function call(body, ip = "1") {
  const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(j) { this.body = j; return this; }, end() { return this; } };
  await handler({ method: "POST", headers: { "x-forwarded-for": ip }, body }, res); return res;
}
const talk = [{ role: "user", text: "Guten Tag, was führt Sie zu uns?" }, { role: "assistant", text: "Ich habe Bauchweh." }, { role: "user", text: "Seit wann?" }];

let r = await call({ mode: "patient", case: "bauch", talk });
assert.equal(r.code, 200); assert.equal(r.body.reply, "Seit gestern Abend.");
assert.match(sent[0].system, /Wojciechowski, \d+ Jahre, Frau/); assert.deepEqual(sent[0].messages.map((m) => m.role), ["user", "assistant", "user"]);
answer = "*hustet* Ja, (leise) seit heute."; r = await call({ mode: "patient", case: "luft", talk }); assert.equal(r.body.reply, "Ja, seit heute.", "no stage directions");
assert.equal((await call({ mode: "patient", case: "gibtsnicht", talk })).code, 400, "unknown case");
assert.equal((await call({ mode: "patient", case: "bauch", talk: talk.slice(0, 2) })).code, 400, "the doctor speaks last");
assert.equal((await call({ mode: "patient", case: "bauch", talk: "x" })).code, 400, "no conversation");

answer = JSON.stringify({ level: "knapp" });
r = await call({ mode: "reviewTalk", case: "bauch", talk }); assert.deepEqual(r.body.review, { level: "knapp" });
assert.match(sent.at(-1).messages[0].content, /Penicillin[\s\S]*Arzt\/Ärztin: Seit wann\?/); assert.equal(sent.at(-1).output_config.format.type, "json_schema");
r = await call({ mode: "reviewDoc", case: "bauch", talk, doc: { grund: "Bauchschmerz", fremd: "x" } });
assert.equal(r.code, 200); assert.match(sent.at(-1).messages[0].content, /\[grund\] Aufnahmegrund\/Diagnose:\nBauchschmerz/); assert.doesNotMatch(sent.at(-1).messages[0].content, /fremd|Penicillin/);
assert.equal((await call({ mode: "reviewDoc", case: "bauch", talk, doc: {} })).code, 400, "empty form");

// a long conversation must not run into the limit for the other AI features, and has its own
answer = "Ja."; let n = 0; while (n < 200 && (await call({ mode: "patient", case: "bauch", talk }, "9")).code === 200) n++;
assert.equal(n, 100); answer = JSON.stringify({ level: "knapp" }); assert.equal((await call({ mode: "reviewTalk", case: "bauch", talk }, "9")).code, 200);

assert.equal(new Set(PATIENTS.map((p) => p.id)).size, PATIENTS.length);
for (const p of PATIENTS) { assert.ok(ageOf(p, new Date(2026, 11, 22)) > 17 && p.asks && p.mood && p.title && p.complaint, p.id); for (const k of ["Medikamente", "Allergien", "Genussmittel", "Familie", "Vorerkrankungen"]) assert.ok(p.facts.includes(k + ":"), `${p.id}: ${k}`); }
assert.equal(ageOf(PATIENTS[0], new Date(2026, 2, 13)), 23); assert.equal(ageOf(PATIENTS[0], new Date(2026, 2, 14)), 24);
assert.ok(TOPICS.length && DOC_FIELDS.length);
srv.close(); console.log("patient-api OK"); process.exit(0);
