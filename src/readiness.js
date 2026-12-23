// FSP readiness by exam part (Fachsprachprüfung Ärztekammer Nordrhein, 3 × 20 minutes):
// Teil 1 Arzt-Patienten-Gespräch · Teil 2 Dokumentation · Teil 3 Arzt-Arzt-Gespräch, plus the Fachbegriffe of the atlas.
// Knowing words is only half of a part; the other half is doing it: finished patient simulations (S.sim). What the app
// cannot train (the talk with colleagues) stays at zero, so the score never promises more than was practised.
import { tt } from "./i18n.js";
import * as St from "./state.js";
import { PACKS } from "./themes.js";
import PATTERNS from "./data/patterns.json";
import ATLAS from "./data/atlas.json";

const PARTS = [
  { id: "t1", title: "Teil 1 · Arzt-Patienten-Gespräch", units: [0, 1, 2, 3, 4, 5, 6, 8], pats: ["anamnese", "aufklaerung", "konj"], sim: "t", simName: "Patientengespräche" },
  { id: "t2", title: "Teil 2 · Dokumentation", units: [7, 9], pats: ["arztbrief", "passiv"], sim: "d", simName: "Anamnesebögen" },
  { id: "t3", title: "Teil 3 · Arzt-Arzt-Gespräch", units: [10, 11], pats: ["praep", "neben"], simName: "Gespräch unter Kollegen" },
];
const RUNS = 3; // the latest three simulations count
const LEVEL = { unter: 0, knapp: 0.5, sicher: 1 };
/** Held in memory for ≥ 4 days after at least two reviews, or a "Kenne ich" that a later check confirmed. */
export function mastered(r) {
  const L = St.S.learn[r]; return St.S.known[r] === 2 || (!!L && (L.b ?? 0) >= 3 && (!L.f || L.f.n >= 2));
}
const hasSim = "sim" in St.fresh();
export function readiness() {
  const pack = PACKS.find((p) => p.id === "fsp-arzt");
  const runs = Object.entries(St.S.sim || {}).sort((a, b) => Number(b[0]) - Number(a[0])).map(([, x]) => x);
  const parts = PARTS.map((p) => {
    const words = p.units.flatMap((i) => pack?.units[i]?.ranks || []);
    const pats = PATTERNS.filter((x) => p.pats.includes(x.cat));
    const w = words.filter(mastered).length, q = pats.filter((x) => (St.S.pats || {})[x.id] >= 2).length;
    const last = p.sim ? runs.map((x) => x[p.sim]).filter((l) => l in LEVEL).slice(0, RUNS) : [];
    const sim = last.reduce((s, l) => s + LEVEL[l], 0) / RUNS;
    const pct = Math.round(((words.length ? w / words.length : 0) * 0.35 + (pats.length ? q / pats.length : 0) * 0.15 + sim * 0.5) * 100);
    const trained = hasSim && p.sim;
    return { ...p, pct, href: trained && last.length < RUNS ? "#patient" : "#thema/fsp-arzt",
      detail: `${tt`${w}/${words.length} Wörter sicher · ${q}/${pats.length} Satzmuster ·`} ${trained ? `${last.length}/${RUNS} ${tt(p.simName)}` : tt`${tt(p.simName)}: übt die App nicht`}` };
  });
  const a = ATLAS.terms.filter((t) => (St.S.atlas || {})[t.id] === 2).length, at = ATLAS.terms.length;
  parts.push({ id: "fb", title: "Fachbegriffe", pct: Math.round((a / at) * 100), detail: tt`${a}/${at} im Quiz richtig`, href: "#atlas/quiz" });
  return { parts, total: Math.round(parts.reduce((s, p) => s + p.pct, 0) / parts.length) };
}
export function readinessHTML() {
  const { parts, total } = readiness();
  return `<section class="panel pad ready"><div class="panel-head"><h2>${tt("FSP-Bereitschaft")}</h2><span class="mono strong">${total} %</span></div>
    <ul class="readylist">${parts.map((p) => `<li><a href="${p.href}"><span class="fill"><b>${tt(p.title)}</b><span class="small muted">${p.detail}</span></span><span class="mono">${p.pct} %</span></a><div class="meter"><i style="width:${p.pct}%"></i></div></li>`).join("")}</ul>
    <p class="small muted m0">${tt`Zählt nur, was geprüft ist. Teil 1 bis 3: 35 % Wörter, 15 % Satzmuster, 50 % Sprechen und Schreiben (deine letzten ${RUNS} Simulationen, von der KI eingeschätzt). Kein Prüfungsergebnis: Das Gespräch unter Kollegen musst du außerhalb der App üben.`}</p></section>`;
}
