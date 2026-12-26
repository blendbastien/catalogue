/* Boutique 3.13 — mondes d'origine et époques : la Fiche fait foi.
 * La Fiche (Configuration › Éveil & origines) tient la liste des mondes (Origines) et des époques ; la Boutique les lit par MANHWA.worlds() / MANHWA.epochs().
 * Rien ne disparaît : un monde ou une époque que la Fiche ne connaît pas encore (listes du catalogue, objets déjà étiquetés) reste proposé, à la suite.
 * Sans la Fiche, ou avec une Fiche plus ancienne (avant 1.68), on retombe sur les listes du catalogue. */
const EPO_ORDER = ["Antique", "Médiéval", "Renaissance", "Moderne", "Futuriste", "Fantasy", "Intemporel", "Inconnu"];
const EPO_COL = { Antique: "#e0a86a", Médiéval: "#b9c3d6", Renaissance: "#e9cf8e", Moderne: "#5ee0ff", Futuriste: "#b18cff", Fantasy: "#7bd88f", Intemporel: "#d4d8e2", Inconnu: "#9aa0b0" };
const low = s => String(s ?? "").trim().toLowerCase();
const fiche = fn => { try { const l = globalThis.MANHWA?.[fn]?.(); return Array.isArray(l) ? l.filter(x => x?.name) : []; } catch (e) { return []; } };
const uniq = list => { const seen = new Set(), out = []; for (const n of list) { const k = low(n); if (!n || seen.has(k)) continue; seen.add(k); out.push(n); } return out; };
const fr = (a, b) => String(a).localeCompare(String(b), "fr");

/** noms des mondes : ceux de la Fiche dans son ordre, puis ceux que seul le catalogue connaît (ordre alphabétique) */
export function worldNames(d) { const f = fiche("worlds").map(w => w.name); const own = [...(d?.worlds || []).map(w => w.name || w), ...(d?.items || []).map(e => e.origin).filter(Boolean)]; const known = new Set(f.map(low)); return uniq([...f, ...uniq(own).filter(n => !known.has(low(n))).sort(fr)]); }
/** couleur d'un monde : celle de la Fiche si elle le connaît, sinon celle du catalogue */
export function worldColor(n, d) { const f = fiche("worlds").find(w => low(w.name) === low(n) || w.key === n); if (f?.color) return f.color; return (d?.worlds || []).find(w => low(w.name || w) === low(n))?.color || "#7cc4ff"; }
const epoOrder = d => uniq([...fiche("epochs").map(e => e.name), ...EPO_ORDER, ...(d?.epochs || []).map(x => x.name || x)]);
/** rang d'une époque dans l'ordre du temps (celui de la Fiche d'abord) */
export function epoIdx(n, d) { if (!n) return 9999; const i = epoOrder(d).findIndex(x => low(x) === low(n)); return i < 0 ? 600 : i; }
export function epochNames(d) { const all = uniq([...fiche("epochs").map(e => e.name), ...(d?.epochs || []).map(x => x.name || x), ...(d?.items || []).map(e => e.epoch).filter(Boolean)]); return all.sort((a, b) => epoIdx(a, d) - epoIdx(b, d) || fr(a, b)); }
export function epochColor(n) { const f = fiche("epochs").find(e => low(e.name) === low(n) || e.key === n); return f?.color || EPO_COL[n] || "#c9ced8"; }

/* ───────── 3.14 : lieux d'origine (galaxie › système › planète › lune) — c'est la Fiche (1.69) qui tient l'arbre et le sélecteur ───────── */
const escH = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** la boîte à outils des lieux de la Fiche ; null avec une Fiche plus ancienne (on garde alors la liste déroulante) */
export const places = () => { try { const M = globalThis.MANHWA; return (M?.apiVersion >= 3 && typeof M.places?.pick === "function") ? M.places : null; } catch (e) { return null; } };
const PASS = new Map();
Hooks.on("manhwaPlaces", () => PASS.clear()); Hooks.on("manhwaWorlds", () => PASS.clear());
/** l'objet (son monde `origin`) passe-t-il le filtre `w` ? Un filtre « galaxie » laisse passer tout ce qu'elle contient. */
export function worldPass(origin, w) {
  if (!w) return true; if (w === "__none") return !origin; if (!origin) return false;
  const P = places(); if (!P) return origin === w;
  const k = `${origin}\u0001${w}`; let r = PASS.get(k);
  if (r === undefined) { try { r = !!P.within(origin, w); } catch (e) { console.debug("last-horizon-catalogue", e); r = origin === w; } PASS.set(k, r); }
  return r;
}
/** bouton du filtre « Monde » : pastille de couleur + nom du lieu choisi */
export function worldButton(w, d, attrs = "", all = "Tous les mondes") {
  const P = places(); const i = w && w !== "__none" ? P?.info(w) : null; const name = !w ? all : w === "__none" ? "(sans monde)" : (i?.name || w);
  const tip = i?.path?.length > 1 ? i.path.join(" › ") : "Monde d'origine : galaxie, système, planète ou lune";
  return `<button type="button" class="bq-b sm bq-wbtn${w ? " on" : ""}" ${attrs} data-tooltip="${escH(tip)}" style="--wc:${escH(i?.color || (w && w !== "__none" ? worldColor(w, d) : "#8a8f9e"))}"><i class="bq-wdot"></i><span>${escH(name)}</span><i class="fa-solid fa-chevron-down"></i></button>`;
}
/** ouvre le sélecteur de la Fiche ; rend la valeur, "" (tous), "__none" (sans monde) ou undefined (fermé sans choisir) */
export async function pickWorld(cur, d) {
  const P = places(); if (!P) return undefined;
  const extra = [...worldNames(d).map(n => ({ value: n, name: n, color: worldColor(n, d) })), { value: "__none", name: "(sans monde)", color: "#8a8f9e" }];
  return P.pick({ value: cur || "", title: "Monde d'origine", noneLabel: "Tous les mondes", extra });
}
