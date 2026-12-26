/* Une offre directe pointe vers un Item du monde ou d'un compendium.
 * Seul son résumé marchand est enregistré dans shop avec l'offre. Aucun
 * drapeau n'est écrit sur la source, aucun article ajouté au catalogue. */
import { C, MOD, db, editShop, esc, nrm, route, uid } from "./shop-data.js";

const publicFields = ["description", "condition", "lore"];

/* L'analyse dans un template inerte évite de charger les images ou liens.
 * Les informations réservées au MJ ne font pas partie du descriptif de vente. */
export function publicHTML(value) {
  if (typeof value !== "string" || !value) return "";
  const t = document.createElement("template");
  t.innerHTML = value;
  t.content.querySelectorAll(".secret, .gm-only, [data-secret], [data-gm-only], [hidden], script, style, iframe, object, embed, template").forEach(el => el.remove());
  return t.innerHTML;
}

/** Résumé lisible de la fiche Manhwa. Les bonus désactivés ne comptent pas. */
export function rpgOf(item) {
  const s = item?.system || {};
  const cfg = globalThis.MANHWA?.config?.() || {};
  const stats = [], passives = [], actives = [];
  const add = (label, value) => {
    if (value !== undefined && value !== null && String(value).trim()) stats.push({ label, value: String(value) });
  };
  if (Number(s.level) > 1) add("Niveau", s.level);
  if (Number(s.slots) > 0) add("Places", s.slots);
  if (Number(s.capacity) > 0) add("Capacité", s.capacity);
  if (s.ammoMode !== "off" && Number(s.ammo?.max) > 0) add("Munitions", s.ammo.max);
  if (s.cost) add("Coût", s.cost);
  if (s.range) add("Portée", s.range);
  if (s.execution) add("Exécution", s.execution);
  if (s.bonusMode !== "off") {
    const bonuses = Array.isArray(s.bonuses) && s.bonuses.length ? s.bonuses :
      Object.entries(s.stats || {}).map(([stat, value]) => ({ stat, value }));
    for (const bonus of bonuses) {
      const n = Number(bonus?.value);
      if (!bonus?.stat || !Number.isFinite(n) || !n) continue;
      const label = cfg.stats?.find(st => st.key === bonus.stat)?.name || bonus.stat;
      const value = `${n > 0 ? "+" : ""}${n.toLocaleString("fr-FR")}${bonus.pct ? " %" : ""}`;
      if (bonus.passive) passives.push({ name: label, description: `${value} même sans équipement` });
      else add(label, value);
    }
  }
  if (s.formula) actives.push({ name: "Jet", description: String(s.formula) });
  return { stats, passives, actives };
}

const supported = doc => doc?.documentName === "Item" && !doc.parent && !doc.isEmbedded
  && game.system.id === "manhwa-sheet" && doc.type === "item";
const validUUID = uuid => typeof uuid === "string" && /^(?:Item\.[\w-]+|Compendium\.[\w-]+\.[\w-]+(?:\.Item)?\.[\w-]+)$/.test(uuid);

async function resolve(uuid) {
  if (!game.user.isGM || !validUUID(uuid)) return null;
  try {
    const doc = await fromUuid(uuid);
    return supported(doc) && doc.uuid === uuid ? doc : null;
  } catch { return null; }
}

/* Pas de copie du système, des notes libres, des droits, des effets ou des
 * flags dans les réglages partagés. Liste explicite des champs marchands. */
async function summary(doc, id) {
  const database = db();
  const place = await C.placeOf(doc, database);
  const fields = C.entryFromItem(doc, database, place);
  const e = { id, direct: true, src: doc.uuid, n: doc.name, t: fields.t, cat: fields.cat,
    sub: fields.sub || "", rang: fields.rang, rar: fields.rar, price: Math.max(0, Math.round(Number(fields.price) || 0)),
    desc: fields.desc || "", rpg: fields.rpg || rpgOf(doc) };
  for (const key of ["img", "elem", "origin", "lore", "cond"]) if (typeof fields[key] === "string" && fields[key]) e[key] = fields[key];
  if (doc.system?.manufacturer) e.brand = String(doc.system.manufacturer);
  return e;
}

