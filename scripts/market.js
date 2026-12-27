/* Le classement part exclusivement des offres visibles par le personnage. */
import { department } from "./departments.js";
import { action, art, gold, tagEntry, tone } from "./rpg.js";
import { MOD, esc, nrm, cur, fmtFull, unitPrice, dealLabel, basePrice } from "./shop-data.js";
import { worldPass } from "./worlds.js";
import { worldItemLabel } from "./sources.js";
import { collections } from "./collections.js";

export const batchSize = 60;
const glyphs = {
  star: "M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2Z M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  tower: "M3 21h18M5 21V10L3 8V3h4v3h3V3h4v3h3V3h4v5l-2 2v11M10 21v-5a2 2 0 0 1 4 0v5",
  menu: "M3 5h18M3 12h18M3 19h18",
  filter:
    "M2 7h3m5 0h12M2 17h12m5 0h3M5 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m9 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6",
  cart: "M2 3h3l3 13h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m9 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  close: "M5 5l14 14m0-14L5 19",
  info: "M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 11v6M12 7v.5",
  bag: "M3 8h18v13H3zM8 11V7a4 4 0 0 1 8 0v4",
  more: "M5 9l7 7 7-7",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k]}"/></svg>`;
// Chaque pictogramme reste lisible par sa silhouette, même sans les couleurs.
const symbols = {
  weapon: ["#ff976f", "M6 14 17 3l5-1-1 5-11 11Z M4 12l8 8m-9 1 5-5M2 19l3 3", "M9 15 19 5"],
  armor: ["#72caff", "M12 2c2 2 6 3 9 3v6c0 5-6 10-9 11-3-1-9-6-9-11V5c3 0 7-1 9-3Z", "M12 6v11m-4-7h8"],
  care: ["#ff769e", "M9 3h6m-5 0v5a7 7 0 1 0 4 0V3m-8 9h12", "M10 15h4m-2-2v4"],
  food: [
    "#b2e87a",
    "M12 9c-9-6-13 6-4 12l4-1 4 1c9-6 5-18-4-12ZM12 9Q11 3 7 3m6 3q0-5 6-4-1 5-6 4Z",
    "M7 12q-1 2 0 3",
  ],
  travel: ["#53e4cd", "M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM12 1v3m0 16v3", "M16 8l-3 5-5 3 3-5Z"],
  craft: ["#f3bb64", "M6 6l4-4 7 1-3 3 4 4 2-1 2 3-5 5-3-2 1-2-4-4ZM9 8l3 3-9 10-2-2Z", "M11 5l7 7"],
  magic: ["#bd95ff", "M12 2l7 6-7 14L5 8Zm-7 6h14m-7-6L9 8l3 14 3-14-3-6M2 13l4 6m16-6-4 6", "M9 8h6"],
  knowledge: ["#ffdf95", "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15", "M5 9l4 .5M5 13l4 .5m6-4 4-.5"],
  life: ["#ffab93", "M2 11 12 3l10 8M5 10v11h14V10", "M10 21v-7h4v7"],
  companion: [
    "#ed9cf3",
    "M6 16q6-10 12 0c3 6-2 5-6 4-4 1-9 2-6-4ZM3 8a1.5 2 0 1 0 .1 0M9 3a1.5 2 0 1 0 .1 0M15 3a1.5 2 0 1 0 .1 0M21 8a1.5 2 0 1 0 .1 0",
  ],
  skill: ["#9ad2ff", "M14 2 4 14h7l-1 8 10-12h-7Z"],
  title: ["#ffcf6e", "M3 6l5 4 4-7 4 7 5-4-2 11H5ZM5 20h14"],
  vehicle: ["#80cdff", "M12 2 3 20l9-4 9 4Z", "M12 11v9"],
  property: ["#ffc689", glyphs.tower],
  cosm: ["#ec97ff", glyphs.star],
  privilege: ["#ffe197", "M12 3 22 12 12 21 2 12Z", "M12 8l4 4-4 4-4-4Z"],
  other: ["#aae4ff", "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10"],
};
function departmentIcon(id) {
  const [ink, shape, highlight] = symbols[id] || symbols.other;
  return `<svg class="mk-symbol" aria-hidden="true" viewBox="0 0 24 24" style="color:${ink}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="${shape}" fill="currentColor" fill-opacity=".26"/>
    ${highlight ? `<path d="${highlight}" stroke="#fff" stroke-opacity=".86" fill="none" stroke-width="1.35"/>` : ""}</svg>`;
}
const button = (a, glyph, label, attrs = "", show = false) =>
  `<button type="button" data-a="${a}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(glyph)}${show ? `<span>${esc(label)}</span>` : ""}</button>`;
