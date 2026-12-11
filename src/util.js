// Small shared helpers (one copy for all modules).
export const $ = (id) => document.getElementById(id);
export const mainEl = () => document.getElementById("main");
/** Fisher–Yates; returns a new array. */
export const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Haptic feedback where supported (15 = right, [30,40,30] = wrong). */
export const vib = (p) => { try { navigator.vibrate?.(p); } catch {} };
/** Tell screen readers the result of an answer (polite live region in index.html). */
export function announce(text) { const el = document.getElementById("live"); if (!el) return; el.textContent = ""; setTimeout(() => (el.textContent = text), 30); }
