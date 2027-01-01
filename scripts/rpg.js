import { supplyArt, illustrated } from "./fournitures.js";
/* Consultation commune aux offres et à l’inventaire.
 * Une fiche de lecture n’écrit jamais dans le document. L’édition et les
 * emplacements d’équipement restent sous le contrôle du système de jeu. */
import { C, MOD, esc, nrm, db, rankColor, rarColor, route, picOrIcon, cosPic, cur, fmtFull, fmtShort, levelFor, TAG_RARITY, basePrice, dealLabel } from "./shop-data.js";
import { publicHTML, rpgOf, canReadItem as canRead, canEditItem, openOriginal } from "./sources.js";

export const ic = name => `<i class="fa-solid fa-${name}" aria-hidden="true"></i>`;
export const action = (id, icon, title, attrs = "", compact = false) =>
  `<button type="button" data-a="${id}" aria-label="${esc(title)}" ${attrs}>${icon ? ic(icon) : ""}${compact ? "" : `<span>${esc(title)}</span>`}</button>`;
export const gold = (n, full = false) => `<span class="or-gold" aria-label="${fmtFull(n)} ${esc(cur())}">${ic("coins")}${full ? fmtFull(n) : fmtShort(n)} <small>${esc(cur())}</small></span>`;
export const color = x => /^#[0-9a-f]{3,8}$/i.test(x || "") ? x : "#b7c7da";
export const tone = e => `--rare:${color(e.tint || rarColor(e.rar))};--rank:${color(e.rankTint || rankColor(e.rang))}`;
const tagType = t => TAG_RARITY[t?.rarity || 0] || TAG_RARITY[0];
export const tagEntry = t => t && ({ n: t.name, desc: t.desc, rar: tagType(t)[0], tint: t.color || tagType(t)[1], privilege: t, cat: "Privilège" });
const type = e => e.kind || db().types?.find(t => t.id === e.t)?.name || e.t || "";
const plain = html => {
  const box = document.createElement("template");
  box.innerHTML = publicHTML(html).replace(/<br\s*\/?>|<\/p>/gi, "\n");
  return box.content.textContent.trim();
};
const byKey = (list, key) => list?.find(x => x.key === key)?.name || key || "";

/** Les objets Foundry gardent leur illustration. Les familles sans image
 * utilisent la planche d'illustrations, puis les icônes du module. */
