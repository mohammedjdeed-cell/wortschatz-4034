// Progress sync between two devices: the merge rules and the sync controller, with a cloud kept in memory. No browser needed.
// Usage: node tests/sync.mjs
import assert from "node:assert/strict";
import { merge, createSync } from "../src/sync.js";
const T0 = 1_760_000_000_000;
const card = (t = 0, b = 0) => ({ b, due: "2026-12-22", d: "2026-12-20", ...(t ? { lap: t, f: { s: 3, t } } : {}) });
const cards = (from, n, t) => Object.fromEntries(Array.from({ length: n }, (_, i) => [from + i, card(t)]));
const state = (o = {}) => ({ v: 2, start: 1, cursor: 11, goal: 10, known: {}, learn: {}, today: { date: "2026-12-22", ranks: [] }, hist: {}, streak: { n: 1, last: "2026-12-22" }, xp: 0, updated: T0, rev: 0, lang: "en", custom: {}, nextCustom: 100001, path: { mode: "freq", theme: "" }, themes: {}, board: { visible: false, name: "" }, used: {}, pats: {}, atlas: {}, ...o });
const n = (o) => Object.keys(o).length;
const copy = (x) => JSON.parse(JSON.stringify(x));

// --- merge with a common base
{
  const base = state({ learn: cards(1, 10), xp: 100, hist: { "2026-12-22": 5 }, known: { 50: 1 } });
  const a = copy(base), b = copy(base);
  a.learn[20] = card(); a.learn[1] = card(T0 + 5, 2); a.xp = 110; a.hist["2026-12-22"] = 8; delete a.learn[2]; a.known[2] = 1; a.goal = 20; a.updated = T0 + 5;
  b.learn[30] = card(); b.learn[1] = card(T0 + 9, 1); b.xp = 104; b.hist["2026-12-22"] = 6; delete b.known[50]; b.learn[50] = card(); b.lang = "ar"; b.updated = T0 + 9;
  for (const m of [merge(base, a, b), merge(base, b, a)]) {
    assert.ok(m.learn[20] && m.learn[30], "new cards of both devices stay");
    assert.equal(m.learn[1].f.t, T0 + 9, "the later review wins");
    assert.ok(m.known[2] && !m.learn[2], "marked as known");
    assert.ok(m.learn[50] && !m.known[50], "back in the box");
    assert.equal(m.xp, 114); assert.equal(m.hist["2026-12-22"], 9);
    assert.equal(m.goal, 20); assert.equal(m.lang, "ar");
  }
  const reset = state({ start: 0, updated: T0 + 20 }); assert.equal(n(merge(base, reset, base).learn), 0, "a reset reaches the cloud");
  const s = { ...copy(base), sim: { x: { a: 1 } } }, t = { ...copy(base), sim: { y: { a: 2 } } };
  assert.deepEqual(merge(base, s, t).sim, { y: { a: 2 }, x: { a: 1 } }, "unknown maps merge by key");
}
// --- first sign-in on a device that was used without an account
{
  const account = state({ learn: cards(900, 200, T0), known: { 5: 1 }, xp: 500, start: 900, cursor: 1200, updated: T0 });
  const local = state({ learn: cards(1, 10), xp: 10, start: 1, cursor: 11, updated: T0 + 999 });
  const m = merge(null, local, account);
  assert.equal(n(m.learn), 209); assert.ok(m.known[5]); assert.equal(m.start, 900); assert.equal(m.cursor, 1200); assert.equal(m.xp, 500);
}
// --- own words with the same id, and a deleted own word
{
  const base = state();
  const a = state({ custom: { 100001: { w: "Niere" } }, learn: { 100001: card(T0) }, today: { date: "2026-12-22", ranks: [100001] }, nextCustom: 100002 });
  const b = state({ custom: { 100001: { w: "Leber" } }, learn: { 100001: card() }, nextCustom: 100002 });
  const m = merge(base, a, b); const id = Object.keys(m.custom).find((k) => m.custom[k].w === "Niere");
  assert.equal(n(m.custom), 2); assert.equal(m.custom[100001].w, "Leber"); assert.equal(m.learn[id].f.t, T0); assert.deepEqual(m.today.ranks, [Number(id)]); assert.ok(m.nextCustom > Number(id));
  const had = state({ custom: { 100001: { w: "Niere" } }, learn: { 100001: card() }, themes: { u: { units: [{ ids: [100001, 7] }] } } });
  const del = copy(had); delete del.custom[100001]; delete del.learn[100001];
  const rev = copy(had); rev.learn[100001] = card(T0 + 1);
  const g = merge(had, rev, del); assert.equal(n(g.learn), 0, "no card without its word"); assert.deepEqual(g.themes.u.units[0].ids, [7]);
}

