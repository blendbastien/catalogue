import { worldItem, worldItemLabel, catalogOffer } from "./sources.js";
/* Boutique 4.0 — outils du MJ : rayons, offres, modèles d’objets, et la fenêtre « Gestion de la Boutique »
 * (personnages, étiquettes, groupes, niveaux, historique, contrôle des prix, bandeau, options, Signal Quotidien). */
import { readShop, shopModels, picOrIcon, gmShared, suiteSeasons, hasShopSkill, unitPrice, totalPrice, basePrice } from "./shop-data.js";
import { MOD, C, esc, nrm, uid, fmtFull, fmtShort, money, shop, editShop, shopOf, levelOf, setLevel, setTags, tagsOf, entry, db, cur, rankColor, rarColor, findItem, shopLog, undo, anomalies, GRID_DEFAULT, TAG_RARITY, LEVELS_DEFAULT, dealLabel } from "./shop-data.js";
import { THEMES } from "./themes.js";
import { department } from "./departments.js";
import { art, color } from "./rpg.js";
import { BASE, SCOPES, tickerCfg, saveTicker, newMsg } from "./ticker.js";
import { signalCfg, editSignal, newCycle, cycleMembers, advance, frieze } from "./signal.js";
const { ApplicationV2, DialogV2 } = foundry.applications.api;

