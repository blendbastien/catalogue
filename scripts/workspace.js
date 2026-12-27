/* L’inventaire est chargé uniquement à la demande du propriétaire. */
import { action, ic, itemCard, inventoryRows, gold } from "./rpg.js";
import { MOD, esc, nrm, myActors } from "./shop-data.js";
import { decorHTML, themeOf } from "./themes.js";
const option = (v, label, sel) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(label)}</option>`;
const empty = (msg) => `<p class="or-empty">${esc(msg)}</p>`;
function paged(app, rows, size) {
  if (!rows.length) return "";
  if (app.seek) {
    const i = rows.findIndex((r) => r.ref === app.focused);
    if (i >= 0) app.page = Math.floor(i / size);
    app.seek = false;
  }
  const page = (app.page = Math.max(0, Math.min(app.page || 0, Math.ceil(rows.length / size) - 1)));
  const jump = (n, i, l) =>
    action("page", i, l, `data-v="${n}" ${n < 0 || n * size >= rows.length ? "disabled" : ""}`, true);
  const pager =
    rows.length > size
      ? `<div class="sy-pages">${jump(page - 1, "chevron-left", "Page précédente")}<span>${page + 1} / ${Math.ceil(rows.length / size)}</span>${jump(page + 1, "chevron-right", "Page suivante")}</div>`
      : "";
  return pager + grid(app, rows.slice(page * size, (page + 1) * size));
}
function grid(app, rows) {
  if (!rows.length) return "";
  const cards = rows.map((r) => {
    app.liveRows.set(r.ref, r);
    return itemCard(r, app.focused === r.ref);
  });
  return `<div class="or-grid ${app.view === "list" ? "list" : ""}">${cards.join("")}</div>`;
}
export function workspace(app, { s, a, buyer, gm, balance, cartN, tabs }) {
  const th = themeOf(s.event);
  const top = `<header class="or-top">
      <nav>${tabs.map(([k, glyph, label]) => action("tab", glyph, label, `data-v="${k}" aria-pressed="${app.tab === k}"`)).join("")}</nav>
      <div class="or-topend">
        ${
          gm
            ? `<select data-k="viewAs" aria-label="Voir comme"><option value="">Vue MJ</option>${myActors()
                .map((x) => option(x.id, x.name, app.viewAs))
                .join("")}</select>
        ${action("admin", "sliders", "Gestion")}`
            : ""
        }
        ${buyer ? `<div class="or-balance">${gold(balance, true)}</div>` : ""}
        ${app.shoppingAllowed ? action("cart", "cart-shopping", `Panier${cartN ? " · " + cartN : ""}`, `aria-pressed="${app.drawer === "cart"}"`) : ""}
      </div>
    </header>`;
  const profile = app.whoHTML(s, a, buyer);
  const inventory = inventoryRows(buyer);
  const kinds = [...new Set(inventory.map((r) => r.e.kind))];
  if (!kinds.includes(app.family)) app.family = "";
  const nav = `<div class="or-caption">Équipement</div>${app.rail("family", "", "Tout l’inventaire", "boxes-stacked", inventory.length, app.family)}
        ${kinds.map((t) => app.rail("family", t, t, "diamond", inventory.filter((r) => r.e.kind === t).length, app.family)).join("")}`;
  const rows = inventory.filter(
    (r) =>
      (!app.family || r.e.kind === app.family) &&
      nrm([r.e.n, r.e.cat, r.e.sub].join(" ")).includes(nrm(app.iq || "")),
  );
  const body = `<div class="or-title"><h2>${esc(app.family || "Inventaire")}</h2><span>${rows.length}</span></div>${paged(app, rows, 12) || empty("Aucun objet ici.")}`;
  const tools = `<div class="or-tools">
      ${action("menu", "bars", "Navigation", 'class="or-menu"', true)}
      <label class="or-search">${ic("magnifying-glass")}<input type="search" data-k="iq" value="${esc(app.iq)}" aria-label="Recherche" placeholder="Rechercher dans l’inventaire"></label>
      <div class="or-switch">${["cards", "list"].map((x, i) => action("view", i ? "list" : "grip", i ? "Liste" : "Cartes", `data-v="${x}" aria-pressed="${app.view === x}"`, true)).join("")}</div>
    </div>`;
  const selected = app.liveRows.get(app.focused) || app.liveRows.values().next().value;
  if (selected?.ref !== app.focused) {
    app.focused = selected?.ref || "";
    app.qty = 1;
  }
  app.selectRow = selected;
  const drawer = app.drawer || "";
  const ticker = game.settings.get(MOD, "tickerOn") ? '<div class="bq-ticker" data-keep="ticker"></div>' : "";
  return `<div class="bq orbis is-pack ${th ? "ev" : ""}" data-drawer="${drawer}" ${th ? `style="--ev-a:${th.a};--ev-b:${th.b}"` : ""}>
      ${th ? `<div data-keep="decor">${decorHTML(s.event)}</div>` : ""}
      ${top}${ticker}
      <div class="or-layout">
        <aside class="or-nav"><div class="or-navhead">${profile}${action("dismiss", "xmark", "Fermer", 'class="or-menu"', true)}</div>
          <div class="or-routes" data-scroll="nav-${app.tab}">${nav}</div>
        </aside>
        <main class="or-shop">${tools}
          <div class="or-page" data-scroll="${app.tab}">
            ${body}
          </div>
        </main>
        <button type="button" class="or-shade" data-a="dismiss" aria-label="Fermer"></button>
        <aside class="or-detail" aria-label="Fiche et achat">${app.details(s)}</aside>
      </div>
    </div>`;
}
