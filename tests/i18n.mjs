// Every interface text has an English and an Arabic version with the same placeholders, and no unused ones pile up.
// Reads the sources; needs no browser. Usage: node tests/i18n.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { parseAst } from "vite";
const src = (f) => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const json = (f) => JSON.parse(src("data/" + f));
const UI = json("ui.json");
const used = new Set(), literals = new Set();
const walk = (n, fn) => { if (!n || typeof n.type !== "string") return; fn(n); for (const v of Object.values(n)) (Array.isArray(v) ? v : [v]).forEach((x) => x && typeof x.type === "string" && walk(x, fn)); };
for (const f of fs.readdirSync(new URL("../src", import.meta.url)).filter((x) => x.endsWith(".js"))) {
  walk(parseAst(src(f)), (n) => {
    if (n.type === "TaggedTemplateExpression" && n.tag.name === "tt") used.add(n.quasi.quasis.reduce((a, q, i) => (i ? `${a}{${i - 1}}` : "") + q.value.cooked, ""));
    if (n.type === "CallExpression" && n.callee.name === "tt") walk(n.arguments[0], (x) => { if (x.type === "Literal" && typeof x.value === "string" && /\p{Lu}\p{Ll}|\s/u.test(x.value)) used.add(x.value); });
    if (n.type === "CallExpression" && n.callee.name === "tn") n.arguments.slice(1).forEach((x) => used.add(x.value));
    if (["themes.js", "saetze.js", "readiness.js"].includes(f) && n.type === "Property" && ["name", "title", "simName"].includes(n.key.name) && typeof n.value.value === "string") used.add(n.value.value);
    if (n.type === "Literal" && typeof n.value === "string") { literals.add(n.value); for (const m of n.value.matchAll(/\[\[(.+?)\]\]/g)) used.add(m[1]); }
  });
}
for (const m of fs.readFileSync(new URL("../index.html", import.meta.url), "utf8").matchAll(/data-ta?="([^"]+)"/g)) used.add(m[1]);
// names that come from data files
const { PATIENTS, TOPICS, DOC_FIELDS } = await import("../src/data/patients.js");
PATIENTS.forEach((p) => [p.complaint, p.place].forEach((x) => used.add(x))); TOPICS.forEach(([, l]) => used.add(l)); DOC_FIELDS.forEach(([, l, h]) => [l, h].filter(Boolean).forEach((x) => used.add(x)));
json("packs.json").forEach((p) => [p.name, p.desc, ...p.units.map((u) => u.title)].forEach((x) => used.add(x)));
json("atlas.json").regions.forEach((r) => used.add(r.name));
const missing = [...used].filter((k) => !UI[k]);
assert.deepEqual(missing, [], "texts without translation in src/data/ui.json");
const slots = (x) => (x.match(/\{\d+\}/g) || []).sort().join();
for (const [k, v] of Object.entries(UI)) {
  assert.ok(v.length === 2 && v[0].trim() && v[1].trim(), `incomplete: ${k}`);
  v.forEach((x) => assert.equal(slots(x), slots(k), `placeholders differ: ${k}`));
}
const unused = Object.keys(UI).filter((k) => !used.has(k) && !literals.has(k));
assert.deepEqual(unused, [], "translations nobody uses");
console.log(`i18n OK: ${Object.keys(UI).length} texts in English and Arabic`);