const active = () => game.user.isGM && (game.users.activeGM?.id || game.user.id) === game.user.id;
const allOffers = s => (s.blocks || []).flatMap(b => b.items || []).filter(it => it.source?.direct);
const stable = value => JSON.stringify(value, (k, v) => v && typeof v === "object" && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v);

export async function linkSource(blockId, uuid) {
  if (!game.user.isGM) return null;
  if (game.system.id !== "manhwa-sheet") return ui.notifications.warn("Les offres directes nécessitent le système Manhwa Sheet.");
  const doc = await resolve(uuid);
  if (!doc) {
    ui.notifications.warn("Choisis un objet du monde ou d’un compendium d’objets compatible. Les objets des personnages restent dans leur inventaire.");
    return null;
  }
  if (!db().items.length) await C.getDBAsync();
  const id = "SRC-" + uid(), k = uid();
  const source = await summary(doc, id);
  let price = null;
  if (!source.price) {
    const amount = await foundry.applications.api.DialogV2.prompt({
      window: { title: "Prix de l’offre" }, classes: ["bq-dlg", "bq-form"], rejectClose: false,
      content: `<div class="bq-f"><label>Prix pour « ${esc(source.n)} »<input required type="number" step="1" min="0" name="amount" placeholder="0 pour offrir"></label><small>Ce prix s’applique uniquement à cette offre.</small></div>`,
      ok: { label: "Créer l’offre", callback: (ev, btn) => btn.form.elements.amount.value }
    });
    if (amount === null || amount === undefined || amount === "" || !Number.isSafeInteger(+amount) || +amount < 0) return null;
    price = +amount;
  }
  let reason;
  const added = await editShop(s => {
    const block = s.blocks.find(b => b.id === blockId);
    if (!block) { reason = "Ce bloc n’existe plus."; return false; }
    const duplicate = s.blocks.find(b => b.items?.some(it => it.source?.src === uuid));
    if (duplicate) { reason = `Cet objet est déjà proposé dans « ${duplicate.name} ».${duplicate.id === blockId ? "" : " Déplace son offre pour changer de bloc."}`; return false; }
    (block.items ||= []).push({ k, id, source, price, stock: null, max: null, limit: 0, pct: 0, deal: null, verified: false });
  });
  if (!added) { if (reason) ui.notifications.warn(esc(reason)); return null; }
  ui.notifications.info(`« ${esc(source.n)} » ajouté à la boutique.${price === null ? " Le prix suit la fiche." : ""}`);
  return k;
}

export async function openSource(e) {
  if (!game.user.isGM) return;
  const doc = await resolve(e?.src);
  if (!doc) return ui.notifications.warn("L’objet lié est introuvable.");
  return doc.sheet?.render(true);
}

/* Lecture en dehors du verrou de stock, écriture sur les offres encore en
 * place. Ne jamais restaurer les prix, stocks ou offres supprimés entretemps. */
export async function refreshSources(only = null, quiet = false) {
  if (!game.user.isGM) return 0;
  const list = allOffers(game.settings.get(MOD, "shop") || {}).filter(it => !only || only.has(it.source.src));
  if (!list.length) {
    if (!quiet) ui.notifications.info("Aucune offre liée à actualiser.");
    return 0;
  }
  if (!db().items.length) await C.getDBAsync();
  const updates = new Map();
  let missing = 0;
  for (const { id, source } of list) {
    const doc = await resolve(source.src);
    let next;
    if (!doc) { next = { ...source, missing: true }; missing++; }
    else next = await summary(doc, id);
    if (stable(source) !== stable(next)) updates.set(id, { previous: source, next });
  }
  if (updates.size) await editShop(s => {
    let changed = false;
    for (const offer of allOffers(s)) {
      const change = updates.get(offer.id);
      if (!change || stable(offer.source) !== stable(change.previous)) continue;
      offer.source = change.next;
      changed = true;
    }
    return changed;
  });
  if (!quiet) ui.notifications.info(`${list.length} offre(s) vérifiée(s), ${missing} source(s) introuvable(s).`);
  return missing;
}

