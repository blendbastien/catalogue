/* Boutique 3.0 — données et règles : blocs choisis par le MJ, offres (stock partagé, réductions, offres groupées, limites),
 * niveaux (Novice → Mythique, par personnage, fixés par le MJ), étiquettes, groupes MJ, historique, achats exécutés par le MJ.
 * Le cœur du module (base du Catalogue, création d'objet, relais MJ) est passé par main.js via initShop(core). */
import { collections, starterBlock } from "./collections.js";
export const MOD = "last-horizon-catalogue";
import { CAT_BG, CAT_ICONS } from "./catbg.js";
export const C = {};   /* cœur : getDB, getDBAsync, itemData, buyMapping, withLock, actorLock, gmDo, GM_HANDLERS, picOf, iconPath, esc, msParties */
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const uid = () => foundry.utils.randomID(10);
export const nrm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/* ── montants : abrégés (10,2 M), le montant exact au survol ── */
// Réutiliser les deux formateurs pour toute la grille et ses prix.
const whole = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export const fmtFull = n => whole.format(Math.round(Number(n) || 0));
export function fmtShort(n) {
  n = Math.round(Number(n) || 0);
  const a = Math.abs(n);
  if (a < 100000) return whole.format(n);
  const [factor, suffix] = a < 1e6 ? [1e3, "k"] : a < 1e9 ? [1e6, "M"] : a < 1e12 ? [1e9, "Md"] : [1e12, "B"];
  const v = n / factor;
  return (v < 100 ? decimal : whole).format(Math.round(v * 10) / 10) + " " + suffix;
}
/** montant avec pièce d'or 3D */
export const coin = (cur = "G") => `<i class="bq-coin" aria-hidden="true"><b>${esc(String(cur).slice(0, 1))}</b></i>`;
export const money = (n, cur = "G", cls = "") => { const t = String(fmtShort(n)); const m = t.match(/^(.*?\d)\s*([^\d\s]+)$/);
  return `<span class="bq-money ${cls}" data-tooltip="${fmtFull(n)} ${esc(cur)}"><span class="n">${esc(m ? m[1] : t)}</span>${m ? `<u class="sx">${esc(m[2])}</u>` : ""}${coin(cur)}</span>`; };

/* ── niveaux : nom, couleur, rang et rareté maximum (modifiables par le MJ) ── */
export const LEVELS_DEFAULT = [
  { n: "Novice", c: "#9ca3af", rank: "F", rar: "Commun" }, { n: "Débutant", c: "#7dd3fc", rank: "E", rar: "Commun+" }, { n: "Apprenti", c: "#5eead4", rank: "D", rar: "Peu Commun" },
  { n: "Intermédiaire", c: "#4ade80", rank: "C", rar: "Rare" }, { n: "Confirmé", c: "#a3e635", rank: "B", rar: "Très Rare" }, { n: "Avancé", c: "#c084fc", rank: "A", rar: "Épique" },
  { n: "Expert", c: "#f472b6", rank: "S", rar: "Légendaire" }, { n: "Maître", c: "#fb923c", rank: "SS", rar: "Mythique" }, { n: "Légendaire", c: "#fbbf24", rank: "SSS", rar: "Codex" },
  { n: "Mythique", c: "#ffffff", rank: "SSS", rar: "Artefact" }
];
export const TAG_RARITY = [["Commune", "#9ca3af"], ["Rare", "#38bdf8"], ["Épique", "#c084fc"], ["Légendaire", "#fbbf24"], ["Mythique", "#ff5f8a"]];
export const newShop = () => ({ v: 1, blocks: collections.map(starterBlock), tags: [], groups: [], levels: foundry.utils.deepClone(LEVELS_DEFAULT), event: "", priceGrid: null });

/* ── réglages ── */
export function registerShopSettings() {
  const S = (k, o) => game.settings.register(MOD, k, o);
  S("shop", { scope: "world", config: false, type: Object, default: newShop() });
  S("shopLog", { scope: "world", config: false, type: Object, default: { list: [] } });
  S("signal", { scope: "world", config: false, type: Object, default: { name: "Signal Quotidien", cycles: [] } });
  S("ticker", { scope: "world", config: false, type: Object, default: { custom: [], off: [] } });
  // Compatibilité des anciens modules. Ce réglage n’active plus aucun écran.
  S("catalogPublic", { scope: "world", config: false, type: Boolean, default: true });
  S("lockedMode", { name: "Objets et blocs verrouillés", hint: "Ce que voit un joueur quand son niveau ou ses étiquettes ne suffisent pas.", scope: "world", config: true, type: String, choices: { hide: "Cachés (défaut)", show: "Visibles avec « Niveau X requis » / « Étiquette requise »" }, default: "hide" });
  S("tickerOn", { name: "Bandeau défilant (nouvelles du cosmos)", scope: "world", config: true, type: Boolean, default: true });
  S("shopSkill", { name: "Compétence qui permet d'acheter", hint: "Nom exact de la compétence sur la fiche. Sans elle, le personnage peut consulter mais pas acheter. Vide = tout le monde peut acheter.", scope: "world", config: true, type: String, default: "Accès à la Boutique" });
}
/* 3.7 — événements : ceux du catalogue plus ceux de la suite (Fiche Manhwa : MANHWA.seasonEvents, dont ceux ajoutés par le MJ) */
export function suiteSeasons() { const out = new Map(); const k = n => nrm(n);
  for (const x of db().seasons || []) { const n = x.name || x; if (n) out.set(k(n), { name: n, icon: x.icon, color: x.color }); }
  for (const e of Object.values(globalThis.MANHWA?.seasonEvents || {})) if (!out.has(k(e.name))) out.set(k(e.name), { name: e.name, icon: e.icon, color: e.color, accent: e.accent });
  return [...out.values()]; }
