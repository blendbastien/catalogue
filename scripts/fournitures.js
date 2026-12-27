// Planche de 1 254 × 1 254 px. Chaque fond montre un carré de 236 px centré
// sur le dessin. Les positions compensent les écarts entre les cases.
const supplies = [
  [/^(?:sacs?(?! de couchage)|besaces?|sacoches?|havresacs?|cartables?|baluchons?|musettes?)\b/, 2.21, 2.11],
  [/^(?:gants?|gantelets?|mitaines?|moufles?)\b/, 26.72, 1.92],
  [/^(?:patchs?|bandages?|pansements?|attelles?|sutures?|bandes de lin|ecrin a fioles|baumes?|brancards?|compresses?|necessaire de soins?|(?:kit|trousse) (?:de (?:soins?|secours|survie)|medica\w+|du guerisseur|d.urgence))\b/, 50.15, 2.41],
  [/^(?:bentos?|rations?|repas|poelee|ecuelle|nouilles|curry|triangle de riz|gamelles?|onigiris?|riz)\b/, 73.72, 2.11],
  [/^(?:lanternes?|lampes?|lumignons?|photophores?|fanaux|fanal|chandelles?|lampions?)\b/, 98.53, 1.96],

  [/^(?:smartphones?|telephones?|portables?|tablettes? (?:tactiles?|numeriques?)|termina(?:l|ux) (?:de poche|mobile|portable)|radar de poche|ardoise a messages|lexique hors ligne)\b/, 2.16, 25.54],
  [/^(?:cordes?|cordages?|cordelettes?|lassos?|filins?|grappins?|bobine de corde)\b/, 26.18, 25.59],
  [/^(?:cristal|cristaux|gemmes?|joyaux?|prismes?|noyaux?(?! de (?:cerisier|peche|prune|abricot))|eclats? de (?:noyau|cristal|mana)|pierres? (?:de mana|magiques?|d.ame|precieuses?))\b/, 50.34, 25.69],
  [/^(?:clef?s?(?! usb)|trousseau de clef?s?)\b/, 73.87, 25.39],
  [/\b(?:fleches?|carquois|carreaux d.arbalete)\b/, 98.38, 25.49],

  [/^(?:casques?(?! (?:audio|sans fil|bluetooth))|heaumes?|cervelieres?|morions?|salades? de fer|chapel de fer|bassinets?|bacinets?)\b/, 2.55, 49.07],
  [/^(?:vestes?|blousons?|gilets?|tenues?|uniformes?|sweats?|surchemises?|pourpoints?|gambisons?|tuniques?|chemises?|chasubles?)\b/, 26.08, 49.07],
  [/^(?:boussoles?|compas de (?:route|navigation|marine))\b/, 50.15, 49.26],
  [/^(?:matraques?|tonfas?|gourdins?|battes?|batons? (?:de police|electriques?))\b/, 74.41, 49.36],
  [/^(?:fioles?|flacons?|ampoules? de sang|serums?)\b/, 99.17, 49.36],

  [/^(?:haches?|hachettes?|cognees?|tomahawks?|francisques?)\b/, 2.50, 72.15],
  [/^(?:lances?(?![- ](?:flammes?|roquettes?|grenades?|pierre|missiles?))|piques?|javelots?|javelines?|vouges?|hallebardes?|epieux?|guisarmes?)\b/, 26.42, 72.10],
  [/^(?:herbes?|fleurs?|bouquets?|brins?|rameaux?|feuilles?|pousses?|touffes?|plantes?|racines?|menthe|sauge|lavande|arnica|valeriane|lotus|belladone|aconit|mandragore|sachet de menthe|bulbes?|noyau de cerisier)\b/, 49.95, 72.45],
  [/^(?:pendentifs?|colliers?|amulettes?|medaillons?|sautoirs?|talismans?|chapelets?)\b/, 73.82, 72.30],
  [/^(?:gourdes?|outres?|flasques?|bidons? d.eau|eau de (?:la station|source|puits|riviere))\b/, 97.89, 72.40],

  [/^(?:lettres?|enveloppes?|convocations?|plis?|missives?|courriers?|invitations?|contrats?|avis de recherche|mandats?|laissez-passer|sauf-conduits?|permis|billets?|tickets?)\b/, 1.72, 96.12],
  [/^(?:masques?|respirateurs?|demi-masques?|visieres? anti-spores)\b/, 25.98, 95.38],
  [/^(?:bourses?|boursicots?|escarcelles?|pecules?|pieces? d.or|monnaie|porte-monnaie|aumonieres?)\b/, 49.80, 95.58],
  [/^(?:pains?(?! de (?:sel|savon|cire|resine))|miches?|brioches?|fromages?|meules? de fromage|galettes?|biscuits?|croutons?|fougasses?|tartines?|tourtes?)\b/, 73.58, 95.92],
  [/^arbaletes?\b/, 98.43, 95.24]
];