const pending = new Set();
let timer;
function schedule(uuid) {
  if (!uuid) return;
  clearTimeout(timer);
  pending.add(uuid);
  timer = setTimeout(() => {
    const ids = new Set(pending);
    pending.clear();
    refreshSources(ids, true).catch(err => console.warn(MOD, "Actualisation des offres", err));
  }, 300);
}

export function registerSources() {
  Hooks.once("ready", () => {
    if (active()) refreshSources(null, true).catch(err => console.warn(MOD, "Actualisation des offres", err));
  });
  for (const event of ["updateItem", "deleteItem", "createItem"]) Hooks.on(event, doc => {
    if (active() && !doc.parent && allOffers(game.settings.get(MOD, "shop") || {}).some(it => it.source.src === doc.uuid)) schedule(doc.uuid);
  });
}

/* À la caisse, le MJ relit le document au lieu d'utiliser la vignette du
 * joueur. Si son prix, son rang ou son descriptif ont changé, il faut
 * confirmer la nouvelle offre avant de payer. */
export async function linkedItemData(e) {
  if (!game.user.isGM) throw new Error("Un MJ doit remettre l’objet.");
  const offer = allOffers(game.settings.get(MOD, "shop") || {}).find(it => it.id === e.id);
  if (!offer || offer.source.src !== e.src) throw new Error("Cette offre n’existe plus.");
  const doc = await resolve(offer.source.src);
  if (!doc) { schedule(e.src); throw new Error("Objet lié introuvable."); }
  const fresh = await summary(doc, e.id);
  if (stable(fresh) !== stable(offer.source) || stable(offer.source) !== stable(e)) {
    schedule(e.src);
    throw new Error("L’objet a changé. Vérifie la nouvelle offre.");
  }
  return cleanCopy(doc, e);
}

/* Manhwa Sheet 1.79 : les champs de jeu sont conservés sans l'identité, les
 * permissions, les états d’équipement ni les données privées d'autres modules. */
function cleanCopy(doc, e) {
  const s = doc.toObject().system || {};
  const system = {};
  const primitives = ["category", "rank", "rarity", "value", "level", "element", "cost", "range", "execution",
    "origin", "manufacturer", "capacity", "slots", "equippable", "fx", "imgPos", "imgSize", "bonusMode", "slotCost", "formula", "ammoMode"];
  for (const key of primitives) if (["number", "string", "boolean"].includes(typeof s[key])) system[key] = s[key];
  for (const key of publicFields) if (typeof s[key] === "string") system[key] = publicHTML(s[key]);
  if (Array.isArray(s.bonuses)) system.bonuses = s.bonuses.filter(b => b?.stat).map(b => ({
    stat: String(b.stat), value: Number(b.value) || 0, pct: !!b.pct, passive: !!b.passive
  }));
  if (s.stats) system.stats = Object.fromEntries(Object.entries(s.stats).filter(([, v]) => typeof v === "number"));
  if (s.ammo) system.ammo = { value: Number(s.ammo.max) || 0, max: Number(s.ammo.max) || 0 };
  system.quantity = 1;
  system.equipped = false;
  return { name: doc.name, type: doc.type, img: doc.img, system,
    flags: { [MOD]: { id: e.id, t: e.t, cat: e.cat, sub: e.sub, rang: e.rang, rar: e.rar, price: e.price } } };
}

