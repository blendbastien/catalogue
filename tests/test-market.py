"""Assortiments, compatibilité 4.1, parcours de vente et petites fenêtres."""
import bench


def starter(page):
    page.evaluate("""async () => {
      values.shop=data.newShop();
      pc.flags["last-horizon-catalogue"].shop.lv=1;
      await app.render();
    }""")


def catalogue(page):
    assert page.evaluate("""async () => {
      const map=await (await fetch("/modules/last-horizon-catalogue/data/manhwa-map.json")).json();
      const {art}=await import("/modules/last-horizon-catalogue/scripts/rpg.js");
      const sets=data.newShop().blocks;
      const all=sets.flatMap(b=>b.items.map(it=>data.entry(it.id)));
      const norm=t=>data.nrm(t).replace(/[^a-z0-9]/g,"");
      const names=new Set(db.items.slice(0,15071).map(e=>norm(e.n)));
      if (sets.length!==2 || sets.some(b=>b.items.length!==216)) throw Error("Taille des assortiments");
      if (new Set(db.items.map(e=>e.id)).size!==db.items.length) throw Error("Conflit d’identifiant");
      if (new Set(all.map(e=>e.desc)).size!==432) throw Error("Description dupliquée");
      for (const e of all) {
        if (names.has(norm(e.n))) throw Error("Doublon " + e.n);
        names.add(norm(e.n));
        if (!e.desc || !(e.price>0) || !Number.isInteger(e.price) || !map[[e.t,e.cat,e.sub].join("|")])
          throw Error(e.id);
        if (!art(e).includes("or-sprite")) throw Error("Visuel manquant " + e.id);
        const doc=await data.C.itemData(e,data.C.buyMapping(),db);
        if (!doc.system.category || doc.system.value!==e.price || !doc.system.description.includes(e.desc.slice(0,4))) throw Error(e.id);
        if (e.sub==="Sac" && !(doc.system.slots>0)) throw Error(e.id);
      }
      return true;
    }""")


def player(page):
    starter(page)
    loc=page.locator
    assert page.evaluate("api.blockList().map(b=>b.ids.length)")==[216,216]
    assert page.evaluate("data.visibleFor(pc).map(x=>x.items.length)")==[173,173]
    assert loc(".mk-tile").count()==9
    assert loc(".mk-tile .or-sprite").count()==9
    assert loc("[data-a=preset]").count()==0
    assert page.evaluate("app.selectRow.e.id")=="EVL-001"
    page.evaluate("window.originalGrid=document.querySelector('.mk-grid')")
    loc(".mk-tile").first.focus()
    page.keyboard.press("ArrowRight")
    assert page.evaluate("app.selectRow.e.id")=="EVL-002"
    assert page.evaluate("originalGrid===document.querySelector('.mk-grid')")
    loc(".mk-pager [aria-label='Page suivante']").click()
    assert page.evaluate("app.page")==1
    loc(".mk-pager [aria-label='Page précédente']").click()
    loc(".mk-tools input").fill("epee de fer")
    page.wait_for_function("() => app.selectRow?.e.id==='MDV-001'")
    assert loc(".mk-tile").count()==1
    loc("[data-a=reset]").click()
    loc("[data-a=find]").click()
    loc(".mk-filters [data-a=fRank][data-v=E]").click()
    assert loc(".mk-tile").count()==0
    loc(".mk-filters [data-a=fReset]").click()
    loc(".mk-filters .or-primary").click()
    loc(".mk-tools [data-k=fSort]").select_option("priceA")
    assert page.evaluate("app.selectRow.price") == page.evaluate("Math.min(...data.visibleFor(pc)[1].items.map(x=>x.e.price))")
    loc(".mk-tools [data-k=fSort]").select_option("default")
    loc("[data-a=aisle][data-v=tlh-eveil]").click()
    loc(".mk-tile").nth(4).click()
    loc(".or-detail [data-a=basket]").click()
    loc("[data-a=aisle][data-v=tlh-medieval]").click()
    loc(".or-detail [data-a=basket]").click()
    loc(".mk-top [data-a=cart]").click()
    assert loc("[data-line]").count()==2
    loc("[data-a=pay]").click()
    page.wait_for_function("() => !app.busy && !app.cart.length && game.user===player")
    assert page.evaluate("pc.system.resources.gold")==186400-16-50
    assert page.evaluate("pc.items.at(-2).system.slots")==6
    assert page.evaluate("pc.items.at(-1).name")=="Épée de fer"
    assert page.evaluate("values.shop.blocks.every(b=>b.items.length===216)")
    page.evaluate("""async()=>{values.playersCanOpen=false;await app.render()}""")
    assert not loc(".mk-tile,[data-a=buy]").count()


def migration(page):
    loc=page.locator
    page.evaluate("""async () => {
      values.shop.blocks[1].items.push({k:"kept",id:"EVL-001",stock:3,limit:1});
      values.delta=JSON.stringify({del:["EVL-002"]});
      data.dbDirty();
      window.original=structuredClone(values.shop);
      await app.render();
    }""")
    loc(".mk-top [data-a=menu]").click()
    loc("[data-a=preset][data-v=eveil]").click()
    page.wait_for_function("app.aisle==='tlh-eveil'")
    assert page.evaluate("values.shop.blocks.at(-1).items.length")==214
    loc(".mk-top [data-a=menu]").click()
    assert not loc("[data-a=preset][data-v=eveil]").count()
    loc("[data-a=preset][data-v=medieval]").click()
    page.wait_for_function("app.aisle==='tlh-medieval'")
    assert page.evaluate("""() => {
      const updated=structuredClone(values.shop);
      const added=updated.blocks.splice(4);
      return added.length===2 && added[1].items.length===216 && JSON.stringify(updated)===JSON.stringify(original)
        && data.blocksWith(values.shop,"EVL-001").length===1 && !data.blocksWith(values.shop,"EVL-002").length;
    }""")
    loc(".mk-top [data-a=menu]").click()
    loc(".mk-pop [data-a=compose]").click()
    page.wait_for_selector(".is-compose")
    assert loc(".or-block[data-b=tlh-medieval] .or-item").count()==6
    loc(".or-tools [data-a=compose]").click()
    page.wait_for_selector(".mk-grid")
    # Une boutique volontairement vide reste vide après rechargement.
    page.evaluate("async()=>{values.shop.blocks=[];await app.render()}")
    assert loc(".mk-tile").count()==0
    assert loc("[data-a=newBlock]").is_visible()


def narrow(page):
    starter(page)
    loc=page.locator
    for width,height in [(375,620),(680,510),(810,600),(1120,748),(1560,900)]:
        page.set_viewport_size(dict(width=width,height=height))
        page.evaluate("d=>app.setPosition(d)",dict(width=width,height=height))
        assert page.evaluate("""()=>['.mk','.mk-top','.mk-grid','.mk-tools','.mk-pager'].every(s=>{
          const el=document.querySelector(s); return el.scrollWidth <= el.clientWidth+1;
        })"""),width
        loc(".mk-tile").first.click()
        assert loc(".mk-focus").is_visible()
        assert loc("[data-a=buy]").is_visible()
        if width<771:
            loc(".mk-return").click()
            assert not loc(".mk-focus").is_visible()


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser=bench.launch(pl)
        try:
            for check in (catalogue,player,migration,narrow):
                errors=[]
                page=bench.start(browser,gm=check==migration,errors=errors)
                check(page)
                page.close()
                assert not errors,errors
                print(check.__name__,"OK")
        finally:
            browser.close()
