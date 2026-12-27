/* Classement de la vitrine uniquement. Les types et catégories de la fiche
 * restent intacts, y compris pour les objets liés et les anciens rayons. */
const labels = new Map([
  ["weapon", "Armes"],
  ["armor", "Armures"],
  ["care", "Soins"],
  ["food", "Vivres"],
  ["travel", "Exploration"],
  ["craft", "Artisanat"],
  ["magic", "Magie"],
  ["knowledge", "Savoirs"],
  ["life", "Quotidien"],
  ["companion", "Compagnons"],
  ["skill", "Compétences"],
  ["title", "Titres"],
  ["vehicle", "Véhicules"],
  ["property", "Propriétés"],
  ["cosm", "Apparences"],
  ["privilege", "Privilèges"],
  ["other", "Autres"],
]);

const families = new Map();
for (const [id, label] of labels) families.set(id, { id, label, order: families.size });

// Chaque combinaison est préparée une seule fois, hors du rendu des cartes.
function index(groups) {
  const result = new Map();
  for (const [id, sub, ...names] of groups) {
    const group = Object.freeze({ ...families.get(id), sub });
    for (const name of names) result.set(name, group);
  }
  return result;
}

const weapons = index([
  ["weapon", "Lames", "Blanches", "Duel"],
  ["weapon", "Armes d’hast", "Hast"],
  ["weapon", "Contondantes", "Contondantes", "De fortune"],
  ["weapon", "Armes spéciales", "Exotiques", "Improvisées", "Dissimulées", "Doubles", "Implants"],
  ["weapon", "À distance", "Distance", "À feu", "Énergétiques", "Siège"],
  ["weapon", "Munitions", "Munitions spéciales"],
  [
    "weapon",
    "Armes magiques",
    "Magiques",
    "Rituelles",
    "Jet magique",
    "Évolutives",
    "Vivantes",
    "Maudites",
    "Constellation",
    "Artefacts",
  ],
  ["weapon", "Catalyseurs", "Focus"],
  ["weapon", "Instruments", "Instruments"],
]);

const armor = index([
  [
    "armor",
    "Protections",
    "Légère",
    "Intermédiaire",
    "Lourde",
    "Naturelle",
    "Balistique",
    "Futuriste",
    "De fortune",
  ],
  ["armor", "Tenues", "Vêtements", "Camouflage", "Uniformes", "Combinaisons", "Sets"],
  ["armor", "Capes et robes", "Capes", "Robes"],
  ["armor", "Couvre-chefs", "Casques", "Couvre-chefs"],
  ["armor", "Gants", "Gants"],
  ["armor", "Bottes", "Bottes"],
  ["armor", "Boucliers", "Boucliers"],
  ["armor", "Accessoires", "Accessoires"],
  ["armor", "Armures magiques", "Enchantée", "Artefacts", "Maudites"],
  ["companion", "Bardes", "Bardes"],
]);

const items = index([
  ["weapon", "Munitions", "Munitions"],
  ["care", "Matériel médical", "Médical"],
  ["care", "Hygiène", "Hygiène", "Cosmétique"],
  ["care", "Poisons", "Poisons", "Drogues"],
  ["travel", "Contenants", "Contenants"],
  ["travel", "Outils", "Outils"],
  ["travel", "Pièges", "Pièges"],
  ["travel", "Clés", "Clés"],
  ["travel", "Électronique", "Électronique", "Programmes"],
  ["craft", "Atelier", "Artisanat"],
  ["craft", "Construction", "Construction"],
  ["craft", "Matériaux", "Matériaux", "Récupération"],
  ["craft", "Composants", "Composants"],
  ["craft", "Butin et trophées", "Butin", "Trophées"],
  ["craft", "Culture et élevage", "Graines", "Spécimens"],
  ["craft", "Plans et recettes", "Plans"],
  ["magic", "Grimoires", "Grimoires"],
  ["magic", "Rituels", "Rituel"],
  ["magic", "Reliques", "Reliques", "Constellation", "Maudits"],
  ["magic", "Fragments", "Fragments", "Évolution"],
  ["magic", "Divination", "Oracles"],
  ["knowledge", "Livres et médias", "Savoir", "Abonnements"],
  ["knowledge", "Instruments", "Science"],
  ["knowledge", "Écriture", "Bureau"],
  ["knowledge", "Documents", "Documents", "Contrats", "Scénario"],
  ["life", "Maison", "Quotidien", "Meubles"],
  ["life", "Jeux et loisirs", "Divertissement", "Jouets", "Loterie"],
  ["life", "Cadeaux", "Cadeaux", "Luxe"],
  ["life", "Valeurs", "Valeurs", "Jetons", "Coffres", "Trésors"],
  ["life", "Services", "Services"],
  ["cosm", "Personnalisation", "Apparence"],
]);

const consumables = index([
  ["care", "Potions", "Potion", "Élixir"],
  ["care", "Antidotes", "Antidote"],
  ["magic", "Parchemins", "Parchemin"],
  ["magic", "Consommables", "Utilitaire magique"],
  ["weapon", "Explosifs", "Explosif", "Bombe élémentaire"],
  ["travel", "Survie", "Survie"],
]);

const foods = index([
  ["food", "Boissons", "Eau", "Café", "Thé", "Boisson", "Vin", "Spiritueux"],
  ["food", "Plats et rations", "Plat", "Ration"],
  ["food", "Pains et douceurs", "Boulangerie", "Sucreries"],
]);

const medical = index([
  ["care", "Remèdes", "Médicament", "Pharmacie", "Soin"],
  ["care", "Soins magiques", "Soin magique"],
]);

const companions = index([
  ["companion", "Nourriture", "Nourriture"],
  ["companion", "Soins", "Soin"],
]);

const specials = index([
  ["travel", "Sacs", "Sac"],
  ["travel", "Repérage", "Capteur"],
  ["craft", "Outils de métier", "Métier"],
  ["travel", "Consommables", "Consommables"],
  ["food", "Provisions", "Alimentation"],
  ["knowledge", "Cartes", "Carte"],
  ["companion", "Équipement", "Compagnon"],
  ["privilege", "Étiquettes", "Privilège"],
]);

function classifyItem(cat, sub, name) {
  switch (cat) {
    case "Consommables":
      return consumables.get(sub) || specials.get(cat);
    case "Alimentation":
      return foods.get(sub) || specials.get(cat);
    case "Médical":
      return medical.get(sub) || items.get(cat);
    case "Compagnon":
      return companions.get(sub) || specials.get(cat);
    case "Contenants":
      if (sub === "Sac") return specials.get(sub);
      break;
    case "Électronique":
      if (sub === "Capteur") return specials.get(sub);
      break;
    case "Outils":
      if (sub === "Tech") return specials.get("Capteur");
      if (/^(?:vilebrequin|(?:petit )?soufflet|serpette|marteau|rabot|burin|tenailles?)\b/i.test(name))
        return specials.get("Métier");
      break;
    case "Savoir":
      if (sub === "Carte") return specials.get(sub);
  }
  return items.get(cat);
}

/** Les articles personnalisés non reconnus restent visibles et recherchables. */
export function department(e) {
  const { t, cat, sub } = e || {};
  if (e?.privilege) return specials.get("Privilège");
  const match =
    t === "weapon"
      ? weapons.get(cat)
      : t === "armor"
        ? armor.get(cat)
        : t === "item"
          ? classifyItem(cat, sub, e.n)
          : null;
  if (match) return match;
  const family = families.get(e?.cosm ? "cosm" : t) || families.get("other");
  return { ...family, sub: String(cat || sub || "Divers") };
}
