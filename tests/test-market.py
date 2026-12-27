"""Assortiments, compatibilité 4.1, parcours de vente et petites fenêtres."""
import bench


def starter(page,level=1):
    page.evaluate("""async level => {
      values.shop=data.newShop();
      pc.flags["last-horizon-catalogue"].shop.lv=level;
      await app.render();
    }""",level)


def assortments(page):
    assert page.evaluate("""async () => {
      const map=await (await fetch("/modules/last-horizon-catalogue/data/manhwa-map.json")).json();
      const {art}=await import("/modules/last-horizon-catalogue/scripts/rpg.js");
      const {illustrated}=await import("/modules/last-horizon-catalogue/scripts/fournitures.js");
      if (illustrated.size!==48 || new Set(illustrated.values()).size!==48) throw Error("Illustrations dédiées");
      for(const [id,picture] of illustrated) {
        if (art(data.entry(id))!==picture || art({...data.entry(id),img:"icons/custom.webp"})===picture)
          throw Error("Visuel dédié ou image personnalisée "+id);
      }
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


def navigation(page):
    """Chaque offre autorisée est atteignable par son type et son sous-type."""
    loc=page.locator
    departments=loc('[data-a=department]')
    select=loc('select[data-k=sub]')

    def cards():
        return loc(".mk-grid .mk-tile").evaluate_all("els=>els.map(el=>el.dataset.ref)")

    for level,count in [(1,173),(3,216)]:
        starter(page,level)
        allowed=page.evaluate("""async () => {
          const {department}=await import("/modules/last-horizon-catalogue/scripts/departments.js");
          const groups={};
          for (const {b,items} of data.visibleFor(pc)) {
            const aisle=groups[b.id]={};
            for (const {it,e} of items) {
              const {id,sub}=department(e);
              ((aisle[id]??={})[sub]??=[]).push("o:"+it.k);
            }
          }
          return groups;
        }""")
        assert list(allowed)==["tlh-eveil","tlh-medieval"]
        for aisle,groups in allowed.items():
            loc(f'.mk-top [data-a=aisle][data-v="{aisle}"]').click()
            ids=departments.evaluate_all("els=>els.map(el=>el.dataset.v)")
            assert ids[:2]==["weapon","armor"] and len(ids)==10 and sorted(ids)==sorted(groups)
            seen=[]
            for department in ids:
                loc(f'[data-a=department][data-v="{department}"]').click()
                assert page.evaluate("[app.aisle,app.dept,app.sub]")==[aisle,department,""]
                subs=groups[department]
                all_cards=cards()
                assert sorted(all_cards)==sorted(ref for group in subs.values() for ref in group)
                seen.extend(all_cards)
                options=select.evaluate("s=>[...s.options].map(o=>o.value)")
                assert sorted(options)==sorted(["",*subs])
                headings=loc(".mk-grid h3 span").all_text_contents()
                assert headings==options[1:]
                for sub,expected in subs.items():
                    # Les articles d’un même sous-type doivent être contigus avant filtrage.
                    start=min(all_cards.index(ref) for ref in expected)
                    assert sorted(all_cards[start:start+len(expected)])==sorted(expected)
                    assert 1<=len(expected)<=9
                    select.select_option(sub)
                    assert page.evaluate("app.sub")==sub
                    assert sorted(cards())==sorted(expected),(aisle,department,sub)
            assert len(seen)==len(set(seen))==count
            assert not loc(".mk-pager,[data-a=page]").count()


def large_aisle(page):
    """Un ancien rayon dépassant la taille d’affichage doit rester intégralement accessible."""
    expected=page.evaluate("""async () => {
      const b=values.shop.blocks[0];
      b.items=db.items.filter(e=>e.t==="weapon" && !e.cosm).slice(0,135)
        .map(e=>({id:e.id,k:"large-"+e.id,verified:true}));
      values.shop.blocks=[b];
      await app.render();
      return b.items.map(it=>"o:"+it.k);
    }""")
    tiles=page.locator(".mk-grid .mk-tile")
    more=page.locator(".mk-grid [data-a=more]")
    assert 0<tiles.count()<len(expected)==135
    while more.count():
        before=tiles.count()
        more.click()
        assert before<tiles.count()<=len(expected)
    assert sorted(tiles.evaluate_all("els=>els.map(el=>el.dataset.ref)"))==sorted(expected)
    assert not page.locator(".mk-pager,[data-a=page]").count()


def restrictions(page):
    starter(page)
    loc=page.locator
    search=loc(".mk-tools input[data-k=q]")
    page.evaluate("""async () => {
      values.shop.blocks[1].hidden=true;
      await app.render();
    }""")
    for query in ("EVL-022","epee de fer","WP-0057"):
        search.fill(query)
        page.wait_for_function("q=>app.q===q",arg=query)
        assert not loc(".mk-tile,[data-a=buy],[data-a=basket]").count()
        assert not loc('[data-a=aisle][data-v=tlh-medieval]').count()
    # Le mode « visible » autorise la consultation, jamais l’achat.
    page.evaluate("""async () => {values.lockedMode="show";await app.render()}""")
    search.fill("EVL-022")
    page.wait_for_function("() => app.selectRow?.e.id==='EVL-022'")
    assert loc(".mk-tile").count()==1
    assert not loc("[data-a=buy]:enabled,[data-a=basket]:enabled").count()
    assert page.evaluate("""async () => {
      const {it,b}=data.findItem(values.shop,"o-EVL-022");
      const result=await data.buy(pc,[data.quote(it,b,1)]);
      return !result.ok && pc.system.resources.gold===186400 && pc.items.length===1;
    }""")


def player(page):
    starter(page)
    loc=page.locator
    assert page.evaluate("api.blockList().map(b=>b.ids.length)")==[216,216]
    assert page.evaluate("data.visibleFor(pc).map(x=>x.items.length)")==[173,173]
    assert loc(".mk-tile").count()==loc(".mk-tile .or-sprite").count()==21
    assert loc("[data-a=preset]").count()==0
    assert page.evaluate("app.selectRow.e.id")=="EVL-001"
    page.evaluate("window.originalGrid=document.querySelector('.mk-grid')")
    loc(".mk-tile").first.focus()
    page.keyboard.press("ArrowRight")
    assert page.evaluate("app.selectRow.e.id")=="EVL-014"
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowDown")
    # La seconde ligne ne compte que deux cartes, la flèche reste dans cette ligne.
    assert page.evaluate("app.selectRow.e.id")=="EVL-026"
    assert page.evaluate("originalGrid===document.querySelector('.mk-grid')")
    # Le tri s'applique au type entier, puis au sous-type sélectionné.
    def prices():
        return loc(".mk-tile").evaluate_all("els=>els.map(el=>app.liveRows.get(el.dataset.ref).price)")

    weapons=prices()
    sort=loc(".mk-tools [data-k=fSort]")
    sort.select_option("priceA")
    assert prices()==sorted(weapons)
    assert not loc(".mk-grid h3").count()
    loc("select[data-k=sub]").select_option("Lames")
    sort.select_option("priceD")
    assert prices()==[55,38,35]
    sort.select_option("default")
    # La recherche traverse les types et les deux rayons.
    search=loc(".mk-tools input[data-k=q]")
    search.fill("sac de collecte pliant")
    page.wait_for_function("() => app.selectRow?.e.id==='EVL-005'")
    assert page.evaluate("[app.aisle,app.dept]")==["tlh-eveil","travel"]
    search.fill("epee de fer")
    page.wait_for_function("() => app.selectRow?.e.id==='MDV-001'")
    assert page.evaluate("[app.aisle,app.dept]")==["tlh-medieval","weapon"]
    assert loc(".mk-tile").count()==1
    loc(".mk-tools [data-a=reset]").click()
    loc("[data-a=find]").click()
    loc(".mk-filters [data-a=fRank][data-v=E]").click()
    assert loc(".mk-tile").count()==0
    loc(".mk-filters [data-a=fReset]").click()
    loc(".mk-filters .or-primary").click()
    loc(".mk-top [data-a=aisle][data-v=tlh-eveil]").click()
    loc("[data-a=department][data-v=travel]").click()
    loc("select[data-k=sub]").select_option("Sacs")
    loc('.mk-tile[data-ref="o:o-EVL-005"]').click()
    loc(".or-detail [data-a=basket]").click()
    loc(".mk-top [data-a=aisle][data-v=tlh-medieval]").click()
    loc("[data-a=department][data-v=weapon]").click()
    loc('.mk-tile[data-ref="o:o-MDV-001"]').click()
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


def shortcuts(page):
    starter(page)
    loc=page.locator
    loc(".mk-top [data-a=tab]").click()
    loc(".or-tools input").focus()
    assert page.evaluate("""() => {
      window.binding=game.keybindings["last-horizon-catalogue.openShop"];
      return binding.editable[0].key==="KeyB" && binding.editable[0].modifiers.includes("Shift")
        && !binding.onDown({repeat:false}) && app.tab==="pack";
    }""")
    assert page.evaluate("""() => {
      document.activeElement.blur();
      return !binding.onDown({repeat:true}) && binding.onDown({repeat:false});
    }""")
    page.wait_for_selector(".mk-grid")
    loc(".mk-top [data-a=tab]").click()
    page.wait_for_selector(".or-tools")
    page.evaluate("""() => {
      const controls={tokens:{tools:{}}};
      Hooks.callAll("getSceneControlButtons", controls);
      controls.tokens.tools["lh-catalogue"].onChange();
    }""")
    page.wait_for_selector(".mk-grid")
    assert page.evaluate("""() => {
      values.playersCanOpen=false;
      const controls={tokens:{tools:{}}};
      Hooks.callAll("getSceneControlButtons", controls);
      return !controls.tokens.tools["lh-catalogue"] && !binding.onDown({repeat:false});
    }""")


def move(page):
    starter(page)
    loc=page.locator
    # Le déplacement entre rayons change seulement l’emplacement.
    assert page.evaluate("""async () => {
      const from=values.shop.blocks[0], to=values.shop.blocks[1];
      const saved=structuredClone(from.items[0]);
      const prev=app.selectRow;
      const drag=new DataTransfer();
      document.querySelector(".mk-tile").dispatchEvent(new DragEvent("dragstart",{bubbles:true,dataTransfer:drag}));
      document.querySelector('.mk-top [data-v="tlh-medieval"]').dispatchEvent(new DragEvent("drop",{bubbles:true,dataTransfer:drag}));
      window.movedItem=saved;
      return JSON.parse(drag.getData("text/plain")).fromK===saved.k && prev.it.k===saved.k;
    }""")
    page.wait_for_function("() => app.aisle==='tlh-medieval' && app.selectRow.it.k===movedItem.k")
    assert page.evaluate("""() => values.shop.blocks[0].items.every(it=>it.k!==movedItem.k)
      && JSON.stringify(values.shop.blocks[1].items.at(-1))===JSON.stringify(movedItem)""")


    loc(".mk-gm [data-a=admin]").click()
    loc("#lh-shop-admin [data-a=stockBlock]").select_option("tlh-medieval")
    loc("#lh-shop-admin [data-a=stockType]").select_option("weapon")
    loc("#lh-shop-admin [data-stock-search]").fill("lames")
    page.wait_for_function("() => document.querySelectorAll('#lh-shop-admin .bqm-line').length===6")
    assert loc('#lh-shop-admin .bqm-line[data-type=weapon][data-sub=Lames]').count()==6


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
    assert not loc('[data-a=compose],[data-v=cat],.is-compose,.sy-reserve').count()
    loc(".mk-pop [data-a=dismiss]").click()
    assert page.evaluate("api.open({tab:'cat'})===app")
    page.wait_for_function("() => app.tab==='shop' && !!document.querySelector('.mk-grid')")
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
        assert page.evaluate("""()=>['.mk','.mk-top','.mk-grid','.mk-tools'].every(s=>{
          const el=document.querySelector(s); return el.scrollWidth <= el.clientWidth+1;
        })"""),width
        if width<=970:
            loc("select[data-k=department]").select_option("travel")
        else:
            loc("[data-a=department][data-v=travel]").click()
        loc("select[data-k=sub]").select_option("Sacs")
        assert loc(".mk-tile").count()==4
        loc(".mk-tile").first.click()
        assert loc(".mk-focus").is_visible()
        assert loc("[data-a=buy]").is_visible()
        if width<771:
            loc(".mk-return").click()
            assert not loc(".mk-focus").is_visible()
        loc("select[data-k=sub]").select_option("")


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser=bench.launch(pl)
        try:
            for check in (assortments,navigation,large_aisle,restrictions,player,shortcuts,move,migration,narrow):
                errors=[]
                page=bench.start(browser,gm=check in (migration,large_aisle,move),errors=errors)
                check(page)
                page.close()
                assert not errors,errors
                print(check.__name__,"OK")
        finally:
            browser.close()
