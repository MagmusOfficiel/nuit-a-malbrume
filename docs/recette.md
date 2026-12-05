# Recette finale (T-14, 2026-12-04)

> **Deux documents, deux rôles.** Celui-ci est le **bilan** : ce qui est vérifié, ce qui ne l'est pas. Les essais à faire à la main sont dans le [**mode opératoire**](mode-operatoire-recette.md), à suivre étape par étape. Reporter ici les résultats obtenus.

**Verdict : T-14 clos avec des vérifications en attente.** Les parties automatisées passent. Les points non cochés demandent un navigateur, un appareil, GitHub ou de vrais joueurs.

**Dérogation (2026-12-04) :** l'utilisateur a accepté de clore T-14 sans que la checklist soit entièrement cochée. Les cases ouvertes sont marquées « **À vérifier par l'utilisateur** » : elles ne sont **pas** validées. Pas à pas : [`mode-operatoire-recette.md`](mode-operatoire-recette.md).

Une case cochée signifie « vérifié par un test ou une commande lancée ». Les tests utilisent le vrai serveur et le vrai catalogue ; les minuteurs du jeu sont simulés et l'aléa est fixé. La télé et les téléphones sont les vrais contrôleurs et écrans, rendus en HTML dans Node : **ce ne sont pas des navigateurs**.

Référence des preuves :
- **R** : `packages/client-tv/test/recette.test.js`
- **S** : `packages/server/test/malbrume-socket.test.js`
- **E** : `packages/engine/test/` (moteur)
- **P** : `packages/client-phone/test/`

## Recette réelle sur matériel (T-19, 2026-12-04) : non faite, close par dérogation

**Dérogation (2026-12-04) :** l'utilisateur a demandé la clôture de T-19 et signalera les erreurs ou problèmes rencontrés. La clôture ne vaut **pas** validation : le jeu n'a pas été éprouvé sur du matériel réel.

L'agent chargé du ticket n'a ni télé, ni téléphones, ni compte Render, et le dépôt n'avait pas d'adresse distante à ce moment (`git remote -v` était vide ; depuis, le remote `origin` est configuré). Aucun SDK Android n'a été trouvé à son emplacement par défaut. Edge est installé sur le poste, mais l'agent ne l'a pas piloté : aucun outil d'automatisation (Playwright, Puppeteer) n'a été trouvé dans `node_modules`. **Aucune case supplémentaire n'est cochée** et aucun bogue n'a été cherché en conditions réelles.

Seule vérification relancée : `npm test`, 321 réussis, 1 ignoré. Les essais se font avec [`mode-operatoire-recette.md`](mode-operatoire-recette.md).

