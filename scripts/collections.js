import eveil from "./eveil.js";
import medieval from "./medieval.js";

// Les clés restent stables quand le MJ renomme ou déplace une offre.
export const collections = [
  {
    id: "eveil",
    name: "Éveil",
    icon: "fa-meteor",
    origin: "Réseau",
    epoch: "Moderne",
    desc: "L’équipement des chasseurs pour leurs premières failles.",
    rows: eveil,
  },
  {
    id: "medieval",
    name: "Médiéval",
    icon: "fa-chess-rook",
    origin: "Eos",
    epoch: "Médiéval",
    desc: "Armes, provisions et outils des routes d’Éos.",
    rows: medieval,
  },
];

const rarities = { F: "Commun", E: "Commun+", D: "Peu Commun" };
const level = { F: 1, E: 2, D: 3 };

// Emplacements d’inventaire Manhwa Sheet. Les mondes sans ces catégories
// utilisent le classement ordinaire des contenants.
const bags = {
  "EVL-005": ["bags_backpack", "Sac à dos", 6],
  "EVL-146": ["bags_pouch", "Sacoche de ceinture", 3],
  "EVL-149": ["bags_backpack", "Housse de lames", 2],
  "EVL-154": ["bags_satchel", "Sacoche", 4],
  "MDV-007": ["bags_satchel", "Besace", 5],
  "MDV-074": ["bags_satchel", "Sacoches de selle", 8],
};

export function extendCatalogue(data) {
  for (const { name, rows, origin, epoch } of collections) {
    for (const [id, t, cat, sub, n, price, desc, rang = "F"] of rows) {
      const article = {
        id,
        t,
        cat,
        sub,
        n,
        price,
        desc,
        rang,
        rar: rarities[rang],
        reqShop: level[rang],
        origin,
        epoch,
        tags: [name],
      };
      if (bags[id]) {
        const [msCat, type, places] = bags[id];
        article.msCat = msCat;
        article.bag = { type, places };
        article.desc += " Capacité de " + places + " places.";
      }
      data.items.push(article);
    }
  }
  return data;
}

export function starterBlock({ id, name, icon, desc, rows }) {
  return {
    id: "tlh-" + id,
    name,
    icon,
    desc,
    lv: 1,
    tags: [],
    to: { actors: [], groups: [] },
    hidden: false,
    promo: { on: false },
    items: rows.map(([id]) => ({ k: "o-" + id, id, verified: true })),
  };
}

// Une boutique déjà enregistrée n’est enrichie qu’à la demande du MJ.
// Le catalogue peut avoir été modifié, ou une partie des objets déjà mise en vente.
export function addCollection(shop, key, lookup, uid) {
  const preset = collections.find((c) => c.id === key);
  if (!preset) return false;
  const block = starterBlock(preset);
  if (shop.blocks.some((b) => b.id === block.id)) return false;
  const used = new Set(shop.blocks.flatMap((b) => (b.items || []).map((it) => it.catalogId || it.id)));
  block.items = block.items.filter((it) => !used.has(it.id) && lookup(it.id));
  if (!block.items.length) return false;
  for (const it of block.items) it.k = uid();
  shop.blocks.push(block);
  return block;
}
