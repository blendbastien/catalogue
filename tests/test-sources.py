"""Liaisons Foundry, transactions, choix dans le compendium et don MJ."""

from pathlib import Path

import bench


def test_sources(page):
    script = Path(__file__).with_name("test-sources.js").read_text(encoding="utf-8")
    result = page.evaluate("async () => {" + script + "}")
    print(result["count"], "vérifications des transactions réussies")

    page.evaluate("() => {window.dialogDone = api.pickSource('road')}")
    page.locator(".bq-link select").select_option("world.reliques")
    page.locator(".bq-link input").fill("livre")
    page.locator(".bq-link-list [data-uuid$=relic1]").click()
    key = page.evaluate("dialogDone")
    assert key, "Aucune offre créée"

    page.evaluate("key => {window.gift = api.give(data.entry(data.findItem(data.shop(), key).it.id))}", key)
    page.locator(".bq-givewin [name=rcpt]").first.check()
    page.locator(".bq-givewin [name=qty]").fill("2")
    page.locator(".bq-givedlg .form-footer button").first.click()
    page.evaluate("gift")
    assert page.evaluate("""() => pc.items.at(-1).name === pack.contents.at(-1).name
        && pc.items.at(-1).system.quantity === 2 && pc.system.resources.gold === 186400""")
    print("Sélection dans le compendium et don validés")


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        errors = []
        try:
            test_sources(bench.start(browser, gm=True, errors=errors))
            assert not errors, errors
        finally:
            browser.close()