/* 3.7 — groupes : ce sont les Groupes MJ de la Fiche Manhwa (une seule liste pour la suite) dès que la Fiche les a repris */
export const gmShared = () => { try { const M = globalThis.MANHWA; if (!M?.gmGroups) return false; return M.gmGroupsReady ? !!M.gmGroupsReady() : !!game.settings.get("manhwa-sheet", "gmGroupsMig"); } catch (e) { return false; } };
const sharedGroups = () => { const G = globalThis.MANHWA.gmGroups; return G.list().map(g => ({ id: g.id, name: g.name, color: g.color, icon: g.icon, members: G.members(g) })); };
/* Le rendu ne modifie aucun rayon. La vue ne copie que la racine pour
 * résoudre la saison et les groupes. L’API et les écritures restent isolées. */
export function readShop() {
  const s = game.settings.get(MOD, "shop");
  const o = s && typeof s === "object" ? { ...s } : newShop();
  o.blocks ||= []; o.tags ||= []; o.groups ||= []; if (!Array.isArray(o.levels) || o.levels.length !== 10) o.levels = foundry.utils.deepClone(LEVELS_DEFAULT);
  if (gmShared()) o.groups = sharedGroups();
  if (o.event === "@world") { o.eventRaw = "@world"; o.event = o.eventResolved = (() => { try { return globalThis.MANHWA?.season?.()?.eventName || ""; } catch (e) { return ""; } })(); }   /* événement = celui de la saison du monde */
  return o;
}
export const shop = () => foundry.utils.deepClone(readShop());
const SHOP_LOCK = `set:${MOD}.shop`;
/** modifie la boutique (MJ) sous verrou ; fn(shop) rend false pour ne rien écrire */
export async function editShop(fn) { if (!game.user.isGM) return false; return C.withLock(SHOP_LOCK, async () => { const s = shop(); const r = await fn(s); if (r === false) return false;
  await writeShop(s); return true; }); }
async function writeShop(s) {
  if (gmShared()) s.groups = foundry.utils.deepClone(game.settings.get(MOD, "shop")?.groups || []);
  if (s.eventRaw !== undefined) { if (s.event === s.eventResolved) s.event = s.eventRaw; } delete s.eventRaw; delete s.eventResolved;   /* les groupes partagés ne s'écrivent que dans la Fiche */
  await game.settings.set(MOD, "shop", s);
}

/* ── personnages ── */
export const shopOf = a => ({ lv: 1, tags: [], bought: {}, ...(a?.flags?.[MOD]?.shop || {}) });
export const levelOf = a => Math.max(1, Math.min(10, Number(a?.flags?.[MOD]?.shop?.lv) || 1));
export const myActors = () => game.user.isGM ? game.actors.filter(a => a.type === "character" && a.hasPlayerOwner) : game.actors.filter(a => a.type === "character" && a.isOwner);
export function hasShopSkill(a) { const want = nrm(game.settings.get(MOD, "shopSkill") || ""); if (!want) return true; return !!a?.items?.some(i => nrm(i.name) === want || i.flags?.[MOD]?.id === "SK-0001"); }
/** étiquettes d'un personnage : données par le MJ ou achetées, plus celles liées à un titre / succès présent sur la fiche */
export function tagsOf(a, s = readShop()) { const own = new Set(shopOf(a).tags || []); for (const t of s.tags) if (t.title && a?.items?.some(i => nrm(i.name) === nrm(t.title))) own.add(t.id); return s.tags.filter(t => own.has(t.id)); }
export const inGroup = (a, gid, s = readShop()) => !!s.groups.find(g => g.id === gid)?.members?.includes(a?.uuid);

/* L’index métier et les deux tables d’ordre ne vivent que pour la
 * révision courante. Une édition du delta invalide aussi la grille des prix. */
