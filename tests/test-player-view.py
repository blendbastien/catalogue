"""Vue joueur, contrôles du MJ et droits appliqués au panier dans Foundry simulé."""

import bench


VIEW = "select[data-k=viewAs]"
TOOLS = ", ".join(
    f'[data-a="{action}"]' for action in (
        "admin", "newBlock", "editBlock", "delBlock", "upBlock", "restockB",
        "newInAisle", "source", "sync", "world", "give", "move", "editOffer",
        "editObject", "verify", "rmItem", "preset",
    )
)


def no_editing(page):
    # Les boutons ne doivent pas simplement être rendus invisibles en CSS.
    assert not page.locator(TOOLS).count()
    assert not page.locator('.mk-tile[draggable=true], #bq-ctx, #lh-shop-admin, .mk-gm').count()


def setup(page):
    page.evaluate("""async () => {
      values.shop=data.newShop();
      values.lockedMode="hide";
      pc.flags["last-horizon-catalogue"].shop.lv=1;
      values.shop.blocks[1].to.actors=[pc.uuid];
      await app.render();
    }""")


def generic(page):
    setup(page)
    loc = page.locator
    assert loc(".mk-gm [data-a=admin]").is_visible()
    loc(VIEW).select_option("@player")
    no_editing(page)
    assert loc(".mk-tile").count() == 21  # Armes du niveau 1 uniquement
    assert not loc("[data-a=buy]:enabled,[data-a=basket]:enabled,[data-a=cart]:enabled").count()
    assert not loc('[data-v="tlh-medieval"]').count()
    loc(".mk-top [data-a=menu]").click()
    no_editing(page)
    assert not loc('[data-v="tlh-medieval"]').count()
    loc(".mk-pop [data-a=dismiss]").click()
    loc(".mk-tile").first.click(button="right")
    no_editing(page)
    loc(".or-detail [data-a=inspect]").click()
    no_editing(page)
    loc(".or-detail [data-a=dismiss]").click()

    # Même un ancien bouton conservé par une autre extension doit rester inactif.
    assert page.evaluate("""async () => {
      const before = JSON.stringify(values.shop);
      const target = document.querySelector(".mk-tile");
      const dialog = foundry.applications.api.DialogV2;
      const saved = dialog.wait;
      const link = app.link;
      let opened = false;
      dialog.wait = async () => { opened=true; return null; };
      app.link = async () => { opened=true; };
      try {
        for (const action of ["admin", "editBlock", "verify", "newInAisle", "editOffer"])
          await app.act(action, target, new Event("click"));
        const drag = new DataTransfer();
        drag.setData("text/plain", JSON.stringify({type:"Item", uuid:"Item.custom0"}));
        const drop = new DragEvent("drop", {bubbles:true, cancelable:true, dataTransfer:drag});
        target.dispatchEvent(drop);
        return !opened && before===JSON.stringify(values.shop);
      } finally {
        dialog.wait=saved;
        app.link=link;
      }
    }""")
    no_editing(page)
    # Un MJ sans personnage disponible doit quand même pouvoir quitter l’aperçu.
    page.evaluate("""async () => {
      game.actors.splice(0);
      values.shop.blocks[1].hidden=true;
      await app.render();
    }""")
    no_editing(page)
    assert not loc('[data-v="tlh-medieval"]').count()
    loc(VIEW).select_option("")
    assert loc(".mk-gm [data-a=admin]").is_visible()


def character(page):
    setup(page)
    loc = page.locator
    actor = page.evaluate("pc.id")
    loc(VIEW).select_option(actor)
    no_editing(page)
    assert loc('.mk-top [data-v="tlh-medieval"]').is_visible()
    assert loc(".or-detail [data-a=buy]").is_enabled()
    loc(".or-detail [data-a=basket]").click()
    assert page.evaluate("app.cart.length") == 1
    loc(".mk-top [data-a=tab][data-v=pack]").click()
    page.wait_for_selector(".is-pack")
    no_editing(page)
    loc(".or-top [data-a=tab][data-v=shop]").click()
    loc(VIEW).select_option("@player")
    assert page.evaluate("!app.cart.length")
    no_editing(page)
    loc(VIEW).select_option("")
    assert loc(".mk-gm [data-a=admin]").is_visible()
    assert page.evaluate("api.open({actor:pc})===app")
    page.wait_for_function("() => app.buyer?.id===pc.id && !document.querySelector('.mk-gm')")
    no_editing(page)
    assert loc(VIEW).input_value() == actor
    for denied in ("values.playersCanBuy=false", 'values.playersCanBuy=true;values.shopSkill="Absente"'):
        page.evaluate("async () => {" + denied + ";await app.render()}")
        assert not loc("[data-a=buy]:enabled,[data-a=basket]:enabled,[data-a=cart]:enabled").count()
    page.evaluate("async () => {values.playersCanOpen=false;await app.render()}")
    no_editing(page)
    assert not loc(".mk-tile,[data-a=buy]").count()
    loc(VIEW).select_option("")
    assert loc(".mk-gm [data-a=admin]").is_visible()
    page.evaluate("async () => {values.playersCanOpen=true;values.shopSkill='';await app.render()}")
    loc(VIEW).select_option(actor)
    page.evaluate("""async () => {
      game.actors.splice(game.actors.indexOf(pc),1);
      await app.render();
    }""")
    no_editing(page)
    assert not loc('[data-v="tlh-medieval"],[data-a=buy]:enabled').count()
    loc(VIEW).select_option("")
    assert loc(".mk-gm [data-a=admin]").is_visible()


