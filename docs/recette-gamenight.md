# Recette GameNight de bout en bout et audit des informations secrètes (T-57)

Date : 2026-12-09. Recette menée par Nora (QA et sécurité).

**Méthode.** Aucun navigateur n'est disponible dans l'environnement de recette. La partie enchaînée a donc été jouée par un **test d'intégration automatisé**, `packages/server/test/recette-gamenight.test.js`. Il lance le vrai serveur, le vrai catalogue et de vrais clients `socket.io-client` : 1 télé et 5 téléphones. Seuls les minuteurs sont simulés. Chaque charge utile reçue par chaque client est journalisée, puis inspectée.

**Ce que ce test ne couvre pas.** Il vérifie le protocole et les données échangées, pas le rendu des écrans React. Une partie manuelle sur une vraie télé et de vrais téléphones reste à faire (voir `docs/mode-operatoire-recette.md`).

## Critères de fin

| # | Critère | Statut | Preuve |
|---|---------|--------|--------|
| 1 | `npm test` au vert | **vérifié** | Après correction : **61 fichiers, 766 tests réussis**, 0 échec, en 112 s. Avant correction : 60 fichiers, 765 tests. |
| 2 | `npm run validate:adventures` au vert | **vérifié** | ✓ `nuit-a-malbrume.json`, ✓ `mini-aventure.json`, ✓ `mini.json` |
| 3 | Partie enchaînée dans la même salle : menu → aventure → menu → Imposteur → Loups → Tournée → Manoir | **vérifié (protocole)**, non vérifié à l'écran | Le test `recette-gamenight` passe. La salle garde le même code et les 5 mêmes joueurs du début à la fin, sans aucun `room:closed`. Après chaque jeu, `menu:return` renvoie à `lobby` avec `menu: true`. L'historique contient `aventure, imposteur, loups, tournee, manoir`. |
| 4 | Scores cumulés d'un jeu à l'autre | **vérifié** | À chaque `scores:update`, on vérifie que `totals` vaut le total précédent plus `gained`. Les scores de la salle sont aussi vérifiés dans le `room:state` du menu. À la fin, les scores égalent la somme de l'historique. |
| 5 | Aucun rôle, mot, carte ni solution reçu par la télé ou par les autres joueurs | **vérifié** | Aventure : chaque `secret:reveal` n'est reçu que par son joueur. Imposteur : aucun des deux mots n'arrive sur la télé, et l'imposteur ne reçoit pas le mot des civils avant la révélation. Loups : sur la télé, `roles` vaut null et le rôle de chaque joueur vivant aussi, avant la fin. Les joueurs vivants qui ne sont pas loups ne reçoivent ni `roles` ni `meute`. Manoir : sur la télé, `solution` vaut null avant la fin, et aucune clé `main` ou `mains` n'arrive. Chaque téléphone ne reçoit que sa propre main. Dans tous les jeux, la télé ne reçoit aucun `game:private` et aucun événement privé ne part hors d'un salon `player:`. |
| 6 | Timing de nuit des Loups constant | **vérifié après correction** | **Anomalie A1 trouvée puis corrigée** (voir plus bas). Le test vérifie maintenant qu'une action de nuit ne produit **aucune** émission vers la salle. Il vérifie aussi que chaque étape de nuit n'a qu'une échéance, la même pour tous les téléphones. La suite `loups-socket` vérifie déjà le pas fixe de 15 s entre les étapes. |
| 7 | Reconnexion pendant chaque jeu | **vérifié** | Un téléphone reprend la partie sur un nouveau socket avec son jeton, et l'ancien socket reçoit `session:replaced`. Aventure : la reprise se fait pendant un vote, avec la scène et le vote. Imposteur : pendant la découverte, le joueur retrouve son mot. Loups : le loup reprend en pleine nuit, retrouve son rôle et son action, puis vote depuis le nouveau socket. Tournée : la reprise se fait pendant un vote, avec `myChoice: null`. Manoir : le joueur retrouve sa main, puis accuse depuis le nouveau socket. |
| 8 | Nom GameNight et adresse https://game-night-qnj2.onrender.com | **vérifié** | `render.yaml` : `name: game-night`. Manifest : `"name": "GameNight"`. `capacitor.config.json` : `appName: GameNight`, `allowNavigation` contient `game-night-qnj2.onrender.com`. `strings.xml` : `app_name` et `title_activity_main` valent GameNight. Workflow APK : `VITE_SERVER_URL` vaut `https://game-night-qnj2.onrender.com` par défaut, et l'artefact s'appelle `GameNight`. Les titres HTML de la télé et du téléphone sont GameNight. L'ancienne adresse Render (celle d'avant le renommage) n'apparaît nulle part : `deploy.test.js` le garantit. |
| 9 | Tous les fichiers commités (`git status`) | **non vérifié : écart** | Voir l'anomalie A2. |