const tiles = [
  /epee.*(feu|flamm|brasier|ardent)|lame.*(flam|feu)/, /\barc\b(?!ane)|longbow/, /bottes?|bottines?|souliers|chaussures|greves/,
  /cape|manteau|pas d.ombre|capuche/, /dague|poignard|stylet/, /armure|plastron|mailles|cuirasse|harnois/,
  /bouclier|pavois|egide|rondache|targe\b/, /marteau|masse d.arme/, /baton|sceptre|baguette/, /katana|sabre|rapiere|epee|lame/,
  /potion.*(soin|vie|sang)|elixir.*vie|fiole de (seve rouge|sang)/, /potion.*(mana|magie|esprit)|elixir.*mana/, /potion|elixir|antidote|regeneration alchimique/,
  /livre|codex|grimoire|atlas|manuel/, /carte (au|du|de)|parchemin|rouleau/, /coffre|malle/, /coup fantome|duelliste|lames jumelles/,
  /regeneration|guerison|benediction|soin/, /\b(?:anneaux?|bagues?|chevalieres?)\b/, /couronne|diademe/,
  /faucon|aigle|epervier|griffon/, /cheval\b|destrier|monture/, /dirigeable|aeronef|aerostat/, /drone|automate volant/, /chateau|forteresse|citadelle/
];
export function art(e, modelId = e.id) {
  if (e.privilege) return `<i class="or-tag fa-solid ${esc(e.privilege.icon || "fa-tag")}"></i>`;
  if (e.cosm) return cosPic(e);
  const fallback = e.img === "icons/svg/item-bag.svg" || e.img === globalThis.Item?.implementation?.DEFAULT_ICON;
  const own = (!fallback && e.img) || (e.id && C.picOf?.(e.id));
  if (!own || own.includes("last-horizon-catalogue/icons/")) {
    const special = illustrated.get(modelId);
    if (special) return special;
    const name = nrm(e.n);
    if (/^(?:dague|poignard|lame|sabre|epee).*(?:giv|froid|glace|glaci|cristal|hiver|gel|boreal)/.test(name))
      return '<span class="or-sprite sy-frost"></span>';
    const i = tiles.findIndex(rx => rx.test(name));
    if (i !== -1) return `<span class="or-sprite art-${Math.floor(i / 5)}" style="--ix:${i % 5 * 25}%;--iy:${[0,25,49.5,72.7,96.2][Math.floor(i/5)]}%"></span>`;
    const supply = supplyArt(name, e);
    if (supply) return supply;
  }
  const p = own ? { pic: route(own) } : picOrIcon(e);
  return `<img alt="" src="${esc(p.pic || p.icon)}" decoding="async" loading="lazy" draggable="false">`;
}
const rank = e => e.rang ? `<span class="or-rank" aria-label="Rang ${esc(e.rang)}">${esc(e.rang)}</span>` : "";
const rune = `<svg class="or-rune" viewBox="0 0 200 200" fill="none" stroke="currentColor" aria-hidden="true">
  <circle cx="100" cy="100" r="92" stroke-dasharray="1 4"/><circle cx="100" cy="100" r="86" stroke-width=".65"/>
  <path d="M100 2 194 100 100 198 6 100Z M42 42H158V158H42Z" stroke-width=".45"/>
  <circle cx="100" cy="100" r="68" stroke-dasharray="18 3 2 3" stroke-width=".55"/>
  <path d="m100 0 4 13-4 9-4-9zm0 200 4-13-4-9-4 9zm-100-100 13-4 9 4-9 4zm200 0-13 4-9-4 9-4z" fill="currentColor"/>
  </svg>${[1,2,3,4].map(() => "<i></i>").join("")}`;

export function inventoryRows(actor) {
  if (!actor || (!game.user.isGM && !actor.isOwner)) return [];
  const cfg = globalThis.MANHWA?.config?.() || {};
  const cats = new Map((globalThis.MANHWA?.categories?.() || []).map(x => [x.id, x]));
  return Array.from(actor.items?.contents || actor.items || []).filter(canRead).map(doc => {
    const s = doc.system || {}, node = cats.get(s.category);
    let root = node;
    while (root?.parent) root = root.parent;
    const eq = equipAction(doc, root, cfg);
    const e = { id: doc.flags?.[MOD]?.id, n: doc.name, img: doc.img, kind: root?.name || "Objet", cat: node?.parent?.name, sub: node?.name,
      rang: byKey(cfg.ranks, s.rank), rar: byKey(cfg.rarities, s.rarity), price: Number(s.value) || 0, elem: byKey(cfg.elements, s.element),
      origin: String(s.origin || "").startsWith("@") ? String(s.origin).split("|").pop() : byKey(cfg.origins, s.origin),
      brand: s.manufacturer, quantity: s.quantity ?? 1, equipped: eq?.active };
    return { ref: "p:" + doc.id, doc, e, eq, price: e.price };
  });
}
function equipAction(doc, root, cfg) {
  const a = doc.parent;
  if (!root || !a || !a.isOwner || !doc.isOwner || game.system.id !== "manhwa-sheet") return;
  const title = root.id === "title" || root.id === "titles";
  if (!title && !(cfg.equipment?.enabled && cfg.equipment.roots?.includes(root.id))) return;
  const key = title ? "equipTitle" : "itemEquip";
  const active = title ? (a.system.equippedTitles || [a.system.equippedTitle]).includes(doc.id) : !!doc.system.equipped;
  return { key, active };
}
export async function equip(row, ev, button) {
  if (!row?.eq || !row.doc?.isOwner || !row.doc.parent?.isOwner) return;
  const sheet = row.doc.parent.sheet;
  const action = sheet?.options?.actions?.[row.eq.key];
  const fn = typeof action === "function" ? action : action?.handler;
  if (typeof fn !== "function") return sheet?.render({ force: true });
  // La commande native applique les limites, le coût des emplacements et les règles de titres.
  await fn.call(sheet, ev, button);
}

