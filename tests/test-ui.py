"""Parcours Boutique en navigateur, avec les commandes de fiche simulées."""

import bench


def player(page):
    find = page.locator
    evaluate = page.evaluate

    def card(key, department="weapon"):
        ray=key.rstrip("0123456789")
        if ray!=evaluate("app.aisle"):
            find(".mk-top [data-a=menu]").click()
            find(f'.mk-pop [data-a=aisle][data-v="{ray}"]').click()
        find(f'[data-a=department][data-v="{department}"]').click()
        find(f'.mk-tile[data-ref="o:{key}"]').click()

    def act(key):
        find(f'.or-detail [data-a="{key}"]').click()

    def tab(key):
        target = find(f':is(.mk-top,.or-top) [data-a="tab"][data-v="{key}"]')
        if not target.is_visible():
            find(".mk-top [data-a=menu]").click()
            target = find(f'.mk-pop [data-a="tab"][data-v="{key}"]')
        target.click()

    def state():
        return evaluate("""() => [pc.system.resources.gold, pc.items.length,
            values.shop.blocks.map(b => b.items[0].stock), app.cart.length]""")

    initial = state()

    def undo():
        evaluate("""async () => {
          game.user = gm;
          try { await data.undo(data.shopLog().at(-1).id); }
          finally { game.user = player; }
          await app.render();
        }""")
        assert state() == initial, state()

    def paid():
        page.wait_for_function("() => !app.busy && game.user === player && pc.system.resources.gold < 186400")

    assert find("[data-a=admin],[data-a=source],[data-a=give]").count() == 0
    assert evaluate("() => !G.AdminApp.open('stock')")
    assert find(".mk-tile").count() == 2
    assert evaluate("[app.aisle,app.dept]") == ["arcane","weapon"]
    # Les types propres aux boutiques du MJ restent accessibles.
    card("arcane3","skill")
    card("road5","vehicle")
    card("stellar6","property")
    card("stellar7","title")
    find("input[data-k=q]").fill("epee de flammes")
    page.wait_for_function("() => app.q === 'epee de flammes'")
    page.wait_for_function("() => document.querySelectorAll('.mk-tile').length === 1")
    assert evaluate("app.selectRow.e.id") == "WP-0057"
    find(".mk-tools [data-a=reset]").click()
    card("arcane0")
    act("inspect")
    assert find(".or-detail .or-description").is_visible()
    act("dismiss")
    assert "Épée de flammes" in find(".or-detail").inner_text()
    act("buy")
    paid()
    assert state() == [186400 - 48790, 2, [2, 3, 3, 3], 0], state()

    # Le document livré est le même que celui ouvert et équipé dans la fiche.
    tab("pack")
    item_id = evaluate("() => pc.items.at(-1).id")
    find(f'.or-item[data-ref="p:{item_id}"]').click()
    act("sheet")
    assert evaluate("() => openedSheet === pc.items.at(-1).uuid")
    act("equip")
    page.wait_for_function("() => pc.items.at(-1).system.equipped")
    act("equip")
    page.wait_for_function("() => !pc.items.at(-1).system.equipped")
    tab("shop")
    undo()

    # Saisir la quantité puis cliquer une seule fois ne doit pas perdre le clic.
    card("arcane0")
    find(".or-detail [data-qty]").fill("2")
    act("buy")
    paid()
    assert state() == [186400 - 97580, 2, [1, 3, 3, 3], 0], state()
    undo()

    card("road0","care")
    act("plus")
    act("basket")
    card("arsenal0")
    act("basket")
    find(".mk-top [data-a=cart]").click()
    assert find(".or-detail [data-line]").count() == 2
    assert state()[:-1] == initial[:-1]
    act("pay")
    paid()
    assert state() == [186400 - 12000, 3, [3, 2, 1, 3], 0], state()
    undo()

    # Un ancien favori doit ouvrir la boutique, même depuis l’inventaire.
    tab("pack")
    page.wait_for_selector(".is-pack")
    assert find('[data-v=cat]').count() == 0
    evaluate("() => { values.catalogPublic = true; api.open({tab:'cat'}); }")
    page.wait_for_selector(".mk-grid")
    assert evaluate("() => app.tab === 'shop'")
    find(".mk-top [data-a=menu]").click()
    assert find('[data-v=cat],[data-a=compose],[data-k=cq],.sy-reserve').count() == 0
    assert "Catalogue" not in find(".mk-pop").inner_text()
    find(".mk-pop [data-a=dismiss]").click()
    evaluate("async () => { values.playersCanBuy = false; await app.render(); }")
    card("arcane0")
    assert find("[data-a=cart],[data-a=buy],[data-a=basket]").count() == 0


def manager(page):
    # Le glisser-déposer doit sélectionner le bon type et ouvrir la fiche
    # d’origine, sans dupliquer l’objet dans la base interne.
    before = page.evaluate("() => [db.items.length, api.dbKey()]")
    for uuid in ("Item.custom0", "Compendium.world.reliques.Item.relic0"):
        page.locator(".or-block[data-b=arcane]").evaluate("""(el, uuid) => {
          const dataTransfer = new DataTransfer();
          dataTransfer.setData("text/plain", JSON.stringify({type: "Item", uuid}));
          el.dispatchEvent(new DragEvent("drop", {bubbles:true, dataTransfer}));
        }""", uuid)
        page.wait_for_function("u => app.selectRow?.e?.src === u", arg=uuid)
        assert page.evaluate("app.dept") == ("armor" if uuid.startswith("Compendium") else "weapon")
        if uuid.startswith("Compendium"):
            page.locator(".or-detail [data-a=inspect]").click()
            page.locator(".or-detail [data-a=editObject]").click()
            page.locator(".or-detail [data-a=dismiss]").click()
        else:
            page.locator(".or-detail [data-a=world]").click()
        page.wait_for_function("u => window.openedSheet === u", arg=uuid)
    assert page.evaluate("() => [db.items.length, api.dbKey()]") == before
    page.locator(".mk-gm [data-a=admin]").click()
    page.wait_for_selector("#lh-shop-admin [data-a=stockLink]")
    assert page.locator("#lh-shop-admin [data-bid=arcane]").count() > 0


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        errors = []
        try:
            for check in (player, manager):
                p = bench.start(browser, gm=check == manager, errors=errors)
                check(p)
                p.close()
                assert not errors, errors
                print(check.__name__, "OK")
        finally:
            browser.close()