const opt = (key, label, now) =>
  `<option value="${esc(key)}"${key === now ? " selected" : ""}>${esc(label)}</option>`;
const by = [
  ["default", "Par famille"],
  ["priceA", "Prix croissant"],
  ["priceD", "Prix décroissant"],
  ["name", "Nom"],
  ["rank", "Rang"],
  ["world", "Monde"],
  ["epoch", "Époque"],
];
const terms = new WeakMap();

function matches({ it, e }, block, shop, f, q, balance) {
  if (it.tag) e = tagEntry(shop.tags.find((t) => t.id === it.tag));
  if (!e) return false;
  if (q) {
    if (!terms.has(e)) {
      const { label, sub } = department(e);
      terms.set(e, nrm([e.n, e.cat, e.sub, label, sub, e.origin, e.epoch, e.id, e.desc].join(" ")));
    }
    if (!terms.get(e).includes(q)) return false;
  }
  return (
    (!f.ranks.length || f.ranks.includes(e.rang)) &&
    (!f.rar || e.rar === f.rar) &&
    worldPass(e.origin, f.world) &&
    (!f.epoch || (f.epoch === "__none" ? !e.epoch : e.epoch === f.epoch)) &&
    (!f.afford || unitPrice(it, block) <= balance)
  );
}

function collect(app, { s, buyer, list, balance }) {
  const q = nrm(app.q);
  const filtered = q || app.fCount();
  const shelves = filtered
    ? list.map(({ b, items, lock }) => ({
        b,
        lock,
        items: items.filter((x) => matches(x, b, s, app.f, q, balance)),
      }))
    : list;
  let section = shelves.find((x) => x.b.id === app.aisle);
  if (!section || (filtered && !section.items.length)) {
    section =
      shelves.find((x) => x.items.length && !x.lock) ||
      shelves.find((x) => x.items.length) ||
      section ||
      shelves[0];
  }
  const b = section?.b;
  app.aisle = b?.id || "";
  const groups = new Map();
  for (const x of section?.items || []) {
    const kind = department(x.it.tag ? { privilege: true } : x.e);
    let group = groups.get(kind.id);
    if (!group) {
      group = { id: kind.id, label: kind.label, order: kind.order, count: 0, subs: new Map() };
      groups.set(kind.id, group);
    }
    group.count++;
    if (!group.subs.has(kind.sub)) group.subs.set(kind.sub, []);
    group.subs.get(kind.sub).push(x);
    if (app.seek && app.focused === "o:" + x.it.k) {
      app.dept = kind.id;
      app.sub = kind.sub;
      app.reveal = true;
    }
  }
  const departments = [...groups.values()].sort((a, b) => a.order - b.order);
  const active = groups.get(app.dept) || departments[0];
  const subs = active?.subs || new Map();
  if (active) app.dept = active.id;
  if (!subs.has(app.sub)) app.sub = "";
  const sequence = app.sub ? subs.get(app.sub) : [...subs.values()].flat();
  const sorted = sequence.length ? app.sortItems(sequence, b) : [];
  // Au-delà des assortiments standard, afficher progressivement les très grands rayons MJ.
  if (app._resetScroll || !app.limit) app.limit = batchSize;
  if (app.seek) {
    const pos = sorted.findIndex((x) => app.focused === "o:" + x.it.k);
    app.limit = Math.max(pos + 1, app.limit);
    app.seek = false;
  }
  const rows = sorted.slice(0, app.limit).map((x) => {
    const row = app.onSale.get(x.it.k) || app.offer(x, b, s, buyer);
    app.liveRows.set(row.ref, row);
    app.onSale.set(x.it.k, row);
    return row;
  });
  const selected = app.liveRows.get(app.focused) || rows[0];
  if (selected?.ref !== app.focused) {
    app.focused = selected?.ref || "";
    app.qty = 1;
    if (["detail", "spot"].includes(app.drawer)) app.drawer = "";
  }
  app.selectRow = selected;
  return { shelves, b, rows, departments, subs, active, more: sorted.length > rows.length, filtered };
}

