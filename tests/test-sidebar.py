"""Ouverture depuis les répertoires Objets et Journal de Foundry VTT 13."""

import bench


def test_buttons(page):
    page.evaluate("""async () => {
      await app.close();
      const host = document.createElement('aside');
      host.style.cssText = "position:fixed;inset:0 auto auto 0;z-index:10;display:flex";
      document.body.append(host);
      class Directory {
        constructor(id, hook) {
          this.hook = hook;
          this.rendered = true;
          this.element = document.createElement('section');
          this.element.id = id;
          this.element.style.cssText = "display:flex;flex-direction:column;height:280px;width:210px";
          this.element.innerHTML = '<header class="directory-header"><search><input value="Bâton"></search></header>'
            + '<ol class="directory-list" style="flex:1;overflow:auto"><li>Bâton de mage</li></ol>';
          host.append(this.element);
        }
        render() { Hooks.callAll(this.hook, this, this.element); }
      }
      class Items extends Directory {}
      class Journal extends Directory {}
      ui.items = new Items('items', 'renderItemDirectory');
      ui.journal = new Journal('journal', 'renderJournalDirectory');
      window.pop = new Items('pop', 'renderItemDirectory');
      foundry.applications.instances.set('pop', pop);
      window.setting = (key, value) => game.settings.set("last-horizon-catalogue", key, value);
      ui.items.render(); ui.journal.render(); pop.render();
    }""")
    button = page.locator("#items .bq-cat-btn")
    journal = page.locator("#journal .bq-cat-btn")
    pop = page.locator("#pop .bq-cat-btn")
    assert not page.locator(".bq-cat-btn").count()
    page.evaluate("setting('sidebarButtons','items')")
    assert button.count() == 1 and not journal.count()

    # Un en-tête cloné a perdu ses écouteurs. Les rendus répétés doivent rétablir un seul clic.
    page.evaluate("""() => {
      const root = ui.items.element;
      root.replaceChildren(...root.cloneNode(true).children);
      window.opens = 0;
      window.bubbled = 0;
      root.addEventListener('click', () => ++window.bubbled);
      const open = ShopApp.open;
      ShopApp.open = opts => { ++window.opens; return open(opts); };
      ui.items.render();
      Hooks.callAll('renderItemDirectory', ui.items, [root]);
    }""")
    assert button.count() == 1
    button.click()
    assert page.evaluate("opens === 1 && bubbled === 0")
    page.wait_for_selector("#lh-catalogue .mk")
    assert page.locator("#lh-catalogue").count() == 1
    assert page.locator("#items input").input_value() == "Bâton"

    # Le clic depuis une fenêtre détachée rappelle la vitrine, même depuis l’inventaire réduit.
    page.evaluate("""async () => {
      const a = ShopApp.instance;
      a.tab = 'pack';
      await a.render();
      a.minimized = true;
      a.maximize = () => a.minimized = false;
      a.bringToFront = () => a.front = true;
      pop.element.querySelector('.directory-header').remove();
      Hooks.callAll('renderItemDirectory', pop);
    }""")
    assert pop.count() == 1
    assert pop.bounding_box()['height'] < 45
    assert page.locator('#pop .directory-list').bounding_box()['height'] > 170
    pop.press("Enter")
    assert page.evaluate("opens === 2 && !ShopApp.instance.minimized && ShopApp.instance.front")
    page.wait_for_selector("#lh-catalogue .mk")
    assert page.locator("#lh-catalogue").count() == 1

    # Les changements du MJ ne laissent ni entrée fantôme ni fenêtre accessible sans droit.
    page.evaluate("setting('sidebarButtons','both')")
    assert button.count() == journal.count() == pop.count() == 1
    page.evaluate("""async () => {
      await ShopApp.instance.close();
      const old = ui.items.element.querySelector('.bq-cat-btn');
      await setting('playersCanOpen', false);
      old.click();
    }""")
    assert not page.locator(".bq-cat-btn,#lh-catalogue").count()
    page.evaluate("setting('playersCanOpen',true)")
    assert button.count() == journal.count() == pop.count() == 1
    page.evaluate("setting('sidebarButtons','journal')")
    assert not button.count() and not pop.count() and journal.count() == 1
    page.evaluate("setting('sidebarButtons','none')")
    assert not page.locator(".bq-cat-btn").count()
    page.evaluate("""async () => {
      game.user = gm;
      await setting('playersCanOpen',false);
      await setting('sidebarButtons','items');
    }""")
    button.click()
    page.wait_for_selector("#lh-catalogue .mk-gm")


with bench.sync_playwright() as pl:
    browser = bench.launch(pl)
    errors = []
    page = bench.start(browser, errors=errors)
    test_buttons(page)
    assert not errors, errors
    browser.close()
    print("OK — Boutique depuis Objets, Journal et fenêtre détachée, droits MJ et joueur")
