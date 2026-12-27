"""Vérifie les caches et l’isolation des copies exposées par la boutique."""
import bench
with bench.sync_playwright() as pl:
 br=bench.launch(pl)
 errs=[]
 page=bench.start(br,gm=True,errors=errs)
 try:
  print(page.evaluate("""async()=>{
    let n=0;
    const ok=(v,k)=>{if(!v)throw Error('fail: '+k);n++};
    const m='last-horizon-catalogue', id='WP-0057', e=data.entry(id), nm=e.n, copy=api.getDB();
    ok(copy.items.length===15503,'size');
    copy.items.find(v=>v.id===id).n='CHANGED';
    copy.cats[0].name='READ';
    ok(data.entry(id).n===nm,'public getDB');
    ok(data.db().cats[0].name!=='READ','public cats');
    const visual=await api.visual();visual.entry(id).n='CHANGED';ok(data.entry(id).n===nm,'public visual');
    const first=data.readShop().blocks[0].name;
    const edit=await api.shop();edit.blocks[0].name='EDIT';ok(first===data.readShop().blocks[0].name,'public shop');
    await data.C.patchItem(id,v=>{v.n='BAD';return false;});ok(data.entry(id).n===nm,'cancelled patch');
    await data.C.patchItem(id,v=>{v.n='ACCEPTED';});ok(data.entry(id).n==='ACCEPTED','accepted patch');
    ok(api.getDB().items.find(v=>v.id===id).n==='ACCEPTED','public patch');
    ok((await api.loadBase()).items.find(v=>v.id===id).n===nm,'base isolated');
    let modified=JSON.parse(values.delta);modified.cfg={ranks:[{id:'D'},{id:'A'}],rars:[{name:'R1'},{name:'R2'}]};modified.del=[id];delete modified.items[id];
    await api.setDB(modified);
    ok(data.rankIdx('A')===1 && data.rarIdx('R2')===1,'new rank');
    ok(data.entry(id)===null,'deleted item');
    await api.setDB({});ok(data.entry(id).n===nm,'restored id');
    const f=n=>{n=Math.round(Number(n)||0);const a=Math.abs(n),fmt=(v,u)=>(Math.round(v*10)/10).toLocaleString('fr-FR',{maximumFractionDigits:v<100?1:0})+' '+u; if(a<100000)return n.toLocaleString('fr-FR');if(a<1e6)return fmt(n/1e3,'k');if(a<1e9)return fmt(n/1e6,'M');if(a<1e12)return fmt(n/1e9,'Md');return fmt(n/1e12,'B')};
    ok([0,5,0.2,100000,100001,305445.2,1234567.9,99687999999,0.3,-1e10,1e12,-1e13,1e14,...data.db().items.map(e=>e.price)].every(n=>f(n)===data.fmtShort(n)),'same labels');
    let calls=0;
    const fetchOld=globalThis.fetch;
    try{
       const ticker=await import('/modules/'+m+'/scripts/ticker.js');
       game.modules.set('carte-stellaire-manhwa',{active:true});
       globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({gal:{t:{n:'Éos'},a:{n:'Exil',systems:[{n:'S',planets:[{n:'Essai',moons:[{n:'Lune'},{n:'Éos'}]},...Array.from({length:530},(_,i)=>({n:'Monde '+i}))]}]}}})}};
       const custom={custom:[{id:'test',sc:'x',t:'Bravo'}],off:ticker.BASE.map(m=>m.id)};
       values.ticker=custom;
       ok((await ticker.pick())[0]==='Bravo' && calls===0,'no map');
       const [p,q]=await Promise.all([ticker.places(),ticker.places()]);
       ok(p===q&&p.g.length===1&&p.p.length===532&&calls===1,'merge map');
    } finally {globalThis.fetch=fetchOld}
    return n;
  }"""))
  assert not errs,errs
 finally: br.close()
