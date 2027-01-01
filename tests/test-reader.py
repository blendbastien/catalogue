"""Lecture RPG native et compatibilité avec les anciennes fiches Manhwa."""

import bench


def test_reader(page):
    page.evaluate("""async () => {
      const assert = (ok, message) => { if (!ok) throw Error(message); };
      const doc = game.items[0];
      const s = doc.system;
      Object.assign(s, {
        description: '<p>Partie publique</p><p class="secret">Caché MJ</p>',
        condition: '<p data-gm-only>Caché MJ</p>En hiver',
        lore: '<p hidden>Caché MJ</p>Éos', extra: { evolution: '<p class="gm-only">Caché MJ</p>' },
        ammoMode: "on", ammo: { value: 3, max: 7 }, cost: "low", range: "self", execution: "action",
      });
      Object.assign(MANHWA.config(), {
        costs: [{key:"low",name:"Faible"}], ranges:[{key:"self",name:"Sur soi"}],
        executions: [{key:"action",name:"Action immédiate"}]
      });
      const saved = JSON.stringify(doc.toObject()), n = writes.length;
      const old = data.C.getDBAsync;
      data.C.getDBAsync = () => { throw Error("chargement inutile du catalogue"); };
      const html = api.itemProfile(doc);
      assert(typeof html === "string" && html.includes('class="or-profile"'), "profil synchrone");
      assert(!document.querySelector(".or-reader"), "aucun dialogue");
      for (const text of ["Partie publique","En hiver","Éos","3 / 7","Faible","Sur soi","Action immédiate"])
        assert(html.includes(text), text);
      assert(!html.includes("Caché MJ"), "secret divulgué");
      MANHWA.config().features = {dice:false, itemStats:false};
      const off = api.itemProfile(new Item({system:{formula:"2d6 + 9", bonuses:[{stat:"force", value:947}]}}));
      assert(!off.includes("+947") && !off.includes("2d6 + 9"), "options du MJ");
      delete MANHWA.config().features;
      assert(!api.itemProfile(pc), "acteur non recevable");
      doc.isOwner = false;
      assert(api.itemProfile(doc) === html, "observateur autorisé");
      doc.testUserPermission = () => false;
      assert(!api.itemProfile(doc), "accès refusé");
      doc.isOwner = true;
      assert(saved === JSON.stringify(doc.toObject()) && n === writes.length, "écriture indue");
      data.C.getDBAsync = old;

      const li = document.createElement('li');
      li.dataset.entryId = doc.id;
      const menu = () => {
        const ctx = [];
        Hooks.callAll("getItemContextOptions", {}, ctx);
        return ctx.filter(opt => !opt.condition || opt.condition(li));
      };
      const controls = sheet => {
        const list = [];
        Hooks.callAll("getHeaderControlsApplicationV2", {document:doc, options:{}, ...sheet}, list);
        return list.map(x => x.action);
      };
      assert(controls().includes("lhRpgRead"), "ancienne fiche");
      const legacy = menu().find(o => o.name === "Voir la fiche RPG");
      const wait = legacy.callback(li);
      await new Promise(resolve => setTimeout(resolve, 0));
      document.querySelector('.or-reader button[data-action="edit"]').click();
      await wait;
      assert(window.openedSheet === doc.uuid, "formulaire historique");

      const calls = [];
      const native = {isEditable:true, openItemView: view => calls.push(view),
        render: () => { throw Error("retour involontaire en lecture"); }};
      MANHWA.itemReader = true;
      Object.defineProperty(doc, "sheet", {value:native});
      assert(!controls(native).includes("lhRpgRead"), "doublon dans la barre");
      assert(!menu().some(o => o.name === "Voir la fiche RPG"), "doublon dans le répertoire");
      menu().find(o => o.name === "Modifier l’objet").callback(li);
      assert(calls.join() === "edit", "édition directe");
      native.isEditable = false;
      assert(!menu().some(o => o.name === "Modifier l’objet"), "édition verrouillée");
      native.isEditable = true;
      doc.isOwner = false;
      doc.testUserPermission = () => true;
      assert(!menu().some(o => o.name === "Modifier l’objet"), "observateur en lecture");
      game.user = gm;
      assert(controls(native).includes("lhRpgSell"), "vente conservée");
      const src = await import("/modules/last-horizon-catalogue/scripts/sources.js");
      await src.openSource({src:doc.uuid});
      assert(calls.join() === "edit,edit", "ouverture de la source");
      game.user = player;
      Object.defineProperty(app.selectRow.doc, "sheet", {value:native});
      window.views = calls;
    }""")
    page.locator('.or-detail [data-a="sheet"]').click()
    assert page.evaluate('views.join()') == 'edit,edit,edit'


if __name__ == "__main__":
    with bench.sync_playwright() as pl:
        browser = bench.launch(pl)
        errors = []
        try:
            test_reader(bench.start(browser, tab="pack", errors=errors))
            assert not errors, errors
            print("Fiche RPG native, édition, permissions et anciennes fiches validées")
        finally:
            browser.close()
