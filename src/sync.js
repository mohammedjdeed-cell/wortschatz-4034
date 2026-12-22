// Progress sync: merges this device's learning state with the cloud copy instead of letting the newest copy win.
// Three-way merge against `base`, the last cloud copy this device has seen: whatever only one side changed is kept.
// No imports on purpose: tests/sync.mjs runs it in Node.

const isMap = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
/** Deep equality; key order and undefined values don't matter (Firestore returns maps in its own order). */
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isMap(a) || !isMap(b)) return false;
  for (const k in a) if (!same(a[k], b[k])) return false;
  for (const k in b) if (b[k] !== undefined && a[k] === undefined) return false;
  return true;
}
/** The learner's data without the bookkeeping fields. */
const data = (S) => { const { rev, updated, ...rest } = S || {}; return rest; };
const sameData = (a, b) => same(data(a), data(b));

const WHOLE = new Set(["today", "streak", "path", "board"]); // objects that only make sense as a unit
const CUSTOM_FROM = 100001, CUSTOM_TO = 200000; // ids of own words (see state.js)
const isCustomId = (r) => Number(r) >= CUSTOM_FROM && Number(r) < CUSTOM_TO;
const lastReview = (L) => Math.max(L.f?.t || 0, L.lap || 0);

/** Both devices may give the same id to different new own words: move this device's word to a free id. */
function separateOwnWords(base, mine, theirs) {
  const ids = [mine, theirs].flatMap((S) => Object.keys(S.custom || {}).map(Number));
  let next = Math.max(mine.nextCustom || 0, theirs.nextCustom || 0, ...ids.map((id) => id + 1));
  const moved = new Map();
  for (const [id, c] of Object.entries(mine.custom || {})) {
    const other = theirs.custom?.[id], old = base?.custom?.[id];
    if (!other || other.w === c.w || old?.w === c.w || old?.w === other.w) continue;
    moved.set(Number(id), next++);
  }
  if (!moved.size) return mine;
  const to = (r) => moved.get(Number(r)) ?? r;
  for (const k of ["custom", "learn", "known", "used"]) if (mine[k]) mine[k] = Object.fromEntries(Object.entries(mine[k]).map(([r, v]) => [to(r), v]));
  if (mine.today?.ranks) mine.today.ranks = mine.today.ranks.map(to);
  Object.values(mine.themes || {}).forEach((t) => (t.units || []).forEach((u) => (u.ids = (u.ids || []).map(to))));
  mine.nextCustom = next;
  return mine;
}

/**
 * Merge `mine` (this device) and `theirs` (cloud). `base` = last cloud copy this device has seen, or null when unknown
 * (first sign-in here): then everything from both sides is kept and the account decides about settings.
 */
export function merge(base, mine, theirs) {
  if (!theirs) return clone(mine);
  mine = separateOwnWords(base, clone(mine), theirs); theirs = clone(theirs);
  const newer = (mine.updated || 0) > (theirs.updated || 0) ? "mine" : "theirs";
  const side = base ? newer : theirs.start ? "theirs" : "mine"; // who wins when both changed the same setting
  const pick = (m, t, s = side) => (s === "mine" ? m : t);
  const three = (b, m, t, both) => (same(m, t) ? t : base && same(m, b) ? t : base && same(t, b) ? m : both());

  const count = (b, m, t) => (base ? Math.max(0, (m || 0) + (t || 0) - (b || 0)) : Math.max(m || 0, t || 0));
  const entry = (key) => (b, m, t) => {
    if (m === undefined || t === undefined) return m === undefined ? t : m; // deleted here, changed there: keep the data
    if (key === "hist") return count(b, m, t);
    if (typeof m === "number" && typeof t === "number") return Math.max(m, t);
    if (key === "learn") return lastReview(m) > lastReview(t) ? m : t;
    return pick(m, t, newer);
  };
  const special = {
    xp: count,
    nextCustom: (b, m, t) => Math.max(m || 0, t || 0),
    cursor: (b, m, t) => (mine.start === theirs.start ? Math.max(m, t) : pick(m, t)),
    today: (b, m, t) => (m.date !== t.date ? (m.date > t.date ? m : t) : { ...t, ranks: [...new Set([...(t.ranks || []), ...(m.ranks || [])])] }),
    streak: (b, m, t) => (m.last !== t.last ? (m.last > t.last ? m : t) : m.n > t.n ? m : t),
  };

  const out = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    if (k === "rev" || k === "updated") continue;
    const b = base?.[k], m = mine[k], t = theirs[k];
    if (m === undefined || t === undefined) { const v = three(b, m, t, () => m ?? t); if (v !== undefined) out[k] = v; continue; }
    if (isMap(m) && isMap(t) && !WHOLE.has(k)) {
      const both = entry(k); out[k] = {};
      for (const id of new Set([...Object.keys(t), ...Object.keys(m)])) {
        const v = three(b?.[id], m[id], t[id], () => both(b?.[id], m[id], t[id])); if (v !== undefined) out[k][id] = v;
      }
    } else out[k] = three(b, m, t, () => (special[k] ? special[k](b, m, t) : pick(m, t)));
  }

  // "Known" on one side, still a card on the other. Without a base the account's view of the word counts.
  for (const r of Object.keys(out.known || {})) if (out.learn?.[r]) { if (!base && theirs.learn?.[r] && !theirs.known?.[r]) delete out.known[r]; else delete out.learn[r]; }
  // An own word deleted on one side must not leave cards or lesson entries behind.
  const gone = (r) => isCustomId(r) && !out.custom?.[r];
  for (const k of ["learn", "known", "used"]) for (const r of Object.keys(out[k] || {})) if (gone(r)) delete out[k][r];
  if (out.today?.ranks) out.today.ranks = out.today.ranks.filter((r) => !gone(r));
  Object.values(out.themes || {}).forEach((t) => (t.units || []).forEach((u) => (u.ids = (u.ids || []).filter((r) => !gone(r)))));
  out.updated = Math.max(mine.updated || 0, theirs.updated || 0);
  return out;
}

