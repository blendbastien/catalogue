/* Vitrine du Système. Une seule fiche active, six emplacements par page.
 * L'index de toutes les offres autorisées reste utilisable pour le panier. */
import { action, ic, art, tone, gold, tagEntry } from "./rpg.js";
import { MOD, esc, nrm, cur, fmtFull, unitPrice, dealLabel, basePrice, myActors } from "./shop-data.js";
import { worldPass } from "./worlds.js";
import { worldItemLabel } from "./sources.js";

const SIZE = 6;
const iconButton=(key,icon,title,attr="")=>action(key,icon,title,`title="${esc(title)}" ${attr}`,true);
const tab=(id,icon,label)=>action("tab",icon,label,`data-v="${id}"`);
const step=(p,pages,d)=>iconButton("page",d<0?"chevron-left":"chevron-right",d<0?"Page précédente":"Page suivante",
  `data-v="${p+d}" ${p+d<0||p+d>=pages?"disabled":""}`);
const opt=(k,label,now)=>`<option value="${esc(k)}"${k===now?" selected":""}>${esc(label)}</option>`;
const sorts=[["rank","Rang"],["priceA","Prix croissant"],["priceD","Prix décroissant"],["name","Nom"],["world","Monde"],["epoch","Époque"]];
function matches(x,b,s,f,q,balance) {
  const e=x.it.tag ? tagEntry(s.tags.find(t=>t.id===x.it.tag)) : x.e;
  if (!e) return false;
  return (!q || nrm([e.n,e.cat,e.sub,e.origin,e.epoch].join(" ")).includes(q)) &&
    (!f.ranks.length || f.ranks.includes(e.rang)) && (!f.type || e.t===f.type) &&
    (!f.rar || e.rar===f.rar) && worldPass(e.origin,f.world) &&
    (!f.epoch || (f.epoch==="__none" ? !e.epoch : e.epoch===f.epoch)) &&
    (!f.afford || unitPrice(x.it,b)<=balance);
}

export function front(app,{s,a,buyer,gm,list,balance,cartN,pub,owns}) {
  const q=nrm(app.q), f=app.f;
  let section=list.find(x=>x.b.id===app.aisle) || list.find(x=>!x.lock && x.items.length) || list[0];
  const filtering=q||f.ranks.length||f.type||f.rar||f.world||f.epoch||f.afford;
  const filtered=new Map();
  if (filtering) {
    for (const {b,items} of list) filtered.set(b.id,items.filter(x=>matches(x,b,s,f,q,balance)));
    if (!filtered.get(section?.b.id)?.length) section=list.find(x=>filtered.get(x.b.id).length) || section;
  }
  const b=section?.b;
  app.aisle=b?.id||"";
  const sorted=b ? app.sortItems(filtered.get(b.id)||section.items,b) : [];
  const pages=Math.max(1,Math.ceil(sorted.length/SIZE));
  if (app.seek) {
    const idx=sorted.findIndex(x=>"o:"+x.it.k===app.focused);
    if (idx>=0) app.page=Math.floor(idx/SIZE);
    app.seek=false;
  }
  const page=app.page=Math.min(pages-1,Math.max(0,app.page||0));
  const rows=sorted.slice(page*SIZE,page*SIZE+SIZE).map(x=>{
    const row=app.offer(x,b,s,buyer);
    app.liveRows.set(row.ref,row); app.onSale.set(x.it.k,row);
    return row;
  });
  const selected=app.liveRows.get(app.focused)||rows[0];
  if (selected?.ref!==app.focused) { app.focused=selected?.ref||""; app.qty=1; }
  app.selectRow=selected;
  if (!selected && app.drawer==="detail") app.drawer="";
  const filters=!!(q||app.fCount());
  const current=b?.name||"Rayons";
  const slots=rows.map(({ref,e,price,it,reason})=>{
    const text=esc(`${e.n} · ${fmtFull(price)} ${cur()}${reason?" · "+reason:""}`);
    return `<button type="button" class="or-item sy-slot${reason?" unavailable":""}" aria-pressed="${app.focused===ref}" data-ref="${esc(ref)}" data-k="${esc(it.k)}" data-b="${esc(b.id)}" style="${tone(e)}" aria-label="${text}" title="${text}">
      <span class="or-icon">${art(e)}</span>${e.rang?`<b>${esc(e.rang)}</b>`:""}${reason?ic("lock"):""}</button>`;
  }).join("");
  const offers=`<div class="sy-shelf">
      <div class="sy-track">${step(page,pages,-1)}<div class="sy-list">${slots}</div>${step(page,pages,1)}</div>
      ${pages>1?`<div class="sy-pagenum">${page+1} &nbsp; / &nbsp; ${pages}</div>`:""}
    </div>`;
  const rays=list.map(({b, items})=>app.rail("aisle",b.id,b.name,b.hidden?"eye-slash":(b.icon||"fa-box").replace(/^fa-/,""),(filtered.get(b.id)||items).length,app.aisle)).join("");
  const user=gm?`<select data-k="viewAs" aria-label="Voir comme"><option value="">Vue MJ</option>${myActors().map(x=>opt(x.id,x.name,app.viewAs)).join("")}</select>`:"";
  const ticker=game.settings.get(MOD,"tickerOn") && app.drawer==="nav" ? '<div class="bq-ticker" data-keep="ticker"></div>':"";
  const menu=`<aside class="or-nav"><div class="or-navhead">${app.whoHTML(s,a,buyer)}${iconButton("dismiss","xmark","Fermer")}</div>
    <div class="or-routes" data-scroll="nav-shop">
      ${user}${ticker}
      <div class="or-caption">Rayons</div>${rays}
      <div class="or-actions">${owns ? tab("pack","box-open","Inventaire"):""}${pub ? tab("cat","book-open","Catalogue"):""}
      ${gm?action("newBlock","plus","Nouveau rayon")+action("compose","layer-group","Composer")+action("sync","arrows-rotate","Actualiser les liens"):""}</div>
    </div></aside>`;
  const search=app.drawer==="find"?`<aside class="sy-find">
    <div class="or-dhead"><span>Recherche et filtres</span>${iconButton("dismiss","xmark","Fermer")}</div>
    <label class="or-search">${ic("magnifying-glass")}<input type="search" data-k="q" value="${esc(app.q)}" placeholder="Rechercher dans les rayons" aria-label="Recherche"></label>
    <select data-k="fSort" aria-label="Trier par">${sorts.map(([k,l])=>opt(k,l,f.sort)).join("")}</select>
    ${app.filtersHTML()}
    <div class="sy-matches">${list.map(({b,items})=>{
      const n=(filtered.get(b.id)||items).length;
      return n ? app.rail("result",b.id,b.name,"angle-right",n,app.aisle) : "";
    }).join("")||"Aucun résultat"}</div>
    ${action("dismiss","check","Voir les résultats",'class="or-primary"')}
    </aside>`:"";
  return `<div class="bq orbis sy" data-drawer="${app.drawer||""}">
    <div class="sy-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <header class="or-top">
      <div class="sy-left">${action("menu","bars",current,`title="${esc(current)} · Choisir un rayon"`)}
      ${iconButton("find","magnifying-glass","Rechercher et filtrer",`aria-pressed="${filters}"`)}</div>
      <h2><i>[</i> Boutique <i>]</i></h2>
      <div class="or-topend">
        ${buyer && (gm || myActors().length>1)?`<button type="button" class="sy-as" data-a="menu" title="${esc(buyer.name)}"><span>${esc(buyer.name)}</span></button>`:""}
        ${buyer ? gold(balance,true) : ""}
        ${gm ? iconButton("admin","sliders","Gestion") : ""}
        ${owns ? iconButton("tab","box-open","Inventaire",'data-v="pack"') : ""}
        ${app.shoppingAllowed && buyer ? iconButton("cart","cart-shopping",`Panier · ${cartN}`,`aria-pressed="${app.drawer==="cart"}"`) : ""}
        ${cartN ? `<small>${cartN}</small>` : ""}
      </div>
    </header>
    <div class="or-layout">
      ${menu}${search}
      <main class="or-block sy-window" ${b?`data-b="${esc(b.id)}"`:""}>
        <div class="or-detail" aria-live="polite">${app.details(s)}</div>
        ${rows.length?offers:""}
        ${gm && b?`<div class="sy-quick">${action("newInAisle","plus","Nouvel objet") + action("source","link","Lier un objet")}${iconButton("editBlock","pen","Modifier le rayon")}${iconButton("compose","layer-group","Composer")}</div>`:""}
        ${filters?`<div class="sy-clear">${action("reset","xmark","Effacer les filtres")}</div>`:""}
      </main>
      <button type="button" class="or-shade" data-a="dismiss" aria-label="Fermer"></button>
    </div>
  </div>`;
}

