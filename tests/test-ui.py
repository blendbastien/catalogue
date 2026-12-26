"""Parcours Boutique en navigateur, avec les commandes de fiche simulées."""

import bench


def player(page):
    find = page.locator
    evaluate = page.evaluate

    def card(key):
        ray=key.rstrip("0123456789")
        if ray!=evaluate("app.aisle"):
            find("[data-a=menu]").first.click()
            find(f'[data-a=aisle][data-v="{ray}"]').click()
        find(f'.or-item[data-ref="o:{key}"]').click()

    def act(key):
        find(f'.or-detail [data-a="{key}"]').click()

    def tab(key):
        target = find(f'.or-top [data-a="tab"][data-v="{key}"]')
        if not target.count():
            find(".or-top [data-a=menu]").click()
            target = find(f'.or-nav [data-a="tab"][data-v="{key}"]')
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
    assert find(".sy-slot").count() == 6
    find(".sy-track [data-v='1']").click()
    assert find(".sy-slot").count() == 2
    find(".sy-track [data-v='0']").click()
    find("[data-a=find]").click()
    find("input[data-k=q]").fill("epee de flammes")
    page.wait_for_function("() => app.q === 'epee de flammes'")
    find(".sy-find [data-a=result][data-v=arcane]").click()
    assert find(".sy-slot").count()==1
    find("[data-a=reset]").click()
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

    card("road0")
    act("plus")
    act("basket")
    card("arsenal0")
    act("basket")
    find(".or-top [data-a=cart]").click()
    assert find(".or-detail [data-line]").count() == 2
    assert state()[:-1] == initial[:-1]
    act("pay")
    paid()
    assert state() == [186400 - 12000, 3, [3, 2, 1, 3], 0], state()
    undo()

    tab("cat")
    assert find(".or-item").count() == 0
    find(".or-tools [data-a=filters]").click()
    find("[data-k=cGroup]").select_option("epoch")
    page.wait_for_function("() => app.cGroup === 'epoch'")
    find(".or-tools [data-a=filters]").click()
    find('input[data-k=cq]').fill("epee de flammes")
    page.wait_for_function("() => app.cq === 'epee de flammes'")
    find('.or-item[data-ref="c:WP-0057"]').click()
    assert find(".or-detail [data-a=buy]").count() == 0
    evaluate("async () => { values.catalogPublic = false; await app.render(); }")
    assert find(".or-top [data-v=cat]").count() == 0
    assert evaluate("() => app.tab === 'shop'")
    evaluate("async () => { values.playersCanBuy = false; await app.render(); }")
    card("arcane0")
    assert find("[data-a=cart],[data-a=buy],[data-a=basket]").count() == 0


def manager(page):
    # Le glisser-déposer Foundry doit ouvrir la bonne fiche, sans créer de
    # nouvelle entrée dans la base du catalogue.
    before = page.evaluate("() => [db.items.length, api.dbKey()]")
    for uuid in ("Item.custom0", "Compendium.world.reliques.Item.relic0"):
        page.locator(".or-block[data-b=arcane]").evaluate("""(el, uuid) => {
          const dataTransfer = new DataTransfer();
          dataTransfer.setData("text/plain", JSON.stringify({type: "Item", uuid}));
          el.dispatchEvent(new DragEvent("drop", {bubbles:true, dataTransfer}));
        }""", uuid)
        page.wait_for_function("u => app.selectRow.e.src === u", arg=uuid)
        if uuid.startswith("Compendium"):
            page.locator(".or-detail [data-a=inspect]").click()
            page.locator(".or-detail [data-a=editObject]").click()
            page.locator(".or-detail [data-a=dismiss]").click()
        else:
            page.locator(".or-detail [data-a=world]").click()
        page.wait_for_function("u => window.openedSheet === u", arg=uuid)
    assert page.evaluate("() => [db.items.length, api.dbKey()]") == before
    page.locator(".or-top [data-a=admin]").click()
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