def restrictions(page):
    setup(page)
    assert page.evaluate("""async () => {
      const attempt = async (id, rule) => {
        const {it,b} = data.findItem(values.shop,"o-"+id);
        const lines = [data.quote(it,b,1)];
        const result = await data.C.GM_HANDLERS.shopBuy({actor:pc.uuid,lines,asPlayer:true},gm.id);
        if (result?.ok !== false) throw Error("Achat autorisé malgré "+rule);
      };
      await attempt("EVL-022", "le niveau");
      values.shopSkill="Compétence absente";
      await attempt("EVL-001", "la compétence");
      values.shopSkill="";
      values.playersCanOpen=false;
      await attempt("EVL-001","la fermeture de la boutique");
      values.playersCanOpen=true;
      values.playersCanBuy=false;
      await attempt("EVL-001","la fermeture des achats");
      values.playersCanBuy=true;
      values.shop.blocks[0].hidden=true;
      await attempt("EVL-001","le rayon masqué");
      values.shop.blocks[0].hidden=false;
      data.findItem(values.shop,"o-EVL-001").it.stock=0;
      await attempt("EVL-001","la rupture de stock");
      return pc.system.resources.gold===186400 && pc.items.length===1 && !data.shopLog().length;
    }""")


def purchase(page):
    setup(page)
    loc = page.locator
    loc(VIEW).select_option(page.evaluate("pc.id"))
    for choice in ("no", "yes"):
        loc(".or-detail [data-a=buy]").click()
        text = loc(".dialog-content").inner_text()
        assert "Lysandre" in text and "35 G" in text, text
        loc(f".dialog [data-action={choice}]").click()
        page.wait_for_function("() => !app.busy")
        if choice == "no":
            assert page.evaluate("pc.system.resources.gold === 186400 && !data.shopLog().length")
        else:
            assert page.evaluate("pc.system.resources.gold === 186365 && data.shopLog().length === 1")
    no_editing(page)


def colors(page):
    loc = page.locator
    page.evaluate("async () => {values.shop = data.newShop(); await app.render()}")
    loc(VIEW).select_option("@player")
    assert loc(".mk-types .mk-symbol").evaluate_all(
        "icons => new Set(icons.map(icon => getComputedStyle(icon).color)).size"
    ) == 10
    for name in ("eveil", "medieval"):
        button = loc(f".mk-top [data-v=tlh-{name}]")
        assert name + ".webp" in button.evaluate("e => getComputedStyle(e, '::before').backgroundImage")
        button.click()
        assert button.get_attribute("aria-pressed") == "true"
    loc("[data-a=find]").click()
    ranks = loc(".mk-filters [data-a=fRank]")
    palette = dict(zip("F E D C B A S SS SSS".split(),
                       "c8ced8 de8bb5 38bdf8 2dd4bf a78bfa 4ade80 ffe9a8 ff8a3c f5c518".split()))
    for rank, color in palette.items():
        button = loc(f".mk-filters [data-a=fRank][data-v={rank}]")
        rgb = "rgb(%d, %d, %d)" % tuple(bytes.fromhex(color))
        assert button.evaluate("e => getComputedStyle(e).color") == rgb, rank
        button.click()
        assert button.get_attribute("aria-pressed") == "true"
        page.wait_for_function("""([rank, rgb]) => {
          const btn = document.querySelector('.mk-filters [data-a=fRank][data-v='+rank+']');
          return getComputedStyle(btn).backgroundColor === rgb;
        }""", arg=[rank, rgb], timeout=2500)
    loc("[data-a=fReset]").click()
    assert ranks.count() == 9
    assert not loc(".mk-filters [data-a=fRank][aria-pressed=true]").count()
    loc(".mk-filters header [data-a=dismiss]").click()
    loc(VIEW).select_option(page.evaluate("pc.id"))
    # Même avec des rayons supplémentaires et un portefeuille, garder les noms lisibles.
    page.evaluate("""async () => {
      for (const id of ["bonus", "autres"]) {
        const original=values.shop.blocks[0];
        values.shop.blocks.push({...original, id, name:"Marchand "+id,
          items:original.items.slice(0,4).map(it=>({...it,k:it.k+id}))});
      }
      await app.render();
    }""")
    for width in (1120, 980, 810, 375, 325):
        page.set_viewport_size(dict(width=width, height=650))
        page.evaluate("width => app.setPosition({width,height:650})", width)
        assert loc(".mk-top nav button span").evaluate_all(
            "labels => labels.length===2 && labels.every(el => el.scrollWidth <= el.clientWidth)"
        ), width
    loc(".mk-top [data-k=rayon]").select_option("bonus")
    assert page.evaluate("app.aisle === 'bonus'")
    loc(".mk-top [data-v=tlh-eveil]").click()
    assert page.evaluate("app.aisle === 'tlh-eveil'")
    no_editing(page)


def player(page):
    setup(page)
    assert not page.locator(VIEW).count()
    assert page.locator(".or-detail [data-a=buy]").is_enabled()
    no_editing(page)
    page.locator(".mk-top [data-a=menu]").click()
    assert not page.locator(VIEW).count()
    no_editing(page)


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        try:
            for check in (generic, character, restrictions, purchase, colors, player):
                errors = []
                page = bench.start(browser, gm=check != player, errors=errors)
                check(page)
                page.close()
                assert not errors, errors
                print(check.__name__, "OK")
        finally:
            browser.close()
