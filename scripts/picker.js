/* Sélecteur partagé par la Boutique, le Signal et les tirages du Gacha.
 * Le panier de choix vit indépendamment des pages et des filtres. */
import { C, esc, nrm, db, entry, readShop, shopModels, assortmentOf, catIcon3d, rankColor, rarColor } from "./shop-data.js";
import { art, color } from "./rpg.js";
import { department } from "./departments.js";
import { worldNames, epochNames, places as wePlaces, worldPass, worldButton, pickWorld } from "./worlds.js";
const { DialogV2 } = foundry.applications.api;
const fa = i => `<i class="fa-solid ${i}" aria-hidden="true"></i>`;
const pageSize = 24;
const searchIndex = new WeakMap();
const counterIndex = new WeakMap();

// Ne jamais transmettre un identifiant SRC aux tirages. Les offres liées à
// un modèle du MJ conservent leur identifiant original.
export const shopBlocks = () => readShop().blocks.map(b => ({
  id: b.id, name: b.name || "Rayon",
  ids: (b.items || []).filter(it => !it.tag && (it.source ? it.catalogId : it.id)).map(it => it.catalogId || it.id)
})).filter(b => b.ids.length);

function searchFor(e) {
  if (!searchIndex.has(e)) searchIndex.set(e, nrm(`${e.n} ${e.id} ${(e.tags || []).join(" ")}`));
  return searchIndex.get(e);
}
function counters(items) {
  if (counterIndex.has(items)) return counterIndex.get(items);
  const counts = new Map(), add = key => counts.set(key, (counts.get(key) || 0) + 1);
  for (const e of items) {
    add(e.t);
    add(`${e.t}|${e.cat}`);
    add(`${e.t}|${e.cat}|${e.sub}`);
  }
  counterIndex.set(items, counts);
  return counts;
}
function categoryTree(d, type, count) {
  return (d.cats || []).filter(c => c.type === type && count.has(type + "|" + c.name)).map(c => {
    const key = type + "|" + c.name;
    const icon = catIcon3d(type, c.name);
    const subs = (c.subs || []).map(x => typeof x === "string" ? x : x.name).filter(name => count.has(key + "|" + name));
    return `<a class="pk-tn c" data-f="${esc(key)}">${icon ? `<img src="${esc(icon)}" loading="lazy" alt="">` : fa("fa-folder")}<span>${esc(c.name)}</span><em>${count.get(key) || 0}</em></a>` +
      subs.map(name => `<a class="pk-tn s" data-f="${esc(key + "|" + name)}"><span>${esc(name)}</span><em>${count.get(key + "|" + name) || 0}</em></a>`).join("");
  }).join("");
}

// Le choix du MJ reprend les familles de la vitrine sans modifier les fiches
// d’origine ni les identifiants échangés avec les autres modules.
function localChoices(scope, selected) {
  const d = db(), types = new Map(), cats = new Map();
  const ranks = new Set(), rarities = new Set(), groups = new Set();
  const items = shopModels({ unlisted: scope === "stock", selected }).map(e => {
    const group = department(e), assortment = assortmentOf(e.id);
    types.set(group.id, group);
    cats.set(group.id + "|" + group.sub, { type: group.id, name: group.sub });
    ranks.add(e.rang);
    rarities.add(e.rar);
    groups.add(assortment);
    return { ...e, t: group.id, cat: group.sub, sub: "", assortment };
  });
  const compare = new Intl.Collator("fr", { numeric: true }).compare;
  items.sort((a, b) => types.get(a.t).order - types.get(b.t).order || compare(a.cat, b.cat) || compare(a.n, b.n));
  return {
    ...d, items, groups: [...groups],
    types: [...types.values()].sort((a, b) => a.order - b.order),
    cats: [...cats.values()].sort((a, b) => compare(a.name, b.name)),
    ranks: d.ranks.filter(r => ranks.has(r.id)),
    rars: d.rars.filter(r => rarities.has(r.name))
  };
}