let _db = null, _dbKey = null, _idx = null, rankOrder, rarityOrder;
let customIds = [];
const emptyDB = { items: [], ranks: [], rars: [], types: [], cats: [] };
const positions = (rows, key) => {
  const order = new Map();
  for (const [i, row] of (rows || []).entries()) if (!order.has(row[key])) order.set(row[key], i);
  return order;
};
export function db() {
  const key = String(game.settings.get(MOD, "delta") || "");
  if (_db && _dbKey === key) return _db;
  customIds = [];
  const d = C.snapshot ? C.snapshot(customIds) : C.getDB?.();
  if (!d) return emptyDB;
  _db = d; _dbKey = key; _idx = null; _grid = null;
  rankOrder = positions(d.ranks, "id");
  rarityOrder = positions(d.rars, "name");
  return d;
}
export function dbDirty() {
  _db = _dbKey = _idx = rankOrder = rarityOrder = _grid = null;
}
/* Index séparé. Le catalogue, le Signal et le Gacha gardent leurs propres
 * identifiants. Le lien disparaît quand la dernière offre est retirée. */
let sourceSettings = null, sourceIndex = new Map();
function sourceById(id) {
  const raw = game.settings.get(MOD, "shop");
  if (sourceSettings !== raw) {
    sourceSettings = raw;
    sourceIndex = new Map();
    for (const b of raw?.blocks || []) for (const it of b.items || []) {
      if (!it.source?.direct || it.source.id !== it.id) continue;
      const e = foundry.utils.deepClone(it.source);
      if (!e.price && (it.price == null || it.price === "")) { e.noPrice = true; e.missing = true; }
      sourceIndex.set(it.id, e);
    }
  }
  return sourceIndex.get(id);
}
export function entry(id) {
  if (typeof id === "string" && id.startsWith("SRC-")) {
    const source = sourceById(id);
    if (source) return source;
  }
  if (!_idx) {
    const d = db();
    if (!_db) return null;
    _idx = new Map();
    for (const e of d.items || []) _idx.set(e.id, e);
  }
  return _idx.get(id) || null;
}
// Les sélecteurs de la boutique ne parcourent que les assortiments et les
// ajouts du MJ. Les anciennes références restent lisibles via entry et l’API.
const assortments = new Map(collections.flatMap(c => c.rows.map(([id]) => [id, c.name])));
export const assortmentOf = id => assortments.get(id) || "Autres modèles";
export function shopModels({ unlisted = false, selected = [] } = {}) {
  db();
  const ids = new Set(assortments.keys());
  for (const id of customIds) ids.add(id);
  for (const id of selected) ids.add(id);
  if (unlisted) {
    for (const b of readShop().blocks) for (const it of b.items || []) ids.delete(it.catalogId || it.id);
  }
  return Array.from(ids, entry).filter(e => e && !e.direct);
}
export function rankIdx(r) {
  if (!rankOrder) db();
  return rankOrder?.get(r) ?? 0;
}
export function rarIdx(r) {
  if (!rarityOrder) db();
  return rarityOrder?.get(r) ?? 0;
}
/* 3.2 : couleurs d'affichage façon jeu vidéo (lisibles sur fond sombre) ; repli sur celles du catalogue */
export const RANK_UI = { F: "#9aa6bf", E: "#58e08a", D: "#3fb4ff", C: "#9b7bff", B: "#ff6fb5", A: "#ff9a3c", S: "#ffd23f", SS: "#ff4d5e", SSS: "#ffe680" };
export const RAR_UI = { "Ordinaire": "#8a93a6", "Commun": "#c9d1dd", "Commun+": "#8ff0b0", "Peu Commun": "#3ddc84", "Rare": "#3fb4ff", "Très Rare": "#6f7dff", "Épique": "#c06bff",
  "Légendaire": "#ffb31a", "Mythique": "#ff3d5a", "Proto": "#2ee6e6", "Codex": "#ffe9a3", "Nihil": "#e6ecff", "Oméga": "#ff2d8a", "Artefact": "#fff6d6" };