export function showcase(app,row) {
  if (!row) {
    const filtered=app.q || app.fCount();
    return `<div class="sy-void"><h2>[ ${filtered?"Aucun résultat":"Rayon vide"} ]</h2>${filtered?action("reset","rotate-left","Tout afficher"):
      game.user.isGM?(app.aisle?tab("cat","book-open","Choisir un article"):action("newBlock","plus","Nouveau rayon")):action("menu","bars","Rayons")}</div>`;
  }
  const {it,e,block,price}=row, gm=game.user.isGM, model=worldItemLabel(e);
  const old=basePrice(it), discount=old>price?Math.round((1-price/old)*100):0;
  const count=it.stock==null||it.stock===""?"":`${fmtFull(it.stock)} en stock`;
  const label=[e.rang && "Rang "+e.rang,e.rar,e.sub||e.cat].filter(Boolean).join("  ·  ");
  const info=[dealLabel(it.deal) || (discount ? `−${discount} %` : ""),count].filter(Boolean).join("  ·  ");
  return `<div class="sy-focus" data-b="${esc(block.id)}" data-k="${esc(it.k)}" style="${tone(e)}">
    <div class="sy-aura" aria-hidden="true"><div class="sy-field"></div><div class="sy-weapon">${art(e)}</div></div>
    <section class="sy-info">
      <small>${esc(label)}</small><h2>${esc(e.n)}</h2>
      ${e.desc?`<p>${esc(e.desc)}</p>`:""}
      <div class="sy-extra">${action("inspect","circle-info","Détails")}<span>${esc(info)}</span></div>
      <div class="or-checkout">${gm && !app.buyer ? `<div class="or-total">${gold(price,true)}${action("editOffer","sliders","Offre")}</div>` : app.checkout(row)}
        ${gm ? `<div class="or-manage">${model?action("world","box",model,'class="sy-model"'):""}${!it.tag&&!e.missing?action("give","gift","Donner"):""}</div>`:""}
      </div>
    </section>
  </div>`;
}