Relance du 2026-12-04 (T-20) : `npm test`, 321 réussis, aucun ignoré. L'ancien test ignoré venait d'un fichier vide, supprimé (voir [`packages/engine/README.md`](../packages/engine/README.md#tests)).

Relance du 2026-12-04 (T-24) : `npm test`, 25 fichiers, 324 tests réussis, aucun ignoré.

## 1. Bug bloquant trouvé et corrigé

| | |
|---|---|
| Reproduction | Ouvrir la télé et attendre la connexion. |
| Attendu | Salle avec code et QR, puis la partie. |
| Observé | « Les écrans de jeu de la télé ne sont pas encore inclus. » Aucune partie possible. |
| Cause | Le ticket T-7 a été validé sans que les écrans soient livrés. |
| Correctif | `packages/client-tv/src/game/` et `GameRoot.jsx`. |
| Non-régression | R |

## 2. Les 7 fins, télé et téléphones

- [x] Personne ne reverra l'aube (`massacre`), 2 joueurs (R)
- [x] Le dernier témoin (`dernier-temoin`), 6 joueurs (R)
- [x] Le visage sous le masque (`visage-sous-le-masque`), 3 joueurs (R)
- [x] La route de brume (`route-de-brume`), 2 joueurs (R, S)
- [x] L'aube, tous ensemble (`aube-ensemble`), 6 joueurs (R, S)
- [x] Le Veilleur pris au piège (`veilleur-pris`), 4 joueurs (R)
- [x] L'aube grise (`aube-grise`), 5 joueurs (R)
- [x] Retour au salon après la fin (R)

## 3. Conformité au cahier des charges

La vérification porte sur les sections 1 et 2 telles que transmises au ticket (le texte s'arrête au début de « Jauge de Menace ») et sur `design.md` §9. Le fichier `cahier-des-charges-jeu-aventure.md` n'est pas dans le dépôt.

### Salle et joueurs
- [x] Code à 4 lettres sur la télé (R)
- [ ] **À vérifier par l'utilisateur.** QR code affiché et lisible par un téléphone (généré localement, jamais scanné)
- [x] 2 à 6 joueurs, 7e refusé (R, S)
- [x] Premier arrivé = hôte ; il choisit, lance, met en pause, passe (R, S)
- [x] Personnage au choix (R) ou au hasard (E)
- [x] Personnages sans joueur présents dans l'histoire (R, E)
- [x] Reconnexion d'un téléphone par jeton (R, S, P)
- [x] Reprise de la télé, et salle disparue oubliée (R, S)
- [x] Transmission du rôle d'hôte après 60 s (S)

### Votes
- [x] Minuteur de 2 min, ou propre à la scène (S, E)
- [x] Vote modifiable (S, P)
- [x] Clôture dès que tous les vivants ont voté (R, S)
- [x] Majorité (R)
- [x] Égalité tirée au sort, annoncée sur la télé (R, S)
- [x] Personne n'a voté : tirage (R, S)
- [ ] **À vérifier par l'utilisateur.** Animations de pièce et de roulette vérifiées à l'œil
- [x] La télé montre qui a voté, pas quoi ; répartition révélée ensuite (R, S)
- [x] Aucun choix ni bouton de vote sur la télé (R, S)
- [x] Choix réservé et décision solitaire (R, S)

### Énigmes et Menace
- [x] Indices communs sur la télé, indices privés sur un seul téléphone (S, P)
- [x] Réponse depuis un téléphone ; première bonne réponse (R, S)
- [x] Mauvaise réponse = Menace ; indice payant après 3 erreurs (E, P)
- [x] Temps limite et conséquence (R, E)
- [x] Menace de 0 à 100 et paliers (E)

### Pause et narration
- [x] Pause : temps gelé, reprise avec le temps restant (R, S)
- [x] Passage de narration par l'hôte (R, P)

### Anti-triche
- [x] Aucun secret ni indice privé reçu par un téléphone n'apparaît sur la télé (R, S)
- [x] Aucune réponse d'énigme à l'écran de la télé ni sur le réseau (R, S)

### Gratuité et déploiement
- [x] Aucun service payant, pas de Chromecast ; polices et QR locaux
- [x] `npm run build` des deux clients
- [x] `cap sync android` avec le nouveau build
- [x] `npm test` : 320 réussis, 1 ignoré
- [x] Serveur lancé (`PORT=10017 npm start`) puis `node scripts/check-health.js 10017` : `/health`, `/` et `/tv/` répondent 200, et `/tv/` sert la page du build TV réel
- [ ] **À vérifier par l'utilisateur.** `/tv/` ouvert dans un navigateur, scripts exécutés et partie jouée

## 4. Durée (objectif : 30 à 45 min)

- [ ] **À vérifier par l'utilisateur.** Durée non validée. Temps automatique mesuré (narration, révélations, morts, énigmes expirées), plus une hypothèse de réflexion de 1 à 2 min par vote et de 2 à 3 min par énigme.

| Fin | Votes | Énigmes | Automatique | Estimation |
|---|---|---|---|---|
| `massacre` | 11 | 3 | 9,9 min | 27 à 41 min |
| `dernier-temoin` | 7 | 2 | 13,9 min | 25 à 34 min |
| `visage-sous-le-masque` | 10 | 3 | 9,7 min | 26 à 39 min |
| `route-de-brume` | 8 | 2 | 7,4 min | 19 à 29 min |
| `aube-ensemble` | 8 | 2 | 8,3 min | 20 à 30 min |
| `veilleur-pris` | 9 | 3 | 7,7 min | 23 à 35 min |
| `aube-grise` | 8 | 2 | 11,5 min | 23 à 33 min |

Plusieurs chemins risquent de durer moins de 30 minutes, surtout si le groupe vote vite. Les estimations de `malbrume-fins.md` §5 sont plus optimistes. Il faut chronométrer une vraie partie avant de rallonger l'aventure.

## 5. Workflow APK

- [ ] **À vérifier par l'utilisateur.** Workflow jamais exécuté sur GitHub. Gradle n'a pas été lancé en local : le `java` du poste est en version 1.8.0_503, alors que le workflow demande le JDK 17.
- [ ] **À vérifier par l'utilisateur.** Avant de pousser : vérifier que `package-lock.json` et **tout** `packages/client-tv/android/` sont commités. Au début de ce ticket, ils n'étaient pas suivis par git (seuls `.gitattributes`, `app/build.gradle` et `AndroidManifest.xml` l'étaient pour `android/`). Sans eux, `npm ci` et Gradle échouent. Plusieurs fichiers modifiés (serveur, `client-phone/package.json`) n'étaient pas commités non plus.
- [ ] **À vérifier par l'utilisateur.** APK téléchargé depuis l'artefact, installé, et partie jouée à la télécommande.

## 6. Essais manuels à faire

Seul l'utilisateur a le matériel et les comptes nécessaires. Suivre le pas à pas : [`mode-operatoire-recette.md`](mode-operatoire-recette.md).

## 7. Écarts connus de la télé avec `design.md`

Les décors, les portraits et les images d'objets sont affichés quand le fichier existe dans `assets/images/` (aucun pour l'instant : le fond dégradé, les pastilles et une icône les remplacent). Non vérifié à l'écran.

Non réalisés : tintement de pièce, cliquetis de roulette, battement de cœur à Menace proche, grésillement de mauvaise réponse, carton titre de 2 s entre les scènes, grand œil des paliers (TV-12b, remplacé par un fond rouge dès 70), flash rouge à 100, secousses du décor des humeurs `tendu`, option « Animations réduites », panneaux illustrés de « Comment jouer ».

La télé joue les ambiances, les musiques et les effets de `assets/sounds/`. C'est vérifié par des tests avec un audio simulé seulement : **rien n'a été écouté** sur un navigateur ni sur une télé.

« Fermer la salle » déconnecte seulement la télé (le protocole n'a pas d'événement de fermeture) : les téléphones ne sont pas prévenus.
