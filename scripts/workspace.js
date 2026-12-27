/* Écrans annexes chargés à la demande. L’arborescence des 15 000+ références
 * n’est construite que pour la consultation ou la composition d’un rayon. */
import { action, ic, itemCard, inventoryRows, gold } from "./rpg.js";
import {
  MOD,
  esc,
  nrm,
  fmtFull,
  fmtShort,
  readShop as shop,
  myActors,
  entry,
  db,
  rankIdx,
  rarIdx,
  rankColor,
  catIcon3d,
  iconUrl,
  promoLeft,
  blocksWith,
} from "./shop-data.js";
import { decorHTML, themeOf } from "./themes.js";
import { places as wePlaces, worldButton } from "./worlds.js";
import { passWE, byWorld, byEpoch, epoIdx, lsGet, weOpts, worldList, epochList } from "./shop-options.js";
const option = (v, label, sel) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(label)}</option>`;
const empty = (msg) => `<p class="or-empty">${esc(msg)}</p>`;
const searchTerms = new WeakMap();
const searchKey = (e) => {
  if (!searchTerms.has(e)) searchTerms.set(e, nrm([e.n, e.cat, e.sub, e.id, e.origin, e.epoch].join(" ")));
  return searchTerms.get(e);
};
/* arbre du catalogue (types › familles › catégories › sous-catégories) avec les nombres d'objets ; recalculé quand la base change */
let _tree = null,
  _treeDb = null;
function catTree() {
  const d = db();
  if (_tree && _treeDb === d) return _tree;
  const items = d.items || [];
  const famMap = new Map();
  for (const c of d.cats || []) famMap.set(`${c.type}|${c.name}`, String(c.fam || "").trim());
  const famOf = (e) => famMap.get(`${e.t}|${e.cat}`) || "";
  const cnt = new Map();
  const inc = (k) => cnt.set(k, (cnt.get(k) || 0) + 1);
  for (const e of items) {
    inc(`t|${e.t}`);
    inc(`f|${e.t}|${famOf(e)}`);
    inc(`c|${e.t}|${e.cat}`);
    inc(`s|${e.t}|${e.cat}|${e.sub || ""}`);
  }
  const types = (d.types || [])
    .map((t) => {
      const cats = (d.cats || []).filter((c) => c.type === t.id);
      const fams = [];
      for (const c of cats) {
        const fn = String(c.fam || "").trim();
        let f = fams.find((x) => x.name === fn);
        if (!f) fams.push((f = { name: fn, cats: [], n: cnt.get(`f|${t.id}|${fn}`) || 0 }));
        f.cats.push({
          name: c.name,
          icon: c.icon,
          n: cnt.get(`c|${t.id}|${c.name}`) || 0,
          subs: (c.subs || [])
            .map((sb) => ({ name: sb.name, n: cnt.get(`s|${t.id}|${c.name}|${sb.name}`) || 0 }))
            .filter((sb) => sb.n),
        });
      }
      for (const f of fams) f.cats = f.cats.filter((c) => c.n);
      return { ...t, n: cnt.get(`t|${t.id}`) || 0, fams: fams.filter((f) => f.cats.length) };
    })
    .filter((t) => t.n);
  _tree = { total: items.length, types, famOf };
  _treeDb = d;
  return _tree;
}

function filterCount(app) {
  return app.tab === "cat"
    ? [app.cRar, app.cEpoch, app.cWorld, app.cRanks?.length].filter(Boolean).length
    : app.fCount();
}
function paged(app, rows, size, drag = false) {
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
  return pager + grid(app, rows.slice(page * size, (page + 1) * size), drag);
}
function grid(app, rows, drag = false) {
  if (!rows.length) return "";
  const cards = rows.map((r) => {
    app.liveRows.set(r.ref, r);
    return itemCard(r, app.focused === r.ref, drag);
  });
  return `<div class="or-grid ${app.view === "list" ? "list" : ""}">${cards.join("")}</div>`;
}
function composeOffers(app, list, s, balance, buyer) {
  const gm = game.user.isGM,
    q = nrm(app.q),
    f = app.f;
  const pass = (r) => {
    const e = r.e;
    return (
      (!q || nrm([e.n, e.cat, e.sub, e.origin, e.epoch].join(" ")).includes(q)) &&
      (!f.ranks.length || f.ranks.includes(e.rang)) &&
      (!f.type || f.type === e.t) &&
      (!f.rar || f.rar === e.rar) &&
      passWE(e, f.world, f.epoch) &&
      (!f.afford || r.price <= balance)
    );
  };
  if (!list.length)
    return (
      empty(gm && !app.viewAs ? "Crée un rayon pour commencer." : "Aucune offre disponible pour ce personnage.") +
      (gm ? action("newBlock", "plus", "Nouveau rayon") : "")
    );
  const html = list
    .map(({ b, lock }) => {
      const collapsed = app.aisle !== b.id;
      const items = collapsed ? [] : (b.items || []).map((it) => ({ it, e: it.tag ? null : entry(it.id) }));
      const rows = app
        .sortItems(items, b)
        .map((x) => app.offer(x, b, s, buyer))
        .filter(pass);
      const promo = b.promo?.on
        ? `<span class="or-promo">−${Number(b.promo.pct) || 0} % ${esc(b.promo.label)} ${esc(promoLeft(b.promo))}</span>`
        : "";
      const why =
        lock?.why === "tag"
          ? lock.tags
              .map((id) => s.tags.find((t) => t.id === id)?.name)
              .filter(Boolean)
              .join(", ")
          : s.levels[(lock?.need || 1) - 1]?.n;
      const showTag = gm && (b.hidden || b.event || b.to?.actors?.length || b.to?.groups?.length);
      return `<section class="or-block" data-b="${esc(b.id)}">
        <header class="or-title">
          <button type="button" data-a="collapse" aria-expanded="${!collapsed}"><h2>${esc(b.name)}</h2>${ic(collapsed ? "chevron-right" : "chevron-down")}</button>
          ${promo}${lock ? `<span>${ic("lock")} ${esc(why)} requis</span>` : ""}
          ${showTag ? `<span>${b.hidden ? "Masqué" : b.event ? esc(b.event) : "Ciblé"}</span>` : ""}
          ${
            gm
              ? `<div class="or-rowtools">${action("source", "plus", "Objet Foundry")}${action("editBlock", "pen", "Modifier le rayon", "", true)}
            ${action("restockB", "boxes-stacked", "Réapprovisionner", "", true) + action("upBlock", "arrow-up", "Monter", "", true) + action("delBlock", "trash", "Supprimer", "", true)}</div>`
              : ""
          }
        </header>
        ${
          !collapsed
            ? `${b.desc ? `<p>${esc(b.desc)}</p>` : ""}${paged(app, rows, 6, true)}
          ${gm ? '<div class="or-drop">Dépose ici un objet Foundry ou un article du catalogue.</div>' : ""}`
            : ""
        }
      </section>`;
    })
    .join("");
  return (
    html ||
    empty("Aucune correspondance. Modifie la recherche ou les filtres.") +
      action("reset", "rotate-left", "Tout effacer")
  );
}

function library(app) {
  const group = app.cGroup || "rank";
  if (!app.cpath.t && !app.cq?.trim() && !app.cRar && !app.cEpoch && !app.cWorld && !app.cRanks?.length) {
    return `<div class="sy-reserve"><h2>[ Catalogue ]</h2><p>Choisis une catégorie ou recherche un objet.</p>
        <div>${catTree()
          .types.map((t) => action("cPath", "diamond", t.label || t.name, `data-t="${esc(t.id)}"`))
          .join("")}</div></div>`;
  }
  const list = catBase(app, true);
  const buckets = new Map();
  for (const e of list) {
    const key = (group === "world" ? e.origin : group === "epoch" ? e.epoch : e.rang) || "";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(e);
  }
  const keys = [...buckets.keys()].sort((a, b) =>
    group === "world"
      ? byWorld({ origin: a }, { origin: b })
      : group === "epoch"
        ? epoIdx(a) - epoIdx(b)
        : rankIdx(b) - rankIdx(a),
  );
  const top = `<div class="or-title">${crumbsHTML(app)}<span>${fmtFull(list.length)} objets</span></div>`;
  const sorted = keys.flatMap((key) => sortCat(app, buckets.get(key)));
  const rows = sorted.map((e) => ({ ref: "c:" + e.id, e, price: Number(e.price) || 0 }));
  return (
    top +
    (paged(app, rows, 12, game.user.isGM) ||
      empty("Aucun objet trouvé.") + action("reset", "rotate-left", "Tout effacer"))
  );
}

function catBase(app, useRanks = true) {
  const T = catTree();
  const p = app.cpath;
  const q = nrm(app.cq);
  const all = app.cAll && q;
  let L = db().items || [];
  if (!all && p.t)
    L = L.filter(
      (e) => e.t === p.t && (!p.f || T.famOf(e) === p.f) && (!p.c || e.cat === p.c) && (!p.s || e.sub === p.s),
    );
  if (q) L = L.filter((e) => searchKey(e).includes(q));
  if (app.cRar) L = L.filter((e) => e.rar === app.cRar);
  if (app.cWorld || app.cEpoch) L = L.filter((e) => passWE(e, app.cWorld, app.cEpoch));
  if (useRanks && app.cRanks?.length) L = L.filter((e) => app.cRanks.includes(e.rang));
  return L;
}
function sortCat(app, L) {
  const by = {
    priceA: (x, y) => (Number(x.price) || 0) - (Number(y.price) || 0),
    priceD: (x, y) => (Number(y.price) || 0) - (Number(x.price) || 0),
    rar: (x, y) => rarIdx(y.rar) - rarIdx(x.rar) || String(x.n).localeCompare(String(y.n), "fr"),
    world: (x, y) => byWorld(x, y) || byEpoch(x, y) || String(x.n).localeCompare(String(y.n), "fr"),
    epoch: (x, y) => byEpoch(x, y) || byWorld(x, y) || String(x.n).localeCompare(String(y.n), "fr"),
  }[app.cSort];
  return L.slice().sort(by || ((x, y) => String(x.n).localeCompare(String(y.n), "fr")));
}
function treeHTML(app, compact = false) {
  const T = catTree();
  const p = app.cpath;
  const open = (app.cOpen ||= new Set(lsGet("cOpen", [])));
  const node = (cls, attrs, label, n, { icon = "", caret = null, on = false, color = "" } = {}) =>
    `<a class="tn ${cls}${on ? " on" : ""}" data-a="cPath" ${attrs}${color ? ` style="--tc:${esc(color)}"` : ""}>${caret == null ? "<i class='cr'></i>" : `<i class="cr fa-solid fa-chevron-right${caret ? " op" : ""}" data-a="cTog"></i>`}${icon}<span>${esc(label)}</span><em>${n.toLocaleString("fr-FR")}</em></a>`;
  let h = node("all", `data-t=""`, "Tout le catalogue", T.total, {
    on: !p.t,
    icon: `<i class="ti fa-solid fa-gem"></i>`,
  });
  for (const t of T.types) {
    const kT = `t|${t.id}`;
    const oT = open.has(kT);
    h +=
      `<div class="tg" style="--tc:${esc(t.color || "#7cc4ff")}">` +
      node("t", `data-t="${esc(t.id)}"`, t.label || t.name, t.n, {
        on: p.t === t.id && !p.f && !p.c,
        caret: oT,
        icon: `<i class="ti ico" style="--ico:url('${esc(iconUrl(t.icon))}')"></i>`,
      });
    if (oT)
      for (const f of t.fams) {
        const kF = `${kT}|${f.name}`;
        const oF = !f.name || open.has(kF);
        if (f.name)
          h += node("f", `data-t="${esc(t.id)}" data-f="${esc(f.name)}"`, f.name, f.n, {
            on: p.t === t.id && p.f === f.name && !p.c,
            caret: oF,
          });
        if (oF)
          for (const c of f.cats) {
            const kC = `${kT}|c|${c.name}`;
            const oC = open.has(kC);
            h += node(
              `c${f.name ? "" : " nf"}`,
              `data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}"`,
              c.name,
              c.n,
              {
                on: p.t === t.id && p.c === c.name && !p.s,
                caret: c.subs.length ? oC : null,
                icon: catIcon3d(t.id, c.name)
                  ? `<img class="ti3" src="${esc(catIcon3d(t.id, c.name))}" alt="" loading="lazy">`
                  : c.icon
                    ? `<i class="ti ico sm" style="--ico:url('${esc(iconUrl(c.icon))}')"></i>`
                    : "",
              },
            );
            if (oC) {
              for (const sb of c.subs)
                h += node(
                  `s${f.name ? "" : " nf"}`,
                  `data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}" data-s="${esc(sb.name)}"`,
                  sb.name,
                  sb.n,
                  { on: p.t === t.id && p.c === c.name && p.s === sb.name },
                );
              if (!compact && c.subs.length > 4)
                h += `<button class="tcol c${f.name ? "" : " nf"}" data-a="cTog" data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}" data-tooltip="Réduire ${esc(c.name)}"><i class="fa-solid fa-chevron-up"></i></button>`;
            }
          }
        if (f.name && oF && !compact)
          h += `<button class="tcol f" data-a="cTog" data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-tooltip="Réduire ${esc(f.name)}"><i class="fa-solid fa-chevron-up"></i></button>`;
      }
    if (oT)
      h += `<button class="tcol t" data-a="cTog" data-t="${esc(t.id)}"><i class="fa-solid fa-chevron-up"></i><span>Réduire ${esc(t.label || t.name)}</span></button>`;
    h += `</div>`;
  }
  return `<nav class="bq-tree${compact ? " compact" : ""}">${h}</nav>`;
}
function crumbsHTML(app) {
  const T = catTree();
  const p = app.cpath;
  const t = T.types.find((x) => x.id === p.t);
  const parts = [`<a data-a="cPath" data-t="">Catalogue</a>`];
  if (t)
    parts.push(
      `<a data-a="cPath" data-t="${esc(t.id)}" style="color:${esc(t.color)}">${esc(t.label || t.name)}</a>`,
    );
  if (p.f) parts.push(`<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}">${esc(p.f)}</a>`);
  if (p.c)
    parts.push(`<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}" data-c="${esc(p.c)}">${esc(p.c)}</a>`);
  if (p.s)
    parts.push(
      `<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}" data-c="${esc(p.c)}" data-s="${esc(p.s)}">${esc(p.s)}</a>`,
    );
  return `<div class="bq-crumbs">${parts.join(`<i class="fa-solid fa-chevron-right"></i>`)}</div>`;
}
function catalogFilters(app) {
  const grp = app.cGroup || "rank";
  const d = db(),
    base = catBase(app, false);
  const byR = new Map();
  for (const e of base) byR.set(e.rang, (byR.get(e.rang) || 0) + 1);
  const chips = `<div class="bq-rchips">${(d.ranks || []).map((r) => `<button class="bq-hex${app.cRanks?.includes(r.id) ? " on" : ""}${byR.get(r.id) ? "" : " zero"}" data-a="cRank" data-v="${esc(r.id)}" style="--rc:${rankColor(r.id)}"><b>${esc(r.id)}</b><em>${(byR.get(r.id) || 0).toLocaleString("fr-FR")}</em></button>`).join("")}${app.cRanks?.length ? `<button class="bq-b sm" data-a="cRankClr"><i class="fa-solid fa-xmark"></i> Tous les rangs</button>` : ""}</div>`;
  return `<div class="bq-filters">${chips}
      <button class="bq-b sm${app.cAll ? " on" : ""}" data-a="cAll" data-tooltip="Chercher dans tout le catalogue (sinon dans la sélection)"><i class="fa-solid fa-globe"></i><span>Partout</span></button>
      <select data-k="cRar"><option value="">Toutes raretés</option>${(d.rars || []).map((r) => `<option${app.cRar === r.name ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
      ${wePlaces() ? worldButton(app.cWorld, d, 'data-a="pickWorld"') : `<select data-k="cWorld" data-tooltip="Monde d'origine">${weOpts(app.cWorld, "Tous les mondes", "(sans monde)", worldList())}</select>`}
      <select data-k="cEpoch" data-tooltip="Époque">${weOpts(app.cEpoch, "Toutes époques", "(sans époque)", epochList())}</select>
      <select data-k="cGroup" data-tooltip="Classer les objets par rang, par monde d'origine ou par époque">${[
        ["rank", "Classer · Rang"],
        ["world", "Classer · Monde"],
        ["epoch", "Classer · Époque"],
      ]
        .map(([k, l]) => `<option value="${k}"${grp === k ? " selected" : ""}>${l}</option>`)
        .join("")}</select>
      <select data-k="cSort" data-tooltip="Tri dans chaque groupe">${[
        ["name", "Tri · Nom"],
        ["priceA", "Tri · Prix croissant"],
        ["priceD", "Tri · Prix décroissant"],
        ["rar", "Tri · Rareté"],
        ["world", "Tri · Monde"],
        ["epoch", "Tri · Époque"],
      ]
        .map(([k, l]) => `<option value="${k}"${(app.cSort || "name") === k ? " selected" : ""}>${l}</option>`)
        .join("")}</select>
      <button type="button" class="bq-b" data-a="reset">Effacer</button>
    </div>`;
}
function composeLeftHTML(app) {
  const s = shop();
  const chosen = app.cpath.t || app.cq?.trim();
  const L = chosen ? sortCat(app, catBase(app, true)) : [];
  const show = L.slice(0, app.cN || 24);
  return `<aside class="bq-src"><div class="bq-srch"><label class="bq-search wide"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-k="cq" value="${esc(app.cq || "")}" placeholder="Chercher dans le catalogue…"></label>
      ${crumbsHTML(app)}<small>${chosen ? L.length.toLocaleString("fr-FR") + " objets · clique ou glisse vers un rayon" : "Choisis une catégorie ou saisis un nom."}</small></div>${treeHTML(app, true)}
      <div class="bq-srcl">${show
        .map((e) => {
          const inB = blocksWith(s, e.id)[0];
          return `<div class="bq-src-it${inB ? " used" : ""}" draggable="true" tabindex="0" role="button" data-a="stockFromList" data-id="${esc(e.id)}" style="--rc:${rankColor(e.rang)}"><span class="rk">${esc(e.rang)}</span><b>${esc(e.n)}</b><small>${esc(e.sub || e.cat || "")}</small><em>${fmtShort(e.price)}</em>${inB ? `<i class="fa-solid fa-store" data-tooltip="Déjà dans « ${esc(inB.name)} »"></i>` : ""}</div>`;
        })
        .join("")}
      ${L.length > show.length ? `<button class="bq-more-btn" data-a="srcMore">+ ${Math.min(24, L.length - show.length)}</button>` : ""}</div></aside>`;
}

export function workspace(app, { s, a, buyer, gm, balance, cartN, list, tabs, compose }) {
  const cat = app.tab === "cat",
    pack = app.tab === "pack",
    offers = app.tab === "shop";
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
  let nav, body;
  if (cat) {
    nav = `<div class="or-caption">Catégories</div>${treeHTML(app)}`;
    body = library(app);
  } else if (pack) {
    const inventory = inventoryRows(buyer);
    const kinds = [...new Set(inventory.map((r) => r.e.kind))];
    if (!kinds.includes(app.family)) app.family = "";
    nav = `<div class="or-caption">Équipement</div>${app.rail("family", "", "Tout l’inventaire", "boxes-stacked", inventory.length, app.family)}
        ${kinds.map((t) => app.rail("family", t, t, "diamond", inventory.filter((r) => r.e.kind === t).length, app.family)).join("")}`;
    const rows = inventory.filter(
      (r) =>
        (!app.family || r.e.kind === app.family) &&
        nrm([r.e.n, r.e.cat, r.e.sub].join(" ")).includes(nrm(app.iq || "")),
    );
    body = `<div class="or-title"><h2>${esc(app.family || "Inventaire")}</h2><span>${rows.length}</span></div>${paged(app, rows, 12) || empty("Aucun objet ici.")}`;
  } else {
    if (!list.some((x) => x.b.id === app.aisle)) app.aisle = list[0]?.b.id || "";
    nav = composeLeftHTML(app);
    if (gm)
      nav += `<div class="or-actions">${action("newBlock", "plus", "Nouveau rayon")}${action("sync", "arrows-rotate", "Actualiser les liens")}</div>`;
    body = composeOffers(app, list, s, balance, buyer);
  }
  const key = cat ? "cq" : pack ? "iq" : "q";
  const tools = `<div class="or-tools">
      ${action("menu", "bars", "Navigation", 'class="or-menu"', true)}
      <label class="or-search">${ic("magnifying-glass")}<input type="search" data-k="${key}" value="${esc(app[key])}" aria-label="Recherche" placeholder="${cat ? "Rechercher dans le catalogue" : pack ? "Rechercher dans l’inventaire" : "Rechercher un objet…"}"></label>
      ${!pack ? action("filters", "sliders", "Filtres" + (filterCount(app) ? " · " + filterCount(app) : ""), `aria-pressed="${app.showF}"`) : ""}
      ${
        offers
          ? `<select data-k="fSort" aria-label="Trier par">${[
              ["default", "Sélection"],
              ["rank", "Rang"],
              ["priceA", "Prix croissant"],
              ["priceD", "Prix décroissant"],
              ["name", "Nom"],
              ["world", "Monde"],
              ["epoch", "Époque"],
            ]
              .map(([k, l]) => option(k, l, app.f.sort))
              .join("")}</select>`
          : ""
      }
      <div class="or-switch">${["cards", "list"].map((x, i) => action("view", i ? "list" : "grip", i ? "Liste" : "Cartes", `data-v="${x}" aria-pressed="${app.view === x}"`, true)).join("")}</div>
      ${gm && offers ? action("compose", "layer-group", compose ? "Terminer" : "Composer", `aria-pressed="${compose}"`) : ""}
      ${gm && cat ? action("newEntry", "plus", "Nouvel objet") : ""}
    </div>`;
  const selected = app.liveRows.get(app.focused) || app.liveRows.values().next().value;
  if (selected?.ref !== app.focused) {
    app.focused = selected?.ref || "";
    app.qty = 1;
  }
  app.selectRow = selected;
  const drawer = app.drawer || "";
  const ticker = game.settings.get(MOD, "tickerOn") ? '<div class="bq-ticker" data-keep="ticker"></div>' : "";
  const mode = compose ? "is-compose" : "";
  return `<div class="bq orbis ${mode} ${th ? "ev" : ""}" data-drawer="${drawer}" ${th ? `style="--ev-a:${th.a};--ev-b:${th.b}"` : ""}>
      ${th ? `<div data-keep="decor">${decorHTML(s.event)}</div>` : ""}
      ${top}${ticker}
      <div class="or-layout">
        <aside class="or-nav"><div class="or-navhead">${profile}${action("dismiss", "xmark", "Fermer", 'class="or-menu"', true)}</div>
          <div class="or-routes" data-scroll="nav-${app.tab}">${nav}</div>
        </aside>
        <main class="or-shop">${tools}
          <div class="or-page" data-scroll="${app.tab}">
            ${app.showF && !pack ? (cat ? catalogFilters(app) : app.filtersHTML()) : ""}
            ${body}
          </div>
        </main>
        <button type="button" class="or-shade" data-a="dismiss" aria-label="Fermer"></button>
        <aside class="or-detail" aria-label="Fiche et achat">${app.details(s)}</aside>
      </div>
    </div>`;
}