export const tierClass = r => ["S", "SS", "SSS"].includes(r) ? r : (["A", "B"].includes(r) ? "hi" : "lo");
export const rankColor = r => RANK_UI[r] || (db().ranks || []).find(x => x.id === r)?.color || "#c8ced8";
export const rarColor = r => RAR_UI[r] || (db().rars || []).find(x => x.name === r)?.color || "#9ca3af";
export const iconUrl = k => route(C.iconPath?.(k));
export const cur = () => db().meta?.cur || "G";
export const route = p => { p = String(p || ""); if (!p || /^(https?:|data:|blob:|\/)/.test(p)) return p; try { return foundry.utils.getRoute(p); } catch (e) { return "/" + p; } };
export const catSlug = (t, c) => `${t}|${c}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const TYPE_ICON3D = {}; for (const k of Object.keys(CAT_BG)) { const t = k.split("|")[0]; TYPE_ICON3D[t] ||= catSlug(t, k.slice(t.length + 1)); }
const icon3d = slug => route(`modules/${MOD}/icons2d/${slug}.svg`);
/** image d'un objet : l'icône 3D de sa catégorie (repli : celle du type) */
export function picOrIcon(e) { if (!e) return { pic: icon3d(TYPE_ICON3D.item || "item-consommables"), m3d: true };
  const pic = e.img || C.picOf?.(e.id); if (pic) return { pic: route(pic) };
  const sl = catSlug(e.t, e.cat); if (CAT_ICONS.has(sl)) return { pic: icon3d(sl), m3d: true }; if (TYPE_ICON3D[e.t]) return { pic: icon3d(TYPE_ICON3D[e.t]), m3d: true };
  const d = db();
  const c = (d.cats || []).find(c => c.type === e.t && c.name === e.cat); const ic = e.icon || c?.subs?.find(s => s.name === e.sub)?.icon || c?.icon || (d.types || []).find(t => t.id === e.t)?.icon; return { icon: route(C.iconPath?.(ic)) }; }
/** 3.11 : visuel d'un cosmétique (sticker, aperçu du fond d'écran, ou icône dans la couleur de sa famille) */
export function cosPic(e) { if (!e?.cosm) return ""; if (e.img) return `<img class="bq-cosp" src="${esc(route(e.img))}" alt="" loading="lazy">`;
  if (e.ccss) return `<span class="bq-cosw" style="background:${esc(e.ccss)}"></span>`; return `<i class="bq-cosi fa-solid ${esc(e.cicon || "fa-wand-sparkles")}" style="--cc:${esc(e.ccol || "#ff9ad5")}"></i>`; }
export const cosOwned = (a, e) => !!(a && e?.cosm && globalThis.MANHWA?.cosmetics?.owns(a, e.cosm));
/** fond de carte : motif de la famille + teinte de la catégorie */
export function catBg(e) { const v = CAT_BG[`${e?.t}|${e?.cat}`] || CAT_BG[Object.keys(CAT_BG).find(k => k.startsWith(`${e?.t}|`))] || ["dots", 210]; return { cls: `cbg cf-${v[0]}`, style: `--cbh:${v[1]}` }; }
export const catIcon3d = (t, c) => { const sl = catSlug(t, c); return CAT_ICONS.has(sl) ? icon3d(sl) : ""; };
/** niveau minimum pour un objet selon le tableau des niveaux (11 = jamais) */
export function levelFor(e, s = readShop()) { const r = rankIdx(e?.rang), q = rarIdx(e?.rar); for (let i = 0; i < s.levels.length; i++) { const L = s.levels[i]; if (r <= rankIdx(L.rank) && q <= rarIdx(L.rar)) return i + 1; } return 11; }

/* ── prix : réduction de l'offre × promotion du bloc, puis offre groupée (« 2e à −50 % », « 2e offert », pack) ── */
export function unitPrice(it, b) { const base = basePrice(it);
  let p = base * (1 - (Number(it.pct) || 0) / 100); if (b?.promo?.on) p *= 1 - (Number(b.promo.pct) || 0) / 100; return Math.max(0, Math.round(p)); }
export function basePrice(it) {
  if (it.tag || (it.source && it.price != null && it.price !== "")) return Number(it.price) || 0;
  return Number(entry(it.id)?.price) || 0;
}
export function totalPrice(it, b, q) { q = Math.max(0, Math.floor(q)); const u = unitPrice(it, b); const d = it.deal; if (!d || !d.k || q < 2) return u * q;
  const n = Math.max(2, Number(d.n) || 2), pc = Math.max(0, Math.min(100, Number(d.pct) || 0));
  if (d.k === "nth") { const k = Math.floor(q / n); return u * (q - k) + Math.round(u * (1 - pc / 100)) * k; }
  if (d.k === "pack") { const k = Math.floor(q / n); return Math.round(u * n * (1 - pc / 100)) * k + u * (q % n); }
  return u * q; }
export function dealLabel(d) { if (!d?.k) return ""; const n = Number(d.n) || 2, pc = Number(d.pct) || 0; if (d.k === "nth") return pc >= 100 ? `${n}e offert` : `${n}e à −${pc} %`; if (d.k === "pack") return `Pack de ${n} : −${pc} %`; return ""; }
export function promoLeft(p) { if (!p?.on) return ""; const d = Number(p.days) || 0, h = Number(p.hours) || 0; if (d > 1) return `${d} jours`; if (d === 1 && h) return `${h} h`; if (d === 1) return "Dernier jour"; return h ? `${h} h` : ""; }

