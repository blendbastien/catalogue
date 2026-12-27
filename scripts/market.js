/* Vitrine. La liste est limitée aux offres déjà autorisées par le MJ.
 * Le panier et les fiches du Catalogue partagent les mêmes devis et contrôles. */
import { action, art, gold, tagEntry, tone } from "./rpg.js";
import { MOD, esc, nrm, cur, fmtFull, db, myActors, unitPrice, dealLabel, basePrice } from "./shop-data.js";
import { worldPass } from "./worlds.js";
import { worldItemLabel } from "./sources.js";
import { collections } from "./collections.js";

const pageSize = 9;
const glyphs = {
  star: "M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2Z M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  tower: "M3 21h18M5 21V10L3 8V3h4v3h3V3h4v3h3V3h4v5l-2 2v11M10 21v-5a2 2 0 0 1 4 0v5",
  menu: "M3 5h18M3 12h18M3 19h18",
  filter:
    "M2 7h3m5 0h12M2 17h12m5 0h3M5 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m9 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0M15 15l6 6",
  cart: "M2 3h3l3 13h11l3-9H6M10 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m9 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  close: "M5 5l14 14m0-14L5 19",
  info: "M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 11v6M12 7v.5",
  bag: "M3 8h18v13H3zM8 11V7a4 4 0 0 1 8 0v4",
  book: "M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k]}"/></svg>`;
const button = (a, glyph, label, attrs = "", show = false) =>
  `<button type="button" data-a="${a}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(glyph)}${show ? `<span>${esc(label)}</span>` : ""}</button>`;
const opt = (key, label, now) =>
  `<option value="${esc(key)}"${key === now ? " selected" : ""}>${esc(label)}</option>`;
const by = [
  ["default", "Sélection"],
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
    if (!terms.has(e)) terms.set(e, nrm([e.n, e.cat, e.sub, e.origin, e.epoch, e.id, e.desc].join(" ")));
    if (!terms.get(e).includes(q)) return false;
  }
  return (
    (!f.type || e.t === f.type) &&
    (!f.ranks.length || f.ranks.includes(e.rang)) &&
    (!f.rar || e.rar === f.rar) &&
    worldPass(e.origin, f.world) &&
    (!f.epoch || (f.epoch === "__none" ? !e.epoch : e.epoch === f.epoch)) &&
    (!f.afford || unitPrice(it, block) <= balance)
  );
}

