# Recette des nouveautés v2 (T-37)

Date : 5 décembre 2026, Windows 11, **copie de travail** (avec des fichiers non commités, voir [`audit.md`](audit.md) §5, R-01 et R-02). Les défauts sont listés dans le même paragraphe.

Depuis T-43, l'aventure compte 53 scènes et 27 votes, et les durées ont changé : les chiffres ci-dessous datent de la recette. Les durées à jour sont dans [`malbrume-fins.md`](malbrume-fins.md) §5.

Les sorties ci-dessous sont recopiées de la console, sans les codes de couleur. Les coupes sont signalées par « (coupé) ».

## 1. Présence des fichiers

| Élément | Constat |
|---|---|
| Sons | 40 MP3 et `sounds.json` dans `assets/sounds/` ; correspondance vérifiée par `adventures/test/sons.test.js`. **MP3 non commités.** |
| `CREDITS.md` | Présent, à jour d'après le même test. **Non commité.** |
| `images/LISTE-IMAGES.md` | Présent ; les 39 décors, 7 fins, 6 portraits et 9 objets de l'aventure y figurent. |
| Images | **0 sur 61** dans `assets/images/`. |
| Aventure | 47 scènes, 21 votes (tous avec `context.tv` et `context.phone`), 6 énigmes. |
| Écrans télé | `client-tv/src/game/` (écrans, calques, médias) et `src/audio/`. |
| Écrans téléphone | `PersonalActions.jsx`, `Inventory.jsx`, `Audio.jsx`, `Tabs.jsx`. **Le branchement dans `Vote.jsx` n'est pas commité.** |

## 2. `npm test`

```
> nuit-a-malbrume@0.1.0 test
> vitest run

 RUN  v3.2.7

 ✓ packages/engine/test/puzzle.test.js (11 tests) 260ms
 ✓ adventures/test/regles-v2.test.js (98 tests) 471ms
 ✓ packages/client-phone/test/v2-server.test.js (1 test) 572ms
 ✓ packages/engine/test/edge-cases.test.js (29 tests) 346ms
 ✓ packages/client-tv/test/jeu-v2-serveur.test.js (1 test) 580ms
 ✓ packages/server/test/contexte-son.test.js (8 tests) 1104ms
 ✓ packages/server/test/personal-actions-socket.test.js (7 tests) 1123ms
 ✓ packages/server/test/items-socket.test.js (5 tests) 1233ms
 ✓ packages/server/test/gateway.test.js (23 tests) 1356ms
 ✓ packages/server/test/deploy.test.js (10 tests) 436ms
 ✓ packages/server/test/security.test.js (15 tests) 1667ms
 ✓ packages/engine/test/personal-actions.test.js (17 tests) 285ms
 ✓ packages/client-phone/test/game-flow.test.js (6 tests) 1623ms
 ✓ packages/engine/test/adventure.test.js (8 tests) 232ms
 ✓ adventures/test/schema-v2.test.js (16 tests) 306ms
 ✓ packages/server/test/malbrume-socket.test.js (16 tests) 2343ms
 ✓ adventures/test/nuit-a-malbrume.test.js (14 tests) 424ms
 ✓ packages/engine/test/flow.test.js (18 tests) 310ms
 ✓ adventures/test/impasses.test.js (7 tests) 271ms
 ✓ packages/engine/test/items.test.js (14 tests) 256ms
 ✓ packages/engine/test/menace.test.js (10 tests) 269ms
 ✓ packages/engine/test/vote.test.js (20 tests) 297ms
 ✓ packages/client-tv/test/connexion.test.js (9 tests) 34ms
 ✓ packages/server/test/rooms.test.js (21 tests) 333ms
 ✓ packages/client-tv/test/audio.test.js (14 tests) 49ms
 ✓ packages/client-tv/test/android.test.js (7 tests) 11ms
 ✓ packages/engine/test/lobby.test.js (12 tests) 294ms
 ✓ adventures/test/schema.test.js (27 tests) 236ms
 ✓ packages/engine/test/endings-v2.test.js (2 tests) 360ms
 ✓ packages/engine/test/smoke.test.js (2 tests) 3ms
 ✓ packages/engine/test/conditions.test.js (10 tests) 7ms
 ✓ adventures/test/sons.test.js (8 tests) 6317ms
 ✓ packages/server/test/recette-v2.test.js (1 test) 346ms
 ✓ packages/client-tv/test/recette.test.js (11 tests) 5184ms
 ✓ packages/client-tv/test/jeu-v2.test.jsx (11 tests) 138ms
 ✓ packages/engine/test/malbrume.test.js (8 tests) 7798ms
 ✓ packages/client-tv/test/ecrans.test.jsx (3 tests) 144ms
 ✓ packages/client-phone/test/screens.test.jsx (14 tests) 470ms
 ✓ packages/client-phone/test/v2.test.jsx (18 tests) 567ms
 ✓ packages/engine/test/endings.test.js (21 tests) 46452ms
 (détail des tests lents : coupé)

[durée] massacre : 15 votes, 4 énigmes, automatique 13.6 min, estimée 37 à 56 min
[durée] dernier-temoin : 10 votes, 3 énigmes, automatique 19.5 min, estimée 36 à 49 min
[durée] visage-sous-le-masque : 12 votes, 4 énigmes, automatique 12.2 min, estimée 32 à 48 min
[durée] route-de-brume : 12 votes, 3 énigmes, automatique 11.6 min, estimée 30 à 45 min
[durée] aube-ensemble : 12 votes, 3 énigmes, automatique 11.9 min, estimée 30 à 45 min
[durée] veilleur-pris : 11 votes, 4 énigmes, automatique 10.3 min, estimée 29 à 44 min
[durée] aube-grise : 11 votes, 3 énigmes, automatique 14.6 min, estimée 32 à 46 min

 Test Files  40 passed (40)
      Tests  553 passed (553)
   Start at  13:42:20
   Duration  47.84s
```