function card({ it, ref, e, price, block, reason }, focus, editing) {
  const label = [e.n, fmtFull(price) + " " + cur(), reason].filter(Boolean).join(" · ");
  const stock = it.stock != null && it.stock !== "" ? "× " + fmtFull(it.stock) : "";
  const diff = basePrice(it) - price;
  return `<button type="button" class="mk-tile or-item" ${editing ? 'draggable="true"' : ""} data-b="${esc(block.id)}" data-k="${esc(it.k)}"
    data-ref="${esc(ref)}" style="${tone(e)}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${focus === ref}">
    ${e.rang ? `<b class="mk-rank">${esc(e.rang)}</b>` : ""}
    ${reason || diff > 0 || stock ? `<small class="mk-badge">${esc(reason || (diff > 0 ? "−" + Math.round((100 * diff) / basePrice(it)) + " %" : stock))}</small>` : ""}
    <span class="mk-art">${art(e, it.catalogId)}</span>
    <span class="mk-label">${esc(e.n)}</span>${gold(price)}
  </button>`;
}

function categories(app, { departments, active }) {
  if (!active) return "";
  return `<nav class="mk-types" aria-label="Types d’objets" data-scroll="types">
    <h3>Types d’objets</h3>
    ${departments
      .map(
        ({
          id,
          count,
          label,
        }) => `<button type="button" data-a="department" data-v="${id}" aria-pressed="${id === app.dept}">
    ${departmentIcon(id)}<span>${esc(label)}</span><small>${fmtFull(count)}</small></button>`,
      )
      .join("")}
  </nav>`;
}

function gallery(app, { rows, subs, more }) {
  const grouped = !app.sub && app.f.sort === "default";
  let previous;
  let html = "";
  for (const r of rows) {
    if (grouped) {
      const { sub } = department(r.it.tag ? { privilege: true } : r.e);
      if (sub !== previous) {
        html += `<h3><span>${esc(sub)}</span><small>${subs.get(sub)?.length}</small></h3>`;
        previous = sub;
      }
    }
    html += card(r, app.focused, app.editing);
  }
  return `<div class="mk-grid" data-scroll="shop">${html}${more ? button("more", "more", "Afficher la suite", "", true) : ""}</div>`;
}

function rails({ shelves, b, filtered }) {
  const active = b?.id;
  // Les deux univers restent à portée de clic même si le MJ ajoute beaucoup de rayons.
  const primary = shelves.filter(({ b }) => b.id === "tlh-eveil" || b.id === "tlh-medieval");
  const direct = shelves.length > 3 ? primary : shelves;
  const extra = shelves.filter((x) => !direct.includes(x));
  const buttons = direct
    .map(({ b, items }) =>
      button(
        "aisle",
        b.id === "tlh-medieval" ? "tower" : "star",
        b.name,
        `class="or-block" data-b="${esc(b.id)}" data-v="${esc(b.id)}" aria-pressed="${b.id === active}" ${filtered && !items.length ? "disabled" : ""}`,
        true,
      ),
    )
    .join("");
  if (!extra.length) return buttons;
  const selected = extra.some(({ b }) => b.id === active);
  const placeholder = selected ? "" : '<option disabled selected value="">Autres</option>';
  return (
    buttons +
    `<select data-k="rayon" aria-label="Rayon">${placeholder}${extra
      .map(({ b, items }) => opt(b.id, b.name + (filtered ? " (" + items.length + ")" : ""), active))
      .join("")}</select>`
  );
}