function collect(app, { s, buyer, list, balance }) {
  const q = nrm(app.q);
  const filtered = q || app.fCount(false);
  const shelves = filtered
    ? list.map(({ b, items, lock }) => ({
        b,
        lock,
        items: items.filter((x) => matches(x, b, s, app.f, q, balance)),
      }))
    : list;
  let section = shelves.find((x) => x.b.id === app.aisle);
  if (!section || (filtered && !section.items.length)) {
    section = shelves.find((x) => x.items.length && !x.lock) || section || shelves[0];
  }
  const b = section?.b;
  app.aisle = b?.id || "";
  const sorted = !b ? [] : app.sortItems(section.items, b);
  const count = sorted.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (app.seek) {
    const pos = sorted.findIndex((x) => "o:" + x.it.k === app.focused);
    if (pos >= 0) app.page = Math.floor(pos / pageSize);
    app.seek = false;
  }
  const page = (app.page = Math.max(0, Math.min(pages - 1, app.page)));
  const rows = sorted.slice(page * pageSize, (page + 1) * pageSize).map((x) => {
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
  return { shelves, b, rows, page, pages, count, filtered };
}

function card({ it, ref, e, price, block, reason }, focus) {
  const label = [e.n, fmtFull(price) + " " + cur(), reason].filter(Boolean).join(" · ");
  const stock = it.stock != null && it.stock !== "" ? "× " + fmtFull(it.stock) : "";
  const diff = basePrice(it) - price;
  return `<button type="button" class="mk-tile or-item" data-b="${esc(block.id)}" data-k="${esc(it.k)}"
    data-ref="${esc(ref)}" style="${tone(e)}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${focus === ref}">
    ${e.rang ? `<b class="mk-rank">${esc(e.rang)}</b>` : ""}
    ${reason || diff > 0 || stock ? `<small class="mk-badge">${esc(reason || (diff > 0 ? "−" + Math.round((100 * diff) / basePrice(it)) + " %" : stock))}</small>` : ""}
    <span class="mk-art">${art(e)}</span>
    <span class="mk-label">${esc(e.n)}</span>${gold(price)}
  </button>`;
}

function pagination({ page, pages, count }) {
  const first = Math.max(0, Math.min(page - 2, pages - 5));
  const numbers = Array.from({ length: Math.min(pages, 5) }, (_, i) => i + first);
  return `<footer class="mk-pager"><span>${fmtFull(count)} article${count === 1 ? "" : "s"}</span>
    ${
      pages > 1
        ? `<nav aria-label="Pages">
      ${button("page", "back", "Page précédente", `data-v="${page - 1}" ${page ? "" : "disabled"}`)}
      ${numbers.map((i) => `<button type="button" data-a="page" data-v="${i}" aria-current="${page === i ? "page" : "false"}">${i + 1}</button>`).join("")}
      ${button("page", "next", "Page suivante", `data-v="${page + 1}" ${page === pages - 1 ? "disabled" : ""}`)}
    </nav>`
        : ""
    }
    <span>${page + 1} / ${pages}</span>
  </footer>`;
}

function rails({ shelves, b, filtered }) {
  const active = b?.id;
  if (shelves.length > 3) {
    return `<select data-k="rayon" aria-label="Rayon">${shelves
      .map(({ b, items }) => opt(b.id, b.name + (filtered ? " (" + items.length + ")" : ""), active))
      .join("")}</select>`;
  }
  return shelves
    .map(({ b, items }) =>
      button(
        "aisle",
        b.id === "tlh-medieval" ? "tower" : "star",
        b.name,
        `data-v="${esc(b.id)}" aria-pressed="${b.id === active}" ${filtered && !items.length ? "disabled" : ""}`,
        true,
      ),
    )
    .join("");
}

function menu(app, { s, a, buyer, gm, pub, owns, list }) {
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
      ${action("admin", "sliders", "Gestion")}${action("newBlock", "plus", "Nouveau rayon")}${action("compose", "layer-group", "Composer")}
      ${action("sync", "arrows-rotate", "Actualiser les liens")}`
        : ""
    }
    ${owns ? action("tab", "bag-shopping", "Inventaire", 'data-v="pack"') : ""}
    ${pub ? action("tab", "book-open", "Catalogue", 'data-v="cat"') : ""}
  </aside>`;
}

export function storefront(app, context) {
  const { gm, buyer, balance, cartN, owns, pub, s } = context;
  const view = collect(app, context);
  const { b, rows, filtered } = view;
  const filters = app.fCount(false);
  const types = new Set();
  for (const { items } of context.list) for (const { e } of items) if (e?.t) types.add(e.t);
  const tools = `<div class="mk-tools">
    <label>${icon("search")}<input type="search" data-k="q" aria-label="Recherche" placeholder="Rechercher un objet…" value="${esc(app.q)}"></label>
    <select data-k="fType" aria-label="Type d’objet">${opt("", "Tous les types", app.f.type)}${db()
      .types.filter((t) => types.has(t.id) || t.id === app.f.type)
      .map((t) => opt(t.id, t.name, app.f.type))
      .join("")}</select>
    <select data-k="fSort" aria-label="Trier par">${by.map(([k, l]) => opt(k, l, app.f.sort)).join("")}</select>
    ${button("find", "filter", "Filtres", `aria-pressed="${!!filters}"`)}
    ${filtered ? button("reset", "close", "Effacer les filtres") : ""}
  </div>`;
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
        ${
          gm
            ? `<select data-k="viewAs" aria-label="Voir comme"><option value="">Vue MJ</option>${myActors()
                .map((x) => opt(x.id, x.name, buyer?.id))
                .join("")}</select>`
            : ""
        }
        ${buyer ? gold(balance, true) : ""}
        ${owns ? button("tab", "bag", "Inventaire", 'data-v="pack"') : ""}
        ${pub ? button("tab", "book", "Catalogue", 'data-v="cat"') : ""}
        ${buyer && app.shoppingAllowed ? button("cart", "cart", "Panier" + (cartN ? " · " + cartN : ""), `aria-pressed="${app.drawer === "cart"}"`, true) : ""}
        ${button("menu", "menu", "Menu et rayons", `aria-expanded="${app.drawer === "nav"}"`)}
      </div>
    </header>
    <main class="mk-body or-block" ${b ? `data-b="${esc(b.id)}"` : ""}>
      <section class="mk-list">
        ${tools}
        ${
          rows.length
            ? `<div class="mk-grid" data-scroll="shop">${rows.map((r) => card(r, app.focused)).join("")}</div>${pagination(view)}`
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
  const gm = game.user.isGM;
  const note = [
    dealLabel(it.deal),
    it.stock != null && it.stock !== "" ? fmtFull(it.stock) + " en stock" : "",
  ].filter(Boolean);
  const model = gm && worldItemLabel(e);
  const old = basePrice(it);
  return `<div class="mk-focus" style="${tone(e)}" data-b="${esc(block.id)}" data-k="${esc(it.k)}">
    <div class="mk-reading" data-scroll="preview">
      <div class="mk-show"><div class="mk-art">${art(e)}</div></div>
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