## 3. `npm run validate:adventures`

Le début des chemins est abrégé en `…`.

```
> nuit-a-malbrume@0.1.0 validate:adventures
> node adventures/scripts/validate.js

✓ …\adventures\catalog\nuit-a-malbrume.json
✓ …\adventures\examples\mini-aventure.json
✓ …\adventures\examples\mini.json
```

## 4. `npm run build` (les deux clients)

```
> @malbrume/client-phone@0.0.0 build
> vite build

vite v7.3.8 building client environment for production...
✓ 90 modules transformed.
dist/index.html                    0.80 kB │ gzip:  0.44 kB
 (polices : coupé)
dist/assets/index-lfJAsW91.css    65.37 kB │ gzip: 21.97 kB
dist/assets/index-DfbgjI0a.js    238.74 kB │ gzip: 75.55 kB
✓ built in 1.06s

> @malbrume/client-tv@0.0.0 build
> vite build

vite v7.3.8 building client environment for production...
✓ 138 modules transformed.
dist/index.html                    0.47 kB │ gzip:  0.31 kB
 (polices : coupé)
dist/assets/index-DKSN30Y_.css    41.58 kB │ gzip: 14.11 kB
dist/assets/web-BK4s-DYb.js        0.67 kB │ gzip:  0.33 kB
dist/assets/index-T0ObsxIY.js    262.41 kB │ gzip: 86.88 kB
✓ built in 844ms
```

## 5. `node scripts/check-health.js 3000`

Serveur lancé par `npm start` (port par défaut 3000, donc différent de 10000).

```
=== GET http://127.0.0.1:3000/health
HTTP 200 OK
content-type: application/json; charset=utf-8
content-length: 83
access-control-allow-origin: *

{"status":"ok","protocol":1,"uptimeSeconds":1,"adventures":1,"rooms":0,"players":0}

=== GET http://127.0.0.1:3000/
HTTP 200 OK
content-type: text/html; charset=UTF-8
content-length: 797

<!doctype html>
<html lang="fr">
 (en-tête : coupé)
    <title>Nuit à Malbrume · manette</title>
    <script type="module" crossorigin src="/assets/index-DfbgjI0a.js"></script>
    <link rel= [corps tronqué]

=== GET http://127.0.0.1:3000/tv/
HTTP 200 OK
content-type: text/html; charset=UTF-8
content-length: 467

<!doctype html>
<html lang="fr">
 (en-tête : coupé)
    <title>Nuit à Malbrume</title>
    <script type="module" crossorigin src="./assets/index-T0ObsxIY.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/index-DKSN30Y_.css">
  </head>
  <body class="mb-root">
    <div id="root"></div>
  </body>
</html>
```

## 6. Ce que vérifie `packages/server/test/recette-v2.test.js`

Une télé et 3 téléphones (Camille, Sacha, Théo), de la salle à une fin, sur la vraie aventure :

- contexte télé et téléphone à chaque vote ;
- aucun libellé de choix ou d'action reçu par un joueur ne contient son prénom ;
- actions personnelles jouées sans retarder la clôture ;
- inventaire et texte d'examen jamais reçus par la télé ni par les autres ;
- énigme de la radio résolue avec des indices répartis et le carnet montré ;
- repères audio et chemins d'image reçus par la télé.

Limites : un seul chemin est joué (les 7 fins sont couvertes par les autres tests) ; les chemins d'image sont vérifiés, pas les fichiers, qui n'existent pas encore.