export function itemCard({ref, e, price, doc}, selected) {
  const badge = e.equipped ? "Équipé" : `× ${fmtFull(e.quantity)}`;
  const sub = e.sub || e.cat || type(e);
  return `<button type="button" class="or-item" data-ref="${esc(ref)}" aria-pressed="${selected}" style="${tone(e)}" data-id="${esc(doc.id)}">
    <span class="or-icon">${art(e)}${rank(e)}${badge ? `<small class="or-badge">${esc(badge)}</small>` : ""}</span>
    <span class="or-cardtext"><small>${esc(e.rar || sub)}</small><strong>${esc(e.n)}</strong><span>${esc(sub)}</span></span>
    <span class="or-cost">${gold(price)}</span>
  </button>`;
}
const fact = (text, value) => (value === undefined || value === null || value === "") ? "" : `<div><dt>${esc(text)}</dt><dd>${esc(value)}</dd></div>`;
const attribute = (name, value, icon) => value ? `<section class="or-attr"><strong>${ic(icon)} ${esc(name)}</strong><p>${esc(value)}</p></section>` : "";

export function profile(row, s, editing = false) {
  const {e, doc, it} = row;
  const rpg = doc ? rpgOf(doc, { live: true }) : e.rpg;
  const desc = doc ? plain(doc.system.description) : e.desc;
  const lore = doc ? plain(doc.system.lore) : e.lore;
  const cond = doc ? plain(doc.system.condition) : e.cond;
  const lv = !doc && !e.privilege && !e.missing && levelFor(e, s);
  const path = [...new Set([type(e), e.cat, e.sub].filter(Boolean))].join("  /  ");
  const stats = (rpg?.stats || []).map(x => fact(x.label,x.value)).join("");
  const effects = (group, title, symbol) => (group || []).map(x => attribute([title, x.name].filter(Boolean).join(" · "), x.description, symbol)).join("");
  return `<div class="or-profile" style="${tone(e)}">
    <div class="or-hero"><div>${rune}${art(e, it?.catalogId)}</div>${rank(e)}</div>
    <div class="or-naming"><small>${esc(e.rar || type(e))}</small><h2>${esc(e.n)}</h2><p>${esc(path)}</p></div>
    ${desc ? `<p class="or-description">${esc(desc)}</p>` : ""}
    ${stats ? `<dl class="or-stats">${stats}</dl>` : ""}
    ${effects(rpg?.passives,"Passif","infinity")}${effects(rpg?.actives,"Actif","bolt")}
    ${attribute("Évolution",e.evo || (doc && plain(doc.system.extra?.evolution)),"arrow-trend-up")}
    ${attribute("Condition",cond,"lock-open")}
    ${e.privilege ? "<p>Débloque les rayons qui exigent cette étiquette.</p>" : ""}
    ${lore ? `<p class="or-lore">${esc(lore)}</p>` : ""}
    <dl class="or-facts">
      ${fact("Origine",e.origin)}${fact("Époque",e.epoch)}${fact("Élément",e.elem)}${fact("Saison",e.season)}
      ${fact("Fabricant",e.brand)}${fact("Niveau",e.lv)}${fact("Places",e.bag?.places)}${fact("Lot",e._unit)}
      ${doc ? fact("Quantité",e.quantity) + fact("Valeur",Number(e.price).toLocaleString("fr-FR") + " " + cur()) : ""}
      ${lv ? fact("Niveau du rayon",s.levels[lv-1]?.n || "Hors niveaux") : ""}
      ${it ? fact("Stock",it.restock ? "En réapprovisionnement" : it.stock != null && it.stock !== "" ? fmtFull(it.stock) : "Illimité")
        + fact("Limite",Number(it.limit) ? `${row.used || 0} / ${it.limit} par personnage` : "")
        + fact("Offre",dealLabel(it.deal)) + fact("Prix initial",row.price < basePrice(it) ? fmtFull(basePrice(it))+" "+cur() : "") : ""}
      ${editing && e.direct ? fact("Source",e.missing ? "Indisponible" : e.src?.startsWith("Compendium.") ? "Compendium" : "Objets du monde") : ""}
    </dl>
  </div>`;
}

