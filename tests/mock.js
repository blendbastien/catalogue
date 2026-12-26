/* Services Foundry simulés. Les achats repassent par le gestionnaire socket du module. */
const callbacks = new Map(), registrations = new Map(), values = {}, writes = [], instances = new Map();
const addHook = (key, cb) => {const a = callbacks.get(key) || []; a.push(cb);callbacks.set(key, a)};
globalThis.Hooks = { on: addHook, once: addHook, callAll(key, ...args) {return (callbacks.get(key)||[]).map(cb=>cb(...args));} };
const deepClone = x => structuredClone(x);
function mergeObject(a,b,opt={}) {
  const dst = opt.inplace===false ? deepClone(a) : a;
  for (const [k,v] of Object.entries(b??{})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) dst[k]=mergeObject(dst[k]??{},v);
    else dst[k]=deepClone(v);
  }
  return dst;
}
const escapeHTML = s => String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const debounce=(fn,ms)=>{let t;return function(...a){clearTimeout(t);t=setTimeout(()=>fn.apply(this,a),ms)}};
const randomID=(n=16)=>Array.from({length:n},()=>Math.floor(36*Math.random()).toString(36)).join("");
class ApplicationV2 {
  constructor(opts={}) {
    this.options=mergeObject(this.constructor.DEFAULT_OPTIONS||{},opts,{inplace:false});
    this.id=this.options.id||randomID(14); this.rendered=false;this.position={...this.options.position};
  }
  setPosition(x={}) {
    Object.assign(this.position,x);
    for(const k of ['width','height']) if(this.position[k]) this.element.style[k]=typeof this.position[k]==='number'?this.position[k]+'px':this.position[k];
    return this.position;
  }
  async render(o={}) {
    if(!this.element) {
      this.element=document.createElement('section');this.element.id=this.id;
      this.element.className='application '+(this.options.classes||[]).join(' ');
      const w=this.options.window||{};
      this.element.innerHTML='<header class="window-header"><i class="'+(w.icon||'')+'"></i><h1 class="window-title">'+escapeHTML(w.title)+'</h1><i class="fa-solid fa-ellipsis-vertical"></i><i class="fa-solid fa-xmark"></i></header><div class="window-content"></div>';
      this.element.querySelector('.fa-xmark').addEventListener('click',()=>this.close());
      document.body.append(this.element);
      this.setPosition(this.id==='lh-catalogue'?mock.dimensions:this.id==='lh-shop-admin'?mock.adminSize:{});
      this.window={content:this.element.querySelector('.window-content')};
      instances.set(this.id,this);
    }
    const ctx=await this._prepareContext?.(o)??{};
    const markup=await this._renderHTML(ctx,o);
    await this._replaceHTML(markup,this.window.content,o);
    this.rendered=true;
    await this._onRender?.(ctx,o);
    return this;
  }
  bringToFront() {}
  async close() {this.rendered=false;this.element?.remove();instances.delete(this.id);this.element=null;await this._onClose?.();}
}
class DialogV2 {
  static async wait(o) {
    globalThis.lastDialog=o;
    return new Promise(resolve=>{
      const dlg=document.createElement('section');dlg.className='application dialog '+(o.classes||[]).join(' ');
      dlg.id='dialog-'+randomID(8);dlg.style.width=(o.position?.width||o.width||520)+'px';
      const buttons=o.buttons||[];
      const html=buttons.map(b=>'<button type="button" class="dialog-button" data-action="'+b.action+'">'+(b.icon?'<i class="'+b.icon+'"></i>':'')+escapeHTML(b.label)+'</button>').join('');
      dlg.innerHTML='<header class="window-header"><i class="'+(o.window?.icon||'fa-solid fa-circle-info')+'"></i><h1 class="window-title">'+escapeHTML(o.window?.title)+'</h1><a class="close"><i class="fa-solid fa-xmark"></i></a></header><div class="window-content"><form class="dialog-form"><div class="dialog-content">'+(o.content||'')+'</div><footer class="form-footer">'+html+'</footer></form></div>';
      document.body.append(dlg);const form=dlg.querySelector('form');
      const detail={element:dlg,form,close:()=>finish(null)};
      function finish(v){dlg.remove();o.close?.(null,detail);resolve(v);}
      dlg.querySelector('a.close').onclick=detail.close;
      for(const b of dlg.querySelectorAll('footer.form-footer button')) b.onclick=async ev=>{ev.preventDefault();const spec=buttons.find(x=>x.action===b.dataset.action);const v=spec.callback?await spec.callback(ev,b,detail):spec.action;if(v!==false||spec.action==='no')finish(v)};
      form.onsubmit=ev=>{ev.preventDefault();form.querySelector('footer.form-footer button')?.click();};
      o.render?.(null,detail)
    })
  }
  static async confirm(o){return (await this.wait({...o,buttons:[{action:"yes",label:"Confirmer",...o.yes},{action:"no",label:"Annuler",...o.no}]}))==='yes'}
  static async prompt(o){return this.wait({...o,buttons:[{action:"ok",label:"Confirmer",...o.ok}]})}
}
const getProperty=(x,path)=>String(path||'').split('.').reduce((prev,key)=>prev?.[key],x);
const setProperty=(x,path,val)=>{const a=path.split('.');const key=a.pop();let n=x;for(const k of a)n=n[k]??={};n[key]=val;return true};
const hasProperty=(x,path)=>getProperty(x,path)!==undefined;
const getRoute=path=>String(path||'').replace(/^modules\//,'/modules/');
globalThis.FormApplication=class {};
globalThis.foundry={applications:{api:{ApplicationV2,DialogV2},instances,ux:{TextEditor:{implementation:{enrichHTML:s=>s}}}},utils:{deepClone,mergeObject,escapeHTML,debounce,randomID,getRoute,getProperty,setProperty,hasProperty},audio:{AudioHelper:{play(){}}}};
const coll=rows=>Object.assign(rows,{get:id=>rows.find(x=>x.id===id),has:id=>rows.some(x=>x.id===id),contents:rows.slice(),size:rows.length});
const MOD='last-horizon-catalogue';
const user=(id,name,isGM=false)=>({id,name,isGM,getFlag(){},setFlag(){},active:true,flags:{}});
const gm=user('gm','Maître de jeu',true),player=user('player','Camille'),other=user('other','Sacha');
const users=coll([gm,player,other]);users.activeGM=gm;
const notices=[],messages=[],sockets={};
globalThis.ui={notifications:Object.fromEntries(['info','warn','error'].map(k=>[k,m=>{notices.push([k,m]);console.log(k,m)}]))};
globalThis.ChatMessage={getSpeaker:()=>({}),create:msg=>messages.push(msg)};
globalThis.canvas={tokens:{controlled:[]}};
globalThis.game={user:mock.gm?gm:player,users,items:coll([]),actors:coll([]),packs:new Map(),folders:coll([]),journal:coll([]),world:{title:'Éos'},modules:new Map([[MOD,{active:true}]]),system:{id:'manhwa-sheet',version:'1.79.0'},
  keybindings:{register(){}},socket:{on(k,cb){sockets[k]=cb},emit(k,m){setTimeout(async()=>{let u=game.user;game.user=m.type==='req'?gm:users.get(m.to);try{await sockets[k]?.(m)}finally{game.user=u}},0)}},ready:false,
  settings:{register(ns,k,o){registrations.set(k,o);values[k]=deepClone(o.default)},get(ns,k){return values[k]},
    async set(ns,k,v){writes.push([k,deepClone(v)]);await Promise.resolve(); values[k]=deepClone(v);registrations.get(k)?.onChange?.(values[k]);queueMicrotask(()=>Hooks.callAll('updateSetting',{key:ns+'.'+k}));return v;}}
};
class Item {
  constructor(d,parent=null){
    Object.assign(this,{id:randomID(12),type:'item',documentName:'Item',system:{},flags:{},img:'',folder:null},deepClone(d));
    this.uuid=(parent?parent.uuid+'.':'')+'Item.'+this.id;this.parent=parent;this.isOwner=true;
  }
  get sheet(){return {render:()=>{globalThis.openedSheet=this.uuid}}}
  getFlag(ns,key){return this.flags?.[ns]?.[key]}
  testUserPermission(){return true}
  toObject(){return deepClone({_id:this.id,name:this.name,type:this.type,img:this.img,system:this.system,flags:this.flags})}
  async update(ch){for (const [k,v] of Object.entries(ch))setProperty(this,k,v);Hooks.callAll('updateItem',this,ch,{},game.user.id)}
}
globalThis.Item=Item;
const actor=(id,name,index,lv,owner)=>({
 id,name,uuid:'Actor.'+id,type:'character',documentName:'Actor',img:'/testfaces/'+index+'.svg',hasPlayerOwner:true,flags:{[MOD]:{shop:{lv,tags:lv>3?['member']:[],bought:{}}}},
 system:{resources:{gold:186400}},items:coll([new Item({id:'skill',name:'Accès à la Boutique'})]),owner,
 get isOwner(){return this.testUserPermission(game.user)},testUserPermission(u){return u?.isGM||u===owner},
 getFlag(ns,k){return this.flags?.[ns]?.[k]},async update(ch){for(const [k,v] of Object.entries(ch))setProperty(this,k,deepClone(v));Hooks.callAll('updateActor',this,ch,{},game.user.id)},
 async createEmbeddedDocuments(what,arr){let made=arr.map(d=>new Item(d,this));this.items=coll([...this.items,...made]);return made},
 async deleteEmbeddedDocuments(what,ids){this.items=coll(this.items.filter(x=>!ids.includes(x.id)))}
});
const pc=player.character=actor('lysandre','Lysandre',0,10,player);other.character=actor('dorian','Dorian',1,5,other);
game.actors=coll([pc,other.character,actor('amara','Amara',2,3,other),actor('ronan','Ronan',3,2,other),actor('yuna','Yuna',5,4,other)]);
globalThis.fromUuid=async uid=>{
  if(uid?.startsWith('Compendium.')){const parts=uid.split('.');return game.packs.get(parts.slice(1,3).join('.'))?.getDocument(parts.at(-1))}
  return fromUuidSync(uid)
};
globalThis.fromUuidSync=uid=>[...game.actors,...game.items,...game.actors.flatMap(x=>x.items)].find(e=>e.uuid===uid);
const cfg={equipment:{enabled:true,slots:6,roots:['weapon','armor','items','companion','vehicle'],titles:1},stats:[{key:'force',name:'Force'},{key:'mob',name:'Mobilité'},{key:'per',name:'Perception'}],resources:[{key:'gold',name:'Gold'}],ranks:[],rarities:[],elements:[],origins:[]}, categories=[];
globalThis.MANHWA={config:()=>cfg,categories:()=>categories,findCategory:()=>categories[0]?.id||'items',categoryPath:id=>categories.find(x=>x.id===id)?.path||[]};
const main=await import('/modules/'+MOD+'/scripts/main.js');
const data=await import('/modules/'+MOD+'/scripts/shop-data.js');
const {ShopApp}=await import('/modules/'+MOD+'/scripts/shop-app.js');
const G=await import('/modules/'+MOD+'/scripts/shop-gm.js');
await Promise.all(Hooks.callAll('init'));
Object.assign(values,{bagFix:1,autoTemplates:false});
const db=await data.C.getDBAsync();
const map=await (await fetch('/modules/'+MOD+'/data/manhwa-map.json')).json();
for(const [k,f,z] of [['ranks','ranks','id'],['rarities','rars','name'],['elements','elems','name'],['origins','worlds','name']])cfg[k]=(db[f]||[]).map(x=>({key:x[z]||x,name:x[z]||x}));
for(const [p,id] of Object.entries(map))if(!categories.some(x=>x.id===id))categories.push({id,name:p.split('|').filter(Boolean).pop(),path:p.split('|'),children:[]});
// Arborescence simplifiée à partir de la table de correspondance distribuée.
const roots={weapon:'Armes',armor:'Armures',skill:'Compétences',item:'Objets',title:'Titres',vehicle:'Véhicules',companion:'Compagnons',property:'Propriétés'};
for (const node of categories){
 const t=node.path[0],root={name:roots[t]||t,id:t==='item'?'items':t};
 node.parent=node.path[2]?{id:node.id+'_parent',name:node.path[1],parent:root}:root;
 node.path=[root.name,...node.path.slice(1).filter(Boolean)]
}
// Simule la délégation à la feuille de personnage, sans charger le système.
for(const a of game.actors){
 const skill=a.items[0];skill.parent=a;skill.uuid=a.uuid+'.Item.'+skill.id;
 skill.system={quantity:1,category:'skill_system_shop',rank:'F',rarity:'Commun',description:'Ouvre la Boutique du Système.'};
 a.sheet={actor:a,render(){globalThis.openedSheet=a.uuid},options:{actions:{
  async itemEquip(ev,target){
    const it=this.actor.items.get(target.closest('[data-item]').dataset.item);
    if(!it)throw new Error('Objet introuvable pour la commande équipement');
    await it.update({'system.equipped':!it.system.equipped})
  },
  async equipTitle(ev,target){
    const id=target.closest('[data-item]').dataset.item;
    const ids=this.actor.system.equippedTitle===id?[]:[id];
    await this.actor.update({'system.equippedTitles':ids,'system.equippedTitle':ids[0]||''})
  }
 }}}
}
const block=(id,name,desc,icon,color,ids,promo=false)=>({id,name,desc,icon,color,parent:'',lv:1,tags:[],to:{actors:[],groups:[]},hidden:false,promo:{on:promo,pct:15,label:'Solstice',days:3,hours:0},items:ids.split(' ').map((cid,i)=>({k:id+i,id:cid,stock:[3,7,10,4,5,8,2,1,6][i%9],limit:i===2?2:0,max:10,verified:true,deal:i===5?{k:'nth',n:3,pct:100}:null}))});
const shop=values.shop;
shop.tags=[{id:'member',name:'Guilde',color:'#82dfc4',icon:'fa-shield-halved',rarity:3,desc:'Contrat de membre.'},{id:'elite',name:'Élite',color:'#e4c185',icon:'fa-crown',rarity:4}];
shop.groups=[{id:'north',name:'Expédition du Nord',members:[pc.uuid,other.character.uuid]}];
shop.blocks=[
 block('arcane','Trésors du Voile','Une sélection de la maison Abemaran.','fa-gem','#e4c185','WP-0057 AR-0024 IT-0010 SK-0031 CP-0017 IT-0144 AR-0027 WP-0058',true),
 block('arsenal','Arsenal de Castleblack','Armes et protections de la garde royale.','fa-shield-halved','#89c6e8','WP-0006 AR-0011 WP-0059 AR-0023 WP-0055 AR-0026 WP-0062 WP-0004'),
 block('road','Comptoir des voyageurs','Tout le nécessaire pour traverser Éos.','fa-compass','#72dbc5','IT-0008 IT-0012 IT-0147 IT-0136 CP-0006 VH-0001 VH-0031 SK-0045'),
 block('stellar','Marché de Novastella','Équipement de la station orbitale.','fa-satellite','#b7abfb','WP-0054 AR-0019 VH-0019 CP-0023 IT-0124 AR-0021 PR-0024 TI-0032')
];
game.items=coll(await Promise.all(['WP-0060','AR-0026','IT-0143','SK-0019'].map(async (id,i)=>{const e=data.entry(id),x=await data.C.itemData(e,data.C.buyMapping(),db);x.id='custom'+i;x.name=['Dague d’Anzura','Harnois du veilleur','Atlas des Astres','Souffle de la Nuit'][i];x.img=data.picOrIcon(e).pic;x.system.quantity=1;x.system.value=3200+250*i;delete x.flags[MOD];return new Item(x)})));
Object.assign(game.items[0].system,{description:"Une lame forgée dans la glace du Nord. Sa pointe retient le froid de l’hiver.",lore:"Retrouvée au fond du fossé de Solheim.",rank:"A",rarity:"Épique",equipped:true,quantity:8,formula:"2d6 + @force",range:"Contact",bonuses:[{stat:"force",value:7},{stat:"mob",value:12,pct:true},{stat:"per",value:2,passive:true}]});
const pack={
  collection:'world.reliques',documentName:'Item',metadata:{label:'Reliques d’Éos',type:'Item'},folders:new Map(),contents:[],
  getUuid(id){return 'Compendium.'+this.collection+'.Item.'+id},
  async getIndex(){return new Map(this.contents.map(x=>[x.id,{_id:x.id,name:x.name,img:x.img,type:x.type}]))},
  async getDocument(id){return this.contents.find(x=>x.id===id)},
};
pack.contents=game.items.slice(1,3).map((src,i)=>{
 const n=src.toObject(),id='relic'+i;n._id=id;n.id=id;n.name=['Armure des Marées','Livre des Sept Sceaux'][i];n.system.value=7600+i*1450;
 const a=new Item(n);a.uuid=pack.getUuid(id);a.pack=pack.collection;
 return a;
});
game.packs.set(pack.collection,pack);globalThis.pack=pack;
Object.assign(values,mock.settings||{});game.ready=true;
await Promise.all(Hooks.callAll('ready'));
const api=game.modules.get(MOD).api;
if(mock.loadout){
 const docs=[];
 for(const id of ['WP-0057','AR-0024','IT-0008','IT-0144','SK-0031','CP-0017','TI-0032','VH-0031']){
   const e=data.entry(id),x=await data.C.itemData(e,data.C.buyMapping(),db);
   if(id==='WP-0057')Object.assign(x.system,{bonuses:deepClone(game.items[0].system.bonuses),formula:'2d6 + @force',range:'Contact',equipped:false});
   if(id==='IT-0008')x.system.quantity=3;
   docs.push(x)
 }
 await pc.createEmbeddedDocuments('Item',docs)
}
if(mock.links&&api.linkSource){
 let real=game.user;
 try{
   game.user=gm;
   await api.linkSource('arcane','Item.custom0');
   await api.linkSource('arcane',pack.getUuid('relic0'));
 }finally{game.user=real}
}
const app=api.open({tab:mock.tab});
if(mock.compose){app.compose=true;await app.render()}
const admin=mock.admin?G.AdminApp.open(mock.admin):null;
Object.assign(globalThis,{api,ShopApp,G,main,db,data,app,admin,values,writes,player,gm,other,pc,notices,messages});
