/* Boutique RPG — la navigation et la sélection restent locales.
 * Le stock, les accès et l'achat sont arbitrés par shop-data.js sur le poste MJ. */
import {
  worldItem,
  worldItemLabel,
  catalogOffer,
  linkSource,
  pickSource,
  refreshSources,
  openSource,
} from "./sources.js";
import { storefront, spotlight } from "./market.js";
import { addCollection } from "./collections.js";
import { action, ic, equip, tagEntry, profile, gold } from "./rpg.js";
import {
  MOD,
  C,
  quote,
  esc,
  fmtFull,
  readShop as shop,
  shopOf,
  levelOf,
  myActors,
  hasShopSkill,
  tagsOf,
  entry,
  db,
  rankIdx,
  rarIdx,
  unitPrice,
  visibleFor,
  findItem,
  buy,
  TAG_RARITY,
  editShop,
  blocksWith,
  uid,
  cosOwned,
} from "./shop-data.js";
import * as SFX from "./sfx.js";
import { pickWorld } from "./worlds.js";
import { byWorld, byEpoch, lsGet, lsSet, weOpts, worldList, epochList } from "./shop-options.js";
const { ApplicationV2, DialogV2 } = foundry.applications.api;

const defaultFilters = () => ({
  ranks: [],
  type: "",
  sort: "default",
  afford: false,
  rar: "",
  world: "",
  epoch: "",
});
const clamp = (q, max = 9999) => Math.max(1, Math.min(max, Math.floor(Number(q) || 1)));
const empty = (msg) => `<p class="or-empty">${esc(msg)}</p>`;
const stepper = (n, max) => `<div class="or-step">
  ${action("minus", "minus", "Diminuer", n <= 1 ? "disabled" : "", true)}
  <input data-qty type="number" step="1" min="1" max="${max}" aria-label="Quantité" value="${n}">
  ${action("plus", "plus", "Augmenter", n >= max ? "disabled" : "", true)}</div>`;