/* ── accès : bloc et objet pour un personnage ── */
export function blockAccess(a, b, s = readShop(), asPlayer = false) {
  if (!asPlayer && game.user.isGM && !a) return { ok: true };
  if (b.hidden) return { ok: false, why: "hidden", silent: true };
  if (b.event && nrm(b.event) !== nrm(s.event)) return { ok: false, why: "event", silent: true };
  const to = b.to || {}; if ((to.actors?.length || to.groups?.length) && !(to.actors || []).includes(a?.uuid) && !(to.groups || []).some(g => inGroup(a, g, s))) return { ok: false, why: "target", silent: true };
  const lv = levelOf(a); if ((Number(b.lv) || 1) > lv) return { ok: false, why: "lv", need: Number(b.lv) };
  if (b.tags?.length) {
    const own = new Set(tagsOf(a, s).map(t => t.id));
    const miss = b.tags.filter(t => !own.has(t));
    if (miss.length) return { ok: false, why: "tag", tags: miss };
  }
  return { ok: true };
}
export function itemAccess(a, it, s = readShop(), article = null, asPlayer = false) {
  if (it.tag || (!asPlayer && game.user.isGM && !a)) return { ok: true };
  const need = levelFor(article || entry(it.id), s);
  return need > levelOf(a) ? { ok: false, why: "lv", need } : { ok: true };
}

// Le MJ sans fiche peut aussi consulter les offres publiques d’un novice.
// Cette visite ne crée aucun acteur temporaire et n’expose aucun modèle manquant.
export function visibleFor(a, s = shop(), mode = game.settings.get(MOD, "lockedMode"), asPlayer = false) {
  const full = !asPlayer && game.user.isGM && !a;
  const out = [];
  for (const b of s.blocks) {
    const ba = blockAccess(a, b, s, asPlayer);
    if (!ba.ok && (ba.silent || mode === "hide")) continue;
    const items = [];
    for (const it of b.items || []) {
      const e = it.tag ? null : entry(it.id);
      if (!it.tag && (!e || e.missing)) {
        if (full) items.push({it, e, lock:null});
        continue;
      }
      const ia = ba.ok ? itemAccess(a, it, s, e, asPlayer) : ba;
      if (!ia.ok && mode === "hide") continue;
      items.push({it, e, lock: ia.ok ? null : ia});
    }
    if (items.length || full) out.push({b, lock: ba.ok ? null : ba, items});
  }
  return out;
}
export const findItem = (s, k) => { for (const b of s.blocks) { const it = (b.items || []).find(x => x.k === k); if (it) return { b, it }; } return null; };
export const blocksWith = (s, id) => s.blocks.filter(b => (b.items || []).some(x => x.id === id || (id && x.catalogId === id)));

/* ── achat (exécuté chez le MJ, une opération à la fois) ── */
/* Le montant présenté est une condition d'achat, jamais la source du prix.
 * Le MJ refait le calcul avec la boutique courante sous verrou. */