/** HTML synchrone pour la fiche native. Aucun chargement de la base ni dialogue. */
export function itemProfile(doc) {
  if (!canRead(doc)) return "";
  const cfg = globalThis.MANHWA?.config?.() || {};
  const paths = globalThis.MANHWA?.categoryPath?.(doc.system.category) || [];
  const s = doc.system;
  const e = { rankTint: cfg.ranks?.find(x => x.key === s.rank)?.color, tint: cfg.rarities?.find(x => x.key === s.rarity)?.color,
    id: doc.flags?.[MOD]?.id, n: doc.name, img: doc.img, kind: paths[0] || "Objet", cat: paths.slice(1).join(" / "), rang: byKey(cfg.ranks,s.rank),
    rar: byKey(cfg.rarities,s.rarity), price: Number(s.value) || 0, quantity: s.quantity ?? 1, elem: byKey(cfg.elements,s.element),
    origin: String(byKey(cfg.origins,s.origin)).split("|").pop(), brand: s.manufacturer };
  return profile({ doc, e }, {});
}

async function showDocument(doc) {
  if (!canRead(doc)) return;
  if (typeof doc.sheet?.openItemView === "function") return doc.sheet.openItemView("read");
  await C.getDBAsync();
  const content = itemProfile(doc);
  if (!content) return;
  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["or-reader"], window: { title: "Fiche RPG", icon: "fa-solid fa-book-open" }, position: { width: 435 },
    content, rejectClose: false,
    buttons: [{ action: "close", label: "Fermer", default: true }, { action: "edit", label: "Fiche d’origine", icon: "fa-solid fa-book" }]
  });
  if (result === "edit") return openOriginal(doc);
}

function directoryItem(li) {
  const el = li instanceof HTMLElement ? li : li?.[0];
  return game.items?.get(el?.closest("[data-entry-id]")?.dataset.entryId || el?.dataset?.entryId);
}
async function sell(doc) {
  if (!game.user.isGM || doc?.documentName !== "Item" || doc.parent) return;
  const { pickBlock } = await import("./shop-gm.js");
  const block = await pickBlock();
  if (block) await (await import("./sources.js")).linkSource(block, doc.uuid);
}
Hooks.on("getItemContextOptions", (app, opts) => {
  if (game.system.id !== "manhwa-sheet") return;
  const native = doc => typeof doc?.sheet?.openItemView === "function";
  opts.push({ name: "Voir la fiche RPG", icon: ic("book-open"), condition: li => {
    const doc = directoryItem(li);
    return canRead(doc) && !native(doc);
  },
    callback: li => showDocument(directoryItem(li)) });
  if (globalThis.MANHWA?.itemReader) opts.push({ name: "Modifier l’objet", icon: ic("pen"), condition: li => {
    const doc = directoryItem(li);
    return canEditItem(doc) && native(doc);
  }, callback: li => openOriginal(directoryItem(li)) });
  if (game.user.isGM) opts.push({ name: "Mettre en vente", icon: ic("store"), callback: li => sell(directoryItem(li)) });
});
Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const doc = app.document;
  if (game.system.id !== "manhwa-sheet" || !canRead(doc)) return;
  const add = (key, label, icon, fn) => {
    app.options.actions ||= {};
    app.options.actions[key] = fn;
    controls.push({ icon: "fa-solid fa-" + icon, label, action: key, onClick: fn, visible: true });
  };
  if (typeof app.openItemView !== "function") add("lhRpgRead", "Voir la fiche RPG", "book-open", () => showDocument(doc));
  if (game.user.isGM && !doc.parent) add("lhRpgSell", "Mettre en vente", "store", () => sell(doc));
});