export class ShopApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "lh-catalogue",
    classes: ["bq-app", "ms-fsable"],
    window: { title: "Boutique", icon: "fa-solid fa-store", resizable: true, minimizable: true },
    position: { width: 1120, height: 748 },
  };
  static instance = null;
  static open(opts = {}) {
    const app = (ShopApp.instance ||= foundry.applications.instances.get("lh-catalogue") || new ShopApp());
    if (opts.tab) {
      app.tab = opts.tab;
      app.drawer = "";
      app.compose = false;
    }
    if (opts.actor) {
      app.actorId = opts.actor.id || opts.actor;
      if (game.user.isGM) app.viewAs = app.actorId;
    }
    app.render({ force: true });
    return app;
  }
  constructor(o) {
    super(o);
    this.tab = "shop";
    this.actorId = null;
    this.viewAs = "";
    this.q = "";
    this.f = defaultFilters();
    this.page = 0;
    this.view = lsGet("view", "cards");
    this.qty = 1;
    this.iq = "";
    this.focused = "";
    this.busy = false;
    this.cart = [];
    this.compose = false;
    this.showF = false;
    this.news = null;
    this.cq = "";
    this.cN = 24;
  }
  get title() {
    return "Boutique";
  }
  /** personnage qui achète (MJ : celui qu'il « voit comme », sinon aucun = vue MJ complète) */
  get actor() {
    if (game.user.isGM) {
      const a = this.viewAs ? game.actors.get(this.viewAs) : null;
      return a || null;
    }
    const l = myActors();
    return l.find((a) => a.id === this.actorId) || game.user.character || l[0] || null;
  }
  get buyer() {
    if (game.user.isGM) return this.actor || game.actors.get(this.actorId) || null;
    return this.actor;
  }

  get shoppingAllowed() {
    return (
      game.user.isGM ||
      (game.settings.get(MOD, "playersCanBuy") &&
        game.settings.get(MOD, "playersCanOpen") &&
        (!this.buyer || hasShopSkill(this.buyer)))
    );
  }

  get stage() {
    return this.tab === "shop" && !this.compose;
  }

  async _renderHTML() {
    if (!game.user.isGM && !game.settings.get(MOD, "playersCanOpen")) {
      this.cart = [];
      return '<div class="mk"><div class="mk-empty">La boutique est fermée.</div></div>';
    }
    // Une mise à jour du stock peut arriver pendant les 125 ms d’attente de recherche.
    if (this.pendingSearch?.isConnected) {
      this[this.pendingSearch.dataset.k] = this.pendingSearch.value;
      this.page = 0;
      this.pendingSearch = null;
      clearTimeout(this.searchTimer);
    }
    await C.loadBase();
    const s = shop(),
      gm = game.user.isGM,
      a = this.actor,
      buyer = a || (gm && game.actors.get(this.actorId)) || null;
    const pub = gm || game.settings.get(MOD, "catalogPublic");
    const owns = buyer && (gm || buyer.isOwner) && game.system.id === "manhwa-sheet";
    const tabs = [
      ["shop", "store", "Boutique"],
      ...(pub ? [["cat", "book-open", "Catalogue"]] : []),
      ...(owns ? [["pack", "box-open", "Inventaire"]] : []),
    ];
    if (!tabs.some(([key]) => key === this.tab)) this.tab = "shop";
    if (!gm) this.compose = false;
    if (this.buyerKey !== buyer?.uuid) {
      this.cart = [];
      this.page = 0;
      this.aisle = "";
      this.buyerKey = buyer?.uuid;
      this.focused = "";
      this.qty = 1;
      this.drawer = "";
    }
    const offers = this.tab === "shop";
    const balance = this.balance(),
      cartN = this.cart.reduce((n, x) => n + x.q, 0);
    const compose = gm && offers && this.compose;
    const visible = this.stage || this.cart.length ? visibleFor(a, s) : [];
    // La composition ne résout que les articles du rayon déplié.
    const list = compose ? s.blocks.map((b) => ({ b })) : visible;
    this.liveRows = new Map();
    this.onSale = new Map();
    const wanted = new Set(this.cart.map((l) => l.k));
    if (wanted.size) {
      for (const { b, items } of visible)
        for (const x of items) {
          if (wanted.has(x.it.k)) this.onSale.set(x.it.k, this.offer(x, b, s, buyer));
        }
    }
    if (this.stage) {
      return storefront(this, { s, a, buyer, gm, list, balance, cartN, pub, owns });
    }
    this.renderWorkspace ||= (await import("./workspace.js")).workspace;
    return this.renderWorkspace(this, { s, a, buyer, gm, balance, cartN, list, tabs, compose });
  }

  balance() {
    return this.buyer ? Number(foundry.utils.getProperty(this.buyer, C.buyMapping().actorGoldPath)) || 0 : 0;
  }
  rail(act, value, label, glyph, count, current) {
    return `<button type="button" class="or-route" data-a="${act}" data-v="${esc(value)}" aria-pressed="${current === value}">${ic(esc(glyph))}<span>${esc(label)}</span><small>${fmtFull(count)}</small></button>`;
  }
  offer(x, block, s, buyer = this.buyer) {
    const { it, lock } = x;
    const e = it.tag ? tagEntry(s.tags.find((t) => t.id === it.tag)) : x.e;
    const used = shopOf(buyer).bought?.[it.k] || 0;
    const limit = Number(it.limit) || 0;
    const unique = !!(it.tag || e?.cosm);
    const stock = it.stock != null && it.stock !== "" ? Math.max(0, Number(it.stock)) : Infinity;
    const max = Math.min(stock, limit ? Math.max(0, limit - used) : Infinity, unique ? 1 : 9999);
    const owned = it.tag ? tagsOf(buyer, s).some((t) => t.id === it.tag) : cosOwned(buyer, e);
    const reason =
      !e || e.missing
        ? "Indisponible"
        : lock
          ? lock.why === "lv" && s.levels[lock.need - 1]
            ? s.levels[lock.need - 1].n + " requis"
            : "Accès requis"
          : owned
            ? "Déjà obtenu"
            : !stock
              ? "Épuisé"
              : !max
                ? "Limite atteinte"
                : "";
    return {
      ref: "o:" + it.k,
      it,
      block,
      price: unitPrice(it, block),
      e: e || { n: "Objet introuvable", missing: true },
      used,
      reason,
      max,
      unique,
    };
  }

  details(s) {
    const row = this.selectRow;
    this.offerQuote = null;
    const cart = this.drawer === "cart";
    if (this.stage && !cart && this.drawer !== "detail") return spotlight(this, row);
    const head = `<header class="or-dhead"><span>${cart ? "Panier" : row?.doc ? "Inventaire" : "Fiche de l’objet"}</span>
      ${action("dismiss", "xmark", "Fermer", cart ? "" : 'class="or-dismiss"', true)}</header>`;
    if (cart) return head + this.basketHTML();
    if (!row) return head + empty("Sélectionne un objet pour consulter sa fiche.");
    const { it, e, block, doc, eq } = row;
    let controls = "";
    if (doc) {
      controls = action("sheet", "book-open", "Fiche d’origine");
      if (eq)
        controls += action(
          "equip",
          "shield-halved",
          eq.active ? "Déséquiper" : "Équiper",
          `data-item="${esc(doc.id)}" class="or-primary"`,
        );
    } else if (game.user.isGM) {
      const world = worldItemLabel(e);
      if (world) controls += action("world", "box", world, 'class="sy-model"');
      if (!e.missing && !it?.tag) controls += action("give", "gift", "Donner");
      if (!it) controls += action("add", "plus", "Au rayon", 'class="or-primary"');
      if (it) {
        controls +=
          action("editOffer", "sliders", "Offre") +
          action("verify", "check", "Vérifier", `aria-pressed="${!!it.verified}"`, true) +
          action("rmItem", "xmark", "Retirer du rayon", "", true);
      }
      if (!e.missing && !it?.tag && !(world && e.direct && !e.src?.startsWith("Compendium.")))
        controls += action("editObject", "pen", e.direct ? "Ouvrir la source" : "Modifier l’objet", "", true);
      if (!it) controls += action("delEntry", "trash", e.cosm ? "Masquer" : "Retirer du catalogue", "", true);
    }
    const footer = !it && !doc ? `<div class="or-total"><span>Valeur</span>${gold(row.price, true)}</div>` : "";
    return (
      head +
      `<div class="or-reading" data-scroll="article">${profile(row, s)}</div>
      <footer class="or-checkout" data-b="${esc(block?.id)}" data-k="${esc(it?.k)}" data-id="${esc(e.id)}">
        ${footer}${it ? this.checkout(row) : ""}
        ${controls ? `<div class="or-manage">${controls}</div>` : ""}
      </footer>`
    );
  }
  checkout(r) {
    const buyer = this.buyer;
    if (!this.stage || !this.onSale.has(r.it.k)) return "";
    if (!buyer) return '<div class="or-note">Choisis un personnage pour acheter.</div>';
    const msg =
      r.reason ||
      (!this.shoppingAllowed
        ? !hasShopSkill(buyer)
          ? "Compétence requise · " + game.settings.get(MOD, "shopSkill")
          : "Consultation uniquement"
        : "");
    if (msg) return `<div class="or-note">${ic("lock")} ${esc(msg)}</div>`;
    this.qty = clamp(this.qty, r.max);
    this.offerQuote = quote(r.it, r.block, this.qty);
    const amount = this.offerQuote.expected;
    const short = C.buyMapping().deduct !== false && amount > this.balance();
    const inCart = this.cart.find((x) => x.k === r.it.k)?.q || 0;
    return `<div class="or-total">
      ${r.unique ? "<span>Total</span>" : stepper(this.qty, r.max)}${gold(amount, true)}
    </div>
    <div class="or-buy">
      ${action("buy", "coins", short ? "Solde insuffisant" : "Acheter", `class="or-primary" ${this.busy || short ? "disabled" : ""}`)}
      ${action("basket", "cart-plus", inCart ? "Ajouté · " + inCart : "Au panier", this.busy || inCart + this.qty > r.max ? "disabled" : "")}
    </div>`;
  }

  basketHTML() {
    this.cartQuotes = [];
    if (!this.shoppingAllowed) return empty("Consultation uniquement.");
    let blocked = false,
      total = 0;
    const html = this.cart
      .map((l) => {
        const row = this.onSale?.get(l.k);
        const q = row && quote(row.it, row.block, l.q);
        const reason = !row ? "Retiré de la vente" : row.reason || (l.q > row.max ? "Quantité indisponible" : "");
        if (reason) blocked = true;
        if (q) {
          this.cartQuotes.push(q);
          total += q.expected;
        }
        return `<article data-line="${esc(l.k)}">
        <div><strong>${esc(row?.e.n || l.name)}</strong>${action("removeLine", "xmark", "Retirer du panier", "", true)}</div>
        ${reason ? `<small>${esc(reason)}</small>` : ""}
        <div>${row && !row.unique ? stepper(l.q, row.max) : "× 1"}${gold(q?.expected || 0, true)}</div>
      </article>`;
      })
      .join("");
    if (!html) return empty("Ton panier est vide.") + action("dismiss", "arrow-left", "Continuer");
    const funds = this.balance(),
      deduct = C.buyMapping().deduct !== false;
    const short = deduct && total > funds;
    return `<div class="or-lines" data-scroll="basket">${html}</div>
      <footer class="or-checkout"><div class="or-total">Total ${gold(total, true)}</div>
      <div class="or-total">${short ? "Manque" : "Solde après achat"} ${gold(Math.abs(funds - (deduct ? total : 0)), true)}</div>
      <div class="or-buy">${action("pay", "coins", "Tout acheter", `class="or-primary" ${blocked || short || this.busy || !this.buyer ? "disabled" : ""}`)}
        ${action("clearCart", "trash", "Vider")}</div></footer>`;
  }

  patchDetails(reset = false) {
    const root = this.element?.querySelector(".mk, .orbis"),
      detail = root?.querySelector(".or-detail");
    if (!detail) return;
    const sc = detail.querySelector("[data-scroll]"),
      y = reset ? 0 : sc?.scrollTop || 0;
    root.dataset.drawer = this.drawer || "";
    root.querySelector("[data-a=cart]")?.setAttribute("aria-pressed", String(this.drawer === "cart"));
    root.querySelector(".mk-top [data-a=menu]")?.setAttribute("aria-expanded", String(this.drawer === "nav"));
    if (!["find", "nav"].includes(this.drawer)) root.querySelector(".mk-pop")?.remove();
    detail.innerHTML = this.details(shop());
    if (reset) detail.scrollTop = 0;
    if (reset && this.stage && ["detail", "cart", "spot"].includes(this.drawer)) {
      const close = detail.querySelector("[data-a=dismiss]");
      if (close?.offsetWidth) close.focus({ preventScroll: true });
    }
    const next = detail.querySelector("[data-scroll]");
    if (next) next.scrollTop = y;
    for (const card of root.querySelectorAll(".or-item"))
      card.setAttribute("aria-pressed", String(card.dataset.ref === this.focused));
  }
  select(ref) {
    if (this.busy) return;
    const row = this.liveRows.get(ref);
    if (!row) return;
    this.focused = ref;
    this.selectRow = row;
    this.drawer = this.stage ? "spot" : "detail";
    this.qty = 1;
    this.patchDetails(true);
  }
  async purchase(lines, cart) {
    const buyer = this.buyer;
    if (!this.shoppingAllowed || this.busy || !buyer || !lines?.length || buyer.uuid !== this.buyerKey) return;
    this.busy = true;
    this.patchDetails();
    try {
      const r = await buy(buyer, lines);
      if (r?.ok) {
        SFX.coins(lines.reduce((sum, l) => sum + l.q, 0));
        if (buyer.uuid === this.buyer?.uuid) {
          if (cart) this.cart = [];
          this.qty = 1;
          this.drawer = "";
        }
      }
    } finally {
      this.busy = false;
      if (this.rendered) this.render();
    }
  }
  changeQty(el, delta = 0) {
    const line = el.closest("[data-line]")?.dataset.line;
    const l = this.cart.find((x) => x.k === line);
    const max = l ? this.onSale.get(l.k)?.max : this.selectRow?.max;
    const amount = clamp(delta ? (l ? l.q : this.qty) + delta : el.value, max);
    if (!delta && (l ? l.q : this.qty) === amount) return amount;
    if (l) l.q = amount;
    else this.qty = amount;
    // La frappe ne doit remplacer ni le champ actif, ni le bouton sous le pointeur.
    if (!delta) {
      const current = el.closest(".or-detail"),
        fresh = document.createElement("template");
      fresh.innerHTML = this.details(shop());
      for (const selector of [".or-gold", ".or-step button", ".or-buy button"]) {
        const updated = fresh.content.querySelectorAll(selector);
        current.querySelectorAll(selector).forEach((node, i) => {
          if (!updated[i]) return;
          if (node.innerHTML !== updated[i].innerHTML) node.innerHTML = updated[i].innerHTML;
          if (node.tagName === "BUTTON") node.disabled = updated[i].disabled;
        });
      }
      const totals = fresh.content.querySelectorAll(".or-checkout .or-total");
      if (l)
        current.querySelectorAll(".or-checkout .or-total").forEach((n, i) => {
          if (totals[i]) n.innerHTML = totals[i].innerHTML;
        });
      return amount;
    }
    const idx = Array.from(el.closest(".or-detail").querySelectorAll(".or-step button")).indexOf(el);
    this.patchDetails();
    const buttons = this.element.querySelectorAll(".or-detail .or-step button");
    (buttons[idx]?.disabled ? buttons[idx ^ 1] : buttons[idx])?.focus({ preventScroll: true });
  }
  whoHTML(s, a, buyer) {
    const gm = game.user.isGM;
    const L = myActors();
    if (gm && !a)
      return `<div class="bq-who gm"><span class="bq-lv" style="--lc:#e9cf8e"><i class="fa-solid fa-crown"></i>Vue MJ</span></div>`;
    const sel =
      !gm && L.length > 1
        ? `<i class="bq-nmi fa-solid fa-user-astronaut"></i><select data-k="actor" class="nmsel">${L.map((x) => `<option value="${x.id}"${x.id === buyer?.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`
        : `<b class="nm"><i class="fa-solid fa-user-astronaut"></i><span>${esc(buyer?.name || "—")}</span></b>`;
    const lv = levelOf(buyer);
    const L0 = s.levels[lv - 1];
    const can = hasShopSkill(buyer);
    const tags = tagsOf(buyer, s).sort((x, y) => (y.rarity || 0) - (x.rarity || 0));
    const MAXB = 4;
    const shown = tags.slice(0, MAXB),
      more = tags.slice(MAXB);
    const badge = (t) =>
      `<span class="bq-tagb" style="--tc:${esc(t.color || TAG_RARITY[t.rarity || 0][1])}" data-tooltip="${esc(`<b>${t.name}</b><br>${TAG_RARITY[t.rarity || 0][0]}${t.desc ? `<br>${t.desc}` : ""}`)}"><i class="fa-solid ${esc(t.icon || "fa-tag")}"></i>${esc(t.name)}</span>`;
    return `<div class="bq-who">${sel}<span class="bq-lv" style="--lc:${esc(L0.c)}" data-tooltip="Niveau de boutique ${lv} / 10"><i class="fa-solid fa-ranking-star"></i>${esc(L0.n)}</span>
      ${can ? "" : `<span class="bq-warn" data-tooltip="Il faut la compétence « ${esc(game.settings.get(MOD, "shopSkill"))} » pour acheter."><i class="fa-solid fa-eye"></i>Consultation</span>`}
      <span class="bq-tags">${shown.map(badge).join("")}${more.length ? `<span class="bq-more" tabindex="0">+${more.length}<span class="bq-morelist">${more.map(badge).join("")}</span></span>` : ""}</span></div>`;
  }
  fCount(includeSort = true) {
    return (
      (this.f.ranks.length ? 1 : 0) +
      (this.f.type ? 1 : 0) +
      (this.f.rar ? 1 : 0) +
      (this.f.world ? 1 : 0) +
      (this.f.epoch ? 1 : 0) +
      (this.f.afford ? 1 : 0) +
      (includeSort && this.f.sort !== "default" ? 1 : 0)
    );
  }
  filtersHTML() {
    const d = db();
    return `<div class="bq-filters">
    <div class="g"><small>Rang</small>${(d.ranks || []).map((r) => `<button class="bq-chip${this.f.ranks.includes(r.id) ? " on" : ""}" data-a="fRank" data-v="${esc(r.id)}" style="--rc:${esc(r.color)}">${esc(r.id)}</button>`).join("")}</div>
    <div class="g"><small>Type</small><select data-k="fType"><option value="">Tous</option>${(d.types || []).map((t) => `<option value="${esc(t.id)}"${this.f.type === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
    <div class="g"><small>Rareté</small><select data-k="fRar"><option value="">Toutes</option>${(d.rars || []).map((r) => `<option${this.f.rar === r.name ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>
    <div class="g"><small>Monde</small><select data-k="fWorld">${weOpts(this.f.world, "Tous", "(sans monde)", worldList())}</select></div>
    <div class="g"><small>Époque</small><select data-k="fEpoch">${weOpts(this.f.epoch, "Toutes", "(sans époque)", epochList())}</select></div>
    <label class="g ck"><input type="checkbox" data-k="fAfford"${this.f.afford ? " checked" : ""}> Seulement ce que je peux payer</label>
    <button class="bq-b sm" data-a="fReset"><i class="fa-solid fa-rotate-left"></i> Réinitialiser</button></div>`;
  }

  sortItems(items, b) {
    if (this.f.sort === "default") return items;
    if (this.f.sort === "priceA" || this.f.sort === "priceD") {
      const sign = this.f.sort === "priceA" ? 1 : -1;
      const prices = new Map(items.map((x) => [x, unitPrice(x.it, b)]));
      return items.slice().sort((x, y) => sign * (prices.get(x) - prices.get(y)));
    }
    const f = this.f;
    const by = {
      name: (x, y) => String(x.e?.n || "").localeCompare(String(y.e?.n || ""), "fr"),
      world: (x, y) =>
        (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) ||
        byWorld(x.e || {}, y.e || {}) ||
        byEpoch(x.e || {}, y.e || {}) ||
        rankIdx(x.e?.rang) - rankIdx(y.e?.rang),
      epoch: (x, y) =>
        (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) ||
        byEpoch(x.e || {}, y.e || {}) ||
        byWorld(x.e || {}, y.e || {}) ||
        rankIdx(x.e?.rang) - rankIdx(y.e?.rang),
    }[f.sort];
    return items
      .slice()
      .sort(
        by ||
          ((x, y) =>
            (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) ||
            rankIdx(x.e?.rang) - rankIdx(y.e?.rang) ||
            rarIdx(x.e?.rar) - rarIdx(y.e?.rar) ||
            String(x.e?.n || "").localeCompare(String(y.e?.n || ""), "fr")),
      );
  }
  get cpath() {
    return (this._cp ||= { t: "", f: "", c: "", s: "" });
  }
  /* ── affichage : on garde le bandeau, le décor, le défilement et la saisie en cours ── */
  _replaceHTML(html, content) {
    const keep = {};
    content.querySelectorAll("[data-keep]").forEach((n) => (keep[n.dataset.keep] = n));
    const sc = Object.create(null);
    content.querySelectorAll("[data-scroll]").forEach((n) => (sc[n.dataset.scroll] = n.scrollTop));
    this._treeTop = content.querySelector(".bq-tree")?.scrollTop ?? this._treeTop;
    const src = content.querySelector(".bq-srcl")?.scrollTop || 0;
    const fk =
      document.activeElement?.matches?.("input[data-k]") && content.contains(document.activeElement)
        ? { k: document.activeElement.dataset.k, s: document.activeElement.selectionStart }
        : null;
    content.innerHTML = html;
    for (const [k, n] of Object.entries(keep)) {
      const ph = content.querySelector(`[data-keep="${k}"]`);
      if (ph) ph.replaceWith(n);
    }
    if (this._resetScroll) {
      this._resetScroll = false;
      delete sc[this.tab];
    }
    content.querySelectorAll("[data-scroll]").forEach((n) => {
      if (sc[n.dataset.scroll]) n.scrollTop = sc[n.dataset.scroll];
    });
    const tr = content.querySelector(".bq-tree");
    if (tr && this._treeTop != null) tr.scrollTop = this._treeTop;
    const sl = content.querySelector(".bq-srcl");
    if (sl) sl.scrollTop = src;
    if (fk) {
      const i = content.querySelector(`[data-k="${fk.k}"]`);
      if (i) {
        i.focus();
        try {
          i.setSelectionRange(fk.s, fk.s);
        } catch (e) {
          console.debug("last-horizon-catalogue", e);
        }
      }
    }
    this.waitPointer = false;
    this.bind(content);
    this.fillTicker(content);
    if (!fk && this.drawer && this.drawer !== "spot") {
      const closer = content.querySelector(
        ".mk-pop [data-a=dismiss], .or-nav [data-a=dismiss], .or-dhead [data-a=dismiss]",
      );
      if (closer?.offsetWidth) closer.focus({ preventScroll: true });
    }
  }
  async fillTicker(root) {
    const t = root.querySelector(".bq-ticker");
    if (!t || t.dataset.on) return;
    t.dataset.on = "1";
    this.news ||= await (await import("./ticker.js")).pick(18);
    if (!this.news.length) {
      t.remove();
      return;
    }
    const txt = this.news.map((n) => `<span>${esc(n)}</span>`).join(`<i>◆</i>`);
    t.innerHTML = `<div class="tk-lbl"><i class="fa-solid fa-satellite-dish"></i>FLUX COSMIQUE</div><div class="tk-win"><div class="tk-run" style="--dur:${Math.max(60, this.news.join(" ").length / 9)}s">${txt}<i>◆</i>${txt}<i>◆</i></div></div>`;
  }
  _onFirstRender() {
    this.checkLevel();
  }
  _onClose() {
    clearTimeout(_rt);
    ShopApp.instance = null;
    clearTimeout(this.searchTimer);
    this.closeMenu?.();
  }
  bind(c) {
    const root = c.querySelector(".mk, .orbis");
    root.addEventListener("pointerdown", () => {
      this.waitPointer = true;
    });
    const released = () => {
      this.waitPointer = false;
    };
    for (const event of ["pointerup", "pointercancel", "pointerleave"]) root.addEventListener(event, released);
    const dispatch = (a, b, ev) =>
      this.act(a, b, ev).catch((error) => {
        console.error(MOD, error);
        ui.notifications.error("Action interrompue. Vérifie le personnage et la disponibilité de l’objet.");
      });
    for (const card of root.querySelectorAll(".or-item"))
      card.setAttribute("aria-pressed", String(card.dataset.ref === this.focused));
    root.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-a],.or-item");
      if (!t || t.disabled) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (t.dataset.ref) return this.select(t.dataset.ref);
      dispatch(t.dataset.a, t, ev);
    });
    root.addEventListener("contextmenu", (ev) => {
      const card = ev.target.closest(".or-item");
      if (!card) return;
      ev.preventDefault();
      if (game.user.isGM && this.tab !== "pack") this.ctxMenu(card, ev);
      else this.select(card.dataset.ref);
    });
    root.addEventListener("keydown", (ev) => {
      if (
        this.stage &&
        ev.target.matches(".mk-tile") &&
        ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(ev.key)
      ) {
        const grid = ev.target.parentElement;
        const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[ev.key];
        const next = grid.children[Array.from(grid.children).indexOf(ev.target) + offset];
        if (next?.dataset.ref) {
          ev.preventDefault();
          this.select(next.dataset.ref);
          if (!root.querySelector(".mk-return")?.offsetWidth) next.focus();
        }
        return;
      }
      if (ev.key === "Enter" && this.stage && ev.target.matches("[data-k=q]")) {
        ev.preventDefault();
        clearTimeout(this.searchTimer);
        this.drawer = "";
        this.page = 0;
        this.q = ev.target.value;
        this.render();
        return;
      }
      if (ev.key === "Escape" && this.drawer) {
        ev.preventDefault();
        ev.stopPropagation();
        this.drawer = "";
        this.patchDetails();
      }
      if (["Enter", " "].includes(ev.key) && ev.target.matches(".tn,.bq-src-it")) {
        ev.preventDefault();
        ev.target.click();
      }
    });
    root.querySelectorAll(".tn").forEach((t) => {
      t.tabIndex = 0;
      t.setAttribute("role", "button");
    });
    root.addEventListener("input", (ev) => {
      const el = ev.target;
      if (el.matches("[data-qty]")) return this.changeQty(el);
      if (!el.matches("input[type=search][data-k]")) return;
      clearTimeout(this.searchTimer);
      this.pendingSearch = el;
      this.searchTimer = setTimeout(() => {
        this.pendingSearch = null;
        if (el.isConnected) this.field(el.dataset.k, el);
      }, 125);
    });
    root.addEventListener("change", (ev) => {
      const el = ev.target;
      if (el.matches("[data-qty]")) {
        el.value = this.changeQty(el);
        return;
      }
      if (el.matches("select[data-k],input[type=checkbox][data-k]")) this.field(el.dataset.k, el);
    });
    if (!game.user.isGM) return;
    root.addEventListener("dragstart", (ev) => {
      const card = ev.target.closest('[draggable="true"]');
      const id = card?.dataset.id || this.liveRows.get(card?.dataset.ref)?.it?.id;
      if (!id) return;
      ev.dataTransfer.setData("text/plain", JSON.stringify({ bqId: id, fromK: card.dataset.k || null }));
      ev.dataTransfer.effectAllowed = "copyMove";
      if (this.drawer === "nav")
        requestAnimationFrame(() => {
          if (this.drawer === "nav") {
            this.drawer = "";
            this.patchDetails();
          }
        });
    });
    for (const sec of root.querySelectorAll(".or-block[data-b]")) {
      sec.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        sec.classList.add("over");
      });
      sec.addEventListener("dragleave", (ev) => {
        if (!sec.contains(ev.relatedTarget)) sec.classList.remove("over");
      });
      sec.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        sec.classList.remove("over");
        let d;
        try {
          d = JSON.parse(ev.dataTransfer.getData("text/plain"));
        } catch {
          return;
        }
        if (d?.bqId) return this.addTo(sec.dataset.b, d.bqId, d.fromK);
        if (d?.type === "Item" && d.uuid) return this.link(sec.dataset.b, d.uuid);
      });
    }
  }

  async link(bid, uuid) {
    const key = uuid ? await linkSource(bid, uuid) : await pickSource(bid);
    if (!key || typeof key !== "string") return;
    this.aisle = bid;
    this.focused = "o:" + key;
    this.qty = 1;
    this.q = "";
    this.f = defaultFilters();
    this.drawer = "";
    this.page = 0;
    this.seek = true;
    this.render();
  }

  async field(k, el) {
    const v = el.type === "checkbox" ? el.checked : el.value;
    if (k === "rayon") {
      this.aisle = v;
      this.page = 0;
      this.drawer = "";
      this.focused = "";
      return this.render();
    }
    this.page = 0;
    this._resetScroll = true;
    if (k === "iq") {
      this.iq = v;
      return this.render();
    }
    if (k === "q") {
      this.drawer = "";
      this.q = v;
      return this.render();
    }
    if (k === "actor") {
      this.actorId = v;
      this.drawer = "";
      this.cart = [];
      return this.render();
    }
    if (k === "viewAs") {
      this.viewAs = v;
      this.actorId = v;
      this.drawer = "";
      this.cart = [];
      return this.render();
    }
    if (k === "fType") this.f.type = v;
    else if (k === "fRar") this.f.rar = v;
    else if (k === "fWorld") this.f.world = v;
    else if (k === "fEpoch") this.f.epoch = v;
    else if (k === "fSort") this.f.sort = v;
    else if (k === "fAfford") this.f.afford = v;
    else if (k === "cq") {
      this.cq = v;
      this.cN = 24;
    } else if (k === "cRar") {
      this.cRar = v;
    } else if (k === "cWorld") {
      this.cWorld = v;
    } else if (k === "cEpoch") {
      this.cEpoch = v;
    } else if (k === "cGroup") {
      this.cGroup = v;
      lsSet("cGroup", v);
    } else if (k === "cSort") {
      this.cSort = v;
    }
    this.render();
  }
  async act(a, el, ev) {
    const s = shop(),
      bid = el.closest("[data-b]")?.dataset.b,
      k = el.closest("[data-k]")?.dataset.k;
    const row = this.selectRow,
      gmApi = () => import("./shop-gm.js");
    if (this.stage && ["admin", "newBlock", "sync"].includes(a) && this.drawer === "nav") {
      this.drawer = "";
      this.patchDetails();
    }
    if (this.busy && !["dismiss", "menu"].includes(a)) return;
    if (["reset", "fReset"].includes(a)) {
      this.pendingSearch = null;
      clearTimeout(this.searchTimer);
    }
    if (
      [
        "tab",
        "aisle",
        "family",
        "reset",
        "cPath",
        "fRank",
        "fReset",
        "cRank",
        "cAll",
        "cRankClr",
        "cTog",
        "pickWorld",
      ].includes(a)
    )
      this.page = 0;
    switch (a) {
      case "inspect":
        this.drawer = "detail";
        return this.patchDetails(true);
      case "find":
        this.drawer = this.drawer === "find" ? "" : "find";
        return this.render();
      case "preset": {
        if (!game.user.isGM) return;
        el.disabled = true;
        let block;
        const added = await editShop((state) => {
          block = addCollection(state, el.dataset.v, entry, uid);
          return !!block;
        });
        if (!added) {
          el.disabled = false;
          return ui.notifications.warn("Ce rayon existe déjà ou tous ses articles sont déjà proposés ou retirés.");
        }
        this.aisle = block.id;
        this.q = "";
        this.f = defaultFilters();
        this.drawer = "";
        this.page = 0;
        ui.notifications.info(block.name + " · " + block.items.length + " articles ajoutés.");
        return this.render();
      }
      case "page":
        this.page = Number(el.dataset.v);
        this.focused = "";
        this._resetScroll = true;
        return this.render();
      case "world": {
        if (!game.user.isGM || !row || !worldItemLabel(row.e)) return;
        el.disabled = true;
        try {
          await worldItem(row.e);
        } finally {
          if (this.rendered) this.render();
        }
        return;
      }
      case "tab":
        this.tab = el.dataset.v;
        this.compose = false;
        this.showF = false;
        this.drawer = "";
        this.focused = "";
        return this.render();
      case "aisle":
      case "family":
        this[a] = el.dataset.v;
        if (a === "aisle" && this.drawer === "nav") {
          this.q = "";
          this.f = defaultFilters();
        }
        this.drawer = "";
        this.focused = "";
        this._resetScroll = true;
        return this.render();
      case "dismiss": {
        const previous = this.drawer;
        this.drawer = "";
        this.patchDetails(true);
        if (previous === "spot") this.element.querySelector(".mk-tile[aria-pressed=true]")?.focus();
        if (previous === "find") this.element.querySelector(".mk-tools [data-a=find]")?.focus();
        if (previous === "nav") this.element.querySelector(".mk-top [data-a=menu]")?.focus();
        return;
      }
      case "menu":
        this.drawer = this.drawer === "nav" ? "" : "nav";
        return this.stage ? this.render() : this.patchDetails();
      case "source":
        if (game.user.isGM) return this.link(bid);
        return;
      case "sync":
        if (game.user.isGM) return refreshSources();
        return;
      case "sheet":
        return row?.doc?.sheet?.render({ force: true });
      case "equip":
        await equip(row, ev, el);
        return this.render();
      case "editObject":
        if (!game.user.isGM) return;
        return row.e.direct ? openSource(row.e) : (await gmApi()).editEntry(row.e.id);
      case "give":
        if (game.user.isGM) return C.giveEntry?.(row.e);
        return;
      case "add": {
        if (!game.user.isGM) return;
        const id = await (await gmApi()).pickBlock();
        if (id) return this.addTo(id, row.e.id);
        return;
      }
      case "cart":
        this.drawer = this.drawer === "cart" ? "" : "cart";
        return this.patchDetails(true);
      case "plus":
      case "minus":
        return this.changeQty(el, a === "plus" ? 1 : -1);
      case "removeLine":
        this.cart = this.cart.filter((x) => x.k !== el.closest("[data-line]")?.dataset.line);
        return this.render();
      case "clearCart":
        this.cart = [];
        this.drawer = "";
        return this.render();
      case "basket": {
        if (!this.shoppingAllowed || !row?.it || row.reason || !this.buyer) return;
        const l = this.cart.find((x) => x.k === row.it.k);
        if ((l?.q || 0) + this.qty > row.max) return;
        if (l) l.q += this.qty;
        else this.cart.push({ k: row.it.k, q: this.qty, name: row.e.n });
        SFX.tick();
        this.qty = 1;
        this.drawer = "";
        return this.render();
      }
      case "buy":
        if (row?.it && !row.reason && this.offerQuote?.k === row.it.k)
          return this.purchase([this.offerQuote], false);
        return;
      case "pay":
        return this.purchase(this.cartQuotes, true);
      case "reset":
        this.drawer = "";
        this.q = this.cq = this.iq = "";
        this.f = defaultFilters();
        this.cWorld = this.cRar = this.cEpoch = "";
        this.cRanks = [];
        this._cp = null;
        return this.render();
      case "pickWorld": {
        const v = await pickWorld(this.cWorld, db());
        if (v === undefined || v === (this.cWorld || "")) return;
        this.cWorld = v;
        return this.render();
      }
      case "filters":
        this.showF = !this.showF;
        return this.render();
      case "view":
        this.view = el.dataset.v;
        lsSet("view", this.view);
        return this.render();
      case "fRank": {
        const v = el.dataset.v;
        this.f.ranks = this.f.ranks.includes(v) ? this.f.ranks.filter((x) => x !== v) : [...this.f.ranks, v];
        return this.render();
      }
      case "fReset":
        this.q = "";
        this.f = defaultFilters();
        return this.render();
      case "cRank": {
        const v = el.dataset.v;
        this.cRanks ||= [];
        this.cRanks = this.cRanks.includes(v) ? this.cRanks.filter((x) => x !== v) : [...this.cRanks, v];
        this.cN = 24;
        return this.render();
      }
      case "cRankClr":
        this.cRanks = [];
        return this.render();
      case "cAll":
        this.cAll = !this.cAll;
        return this.render();
      case "newInAisle": {
        const name = s.blocks.find((b) => b.id === bid)?.name;
        if (!game.user.isGM || !name) return;
        const created = await (await gmApi()).newEntry({ aisle: name });
        if (!created?.id) return;
        const key = await this.addTo(bid, created.id);
        if (!key || typeof key !== "string") return;
        this.q = "";
        this.f = defaultFilters();
        this.aisle = bid;
        this.focused = "o:" + key;
        this.seek = true;
        return this.render();
      }
      case "newEntry":
        return (await gmApi()).newEntry({ ...this.cpath });
      case "delEntry":
        return (await gmApi()).delEntry(el.closest("[data-id]").dataset.id);
      case "cTog": {
        const a2 = el.closest("[data-t]");
        const d2 = a2.dataset;
        const k2 = d2.c ? `t|${d2.t}|c|${d2.c}` : d2.f ? `t|${d2.t}|${d2.f}` : `t|${d2.t}`;
        const o = (this.cOpen ||= new Set());
        if (o.has(k2)) o.delete(k2);
        else o.add(k2);
        lsSet("cOpen", [...o]);
        const p = this.cpath;
        if (!o.has(k2) && p.t === d2.t && (!d2.f || p.f === d2.f) && (!d2.c || p.c === d2.c)) {
          if (d2.c) p.s = "";
          else if (d2.f) {
            p.c = "";
            p.s = "";
          } else {
            p.f = "";
            p.c = "";
            p.s = "";
          }
          this._cp = { ...p, ...(d2.c ? {} : d2.f ? { f: d2.f } : { t: d2.t }) };
        }
        return this.render();
      }
      case "cPath": {
        if (!this.compose || this.tab !== "shop") this.drawer = "";
        if (ev.target.closest('[data-a="cTog"]')) return;
        const d2 = el.dataset;
        this._cp = { t: d2.t || "", f: d2.f || "", c: d2.c || "", s: d2.s || "" };
        this.cN = 24;
        const o = (this.cOpen ||= new Set());
        if (d2.t) o.add(`t|${d2.t}`);
        if (d2.f) o.add(`t|${d2.t}|${d2.f}`);
        if (d2.c) o.add(`t|${d2.t}|c|${d2.c}`);
        lsSet("cOpen", [...o]);
        const sc = this.element?.querySelector('[data-scroll="cat"]');
        if (sc) sc.scrollTop = 0;
        this._resetScroll = true;
        return this.render();
      }
      case "stockFromList": {
        if (!game.user.isGM || !this.compose) return;
        const id = el.dataset.id,
          target = await (await gmApi()).pickBlock();
        if (target) {
          this.drawer = "";
          return this.addTo(target, id);
        }
        return;
      }
      case "srcMore":
        this.cN += 24;
        return this.render();
      case "collapse":
        this.aisle = bid;
        this.page = 0;
        this.focused = "";
        return this.render();
      case "compose":
        this.page = 0;
        this.compose = !this.compose;
        this.showF = false;
        this.drawer = "";
        return this.render();
      case "admin":
        return (await gmApi()).AdminApp.open();
      case "newBlock":
        return (await gmApi()).editBlock(null);
      case "editBlock":
        return (await gmApi()).editBlock(bid);
      case "delBlock": {
        const b = s.blocks.find((x) => x.id === bid);
        if (!b) return;
        if (
          !(await DialogV2.confirm({
            window: { title: "Supprimer le rayon" },
            classes: ["bq-dlg"],
            content: `<p>Supprimer « ${esc(b.name)} » et ses ${(b.items || []).length} offres ?</p>`,
          }))
        )
          return;
        return editShop((x) => {
          x.blocks = x.blocks.filter((y) => y.id !== bid);
        });
      }
      case "upBlock":
        return editShop((x) => {
          const i = x.blocks.findIndex((y) => y.id === bid);
          if (i <= 0) return false;
          [x.blocks[i - 1], x.blocks[i]] = [x.blocks[i], x.blocks[i - 1]];
        });
      case "restockB":
        return editShop((x) => {
          const b = x.blocks.find((y) => y.id === bid);
          for (const it of b?.items || [])
            if (it.max) {
              it.stock = Number(it.max);
              it.restock = false;
            }
        });
      case "verify":
        return editShop((x) => {
          const f = findItem(x, k);
          if (!f) return false;
          f.it.verified = !f.it.verified;
        });
      case "editOffer":
        return (await gmApi()).editOffer(k);
      case "rmItem":
        if (
          !(await DialogV2.confirm({
            window: { title: "Retirer cette offre" },
            classes: ["bq-dlg"],
            content: "<p>Retirer cette offre du rayon ? L’objet d’origine sera conservé.</p>",
          }))
        )
          return;
        return editShop((x) => {
          const b = x.blocks.find((y) => y.id === bid);
          if (!b) return false;
          b.items = (b.items || []).filter((y) => y.k !== k);
        });
    }
  }
  /** ajoute un objet du catalogue à un rayon (un objet n'est que dans un seul rayon : avertissement) */
  async addTo(bid, id, fromK) {
    if (!game.user.isGM) return;
    const s = shop();
    const e = entry(id);
    if (!e) return;
    const other = blocksWith(s, id).find((b) => b.id !== bid);
    if (fromK && findItem(s, fromK)?.b.id === bid) return;
    if (fromK)
      return editShop((x) => {
        const f = findItem(x, fromK);
        const dest = x.blocks.find((y) => y.id === bid);
        if (!f || !dest || f.b === dest) return false;
        f.b.items = f.b.items.filter((y) => y.k !== fromK);
        (dest.items ||= []).push(f.it);
      });
    if (other || blocksWith(s, id).some((b) => b.id === bid))
      return ui.notifications.warn(
        `« ${e.n} » est déjà dans le rayon « ${(other || s.blocks.find((b) => b.id === bid)).name} ». Un objet ne peut être que dans un seul rayon.`,
      );
    const st = Number.isFinite(Number(e.stock)) && e.stock !== null && e.stock !== "" ? Number(e.stock) : null;
    const key = uid();
    const added = await editShop(async (x) => {
      const b = x.blocks.find((y) => y.id === bid);
      if (!b || blocksWith(x, id).length || !entry(id)) return false;
      (b.items ||= []).push({
        k: key,
        ...(await catalogOffer(e)),
        stock: st,
        max: st,
        limit: 0,
        pct: 0,
        deal: null,
        verified: false,
      });
    });
    if (!added) {
      ui.notifications.warn("Ajout annulé. Vérifie le rayon et les offres disponibles.");
      return;
    }
    return key;
  }

  ctxMenu(card, ev) {
    document.getElementById("bq-ctx")?.remove();
    const k = card.dataset.k;
    const f = k ? findItem(shop(), k) : null;
    const id = card.dataset.id || f?.it?.id;
    const e = id ? entry(id) : null;
    this.closeMenu?.();
    const m = document.createElement("div");
    m.id = "bq-ctx";
    m.className = "bq-ctx";
    const items = [
      ["info", "fa-circle-info", "Fiche complète"],
      ...(e && !e.missing
        ? [
            ["give", "fa-gift", e.cosm ? "Donner (débloquer)…" : "Donner…"],
            ...(f ? [] : [["add", "fa-plus", "Ajouter à un rayon"]]),
          ]
        : []),
    ];
    m.innerHTML = `${e ? `<header>${esc(e.n)}</header>` : ""}${items.map(([a, ic, l]) => `<a data-c="${a}"><i class="fa-solid ${ic}"></i>${l}</a>`).join("")}`;
    document.body.appendChild(m);
    const W = m.offsetWidth,
      H = m.offsetHeight;
    m.style.left = `${Math.min(ev.clientX, innerWidth - W - 8)}px`;
    m.style.top = `${Math.min(ev.clientY, innerHeight - H - 8)}px`;
    const close = () => {
      m.remove();
      document.removeEventListener("pointerdown", out, true);
    };
    const out = (e2) => {
      if (!m.contains(e2.target)) close();
    };
    this.closeMenu = close;
    document.addEventListener("pointerdown", out, true);
    m.addEventListener("click", async (e2) => {
      const a = e2.target.closest("[data-c]")?.dataset.c;
      if (!a) return;
      close();
      if (a === "info") {
        this.select(card.dataset.ref);
        this.drawer = "detail";
        this.patchDetails(true);
        return;
      }
      if (a === "give") return C.giveEntry?.(e);
      if (a === "add") {
        const G = await import("./shop-gm.js");
        const bid = await G.pickBlock();
        if (bid) this.addTo(bid, e.id);
      }
    });
  }
  /* ── animation de niveau (une fois par passage de niveau, par navigateur) ── */
  checkLevel() {
    const a = this.buyer;
    if (!a || game.user.isGM) return;
    const lv = levelOf(a);
    const key = `lv.${a.id}`;
    const seen = lsGet(key, null);
    lsSet(key, lv);
    if (seen == null || lv <= seen) return;
    this.levelFx(lv);
  }
  levelFx(lv) {
    const s = shop();
    const L = s.levels[lv - 1];
    const root = this.element;
    if (!root) return;
    root.querySelector(".bq-lvfx")?.remove();
    const fx = document.createElement("div");
    fx.className = "bq-lvfx";
    fx.style.setProperty("--lc", L.c);
    fx.innerHTML = `<div class="rays"></div><div class="ring"></div><div class="txt"><small>NIVEAU DE BOUTIQUE ${lv}</small><b>${esc(L.n)}</b><span>De nouveaux rayons s'ouvrent à toi.</span></div>`;
    root.appendChild(fx);
    SFX.levelUp();
    fx.addEventListener("click", () => fx.remove());
    setTimeout(() => fx.remove(), 3600);
  }
}

/* ── rafraîchissements ── */
let _rt = 0;
const soon = () => {
  clearTimeout(_rt);
  _rt = setTimeout(() => {
    const a = ShopApp.instance;
    if (!a?.rendered || a.busy) return;
    if (a.waitPointer) {
      soon();
      return;
    }
    const editing = a.element?.querySelector("[data-qty]:focus");
    if (editing) {
      editing.addEventListener("blur", soon, { once: true });
      return;
    }
    a.render();
  }, 120);
};
Hooks.on("manhwaSeason", () => soon());
for (const hook of ["createSetting", "updateSetting", "deleteSetting"])
  Hooks.on(hook, (st) => {
    if (
      [
        `${MOD}.playersCanOpen`,
        `${MOD}.playersCanBuy`,
        `${MOD}.shopSkill`,
        `${MOD}.shop`,
        "manhwa-sheet.gmGroups",
        `${MOD}.delta`,
        `${MOD}.tickerOn`,
        `${MOD}.catalogPublic`,
        `${MOD}.lockedMode`,
      ].includes(st.key)
    )
      soon();
    if (st.key === `${MOD}.ticker`) {
      const a = ShopApp.instance;
      if (a) {
        a.news = null;
        a.element?.querySelector(".bq-ticker")?.removeAttribute("data-on");
        soon();
      }
    }
  });
Hooks.on("updateActor", (actor, ch) => {
  const a = ShopApp.instance;
  if (!a?.rendered) return;
  if (a.buyer?.id === actor.id) {
    if (a.buyer?.id === actor.id && foundry.utils.hasProperty(ch, `flags.${MOD}.shop.lv`)) a.checkLevel();
    soon();
  }
});
Hooks.on("createItem", (it) => {
  if (it.parent && it.parent.id === ShopApp.instance?.buyer?.id) soon();
});
Hooks.on("deleteItem", (it) => {
  if (it.parent && it.parent.id === ShopApp.instance?.buyer?.id) soon();
});
Hooks.on("updateItem", (it) => {
  if (it.parent && it.parent.id === ShopApp.instance?.buyer?.id) soon();
});