/**
 * Keeps one device in step with the cloud.
 *   get()         current learning state          apply(state)  replace it (null = start empty); must persist it
 *   persist()     save the current state locally  store         { load(), save(x) } for the last seen cloud copy
 *   tx(uid, fn)   atomic read-modify-write of the cloud copy: fn(remote | null) returns the new copy, or null to leave it
 *   onState(s)    "busy" | "ok" | "err"
 */
export function createSync({ get, apply, persist, store, tx, onState = () => {}, delay = 800, retry = 30_000 }) {
  let uid = "", session = 0, base = null, timer = null, running = null, parked = null;
  const setBase = (S) => { base = clone(S); store.save({ uid, s: base }); };
  /** Take over a merged state; without changes only the revision is noted. */
  const take = (next, rev) => { if (sameData(next, get())) { get().rev = rev; persist(); } else apply({ ...next, rev }); };
  const dirty = () => !!uid && (base ? !sameData(get(), base) : !!get().start);
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(run, ms); };

  const end = () => { clearTimeout(timer); session++; uid = ""; base = parked = running = null; };

  async function pass() {
    const s = session, seen = base, sent = clone(get()); let copy = null;
    await tx(uid, (remote) => {
      copy = null;
      if (!remote && !sent.start) return null; // nothing learned yet: don't create an empty record
      // A lower revision was written by a device still running the old app version: compared with `seen` it would look like deletions.
      const next = merge((remote?.rev || 0) < (seen?.rev || 0) ? null : seen, sent, remote);
      if (remote && sameData(next, remote)) { copy = remote; return null; }
      copy = { ...next, rev: (remote?.rev || 0) + 1 }; return copy;
    });
    if (s !== session || !copy) return; // signed out meanwhile, or nothing in the cloud yet
    const next = merge(sent, get(), copy); // answers given while the request was running
    setBase(copy); take(next, copy.rev || 0);
  }
  /** Sync now. Resolves to true when the cloud has everything. */
  function run() {
    clearTimeout(timer); if (!uid) return Promise.resolve(false);
    if (running) return running;
    const s = session; onState("busy");
    running = pass().then(() => true, (e) => { console.warn("sync failed", e); return false; }).then((ok) => {
      if (s !== session) return false;
      running = null; const p = parked; parked = null;
      if (p) remote(p);
      if (!ok) { onState("err"); later(retry); return false; }
      if (dirty()) { later(delay); return false; }
      onState("ok"); return true;
    });
    return running;
  }
  /** A newer cloud copy arrived from another device. */
  function remote(d) {
    if (!uid || !d) return;
    if (running) { parked = d; return; }
    if (!base || (d.rev || 0) <= (base.rev || 0)) return;
    const next = merge(base, get(), d); setBase(d); take(next, d.rev || 0);
  }
  return {
    /** Signed in: load, merge and save. A local copy that belongs to another account is dropped first. */
    start(id) {
      if (uid !== id) {
        const x = store.load(); end(); uid = id;
        if (x?.uid && x.uid !== id) { base = null; apply(null); }
        else base = x?.s && (x.s.rev || 0) === (get().rev || 0) ? x.s : null; // a base from another moment would look like deletions
      }
      return run();
    },
    changed() { if (uid) { onState("busy"); later(delay); } },
    remote, run, dirty,
    /** Before signing out: true when nothing is left to save. */
    async flush(ms = 6000) {
      const limit = new Promise((r) => setTimeout(r, ms));
      for (let i = 0; i < 3 && dirty(); i++) await Promise.race([run(), limit]); // again if something changed meanwhile
      return !dirty();
    },
    /** The session ended by itself: keep the local copy, it is merged at the next sign-in. */
    pause: end,
    /** Signed out: the caller clears the local copy. */
    stop() { end(); store.save(null); },
  };
}