// La deuxième planche est cadrée sur des carrés de 242 px.
const accessories = [
  [/^(?:cafes?|thes?|tisanes?|infusions?|tasses?|gobelets?|chocolat chaud|bouillons?)\b/, 1.73, 0.35],
  [/^(?:barres? (?:de |aux |energetiques?|chocolatees?)|nougat|granola|lunes de miel|bonbons?|friandises?|confiseries?)\b/, 26.78, 1.78],
  [/^(?:jus|nectars?|limonades?|hydromel|flacon d.hydromel|sirops?|pipette de nectar|boissons?|bouteilles?)\b/, 51.33, 0.84],
  [/^(?:preparations?|pots? de|onguents?|baumes?|savons?|gels?|cremes?|resines?|pates?|billes? de gelee|pastilles?|gomme de|poudres?|pollen|sel de|pain de sel)\b/, 74.51, 1.53],
  [/^(?:pommes?(?! de terre)|poires?|fruits?|peches? (?:de|au)|oranges?|abricots?)\b/, 98.52, 1.04],

  [/^(?:outils?|etau|etaux|pieds?-de-biche|pinces?|vilebrequins?|cure-pied|serpettes?|beches?|martelets?|soufflets?|petit soufflet|kit de reprise de tranchant|jeu de pitons|trousse (?:du reparateur|du marechal))\b/, 1.63, 26.14],
  [/^(?:flechettes?|dards?|traits? du|pointes? de fleche|aiguilles? de jet|projectiles?|kunais?)\b/, 25.99, 24.90],
  [/^(?:cloches?|clochettes?|grelots?|chaussee de grelots|sonnettes?|carillons?|encensoirs?)\b/, 49.80, 24.85],
  [/^(?:lunettes?|jumelles|monocles?|longues?-vues?|visieres? optiques?|miroirs?|lentilles? de)\b/, 74.41, 25.20],
  [/^(?:couvertures?|hamacs?|tapis de|sacs? de couchage|duvets?|tentes?|abri de toile|draps?|lingettes?|toiles?|chute de toile|carre de cuir|peau de|etoffes?)\b/, 98.96, 25.35],

  [/^(?:billets?|tickets?|bons? (?:pour|de)|coupons?|entrees? (?:au|pour)|passes? de|jetons?|laissez-passer|droits? d.etal|bons? d.achat)\b/, 1.78, 49.65],
  [/^(?:encres?|encriers?|plumes?|ecritoires?|tampons?|cire a cacheter|registre|tablettes? de cire|necessaire a empreintes)\b/, 26.38, 48.96],
  [/^(?:medailles?|distinctions?|decorations?|badges?|ecussons?|plaques? de recrue|insignes?|broches?|porte-bonheur|rubans? de v[œo]eux)\b/, 50.05, 49.41],
  [/^(?:des (?:de|du|des|en|a)|paire de des|jeux? de des|plateau du siege)\b/, 74.31, 49.36],
  [/^(?:sabliers?|chronometres?|montres?|pendules?|horloges?|reveils?|minuteurs?)\b/, 98.91, 49.16],

  [/^(?:moteurs?|engrenages?|mecanismes?|rouages?|pignons?|rat mecanique|dragon a tirer|plaquette de cuivre|machine|appareil|generateur|filtre de station|treuil|moulinet)\b/, 1.28, 72.97],
  [/^(?:radios?|antennes?|talkies?-walkies?|oreillettes?|balises?|relais|emetteurs?|recepteurs?|communicateurs?)\b/, 25.84, 72.78],
  [/^(?:bocal|bocaux|lucioles?|colonie de vers|œuf de mousse|oeuf de mousse|meduse de neon|insectes?|specimens?)\b/, 49.90, 73.02],
  [/^(?:pieges?|machoires?|cale de porte|coin de porte|nasse|filets?|leurres?)\b/, 74.16, 72.92],
  [/^(?:crocs?|dents?|defenses?|canines?|griffes?|cornes?|bois de cerf|mue de serpent)\b/, 99.41, 73.22],

  [/^(?:luths?|mandolines?|guitares?|violes?|vielles?|lyres?|flutes?|tambours?|instruments? de musique)\b/, 1.28, 97.18],
  [/^(?:jeux? de cartes|paquet de cartes|cartes de coupe|jeu des neuf|tarots?|cartes? a jouer)\b/, 25.54, 97.04],
  [/^(?:bobines?|echeveaux?|faisceau de soie|aiguilles? a coudre|alenes?|kit de couture|necessaire de couture|trousse de reprise|fil du raccommodeur)\b/, 50, 96.94],
  [/^(?:brassards?|bracelets?|manchettes?|protege(?:-| )(?:bras|poignet|tibia)|genouilleres?|gorgerins?|cuissardes?|harnais)\b/, 74.01, 97.23],
  [/^(?:frondes?|lance-pierres?|sangles?|fouets?|laisses?)\b/, 98.91, 96.39]
];