export function quote(it, b, q) {
  const count = it.tag || entry(it.id)?.cosm ? 1 : Number(q);
  return { k: it.k, q: count, expected: totalPrice(it, b, count), offerId: it.tag || it.id };
}
export async function buy(actor, lines, asPlayer = false) {
  if (!actor) return { ok: false, msg: "Aucun personnage." };
  const current = readShop();
  const order = lines.map(l => {
    const f = findItem(current, l.k);
    if (!f) return { k: l.k, q: l.q };
    const x = quote(f.it, f.b, l.q);
    return { ...x, expected: l.expected ?? x.expected, offerId: l.offerId ?? x.offerId };
  });
  const r = await C.gmDo("shopBuy", { actor: actor.uuid, lines: order, asPlayer });
  if (r?.msg) ui.notifications[r.ok ? "info" : "warn"](r.msg); return r;
}
async function handleBuy({ actor: uuid, lines, asPlayer }, userId) {
  const user = game.users.get(userId); const actor = await fromUuid(uuid); if (!user || !actor) return { ok: false, msg: "Personnage introuvable." };
  if (actor.documentName !== "Actor") return { ok: false, msg: "Personnage invalide." };
  // Un client ne peut que demander des contrôles supplémentaires.
  const checkPlayer = !user.isGM || asPlayer === true;
  if (checkPlayer && (!game.settings.get(MOD, "playersCanOpen") || !game.settings.get(MOD, "playersCanBuy"))) return { ok: false, msg: "Les achats sont fermés." };
  if (!user.isGM && !actor.testUserPermission(user, "OWNER")) return { ok: false, msg: "Ce personnage n'est pas à toi." };
  if (checkPlayer && !hasShopSkill(actor)) return { ok: false, msg: `Il faut la compétence « ${game.settings.get(MOD, "shopSkill")} » pour acheter.` };
  if (!Array.isArray(lines) || !lines.length) return { ok: false, msg: "Rien à acheter." };
  await C.getDBAsync(); const M = C.buyMapping(); const cr = cur();
  return C.actorLock(actor, () => C.withLock(SHOP_LOCK, async () => {
    const s = shop(); const st = shopOf(actor); const bought = { ...(st.bought || {}) }; const plan = []; let total = 0;
    const keys = new Set();
    for (const l of lines) {
      if (!l || typeof l.k !== "string" || keys.has(l.k) || !Number.isSafeInteger(l.q) || l.q < 1)
        return { ok: false, msg: "Quantité invalide ou ligne en double." };
      keys.add(l.k);
      const f = findItem(s, l.k); if (!f) return { ok: false, msg: "Une offre n'existe plus." }; const { b, it } = f; const e = it.tag ? null : entry(it.id);
      if (!it.tag && (!e || e.missing)) return { ok: false, msg: e?.noPrice ? "Prix à confirmer par le MJ." : "Objet introuvable." };
      if (it.tag && !s.tags.some(t => t.id === it.tag)) return { ok: false, msg: "Étiquette introuvable." };
      if (l.offerId !== undefined && l.offerId !== (it.tag || it.id)) return { ok: false, msg: "L’offre a changé." };
      if (checkPlayer) { const ba = blockAccess(actor, b, s); if (!ba.ok) return { ok: false, msg: `« ${b.name} » n'est pas accessible.` }; const ia = itemAccess(actor, it, s); if (!ia.ok) return { ok: false, msg: `Niveau insuffisant pour ${e?.n}.` }; }
      const name = it.tag ? (s.tags.find(t => t.id === it.tag)?.name || "Étiquette") : e.n;
      if (it.tag && (st.tags || []).includes(it.tag)) return { ok: false, msg: `Tu as déjà l'étiquette « ${name} ».` };
      const q = it.tag || e?.cosm ? 1 : l.q;
      if (e?.cosm) { const CA = globalThis.MANHWA?.cosmetics; if (!CA) return { ok: false, msg: "Manhwa Sheet est requis pour les cosmétiques." }; if (e.cosm.startsWith("phone:") && !game.users.some(u => !u.isGM && actor.testUserPermission(u, "OWNER"))) return { ok: false, msg: `${name} : ce personnage n'a pas de joueur (le téléphone se débloque pour un joueur).` }; if (CA.owns(actor, e.cosm) || plan.some(p => p.e?.cosm === e.cosm)) return { ok: false, msg: `${name} : déjà débloqué.` }; }
      if (it.stock != null && it.stock !== "" && Number(it.stock) < q) return { ok: false, msg: Number(it.stock) > 0 ? `Plus que ${it.stock} × ${name} en stock.` : `${name} : épuisé.` };
      if (Number(it.limit) > 0 && (bought[it.k] || 0) + q > Number(it.limit)) return { ok: false, msg: `${name} : limite de ${it.limit} par personnage.` };
      const price = totalPrice(it, b, q);
      if (!Number.isSafeInteger(price) || price < 0 || !Number.isSafeInteger(total + price) ||
          ((it.source || l.expected !== undefined) && price !== l.expected))
        return { ok: false, msg: "Le prix a changé. Vérifie le panier avant de confirmer." };
      total += price; plan.push({ b, it, e, q, price, name }); bought[it.k] = (bought[it.k] || 0) + q; }
    /* Résoudre toutes les sources avant la première écriture. Une offre
     * cassée ou modifiée ne doit pas débiter le reste du panier. */
    for (const p of plan) {
      if (p.it.tag || p.e.cosm) continue;
      try { p.data = await C.itemData(p.e, M, db()); }
      catch (err) {
        console.warn(MOD, "Article indisponible", err);
        return { ok: false, msg: "Objet indisponible ou modifié. Vérifie les offres avant de réessayer." };
      }
      if (!p.data) return { ok: false, msg: "Gabarit d’objet introuvable." };
      p.stack = foundry.utils.hasProperty(p.data, "system.quantity");
      if (!p.stack && p.q > 50) return { ok: false, msg: "Limite de 50 exemplaires pour cet objet non empilable." };
    }
    const goldPath = M.actorGoldPath, gold = Number(foundry.utils.getProperty(actor, goldPath));
    const debit = total > 0 && M.deduct !== false;
    if (debit && !Number.isFinite(gold)) return { ok: false, msg: "Portefeuille introuvable sur la fiche." };
    if (debit && gold < total && checkPlayer) return { ok: false, msg: `Fonds insuffisants : ${fmtFull(gold)} ${cr} pour ${fmtFull(total)} ${cr}.` };
    const made = [], unlocked = [], newTags = [...(st.tags || [])];
    let stockWritten = false, paid = false, limitsWritten = false;
    try {
      const limited = plan.filter(p => p.it.stock != null && p.it.stock !== "");
      if (limited.length) {
        for (const p of limited) p.it.stock = Number(p.it.stock) - p.q;
        await writeShop(s);
        stockWritten = true;
      }
      if (debit) {
        const updated = await actor.update({ [goldPath]: gold - total });
        if (updated === false || updated === null) throw new Error("Paiement refusé.");
        paid = true;
      }
      for (const p of plan) {
        if (p.it.tag) { if (!newTags.includes(p.it.tag)) newTags.push(p.it.tag); continue; }
        if (p.e?.cosm) {
          if (await globalThis.MANHWA.cosmetics.unlock(actor, p.e.cosm, true) === false) throw new Error("Déblocage refusé.");
          unlocked.push(p.e.cosm);
          continue;
        }
        if (p.stack) foundry.utils.setProperty(p.data, "system.quantity", p.q);
        const batch = p.stack ? [p.data] : Array.from({ length: p.q }, () => foundry.utils.deepClone(p.data));
        const docs = await actor.createEmbeddedDocuments("Item", batch);
        const ids = (docs || []).map(doc => doc?.id).filter(Boolean);
        made.push(...ids);
        if (ids.length !== batch.length) throw new Error("Remise incomplète.");
      }
      const updated = await actor.update({ [`flags.${MOD}.shop.bought`]: bought, [`flags.${MOD}.shop.tags`]: newTags });
      if (updated === false || updated === null) throw new Error("Limites non enregistrées.");
      limitsWritten = true;
      await logAdd({ id: uid(), t: Date.now(), u: userId, un: user.name, a: actor.uuid, an: actor.name,
        lines: plan.map(p => ({ k: p.it.k, b: p.b.id, bn: p.b.name, id: p.it.id || null, tag: p.it.tag || null,
          cosm: p.e?.cosm || null, n: p.name, q: p.q, price: p.price })), total, debited: paid, items: made });
    } catch (err) {
      console.warn(MOD, "Achat interrompu", err);
      /* Les restaurations sont indépendantes : même si l'une échoue,
       * tenter les autres et signaler au MJ le besoin de vérification. */
      let incomplete = false;
      const restore = async fn => {
        try { const r = await fn(); if (r === false || r === null) incomplete = true; }
        catch (error) { incomplete = true; console.error(MOD, "Restauration", error); }
      };
      if (made.length) await restore(() => actor.deleteEmbeddedDocuments("Item", made));
      for (const id of unlocked) await restore(() => globalThis.MANHWA.cosmetics.unlock(actor, id, false));
      if (paid) await restore(() => actor.update({ [goldPath]: gold }));
      if (limitsWritten) {
        const prior = { ...st.bought };
        for (const p of plan) if (!(p.it.k in prior)) prior[`-=${p.it.k}`] = null;
        await restore(() => actor.update({ [`flags.${MOD}.shop.bought`]: prior, [`flags.${MOD}.shop.tags`]: st.tags || [] }));
      }
      if (stockWritten) await restore(async () => {
        const fresh = shop();
        for (const p of plan) {
          const f = findItem(fresh, p.it.k);
          if (f && f.it.stock != null && f.it.stock !== "") f.it.stock = Number(f.it.stock) + p.q;
        }
        await writeShop(fresh);
      });
      if (incomplete) ui.notifications.error("Achat interrompu. Vérifie le stock et l’inventaire du personnage.");
      return { ok: false, msg: incomplete ? "Restauration incomplète. Préviens le MJ." : "Achat annulé. Le stock et le paiement sont rétablis." };
    }
    if (game.settings.get(MOD, "chatOnBuy")) Promise.resolve().then(() => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), whisper: game.users.filter(u => u.isGM || actor.testUserPermission(u, "OWNER")).map(u => u.id),
      content: `<div class="bq-chat"><b>◆ Boutique</b><br>${esc(actor.name)} achète ${plan.map(p => `<b>${esc(p.name)}</b>${p.q > 1 ? ` ×${p.q}` : ""}`).join(", ")}${total ? ` — ${fmtFull(total)} ${esc(cr)}` : ""}</div>` })).catch(err => console.warn(MOD, err));
    return { ok: true, total, msg: `${plan.map(p => `${p.name}${p.q > 1 ? ` ×${p.q}` : ""}`).join(", ")} → ${actor.name}${total ? ` (${fmtFull(total)} ${cr})` : ""}.` };
  }));
}