/** Sélection MJ. Seul l’index du compendium choisi est chargé, puis l’Item cliqué. */
export async function pickSource(blockId) {
  if (!game.user.isGM) return null;
  const packs = Array.from(game.packs?.values?.() ?? []).filter(p => p.documentName === "Item");
  const content = `<div class="bq-f bq-link">
    <div class="r2">
      <label>Provenance<select name="collection"><option value="">Objets du monde</option>${packs.map(p => `<option value="${esc(p.collection)}">${esc(p.metadata?.label || p.collection)}</option>`).join("")}</select></label>
      <label>Rechercher<input type="search" name="query" placeholder="Nom ou dossier…" autocomplete="off"></label>
    </div>
    <small>Clique sur un objet pour le proposer au prix de sa fiche. Tu peux ensuite modifier l’offre.</small>
    <div class="bq-link-list"></div>
    <div class="bq-link-foot"><button type="button" data-page="-1">Précédent</button><span aria-live="polite"></span><button type="button" data-page="1">Suivant</button></div>
  </div>`;
  let selected = null;
  await foundry.applications.api.DialogV2.wait({
    window: { title: "Lier un objet Foundry", icon: "fa-solid fa-link" }, classes: ["bq-dlg", "bq-form", "bq-source-choice"],
    position: { width: 580 }, rejectClose: false, content, buttons: [{ action: "close", label: "Annuler" }],
    render: (event, dlg) => {
      const root = (dlg.element || dlg).querySelector(".bq-link");
      const select = root.querySelector("select"), search = root.querySelector("input"), list = root.querySelector(".bq-link-list");
      const [prev, next] = root.querySelectorAll("[data-page]");
      const limit = 8;
      let page = 0, index = [], revision = 0;
      const paint = () => {
        const q = nrm(search.value);
        const rows = q ? index.filter(row => row.search.includes(q)) : index;
        const pages = Math.ceil(rows.length / limit);
        prev.disabled = page === 0;
        next.disabled = page + 1 >= pages;
        root.querySelector(".bq-link-foot span").textContent = rows.length ? `${page + 1} / ${pages} · ${rows.length} objet(s)` : "Aucun objet";
        list.innerHTML = rows.slice(page * limit, (page + 1) * limit).map(row =>
          `<button type="button" data-uuid="${esc(row.uuid)}"><img alt="" src="${esc(route(row.img || "icons/svg/item-bag.svg"))}" loading="lazy"><span>${esc(row.name)}</span><small>${esc(row.folder)}</small></button>`).join("")
          || "<p>Aucun objet compatible. Essaie un autre nom ou un autre compendium.</p>";
      };
      const load = async () => {
        const token = ++revision;
        const pack = packs.find(p => p.collection === select.value);
        index = []; page = 0;
        prev.disabled = next.disabled = true;
        list.textContent = "Chargement…";
        try {
          const rows = pack ? await pack.getIndex() : game.items;
          if (token !== revision) return;
          for (const r of rows.values()) {
            if (r.type && r.type !== "item") continue;
            const folder = r.folder?.name || (pack ? pack.folders : game.folders)?.get?.(r.folder)?.name || "";
            const uuid = pack ? (pack.getUuid?.(r._id || r.id) || `Compendium.${pack.collection}.Item.${r._id || r.id}`) : r.uuid;
            if (validUUID(uuid)) index.push({ uuid, name: r.name, img: r.img, folder, search: nrm(`${r.name} ${folder}`) });
          }
          index.sort((a, b) => a.name.localeCompare(b.name, "fr", { numeric: true }));
          paint();
        } catch { if (token === revision) list.textContent = "Impossible de charger ce compendium."; }
      };
      select.addEventListener("change", load);
      search.addEventListener("input", () => { page = 0; paint(); });
      search.addEventListener("keydown", ev => { if (ev.key === "Enter") ev.preventDefault(); });
      for (const b of [prev, next]) b.addEventListener("click", () => { page += Number(b.dataset.page); paint(); });
      list.addEventListener("click", ev => {
        const button = ev.target.closest("button[data-uuid]");
        if (!button || selected) return;
        selected = button.dataset.uuid;
        dlg.close();
      });
      load();
    }
  });
  return selected ? linkSource(blockId, selected) : null;
}
