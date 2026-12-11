// FSP readiness by exam part (Fachsprachprüfung Ärztekammer Nordrhein):
// Teil 1 Arzt-Patienten-Gespräch · Teil 2 Dokumentation · Teil 3 Arzt-Arzt-Gespräch, plus the Fachbegriffe of the atlas.
// A word counts as mastered when it is known or its memory holds ≥ 4 days (box ≥ 3); a pattern when practised once.
import * as St from "./state.js";
import { PACKS } from "./themes.js";
import PATTERNS from "./data/patterns.json";
import ATLAS from "./data/atlas.json";

const PARTS = [
  { id: "t1", title: "Teil 1 · Arzt-Patienten-Gespräch", sub: "Anamnese, Laiensprache, Untersuchung, Aufklärung", units: [0, 1, 2, 3, 4, 5, 6, 8], pats: ["anamnese", "aufklaerung", "konj"], href: "#thema/fsp-arzt" },
  { id: "t2", title: "Teil 2 · Dokumentation", sub: "Diagnostik, Arztbrief", units: [7, 9], pats: ["arztbrief", "passiv"], href: "#thema/fsp-arzt" },
  { id: "t3", title: "Teil 3 · Arzt-Arzt-Gespräch", sub: "Fallvorstellung, Krankheitsbilder, Klinikalltag", units: [10, 11], pats: ["praep", "neben"], href: "#thema/fsp-arzt" },
];
const mastered = (r) => !!St.S.known[r] || (St.S.learn[r]?.b ?? 0) >= 3;
export function readiness() {
  const pack = PACKS.find((p) => p.id === "fsp-arzt");
  const parts = PARTS.map((p) => {
    const words = p.units.flatMap((i) => pack?.units[i]?.ranks || []);
    const pats = PATTERNS.filter((x) => p.pats.includes(x.cat));
    const w = words.filter(mastered).length, q = pats.filter((x) => (St.S.pats || {})[x.id] >= 1).length;
    const pct = Math.round(((words.length ? w / words.length : 0) * 0.7 + (pats.length ? q / pats.length : 0) * 0.3) * 100);
    return { ...p, pct, detail: `${w}/${words.length} Wörter sicher · ${q}/${pats.length} Satzmuster` };
  });
  const a = Object.keys(St.S.atlas || {}).length, at = ATLAS.terms.length;
  parts.push({ id: "fb", title: "Fachbegriffe", sub: "Patientenwort → Fachbegriff → Arztbrief", pct: Math.round((a / at) * 100), detail: `${a}/${at} Begriffe gelernt`, href: "#atlas" });
  return { parts, total: Math.round(parts.reduce((s, p) => s + p.pct, 0) / parts.length) };
}
export function readinessHTML() {
  const { parts, total } = readiness();
  return `<section class="panel pad ready"><div class="panel-head"><h2>FSP-Bereitschaft</h2><span class="mono strong">${total} %</span></div>
    <ul class="readylist">${parts.map((p) => `<li><a href="${p.href}"><span class="fill"><b>${p.title}</b><span class="small muted">${p.sub} · ${p.detail}</span></span><span class="mono">${p.pct} %</span></a><div class="meter"><i style="width:${p.pct}%"></i></div></li>`).join("")}</ul>
    <p class="small muted m0">Wörter zählen als sicher, wenn sie bekannt sind oder das Gedächtnis sie mindestens 4 Tage hält. Gewichtung: 70 % Wortschatz, 30 % Satzmuster.</p></section>`;
}