/* ── historique (MJ) ── */
const LOG_LOCK = `set:${MOD}.shopLog`;
export const shopLog = () => foundry.utils.deepClone(game.settings.get(MOD, "shopLog")?.list || []);
async function logAdd(e) { await C.withLock(LOG_LOCK, async () => { const l = shopLog(); l.push(e); while (l.length > 2000) l.shift(); await game.settings.set(MOD, "shopLog", { list: l }); }); }
/** annule un achat : rembourse, retire les objets créés, remet le stock et les limites, retire les étiquettes achetées */
export async function undo(id) {
  if (!game.user.isGM) return;
  return C.withLock(`undo:${MOD}:${id}`, () => undoOnce(id));
}
async function undoOnce(id) {
  const e = shopLog().find(x => x.id === id); if (!e || e.undone) return;
  const actor = await fromUuid(e.a).catch(() => null); const M = C.buyMapping();
  if (actor) await C.actorLock(actor, async () => {
    const ids = (e.items || []).filter(i => actor.items.get(i)); if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
    for (const l of e.lines) if (l.cosm) await globalThis.MANHWA?.cosmetics?.unlock(actor, l.cosm, false);
    if (e.total && (e.debited ?? (M.deduct !== false))) { const g = Number(foundry.utils.getProperty(actor, M.actorGoldPath)); if (Number.isFinite(g)) await actor.update({ [M.actorGoldPath]: g + e.total }); }
    const st = shopOf(actor); const bought = { ...(st.bought || {}) }; for (const l of e.lines) bought[l.k] = Math.max(0, (bought[l.k] || 0) - l.q);
    const tags = (st.tags || []).filter(t => !e.lines.some(l => l.tag === t)); await actor.update({ [`flags.${MOD}.shop.bought`]: bought, [`flags.${MOD}.shop.tags`]: tags });
  });
  await editShop(s => { for (const l of e.lines) { const f = findItem(s, l.k); if (f && f.it.stock != null && f.it.stock !== "") f.it.stock = Number(f.it.stock) + l.q; } });
  await C.withLock(LOG_LOCK, async () => { const l = shopLog(); const x = l.find(y => y.id === id); if (x) x.undone = Date.now(); await game.settings.set(MOD, "shopLog", { list: l }); });
  ui.notifications.info(`Achat annulé : ${e.an} remboursé de ${fmtFull(e.total)} ${cur()}.`);
}