const pcs = () => game.actors.filter(a => a.type === "character" && a.hasPlayerOwner).sort((a, b) => a.name.localeCompare(b.name, "fr"));
const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(l)}</option>`;
async function form(title, content, { width = 560, icon = "fa-solid fa-pen", ok = "Enregistrer", render } = {}) {
  if (!game.user.isGM) return null;
  return DialogV2.prompt({ window: { title, icon }, classes: ["bq-dlg", "bq-form", "bqm-dialog"],
    position: { width: Math.min(width, window.innerWidth - 24) }, rejectClose: false,
    content: `<div class="bqm-formbody">${content}</div>`, render,
    ok: { label: ok, icon: "fa-solid fa-check", callback: (ev, btn) => { const f = btn.form; const o = {}; for (const el of f.elements) { if (!el.name) continue; if (el.type === "checkbox") { if (el.dataset.multi) { (o[el.name] ||= []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; } else o[el.name] = el.value; } return o; } } });
}

const TAG_ICONS = ["fa-tag", "fa-tags", "fa-star", "fa-crown", "fa-gem", "fa-medal", "fa-trophy", "fa-award", "fa-certificate", "fa-ribbon", "fa-heart", "fa-shield", "fa-shield-halved", "fa-khanda", "fa-wand-magic-sparkles", "fa-hat-wizard", "fa-dragon", "fa-skull", "fa-ghost", "fa-fire", "fa-bolt", "fa-snowflake", "fa-leaf", "fa-sun", "fa-moon", "fa-meteor", "fa-rocket", "fa-satellite", "fa-earth-europe", "fa-key", "fa-lock", "fa-unlock", "fa-scroll", "fa-book", "fa-flask", "fa-hammer", "fa-gear", "fa-coins", "fa-sack-dollar", "fa-store", "fa-cart-shopping", "fa-gift", "fa-ticket", "fa-handshake", "fa-user-shield", "fa-users", "fa-people-group", "fa-paw", "fa-feather", "fa-eye", "fa-mask", "fa-music", "fa-palette", "fa-compass", "fa-map", "fa-anchor", "fa-ship", "fa-car", "fa-house", "fa-building", "fa-chess-knight", "fa-chess-queen", "fa-dice", "fa-infinity", "fa-hourglass-half", "fa-seedling", "fa-tree", "fa-water", "fa-mountain", "fa-biohazard", "fa-radiation", "fa-microchip", "fa-robot", "fa-atom", "fa-dna"];
/* ── rayon ── */
export async function editBlock(bid) {
  const s = shop(); const b = s.blocks.find(x => x.id === bid) || { id: null, name: "Nouveau rayon", desc: "", icon: "fa-box-open", color: "#e9cf8e", lv: 1, tags: [], to: { actors: [], groups: [] }, event: "", hidden: false, promo: { on: false, pct: 20, label: "", days: 3, hours: 0 }, items: [] };
  const p = b.promo || {};
  // Conserver les restrictions déjà enregistrées quand une cible est hors ligne
  // ou n'est plus disponible dans la liste actuelle.
  const checks = (name, options, selected = []) => {
    selected = Array.isArray(selected) ? selected : [];
    const choices = new Map(options.map(x => [x.key, x]));
    for (const id of selected) if (!choices.has(id)) choices.set(id, { key: id, label: `Indisponible · ${id}` });
    return [...choices.values()].map(({ key, label, face, icon }) =>
      `<label class="ck"><input type="checkbox" name="${name}" data-multi="1" value="${esc(key)}"${selected.includes(key) ? " checked" : ""}>
       ${face ? `<img src="${esc(face)}" alt="" loading="lazy">` : icon ? `<i class="fa-solid ${esc(icon)}"></i>` : ""}<span>${esc(label)}</span></label>`).join("");
  };
  const labels = checks("tags", s.tags.map(t => ({ key: t.id, label: t.name, icon: t.icon || "fa-tag" })), b.tags);
  const groups = checks("groups", s.groups.map(g => ({ key: g.id, label: g.name, icon: "fa-people-group" })), b.to?.groups);
  const actors = checks("actors", pcs().map(a => ({ key: a.uuid, label: a.name, face: a.img })), b.to?.actors);
  const events = new Set(suiteSeasons().map(e => e.name));
  if (b.event) events.add(b.event);
  const content = `<div class="bq-f">
    <div class="r2"><label>Nom du rayon<input name="name" value="${esc(b.name)}" required></label>
    <label>Niveau minimum<select name="lv">${s.levels.map((L, i) => opt(i + 1, `${i + 1} · ${L.n}`, Number(b.lv || 1) === i + 1)).join("")}</select></label></div>
    <label>Description<input name="desc" value="${esc(b.desc || "")}" placeholder="Présentation du rayon"></label>
    <div class="r3"><label>Icône Font Awesome<input name="icon" value="${esc(b.icon || "")}" placeholder="fa-box-open"></label><label>Couleur<input type="color" name="color" value="${esc(b.color || "#e9cf8e")}"></label>
      <label>Événement<select name="event">${opt("", "Toute l’année", !b.event)}${[...events].map(e => opt(e, e, b.event === e)).join("")}</select></label></div>
    <label class="ck"><input type="checkbox" name="hidden"${b.hidden ? " checked" : ""}> Masquer ce rayon à tous les joueurs</label>
    <details class="bqm-sub"${b.tags?.length || b.to?.actors?.length || b.to?.groups?.length ? " open" : ""}>
      <summary>Accès au rayon</summary>
      <fieldset><legend>Étiquettes requises</legend>
        ${labels ? `<small>Le personnage doit posséder toutes les étiquettes cochées.</small><div class="cols">${labels}</div>` : "<small>Crée tes premières étiquettes depuis la gestion de la boutique.</small>"}
      </fieldset>
      <fieldset><legend>Groupes et personnages</legend><small>Sans sélection, tous les personnages qui remplissent les conditions ont accès au rayon.</small>
        <div class="cols">${groups + actors || "<small>Aucun groupe ou personnage disponible.</small>"}</div>
      </fieldset>
    </details>
    <details class="bqm-sub"${p.on ? " open" : ""}><summary>Promotion${p.on ? " en cours" : ""}</summary>
      <label class="ck"><input type="checkbox" name="pOn"${p.on ? " checked" : ""}> Activer une réduction sur tout le rayon</label>
      <div class="r3"><label>Réduction (%)<input type="number" name="pPct" min="0" max="100" value="${Number(p.pct) || 0}"></label>
        <label>Jours restants<input type="number" name="pDays" min="0" value="${Number(p.days) || 0}"></label>
        <label>Heures du dernier jour<input type="number" name="pHours" min="0" max="24" value="${Number(p.hours) || 0}"></label></div>
      <label>Texte du ruban<input name="pLabel" value="${esc(p.label || "")}" placeholder="Soldes d’hiver"></label>
      <small>En jeu, règle le temps restant en jours puis en heures. La promotion se termine quand les deux valeurs atteignent zéro.</small>
    </details></div>`;
  const r = await form(bid ? `Rayon · ${b.name}` : "Nouveau rayon", content, { width: 640, icon: "fa-solid fa-layer-group" }); if (!r) return;
  const days = Math.max(0, Number(r.pDays) || 0), hours = Math.max(0, Number(r.pHours) || 0);
  const nb = { name: r.name || "Rayon", desc: r.desc, icon: r.icon || "fa-box-open", color: r.color, lv: Number(r.lv) || 1, event: r.event || "", tags: r.tags || [], to: { actors: r.actors || [], groups: r.groups || [] }, hidden: !!r.hidden,
    promo: { on: !!r.pOn && (days > 0 || hours > 0), pct: Math.max(0, Math.min(100, Number(r.pPct) || 0)), label: r.pLabel || "", days, hours } };
  const id = bid || uid();
  const saved = await editShop(x => {
    if (bid) { const t = x.blocks.find(y => y.id === bid); if (!t) return false; Object.assign(t, nb); }
    else x.blocks.push({ id, items: [], ...nb });
  });
  return saved ? id : null;
}
export async function pickBlock(fromId) {
  const choices = shop().blocks.filter(b => b.id !== fromId);
  if (!choices.length) {
    ui.notifications.warn(fromId ? "Crée un autre rayon pour déplacer cette offre." : "Crée d’abord un rayon.");
    return null;
  }
  const r = await form(fromId ? "Déplacer l’offre" : "Ajouter à un rayon",
    `<label>Rayon<select name="b">${choices.map(b => opt(b.id, b.name)).join("")}</select></label>`,
    { width: 380, ok: fromId ? "Déplacer" : "Ajouter", icon: fromId ? "fa-solid fa-right-left" : "fa-solid fa-plus" });
  return r?.b || null;
}

/* ── offre ── */
export async function editOffer(k) {
  const s = shop(), f = findItem(s, k);
  if (!f) return;
  const { it, b } = f, e = it.tag ? null : entry(it.id), deal = it.deal || {};
  const name = e?.n || s.tags.find(t => t.id === it.tag)?.name || it.id || "Objet absent";
  const price = (value, label, placeholder = "") => `<label>${label}<input type="number" name="price" min="0" value="${esc(value ?? "")}" placeholder="${esc(placeholder)}"></label>`;
  const num = v => v === "" || v == null ? null : Math.max(0, Math.floor(Number(v) || 0));
  const pct = v => Math.min(100, num(v) || 0);
  const changes = values => ({
    stock: num(values.stock), max: num(values.max), limit: num(values.limit) || 0,
    pct: pct(values.pct), restock: !!values.restock, verified: !!values.verified,
    deal: values.dk ? { k: values.dk, n: Math.max(2, num(values.dn) || 2), pct: pct(values.dp) } : null,
    ...(it.tag ? { price: num(values.price) || 0 } : e?.direct ? { price: num(values.price) } : {})
  });
  const content = `<div class="bq-f">
    <div class="bqm-offer-name"><b>${esc(name)}</b><small>${esc(b.name)}${b.promo?.on ? ` · Rayon à −${pct(b.promo.pct)} %` : ""}</small></div>
    ${it.tag ? price(it.price, "Prix de l’étiquette") : e?.direct ? price(it.price, `Prix dans cette offre (${esc(cur())})`, e.price ? `Prix de la fiche · ${fmtFull(e.price)}` : "Prix à préciser") : ""}
    ${e?.direct ? e.price ? "<small>Le prix de l’offre laisse la fiche d’origine intacte. Vide ce champ pour suivre le prix de la fiche.</small>" :
      "<small>La fiche ne précise aucun prix. Saisis un montant, même 0 pour un don. Si le champ reste vide, l’offre sera suspendue.</small>" : e ? `<small>Prix de référence · ${money(e.price,cur())}</small>` : ""}
    <div class="r3"><label>Stock disponible<input type="number" name="stock" min="0" placeholder="Illimité" value="${esc(it.stock ?? "")}"></label>
      <label>Stock après réassort<input type="number" name="max" min="0" placeholder="Aucun" value="${esc(it.max ?? "")}"></label>
      <label>Limite par personnage<input type="number" name="limit" min="0" placeholder="Sans limite" value="${Number(it.limit) || ""}"></label></div>
    <div class="r2"><label>Réduction (%)<input type="number" name="pct" min="0" max="100" value="${pct(it.pct)}"></label>
      <label>Offre groupée<select name="dk">${opt("", "Aucune", !deal.k)}${opt("nth", "Remise sur le dernier", deal.k === "nth")}${opt("pack", "Remise sur tout le lot", deal.k === "pack")}</select></label></div>
    <div class="r2" data-deal${deal.k ? "" : " hidden"}><label>Quantité par lot<input type="number" name="dn" min="2" value="${Number(deal.n) || 2}"></label>
      <label>Remise sur le lot ou le dernier (%)<input type="number" name="dp" min="0" max="100" value="${pct(deal.pct ?? 50)}"></label></div>
    <output class="bqm-quote" data-quote aria-live="polite"></output>
    <label class="ck"><input type="checkbox" name="restock"${it.restock ? " checked" : ""}> Annoncer « Réapprovisionnement en cours » en cas de rupture</label>
    <label class="ck"><input type="checkbox" name="verified"${it.verified ? " checked" : ""}> Offre vérifiée</label></div>`;
  const r = await form("Modifier l’offre", content, {
    width: 590, icon: "fa-solid fa-sliders",
    render: (ev, dlg) => {
      const root = dlg.element ?? dlg;
      const preview = () => {
        const values = name => root.querySelector(`[name="${name}"]`)?.value;
        const draft = { ...it, ...changes(Object.fromEntries(["price", "pct", "dk", "dn", "dp"].map(name => [name, values(name)]))) };
        root.querySelector("[data-deal]").hidden = !draft.deal;
        for (const input of root.querySelectorAll("[data-deal] input")) input.disabled = !draft.deal;
        const one = `${fmtFull(unitPrice(draft, b))} ${cur()} l’unité`;
        root.querySelector("[data-quote]").textContent = it.source?.missing ? "Offre suspendue · source introuvable" :
          e?.direct && !e.price && draft.price == null ? "Offre suspendue · prix à préciser" : draft.deal
          ? `${one} · ${fmtFull(totalPrice(draft, b, draft.deal.n))} ${cur()} les ${draft.deal.n}` : one;
      };
      root.addEventListener("input", preview);
      preview();
    }
  });
  if (!r) return;
  return editShop(x => {
    const current = findItem(x, k);
    if (!current) return false;
    const patch = changes(r);
    // Garder les achats intervenus pendant la saisie si le MJ n'a pas touché au stock.
    if (patch.stock === num(it.stock)) delete patch.stock;
    Object.assign(current.it, patch);
  });
}

/* ── modèle d’objet (le prix changé ici change partout) ── */
export async function editEntry(id) {
  const e = entry(id); if (!e) return;
  if (e.direct) return (await import("./sources.js")).openSource(e);
  const d = db();
  const content = `<div class="bq-f"><small>Les changements de cette fiche s’appliquent à toutes les offres de cet article.</small><div class="r2"><label>Nom<input name="n" value="${esc(e.n)}"></label><label>Prix (${esc(cur())})<input type="number" name="price" min="0" value="${Number(e.price) || 0}"></label></div>
    <div class="r3"><label>Rang<select name="rang">${(d.ranks || []).map(r => opt(r.id, r.id, e.rang === r.id)).join("")}</select></label><label>Rareté<select name="rar">${(d.rars || []).map(r => opt(r.name, r.name, e.rar === r.name)).join("")}</select></label><label>Stock de référence<input type="number" name="stock" min="0" value="${esc(e.stock ?? "")}"></label></div>
    <label>Description<textarea name="desc" rows="3">${esc(e.desc || "")}</textarea></label><label>Lore (facultatif)<textarea name="lore" rows="3">${esc(e.lore || "")}</textarea></label>
    <label>Image (facultatif)<input name="img" value="${esc(e.img || "")}" placeholder="chemin ou URL"></label></div>`;
  const r = await form(`Objet — ${e.n}`, content, { width: 620 }); if (!r) return;
  await C.patchItem(id, x => { x.n = r.n || x.n; x.price = Math.max(0, Number(r.price) || 0); x.rang = r.rang; x.rar = r.rar; x.desc = r.desc; if (r.lore) x.lore = r.lore; else delete x.lore; if (r.img) x.img = r.img; else delete x.img; x.stock = r.stock === "" ? null : Math.max(0, Number(r.stock) || 0); });
  ui.notifications.info(`« ${r.n} » modifié.`);
}

/* ══════════ Gestion de la Boutique ══════════ */
const TABS = [
  ["stock", "Stock", "fa-boxes-stacked", "Rayons et offres", "Commerce"],
  ["check", "Prix", "fa-scale-balanced", "Contrôle des prix"],
  ["log", "Historique", "fa-receipt", "Journal des achats"],
  ["pcs", "Personnages", "fa-users", "Accès des personnages", "Accès"],
  ["groups", "Groupes MJ", "fa-crown", "Groupes du monde"],
  ["tags", "Étiquettes", "fa-tags", "Étiquettes d’accès"],
  ["levels", "Niveaux", "fa-ranking-star", "Niveaux de boutique"],
  ["signal", "Signal", "fa-tower-broadcast", "Signal quotidien", "Animation"],
  ["ticker", "Bandeau", "fa-satellite-dish", "Nouvelles du cosmos"],
  ["opts", "Réglages", "fa-sliders", "Événements et réglages"]
];
const gmButton = (action, icon, label, cls = "", iconOnly = false) =>
  `<button type="button" class="bq-b ${cls}" data-a="${action}"${iconOnly ? ` aria-label="${esc(label)}" data-tooltip="${esc(label)}"` : ""}><i class="fa-solid fa-${icon}" aria-hidden="true"></i>${iconOnly ? "" : esc(label)}</button>`;
const soldOut = it => it.stock != null && it.stock !== "" && Number(it.stock) <= 0;
const STOCK_PAGE = 60;
const stockCompare = new Intl.Collator("fr", { numeric: true }).compare;
const orderStock = (a, b) => a.kind.order - b.kind.order ||
  stockCompare(a.kind.sub, b.kind.sub) || stockCompare(a.name, b.name);

export class AdminApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "lh-shop-admin", classes: ["bq-app", "bq-admin"], window: { title: "Gestion de la boutique", icon: "fa-solid fa-scale-balanced", resizable: true }, position: { width: 1030, height: 720 } };
  static open(tab) {
    if (!game.user.isGM) return;
    const a = foundry.applications.instances.get("lh-shop-admin") || new AdminApp();
    if (TABS.some(t => t[0] === tab)) a.tab = tab;
    a.render({ force: true });
    return a;
  }
  constructor(o) {
    super(o);
    this.tab = "stock"; this.logUser = ""; this.tq = ""; this.tsc = "";
    this.stockQuery = ""; this.stockBlock = ""; this.stockType = ""; this.stockStatus = ""; this.stockLimit = STOCK_PAGE;
  }
  async _renderHTML() {
    if (!game.user.isGM) return "";
    const tab = TABS.find(t => t[0] === this.tab) || TABS[0];
    const nav = `<nav class="bq-atabs" aria-label="Gestion de la boutique">
      <strong><i class="fa-solid fa-scale-balanced"></i> Intendance</strong>
      ${TABS.map(([k, l, i, title, group]) => `${group ? `<small>${group}</small>` : ""}
        <button type="button" data-a="tab" data-v="${k}" aria-current="${tab[0] === k ? "page" : "false"}"><i class="fa-solid ${i}" aria-hidden="true"></i>${l}</button>`).join("")}</nav>`;
    let body;
    try { body = this[`t_${tab[0]}`](); }
    catch (err) { console.error(MOD, err); body = `<p class="bq-err">Erreur de chargement · ${esc(err.message)}</p>`; }
    return `<div class="bq-adm" data-view="${tab[0]}">${nav}<section class="bq-abody">
      <header class="bqm-title"><h2>${tab[3]}</h2>${this.tab === "stock" ? gmButton("stockNew", "plus", "Nouveau rayon", "bqm-primary") : ""}</header>${body}
      </section></div>`;
  }
  _replaceHTML(html, c) {
    const old = c.querySelector(".bq-adm");
    const scroll = old?.dataset.view === this.tab ? old.querySelector(".bq-abody").scrollTop : 0;
    c.innerHTML = html;
    const root = c.querySelector(".bq-adm");
    if (!root) return;
    root.querySelector(".bq-abody").scrollTop = scroll;
    root.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    const dispatch = ev => {
      const el = ev.target.closest("[data-a]");
      if (!el || el.closest("[data-gg-root]") || (ev.type === "change") !== el.matches("select,input")) return;
      if (ev.type === "click") ev.preventDefault();
      this.act(el.dataset.a, el, ev).catch(err => {
        console.error(MOD, err);
        ui.notifications.error("Impossible d’appliquer cette modification.");
      });
    };
    root.addEventListener("click", dispatch);
    root.addEventListener("change", dispatch);
    for (const link of root.querySelectorAll("a[data-a]:not([href])")) {
      if (link.closest("[data-gg-root]")) continue;
      link.tabIndex = 0;
      link.setAttribute("role", "button");
      link.addEventListener("keydown", ev => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault(); link.click();
      });
    }
    root.querySelector("[data-stock-search]")?.addEventListener("input", ev => {
      this.stockQuery = ev.target.value;
      this.stockLimit = STOCK_PAGE;
      root.querySelector(".bqm-shelves").innerHTML = this.shelves(readShop());
      root.querySelector(".bq-abody").scrollTop = 0;
    });
    const gg = root.querySelector("[data-gg-root]");
    if (gg) globalThis.MANHWA?.gmGroups?.bindCards(gg, () => this.render());
  }

  // Tri en lecture seule. La saisie dans la recherche réutilise cet index
  // tant que ni les offres, ni les modèles, ni les étiquettes ne changent.
  stockRows(s) {
    const models = db(), last = this._stockIndex;
    if (last?.blocks === s.blocks && last.tags === s.tags && last.models === models) return last.sections;
    const tags = new Map(s.tags.map(t => [t.id, t]));
    const sections = s.blocks.map(b => {
      const rows = (b.items || []).map(it => {
        const e = it.tag ? null : entry(it.id);
        const tag = tags.get(it.tag);
        const kind = department(it.tag ? { privilege: true } : e);
        const name = tag?.name || e?.n || it.id || "Offre sans nom";
        const missing = it.tag ? !tag : !e || e.missing || e.noPrice;
        return { it, e, tag, kind, name, missing };
      });
      return { b, rows: rows.sort(orderStock) };
    });
    this._stockIndex = { blocks: s.blocks, tags: s.tags, models, sections };
    return sections;
  }

  t_stock() {
    const s = readShop();
    const items = s.blocks.flatMap(b => b.items || []);
    if (!s.blocks.length) return `<div class="bqm-empty"><i class="fa-solid fa-store"></i>
      <b>Ta première vitrine</b><p>Crée un rayon, puis ajoute des objets Foundry ou choisis des modèles. Chaque rayon peut avoir son propre public et sa promotion.</p></div>`;
    this.modelsAvailable = !!shopModels({ unlisted: true }).length;
    if (!s.blocks.some(b => b.id === this.stockBlock)) this.stockBlock = "";
    const types = new Map();
    for (const { b, rows } of this.stockRows(s)) {
      if (this.stockBlock && this.stockBlock !== b.id) continue;
      for (const { kind } of rows) types.set(kind.id, kind);
    }
    if (!types.has(this.stockType)) this.stockType = "";
    const typeOptions = [...types.values()].sort((a, b) => a.order - b.order)
      .map(t => opt(t.id, t.label, t.id === this.stockType)).join("");
    const status = (k, label) => opt(k, label, k === this.stockStatus);
    return `<div class="bqm-summary"><span><b>${s.blocks.length}</b> rayon${s.blocks.length > 1 ? "s" : ""}</span>
      <span><b>${items.length}</b> offre${items.length > 1 ? "s" : ""}</span>
      <span><b>${items.filter(soldOut).length}</b> en rupture</span>
      ${items.some(it => it.source) ? gmButton("stockRefresh", "rotate", "Actualiser les liens", "sm") : ""}
    </div><div class="bqm-filter">
      <label><i class="fa-solid fa-magnifying-glass"></i><input aria-label="Rechercher une offre" data-stock-search type="search" value="${esc(this.stockQuery)}" placeholder="Objet, catégorie, rayon…"></label>
      <select aria-label="Rayon" data-a="stockBlock">${opt("", "Tous les rayons", !this.stockBlock)}${s.blocks.map(b => opt(b.id, b.name, b.id === this.stockBlock)).join("")}</select>
      <select aria-label="Type d’objet" data-a="stockType">${opt("", "Tous les types", !this.stockType)}${typeOptions}</select>
      <select aria-label="Filtrer les offres" data-a="stockStatus">${status("", "Toutes les offres")}${status("direct", "Liées à Foundry")}${status("out", "En rupture")}${status("missing", "Sources à vérifier")}${status("sale", "En promotion")}</select>
    </div><div class="bqm-shelves">${this.shelves(s)}</div>`;
  }
  shelves(s) {
    const q = nrm(this.stockQuery), status = this.stockStatus;
    let left = this.stockLimit, count = 0;
    const out = [];
    for (const { b, rows: offers } of this.stockRows(s)) {
      if (this.stockBlock && this.stockBlock !== b.id) continue;
      const rows = [];
      let previous;
      for (const row of offers) {
        const { it, e, tag, kind, name, missing } = row;
        if (this.stockType && kind.id !== this.stockType) continue;
        if (q && !(row.search ??= nrm([name, b.name, kind.label, kind.sub, e?.cat, e?.sub, it.id].join(" "))).includes(q)) continue;
        if (status === "out" && !soldOut(it) || status === "missing" && !missing ||
            status === "direct" && !it.source || status === "sale" && !(b.promo?.on || it.pct || it.deal?.k)) continue;
        count++;
        if (left-- <= 0) continue;
        if (kind.id !== previous) {
          rows.push(`<h3 class="bqm-kind">${esc(kind.label)}</h3>`);
          previous = kind.id;
        }
        const label = e?.noPrice ? "Prix à préciser" : missing ? "Source introuvable" : tag ? "" :
          e.direct ? (e.src?.startsWith("Compendium.") ? "Compendium" : "Objet du monde") : e.cosm ? "Cosmétique" : "";
        const meta = [kind.sub, label, e?.rang, it.source && it.price != null && it.price !== "" ? "Prix local" : "", dealLabel(it.deal)].filter(Boolean);
        const amount = unitPrice(it,b);
        const current = it.stock == null || it.stock === "" ? "Illimité" : soldOut(it) ? "Épuisé" : `${fmtFull(it.stock)} en stock`;
        rows.push(`<article class="bqm-line" data-k="${esc(it.k)}" data-type="${esc(kind.id)}" data-sub="${esc(kind.sub)}">
          <div class="bqm-icon" style="--bqm-rarity:${color(tag?.color || rarColor(e?.rar))}">${e ? art(e, it.catalogId) : `<i class="fa-solid ${esc(tag?.icon || "fa-box")}"></i>`}</div>
          <div class="bqm-object"><b>${esc(name)}</b><small class="${missing ? "bqm-alert" : ""}">${esc(meta.join(" · "))}${it.verified ? ' <i class="fa-solid fa-check" aria-label="Vérifiée"></i>' : ""}</small></div>
          <div class="bqm-price">${amount < basePrice(it) ? `<s>${fmtShort(basePrice(it))}</s>` : ""}${missing ? "—" : `${fmtFull(amount)} ${esc(cur())}`}</div>
          <span class="bqm-qty${soldOut(it) ? " bqm-alert" : ""}">${current}</span>
          <div class="bqm-buttons">${gmButton("stockOffer","sliders","Offre","sm")}
          ${worldItemLabel(e) ? gmButton("stockWorld", "box", worldItemLabel(e), "sm", true) : ""}
          ${e && !e.cosm && (!e.direct || !worldItemLabel(e)) ? gmButton("stockEntry", e.direct ? "arrow-up-right-from-square" : "pen", e.direct ? "Ouvrir l’objet Foundry" : "Modifier l’article", "sm", true) : ""}
          ${gmButton("stockRemove","xmark","Retirer cette offre","sm bqm-danger",true)}</div>
        </article>`);
      }
      if (!rows.length && (q || status || this.stockType || b.items?.length)) continue;
      const hidden = b.hidden || (b.event && nrm(b.event) !== nrm(s.event));
      out.push(`<section class="bqm-shelf" data-bid="${esc(b.id)}">
        <header><i class="fa-solid ${esc(b.icon || "fa-box-open")}" style="color:${color(b.color || "#e4c185")}"></i>
          <div class="bqm-bname"><b>${esc(b.name)}</b><small>Niv. ${Number(b.lv) || 1}${hidden ? " · Masqué" : ""}${b.event ? " · " + esc(b.event) : ""}${b.promo?.on ? ` · −${Number(b.promo.pct)} %` : ""}</small></div>
          <div class="bqm-buttons">
            ${gmButton("stockLink","link","Foundry","sm bqm-link")}
            ${this.modelsAvailable ? gmButton("stockAdd","plus","Modèles","sm") : ""}
            ${gmButton("stockRestock","boxes-stacked","Réapprovisionner ce rayon","sm",true)}
            ${gmButton("stockEdit","pen","Modifier le rayon","sm",true)}
          </div></header>
          ${rows.join("") || '<p class="hint">Ajoute un objet avec le bouton Foundry ou dépose-le sur le rayon dans la boutique.</p>'}
        </section>`);
    }
    if (count > this.stockLimit) out.push(gmButton("stockNext", "chevron-down", `Afficher la suite · ${count-this.stockLimit} restantes`, "bqm-next"));
    return out.join("") || '<p class="bqm-empty">Aucune offre ne correspond à ces filtres.</p>';
  }

  t_pcs() { const s = shop();
    return `<p class="hint">Choisis le niveau et les étiquettes qui donnent accès aux offres. Seul le MJ peut modifier le niveau.</p><table class="bq-t bqm-people"><thead><tr><th>Personnage</th><th>Niveau</th><th>Étiquettes</th><th>Achat</th></tr></thead><tbody>
      ${pcs().map(a => { const lv = levelOf(a); const own = new Set(shopOf(a).tags || []); const auto = tagsOf(a, s).filter(t => !own.has(t.id));
        return `<tr data-id="${a.id}"><td><img src="${esc(a.img)}"><b>${esc(a.name)}</b></td><td><select data-a="setLv" aria-label="Niveau de boutique">${s.levels.map((L, i) => opt(i + 1, `${i + 1} · ${L.n}`, lv === i + 1)).join("")}</select></td>
          <td class="tg">${s.tags.map(t => `<label class="bq-tgk${own.has(t.id) ? " on" : ""}" style="--tc:${color(t.color || "#ffd76a")}" data-tooltip="${own.has(t.id) ? "Possédée — clic pour retirer" : "Clic pour donner"}"><input type="checkbox" data-a="setTag" value="${t.id}"${own.has(t.id) ? " checked" : ""}><i class="fa-solid ${esc(t.icon || "fa-tag")}"></i>${esc(t.name)}</label>`).join("") || "<small>—</small>"}${auto.map(t => `<span class="bq-pill" data-tooltip="Obtenue par le titre « ${esc(t.title)} »">${esc(t.name)} ✓</span>`).join("")}</td>
          <td>${hasShopSkill(a) ? `<i class="fa-solid fa-check ok" aria-label="Achat autorisé"></i>` : `<span class="dim">Compétence requise</span>`}</td></tr>`; }).join("")}</tbody></table>`; }
  t_tags() { const s = shop();
    return `<p class="hint">Une étiquette déverrouille certains rayons. Attribue-la dans Personnages, mets-la en vente ou associe-la à un titre.</p>
      <button class="bq-b" data-a="newTag"><i class="fa-solid fa-plus"></i> Nouvelle étiquette</button>
      <div class="bq-tl">${s.tags.map(t => `<div class="bq-tr" data-id="${t.id}"><span class="bq-tagb" style="--tc:${color(t.color || (TAG_RARITY[t.rarity] || TAG_RARITY[0])[1])}"><i class="fa-solid ${esc(t.icon || "fa-tag")}"></i>${esc(t.name)}</span><small>${(TAG_RARITY[t.rarity] || TAG_RARITY[0])[0]}${t.title ? ` · titre « ${esc(t.title)} »` : ""}</small><span class="d">${esc(t.desc || "")}</span>
        <button class="bq-b sm" data-a="sellTag"><i class="fa-solid fa-store"></i> Mettre en vente</button><button class="bq-b sm" data-a="editTag" aria-label="Modifier cette étiquette" data-tooltip="Modifier cette étiquette"><i class="fa-solid fa-pen"></i></button><button class="bq-b sm" data-a="delTag" aria-label="Supprimer cette étiquette" data-tooltip="Supprimer cette étiquette"><i class="fa-solid fa-trash"></i></button></div>`).join("") || "<p class='dim'>Aucune étiquette.</p>"}</div>`; }
  t_groups() { const G = globalThis.MANHWA?.gmGroups;
    if (G && gmShared()) return `<p class="hint"><i class="fa-solid fa-crown"></i> Les <b>Groupes MJ</b> sont communs à toute la suite (Boutique, Signal Quotidien, Horlogia, Portraits, Scénarios) et se règlent aussi dans le Centre du MJ › Joueurs et groupes. Un joueur coché amène tous ses personnages.</p>
      <div class="bq-ggtop"><button class="bq-b" data-a="ggNew"><i class="fa-solid fa-plus"></i> Groupe MJ</button></div><div class="bq-gglist" data-gg-root>${G.cards() || "<p class='dim'>Aucun groupe MJ.</p>"}</div>`;
    const s = shop(); const parties = C.msParties?.() || [];
    return `<p class="hint">Un groupe sert à réserver des rayons et à faire avancer le Signal quotidien.</p>
      <button class="bq-b" data-a="newGroup"><i class="fa-solid fa-plus"></i> Nouveau groupe</button>${parties.length ? `<select data-a="importParty"><option value="">Reprendre un groupe d'aventure…</option>${parties.map(p => opt(p.id, p.name)).join("")}</select>` : ""}
      <div class="bq-tl">${s.groups.map(g => `<div class="bq-tr col" data-id="${g.id}"><div class="h"><b style="color:${color(g.color || "#7cc4ff")}"><i class="fa-solid fa-people-group"></i> ${esc(g.name)}</b><button class="bq-b sm" data-a="renGroup" aria-label="Modifier ce groupe" data-tooltip="Modifier ce groupe"><i class="fa-solid fa-pen"></i></button><button class="bq-b sm" data-a="delGroup" aria-label="Supprimer ce groupe" data-tooltip="Supprimer ce groupe"><i class="fa-solid fa-trash"></i></button></div>
        <div class="cols">${pcs().map(a => `<label class="ck sm"><input type="checkbox" data-a="grpMember" value="${a.uuid}"${(g.members || []).includes(a.uuid) ? " checked" : ""}><img src="${esc(a.img)}">${esc(a.name)}</label>`).join("")}</div></div>`).join("") || "<p class='dim'>Aucun groupe.</p>"}</div>`; }
  t_levels() { const s = shop(); const d = db();
    return `<p class="hint">Chaque niveau autorise les objets jusqu'à un rang et une rareté (les deux doivent être respectés). Le niveau est cumulatif.</p><table class="bq-t bqm-levels"><thead><tr><th>#</th><th>Nom</th><th>Couleur</th><th>Rang max</th><th>Rareté max</th></tr></thead><tbody>
      ${s.levels.map((L, i) => `<tr data-i="${i}"><td>${i + 1}</td><td><input data-a="lvSet" data-f="n" value="${esc(L.n)}"></td><td><input type="color" data-a="lvSet" data-f="c" value="${esc(L.c)}"></td>
        <td><select data-a="lvSet" data-f="rank">${(d.ranks || []).map(r => opt(r.id, r.id, L.rank === r.id)).join("")}</select></td><td><select data-a="lvSet" data-f="rar">${(d.rars || []).map(r => opt(r.name, r.name, L.rar === r.name)).join("")}</select></td></tr>`).join("")}</tbody></table>
      <button class="bq-b" data-a="lvReset"><i class="fa-solid fa-rotate-left"></i> Valeurs d'origine</button>`; }
  t_log() { const L = shopLog().reverse(); const users = [...new Set(L.map(e => e.un))].sort(); const list = this.logUser ? L.filter(e => e.un === this.logUser) : L; const cr = cur();
    const by = Object.create(null); for (const e of list) (by[e.un] ||= []).push(e);
    return `<div class="bq-row"><select data-a="logUser"><option value="">Tous les joueurs</option>${users.map(u => opt(u, u, this.logUser === u)).join("")}</select><span class="dim">${list.length} achats</span></div>
      ${Object.entries(by).map(([u, es]) => `<h4>${esc(u)} <small>${es.length} achat(s) · ${fmtShort(es.filter(e => !e.undone).reduce((t, e) => t + e.total, 0))} ${esc(cr)}</small></h4><table class="bq-t bqm-log"><tbody>${es.map(e => `<tr class="${e.undone ? "undone" : ""}" data-id="${e.id}"><td class="dim">${new Date(e.t).toLocaleString("fr-FR")}</td><td><b>${esc(e.an)}</b></td><td>${e.lines.map(l => `${esc(l.n)}${l.q > 1 ? ` ×${l.q}` : ""}`).join(", ")}</td><td>${money(e.total, cr)}</td>
        <td>${e.undone ? "<span class='dim'>annulé</span>" : `<button class="bq-b sm" data-a="undo"><i class="fa-solid fa-rotate-left"></i> Annuler</button>`}</td></tr>`).join("")}</tbody></table>`).join("") || "<p class='dim'>Aucun achat.</p>"}`; }
  t_check() { const s = shop(); const g = s.priceGrid || GRID_DEFAULT(); const A = anomalies(s); const d = db(); const ranks = d.ranks || [];
    const offers = s.blocks.flatMap(b => (b.items || []).filter(x => !x.tag).map(it => ({ it, e: entry(it.id) }))); const total = offers.length; const ver = offers.filter(x => x.it.verified).length;
    const rk = x => x.e?.rang || "?"; const by = Object.create(null); for (const x of A) (by[rk(x)] ||= []).push(x);
    const offBy = Object.create(null); for (const o of offers) { const r = o.e?.rang || "?"; offBy[r] ||= { n: 0, v: 0 }; offBy[r].n++; if (o.it.verified) offBy[r].v++; }
    const order = [...ranks.map(r => r.id), ...Object.keys(by).filter(k => !ranks.some(r => r.id === k))];
    const sel = this.ckRank || ""; const shown = order.filter(r => (by[r] || []).length && (!sel || sel === r));
    const chip = r => { const c = rankColor(r); const n = (by[r] || []).length; const o = offBy[r] || { n: 0, v: 0 }; return `<a class="bq-ckr${sel === r ? " on" : ""}${n ? "" : " ok"}" data-a="ckRank" data-v="${esc(r)}" style="--rc:${c}"><b>${esc(r)}</b><span>${n ? `${n} à voir` : `<i class="fa-solid fa-check"></i>`}</span><small>${o.v}/${o.n} vérifiées</small></a>`; };
    return `<div class="bq-ck">
      <div class="bq-ckhelp"><div><i class="fa-solid fa-1"></i><b>Repère</b><span>Filtre les alertes par rang.</span></div><div><i class="fa-solid fa-2"></i><b>Corrige</b><span>Applique le prix conseillé ou ajuste une offre.</span></div><div><i class="fa-solid fa-3"></i><b>Règle la grille</b><span>Ajuste les prix de base et les multiplicateurs.</span></div></div>
      <div class="bq-prog"><div><b>${ver} / ${total}</b> offres marquées comme vérifiées par le MJ</div><div class="bar"><i style="width:${total ? Math.round(ver / total * 100) : 0}%"></i></div></div>
      <div class="bq-ckrs"><a class="bq-ckr all${sel ? "" : " on"}" data-a="ckRank" data-v="" style="--rc:#9fb0d4"><b>Tous</b><span>${A.length} à voir</span><small>tous les rangs</small></a>${order.map(chip).join("")}</div>
      ${shown.map(r => `<div class="bq-cksec" style="--rc:${rankColor(r)}"><header><span class="rk" style="--rc:${rankColor(r)}">${esc(r)}</span><b>Rang ${esc(r)}</b><small>${by[r].length} offre${by[r].length > 1 ? "s" : ""} à vérifier · prix de base ${fmtShort(Number(g.rank?.[r]) || 0)}</small></header>
        ${by[r].map(x => `<div class="bq-ckrow" data-k="${x.it.k}" data-id="${esc(x.it.id)}"><div class="nm"><b>${esc(x.e?.n || x.it.id)}</b><small>${esc(x.b.name)}</small></div><div class="ws">${x.w.map(w => `<span class="warn"><i class="fa-solid fa-triangle-exclamation"></i>${esc(w)}</span>`).join("")}</div>
          <div class="ac">${x.gp ? `<button class="bq-b sm gp" data-a="fixPrice" data-v="${x.gp}"><i class="fa-solid fa-wand-magic-sparkles"></i> Prix conseillé ${fmtShort(x.gp)}</button>` : ""}<button class="bq-b sm" data-a="openEntry" aria-label="Modifier le prix" data-tooltip="${x.e?.direct ? "Modifier l’offre" : "Modifier l’article"}"><i class="fa-solid fa-pen"></i></button></div></div>`).join("")}</div>`).join("") || `<p class="bq-ckok"><i class="fa-solid fa-circle-check"></i> Rien à signaler${sel ? ` pour le rang ${esc(sel)}` : ""}.</p>`}
      <h4 class="bq-ckh"><i class="fa-solid fa-table-cells"></i> Grille de prix <small>prix conseillé = prix de base du rang × multiplicateur de rareté</small><span class="sp"></span><label class="tol">Tolérance ±%<input type="number" data-a="gridSet" data-f="tol" value="${g.tol}"></label><button class="bq-b sm" data-a="gridReset"><i class="fa-solid fa-rotate-left"></i> Recalculer les prix de référence</button></h4>
      <div class="bq-ckgrid">${ranks.map(r => `<label class="bq-ckg" style="--rc:${r.color}"><b>${esc(r.id)}</b><span>prix de base</span><input type="number" data-a="gridSet" data-f="rank.${r.id}" value="${Number(g.rank?.[r.id]) || 0}"></label>`).join("")}</div>
      <div class="bq-ckgrid rar">${(d.rars || []).map(r => `<label class="bq-ckg" style="--rc:${r.color || "#c9d4ff"}"><b>${esc(r.name)}</b><span>× rareté</span><input type="number" step="0.05" data-a="gridSet" data-f="rar.${r.name}" value="${Number(g.rar?.[r.name]) || 1}"></label>`).join("")}</div></div>`; }
  t_signal() { const S = signalCfg(); const s = shop();
    return `<div class="sg-adm-top"><label>Nom du signal<input data-a="sigName" value="${esc(S.name)}"></label><button class="sg-b gr" data-a="newCycle"><i class="fa-solid fa-plus"></i> Nouveau cycle</button>${S.cycles.length ? `<button class="sg-b cy" data-a="cycAllNext"><i class="fa-solid fa-forward-step"></i> Jour suivant pour tous</button>` : ""}</div>
      <p class="hint">Choisis un jour du cycle pour définir sa récompense. Avance les jours ici, dans le Centre du MJ ou via Horlogia.</p>
      ${S.cycles.map(c => { const who = c.target?.k === "group" ? s.groups.find(g => g.id === c.target.id)?.name : game.actors.find(a => a.uuid === c.target?.id)?.name; const mem = cycleMembers(c, s);
        return `<div class="sg-cyc${c.on === false ? " off" : ""}" data-id="${c.id}"><header><b>${esc(c.name)}</b><span class="sg-pill"><i class="fa-solid ${c.target?.k === "group" ? "fa-people-group" : "fa-user"}"></i> ${esc(who || "personne")}</span><span class="sg-pill">Jour ${c.day} / ${c.len}</span>${c.accumulate !== false ? `<span class="sg-pill">cumul</span>` : ""}${c.on === false ? `<span class="sg-pill off">en pause</span>` : ""}
          <span class="sp"></span><button class="sg-b or sm" data-a="cycPrev" data-tooltip="Jour précédent"><i class="fa-solid fa-backward-step"></i></button><button class="sg-b cy sm" data-a="cycNext"><i class="fa-solid fa-forward-step"></i> Jour suivant</button><button class="sg-b vi sm" data-a="cycReset" data-tooltip="Revenir au jour 1 (réclamations remises à zéro)"><i class="fa-solid fa-rotate-left"></i></button><button class="sg-b gd sm" data-a="cycEdit" data-tooltip="Réglages du cycle"><i class="fa-solid fa-pen"></i></button><button class="sg-b rd sm" data-a="cycDel" data-tooltip="Supprimer"><i class="fa-solid fa-trash"></i></button></header>
          ${frieze(c, { gm: true, mem })}</div>`; }).join("") || "<p class='bqm-empty'>Crée un cycle pour distribuer des récompenses à un groupe ou à un personnage.</p>"}`; }
  t_ticker() { const c = tickerCfg(); const off = new Set(c.off || []); const q = nrm(this.tq); const all = [...BASE, ...(c.custom || [])].filter(m => (!this.tsc || m.sc === this.tsc) && (!q || nrm(m.t).includes(q)));
    const groups = { g: [], s: [], p: [], x: [] }; for (const m of all) (groups[m.sc] ||= []).push(m);
    return `<div class="bq-row"><label class="ck"><input type="checkbox" data-a="tickOn"${game.settings.get(MOD, "tickerOn") ? " checked" : ""}> Bandeau activé</label><select data-a="tickSc"><option value="">Toutes les portées</option>${Object.entries(SCOPES).map(([k, l]) => opt(k, l, this.tsc === k)).join("")}</select><input data-a="tickQ" value="${esc(this.tq)}" placeholder="Filtrer…"><button class="bq-b" data-a="tickAdd"><i class="fa-solid fa-plus"></i> Message</button></div>
      <p class="hint">{g} = une galaxie, {s} = un système solaire, {p} = une planète, tirés de la Carte Stellaire (jamais Eos). « Libre » = texte affiché tel quel.</p>
      ${Object.entries(groups).filter(([, l]) => l.length).map(([sc, l]) => `<h4>${SCOPES[sc]} <small>${l.filter(m => !off.has(m.id)).length}/${l.length}</small></h4><div class="bq-ml">${l.map(m => `<div class="bq-mi${off.has(m.id) ? " off" : ""}" data-id="${m.id}"><input type="checkbox" data-a="tickTog"${off.has(m.id) ? "" : " checked"}><span>${esc(m.t)}</span>${m.id.startsWith("c") ? `<button class="bq-b sm" data-a="tickDel" aria-label="Supprimer ce message" data-tooltip="Supprimer ce message"><i class="fa-solid fa-trash"></i></button>` : ""}</div>`).join("")}</div>`).join("")}`; }
  t_opts() { const s = shop(); const evs = suiteSeasons(); const G = k => game.settings.get(MOD, k);
    const sw = (k, label, hint) => `<label class="bq-sw"><input type="checkbox" data-a="optSet" data-k="${k}"${G(k) ? " checked" : ""}><i></i><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span></label>`;
    return `<div class="bq-opts"><div class="bq-osec" style="--oc:#ff9ad5"><h4><i class="fa-solid fa-wand-magic-sparkles"></i> Événement de la boutique <small>décor animé, couleurs, rayons liés à l'événement</small>${globalThis.MANHWA?.seasonEventsEditor ? `<span class="sp"></span><button class="bq-b sm" data-a="seasonEd"><i class="fa-solid fa-plus"></i> Ajouter des événements</button>` : ""}</h4>
      ${globalThis.MANHWA?.season ? (() => { const S = globalThis.MANHWA.season(); return `<p class="hint">Saison du monde : <b style="color:${esc(S.color)}"><i class="fa-solid ${esc(S.icon)}"></i> ${esc(S.name)}</b>${S.eventName ? ` · événement <b>${esc(S.eventName)}</b>` : ""} <em>(${esc(S.src)})</em> — elle vient de la Fiche Manhwa (Horlogia ou calendrier) et s'applique aussi ici quand tu choisis « Saison du monde ».</p>`; })() : ""}
      <div class="bq-evs"><a data-a="setEv" data-v="" class="${!s.event && !s.eventRaw ? "on" : ""}"><i class="fa-solid fa-ban"></i>Aucun</a>${globalThis.MANHWA?.season ? `<a data-a="setEv" data-v="@world" class="${s.eventRaw === "@world" ? "on" : ""}" style="--a:#8fd8ff;--b:#ffd760"><i class="fa-solid fa-earth-europe"></i>Saison du monde</a>` : ""}${evs.map(e => { const t = THEMES[nrm(e.name)] || {}; return `<a data-a="setEv" data-v="${esc(e.name)}" class="${!s.eventRaw && s.event === e.name ? "on" : ""}" style="--a:${t.a || e.color || "#e9cf8e"};--b:${t.b || e.accent || "#7cc4ff"}"><i class="fa-solid ${t.glyph || e.icon || "fa-star"}"></i>${esc(e.name)}</a>`; }).join("")}</div></div>
      <div class="bq-osec" style="--oc:#5ee0ff"><h4><i class="fa-solid fa-eye"></i> Ce que voient les joueurs</h4><div class="bq-sws">${sw("tickerOn", "Bandeau défilant", "nouvelles du cosmos en haut de la Boutique")}</div>
        <label class="bq-orow"><b>Objets et rayons verrouillés</b><select data-a="optSel" data-k="lockedMode">${opt("hide", "Cachés", G("lockedMode") === "hide")}${opt("show", "Visibles avec « Niveau X requis »", G("lockedMode") === "show")}</select></label>
      </div>
      <div class="bq-osec" style="--oc:#3ddc84"><h4><i class="fa-solid fa-cart-shopping"></i> Achat et stock</h4><label class="bq-orow"><b>Compétence qui permet d'acheter</b><input type="text" data-a="optTxt" data-k="shopSkill" value="${esc(G("shopSkill") || "")}" placeholder="vide = tout le monde"></label>
        <button class="bq-b" data-a="restockAll"><i class="fa-solid fa-boxes-stacked"></i> Réapprovisionner toute la boutique (stock maximum)</button></div></div>`; }

  async stockAction(a, el) {
    const bid = el.closest("[data-bid]")?.dataset.bid;
    const k = el.closest("[data-k]")?.dataset.k;
    const item = k ? findItem(shop(), k)?.it : null;
    let reveal;
    const cmd = async message => DialogV2.confirm({
      window: { title: "Gestion du stock" }, classes: ["bq-dlg", "bqm-dialog"],
      content: `<p>${message}</p>`, rejectClose: false
    });
    switch (a) {
      case "stockStatus": case "stockBlock": case "stockType":
        this[a] = el.value; this.stockLimit = STOCK_PAGE;
        el.closest(".bq-abody").scrollTop = 0;
        break;
      case "stockNext": this.stockLimit += STOCK_PAGE; break;
      case "stockNew": {
        const created = await editBlock(null);
        if (!created) return;
        this.stockBlock = created; this.stockQuery = ""; this.stockType = ""; this.stockStatus = "";
        break;
      }
      case "stockEdit": await editBlock(bid); break;
      case "stockRefresh": await (await import("./sources.js")).refreshSources(); break;
      case "stockLink":
        reveal = await (await import("./sources.js")).pickSource(bid);
        if (typeof reveal !== "string") return;
        break;
      case "stockAdd": {
        const ids = await (await import("./picker.js")).pickEntries({ title: "Ajouter au rayon", multi: true, scope: "stock" });
        if (!ids?.length) return;
        let skipped = 0;
        await editShop(async s => {
          const b = s.blocks.find(x => x.id === bid);
          if (!b) return false;
          const offered = new Set(s.blocks.flatMap(x => (x.items || []).map(it => it.catalogId || it.id)));
          for (const id of ids) {
            const e = entry(id);
            if (!e || e.direct || offered.has(id)) { skipped++; continue; }
            const stock = e.stock != null && e.stock !== "" && Number.isFinite(Number(e.stock)) ? Number(e.stock) : null;
            const key = uid();
            reveal ||= key;
            (b.items ||= []).push({ k: key, ...await catalogOffer(e), stock, max: stock, limit: 0, pct: 0, deal: null, verified: false });
            offered.add(id);
          }
          return skipped < ids.length;
        });
        if (skipped) ui.notifications.warn(`${skipped} objet(s) déjà proposés ou indisponibles.`);
        break;
      }
      case "stockOffer": if (item) await editOffer(k); break;
      case "stockWorld": if (item) await worldItem(entry(item.id)); break;
      case "stockEntry": if (item) await editEntry(item.id); break;
      case "stockRestock":
        if (!await cmd("Remettre au maximum les offres de ce rayon pour lesquelles un réassort est prévu ?")) return;
        await editShop(s => {
          const b = s.blocks.find(x => x.id === bid);
          if (!b) return false;
          for (const it of b.items || []) if (Number(it.max) > 0) { it.stock = Number(it.max); it.restock = false; }
        });
        break;
      case "stockRemove":
        if (!item || !await cmd("Retirer cette offre du rayon ? L’objet d’origine et les achats existants sont conservés.")) return;
        await editShop(s => {
          const b = s.blocks.find(x => x.id === bid);
          if (!b) return false;
          b.items = (b.items || []).filter(it => it.k !== k);
        });
        break;
    }
    // Afficher le premier ajout, même au-delà de la page ou des filtres en cours.
    if (reveal) {
      this.stockQuery = ""; this.stockType = ""; this.stockStatus = "";
      const rows = this.stockRows(readShop()).filter(({ b }) => !this.stockBlock || this.stockBlock === b.id).flatMap(section => section.rows);
      const at = rows.findIndex(({ it }) => it.k === reveal);
      if (at >= this.stockLimit) this.stockLimit = (1 + Math.floor(at / STOCK_PAGE)) * STOCK_PAGE;
    }
    await this.render();
    if (reveal) this.element?.querySelector(`.bqm-line[data-k="${CSS.escape(reveal)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  confirmAccess(message) {
    return DialogV2.confirm({ window: { title: "Gestion des accès", icon: "fa-solid fa-lock" },
      classes: ["bq-dlg", "bqm-dialog"], content: `<p>${esc(message)}</p>`, rejectClose: false });
  }
  async act(a, el, ev) {
    if (!game.user.isGM) return;
    if (a.startsWith("stock")) return this.stockAction(a, el);
    const row = el.closest("[data-id]"); const id = row?.dataset.id; const rerender = () => this.render();
    switch (a) {
      case "tab": this.tab = el.dataset.v; return rerender();
      case "setLv": return setLevel(game.actors.get(id), el.value).then(rerender);
      case "setTag": { const ac = game.actors.get(id); const t = new Set(shopOf(ac).tags || []); if (el.checked) t.add(el.value); else t.delete(el.value); return setTags(ac, [...t]).then(rerender); }
      case "newTag": case "editTag": return this.tagForm(a === "editTag" ? id : null);
      case "delTag":
        if (!await this.confirmAccess("Supprimer cette étiquette, ses offres et la restriction associée à chaque rayon ?")) return;
        return editShop(s => { s.tags = s.tags.filter(t => t.id !== id); for (const b of s.blocks) { b.tags = (b.tags || []).filter(t => t !== id); b.items = (b.items || []).filter(x => x.tag !== id); } }).then(rerender);
      case "sellTag": { const bid = await pickBlock(); if (!bid) return; return editShop(s => { const b = s.blocks.find(x => x.id === bid); if (s.blocks.some(x => (x.items || []).some(y => y.tag === id))) { ui.notifications.warn("Cette étiquette est déjà en vente."); return false; } b.items.push({ k: uid(), tag: id, price: 1000, stock: null, max: null, limit: 1, pct: 0, verified: true }); }); }
      case "newGroup": { const r = await form("Nouveau groupe", `<label>Nom<input name="n" value="Groupe"></label><label>Couleur<input type="color" name="c" value="#7cc4ff"></label>`, { width: 360 }); if (!r) return; return editShop(s => { s.groups.push({ id: uid(), name: r.n || "Groupe", color: r.c, members: [] }); }).then(rerender); }
      case "importParty": { const p = (C.msParties?.() || []).find(x => x.id === el.value); if (!p) return; return editShop(s => { s.groups.push({ id: uid(), name: p.name, color: p.color || "#7cc4ff", members: (p.members || []).map(m => m.uuid) }); }).then(rerender); }
      case "renGroup": { const g = shop().groups.find(x => x.id === id); const r = await form("Groupe", `<label>Nom<input name="n" value="${esc(g?.name)}"></label><label>Couleur<input type="color" name="c" value="${esc(g?.color || "#7cc4ff")}"></label>`, { width: 360 }); if (!r) return; return editShop(s => { const x = s.groups.find(y => y.id === id); x.name = r.n; x.color = r.c; }).then(rerender); }
      case "delGroup":
        if (!await this.confirmAccess("Retirer ce groupe des conditions d’accès et supprimer le groupe ? Les rayons qui lui sont réservés peuvent alors devenir publics.")) return;
        return editShop(s => { s.groups = s.groups.filter(g => g.id !== id); for (const b of s.blocks) if (b.to) b.to.groups = (b.to.groups || []).filter(g => g !== id); }).then(rerender);
      case "grpMember": return editShop(s => { const g = s.groups.find(x => x.id === id); const m = new Set(g.members || []); if (el.checked) m.add(el.value); else m.delete(el.value); g.members = [...m]; });
      case "lvSet": { const i = Number(el.closest("[data-i]").dataset.i); return editShop(s => { s.levels[i][el.dataset.f] = el.value; }); }
      case "lvReset":
        if (!await this.confirmAccess("Rétablir les dix niveaux d’origine ? Les seuils de rang et de rareté personnalisés seront remplacés.")) return;
        return editShop(s => { s.levels = foundry.utils.deepClone(LEVELS_DEFAULT); }).then(rerender);
      case "logUser": this.logUser = el.value; return rerender();
      case "undo": if (await DialogV2.confirm({ window: { title: "Annuler l'achat" }, classes: ["bq-dlg"], content: "<p>Rembourser, retirer les objets de la fiche et remettre le stock ?</p>" })) { await undo(id); rerender(); } return;
      case "ggNew": await globalThis.MANHWA?.gmGroups?.create({}); return rerender();
      case "ckRank": this.ckRank = el.dataset.v || ""; return rerender();
      case "fixPrice": {
        const price = Number(el.dataset.v);
        if (entry(id)?.direct) await editShop(s => {
          const f = findItem(s, row.dataset.k);
          if (!f || f.it.id !== id) return false;
          f.it.price = price;
        });
        else await C.patchItem(id, x => { x.price = price; });
        return rerender();
      }
      case "openEntry":
        if (entry(id)?.direct) await editOffer(row.dataset.k);
        else await editEntry(id);
        return rerender();
      case "gridReset": return editShop(s => { s.priceGrid = null; }).then(rerender);
      case "gridSet": return editShop(s => { const g = s.priceGrid || GRID_DEFAULT(); foundry.utils.setProperty(g, el.dataset.f, Number(el.value) || 0); s.priceGrid = g; }).then(rerender);
      case "sigName": return editSignal(S => { S.name = el.value || "Signal Quotidien"; });
      case "newCycle": case "cycEdit": return this.cycleForm(a === "cycEdit" ? id : null);
      case "cycDel": if (await DialogV2.confirm({ window: { title: "Supprimer le cycle" }, classes: ["bq-dlg"], content: "<p>Supprimer ce cycle et ses récompenses ?</p>" })) return editSignal(S => { S.cycles = S.cycles.filter(c => c.id !== id); }).then(rerender); return;
      case "cycNext": return advance(id, +1).then(rerender);
      case "cycPrev": return advance(id, -1).then(rerender);
      case "cycReset": return editSignal(S => { const c = S.cycles.find(x => x.id === id); if (!c) return false; c.day = 1; c.claims = {}; }).then(rerender);
      case "cycAllNext": { for (const c of signalCfg().cycles.filter(x => x.on !== false)) await advance(c.id, +1); return rerender(); }
      case "cycDay": return this.dayForm(id, Number(el.dataset.d));
      case "tickOn": return game.settings.set(MOD, "tickerOn", el.checked);
      case "tickSc": this.tsc = el.value; return rerender();
      case "tickQ": this.tq = el.value; return rerender();
      case "tickTog": return saveTicker(c => { const s = new Set(c.off || []); if (el.checked) s.delete(id); else s.add(id); c.off = [...s]; }).then(rerender);
      case "tickDel": return saveTicker(c => { c.custom = (c.custom || []).filter(m => m.id !== id); }).then(rerender);
      case "tickAdd": { const r = await form("Nouveau message", `<label>Portée<select name="sc">${Object.entries(SCOPES).map(([k, l]) => opt(k, l, k === "p")).join("")}</select></label><label>Texte<input name="t" placeholder="ALERTE // Une flotte inconnue survole {p} ({s})."></label>`, { width: 560 }); if (!r?.t) return; return saveTicker(c => { (c.custom ||= []).push(newMsg(r.sc, r.t)); }).then(rerender); }
      case "optSet": return game.settings.set(MOD, el.dataset.k, el.checked);
      case "optSel": case "optTxt": return game.settings.set(MOD, el.dataset.k, el.value.trim());
      case "seasonEd": return globalThis.MANHWA?.seasonEventsEditor?.();
      case "setEv": return editShop(s => { delete s.eventRaw; s.event = el.dataset.v || ""; }).then(rerender);
      case "restockAll": return editShop(s => { for (const b of s.blocks) for (const it of b.items || []) if (it.max) { it.stock = Number(it.max); it.restock = false; } }).then(() => ui.notifications.info("Boutique réapprovisionnée."));
    }
  }
  async tagForm(id) { const s = shop(); const t = s.tags.find(x => x.id === id) || { name: "Nouvelle étiquette", desc: "", icon: "fa-tag", color: "#7dd3fc", rarity: 0, title: "" };
    const SW = ["#7dd3fc", "#38bdf8", "#5ef0ff", "#3ddc84", "#a3e635", "#ffd76a", "#fbbf24", "#ff9a3d", "#ff5f8a", "#ff4d5e", "#c084fc", "#a46bff", "#e9cf8e", "#ffffff", "#9ca3af"];
    const content = `<div class="bq-tagf"><div class="tf-prev"><span class="bq-tagb big" data-pv style="--tc:${esc(t.color || "#7dd3fc")}"><i class="fa-solid ${esc(t.icon || "fa-tag")}"></i><b>${esc(t.name)}</b></span><small>Aperçu</small></div>
      <div class="tf-row"><label>Nom<input name="name" value="${esc(t.name)}" data-live></label><label>Titre / succès qui la donne <em>(facultatif)</em><input name="title" value="${esc(t.title || "")}" placeholder="nom exact du titre"></label></div>
      <label>Description (au survol)<input name="desc" value="${esc(t.desc || "")}"></label>
      <div class="tf-h">Rareté <em>ordre des badges</em></div><div class="tf-rar">${TAG_RARITY.map(([n, c], i) => `<a data-rar="${i}" class="${Number(t.rarity) === i ? "on" : ""}" style="--c:${c}">${esc(n)}</a>`).join("")}</div><input type="hidden" name="rarity" value="${Number(t.rarity) || 0}">
      <div class="tf-h">Couleur</div><div class="tf-sw">${SW.map(c => `<a data-col="${c}" style="--c:${c}" class="${(t.color || "").toLowerCase() === c ? "on" : ""}"></a>`).join("")}<input type="color" name="color" value="${esc(t.color || "#7dd3fc")}" data-live title="Autre couleur"></div>
      <div class="tf-h">Icône <em>clique pour choisir</em><input type="search" data-iq placeholder="Rechercher (anglais : star, crown…)"></div><input type="hidden" name="icon" value="${esc(t.icon || "fa-tag")}">
      <div class="tf-ic">${TAG_ICONS.map(i => `<a data-ic="${i}" class="${t.icon === i ? "on" : ""}" title="${i.replace("fa-", "")}"><i class="fa-solid ${i}"></i></a>`).join("")}</div></div>`;
    const r = await form(id ? `Étiquette — ${t.name}` : "Nouvelle étiquette", content, { width: 640, icon: "fa-solid fa-tag", render: (ev, dlg) => { const el = dlg.element ?? dlg; const f = el.querySelector("form") || el; const pv = el.querySelector("[data-pv]");
      const val = n => el.querySelector(`[name="${n}"]`); const draw = () => { pv.style.setProperty("--tc", val("color").value); pv.querySelector("i").className = `fa-solid ${val("icon").value}`; pv.querySelector("b").textContent = val("name").value || "Étiquette"; };
      el.addEventListener("click", e => { const ic = e.target.closest("[data-ic]"), co = e.target.closest("[data-col]"), ra = e.target.closest("[data-rar]"); if (!ic && !co && !ra) return; e.preventDefault();
        if (ic) { val("icon").value = ic.dataset.ic; el.querySelectorAll("[data-ic]").forEach(x => x.classList.toggle("on", x === ic)); }
        if (co) { val("color").value = co.dataset.col; el.querySelectorAll("[data-col]").forEach(x => x.classList.toggle("on", x === co)); }
        if (ra) { val("rarity").value = ra.dataset.rar; el.querySelectorAll("[data-rar]").forEach(x => x.classList.toggle("on", x === ra)); if (!t.color || co == null) { const c = TAG_RARITY[+ra.dataset.rar][1]; val("color").value = c; } }
        draw(); });
      el.querySelectorAll("[data-live]").forEach(i => i.addEventListener("input", draw));
      el.querySelector("[data-iq]").addEventListener("input", e => { const q = e.target.value.trim().toLowerCase(); el.querySelectorAll("[data-ic]").forEach(a => { a.hidden = !!q && !a.dataset.ic.includes(q); }); }); } }); if (!r) return;
    await editShop(x => { const v = { name: r.name || "Étiquette", icon: r.icon || "fa-tag", rarity: Number(r.rarity) || 0, color: r.color, title: r.title || "", desc: r.desc || "" }; if (id) Object.assign(x.tags.find(y => y.id === id), v); else x.tags.push({ id: uid(), ...v }); }); this.render(); }
  async cycleForm(id) { const S = signalCfg(); const s = shop(); const c = S.cycles.find(x => x.id === id) || newCycle();
    const r = await form(id ? `Cycle — ${c.name}` : "Nouveau cycle", `<div class="bq-f"><label>Nom<input name="name" value="${esc(c.name)}"></label>
      <div class="r3"><label>Durée<select name="len">${[3, 5, 7, 10, 14, 21, 28, 30].map(n => opt(n, `${n} jours`, c.len === n)).join("")}</select></label><label>Pour<select name="target">${s.groups.map(g => opt(`group:${g.id}`, `Groupe · ${g.name}`, c.target?.k === "group" && c.target.id === g.id)).join("")}${pcs().map(a => opt(`actor:${a.uuid}`, a.name, c.target?.k === "actor" && c.target.id === a.uuid)).join("")}</select></label>
      <label class="ck"><input type="checkbox" name="accumulate"${c.accumulate !== false ? " checked" : ""}> Les jours non réclamés se cumulent</label></div><div class="r3"><label>Forme des médaillons<select name="shape">${opt("round", "Ronds", c.shape !== "square")}${opt("square", "Carrés", c.shape === "square")}</select></label><label class="ck"><input type="checkbox" name="on"${c.on !== false ? " checked" : ""}> Actif</label></div></div>`, { width: 600, icon: "fa-solid fa-tower-broadcast" }); if (!r) return;
    const [k, ...rest] = String(r.target || "").split(":"); const tid = rest.join(":"); if (!tid) return ui.notifications.warn("Choisis un groupe ou un personnage (crée d'abord un groupe dans l'onglet Groupes).");
    await editSignal(S2 => { const v = { name: r.name || "Cycle", len: Number(r.len) || 7, target: { k, id: tid }, accumulate: !!r.accumulate, on: !!r.on, shape: r.shape === "square" ? "square" : "round" }; if (id) { const x = S2.cycles.find(y => y.id === id); Object.assign(x, v); x.day = Math.min(x.day, x.len); } else S2.cycles.push({ ...c, ...v }); }); this.render(); }
  async dayForm(cid, d) { const S = signalCfg(); const c = S.cycles.find(x => x.id === cid); if (!c) return; const r0 = c.rewards?.[d] || {}; let id = r0.id || null;
    const vis = () => { const e = id ? entry(id) : null; const P = e ? picOrIcon(e) : null; return e ? `<div class="sg-pick" style="--rc:${rankColor(e.rang)}">${P?.pic ? `<img src="${esc(P.pic)}">` : ""}<span><b>${esc(e.n)}</b><small>${esc(e.rang)} · ${esc(e.cat || "")}</small></span></div>` : `<div class="sg-pick none"><i class="fa-solid fa-box-open"></i><span>Aucun objet</span></div>`; };
    const r = await form(`${c.name} — jour ${d}`, `<div class="bq-f sg-dayf"><div class="sg-pk">${vis()}<button type="button" class="sg-b cy" data-pk="1"><i class="fa-solid fa-magnifying-glass"></i> Choisir une récompense</button><button type="button" class="sg-b rd sm" data-pk="0" data-tooltip="Pas d'objet"><i class="fa-solid fa-xmark"></i></button></div>
      <div class="r3"><label>Quantité<input type="number" name="qty" min="1" value="${Number(r0.q) || 1}"></label><label>Or<input type="number" name="gold" min="0" value="${Number(r0.gold) || 0}"></label><label class="ck"><input type="checkbox" name="big"${r0.big ? " checked" : ""}> Gros lot (mis en avant)</label></div>
      <small>Laisse ces champs vides pour un jour sans récompense.</small></div>`, { width: 560, icon: "fa-solid fa-gift",
      render: (ev, dlg) => { const root = dlg.element ?? dlg; root.addEventListener("click", async e2 => { const b = e2.target.closest("[data-pk]"); if (!b) return; e2.preventDefault();
        if (b.dataset.pk === "0") id = null; else { const ids = await (await import("./picker.js")).pickEntries({ title: `Récompense — jour ${d}`, multi: false, scope: "signal", selected: id ? [id] : [] }); if (ids?.length) id = ids[0]; }
        root.querySelector(".sg-pick").outerHTML = vis(); }); } });
    if (!r) return;
    await editSignal(S2 => { const x = S2.cycles.find(y => y.id === cid); x.rewards ||= {}; if (!id && !Number(r.gold)) delete x.rewards[d]; else x.rewards[d] = { id, q: Math.max(1, Number(r.qty) || 1), gold: Math.max(0, Number(r.gold) || 0), big: !!r.big }; }); this.render(); }
}
Hooks.on("updateSetting", st => { if ([`${MOD}.shop`, "manhwa-sheet.gmGroups", `${MOD}.shopLog`, `${MOD}.signal`, `${MOD}.ticker`, `${MOD}.tickerOn`].includes(st.key)) { const a = foundry.applications.instances.get("lh-shop-admin"); if (a?.rendered && !a.element.contains(document.activeElement)) a.render(); } });
Hooks.on("updateActor", () => { const a = foundry.applications.instances.get("lh-shop-admin"); if (a?.rendered && ["pcs", "signal"].includes(a.tab) && !a.element.contains(document.activeElement)) a.render(); });

/* ── 3.2 : ajouter / retirer un modèle d’objet (MJ) ── */
export async function newEntry(path = {}) {
  const d = db(); const t0 = path.t || "item"; const cats = t => (d.cats || []).filter(c => c.type === t);
  const content = `<div class="bq-f"><div class="r2"><label>Nom<input name="n" value="" placeholder="Nom de l'objet" autofocus></label><label>Prix (${esc(cur())})<input type="number" name="price" min="0" value="0"></label></div>
    <div class="r3"><label>Type<select name="t">${(d.types || []).map(t => opt(t.id, t.name || t.id, t.id === t0)).join("")}</select></label><label>Catégorie<input name="cat" value="${esc(path.c || "")}" list="bq-ncat"><datalist id="bq-ncat">${cats(t0).map(c => `<option value="${esc(c.name)}">`).join("")}</datalist></label>
      <label>Sous-catégorie<input name="sub" value="${esc(path.s || "")}" list="bq-nsub"><datalist id="bq-nsub"></datalist></label></div>
    <div class="r3"><label>Rang<select name="rang">${(d.ranks || []).map(r => opt(r.id, r.id, r.id === "F")).join("")}</select></label><label>Rareté<select name="rar">${(d.rars || []).map(r => opt(r.name, r.name, r.name === "Commun")).join("")}</select></label><label>Stock (vide = aucun)<input type="number" name="stock" min="0" value=""></label></div>
    <div class="r2"><label>Élément<input name="elem" value=""></label><label>Origine<input name="origin" value=""></label></div>
    <label>Description<textarea name="desc" rows="3"></textarea></label><label>Lore (facultatif)<textarea name="lore" rows="2"></textarea></label><label>Image (facultatif)<input name="img" placeholder="chemin ou URL"></label>
    ${game.system.id === "manhwa-sheet" ? '<label class="ck"><input type="checkbox" name="world" checked> Créer aussi dans Objets → Boutique</label>' : ""}
    <small>Une catégorie ou sous-catégorie nouvelle est créée automatiquement dans l'arborescence.</small></div>`;
  const r = await form(path.aisle ? "Nouvel objet · " + esc(path.aisle) : "Nouveau modèle", content, { width: 640, icon: "fa-solid fa-plus", ok: "Créer",
    render: (ev, dlg) => { const root = dlg.element ?? dlg; const tS = root.querySelector('[name="t"]'), cI = root.querySelector('[name="cat"]');
      const fill = () => { root.querySelector("#bq-ncat").innerHTML = cats(tS.value).map(c => `<option value="${esc(c.name)}">`).join(""); const c = cats(tS.value).find(x => x.name === cI.value); root.querySelector("#bq-nsub").innerHTML = (c?.subs || []).map(x => `<option value="${esc(x.name)}">`).join(""); };
      tS.addEventListener("change", fill); cI.addEventListener("input", fill); fill(); } });
  if (!r) return; if (!String(r.n || "").trim()) return ui.notifications.warn("Il faut un nom."); if (!String(r.cat || "").trim()) return ui.notifications.warn("Il faut une catégorie.");
  const e = { t: r.t, cat: r.cat.trim(), sub: (r.sub || "").trim(), n: r.n.trim(), rang: r.rang, rar: r.rar, price: Math.max(0, Number(r.price) || 0), desc: r.desc || "", id: "" };
  if (r.lore) e.lore = r.lore; if (r.img) e.img = r.img; if (r.elem) e.elem = r.elem; if (r.origin) e.origin = r.origin; if (r.stock !== "" && r.stock != null) e.stock = Math.max(0, Number(r.stock) || 0);
  await C.saveEntry(e, db());
  if (r.world && e.id && game.system.id === "manhwa-sheet" && !await worldItem(e)) {
    ui.notifications.warn("Modèle enregistré, mais la création dans Objets a échoué. Retrouve-le dans Gestion, avec le bouton Modèles du rayon.");
    return null;
  }
  ui.notifications.info(`« ${esc(e.n)} » enregistré${e.id ? ` (${e.id})` : ""}.`);
  return e;
}
export async function delEntry(id) {
  const e = entry(id); if (!e || e.direct) return; const s = shop(); const inB = s.blocks.filter(b=>b.items?.some(it=>it.id===id));
  const ok = await DialogV2.confirm({ window: { title: "Supprimer le modèle", icon: "fa-solid fa-trash" }, classes: ["bq-dlg"], content: `<p>Supprimer le modèle <b>${esc(e.n)}</b> (${esc(e.id)}) ?</p>${inB.length ? `<p>Il sera aussi retiré de la boutique (rayon${inB.length > 1 ? "s" : ""} ${inB.map(b => `« ${esc(b.name)} »`).join(", ")}).</p>` : ""}<p class="hint">Les objets déjà achetés restent sur les fiches.</p>` });
  if (!ok) return; await C.deleteEntry(id); if (inB.length) await editShop(x => { for (const b of x.blocks) b.items = (b.items || []).filter(it => it.id !== id); });
  ui.notifications.info(`« ${e.n} » supprimé.`);
}
