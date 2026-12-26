/* Boutique RPG — la navigation et la sélection restent locales.
 * Le stock, les accès et l'achat sont arbitrés par shop-data.js sur le poste MJ. */
import { worldItem, worldItemLabel, catalogOffer, linkSource, pickSource, refreshSources, openSource } from "./sources.js";
import { front, showcase } from "./system-ui.js";
import { action, ic, itemCard, inventoryRows, equip, tagEntry, profile, gold } from "./rpg.js";
const defaultFilters=()=>({ ranks:[],type:"",sort:"rank",afford:false,rar:"",world:"",epoch:"" });
const clamp=(q,max=9999)=>Math.max(1,Math.min(max,Math.floor(Number(q)||1)));
const option=(v,label,sel)=>`<option value="${esc(v)}"${v===sel?" selected":""}>${esc(label)}</option>`;
const empty=msg=>`<p class="or-empty">${esc(msg)}</p>`;
const stepper=(n,max)=>`<div class="or-step">
  ${action("minus","minus","Diminuer",n<=1?"disabled":"",true)}
  <input data-qty type="number" step="1" min="1" max="${max}" aria-label="Quantité" value="${n}">
  ${action("plus","plus","Augmenter",n>=max?"disabled":"",true)}</div>`;
import { MOD, C, quote, esc, nrm, fmtFull, fmtShort, readShop as shop, shopOf, levelOf, myActors, hasShopSkill, tagsOf, entry, db, rankIdx, rarIdx, rankColor, cur, catIcon3d, iconUrl, unitPrice, promoLeft, visibleFor, findItem, buy, TAG_RARITY, editShop, blocksWith, uid, cosOwned } from "./shop-data.js";
import { decorHTML, themeOf } from "./themes.js";
import { pick } from "./ticker.js";
import * as SFX from "./sfx.js";
import { worldNames, epochNames, epoIdx as weEpoIdx, places as wePlaces, worldPass, worldButton, pickWorld } from "./worlds.js";
const { ApplicationV2, DialogV2 } = foundry.applications.api;