## Anomalies

### A1 : signal de timing pendant la nuit des Loups (sécurité, majeure, **corrigée**)

- **Constat.** Toute action de jeu réussie produisait un `game:state` diffusé à toute la salle (`RoomManager.runModule` → `moduleViews`), même quand la vue publique ne changeait pas. Pendant la nuit, au moment où la voyante, les loups ou la sorcière agissent, la télé et **tous les téléphones** recevaient donc un message au contenu identique.
- **Ce qu'un tricheur pouvait en tirer.** Avec les outils de développement du navigateur, il pouvait savoir quand un rôle agit, et donc si la voyante ou la sorcière est encore active. Le même défaut existait dans les autres jeux pour toute action secrète.
- **Reproduction.** Sans la correction, le test `recette-gamenight` échoue : `émission publique déclenchée par une action de nuit: expected 1 to be +0`.
- **Correction** (`packages/server/src/rooms.js`, `moduleViews`). La vue publique est mise en cache, comme les vues privées l'étaient déjà. `game:state` n'est réémis que si la vue a changé. `session:sync` envoie toujours la vue complète à la reprise. Toute la suite reste au vert.

### A2 : fichiers non commités (bloquant pour la livraison)

`git status` au début de la recette :
- **Modifiés :** `CREDITS.md`, `docs/deploiement.md`, `docs/mode-operatoire-recette.md`, les 10 `splash.png` et `drawable-xhdpi/banner.png` de l'appli Android.
- **Non suivis :** `assets/sounds/amb_fete_rue.mp3`, `assets/sounds/amb_nuit_campagne.mp3`, `assets/sounds/sfx_de_lance.mp3`. Ils sont pourtant déjà cités dans `sounds.json` et `schema.json`, qui sont commités.
- **Ajoutés par ce ticket :** `packages/server/src/rooms.js`, `packages/server/test/recette-gamenight.test.js` et ce rapport.

Tant que ces fichiers ne sont pas commités, l'APK construit par la CI et le déploiement Render ne contiennent ni les trois sons ni les nouvelles images. Le commit revient à la plateforme.

### A3 : capacité de la salle limitée à 6 joueurs (fonctionnelle, majeure)

`roomCapacity` (`packages/engine/src/engine.js:1053`) plafonne toute salle à `RULES.MAX_PLAYERS = 6`. Or le menu annonce Loups de 5 à 12 joueurs, Imposteur de 3 à 15 et Tournée de 2 à 12. Un 7e joueur reçoit `ROOM_FULL`. Le menu promet donc plus que ce que la salle accepte. Correction à prévoir : rendre la capacité configurable par module (piège déjà relevé dans la mémoire du projet).

### A4 : identifiants techniques encore « malbrume » (mineure)

- `appId` et `package_name` valent `fr.malbrume.tv`. Les changer créerait une autre application : l'appli installée ne serait pas mise à jour. À conserver de façon délibérée, ou à décider avant la première publication.
- Le nom du package racine et les espaces de travail s'appellent `@malbrume/*`. Ils sont internes et invisibles pour les joueurs.
- `docs/design/maquettes-tv.html:307` affiche `malbrume.onrender.com`. Les tests `deploy.test.js` et `gateway.test.js` utilisent `https://malbrume.onrender.com` comme adresse fictive de test, sans effet en production.

### A5 : recette visuelle non faite (limite)

Les écrans réels (télé et téléphones) n'ont pas été vus. Le test couvre le protocole Socket.IO, pas le rendu React. Une partie manuelle avec une télé et 5 onglets reste nécessaire.

## Comment rejouer

```
npm test -- recette-gamenight
npm test
npm run validate:adventures
```