function menu(app, { s, a, buyer, gm, owns, list }) {
  const presets = collections.filter((c) => !s.blocks.some((b) => b.id === "tlh-" + c.id));
  const choices = list
    .map(({ b, items }) => app.rail("aisle", b.id, b.name, b.hidden ? "eye-slash" : "box", items.length, app.aisle))
    .join("");
  const news = game.settings.get(MOD, "tickerOn") ? '<div class="bq-ticker" data-keep="ticker"></div>' : "";
  return `<aside class="mk-pop or-nav">
    <header>Menu ${button("dismiss", "close", "Fermer")}</header>
    ${app.whoHTML(s, a, buyer)}${news}
    <h3>Rayons</h3>${choices}
    ${
      gm
        ? `${presets.length ? "<h3>Ajouter un assortiment</h3>" : ""}
      ${presets.map((c) => action("preset", "plus", c.name + " · " + c.rows.length + " articles", `data-v="${c.id}"`)).join("")}
      <h3>Outils du MJ</h3>
      ${action("admin", "sliders", "Gestion")}${action("newBlock", "plus", "Nouveau rayon")}
      ${action("sync", "arrows-rotate", "Actualiser les liens")}
      ${
        app.aisle
          ? `<h3>Rayon actif · ${esc(s.blocks.find((b) => b.id === app.aisle)?.name)}</h3>
      ${action("restockB", "boxes-stacked", "Réapprovisionner")}
      ${s.blocks[0]?.id !== app.aisle ? action("upBlock", "arrow-up", "Monter le rayon") : ""}
      ${action("delBlock", "trash", "Supprimer le rayon")}`
          : ""
      }`
        : ""
    }
    ${owns ? action("tab", "bag-shopping", "Inventaire", 'data-v="pack"') : ""}
  </aside>`;
}

