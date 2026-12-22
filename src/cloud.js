// Firebase (Auth + Firestore) wrapper. Loaded lazily; the app works fully offline/local without it.
import { pack, readRecord, PACKED } from "./pack.js";
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  // Serve the sign-in handler from the app's own domain (Vercel proxies /__/auth/* to Firebase).
  // A different auth domain breaks Google sign-in in browsers that partition third-party storage.
  authDomain: typeof location !== "undefined" && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.host : import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const enabled = !!(cfg.apiKey && cfg.projectId && cfg.appId);

let F = null; // { auth, db, fa (auth module), fs (firestore module) }
let user = null;
let unwatch = null;
const userListeners = new Set();

let loading = null; // one start only, however many callers are waiting
function load() {
  if (!enabled) return Promise.resolve(null);
  return (loading ||= start().catch((e) => { loading = null; throw e; }));
}
async function start() {
  const [{ initializeApp }, fa, fs] = await Promise.all([import("firebase/app"), import("firebase/auth"), import("firebase/firestore")]);
  const app = initializeApp(cfg);
  const auth = fa.getAuth(app);
  let db;
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
  catch { db = fs.getFirestore(app); }
  F = { auth, db, fa, fs };
  fa.onAuthStateChanged(auth, (u) => { user = u; userListeners.forEach((fn) => fn(u)); });
  return F;
}

