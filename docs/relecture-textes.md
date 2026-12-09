# Relecture des textes des 5 jeux (T-76)

Périmètre relu : `adventures/catalog/nuit-a-malbrume.json` (scènes, énigmes, fins, objets, personnages), `packages/games/loups/content/loups.json`, `packages/games/manoir/content/manoir.json`, `packages/games/imposteur/content/mots.json`, `packages/games/tournee/content/cartes.json` (311 cartes), `packages/ui-commun/src/jeux.js`, et les textes visibles des écrans `packages/client-phone/src/modules/*` et `packages/client-tv/src/modules/*`.

Règle appliquée : **vouvoiement de groupe** (narration, invites, choix, consignes adressées à tous, convention de `docs/design.md` §8) ; **tutoiement** pour un message adressé à un seul joueur (indice privé, action personnelle, carte qui désigne `{joueur1}`) et pour les répliques entre amis.

Les identifiants (clés JSON, `id`, `speaker`, `for`, `holderOf`, `item`, `condition`, noms de fichiers, `sousType`, `type`, `difficulte`, valeurs techniques) n'ont pas été modifiés.

## Corrections

| # | Fichier | Avant | Après | Catégorie |
|---|---|---|---|---|
| 1 | `adventures/catalog/nuit-a-malbrume.json` (scène `s21_route`) | « Personne. Vous marchez sur la route jusqu'au lever du jour. » | « Personne ne vient. Vous marchez sur la route jusqu'au lever du jour. » | grammaire (phrase elliptique ambiguë après « Il faut tenir ») |
| 2 | `packages/games/loups/content/loups.json` (rôle `cupidon`) | « vous compris si vous le voulez » | « vous y compris si vous le voulez » | orthographe / grammaire (locution « y compris ») |
| 3 | `packages/games/tournee/content/cartes.json` (`soft-jamais-14`) | « appelé un professeur "maman" ou "papa" » (guillemets droits) | « appelé un professeur « maman » ou « papa » » | orthographe (guillemets français, comme le reste du fichier) |
| 4 | `packages/games/tournee/content/cartes.json` (`delire-jamais-05`) | « poussé une porte où il était écrit "tirez" » (guillemets droits) | « poussé une porte où il était écrit « tirez » » | orthographe (guillemets français) |
| 5 | `packages/games/tournee/content/cartes.json` (`epice-vote-06`) | « … à son crush ? » | « … à la personne qui lui plaît ? » | terme anglais (« crush ») |

## Vérifications sans modification

- **Doublons de mots** (« le le », « de de », « vous vous »…) : aucun faux positif, « vous vous » est correct.
- **Accents manquants** (deja, apres, etre, tres, ecran, telephone, hote, fenetre…) : aucun dans les textes visibles ; les seules occurrences sont des identifiants de code (`send('PRET')`, `etape === 'apres'`).
- **Termes anglais dans les écrans** : recherche de Loading, Waiting, Ready, Start, Game, Lobby, Host, Join, Retry, Error, Back, Next, Skip, Pause, Resume, Score, Timer, Menu, Reset, Done, Close, Save, Cancel, Continue, Players, Connecting, Offline, Online, Oops, Welcome, Please, Sorry, Winner, Round, Turn, Hint, Replay, Restart, Quit, Login… Toutes les occurrences sont des noms de composants ou de variables, sauf une : « Mr. White », nom propre conservé.
- **Mots « vote », « pause », « menu »** : mots français identiques, conservés (« Vote enregistré », « Pause »).
- **Libellés de `ui-commun/src/jeux.js`** : pas d'erreur relevée ; « Mr. White » est un nom propre.
- **`mots.json`** : aucune faute relevée sur les 300 paires ; les emprunts (milkshake, roller, snowboard, ferry, week-end…) sont des mots courants en français et restent.

## Points laissés en l'état (choix assumés, à valider)

- **Tutoiement mixte dans Malbrume** : les messages privés (« Ton secret », « Tu repères… ») et les dialogues entre amis (« Tu le connais, ce type ? ») utilisent le tu, la narration le vous. Ce n'est pas une incohérence dans la règle ci-dessus, mais ce n'est pas un tutoiement constant au sens strict. Passer tout en vous ou tout en tu touche plusieurs dizaines de lignes : non fait, à trancher.
- **Une phrase de secret en vous** : `s25_piege`, secret de Malo « Ne l'affrontez jamais au corps-à-corps. » (conseil lu à voix haute à tout le groupe). Conservé.
- **Apostrophes** : Malbrume, loups, manoir et cartes utilisent l'apostrophe droite `'`, `ui-commun/src/jeux.js` et plusieurs écrans l'apostrophe courbe `’`. Ce n'est ni une faute ni une incohérence de sens ; uniformiser demande un remplacement global, non fait.
- **Tournée, cartes « je n'ai jamais »** : les cartes « Virus » et « défi » s'adressent à `{joueur1}` en tu, les consignes de vote au groupe en vous (« pointez »). Cohérent avec la règle ci-dessus.

## Vérification

Voir le compte rendu de la session pour la sortie de `npm test` et le diff des fichiers.
