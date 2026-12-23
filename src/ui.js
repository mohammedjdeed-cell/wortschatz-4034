// Shared UI building blocks: the finish screen every exercise ends with, and the "Als Nächstes" suggestion.
import { tt, tn } from "./i18n.js";
import * as St from "./state.js";
import { icon, glyph } from "./icons.js";
import { esc } from "./visuals.js";
import ATLAS from "./data/atlas.json";

/** What to do next, skipping the exercise the learner just finished (`from` = its route). */
export function suggestNext(from = "") {
  const due = St.S.start ? St.dueDeck().length : 0;
  const atlasOpen = ATLAS.terms.length - Object.keys(St.S.atlas || {}).length;
  const options = [
    due && { href: "#karten", emo: "🗂️", title: tt`${due} ${tn(due, "Karte", "Karten")} wiederholen`, sub: tt("Fällig im Karteikasten") },
    { href: "#heute", emo: "📅", title: tt("Zurück zum Tagesplan"), sub: tt("Neue Wörter und nächster Schritt") },
    atlasOpen > 0 && { href: "#atlas/quiz", emo: "🫀", title: tt("Begriffe-Atlas abfragen"), sub: tt`${atlasOpen} Fachbegriffe noch offen` },
    { href: "#saetze", emo: "🧱", title: tt("Mit Sätzen üben"), sub: tt("Satzbau, Kasus, eigene Sätze") },
    { href: "#quiz", emo: "❓", title: tt("Schnell-Quiz"), sub: tt("10 gemischte Fragen") },
  ].filter((o) => o && !from.startsWith(o.href));
  return options[0];
}
/**
 * The finish screen: emoji, title, score bar, optional text and extra content (missed words …),
 * actions (HTML of buttons/links; the last one is the primary) and an "Als Nächstes" card.
 */
export function resultHTML({ emoji, title, ok = null, total = 0, text = "", extra = "", actions = "", next = "", from = "" }) {
  const pct = total ? Math.round((ok / total) * 100) : null;
  const nx = next === false ? null : next || suggestNext(from || location.hash);
  return `<div class="deck"><section class="panel result" aria-live="polite">
    <div class="resemo" aria-hidden="true">${glyph(emoji)}</div><h2>${esc(title)}</h2>
    ${pct !== null ? `<div class="score"><div class="meter big"><i style="width:${pct}%"></i></div><span class="mono"><b>${ok}</b> ${tt`von ${total} richtig · ${pct} %`}</span></div>` : ""}
    ${text ? `<p class="muted">${text}</p>` : ""}${extra}
    <div class="row center resact">${actions}</div></section>
    ${nx ? `<a class="panel nextcard" href="${nx.href}"><span class="lbl">${tt("Als Nächstes")}</span><span class="row gap-m"><span class="memo" aria-hidden="true">${glyph(nx.emo)}</span><span class="fill"><b>${esc(nx.title)}</b><span class="small muted">${esc(nx.sub)}</span></span>${icon("chevron-right", "chev")}</span></a>` : ""}</div>`;
}
/** Emoji for a score. */
export const scoreEmoji = (ok, total) => (total && ok / total >= 0.8 ? "🏆" : total && ok / total >= 0.5 ? "👍" : "💪");