export async function pickEntries({ title = "Choisir des objets", multi = true, selected = [], blocks = true, scope } = {}) {
  await C.loadBase();
  const local = scope === "stock" || scope === "signal";
  const picked = new Set(selected || []);
  const d = local ? localChoices(scope, picked) : db();
  const items = d.items || [];
  if (!items.length) {
    ui.notifications.warn(scope === "stock" ? "Tous les modèles disponibles sont déjà en rayon. Tu peux aussi ajouter un objet Foundry." : "Aucun objet disponible.");
    return null;
  }
  const shelves = !local && multi && blocks ? shopBlocks() : [];
  const count = counters(items);
  const ranks = (d.ranks || []).map(r => r.id);
  const option = v => `<option>${esc(v)}</option>`;
  const groupLabel = local ? "Assortiment" : "Époque";
  const tree = `<a class="pk-tn all on" data-f="">${fa("fa-layer-group")}<span>Tous les types</span><em>${items.length}</em></a>` +
    (d.types || []).filter(t => count.has(t.id)).map(t => `<div class="pk-tt"><a class="pk-tn t" data-f="${esc(t.id)}" style="--tc:${esc(t.color || "#5ee0ff")}">
      <i class="pk-tw fa-solid fa-chevron-right"></i><span>${esc(t.label || t.name)}</span><em>${count.get(t.id) || 0}</em></a><div class="pk-tc"></div></div>`).join("");
  const card = e => `<a class="pk-card${picked.has(e.id) ? " on" : ""}" data-id="${esc(e.id)}" style="--rc:${color(rankColor(e.rang))};--rr:${color(rarColor(e.rar))}">
    <div class="pic">${art(local ? entry(e.id) || e : e)}<span class="bq-rkb"><b>${esc(e.rang)}</b></span><i class="pk-ok fa-solid fa-check"></i></div>
    <b class="nm">${esc(e.n)}</b><small>${local ? esc(e.assortment) + " · " : ""}${esc(e.cat || "")}${e.sub ? " › " + esc(e.sub) : ""}</small>
    ${e.rar ? `<em class="rar">${esc(e.rar)}</em>` : ""}</a>`;
  const content = `<div class="pk"><aside class="pk-tree">${tree}</aside><section class="pk-main">
    <div class="pk-bar">
      <button type="button" class="pk-toggle" data-pk="tree" aria-expanded="false" aria-label="Catégories">${fa("fa-bars")}</button>
      <div class="pk-q">${fa("fa-magnifying-glass")}<input type="search" name="q" aria-label="Recherche" placeholder="Nom, identifiant, étiquette…" autocomplete="off"></div>
      ${shelves.length ? `<button type="button" class="pk-blkb" data-pk="blocks" aria-pressed="false">${fa("fa-cubes")} Rayons</button>` : ""}
    </div>
    <div class="pk-bar pk-facets">
      <select aria-label="Rareté" name="rar"><option value="">Rareté</option>${(d.rars || []).map(r => option(r.name)).join("")}</select>
      ${wePlaces() ? `<span class="pk-wslot">${worldButton("", d, 'data-pk="world"')}</span>` : `<select aria-label="Monde" name="world"><option value="">Monde</option>${worldNames(d).map(option).join("")}</select>`}
      <select aria-label="${groupLabel}" name="epoch"><option value="">${groupLabel}</option>${(local ? d.groups : epochNames(d)).map(option).join("")}</select>
    </div>
    <div class="pk-ranks">${ranks.map(r => `<a data-r="${esc(r)}" style="--rc:${color(rankColor(r))}">${esc(r)}</a>`).join("")}</div>
    <div class="pk-info">
      <span class="pk-n" aria-live="polite"></span>
      <div class="pk-pages">
        <button type="button" data-pk="prev" aria-label="Page précédente">${fa("fa-chevron-left")}</button>
        <input type="number" step="1" min="1" value="1" name="page" aria-label="Page">
        <span class="pk-pages-n"></span>
        <button type="button" data-pk="next" aria-label="Page suivante">${fa("fa-chevron-right")}</button>
      </div>
      ${multi ? `<div class="pk-pagesel"><a data-pk="all">${fa("fa-plus")} Ajouter la page</a><a data-pk="none">${fa("fa-minus")} Retirer la page</a></div>` : ""}
    </div>
    <div class="pk-grid"></div>
    <div class="pk-blocks" hidden>${shelves.map(b =>
      `<a class="pk-blk" data-b="${esc(b.id)}"><b>${esc(b.name)}</b><small>${b.ids.length} objets</small><em>${fa("fa-plus")} Ajouter le rayon</em></a>`).join("")}</div>
    <div class="pk-tray"><span class="pk-sel"></span><div class="pk-chips"></div></div></section></div>`;
  return DialogV2.wait({
    window: { title, icon: "fa-solid fa-magnifying-glass" }, classes: ["bq-picker"],
    position: { width: Math.min(1100, innerWidth - 20), height: Math.min(780, innerHeight - 22) }, content,
    render: (ev, dlg) => {
      const root = dlg.element || dlg, $ = s => root.querySelector(s), grid = $(".pk-grid");
      const pageInput = $('[name="page"]'), ranks = new Set();
      let filter = "", world = "", page = 1, results = items, current = [];
      const tray = () => {
        $(".pk-sel").textContent = `${picked.size} sélectionné${picked.size > 1 ? "s" : ""}`;
        $(".pk-chips").innerHTML = [...picked].slice(-40).map(id => {
          const e = entry(id);
          return e ? `<a data-rm="${esc(id)}" style="--rc:${color(rankColor(e.rang))}"><b>${esc(e.rang)}</b>${esc(e.n)}${fa("fa-xmark")}</a>` : "";
        }).join("") + (picked.size > 40 ? `<small>+${picked.size - 40}</small>` : "");
      };
      const update = () => {
        for (const node of grid.querySelectorAll(".pk-card")) node.classList.toggle("on", picked.has(node.dataset.id));
        tray();
      };
      const setShelfView = visible => {
        $(".pk-blocks").hidden = !visible;
        $("[data-pk=blocks]")?.setAttribute("aria-pressed", String(visible));
        grid.hidden = $(".pk-info").hidden = visible;
      };
      const showPage = number => {
        const pages = Math.max(1, Math.ceil(results.length / pageSize));
        page = Math.max(1, Math.min(pages, Math.floor(number) || 1));
        current = results.slice((page - 1) * pageSize, page * pageSize);
        pageInput.max = pages;
        pageInput.value = page;
        $(".pk-pages-n").textContent = "/ " + pages;
        $('[data-pk="prev"]').disabled = page <= 1;
        $('[data-pk="next"]').disabled = page >= pages;
        $(".pk-n").textContent = `${results.length.toLocaleString("fr-FR")} objet${results.length > 1 ? "s" : ""}`;
        grid.innerHTML = current.map(card).join("") || '<p class="pk-none">Aucun objet.</p>';
        grid.scrollTop = 0;
      };
      const run = () => {
        const q = nrm($('[name="q"]').value), rar = $('[name="rar"]').value;
        const wo = $('[name="world"]')?.value ?? world, ep = $('[name="epoch"]').value;
        const [type, cat, sub] = filter.split("|");
        results = (!q && !filter && !rar && !wo && !ep && !ranks.size) ? items : items.filter(e =>
          (!type || e.t === type) && (!cat || e.cat === cat) && (!sub || e.sub === sub) &&
          (!ranks.size || ranks.has(e.rang)) && (!rar || e.rar === rar) && (!wo || worldPass(e.origin, wo)) &&
          (!ep || (local ? e.assortment : e.epoch) === ep) && (!q || searchFor(e).includes(q)));
        setShelfView(false);
        showPage(1);
      };
      const toggleTree = open => {
        $(".pk").classList.toggle("tree-open", open);
        $("[data-pk=tree]").setAttribute("aria-expanded", String(open));
      };
      $(".pk-tree").addEventListener("click", event => {
        const link = event.target.closest(".pk-tn");
        if (!link) return;
        event.preventDefault();
        if (link.classList.contains("t")) {
          const group = link.parentElement, list = group.querySelector(".pk-tc");
          if (!list.hasChildNodes()) list.innerHTML = categoryTree(d, link.dataset.f, count);
          if (event.target.closest(".pk-tw")) { group.classList.toggle("open"); return; }
          group.classList.add("open");
        }
        root.querySelectorAll(".pk-tn.on").forEach(x => x.classList.remove("on"));
        link.classList.add("on");
        filter = link.dataset.f;
        toggleTree(false);
        run();
      });
      $(".pk-ranks").addEventListener("click", ev => {
        const link = ev.target.closest("[data-r]");
        if (!link) return;
        link.classList.toggle("on");
        ranks.has(link.dataset.r) ? ranks.delete(link.dataset.r) : ranks.add(link.dataset.r);
        run();
      });
      $('[name="q"]').addEventListener("input", foundry.utils.debounce(run, 110));
      for (const n of ["rar", "world", "epoch"]) $(`[name="${n}"]`)?.addEventListener("change", run);
      pageInput.addEventListener("change", () => showPage(+pageInput.value));
      pageInput.addEventListener("keydown", event => {
        if (event.key === "Enter") { event.preventDefault(); showPage(+pageInput.value); }
      });
      grid.addEventListener("click", ev => {
        const node = ev.target.closest(".pk-card");
        if (!node) return;
        ev.preventDefault();
        if (!multi) picked.clear();
        const id = node.dataset.id;
        picked.has(id) ? picked.delete(id) : picked.add(id);
        update();
      });
      root.addEventListener("click", ev => {
        const a = ev.target.closest("[data-pk], [data-b], [data-rm]");
        if (!a || a.disabled) return;
        ev.preventDefault();
        if (a.dataset.rm) { picked.delete(a.dataset.rm); return update(); }
        if (a.dataset.b) {
          const shelf = shelves.find(x => x.id === a.dataset.b);
          for (const id of shelf?.ids || []) picked.add(id);
          a.classList.add("on");
          return update();
        }
        switch (a.dataset.pk) {
          case "tree": return toggleTree(!$(".pk").classList.contains("tree-open"));
          case "prev": return showPage(page - 1);
          case "next": return showPage(page + 1);
          case "world": return pickWorld(world, d).then(v => {
            if (v === undefined) return;
            world = v;
            const slot = $(".pk-wslot");
            if (slot) slot.innerHTML = worldButton(world, d, 'data-pk="world"');
            run();
          });
          case "blocks": return setShelfView($(".pk-blocks").hidden);
          case "all": for (const e of current) picked.add(e.id); return update();
          case "none": for (const e of current) picked.delete(e.id); return update();
        }
      });
      tray();
      run();
      $('[name="q"]').focus();
    },
    buttons: [{ action: "ok", label: multi ? "Ajouter la sélection" : "Choisir", icon: "fa-solid fa-check", default: true, callback: () => [...picked] },
      { action: "cancel", label: "Annuler" }], rejectClose: false
  }).then(r => Array.isArray(r) ? r : null);
}