/* ── MJ : niveaux et étiquettes des personnages ── */
export async function setLevel(a, lv) { if (!game.user.isGM || !a) return; await a.update({ [`flags.${MOD}.shop.lv`]: Math.max(1, Math.min(10, Number(lv) || 1)) }); }
export async function setTags(a, tags) { if (!game.user.isGM || !a) return; await a.update({ [`flags.${MOD}.shop.tags`]: [...new Set(tags)] }); }

/* ── grille de prix (anomalies) : prix conseillé = base du rang × multiplicateur de rareté, tolérance en % ── */
/* grille par défaut tirée du catalogue lui-même : médiane des prix par rang, puis multiplicateur médian de chaque rareté */
let _grid = null;
export const GRID_DEFAULT = () => { if (_grid) return foundry.utils.deepClone(_grid); const items = (db().items || []).filter(e => Number(e.price) > 0); const med = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  const rank = {}; for (const r of db().ranks || []) rank[r.id] = Math.round(med(items.filter(e => e.rang === r.id).map(e => Number(e.price)))) || 0;
  const rar = {}; for (const r of db().rars || []) { const v = med(items.filter(e => e.rar === r.name && rank[e.rang]).map(e => Number(e.price) / rank[e.rang])); rar[r.name] = v ? Math.round(v * 100) / 100 : 1; }
  _grid = { tol: 75, rank, rar }; return foundry.utils.deepClone(_grid); };
export function gridPrice(e, g) { if (!e || !g) return null; const b = Number(g.rank?.[e.rang]); if (!b) return null; const m = Number(g.rar?.[e.rar]) || 1; return Math.round(b * m); }
export function anomalies(s = shop()) {
  const g = s.priceGrid || GRID_DEFAULT(); const out = []; const seen = new Map();
  for (const b of s.blocks) for (const it of b.items || []) { if (it.tag) continue; const e = entry(it.id); const w = [];
    if (!e || e.missing) { out.push({ b, it, e, w: [e?.noPrice ? "Prix à confirmer" : e?.direct ? "Source introuvable" : "Article introuvable"] }); continue; }
    if (seen.has(it.id)) w.push(`Aussi dans « ${seen.get(it.id)} »`); else seen.set(it.id, b.name);
    const gp = gridPrice(e, g); const p = basePrice(it); if (gp && (p < gp * (1 - g.tol / 100) || p > gp * (1 + g.tol / 100))) w.push(`Prix ${fmtShort(p)} hors grille (conseillé ${fmtShort(gp)})`);
    if (!p) w.push("Prix à 0"); if (!String(e.desc || "").trim()) w.push("Pas de description");
    if (it.stock != null && it.stock !== "" && Number(it.stock) <= 0) w.push("Épuisé");
    if (levelFor(e, s) > 10) w.push("Aucun niveau ne l'autorise");
    if (w.length) out.push({ b, it, e, w, gp }); }
  return out;
}

export function initShopData() {
  C.GM_HANDLERS.shopBuy = handleBuy;
  for (const hook of ["createSetting", "updateSetting", "deleteSetting"]) Hooks.on(hook, st => {
    if (st.key === `${MOD}.delta`) dbDirty();
    if (st.key === `${MOD}.shop`) sourceSettings = null;
  });
}