const LS = k => `${MOD}.ui.${k}`;
/* 3.13 : mondes d'origine et époques — la Fiche fait foi (worlds.js) ; les époques sont dans l'ordre du temps */
const epoIdx = n => weEpoIdx(n, db());
const worldList = () => worldNames(db());
const epochList = () => epochNames(db());
const byWorld = (x, y) => (x.origin ? 0 : 1) - (y.origin ? 0 : 1) || String(x.origin || "").localeCompare(String(y.origin || ""), "fr");
let epochCache;
const epochIndex = n => {
  if (!epochCache) { epochCache=new Map(); queueMicrotask(()=>{epochCache=null;}); }
  if (!epochCache.has(n)) epochCache.set(n,epoIdx(n));
  return epochCache.get(n);
};
const byEpoch = (x, y) => epochIndex(x.epoch) - epochIndex(y.epoch);
const passWE = (e, w, ep) => worldPass(e.origin, w) && (!ep || (ep === "__none" ? !e.epoch : e.epoch === ep));
const weOpts = (cur, all, none, list) => `<option value="">${all}</option>${list.map(n => `<option value="${esc(n)}"${cur === n ? " selected" : ""}>${esc(n)}</option>`).join("")}<option value="__none"${cur === "__none" ? " selected" : ""}>${none}</option>`;
const lsGet = (k, d) => { try { const v = localStorage.getItem(LS(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(LS(k), JSON.stringify(v)); } catch (e) { console.debug("last-horizon-catalogue", e); } };
const searchTerms = new WeakMap();
const searchKey = e => {
  if (!searchTerms.has(e)) searchTerms.set(e,nrm([e.n,e.cat,e.sub,e.id,e.origin,e.epoch].join(" ")));
  return searchTerms.get(e);
};
/* arbre du catalogue (types › familles › catégories › sous-catégories) avec les nombres d'objets ; recalculé quand la base change */
let _tree = null, _treeDb = null;
function catTree() { const d = db(); if (_tree && _treeDb === d) return _tree; const items = d.items || [];
  const famMap = new Map(); for (const c of d.cats || []) famMap.set(`${c.type}|${c.name}`, String(c.fam || "").trim());
  const famOf = e => famMap.get(`${e.t}|${e.cat}`) || ""; const cnt = new Map(); const inc = k => cnt.set(k, (cnt.get(k) || 0) + 1);
  for (const e of items) { inc(`t|${e.t}`); inc(`f|${e.t}|${famOf(e)}`); inc(`c|${e.t}|${e.cat}`); inc(`s|${e.t}|${e.cat}|${e.sub || ""}`); }
  const types = (d.types || []).map(t => { const cats = (d.cats || []).filter(c => c.type === t.id); const fams = [];
    for (const c of cats) { const fn = String(c.fam || "").trim(); let f = fams.find(x => x.name === fn); if (!f) fams.push(f = { name: fn, cats: [], n: cnt.get(`f|${t.id}|${fn}`) || 0 });
      f.cats.push({ name: c.name, icon: c.icon, n: cnt.get(`c|${t.id}|${c.name}`) || 0, subs: (c.subs || []).map(sb => ({ name: sb.name, n: cnt.get(`s|${t.id}|${c.name}|${sb.name}`) || 0 })).filter(sb => sb.n) }); }
    for (const f of fams) f.cats = f.cats.filter(c => c.n); return { ...t, n: cnt.get(`t|${t.id}`) || 0, fams: fams.filter(f => f.cats.length) }; }).filter(t => t.n);
  _tree = { total: items.length, types, famOf }; _treeDb = d; return _tree; }

export class ShopApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "lh-catalogue", classes: ["bq-app", "ms-fsable"], window: { title: "Boutique", icon: "fa-solid fa-store", resizable: true, minimizable: true }, position: { width: 1120, height: 748 } };
  static instance = null;
  static open(opts = {}) { let a = ShopApp.instance || foundry.applications.instances.get("lh-catalogue"); if (!a) a = ShopApp.instance = new ShopApp(); if (opts.tab) a.tab = opts.tab; if (opts.actor) a.actorId = opts.actor; a.render({ force: true }); return a; }
  constructor(o) { super(o); this.tab = "shop"; this.actorId = null; this.viewAs = ""; this.q = ""; this.f = { ranks: [], type: "", sort: "rank", afford: false, rar: "", world: "", epoch: "" };
    this.page=0; this.view = lsGet("view", "cards"); this.qty = 1; this.iq = ""; this.focused = ""; this.busy = false; this.cart = []; this.compose = false; this.showF = false; this.news = null; this.cq = ""; this.ct = ""; this.cr = ""; this.cN = 24; }
  get title() { return "Boutique"; }
  /** personnage qui achète (MJ : celui qu'il « voit comme », sinon aucun = vue MJ complète) */
  get actor() { if (game.user.isGM) { const a = this.viewAs ? game.actors.get(this.viewAs) : null; return a || null; } const l = myActors(); return l.find(a => a.id === this.actorId) || game.user.character || l[0] || null; }
  get buyer() { if (game.user.isGM) return this.actor || game.actors.get(this.actorId) || null; return this.actor; }

  get shoppingAllowed() {
    return game.user.isGM || (game.settings.get(MOD,"playersCanBuy") && game.settings.get(MOD,"playersCanOpen")
      && (!this.buyer || hasShopSkill(this.buyer)));
  }

  get stage() { return this.tab==="shop" && !this.compose; }

  async _renderHTML() {
    await C.loadBase();
    const s = shop(), gm = game.user.isGM, a = this.actor, buyer = a || (gm && game.actors.get(this.actorId)) || null;
    const pub = gm || game.settings.get(MOD, "catalogPublic");
    const owns = buyer && (gm || buyer.isOwner) && game.system.id === "manhwa-sheet";
    const tabs = [["shop", "store", "Boutique"], ...(pub ? [["cat", "book-open", "Catalogue"]] : []), ...(owns ? [["pack", "box-open", "Inventaire"]] : [])];
    if (!tabs.some(([key]) => key === this.tab)) this.tab = "shop";
    if (!gm) this.compose=false;
    if (this.buyerKey !== buyer?.uuid) {
      this.cart = []; this.page=0; this.aisle=""; this.buyerKey = buyer?.uuid; this.focused = ""; this.drawer = "";
    }
    const cat = this.tab === "cat", pack = this.tab === "pack", offers = this.tab === "shop";
    const balance = this.balance(), cartN = this.cart.reduce((n,x) => n + x.q, 0);
    const compose = gm && offers && this.compose;
    const visible = (this.stage || this.cart.length) ? visibleFor(a,s) : [];
    const list = compose ? s.blocks.map(b=>({ b, items: (b.items || []).map(it => ({it,e: it.tag ? null : entry(it.id)})) })) : visible;
    this.liveRows = new Map();
    this.onSale = new Map();
    const wanted = new Set(this.cart.map(l=>l.k));
    if (wanted.size) {
      for (const {b,items} of visible) for (const x of items) {
        if (wanted.has(x.it.k)) this.onSale.set(x.it.k,this.offer(x,b,s,buyer));
      }
    }
    if (this.stage) {
      return front(this,{s,a,buyer,gm,list,balance,cartN,pub,owns});
    }
    const th = themeOf(s.event);
    const top = `<header class="or-top">
      <nav>${tabs.map(([k, glyph, label]) => action("tab",glyph,label,`data-v="${k}" aria-pressed="${this.tab === k}"`)).join("")}</nav>
      <div class="or-topend">
        ${gm ? `<select data-k="viewAs" aria-label="Voir comme"><option value="">Vue MJ</option>${myActors().map(x => option(x.id,x.name,this.viewAs)).join("")}</select>
        ${action("admin","sliders","Gestion")}` : ""}
        ${buyer ? `<div class="or-balance">${gold(balance, true)}</div>` : ""}
        ${this.shoppingAllowed ? action("cart","cart-shopping",`Panier${cartN ? " · " + cartN : ""}`,`aria-pressed="${this.drawer==="cart"}"`) : ""}
      </div>
    </header>`;
    const profile = this.whoHTML(s, a, buyer);
    let nav, body;
    if (cat) {
      nav = `<div class="or-caption">Catégories</div>${this.treeHTML()}`;
      body = this.library(s);
    } else if (pack) {
      const inventory = inventoryRows(buyer);
      const kinds = [...new Set(inventory.map(r => r.e.kind))];
      if (!kinds.includes(this.family)) this.family = "";
      nav = `<div class="or-caption">Équipement</div>${this.rail("family","","Tout l’inventaire","boxes-stacked",inventory.length,this.family)}
        ${kinds.map(t => this.rail("family",t,t,"diamond",inventory.filter(r=>r.e.kind===t).length,this.family)).join("")}`;
      const rows = inventory.filter(r => (!this.family || r.e.kind === this.family) && nrm([r.e.n,r.e.cat,r.e.sub].join(" ")).includes(nrm(this.iq || "")));
      body = `<div class="or-title"><h2>${esc(this.family || "Inventaire")}</h2><span>${rows.length}</span></div>${this.paged(rows,12) || empty("Aucun objet ici.")}`;
    } else {
      if (!list.some(x=>x.b.id===this.aisle)) this.aisle = list[0]?.b.id || "";
      nav = this.composeLeftHTML();
      if (gm) nav += `<div class="or-actions">${action("newBlock","plus","Nouveau rayon")}${action("sync","arrows-rotate","Actualiser les liens")}</div>`;
      body = this.composeOffers(list,s,balance,buyer);
    }
    const key = cat ? "cq" : pack ? "iq" : "q";
    const tools = `<div class="or-tools">
      ${action("menu","bars","Navigation",'class="or-menu"',true)}
      <label class="or-search">${ic("magnifying-glass")}<input type="search" data-k="${key}" value="${esc(this[key])}" aria-label="Recherche" placeholder="${cat ? "Rechercher dans le catalogue" : pack ? "Rechercher dans l’inventaire" : "Rechercher un objet…"}"></label>
      ${!pack ? action("filters","sliders","Filtres"+(this.filterCount() ? " · "+this.filterCount() : ""),`aria-pressed="${this.showF}"`) : ""}
      ${offers ? `<select data-k="fSort" aria-label="Trier par">${[["rank","Rang"],["priceA","Prix croissant"],["priceD","Prix décroissant"],["name","Nom"],["world","Monde"],["epoch","Époque"]].map(([k,l])=>option(k,l,this.f.sort)).join("")}</select>` : ""}
      <div class="or-switch">${["cards","list"].map((x,i)=>action("view",i?"list":"grip",i?"Liste":"Cartes",`data-v="${x}" aria-pressed="${this.view===x}"`,true)).join("")}</div>
      ${gm && offers ? action("compose","layer-group",compose ? "Terminer" : "Composer",`aria-pressed="${compose}"`) : ""}
      ${gm && cat ? action("newEntry","plus","Nouvel objet") : ""}
    </div>`;
    const selected = this.liveRows.get(this.focused) || this.liveRows.values().next().value;
    if (selected?.ref !== this.focused) { this.focused = selected?.ref || ""; this.qty = 1; }
    this.selectRow = selected;
    const drawer = this.drawer || "";
    const ticker = game.settings.get(MOD,"tickerOn") ? '<div class="bq-ticker" data-keep="ticker"></div>' : "";
    const mode = compose ? "is-compose" : "";
    return `<div class="bq orbis ${mode} ${th ? "ev" : ""}" data-drawer="${drawer}" ${th ? `style="--ev-a:${th.a};--ev-b:${th.b}"` : ""}>
      ${th ? `<div data-keep="decor">${decorHTML(s.event)}</div>` : ""}
      ${top}${ticker}
      <div class="or-layout">
        <aside class="or-nav"><div class="or-navhead">${profile}${action("dismiss","xmark","Fermer",'class="or-menu"',true)}</div>
          <div class="or-routes" data-scroll="nav-${this.tab}">${nav}</div>
        </aside>
        <main class="or-shop">${tools}
          <div class="or-page" data-scroll="${this.tab}">
            ${this.showF && !pack ? (cat ? this.catalogFilters() : this.filtersHTML()) : ""}
            ${body}
          </div>
        </main>
        <button type="button" class="or-shade" data-a="dismiss" aria-label="Fermer"></button>
        <aside class="or-detail" aria-label="Fiche et achat">${this.details(s)}</aside>
      </div>
    </div>`;
  }

  balance() {
    return this.buyer ? Number(foundry.utils.getProperty(this.buyer,C.buyMapping().actorGoldPath)) || 0 : 0;
  }
  rail(act, value, label, glyph, count, current) {
    return `<button type="button" class="or-route" data-a="${act}" data-v="${esc(value)}" aria-pressed="${current===value}">${ic(esc(glyph))}<span>${esc(label)}</span><small>${fmtFull(count)}</small></button>`;
  }
  filterCount() {
    return this.tab==="cat" ? [this.cRar,this.cEpoch,this.cWorld,this.cRanks?.length].filter(Boolean).length : this.fCount();
  }
  paged(rows,size,drag=false) {
    if (!rows.length) return "";
    if (this.seek) { const i=rows.findIndex(r=>r.ref===this.focused); if (i>=0) this.page=Math.floor(i/size); this.seek=false; }
    const page=this.page=Math.max(0,Math.min(this.page||0, Math.ceil(rows.length/size)-1));
    const jump=(n,i,l)=>action("page",i,l,`data-v="${n}" ${n<0 || n*size>=rows.length?"disabled":""}`,true);
    const pager=rows.length>size ? `<div class="sy-pages">${jump(page-1,"chevron-left","Page précédente")}<span>${page+1} / ${Math.ceil(rows.length/size)}</span>${jump(page+1,"chevron-right","Page suivante")}</div>` : "";
    return pager+this.grid(rows.slice(page*size,(page+1)*size),drag);
  }
  grid(rows, drag=false) {
    if (!rows.length) return "";
    const cards = rows.map(r => {
      this.liveRows.set(r.ref, r);
      return itemCard(r, this.focused === r.ref, drag);
    });
    return `<div class="or-grid ${this.view==="list" ? "list" : ""}">${cards.join("")}</div>`;
  }
  offer(x, block, s, buyer = this.buyer) {
    const {it, lock} = x;
    const e = it.tag ? tagEntry(s.tags.find(t=>t.id===it.tag)) : x.e;
    const used = shopOf(buyer).bought?.[it.k] || 0;
    const limit = Number(it.limit) || 0;
    const unique = !!(it.tag || e?.cosm);
    const stock = it.stock != null && it.stock !== "" ? Math.max(0,Number(it.stock)) : Infinity;
    const max = Math.min(stock,limit ? Math.max(0,limit-used) : Infinity, unique ? 1 : 9999);
    const owned = it.tag ? tagsOf(buyer,s).some(t=>t.id===it.tag) : cosOwned(buyer,e);
    const reason = !e || e.missing ? "Indisponible" : lock ? (lock.why==="lv" ? s.levels[lock.need-1]?.n+" requis" : "Accès requis")
      : owned ? "Déjà obtenu" : !stock ? "Épuisé" : !max ? "Limite atteinte" : "";
    return { ref:"o:"+it.k, it, block, price:unitPrice(it,block), e:e || {n:"Objet introuvable",missing:true}, used, reason, max, unique };
  }

  composeOffers(list,s,balance,buyer) {
    const gm = game.user.isGM, q = nrm(this.q), f = this.f;
    const pass = r => {
      const e = r.e;
      return (!q || nrm([e.n,e.cat,e.sub,e.origin,e.epoch].join(" ")).includes(q)) && (!f.ranks.length || f.ranks.includes(e.rang))
        && (!f.type || f.type === e.t) && (!f.rar || f.rar === e.rar) && passWE(e, f.world, f.epoch)
        && (!f.afford || r.price <= balance);
    };
    if (!list.length) return empty(gm && !this.viewAs ? "Crée un rayon pour commencer." : "Aucune offre disponible pour ce personnage.") + (gm ? action("newBlock","plus","Nouveau rayon") : "");
    const html = list.map(({b,items,lock}) => {
      const collapsed = this.aisle!==b.id;
      const rows = collapsed ? [] : this.sortItems(items,b).map(x=>this.offer(x,b,s,buyer)).filter(pass);
      const promo = b.promo?.on ? `<span class="or-promo">−${Number(b.promo.pct)||0} % ${esc(b.promo.label)} ${esc(promoLeft(b.promo))}</span>` : "";
      const why = lock?.why==="tag" ? lock.tags.map(id=>s.tags.find(t=>t.id===id)?.name).filter(Boolean).join(", ") : s.levels[(lock?.need||1)-1]?.n;
      const showTag = gm && (b.hidden || b.event || b.to?.actors?.length || b.to?.groups?.length);
      return `<section class="or-block" data-b="${esc(b.id)}">
        <header class="or-title">
          <button type="button" data-a="collapse" aria-expanded="${!collapsed}"><h2>${esc(b.name)}</h2>${ic(collapsed?"chevron-right":"chevron-down")}</button>
          ${promo}${lock ? `<span>${ic("lock")} ${esc(why)} requis</span>` : ""}
          ${showTag ? `<span>${b.hidden?"Masqué":b.event?esc(b.event):"Ciblé"}</span>` : ""}
          ${gm ? `<div class="or-rowtools">${action("source","plus","Objet Foundry")}${action("editBlock","pen","Modifier le rayon","",true)}
            ${action("restockB","boxes-stacked","Réapprovisionner","",true)+action("upBlock","arrow-up","Monter","",true)+action("delBlock","trash","Supprimer","",true)}</div>` : ""}
        </header>
        ${!collapsed ? `${b.desc ? `<p>${esc(b.desc)}</p>` : ""}${this.paged(rows,6,true)}
          ${gm ? '<div class="or-drop">Dépose ici un objet Foundry ou un article du catalogue.</div>' : ""}` : ""}
      </section>`;
    }).join("");
    return html || empty("Aucune correspondance. Modifie la recherche ou les filtres.") + action("reset","rotate-left","Tout effacer");
  }

  library(s) {
    const group = this.cGroup || "rank";
    if (!this.cpath.t && !this.cq?.trim() && !this.cRar && !this.cEpoch && !this.cWorld && !this.cRanks?.length) {
      return `<div class="sy-reserve"><h2>[ Catalogue ]</h2><p>Choisis une catégorie ou recherche un objet.</p>
        <div>${catTree().types.map(t=>action("cPath","diamond",t.label||t.name,`data-t="${esc(t.id)}"`)).join("")}</div></div>`;
    }
    const list = this.catBase(true);
    const buckets = new Map();
    for (const e of list) {
      const key = (group === "world" ? e.origin : group === "epoch" ? e.epoch : e.rang) || "";
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(e);
    }
    const keys = [...buckets.keys()].sort((a,b) => group === "world" ? byWorld({origin:a},{origin:b}) :
      group === "epoch" ? epoIdx(a) - epoIdx(b) : rankIdx(b) - rankIdx(a));
    const top = `<div class="or-title">${this.crumbsHTML()}<span>${fmtFull(list.length)} objets</span></div>`;
    const sorted=keys.flatMap(key=>this.sortCat(buckets.get(key)));
    const rows=sorted.map(e=>({ref:"c:"+e.id,e,price:Number(e.price)||0}));
    return top + (this.paged(rows,12,game.user.isGM) || empty("Aucun objet trouvé.") + action("reset","rotate-left","Tout effacer"));
  }

  details(s) {
    const row = this.selectRow;
    const cart = this.drawer==="cart";
    if (this.stage && !cart && this.drawer!=="detail") return showcase(this, row);
    const head = `<header class="or-dhead"><span>${cart?"Panier":row?.doc?"Inventaire":"Fiche de l’objet"}</span>
      ${action("dismiss","xmark","Fermer",cart?"":'class="or-dismiss"',true)}</header>`;
    if (cart) return head + this.basketHTML();
    if (!row) return head + empty("Sélectionne un objet pour consulter sa fiche.");
    const {it,e,block,doc,eq} = row;
    let controls = "";
    if (doc) {
      controls = action("sheet","book-open","Fiche d’origine");
      if (eq) controls += action("equip","shield-halved",eq.active ? "Déséquiper" : "Équiper",`data-item="${esc(doc.id)}" class="or-primary"`);
    } else if (game.user.isGM) {
      const world=worldItemLabel(e);
      if (world) controls += action("world","box",world,'class="sy-model"');
      if (!e.missing && !it?.tag) controls += action("give","gift","Donner");
      if (!it) controls += action("add","plus","Au rayon",'class="or-primary"');
      if (it) {
        controls += action("editOffer","sliders","Offre") + action("verify","check","Vérifier",`aria-pressed="${!!it.verified}"`,true)
          + action("rmItem","xmark","Retirer du rayon","",true);
      }
      if (!e.missing && !it?.tag && !(world && e.direct && !e.src?.startsWith("Compendium."))) controls += action("editObject","pen",e.direct?"Ouvrir la source":"Modifier l’objet","",true);
      if (!it) controls += action("delEntry","trash",e.cosm?"Masquer":"Retirer du catalogue","",true);
    }
    const footer = !it && !doc ? `<div class="or-total"><span>Valeur</span>${gold(row.price,true)}</div>` : "";
    return head + `<div class="or-reading" data-scroll="article">${profile(row,s)}</div>
      <footer class="or-checkout" data-b="${esc(block?.id)}" data-k="${esc(it?.k)}" data-id="${esc(e.id)}">
        ${footer}${it ? this.checkout(row) : ""}
        ${controls ? `<div class="or-manage">${controls}</div>` : ""}
      </footer>`;
  }
  checkout(r) {
    const buyer = this.buyer;
    if (!this.stage || !this.onSale.has(r.it.k)) return "";
    if (!buyer) return '<div class="or-note">Choisis un personnage pour acheter.</div>';
    const msg = r.reason || (!this.shoppingAllowed ? "Consultation uniquement" : "");
    if (msg) return `<div class="or-note">${ic("lock")} ${esc(msg)}</div>`;
    this.qty = clamp(this.qty, r.max);
    this.offerQuote = quote(r.it,r.block,this.qty);
    const amount = this.offerQuote.expected;
    const short = C.buyMapping().deduct !== false && amount > this.balance();
    const inCart = this.cart.find(x=>x.k===r.it.k)?.q || 0;
    return `<div class="or-total">
      ${r.unique ? "<span>Total</span>" : stepper(this.qty,r.max)}${gold(amount,true)}
    </div>
    <div class="or-buy">
      ${action("buy","coins",short?"Solde insuffisant":"Acheter",`class="or-primary" ${this.busy || short ? "disabled" : ""}`)}
      ${action("basket","cart-plus",inCart?"Panier · "+inCart:"Panier",this.busy || inCart+this.qty>r.max ? "disabled" : "")}
    </div>`;
  }

  basketHTML() {
    this.cartQuotes = [];
    if (!this.shoppingAllowed) return empty("Consultation uniquement.");
    let blocked = false, total = 0;
    const html = this.cart.map(l => {
      const row = this.onSale?.get(l.k);
      const q = row && quote(row.it,row.block,l.q);
      const reason = !row ? "Retiré de la vente" : row.reason || (l.q>row.max ? "Quantité indisponible" : "");
      if (reason) blocked = true;
      if (q) { this.cartQuotes.push(q); total += q.expected; }
      return `<article data-line="${esc(l.k)}">
        <div><strong>${esc(row?.e.n || l.name)}</strong>${action("removeLine","xmark","Retirer du panier","",true)}</div>
        ${reason ? `<small>${esc(reason)}</small>` : ""}
        <div>${row && !row.unique ? stepper(l.q,row.max) : "× 1"}${gold(q?.expected || 0,true)}</div>
      </article>`;
    }).join("");
    if (!html) return empty("Ton panier est vide.") + action("dismiss","arrow-left","Continuer");
    const funds = this.balance(), deduct = C.buyMapping().deduct !== false;
    const short = deduct && total > funds;
    return `<div class="or-lines" data-scroll="basket">${html}</div>
      <footer class="or-checkout"><div class="or-total">Total ${gold(total,true)}</div>
      <div class="or-total">${short?"Manque":"Solde après achat"} ${gold(Math.abs(funds-(deduct?total:0)),true)}</div>
      <div class="or-buy">${action("pay","coins","Tout acheter",`class="or-primary" ${blocked || short || this.busy || !this.buyer ? "disabled":""}`)}
        ${action("clearCart","trash","Vider")}</div></footer>`;
  }

  patchDetails(reset = false) {
    const root=this.element?.querySelector(".orbis"), detail=root?.querySelector(".or-detail");
    if (!detail) return;
    const sc=detail.querySelector("[data-scroll]"), y=reset ? 0 : sc?.scrollTop || 0;
    root.dataset.drawer=this.drawer || "";
    if (!this.stage || !["nav","find"].includes(this.drawer) || !detail.querySelector(".sy-focus")) detail.innerHTML=this.details(shop());
    if (this.drawer==="find") root.querySelector(".sy-find input")?.focus({preventScroll:true});
    const next=detail.querySelector("[data-scroll]");
    if (next) next.scrollTop=y;
    for (const card of root.querySelectorAll(".or-item")) card.setAttribute("aria-pressed", String(card.dataset.ref===this.focused));
  }
  select(ref) {
    if(this.busy) return;
    const row=this.liveRows.get(ref);
    if (!row) return;
    this.focused=ref; this.selectRow=row; this.drawer=this.stage?"":"detail"; this.qty=1;
    this.patchDetails(true);
  }
  async purchase(lines, cart) {
    const buyer=this.buyer;
    if (!this.shoppingAllowed || this.busy || !buyer || !lines?.length || buyer.uuid!==this.buyerKey) return;
    this.busy=true;
    this.patchDetails();
    try {
      const r=await buy(buyer,lines);
      if (r?.ok) {
        SFX.coins(lines.reduce((sum,l)=>sum+l.q,0));
        if (buyer.uuid===this.buyer?.uuid) {
          if (cart) this.cart=[];
          this.qty=1; this.drawer="";
        }
      }
    } finally { this.busy=false; if (this.rendered) this.render(); }
  }
  changeQty(el, delta = 0) {
    const line=el.closest("[data-line]")?.dataset.line;
    const l=this.cart.find(x=>x.k===line);
    const max=l ? this.onSale.get(l.k)?.max : this.selectRow?.max;
    const amount=clamp(delta ? (l ? l.q : this.qty) + delta : el.value,max);
    if (!delta && (l ? l.q : this.qty)===amount) return amount;
    if (l) l.q=amount; else this.qty=amount;
    // La frappe ne doit remplacer ni le champ actif, ni le bouton sous le pointeur.
    if (!delta) {
      const current = el.closest(".or-detail"), fresh = document.createElement("template");
      fresh.innerHTML = this.details(shop());
      for (const selector of [".or-gold", ".or-step button", ".or-buy button"]) {
        const updated = fresh.content.querySelectorAll(selector);
        current.querySelectorAll(selector).forEach((node, i) => {
          if (!updated[i]) return;
          if (node.innerHTML!==updated[i].innerHTML) node.innerHTML = updated[i].innerHTML;
          if (node.tagName === "BUTTON") node.disabled = updated[i].disabled;
        });
      }
      const totals = fresh.content.querySelectorAll(".or-checkout .or-total");
      if (l) current.querySelectorAll(".or-checkout .or-total").forEach((n,i)=>{ if(totals[i]) n.innerHTML=totals[i].innerHTML; });
      return amount;
    }
    const idx=Array.from(el.closest(".or-detail").querySelectorAll(".or-step button")).indexOf(el);
    this.patchDetails();
    const buttons=this.element.querySelectorAll(".or-detail .or-step button");
    (buttons[idx]?.disabled ? buttons[idx ^ 1] : buttons[idx])?.focus({preventScroll:true});
  }
  whoHTML(s, a, buyer) {
    const gm = game.user.isGM; const L = myActors(); if (gm && !a) return `<div class="bq-who gm"><span class="bq-lv" style="--lc:#e9cf8e"><i class="fa-solid fa-crown"></i>Vue MJ</span></div>`;
    const sel = !gm && L.length > 1 ? `<i class="bq-nmi fa-solid fa-user-astronaut"></i><select data-k="actor" class="nmsel">${L.map(x => `<option value="${x.id}"${x.id === buyer?.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : `<b class="nm"><i class="fa-solid fa-user-astronaut"></i><span>${esc(buyer?.name || "—")}</span></b>`;
    const lv = levelOf(buyer); const L0 = s.levels[lv - 1]; const can = hasShopSkill(buyer);
    const tags = tagsOf(buyer, s).sort((x, y) => (y.rarity || 0) - (x.rarity || 0)); const MAXB = 4; const shown = tags.slice(0, MAXB), more = tags.slice(MAXB);
    const badge = t => `<span class="bq-tagb" style="--tc:${esc(t.color || TAG_RARITY[t.rarity || 0][1])}" data-tooltip="${esc(`<b>${t.name}</b><br>${TAG_RARITY[t.rarity || 0][0]}${t.desc ? `<br>${t.desc}` : ""}`)}"><i class="fa-solid ${esc(t.icon || "fa-tag")}"></i>${esc(t.name)}</span>`;
    return `<div class="bq-who">${sel}<span class="bq-lv" style="--lc:${esc(L0.c)}" data-tooltip="Niveau de boutique ${lv} / 10"><i class="fa-solid fa-ranking-star"></i>${esc(L0.n)}</span>
      ${can ? "" : `<span class="bq-warn" data-tooltip="Il faut la compétence « ${esc(game.settings.get(MOD, "shopSkill"))} » pour acheter."><i class="fa-solid fa-eye"></i>Consultation</span>`}
      <span class="bq-tags">${shown.map(badge).join("")}${more.length ? `<span class="bq-more" tabindex="0">+${more.length}<span class="bq-morelist">${more.map(badge).join("")}</span></span>` : ""}</span></div>`;
  }
  fCount() { return (this.f.ranks.length ? 1 : 0) + (this.f.type ? 1 : 0) + (this.f.rar ? 1 : 0) + (this.f.world ? 1 : 0) + (this.f.epoch ? 1 : 0) + (this.f.afford ? 1 : 0) + (this.f.sort !== "rank" ? 1 : 0); }
  filtersHTML() { const d = db(); return `<div class="bq-filters">
    <div class="g"><small>Rang</small>${(d.ranks || []).map(r => `<button class="bq-chip${this.f.ranks.includes(r.id) ? " on" : ""}" data-a="fRank" data-v="${esc(r.id)}" style="--rc:${esc(r.color)}">${esc(r.id)}</button>`).join("")}</div>
    <div class="g"><small>Type</small><select data-k="fType"><option value="">Tous</option>${(d.types || []).map(t => `<option value="${esc(t.id)}"${this.f.type === t.id ? " selected" : ""}>${esc(t.name)}</option>`).join("")}</select></div>
    <div class="g"><small>Rareté</small><select data-k="fRar"><option value="">Toutes</option>${(d.rars || []).map(r => `<option${this.f.rar === r.name ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select></div>
    <div class="g"><small>Monde</small><select data-k="fWorld">${weOpts(this.f.world, "Tous", "(sans monde)", worldList())}</select></div>
    <div class="g"><small>Époque</small><select data-k="fEpoch">${weOpts(this.f.epoch, "Toutes", "(sans époque)", epochList())}</select></div>
    <label class="g ck"><input type="checkbox" data-k="fAfford"${this.f.afford ? " checked" : ""}> Seulement ce que je peux payer</label>
    <button class="bq-b sm" data-a="fReset"><i class="fa-solid fa-rotate-left"></i> Réinitialiser</button></div>`; }

  sortItems(items, b) { const f = this.f; const by = { priceA: (x, y) => unitPrice(x.it, b) - unitPrice(y.it, b), priceD: (x, y) => unitPrice(y.it, b) - unitPrice(x.it, b), name: (x, y) => String(x.e?.n || "").localeCompare(String(y.e?.n || ""), "fr"), world: (x, y) => (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) || byWorld(x.e || {}, y.e || {}) || byEpoch(x.e || {}, y.e || {}) || rankIdx(x.e?.rang) - rankIdx(y.e?.rang), epoch: (x, y) => (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) || byEpoch(x.e || {}, y.e || {}) || byWorld(x.e || {}, y.e || {}) || rankIdx(x.e?.rang) - rankIdx(y.e?.rang) }[f.sort];
    return items.slice().sort(by || ((x, y) => (x.it.tag ? -1 : 0) - (y.it.tag ? -1 : 0) || rankIdx(x.e?.rang) - rankIdx(y.e?.rang) || rarIdx(x.e?.rar) - rarIdx(y.e?.rar) || String(x.e?.n || "").localeCompare(String(y.e?.n || ""), "fr"))); }
  get cpath() { return this._cp ||= { t: "", f: "", c: "", s: "" }; }
  catBase(useRanks = true) { const T = catTree(); const p = this.cpath; const q = nrm(this.cq); const all = this.cAll && q;
    let L = db().items || [];
    if (!all && p.t) L = L.filter(e => e.t === p.t && (!p.f || T.famOf(e) === p.f) && (!p.c || e.cat === p.c) && (!p.s || e.sub === p.s));
    if (q) L = L.filter(e => searchKey(e).includes(q)); if (this.cRar) L = L.filter(e => e.rar === this.cRar); if (this.cWorld || this.cEpoch) L = L.filter(e => passWE(e, this.cWorld, this.cEpoch));
    if (useRanks && this.cRanks?.length) L = L.filter(e => this.cRanks.includes(e.rang)); return L; }
  sortCat(L) { const by = { priceA: (x, y) => (Number(x.price) || 0) - (Number(y.price) || 0), priceD: (x, y) => (Number(y.price) || 0) - (Number(x.price) || 0), rar: (x, y) => rarIdx(y.rar) - rarIdx(x.rar) || String(x.n).localeCompare(String(y.n), "fr"), world: (x, y) => byWorld(x, y) || byEpoch(x, y) || String(x.n).localeCompare(String(y.n), "fr"), epoch: (x, y) => byEpoch(x, y) || byWorld(x, y) || String(x.n).localeCompare(String(y.n), "fr") }[this.cSort]; return L.slice().sort(by || ((x, y) => String(x.n).localeCompare(String(y.n), "fr"))); }
  treeHTML(compact = false) { const T = catTree(); const p = this.cpath; const open = this.cOpen ||= new Set(lsGet("cOpen", []));
    const node = (cls, attrs, label, n, { icon = "", caret = null, on = false, color = "" } = {}) => `<a class="tn ${cls}${on ? " on" : ""}" data-a="cPath" ${attrs}${color ? ` style="--tc:${esc(color)}"` : ""}>${caret == null ? "<i class='cr'></i>" : `<i class="cr fa-solid fa-chevron-right${caret ? " op" : ""}" data-a="cTog"></i>`}${icon}<span>${esc(label)}</span><em>${n.toLocaleString("fr-FR")}</em></a>`;
    let h = node("all", `data-t=""`, "Tout le catalogue", T.total, { on: !p.t, icon: `<i class="ti fa-solid fa-gem"></i>` });
    for (const t of T.types) { const kT = `t|${t.id}`; const oT = open.has(kT);
      h += `<div class="tg" style="--tc:${esc(t.color || "#7cc4ff")}">` + node("t", `data-t="${esc(t.id)}"`, t.label || t.name, t.n, { on: p.t === t.id && !p.f && !p.c, caret: oT, icon: `<i class="ti ico" style="--ico:url('${esc(iconUrl(t.icon))}')"></i>` });
      if (oT) for (const f of t.fams) { const kF = `${kT}|${f.name}`; const oF = !f.name || open.has(kF);
        if (f.name) h += node("f", `data-t="${esc(t.id)}" data-f="${esc(f.name)}"`, f.name, f.n, { on: p.t === t.id && p.f === f.name && !p.c, caret: oF });
        if (oF) for (const c of f.cats) { const kC = `${kT}|c|${c.name}`; const oC = open.has(kC);
          h += node(`c${f.name ? "" : " nf"}`, `data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}"`, c.name, c.n, { on: p.t === t.id && p.c === c.name && !p.s, caret: c.subs.length ? oC : null, icon: catIcon3d(t.id, c.name) ? `<img class="ti3" src="${esc(catIcon3d(t.id, c.name))}" alt="" loading="lazy">` : c.icon ? `<i class="ti ico sm" style="--ico:url('${esc(iconUrl(c.icon))}')"></i>` : "" });
          if (oC) { for (const sb of c.subs) h += node(`s${f.name ? "" : " nf"}`, `data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}" data-s="${esc(sb.name)}"`, sb.name, sb.n, { on: p.t === t.id && p.c === c.name && p.s === sb.name });
            if (!compact && c.subs.length > 4) h += `<button class="tcol c${f.name ? "" : " nf"}" data-a="cTog" data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-c="${esc(c.name)}" data-tooltip="Réduire ${esc(c.name)}"><i class="fa-solid fa-chevron-up"></i></button>`; } }
        if (f.name && oF && !compact) h += `<button class="tcol f" data-a="cTog" data-t="${esc(t.id)}" data-f="${esc(f.name)}" data-tooltip="Réduire ${esc(f.name)}"><i class="fa-solid fa-chevron-up"></i></button>`; }
      if (oT) h += `<button class="tcol t" data-a="cTog" data-t="${esc(t.id)}"><i class="fa-solid fa-chevron-up"></i><span>Réduire ${esc(t.label || t.name)}</span></button>`;
      h += `</div>`; }
    return `<nav class="bq-tree${compact ? " compact" : ""}">${h}</nav>`; }
  crumbsHTML() { const T = catTree(); const p = this.cpath; const t = T.types.find(x => x.id === p.t); const parts = [`<a data-a="cPath" data-t="">Catalogue</a>`];
    if (t) parts.push(`<a data-a="cPath" data-t="${esc(t.id)}" style="color:${esc(t.color)}">${esc(t.label || t.name)}</a>`); if (p.f) parts.push(`<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}">${esc(p.f)}</a>`);
    if (p.c) parts.push(`<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}" data-c="${esc(p.c)}">${esc(p.c)}</a>`); if (p.s) parts.push(`<a data-a="cPath" data-t="${esc(p.t)}" data-f="${esc(p.f)}" data-c="${esc(p.c)}" data-s="${esc(p.s)}">${esc(p.s)}</a>`);
    return `<div class="bq-crumbs">${parts.join(`<i class="fa-solid fa-chevron-right"></i>`)}</div>`; }
  catalogFilters() {
    const grp = this.cGroup || "rank";
    const d=db(), base=this.catBase(false);
    const byR = new Map(); for (const e of base) byR.set(e.rang, (byR.get(e.rang) || 0) + 1);
    const chips = `<div class="bq-rchips">${(d.ranks || []).map(r => `<button class="bq-hex${this.cRanks?.includes(r.id) ? " on" : ""}${byR.get(r.id) ? "" : " zero"}" data-a="cRank" data-v="${esc(r.id)}" style="--rc:${rankColor(r.id)}"><b>${esc(r.id)}</b><em>${(byR.get(r.id) || 0).toLocaleString("fr-FR")}</em></button>`).join("")}${this.cRanks?.length ? `<button class="bq-b sm" data-a="cRankClr"><i class="fa-solid fa-xmark"></i> Tous les rangs</button>` : ""}</div>`;
    return `<div class="bq-filters">${chips}
      <button class="bq-b sm${this.cAll ? " on" : ""}" data-a="cAll" data-tooltip="Chercher dans tout le catalogue (sinon dans la sélection)"><i class="fa-solid fa-globe"></i><span>Partout</span></button>
      <select data-k="cRar"><option value="">Toutes raretés</option>${(d.rars || []).map(r => `<option${this.cRar === r.name ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
      ${wePlaces() ? worldButton(this.cWorld, d, 'data-a="pickWorld"') : `<select data-k="cWorld" data-tooltip="Monde d'origine">${weOpts(this.cWorld, "Tous les mondes", "(sans monde)", worldList())}</select>`}
      <select data-k="cEpoch" data-tooltip="Époque">${weOpts(this.cEpoch, "Toutes époques", "(sans époque)", epochList())}</select>
      <select data-k="cGroup" data-tooltip="Classer les objets par rang, par monde d'origine ou par époque">${[["rank", "Classer · Rang"], ["world", "Classer · Monde"], ["epoch", "Classer · Époque"]].map(([k, l]) => `<option value="${k}"${grp === k ? " selected" : ""}>${l}</option>`).join("")}</select>
      <select data-k="cSort" data-tooltip="Tri dans chaque groupe">${[["name", "Tri · Nom"], ["priceA", "Tri · Prix croissant"], ["priceD", "Tri · Prix décroissant"], ["rar", "Tri · Rareté"], ["world", "Tri · Monde"], ["epoch", "Tri · Époque"]].map(([k, l]) => `<option value="${k}"${(this.cSort || "name") === k ? " selected" : ""}>${l}</option>`).join("")}</select>
      <button type="button" class="bq-b" data-a="reset">Effacer</button>
    </div>`;
  }
  composeLeftHTML() { const s = shop(); const chosen=this.cpath.t || this.cq?.trim(); const L = chosen ? this.sortCat(this.catBase(true)) : []; const show = L.slice(0, this.cN || 24);
    return `<aside class="bq-src"><div class="bq-srch"><label class="bq-search wide"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-k="cq" value="${esc(this.cq || "")}" placeholder="Chercher dans le catalogue…"></label>
      ${this.crumbsHTML()}<small>${chosen ? L.length.toLocaleString("fr-FR")+" objets · clique ou glisse vers un rayon" : "Choisis une catégorie ou saisis un nom."}</small></div>${this.treeHTML(true)}
      <div class="bq-srcl">${show.map(e => { const inB = blocksWith(s, e.id)[0]; return `<div class="bq-src-it${inB ? " used" : ""}" draggable="true" tabindex="0" role="button" data-a="stockFromList" data-id="${esc(e.id)}" style="--rc:${rankColor(e.rang)}"><span class="rk">${esc(e.rang)}</span><b>${esc(e.n)}</b><small>${esc(e.sub || e.cat || "")}</small><em>${fmtShort(e.price)}</em>${inB ? `<i class="fa-solid fa-store" data-tooltip="Déjà dans « ${esc(inB.name)} »"></i>` : ""}</div>`; }).join("")}
      ${L.length > show.length ? `<button class="bq-more-btn" data-a="srcMore">+ ${Math.min(24, L.length - show.length)}</button>` : ""}</div></aside>`; }

  /* ── affichage : on garde le bandeau, le décor, le défilement et la saisie en cours ── */
  _replaceHTML(html, content) {
    const keep = {}; content.querySelectorAll("[data-keep]").forEach(n => keep[n.dataset.keep] = n);
    const sc = Object.create(null); content.querySelectorAll("[data-scroll]").forEach(n => sc[n.dataset.scroll] = n.scrollTop); this._treeTop = content.querySelector(".bq-tree")?.scrollTop ?? this._treeTop; const src = content.querySelector(".bq-srcl")?.scrollTop || 0;
    const fk = document.activeElement?.matches?.("input[data-k]") && content.contains(document.activeElement) ? { k: document.activeElement.dataset.k, s: document.activeElement.selectionStart } : null;
    content.innerHTML = html;
    for (const [k, n] of Object.entries(keep)) { const ph = content.querySelector(`[data-keep="${k}"]`); if (ph) ph.replaceWith(n); }
    if (this._resetScroll) { this._resetScroll = false; delete sc[this.tab]; } content.querySelectorAll("[data-scroll]").forEach(n => { if (sc[n.dataset.scroll]) n.scrollTop = sc[n.dataset.scroll]; }); const tr = content.querySelector(".bq-tree"); if (tr && this._treeTop != null) tr.scrollTop = this._treeTop; const sl = content.querySelector(".bq-srcl"); if (sl) sl.scrollTop = src;
    if (fk) { const i = content.querySelector(`[data-k="${fk.k}"]`); if (i) { i.focus(); try { i.setSelectionRange(fk.s, fk.s); } catch (e) { console.debug("last-horizon-catalogue", e); } } }
    this.waitPointer=false; this.bind(content); this.fillTicker(content);
    if (!fk && this.drawer && this.drawer!=="find") {
      const closer=content.querySelector(this.drawer==="nav" ? ".or-nav [data-a=dismiss]" : ".or-dhead [data-a=dismiss]");
      if (closer?.offsetWidth) closer.focus({preventScroll:true});
    }
  }
  async fillTicker(root) { const t = root.querySelector(".bq-ticker"); if (!t || t.dataset.on) return; t.dataset.on = "1"; this.news ||= await pick(18); if (!this.news.length) { t.remove(); return; }
    const txt = this.news.map(n => `<span>${esc(n)}</span>`).join(`<i>◆</i>`); t.innerHTML = `<div class="tk-lbl"><i class="fa-solid fa-satellite-dish"></i>FLUX COSMIQUE</div><div class="tk-win"><div class="tk-run" style="--dur:${Math.max(60, this.news.join(" ").length / 9)}s">${txt}<i>◆</i>${txt}<i>◆</i></div></div>`; }
  _onFirstRender() { this._lv = null; this.checkLevel(); }
  _onClose() {
    clearTimeout(_rt);
    ShopApp.instance = null;
    clearTimeout(this.searchTimer);
    this.closeMenu?.();
  }
  bind(c) {
    const root = c.querySelector(".orbis");
    root.addEventListener("pointerdown",()=>{ this.waitPointer=true; });
    const released=()=>{ this.waitPointer=false; };
    for (const event of ["pointerup","pointercancel","pointerleave"]) root.addEventListener(event,released);
    const dispatch = (a,b,ev) => this.act(a,b,ev).catch(error => {
      console.error(MOD,error);
      ui.notifications.error("Action interrompue. Vérifie le personnage et la disponibilité de l’objet.");
    });
    for (const card of root.querySelectorAll(".or-item")) card.setAttribute("aria-pressed", String(card.dataset.ref===this.focused));
    root.addEventListener("click", ev => {
      const t=ev.target.closest("[data-a],.or-item");
      if (!t || t.disabled) return;
      ev.preventDefault(); ev.stopPropagation();
      if (t.dataset.ref) return this.select(t.dataset.ref);
      dispatch(t.dataset.a,t,ev);
    });
    root.addEventListener("contextmenu", ev=>{
      const card=ev.target.closest(".or-item"); if (!card) return;
      ev.preventDefault();
      if (game.user.isGM && this.tab!=="pack") this.ctxMenu(card,ev);
      else this.select(card.dataset.ref);
    });
    root.addEventListener("keydown",ev=>{
      if (this.stage && ev.target.matches(".sy-slot") && ["ArrowRight","ArrowLeft"].includes(ev.key)) {
        const next=ev.key==="ArrowRight" ? ev.target.nextElementSibling : ev.target.previousElementSibling;
        if (next?.dataset.ref) { ev.preventDefault(); this.select(next.dataset.ref); next.focus(); }
        return;
      }
      if (ev.key==="Enter" && this.drawer==="find" && ev.target.matches("[data-k=q]")) {
        ev.preventDefault(); clearTimeout(this.searchTimer); this.drawer=""; this.page=0; this.q=ev.target.value; this.render(); return;
      }
      if (ev.key==="Escape" && this.drawer) {
        ev.preventDefault(); ev.stopPropagation(); this.drawer=""; this.patchDetails();
      }
      if (["Enter"," "].includes(ev.key) && ev.target.matches(".tn,.bq-src-it")) { ev.preventDefault(); ev.target.click(); }
    });
    root.querySelectorAll(".tn").forEach(t=>{ t.tabIndex=0; t.setAttribute("role","button"); });
    root.addEventListener("input",ev=>{
      const el=ev.target;
      if (el.matches("[data-qty]")) return this.changeQty(el);
      if (!el.matches('input[type=search][data-k]')) return;
      clearTimeout(this.searchTimer);
      this.searchTimer=setTimeout(()=>{if(el.isConnected) this.field(el.dataset.k,el);},125);
    });
    root.addEventListener("change",ev=>{
      const el=ev.target;
      if (el.matches("[data-qty]")) { el.value=this.changeQty(el); return; }
      if (el.matches("select[data-k],input[type=checkbox][data-k]")) this.field(el.dataset.k,el);
    });
    if (!game.user.isGM) return;
    root.addEventListener("dragstart",ev=>{
      const card=ev.target.closest('[draggable="true"]');
      const id=card?.dataset.id || this.liveRows.get(card?.dataset.ref)?.it?.id;
      if (!id) return;
      ev.dataTransfer.setData("text/plain",JSON.stringify({bqId:id,fromK:card.dataset.k||null}));
      ev.dataTransfer.effectAllowed="copyMove";
      if (this.drawer==="nav") requestAnimationFrame(()=>{
        if (this.drawer==="nav") { this.drawer=""; this.patchDetails(); }
      });
    });
    for (const sec of root.querySelectorAll(".or-block[data-b]")) {
      sec.addEventListener("dragover",ev=>{ev.preventDefault();sec.classList.add("over");});
      sec.addEventListener("dragleave",ev=>{if(!sec.contains(ev.relatedTarget))sec.classList.remove("over");});
      sec.addEventListener("drop",async ev=>{
        ev.preventDefault(); ev.stopPropagation(); sec.classList.remove("over");
        let d;
        try {d=JSON.parse(ev.dataTransfer.getData("text/plain"));} catch {return;}
        if (d?.bqId) return this.addTo(sec.dataset.b,d.bqId,d.fromK);
        if (d?.type==="Item" && d.uuid) return this.link(sec.dataset.b,d.uuid);
      });
    }
  }

  async link(bid,uuid) {
    const key=uuid ? await linkSource(bid,uuid) : await pickSource(bid);
    if (!key || typeof key!=="string") return;
    this.aisle=bid; this.focused="o:"+key; this.qty=1;
    this.q=""; this.f=defaultFilters(); this.drawer=""; this.page=0; this.seek=true;
    this.render();
  }

  async field(k, el) { const v = el.type === "checkbox" ? el.checked : el.value;
    if (k==="rayon") {this.aisle=v; this.q=""; this.page=0; this.drawer=""; this.focused=""; return this.render();}
    if (k !== "viewAs") this.page=0;
    if (k === "iq") { this.iq=v; return this.render(); }
    if (k === "q") { this.q = v; return this.render(); } if (k === "actor") { this.actorId = v; this.drawer=""; this.cart = []; return this.render(); } if (k === "viewAs") { this.viewAs = v; this.actorId = v; this.drawer=""; this.cart = []; return this.render(); }
    if (k === "fType") this.f.type = v; else if (k === "fRar") this.f.rar = v; else if (k === "fWorld") this.f.world = v; else if (k === "fEpoch") this.f.epoch = v; else if (k === "fSort") this.f.sort = v; else if (k === "fAfford") this.f.afford = v;
    else if (k === "cq") { this.cq = v; this.cShow = {}; this.cN = 24; } else if (k === "cRar") { this.cRar = v; this.cShow = {}; } else if (k === "cWorld") { this.cWorld = v; this.cShow = {}; } else if (k === "cEpoch") { this.cEpoch = v; this.cShow = {}; } else if (k === "cGroup") { this.cGroup = v; lsSet("cGroup", v); this.cShow = {}; } else if (k === "cSort") { this.cSort = v; }
    this.render(); }
  async act(a,el,ev) {
    const s=shop(), bid=el.closest("[data-b]")?.dataset.b, k=el.closest("[data-k]")?.dataset.k;
    const row=this.selectRow, gmApi=()=>import("./shop-gm.js");
    if (this.busy && !["dismiss","menu"].includes(a)) return;
    if (["tab","aisle","family","reset","cPath","fRank","fReset","cRank","cAll","cRankClr","cTog","pickWorld"].includes(a)) this.page=0;
    switch(a) {
      case "inspect": this.drawer="detail"; return this.patchDetails(true);
      case "find": this.drawer=this.drawer==="find"?"":"find"; await this.render(); this.element.querySelector(".sy-find input")?.focus(); return;
      case "result": this.aisle=el.dataset.v; this.drawer=""; this.page=0; this.focused=""; return this.render();
      case "page": this.page=Number(el.dataset.v); this.focused=""; this._resetScroll=true; return this.render();
      case "world": {
        if (!game.user.isGM || !row || !worldItemLabel(row.e)) return;
        el.disabled=true;
        try { await worldItem(row.e); } finally { if (this.rendered) this.render(); }
        return;
      }
      case "tab": this.tab=el.dataset.v; this.compose=false; this.showF=false; this.drawer=""; this.focused=""; return this.render();
      case "aisle": case "family": this[a]=el.dataset.v; if (a==="aisle") {this.q=""; this.f=defaultFilters();} this.drawer=""; this.focused=""; this._resetScroll=true; return this.render();
      case "dismiss": this.drawer=""; return this.patchDetails(true);
      case "menu": this.drawer=this.drawer==="nav" ? "" : "nav"; return this.stage ? this.render() : this.patchDetails();
      case "source": if(game.user.isGM) return this.link(bid); return;
      case "sync": if(game.user.isGM) return refreshSources(); return;
      case "sheet": return row?.doc?.sheet?.render({force:true});
      case "equip": await equip(row,ev,el); return this.render();
      case "editObject": if(!game.user.isGM) return;
        return row.e.direct ? openSource(row.e) : (await gmApi()).editEntry(row.e.id);
      case "give": if(game.user.isGM) return C.giveEntry?.(row.e); return;
      case "add": {
        if(!game.user.isGM) return;
        const id=await (await gmApi()).pickBlock();
        if(id) return this.addTo(id,row.e.id);
        return;
      }
      case "cart": this.drawer=this.drawer==="cart" ? "" : "cart"; return this.patchDetails(true);
      case "plus": case "minus": return this.changeQty(el,a==="plus"?1:-1);
      case "removeLine": this.cart=this.cart.filter(x=>x.k!==el.closest("[data-line]")?.dataset.line); return this.render();
      case "clearCart": this.cart=[]; this.drawer=""; return this.render();
      case "basket": {
        if(!this.shoppingAllowed || !row?.it || row.reason || !this.buyer) return;
        const l=this.cart.find(x=>x.k===row.it.k);
        if ((l?.q||0)+this.qty>row.max) return;
        if(l) l.q+=this.qty;
        else this.cart.push({k:row.it.k,q:this.qty,name:row.e.n});
        SFX.tick(); this.qty=1; this.drawer=""; return this.render();
      }
      case "buy": if (row?.it && !row.reason && this.offerQuote?.k===row.it.k) return this.purchase([this.offerQuote],false); return;
      case "pay": return this.purchase(this.cartQuotes,true);
      case "reset": this.drawer=""; this.q=this.cq=this.iq=""; this.f=defaultFilters(); this.cWorld=this.cRar=this.cEpoch=""; this.cRanks=[]; this._cp=null; this.cShow={}; return this.render();
      case "pickWorld": { const v = await pickWorld(this.cWorld, db()); if (v === undefined || v === (this.cWorld || "")) return; this.cWorld = v; this.cShow = {}; return this.render(); }
      case "filters": this.showF = !this.showF; return this.render();
      case "view": this.view = el.dataset.v; lsSet("view", this.view); return this.render();
      case "fRank": { const v = el.dataset.v; this.f.ranks = this.f.ranks.includes(v) ? this.f.ranks.filter(x => x !== v) : [...this.f.ranks, v]; return this.render(); }
      case "fReset": this.q=""; this.f = { ranks: [], type: "", sort: "rank", afford: false, rar: "", world: "", epoch: "" }; return this.render();
      case "cRank": { const v = el.dataset.v; this.cRanks ||= []; this.cRanks = this.cRanks.includes(v) ? this.cRanks.filter(x => x !== v) : [...this.cRanks, v]; this.cN = 24; return this.render(); }
      case "cRankClr": this.cRanks = []; return this.render();
      case "cAll": this.cAll = !this.cAll; return this.render();
      case "newInAisle": {
        const name = s.blocks.find(b=>b.id===bid)?.name;
        if (!game.user.isGM || !name) return;
        const created = await (await gmApi()).newEntry({aisle:name});
        if (!created?.id) return;
        const key = await this.addTo(bid, created.id);
        if (!key || typeof key!=="string") return;
        this.q=""; this.f=defaultFilters(); this.aisle=bid; this.focused="o:"+key; this.seek=true;
        return this.render();
      }
      case "newEntry": return (await gmApi()).newEntry({ ...this.cpath });
      case "delEntry": return (await gmApi()).delEntry(el.closest("[data-id]").dataset.id);
      case "cMore": { this.cShow ||= {}; this.cShow[el.dataset.v] = (this.cShow[el.dataset.v] || this.cBase || 48) + 84; return this.render(); }
      case "cTog": { const a2 = el.closest("[data-t]"); const d2 = a2.dataset; const k2 = d2.c ? `t|${d2.t}|c|${d2.c}` : d2.f ? `t|${d2.t}|${d2.f}` : `t|${d2.t}`; const o = this.cOpen ||= new Set(); if (o.has(k2)) o.delete(k2); else o.add(k2); lsSet("cOpen", [...o]);
        const p = this.cpath; if (!o.has(k2) && p.t === d2.t && (!d2.f || p.f === d2.f) && (!d2.c || p.c === d2.c)) { if (d2.c) p.s = ""; else if (d2.f) { p.c = ""; p.s = ""; } else { p.f = ""; p.c = ""; p.s = ""; } this._cp = { ...p, ...(d2.c ? {} : d2.f ? { f: d2.f } : { t: d2.t }) }; } return this.render(); }
      case "cPath": { if (!this.compose || this.tab!=="shop") this.drawer=""; if (ev.target.closest('[data-a="cTog"]')) return; const d2 = el.dataset; this._cp = { t: d2.t || "", f: d2.f || "", c: d2.c || "", s: d2.s || "" }; this.cShow = {}; this.cN = 24;
        const o = this.cOpen ||= new Set(); if (d2.t) o.add(`t|${d2.t}`); if (d2.f) o.add(`t|${d2.t}|${d2.f}`); if (d2.c) o.add(`t|${d2.t}|c|${d2.c}`); lsSet("cOpen", [...o]);
        const sc = this.element?.querySelector('[data-scroll="cat"]'); if (sc) sc.scrollTop = 0; this._resetScroll = true; return this.render(); }
      case "stockFromList": {
        if (!game.user.isGM || !this.compose) return;
        const id=el.dataset.id, target=await (await gmApi()).pickBlock();
        if (target) { this.drawer=""; return this.addTo(target,id); }
        return;
      }
      case "srcMore": this.cN += 24; return this.render();
      case "collapse": this.aisle=bid; this.page=0; this.focused=""; return this.render();
      case "compose": this.page=0; this.compose = !this.compose; this.showF=false; this.drawer=""; return this.render();
      case "admin": return (await gmApi()).AdminApp.open();
      case "newBlock": return (await gmApi()).editBlock(null);
      case "editBlock": return (await gmApi()).editBlock(bid);
      case "delBlock": { const b = s.blocks.find(x => x.id === bid); if (!b) return; if (!await DialogV2.confirm({ window: { title: "Supprimer le rayon" }, classes: ["bq-dlg"], content: `<p>Supprimer « ${esc(b.name)} » et ses ${(b.items || []).length} offres ?</p>` })) return; return editShop(x => { x.blocks = x.blocks.filter(y => y.id !== bid); }); }
      case "upBlock": return editShop(x => { const i = x.blocks.findIndex(y => y.id === bid); if (i <= 0) return false; [x.blocks[i - 1], x.blocks[i]] = [x.blocks[i], x.blocks[i - 1]]; });
      case "restockB": return editShop(x => { const b = x.blocks.find(y => y.id === bid); for (const it of b?.items || []) if (it.max) { it.stock = Number(it.max); it.restock = false; } });
      case "verify": return editShop(x => { const f = findItem(x, k); if (!f) return false; f.it.verified = !f.it.verified; });
      case "editOffer": return (await gmApi()).editOffer(k);
      case "rmItem": if (!await DialogV2.confirm({window:{title:"Retirer cette offre"},classes:["bq-dlg"],content:"<p>Retirer cette offre du rayon ? L’objet d’origine sera conservé.</p>"})) return; return editShop(x => { const b = x.blocks.find(y => y.id === bid); if (!b) return false; b.items = (b.items || []).filter(y => y.k !== k); });
    }
  }
  /** ajoute un objet du catalogue à un rayon (un objet n'est que dans un seul rayon : avertissement) */
  async addTo(bid, id, fromK) {
    if (!game.user.isGM) return;
    const s = shop(); const e = entry(id); if (!e) return; const other = blocksWith(s, id).find(b => b.id !== bid);
    if (fromK && findItem(s, fromK)?.b.id === bid) return;
    if (fromK) return editShop(x => { const f = findItem(x, fromK); const dest=x.blocks.find(y=>y.id===bid); if (!f || !dest || f.b===dest) return false; f.b.items = f.b.items.filter(y => y.k !== fromK); (dest.items ||= []).push(f.it); });
    if (other || blocksWith(s, id).some(b => b.id === bid)) return ui.notifications.warn(`« ${e.n} » est déjà dans le rayon « ${(other || s.blocks.find(b => b.id === bid)).name} ». Un objet ne peut être que dans un seul rayon.`);
    const st = Number.isFinite(Number(e.stock)) && e.stock !== null && e.stock !== "" ? Number(e.stock) : null;
    const key=uid();
    const added = await editShop(async x => {
      const b = x.blocks.find(y => y.id === bid);
      if (!b || blocksWith(x,id).length || !entry(id)) return false;
      (b.items ||= []).push({ k:key, ...await catalogOffer(e), stock:st, max:st, limit:0, pct:0, deal:null, verified:false });
    });
    if (!added) { ui.notifications.warn("Ajout annulé. Vérifie le rayon et les offres disponibles."); return; }
    return key;
  }

  ctxMenu(card, ev) { document.getElementById("bq-ctx")?.remove(); const k = card.dataset.k; const f = k ? findItem(shop(), k) : null; const id = card.dataset.id || f?.it?.id; const e = id ? entry(id) : null;
    this.closeMenu?.(); const m = document.createElement("div"); m.id = "bq-ctx"; m.className = "bq-ctx";
    const items = [["info", "fa-circle-info", "Fiche complète"], ...(e && !e.missing ? [["give", "fa-gift", e.cosm ? "Donner (débloquer)…" : "Donner…"], ...(f ? [] : [["add", "fa-plus", "Ajouter à un rayon"]])] : [])];
    m.innerHTML = `${e ? `<header>${esc(e.n)}</header>` : ""}${items.map(([a, ic, l]) => `<a data-c="${a}"><i class="fa-solid ${ic}"></i>${l}</a>`).join("")}`;
    document.body.appendChild(m); const W = m.offsetWidth, H = m.offsetHeight; m.style.left = `${Math.min(ev.clientX, innerWidth - W - 8)}px`; m.style.top = `${Math.min(ev.clientY, innerHeight - H - 8)}px`;
    const close = () => { m.remove(); document.removeEventListener("pointerdown", out, true); }; const out = e2 => { if (!m.contains(e2.target)) close(); };
    this.closeMenu=close; document.addEventListener("pointerdown",out,true);
    m.addEventListener("click", async e2 => { const a = e2.target.closest("[data-c]")?.dataset.c; if (!a) return; close();
      if (a === "info") return this.select(card.dataset.ref); if (a === "give") return C.giveEntry?.(e); if (a === "add") { const G = await import("./shop-gm.js"); const bid = await G.pickBlock(); if (bid) this.addTo(bid, e.id); } }); }
  /* ── animation de niveau (une fois par passage de niveau, par navigateur) ── */
  checkLevel() { const a = this.buyer; if (!a || game.user.isGM) return; const lv = levelOf(a); const key = `lv.${a.id}`; const seen = lsGet(key, null); lsSet(key, lv); if (seen == null || lv <= seen) return; this.levelFx(lv); }
  levelFx(lv) { const s = shop(); const L = s.levels[lv - 1]; const root = this.element; if (!root) return; root.querySelector(".bq-lvfx")?.remove();
    const fx = document.createElement("div"); fx.className = "bq-lvfx"; fx.style.setProperty("--lc", L.c); fx.innerHTML = `<div class="rays"></div><div class="ring"></div><div class="txt"><small>NIVEAU DE BOUTIQUE ${lv}</small><b>${esc(L.n)}</b><span>De nouveaux rayons s'ouvrent à toi.</span></div>`;
    root.appendChild(fx); SFX.levelUp(); fx.addEventListener("click", () => fx.remove()); setTimeout(() => fx.remove(), 3600); }
}

/* ── rafraîchissements ── */
let _rt = 0;
const soon = () => {
  clearTimeout(_rt);
  _rt = setTimeout(() => {
    const a=ShopApp.instance;
    if (!a?.rendered || a.busy) return;
    if (a.waitPointer) { soon(); return; }
    const editing=a.element?.querySelector("[data-qty]:focus");
    if (editing) { editing.addEventListener("blur",soon,{once:true}); return; }
    a.render();
  },120);
};
Hooks.on("manhwaSeason", () => soon());
Hooks.on("updateSetting", st => { if ([`${MOD}.shop`, "manhwa-sheet.gmGroups", `${MOD}.delta`, `${MOD}.tickerOn`, `${MOD}.catalogPublic`, `${MOD}.lockedMode`].includes(st.key)) soon(); if (st.key === `${MOD}.ticker`) { const a = ShopApp.instance; if (a) { a.news = null; a.element?.querySelector(".bq-ticker")?.removeAttribute("data-on"); soon(); } } });
Hooks.on("updateActor", (actor, ch) => { const a = ShopApp.instance; if (!a?.rendered) return; if (a.buyer?.id === actor.id) { if (a.buyer?.id === actor.id && foundry.utils.hasProperty(ch, `flags.${MOD}.shop.lv`)) a.checkLevel(); soon(); } });
Hooks.on("createItem", it => { if (it.parent && it.parent.id === ShopApp.instance?.buyer?.id) soon(); }); Hooks.on("deleteItem", it => { if (it.parent && it.parent.id === ShopApp.instance?.buyer?.id) soon(); });
Hooks.on("updateItem", it => { if (it.parent && it.parent.id===ShopApp.instance?.buyer?.id) soon(); });
