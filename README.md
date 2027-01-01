# Boutique du Système · Manhwa 5.3.0

Pour Foundry VTT 13 et Manhwa Sheet. [Manifeste Forge](https://github.com/blendbastien/catalogue/releases/latest/download/module.json) · [Archive 5.3.0](https://github.com/blendbastien/catalogue/releases/download/v5.3.0/last-horizon-catalogue.zip) · [Notes de version](https://github.com/blendbastien/catalogue/releases/tag/v5.3.0)

## Fiche RPG des objets

Avec **Fiche Manhwa 1.84.0**, ouvrir un objet affiche sa fiche RPG. La Boutique fournit la même illustration et le même profil que son inventaire, directement dans la fenêtre de l’objet. **Modifier** et le crayon ouvrent le formulaire selon vos droits. Le menu contextuel propose **Modifier l’objet** aux personnes autorisées. Les anciennes fiches gardent leur accès **Voir la fiche RPG**.

## Ouvrir la boutique

Dans **Objets**, le bouton **Boutique** ouvre la vitrine au premier plan, y compris dans un répertoire détaché. La version 5.2.1 rétablit le clic après la reconstruction de l’en-tête et supprime les boutons en double. Les changements de droits prennent effet sans réinitialiser la recherche.

Le MJ peut choisir **Onglet Objets** ou **Journal et Objets** dans **Boutons dans la barre latérale**. La mise à jour conserve le réglage existant.

Appuyez sur **Maj+B** ou cliquez sur **Boutique** dans les contrôles de pions. Ce raccourci est modifiable dans Foundry. Un joueur qui possède plusieurs personnages peut changer de fiche dans le menu ☰.

1. En haut, choisissez **Éveil** (portail bleu) ou **Médiéval** (château doré). Un losange lumineux indique le rayon actif.
2. Choisissez le type à gauche à l’aide des icônes colorées. Sur une fenêtre étroite, le sélecteur se trouve sous la recherche. Les nombres correspondent aux offres que le personnage peut voir.
3. Parcourez les groupes ou choisissez directement un sous-type. Par exemple, **Éveil → Exploration → Sacs** donne accès aux sacs de collecte. **Médiéval → Armes → Lames** donne accès aux épées et aux couteaux.
4. La recherche couvre tous les rayons accessibles. Le menu de tri propose également le prix, le nom, le rang, le monde et l’époque.
5. Ouvrez **Filtres** et sélectionnez un ou plusieurs rangs. Les lettres reprennent leur couleur historique de F à SSS ou la couleur configurée par le MJ. Les rangs cochés ont un fond plein et un trait sous la lettre.

![Vue joueur des armes de l’Éveil dans la boutique](https://raw.githubusercontent.com/blendbastien/catalogue/v5.3.0/docs/boutique.webp)

## Voir la boutique comme un joueur

Les joueurs arrivent directement dans la boutique sans commandes d’édition. Le sélecteur de vue en haut à droite est réservé au MJ.

- **Vue joueur** affiche les offres publiques du premier niveau, sans personnage. Les achats sont désactivés.
- **Choisir un personnage** dans la liste affiche les offres, l’or et l’inventaire accessibles à ce personnage. Ses restrictions s’appliquent. Un achat confirmé par le MJ est réel et modifie sa fiche.
- **Vue MJ** rétablit les commandes de gestion, les menus contextuels et le glisser-déposer. Changer de vue vide le panier en cours.

## Les assortiments

Chaque rayon contient dix types d’objets. Les armes et armures côtoient les soins, les vivres, l’exploration, l’artisanat, la magie, les savoirs, le quotidien et les compagnons. Les types absents sont masqués.

| Rayon | Rang F | Rang E | Rang D | Prix | Exemples |
| --- | ---: | ---: | ---: | --- | --- |
| Éveil | 173 | 32 | 11 | 2 à 298 G | Dague de givre du chasseur, boussole de faille, bento de la garde de nuit |
| Médiéval | 173 | 29 | 14 | 2 à 264 G | Épée de fer, rondache du guet, carte des sept gués |

Les deux rayons comptent chacun 216 articles. Les paliers par défaut en révèlent 173 dès le niveau Novice et la totalité au niveau Apprenti. Les 432 descriptions proposent des usages en jeu. Le MJ arbitre leurs effets narratifs. Les prix, les quantités et les capacités des sacs sont transmis à la fiche. Les armes, les protections et les soins disposent de 48 illustrations. Certains articles d’une même famille partagent encore un dessin.

**Mise à jour d’un monde existant** — Sauvegardez le monde avant la mise à jour. L’identifiant `last-horizon-catalogue` est conservé. Si la boutique est déjà enregistrée, le MJ peut ouvrir **☰ → Ajouter un assortiment**, puis choisir **Éveil** ou **Médiéval**. Chaque ajout conserve les offres en place, ignore les références retirées et évite les doublons. Un rayon déjà installé ne sera pas rempli à nouveau si vous en retirez des articles. Une nouvelle boutique utilise les deux rayons par défaut. Aucun import en masse dans les objets du monde.

## Acheter

1. Recherchez un article par nom, description, catégorie ou monde. Le filtre permet de limiter les résultats au budget du personnage. Les flèches du clavier déplacent la sélection dans la grille.
2. Sélectionnez une carte pour examiner l’objet et ajuster la quantité. **Détails** ouvre sa fiche complète. Sur écran étroit, le panneau se superpose à la grille.
3. Choisissez **Acheter** pour la sélection ou **Au panier** pour regrouper des achats dans plusieurs rayons. Le changement de personnage vide le panier.

Un MJ doit être connecté. La compétence demandée par défaut est **Accès à la Boutique**. Le MJ peut modifier ou vider ce champ dans les réglages du module. Les prix, stocks, droits et limites sont vérifiés sur le poste du MJ avant la livraison.

## Gérer les offres

- **Nouvel objet** crée un article et peut ouvrir son modèle dans **Objets → Boutique**.
- **Lier un objet** ou un glisser-déposer permet de proposer un objet du monde ou du compendium. Le joueur reçoit son propre exemplaire.
- **Offre** règle le prix local des objets liés, les remises, le stock et les limites. Les assortiments de départ ont un stock illimité tant que le MJ ne fixe pas de quantité.
- **Modifier le rayon** règle le public, la visibilité et les promotions. **Gestion** ouvre les outils du MJ, dont le journal des achats.
- Dans **Gestion**, filtrez le stock par rayon, type d’objet ou état de l’offre. **Modèles** permet de remettre en vente les articles disponibles des deux assortiments et ceux créés par le MJ.
- Utilisez **Détails → Déplacer** ou faites glisser une carte sur un autre onglet de rayon. L’offre conserve sa clé, son stock et ses limites. Le menu ☰ permet de réapprovisionner et de réordonner les rayons. **Actualiser les liens** relit les modèles.
- La commande **Créer dans Objets** conserve la clé de l’offre. Les anciens achats et les exemplaires détenus par les personnages restent indépendants des modèles.

Les écrans Catalogue et Composer ont été retirés. Les anciens raccourcis du catalogue mènent à la boutique. Les offres déjà enregistrées sont classées automatiquement à l’affichage. Les références utilisées par d’autres modules restent disponibles via l’API.

Pour revenir à la version précédente, réinstallez le [manifeste 5.1.0](https://github.com/blendbastien/catalogue/releases/download/v5.1.0/module.json) et restaurez la sauvegarde préalable.

## Vérifications

Les tests du dépôt simulent les services Foundry dans Chromium avec les objets du module. Ils couvrent les achats, les retours arrière, les sources Foundry, les filtres, les contrôles d’accès, la vue joueur avec et sans personnage, les couleurs des rangs, les deux assortiments et les dimensions de fenêtre. La validation en partie multijoueur sur Forge reste distincte.

Avec Python 3.10+ et Playwright pour Python, depuis la racine du dépôt, lancez les tests avec les commandes suivantes.

```sh
python -m playwright install chromium
for test in tests/test-*.py; do python "$test" || exit 1; done
```

Pour une installation locale de Chromium, définissez `CHROMIUM_PATH`. Pour tester une archive extraite, indiquez le dossier du manifeste dans `BOUTIQUE_ROOT`.

Le fichier `data/catalogue.json` contient les 15 071 anciennes références. `scripts/collections.js` ajoute les articles de `scripts/eveil.js` et `scripts/medieval.js` avant d’appliquer les modifications du monde. Conservez les identifiants des articles lors des éditions pour préserver les liens, l’historique et les exemplaires possédés.