export function storefront(app, context) {
  const { gm, buyer, balance, cartN, owns, s } = context;
  const view = collect(app, context);
  const { b, rows, filtered } = view;
  const filters = app.fCount();
  const { departments, active, subs } = view;
  const tools = `<div class="mk-tools">
    <label>${icon("search")}<input type="search" data-k="q" aria-label="Recherche dans tous les rayons" placeholder="Rechercher un objet…" value="${esc(app.q)}"></label>
    <select data-k="fSort" aria-label="Trier par">${by.map(([k, l]) => opt(k, l, app.f.sort)).join("")}</select>
    ${button("find", "filter", "Filtres", `aria-pressed="${!!filters}"`)}
    ${filtered ? button("reset", "close", "Effacer les filtres") : ""}
  </div>`;
  const heading = active
    ? `<div class="mk-heading">
      <h2>${esc(active.label)} <small>${fmtFull(active.count)}</small></h2>
      <label class="mk-compact-type">${departmentIcon(active.id)}<select data-k="department" aria-label="Type d’objet">${departments.map((d) => opt(d.id, d.label + " (" + d.count + ")", app.dept)).join("")}</select></label>
      <select data-k="sub" aria-label="Sous-type d’objet">${opt("", "Tous les sous-types", app.sub)}${[...subs].map(([sub, offers]) => opt(sub, sub + " (" + offers.length + ")", app.sub)).join("")}</select>
    </div>`
    : "";
  const prompt = filtered ? "Aucun résultat" : b ? "Rayon vide" : "Aucun rayon disponible";
  const gmTools = gm
    ? `<footer class="mk-gm" data-b="${esc(b?.id)}">
    ${b ? action("newInAisle", "plus", "Nouvel objet") + action("source", "link", "Lier un objet") + action("editBlock", "pen", "Modifier le rayon") : action("newBlock", "plus", "Nouveau rayon")}
    ${action("admin", "sliders", "Gestion")}</footer>`
    : "";
  const overlay =
    app.drawer === "nav"
      ? menu(app, context)
      : app.drawer === "find"
        ? `<aside class="mk-pop mk-filters"><header>Filtres ${button("dismiss", "close", "Fermer")}</header>
      ${app.filtersHTML()}${action("dismiss", "check", "Voir les résultats", 'class="or-primary"')}</aside>`
        : "";
  return `<div class="mk" data-drawer="${app.drawer || ""}">
    <header class="mk-top or-top">
      <div class="mk-title"><span aria-hidden="true"></span><h2>Boutique<small>du Système</small></h2></div>
      <nav aria-label="Rayons">${rails(view)}</nav>
      <div class="mk-user">
        ${app.viewSelector()}
        ${buyer ? gold(balance, true) : ""}
        ${owns ? button("tab", "bag", "Inventaire", 'data-v="pack"') : ""}
        ${buyer && app.shoppingAllowed ? button("cart", "cart", "Panier" + (cartN ? " · " + cartN : ""), `aria-pressed="${app.drawer === "cart"}"`, true) : ""}
        ${button("menu", "menu", "Menu et rayons", `aria-expanded="${app.drawer === "nav"}"`)}
      </div>
    </header>
    <main class="mk-body or-block" ${b ? `data-b="${esc(b.id)}"` : ""}>
      ${categories(app, view)}
      <section class="mk-list">
        ${tools}${heading}
        ${
          rows.length
            ? gallery(app, view)
            : `<div class="mk-empty"><h2>${prompt}</h2>${filtered ? action("reset", "rotate-left", "Tout afficher") : gm ? button("menu", "menu", "Gérer les rayons", "", true) : ""}</div>`
        }
        ${gmTools}
      </section>
      <button type="button" class="mk-shade" data-a="dismiss" aria-label="Fermer"></button>
      <aside class="or-detail" aria-label="Fiche et achat" aria-live="polite">${app.details(s)}</aside>
      ${overlay}
    </main>
  </div>`;
}

export function spotlight(app, row) {
  if (!row) return '<div class="mk-empty">Sélectionne un article pour voir sa fiche.</div>';
  const { e, it, block, price, reason } = row;
  const gm = app.editing;
  const note = [
    dealLabel(it.deal),
    it.stock != null && it.stock !== "" ? fmtFull(it.stock) + " en stock" : "",
  ].filter(Boolean);
  const model = gm && worldItemLabel(e);
  const old = basePrice(it);
  return `<div class="mk-focus" style="${tone(e)}" data-b="${esc(block.id)}" data-k="${esc(it.k)}">
    <div class="mk-reading" data-scroll="preview">
      <div class="mk-show"><div class="mk-art">${art(e, it.catalogId)}</div></div>
      <div class="mk-copy">
        <small>${esc([e.rang && "Rang " + e.rang, e.rar, e.sub || e.cat].filter(Boolean).join("   ·   "))}</small>
        <h2>${esc(e.n)}</h2>
        ${e.desc ? `<p>${esc(e.desc)}</p>` : ""}
        <div>${button("inspect", "info", "Détails", "", true)}${esc(note.join(" · "))}${old > price ? `<s>${fmtFull(old)} ${esc(cur())}</s>` : ""}</div>
      </div>
    </div>
    <footer class="or-checkout">
      ${!app.buyer || reason || !app.shoppingAllowed ? `<div class="or-total">${gold(price, true)}${!gm || app.buyer ? app.checkout(row) : action("editOffer", "sliders", "Offre")}</div>` : app.checkout(row)}
      ${gm ? `<div class="or-manage">${model ? action("world", "box", model) : ""}${!it.tag && !e.missing ? action("give", "gift", "Donner") : ""}</div>` : ""}
    </footer>
    ${button("dismiss", "close", "Retour aux articles", 'class="mk-return"')}
  </div>`;
}
