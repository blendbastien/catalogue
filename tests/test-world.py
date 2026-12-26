"""Objets du monde, compendium, sauvegarde et reprise après échec."""

from pathlib import Path
import bench


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        errors = []
        try:
            page = bench.start(browser, gm=True, errors=errors)
            script = Path(__file__).with_suffix(".js").read_text(encoding="utf-8")
            count = page.evaluate("async () => {" + script + "}")
            # Le formulaire MJ enregistre le catalogue et crée le document voulu.
            for create in (True, False):
                size = page.evaluate("game.items.length")
                page.evaluate("() => {window.edition = G.newEntry({t:'weapon', c:'Magiques'})}")
                form = page.locator(".bqm-dialog form")
                box = form.locator("input[name=world]")
                assert box.is_checked()
                if not create:
                    box.uncheck()
                form.locator("input[name=n]").fill("Épée de test " + str(create))
                form.locator("[data-action=ok]").click()
                page.evaluate("edition")
                assert page.evaluate("game.items.length") == size + int(create)
                if create:
                    assert page.evaluate("game.items.at(-1).name") == "Épée de test True"
                    assert page.evaluate("game.items.at(-1).uuid") == page.evaluate("openedSheet")
            before_create = page.evaluate("() => [game.items.length,app.aisle]")
            page.locator("[data-a=newInAisle]").click()
            form = page.locator(".bqm-dialog form")
            form.locator("input[name=n]").fill("Pierre des marées")
            form.locator("input[name=cat]").fill("Matériaux")
            form.locator("input[name=price]").fill("260")
            form.locator("[data-action=ok]").click()
            page.wait_for_function("() => app.selectRow?.e?.n === 'Pierre des marées'")
            assert page.evaluate("game.items.length") == before_create[0]+1
            assert page.evaluate("app.aisle") == before_create[1]
            assert page.evaluate("app.selectRow.e.src === game.items.at(-1).uuid")
            page.locator("[data-a=world]").click()
            page.wait_for_function("() => window.openedSheet === app.selectRow.e.src")
            assert page.evaluate("game.items.length") == before_create[0]+1
            print("Création MJ depuis le rayon et le catalogue validée")
            assert not errors, errors
            print(count, "vérifications des objets du monde réussies")
        finally:
            browser.close()