const sprite = (sheet, x, y) => `<span class="or-sprite ${sheet}" aria-hidden="true" style="--ix:${x}%;--iy:${y}%"></span>`;
const entries = (rows, sheet) => rows.map(([pattern, x, y]) => ({
  pattern, html: sprite(sheet, x, y)
}));
const gear = entries(supplies, "supply");
const props = entries(accessories, "accessory");
const byName = [...props, ...gear];

// Les articles des deux rayons ont parfois un nom de fantaisie.
// Un sous-type est plus précis que la famille, elle-même plus précise que le type.
const book = sprite("art-2", 75, 49.5);
const map = sprite("art-2", 100, 49.5);
const sword = sprite("art-1", 100, 25);
const dagger = sprite("art-0", 100, 0);
const shield = sprite("art-1", 25, 25);
const robe = sprite("art-0", 75, 0);
const shoes = sprite("art-0", 50, 0);
const chest = sprite("art-3", 0, 72.7);
const jewel = gear[7].html;
const tools = props[5].html;
const vial = gear[14].html;
const bySub = new Map([
  ["Dague", dagger], ["Dagues", sprite("art-3", 25, 72.7)], ["Épée", sword],
  ["Masse", sprite("art-1", 50, 25)], ["Rapière", sword], ["Chaîne", gear[6].html],
  ["Carte", map], ["Livre", book], ["Rangement", book], ["Presse", book],
  ["Potion", sprite("art-2", 25, 49.5)], ["Élixir", vial], ["Coffre", chest],
  ["Sac", gear[0].html], ["Armes", sword], ["Cheval", sprite("art-4", 25, 96.2)],
  ["Antidote", sprite("art-2", 50, 49.5)], ["Outil", tools], ["Rune", jewel],
  ["Flèche", props[6].html], ["Nourriture", gear[3].html], ["Identité", props[12].html],
  ["Distinction", props[12].html], ["Tissu", props[9].html], ["Tissu & Fibre", props[22].html],
  ["Pantalons", gear[11].html], ["Bois", props[9].html], ["Verre & Céramique", jewel],
  ["Bougie", gear[4].html], ["Encens", gear[4].html], ["Relique", jewel]
]);
const byCategory = new Map([
  ["Contondantes", sprite("art-1", 50, 25)], ["Duel", sword], ["Magiques", sprite("art-1", 75, 25)],
  ["Jet magique", props[21].html], ["Énergétiques", sprite("art-4", 75, 96.2)],
  ["Instruments", props[20].html], ["Exotiques", gear[6].html], ["Focus", jewel],
  ["Boucliers", shield], ["Bottes", shoes], ["Gants", gear[1].html],
  ["Couvre-chefs", robe], ["Capes", robe], ["Camouflage", robe], ["Robes", robe],
  ["Intermédiaire", sprite("art-1", 0, 25)], ["Naturelle", sprite("art-1", 0, 25)],
  ["Accessoires", gear[18].html], ["Médical", gear[2].html], ["Consommables", vial],
  ["Alimentation", gear[3].html], ["Hygiène", props[3].html], ["Graines", gear[17].html],
  ["Composants", props[3].html], ["Fragments", jewel], ["Matériaux", props[9].html],
  ["Électronique", gear[5].html], ["Programmes", gear[5].html], ["Récupération", props[15].html],
  ["Rituel", gear[4].html], ["Compagnon", props[23].html], ["Oracles", jewel],
  ["Pièges", props[18].html], ["Contenants", gear[0].html], ["Clés", gear[8].html],
  ["Construction", tools], ["Artisanat", tools], ["Bureau", props[11].html], ["Outils", tools],
  ["Spécimens", props[17].html], ["Science", gear[12].html], ["Butin", chest],
  ["Savoir", book], ["Grimoires", book], ["Abonnements", book], ["Plans", map],
  ["Documents", gear[20].html], ["Contrats", gear[20].html], ["Services", props[10].html],
  ["Valeurs", gear[22].html], ["Cadeaux", gear[18].html], ["Trophées", props[12].html],
  ["Meubles", chest], ["Divertissement", props[13].html], ["Munitions", props[6].html]
]);