// --- two devices with the sync controller
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function cloudOf(doc = null) {
  const c = { doc, subs: new Set(), slow: 0,
    async tx(dev, fn) { if (dev.offline) throw new Error("offline"); await sleep(1 + c.slow); const next = fn(c.doc && copy(c.doc)); if (next) { c.doc = copy(next); c.subs.forEach((d) => !d.offline && d.sync.remote(copy(c.doc))); } } };
  return c;
}
function device(cloud, S, disk = {}) {
  const d = { offline: false, disk, S: copy(S) };
  d.sync = createSync({ get: () => d.S, apply: (x) => { d.S = copy(x || state({ start: 0 })); disk.S = copy(d.S); }, persist: () => (disk.S = copy(d.S)), store: { load: () => disk.base, save: (x) => (disk.base = copy(x)) }, tx: (uid, fn) => cloud.tx(d, fn), delay: 5, retry: 20 });
  d.edit = (fn) => { fn(d.S); d.S.updated = Date.now(); disk.S = copy(d.S); d.sync.changed(); };
  d.on = async () => { cloud.subs.add(d); return d.sync.start("u1"); };
  d.off = () => { cloud.subs.delete(d); d.sync.pause(); };
  return d;
}
const warn = console.warn; console.warn = () => {};
{
  // an old copy, opened later, must not replace the newer cloud copy – with or without a remembered base
  const c = cloudOf(state({ learn: cards(1, 200, T0), rev: 0, updated: T0 }));
  const phone = device(c, state({ learn: cards(1, 50), updated: T0 + 1e6 })); await phone.on();
  assert.equal(n(phone.S.learn), 200); assert.equal(n(c.doc.learn), 200);
  // both edit while one is offline
  const laptop = device(c, state({ start: 0 })); await laptop.on(); assert.equal(n(laptop.S.learn), 200);
  phone.offline = true;
  phone.edit((S) => { Object.assign(S.learn, cards(1000, 6)); S.xp += 6; }); laptop.edit((S) => { Object.assign(S.learn, cards(2000, 7)); S.xp += 7; });
  await sleep(30); phone.offline = false; await sleep(60);
  for (const S of [phone.S, laptop.S, c.doc]) { assert.equal(n(S.learn), 213); assert.equal(S.xp, 13); }
  // closed before the save went out, reopened later
  const disk = phone.disk; phone.edit((S) => { S.learn[3000] = card(); }); phone.off();
  laptop.edit((S) => { S.learn[3001] = card(); }); await sleep(30);
  const again = device(c, disk.S, disk); await again.on(); assert.ok(again.S.learn[3000] && again.S.learn[3001]); assert.equal(n(c.doc.learn), 215);
  // an answer given while a save is running
  c.slow = 15; again.edit((S) => { S.learn[4000] = card(); }); await sleep(12); again.edit((S) => { S.learn[4001] = card(); }); await sleep(90); c.slow = 0;
  assert.ok(c.doc.learn[4000] && c.doc.learn[4001]);
  // a device still running the old app version replaces the cloud copy with its old one
  c.doc = state({ learn: cards(1, 20), rev: 1 }); again.edit((S) => { S.learn[4002] = card(); }); await sleep(40);
  assert.ok(n(c.doc.learn) >= 218, "old copies don't delete cards");
  // sign out right after an answer
  again.edit((S) => { S.learn[5000] = card(); }); assert.equal(await again.sync.flush(500), true); assert.ok(c.doc.learn[5000]);
  again.offline = true; again.edit((S) => { S.learn[5001] = card(); }); assert.equal(await again.sync.flush(50), false, "offline: not saved, and it says so");
  again.off(); laptop.off();
}
{
  // another account on the same device: its words must not move over
  const c = cloudOf(state({ learn: cards(1, 5) })); const d = device(c, state({ learn: cards(100, 9), rev: 3 }), { base: { uid: "someone-else", s: state({ rev: 3 }) } });
  await d.on(); assert.equal(n(d.S.learn), 5); assert.equal(n(c.doc.learn), 5); d.off();
  const e = cloudOf(); const f = device(e, state({ start: 0 })); await f.on(); await sleep(20); assert.equal(e.doc, null, "no empty record"); f.off();
}
console.warn = warn;
// --- the stored form: compressed, and the old field-by-field form is still read
{
  const { pack, readRecord, PACKED } = await import("../src/pack.js");
  const S = state({ learn: Object.fromEntries(Array.from({ length: 4000 }, (_, i) => [i + 1, { b: 3, due: "2026-12-22", d: "2026-11-01", lap: T0 + i * 7919, qc: 2, f: { s: 9.1 + i / 7, d: 5.4, st: 2, n: 7, l: 1, t: T0 + i * 7919, due: T0 + i * 104729, ls: 0 } }])) });
  const z = await pack(S); assert.ok(z.length < 300_000, `4,000 cards fit easily (${z.length} bytes)`);
  assert.deepEqual(await readRecord({ v: PACKED, z: { toUint8Array: () => z } }), S); assert.deepEqual(await readRecord({ v: PACKED, z: Buffer.from(z) }), S, "server");
  assert.equal(await readRecord(S), S); assert.equal(await readRecord(null), null);
  console.log(`packed 4,000 cards: ${Math.round(z.length / 1024)} KB`);
}
console.log("sync OK");
