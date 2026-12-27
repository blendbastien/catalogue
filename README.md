# Boutique du Système · Manhwa 5.0.0

Pour Foundry VTT 13 et Manhwa Sheet. [Manifeste Forge](https://github.com/blendbastien/catalogue/releases/latest/download/module.json) · [Archive 5.0.0](https://github.com/blendbastien/catalogue/releases/download/v5.0.0/last-horizon-catalogue.zip) · [Notes de version](https://github.com/blendbastien/catalogue/releases/tag/v5.0.0)

## Ouvrir la boutique

Sélectionnez **Boutique** dans les contrôles de scène. Les nouvelles boutiques proposent deux rayons. Le menu ☰ en haut à droite permet aussi de changer de personnage et de consulter le catalogue selon les permissions.

| Rayon | Rang F | Rang E | Rang D | Prix | Exemples |
| --- | ---: | ---: | ---: | --- | --- |
| Éveil | 173 | 32 | 11 | 2 à 298 G | Dague de givre du chasseur, boussole de faille, bento de la garde de nuit |
| Médiéval | 173 | 29 | 14 | 2 à 264 G | Épée de fer, rondache du guet, carte des sept gués |

Les deux rayons comptent chacun 216 articles. Les paliers par défaut en révèlent 173 dès le niveau Novice et la totalité au niveau Apprenti. Les 432 descriptions proposent des usages en jeu. Le MJ arbitre leurs effets narratifs. Les prix, les quantités et les capacités des sacs sont transmis à la fiche. Les illustrations sont partagées par famille d’objets.

**Mise à jour d’un monde existant** — Sauvegardez le monde avant la mise à jour. L’identifiant `last-horizon-catalogue` est conservé. Si la boutique est déjà enregistrée, le MJ peut ouvrir **☰ → Ajouter un assortiment**, puis choisir **Éveil** ou **Médiéval**. Chaque ajout conserve les offres en place, ignore les références retirées du catalogue et évite les doublons. Un rayon déjà installé ne sera pas rempli à nouveau si vous en retirez des articles. Une nouvelle boutique utilise les deux rayons par défaut. Aucun import en masse dans les objets du monde.

## Acheter

1. Recherchez un article par nom, description, catégorie ou monde. Le filtre permet de limiter les résultats au budget du personnage. Les flèches du clavier déplacent la sélection dans la grille.
2. Sélectionnez une carte pour examiner l’objet et ajuster la quantité. **Détails** ouvre sa fiche complète. Sur écran étroit, le panneau se superpose à la grille.
3. Choisissez **Acheter** pour la sélection ou **Au panier** pour regrouper des achats dans plusieurs rayons. Le changement de personnage vide le panier.

Un MJ doit être connecté. La compétence demandée par défaut est **Accès à la Boutique**. Le MJ peut modifier ou vider ce champ dans les réglages du module. Les prix, stocks, droits et limites sont vérifiés sur le poste du MJ avant la livraison. Le catalogue complet reste une vue de consultation pour les joueurs.

## Gérer les offres

- **Nouvel objet** crée un article et peut ouvrir son modèle dans **Objets → Boutique**.
- **Lier un objet** ou un glisser-déposer permet de proposer un objet du monde ou du compendium. Le joueur reçoit son propre exemplaire.
- **Offre** règle le prix local des objets liés, les remises, le stock et les limites. Les assortiments de départ ont un stock illimité tant que le MJ ne fixe pas de quantité.
- **Modifier le rayon** règle le public, la visibilité et les promotions. **Gestion** ouvre les outils du MJ, dont le journal des achats.
- **☰ → Composer** permet de répartir les articles dans les rayons. **Actualiser les liens** relit les modèles.
- La commande **Créer dans Objets** conserve la clé de l’offre. Les anciens achats et les exemplaires détenus par les personnages restent indépendants des modèles.

Pour revenir à la version précédente, réinstallez le [manifeste 4.1.0](https://github.com/blendbastien/catalogue/releases/download/v4.1.0/module.json) et restaurez la sauvegarde préalable. La version 4.1.0 ne connaît pas les identifiants des nouveaux assortiments.

## Vérifications

Les tests du dépôt simulent les services Foundry dans Chromium avec le catalogue du module. Ils couvrent les achats, les retours arrière, les sources Foundry, les filtres, les contrôles d’accès, les deux assortiments et les dimensions de fenêtre. La validation en partie multijoueur sur Forge reste distincte.

Avec Python 3.10+ et Playwright pour Python, depuis la racine du dépôt, lancez les tests avec les commandes suivantes.

```sh
python -m playwright install chromium
for test in tests/test-*.py; do python "$test" || exit 1; done
```

Pour une installation locale de Chromium, définissez `CHROMIUM_PATH`. Pour tester une archive extraite, indiquez le dossier du manifeste dans `BOUTIQUE_ROOT`.

Le fichier `data/catalogue.json` contient les 15 071 anciennes références. `scripts/collections.js` ajoute les articles de `scripts/eveil.js` et `scripts/medieval.js` avant d’appliquer les modifications du monde. Conservez les identifiants des articles lors des éditions pour préserver les liens, l’historique et les exemplaires possédés.