/** Le nom est normalisé par nrm(). Les autres assortiments gardent leurs propres icônes de catégorie. */
export function supplyArt(name, entry) {
  const match = byName.find(({pattern}) => pattern.test(name));
  if (match) return match.html;
  if (!/^(EVL|MDV)-\d{3}$/.test(entry?.id)) return "";
  return bySub.get(entry.sub) || byCategory.get(entry.cat)
    || (entry.t === "armor" ? gear[11].html : entry.t === "weapon" ? sword : tools);
}

// Illustrations dédiées. Les coordonnées sont les décalages du fond en %.
// Le prix, le nom et le classement restent modifiables sans perdre le dessin.
export const illustrated = new Map();
function registerArt(sheet, cells) {
  for (const [id, x, y] of cells) illustrated.set(id, sprite(sheet, x, y));
}
registerArt("arsenal", [
  ["MDV-001", 0.29, 0.05], ["MDV-013", 33.68, -0.37], ["MDV-017", 66.8, -0.35], ["MDV-212", 100.82, -0.08],
  ["EVL-018", -0.03, 33.01], ["EVL-024", 33.36, 33.09], ["EVL-026", 67.12, 32.7], ["EVL-019", 100.08, 32.96],
  ["MDV-014", -0.03, 66.35], ["MDV-015", 33.2, 66.48], ["MDV-029", 66.48, 66.03], ["MDV-021", 100.03, 66.29],
  ["MDV-197", -0.03, 99.87], ["EVL-028", 32.83, 99.63], ["EVL-020", 65.84, 99.6], ["EVL-015", 100.19, 99.6]
]);
registerArt("remedes", [
  ["EVL-062", -0.8, 0.2], ["EVL-009", 33, 2], ["EVL-063", 66.5, 0.3], ["EVL-067", 101.2, 0.4],
  ["EVL-061", -0.1, 34.2], ["EVL-070", 35, 33.6], ["EVL-071", 67, 33.7], ["EVL-130", 99.75, 33.9],
  ["EVL-064", 0, 66.45], ["EVL-126", 33.65, 65.7], ["EVL-209", 66.65, 66.7], ["MDV-003", 99.8, 66.3],
  ["MDV-090", 0, 99.8], ["MDV-110", 33.65, 100], ["MDV-111", 65.6, 99.7], ["MDV-114", 99.6, 99.6]
]);
registerArt("protections", [
  ["EVL-043", 0.32, 0.32], ["EVL-044", 33.42, 0.26], ["EVL-054", 66.68, 0.21], ["EVL-052", 99.68, 0.21],
  ["EVL-037", 0.63, 32.63], ["EVL-040", 32.53, 32.95], ["EVL-042", 65.63, 33.11], ["EVL-039", 99.26, 33.11],
  ["MDV-002", 0.16, 65.21], ["MDV-056", 33.16, 65.58], ["MDV-006", 65.42, 65.58], ["MDV-042", 99.11, 65.58],
  ["MDV-183", 0.63, 99.26], ["MDV-055", 33.21, 97.89], ["MDV-053", 65.53, 98.95], ["MDV-208", 99.47, 99.26]
]);
