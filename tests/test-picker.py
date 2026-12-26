"""Pagination et sélection de la réserve partagée, sans réseau."""

import bench


def open_picker(page, multi=True):
    page.evaluate("""multi => {
        window.result = api.pick({multi});
    }""", multi)
    root = page.locator(".bq-picker")
    root.wait_for()
    root.evaluate("""dialog => {
      // Simule la hauteur fournie par ApplicationV2 en production.
      dialog.style.height = lastDialog.position.height + 'px';
    }""")
    return root


def check_picker(page):
    root = open_picker(page)
    cards = root.locator(".pk-card")
    assert cards.count() == 24
    first = cards.first.get_attribute("data-id")
    cards.first.click()
    root.locator("[data-pk=next]").click()
    second = cards.first.get_attribute("data-id")
    assert first != second
    root.locator("[data-pk=all]").click()
    assert root.locator(".pk-card.on").count() == 24
    root.locator("[data-pk=none]").click()
    assert root.locator(".pk-card.on").count() == 0
    cards.first.click()
    root.locator("[data-pk=prev]").click()
    assert root.locator(".pk-card.on").first.get_attribute("data-id") == first
    page_num = root.locator("[name=page]")
    page_num.fill(page_num.get_attribute("max"))
    page_num.press("Enter")
    assert root.locator("[data-pk=next]").is_disabled()
    assert cards.count() == page.evaluate("db.items.length % 24 || 24")
    root.locator("[name=q]").fill("WP-0057")
    root.locator('.pk-card[data-id="WP-0057"]').wait_for()
    assert cards.count() == 1 and page_num.input_value() == "1"
    cards.first.click()
    root.locator("[data-action=ok]").click()
    assert page.evaluate("result") == [first, second, "WP-0057"]
    root = open_picker(page, multi=False)
    assert root.locator("[data-pk=blocks],[data-pk=all]").count() == 0
    root.locator(".pk-card").first.click()
    root.locator("[data-pk=next]").click()
    root.locator(".pk-card").first.click()
    root.locator("[data-action=ok]").click()
    assert page.evaluate("result") == [second]


def check_narrow(page, width):
    page.set_viewport_size({"width":width, "height":700})
    root = open_picker(page)
    root.locator(".pk-toggle").click()
    root.locator(".pk-tn.t").first.click()
    assert not root.locator(".pk-tree").is_visible()
    assert root.locator(".pk-main").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    root.locator("[data-pk=blocks]").click()
    root.locator(".pk-blk").first.click()
    root.locator("[data-action=ok]").click()
    assert page.evaluate("result") == page.evaluate("api.blockList()[0].ids")


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        errors = []
        try:
            page = bench.start(browser, gm=True, errors=errors)
            check_picker(page)
            for width in (320, 390, 740):
                check_narrow(page, width)
            assert not errors, errors
            print("Sélection multiple, pagination, recherche et petits écrans validés")
        finally:
            browser.close()