let profileOn = null; // profileOn: last written leaderboard visibility (null = unknown)
export const cloud = {
  enabled,
  get user() { return user; },
  async init() { await load(); },
  onUser(fn) { userListeners.add(fn); if (F) fn(user); },
  /** Resolves once Firebase knows whether someone is signed in (the first onUser call may be a premature null). Returns the user. */
  async authReady() { const f = await load(); if (!f) return null; await f.auth.authStateReady(); return f.auth.currentUser; },

  /** Running inside the Windows app (src-tauri), which injects window.__WZ_DESKTOP = { port }. */
  get desktop() { return typeof window !== "undefined" && !!window.__WZ_DESKTOP; },
  /** Windows app: Google sign-in happens in the normal browser (Google blocks embedded windows); the credential comes back via the app. */
  async desktopGoogle() {
    const { auth, fa } = F || (await load());
    const state = crypto.randomUUID();
    const url = `${location.origin}/#desktop-login/${window.__WZ_DESKTOP.port}~${state}`;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { window.__wzDesktopLogin = null; reject(Object.assign(new Error("timeout"), { code: "auth/timeout" })); }, 10 * 60 * 1000);
      window.__wzDesktopLogin = async (d) => {
        if (!d || d.state !== state) return; clearTimeout(t); window.__wzDesktopLogin = null;
        try { await fa.signInWithCredential(auth, fa.GoogleAuthProvider.credential(d.idToken || null, d.accessToken || null)); resolve(); } catch (e) { reject(e); }
      };
      location.href = "/__desktop_open?u=" + encodeURIComponent(url); // the app opens this in the normal browser
    });
  },
  /** Normal browser, opened by the Windows app: sign in with Google and pass the credential to the app on this PC. */
  async googleHandoff(port, state) {
    const { auth, fa } = F || (await load());
    const p = new fa.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    const res = await fa.signInWithPopup(auth, p);
    const c = fa.GoogleAuthProvider.credentialFromResult(res);
    if (!c) throw new Error("no-credential");
    const r = await fetch(`http://127.0.0.1:${Number(port)}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state, idToken: c.idToken || "", accessToken: c.accessToken || "" }) });
    if (!r.ok) throw new Error("handoff");
  },
  async signInGoogle() {
    if (this.desktop) return this.desktopGoogle();
    const { auth, fa } = F || (await load()); const p = new fa.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    const mobile = matchMedia("(pointer: coarse)").matches || navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    if (mobile) return fa.signInWithRedirect(auth, p);
    try { await fa.signInWithPopup(auth, p); }
    catch (e) { if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment", "auth/internal-error"].includes(e?.code)) await fa.signInWithRedirect(auth, p); else throw e; }
  },
  async redirectResult() { const { auth, fa } = F || (await load()); return fa.getRedirectResult(auth); },
  async signInEmail(email, pw) { const { auth, fa } = await load(); await fa.signInWithEmailAndPassword(auth, email, pw); },
  async signUpEmail(name, email, pw) { const { auth, fa } = await load(); const c = await fa.createUserWithEmailAndPassword(auth, email, pw); if (name) await fa.updateProfile(c.user, { displayName: name }); },
  async resetPassword(email) { const { auth, fa } = await load(); await fa.sendPasswordResetEmail(auth, email); },
  async signOut() { const { auth, fa } = await load(); if (unwatch) { unwatch(); unwatch = null; } await fa.signOut(auth); },
  async idToken() { if (!user) return ""; try { return await user.getIdToken(); } catch { return ""; } },

  /** Atomic read-modify-write of the progress document: fn(remote | null) returns the new copy, or null to leave it. */
  async progressTx(uid, fn) {
    const { db, fs } = F; const ref = fs.doc(db, "users", uid); let saved = null;
    await fs.runTransaction(db, async (tx) => {
      const snap = await tx.get(ref); saved = fn(snap.exists() ? await readRecord(snap.data()) : null);
      if (saved) tx.set(ref, { v: PACKED, rev: saved.rev, updated: saved.updated || 0, z: fs.Bytes.fromUint8Array(await pack(saved)) });
    });
    if (saved) this.saveProfile(saved); // not awaited: the progress itself is safe
  },
  /** live updates from other devices */
  watchProgress(cb) {
    if (!user) return; const { db, fs } = F; if (unwatch) unwatch();
    unwatch = fs.onSnapshot(fs.doc(db, "users", user.uid), (snap) => { if (snap.exists() && !snap.metadata.hasPendingWrites && !snap.metadata.fromCache) readRecord(snap.data()).then(cb, (e) => console.warn("unreadable record", e)); /* the offline cache may be older than what we merged */ });
  },
  /** Leaderboard is opt-in: only visible learners have a public profile card. */
  async saveProfile(S) {
    if (!user || !F) return; const { db, fs } = F;
    try {
      const ref = fs.doc(db, "profiles", user.uid);
      if (S.board?.visible) {
        await fs.setDoc(ref, {
          name: (S.board.name || user.displayName || (user.email || "Lernende:r").split("@")[0]).slice(0, 40),
          photo: (user.photoURL || "").slice(0, 500), known: Object.keys(S.known).length, learning: Object.keys(S.learn).length,
          streak: S.streak?.n || 0, xp: S.xp || 0, visible: true, updated: fs.serverTimestamp(),
        });
        profileOn = true;
      } else if (profileOn !== false) { await fs.deleteDoc(ref); profileOn = false; }
    } catch (e) { console.warn("profile save failed (are the latest firestore.rules published?)", e); }
  },
  /** Visible learners sorted by XP (filtered by one equality field, so no composite index is needed). */
  async leaderboard() {
    if (!user) return []; const { db, fs } = F;
    const snap = await fs.getDocs(fs.query(fs.collection(db, "profiles"), fs.where("visible", "==", true), fs.limit(1000)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.xp || 0) - (a.xp || 0));
  },
  /* ---------- daily reminder (web push via Firebase Cloud Messaging) ---------- */
  pushReady: !!import.meta.env.VITE_FIREBASE_VAPID_KEY,
  async pushGet() { if (!user || !F) return null; const { db, fs } = F; const s = await fs.getDoc(fs.doc(db, "push", user.uid)); return s.exists() ? s.data() : null; },
  /** Ask for permission, register this device's token and save the reminder hour. Throws Error("denied" | "unsupported" | …). */
  async pushOn(hour) {
    if (!user || !F) throw new Error("auth");
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("unsupported");
    const m = await import("firebase/messaging"); if (!(await m.isSupported())) throw new Error("unsupported");
    if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
    const reg = await navigator.serviceWorker.ready;
    const token = await m.getToken(m.getMessaging(), { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: reg });
    if (!token) throw new Error("token");
    const { db, fs } = F;
    await fs.setDoc(fs.doc(db, "push", user.uid), { on: true, hour: Number(hour), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin", tokens: fs.arrayUnion(token), updated: fs.serverTimestamp() }, { merge: true });
  },
  async pushHour(hour) { if (!user || !F) return; const { db, fs } = F; await fs.setDoc(fs.doc(db, "push", user.uid), { hour: Number(hour), tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin", updated: fs.serverTimestamp() }, { merge: true }); },
  /** On sign-out: stop reminders for this device only (other devices of the account keep theirs). */
  async pushForget() {
    if (!user || !F || !import.meta.env.VITE_FIREBASE_VAPID_KEY || !("Notification" in window) || Notification.permission !== "granted") return;
    try {
      const m = await import("firebase/messaging"); const reg = await navigator.serviceWorker.ready;
      const token = await m.getToken(m.getMessaging(), { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY, serviceWorkerRegistration: reg });
      const { db, fs } = F; if (token) await fs.updateDoc(fs.doc(db, "push", user.uid), { tokens: fs.arrayRemove(token) });
    } catch {}
  },
  async pushOff() { if (!user || !F) return; const { db, fs } = F; await fs.setDoc(fs.doc(db, "push", user.uid), { on: false, updated: fs.serverTimestamp() }, { merge: true }); },
  /* ---------- Wort-Duell (online, two accounts) ---------- */
  async createDuel(code, data) { const { db, fs } = F; await fs.setDoc(fs.doc(db, "duels", code), { ...data, host: user.uid, created: fs.serverTimestamp() }); },
  async getDuel(code) { const { db, fs } = F; const s = await fs.getDoc(fs.doc(db, "duels", code)); return s.exists() ? s.data() : null; },
  async updateDuel(code, fields) { const { db, fs } = F; await fs.updateDoc(fs.doc(db, "duels", code), fields); },
  watchDuel(code, cb) { const { db, fs } = F; return fs.onSnapshot(fs.doc(db, "duels", code), (s) => cb(s.exists() ? s.data() : null), () => cb(null)); },
    async readSentences(ranks) {
    if (!F) return {}; const { db, fs } = F; const out = {};
    for (let i = 0; i < ranks.length; i += 30) {
      const ids = ranks.slice(i, i + 30).map(String);
      const snap = await fs.getDocs(fs.query(fs.collection(db, "sentences"), fs.where(fs.documentId(), "in", ids)));
      snap.forEach((d) => { out[d.id] = d.data(); });
    }
    return out;
  },
  async writeSentences(map) {
    if (!user || !F) return; const { db, fs } = F;
    await Promise.all(Object.entries(map).map(([r, v]) => fs.setDoc(fs.doc(db, "sentences", String(r)), { ...v, by: user.uid }).catch(() => {})));
  },
};
