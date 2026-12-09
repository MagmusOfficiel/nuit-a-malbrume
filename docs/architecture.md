# Architecture de « Nuit à Malbrume »

Ce document est le contrat commun de l'équipe. Il va avec :

- [`protocol.md`](protocol.md) : les événements Socket.IO ;
- [`../adventures/schema.json`](../adventures/schema.json) : le format des aventures ;
- [`../packages/engine/src/phases.js`](../packages/engine/src/phases.js) : les phases et transitions autorisées ;
- [`../packages/engine/src/constants.js`](../packages/engine/src/constants.js) : les valeurs par défaut des règles et des cadences.

En cas d'écart entre ce document et ces fichiers de code, le code fait foi et le document doit être corrigé.

## 1. Vue d'ensemble

La télé affiche l'aventure, les téléphones servent de manettes, un seul serveur Node.js fait autorité sur l'état de chaque salle. Les clients n'appliquent aucune règle : ils affichent ce qu'ils reçoivent et envoient des intentions.

```mermaid
flowchart LR
  TV["client-tv<br/>React + Vite<br/>(APK Android TV via Capacitor)"]
  P["client-phone<br/>React + Vite<br/>(navigateur, 2 à 6)"]
  S["server<br/>Express + Socket.IO"]
  E["engine<br/>fonctions pures"]
  A[("adventures<br/>JSON + schéma")]

  TV <-->|Socket.IO| S
  P <-->|Socket.IO| S
  S -->|"action + état"| E
  E -->|"nouvel état + messages"| S
  A -->|"chargées et validées au démarrage"| S
  S -->|"aventure passée en paramètre"| E
```

## 2. Modules et responsabilités

| Module | Dossier | Fait | Ne fait pas |
|---|---|---|---|
| **engine** | `packages/engine` | Machine à états, joueurs et personnages, votes, tirages, conditions, effets, Menace, énigmes, morts, fins. Produit les messages à envoyer. | Aucune entrée/sortie, aucun `setTimeout`, aucun socket, aucun `Date.now()` ni `Math.random()` direct. **Aucune logique d'histoire** : pas un identifiant de scène, de personnage ou de fin dans le code. |
| **server** | `packages/server` | HTTP Express (fichiers statiques des deux clients, santé), Socket.IO, codes de salle, jetons, connexions et reconnexions, minuteurs réels, routage des messages, chargement du catalogue. | Aucune règle de jeu : il traduit les événements en actions du moteur. |
| **client-tv** | `packages/client-tv` | Salle (code + QR), narration, contexte du vote, décors, sons (ambiance, effets, musique de Menace), pastilles de vote, révélation, pièce ou roulette, énigme, objets montrés, annonces d'actions personnelles, Menace, minuteurs, mort, fin, pause. | **Jamais de boutons de choix.** Aucun indice privé, secret, variante, action personnelle ni inventaire (sauf repli `tv` et objets montrés). Aucune règle. |
| **client-phone** | `packages/client-phone` | Rejoindre, choisir un personnage, voter (avec ses variantes), actions personnelles, inventaire (examiner, montrer), saisir les réponses, demander l'indice, lire ses informations secrètes, commandes de l'hôte (dont volume et coupure du son de la télé). | Ne reçoit ni les réponses d'énigme ni les scènes futures. Ne joue aucun son. Aucune règle. |
| **adventures** | `adventures` | Aventures JSON, JSON Schema, validation, chargement (`loadCatalog`, `summarizeAdventure`). | Aucun code propre à une aventure. |
| **assets** | `assets` | Images et sons, au même endroit pour la télé, l'APK et le téléphone (§17, §18). | Aucun code. |

Dépendances autorisées : `server` → `engine`, `adventures`. Les clients peuvent importer uniquement `constants.js` et `phases.js` du moteur (code sans dépendance Node). `engine` ne dépend d'aucun autre paquet.

### 2.1 Contrat moteur ↔ serveur

Le moteur est un réducteur. C'est l'interface que le ticket « moteur » doit exposer et que le ticket « serveur » consomme :

```js
// packages/engine/src/index.js
createRoomState({ code })              // -> state (phase 'lobby')
applyAction(state, action, env)        // -> { state, messages, error }
buildSync(state, viewer, env)          // -> charge utile de session:sync
// viewer = { role: 'tv' } ou { role: 'player', playerId }
// env = { catalog, random }   catalog : Map id -> aventure ; random : () => nombre dans [0, 1[
```

- `applyAction` ne modifie pas l'état reçu. En cas de refus, `state` est inchangé, `messages` est vide et `error` vaut `{ code, message }`.
- `action` = `{ type, now, playerId?, ...données }`. `now` (millisecondes) est fourni par le serveur.
- `messages` = liste ordonnée de `{ to, event, payload }` avec `to` = `'room'`, `'tv'` ou `{ playerId }`. Les noms et charges utiles sont ceux de [`protocol.md`](protocol.md).
- `state.timer` = `{ id, durationMs }` ou `null`. Quand `id` change, le serveur annule son ancien minuteur et en programme un nouveau ; à l'échéance il envoie `{ type: 'TIMEOUT', timerId }`. Un `timerId` périmé est ignoré. La pause met `state.timer` à `null` et mémorise le temps restant.
- `state` reste sérialisable en JSON (pas de `Map`, de `Set` ni de fonction).

| `action.type` | Origine | Données |
|---|---|---|
| `PLAYER_JOIN` | `player:join` | `playerId`, `name` |
| `PLAYER_LEAVE` | `player:leave` | `playerId` |
| `PLAYER_CONNECTION` | connexion ou coupure d'un socket | `playerId`, `connected` |
| `PLAYER_AWAY` | coupure depuis `ROOM.DISCONNECT_GRACE_MS` | `playerId` |
| `HOST_TIMEOUT` | hôte coupé depuis `ROOM.HOST_TRANSFER_MS` | `playerId` |
| `OPEN_ADVENTURES`, `BACK` | `host:openAdventures`, `host:back` | `playerId` |
| `SELECT_ADVENTURE` | `adventure:select` | `playerId`, `adventureId` |
| `SET_ASSIGN_MODE` | `character:mode` | `playerId`, `mode` |
| `CHOOSE_CHARACTER` | `character:choose` | `playerId`, `characterId` |
| `START`, `SKIP`, `PAUSE`, `RESUME`, `RESTART` | `game:start`, `game:skip`, `game:pause`, `game:resume`, `game:restart` | `playerId`, `stepId` (pour `SKIP`) |
| `VOTE` | `vote:cast` | `playerId`, `voteId`, `choiceId` |
| `ANSWER` | `puzzle:answer` | `playerId`, `puzzleId`, `answer` |
| `HINT` | `puzzle:requestHint` | `playerId`, `puzzleId` |
| `TIMEOUT` | minuteur du serveur | `timerId` |
| `PERSONAL_ACTION` (v2) | `action:perform` | `playerId`, `voteId`, `actionId` |
| `ITEM_EXAMINE` (v2) | `item:examine` | `playerId`, `itemId` |
| `ITEM_SHOW` (v2) | `item:show` | `playerId`, `itemId` |
| `SOUND_SETTINGS` (v2) | `audio:set` | `playerId`, `volume?`, `muted?` |

### 2.2 Contenu minimal de l'état

`code`, `phase`, `resumePhase`, `stepId` (incrémenté à chaque nouvelle étape), `players[]` (`id`, `name`, `characterId`, `connected`, `away`, `isHost`, `joinOrder`), `adventureId`, `assignMode`, `characters{ id: { alive, wounded } }`, `flags`, `counters`, `menace`, `firedThresholds[]`, `sceneId`, `queue[]` (étapes restant à jouer : lignes, morts, suite), `vote` (dont `actions{ playerId: actionId }` et `pendingKills[]`, v2), `puzzle`, `secrets{ playerId: [] }`, `actionResults{ playerId: [] }` (v2), `items{ itemId: { holder, shown, examinedBy[] } }` (v2), `audio{ volume, muted }` et `ambience` (v2), `deaths[]`, `endingId`, `timer`.

## 3. Flux entre télé, serveur et téléphones

```mermaid
sequenceDiagram
  participant TV as Télé
  participant S as Serveur + moteur
  participant H as Téléphone hôte
  participant J as Autres téléphones

  TV->>S: tv:create
  S-->>TV: code, jeton, adresse (affichée en QR)
  H->>S: player:join
  J->>S: player:join
  S-->>TV: room:state
  H->>S: host:openAdventures puis adventure:select
  J->>S: character:choose
  H->>S: game:start
  S-->>TV: scene:state, narration:line
  S-->>J: secret:reveal (joueur ciblé seulement)
  S-->>TV: vote:open (sans les choix)
  S-->>H: vote:open (avec ses choix)
  S-->>J: vote:open (avec leurs choix)
  H->>S: vote:cast
  J->>S: vote:cast
  S-->>TV: vote:progress (qui a voté)
  S-->>TV: vote:closed puis vote:result
  S-->>TV: puzzle:open
  S-->>J: puzzle:private (joueur ciblé seulement)
  J->>S: puzzle:answer
  S-->>TV: puzzle:closed
  S-->>TV: ending:show
```

Principes :

1. **Serveur autoritaire.** Phase, minuteurs, tirages et résultats sont décidés côté serveur.
2. **Cadence côté serveur.** La narration avance avec `lineDurationMs()` ; la télé n'a pas à annoncer la fin d'une animation.
3. **Confidentialité par l'envoi.** Une information privée n'est jamais envoyée à qui ne doit pas la voir ; on ne se contente pas de la masquer à l'écran.
4. **Reprise par instantané.** Après une coupure, `session:sync` redonne tout l'écran courant.

## 4. Machine à états

Les noms sont les valeurs de `PHASES`.

| Phase | Valeur | Écran télé | Écran téléphone |
|---|---|---|---|
| Lobby | `lobby` | Code, QR, joueurs | Salle d'attente ; bouton hôte |
| Choix de l'aventure | `adventureSelect` | Liste des aventures | L'hôte choisit |
| Attribution des personnages | `characterAssign` | Personnages et joueurs | Choix du personnage ; l'hôte lance |
| Narration | `narration` | Décor, texte, dialogues | « Regardez la télé » ; secrets ; commandes hôte |
| Vote | `vote` | Question, contexte (v2), minuteur, pastilles, annonces d'actions personnelles (v2) | Contexte court, boutons de choix (avec variantes), actions personnelles (v2) |
| Révélation | `reveal` | Répartition, pièce ou roulette | Résultat |
| Énigme | `puzzle` | Énoncé, indices communs, minuteur, Menace | Indices privés, saisie, indice payant |
| Mort | `death` | Annonce de la mort | Annonce ; le joueur mort devient spectateur |
| Fin | `ending` | Fin, survivants, récapitulatif | Récapitulatif ; l'hôte relance |
| Pause | `paused` | Écran de pause | Écran de pause ; l'hôte reprend |

```mermaid
stateDiagram-v2
  [*] --> lobby
  lobby --> adventureSelect : l'hôte ouvre le catalogue
  adventureSelect --> lobby : retour
  adventureSelect --> characterAssign : aventure choisie
  characterAssign --> adventureSelect : retour
  characterAssign --> narration : lancement
  characterAssign --> vote : lancement
  characterAssign --> puzzle : lancement
  characterAssign --> death : lancement

  narration --> narration : scène suivante
  narration --> vote
  narration --> puzzle
  narration --> death
  vote --> reveal : tous ont voté ou temps écoulé
  reveal --> narration
  reveal --> vote
  reveal --> puzzle
  reveal --> death
  puzzle --> narration
  puzzle --> vote
  puzzle --> puzzle : énigme suivante
  puzzle --> death
  death --> death : mort suivante
  death --> narration
  death --> vote
  death --> puzzle

  narration --> ending
  reveal --> ending
  puzzle --> ending
  death --> ending
  ending --> lobby : rejouer

  narration --> paused
  vote --> paused
  reveal --> paused
  puzzle --> paused
  death --> paused
  paused --> narration : reprise
  paused --> vote : reprise
  paused --> reveal : reprise
  paused --> puzzle : reprise
  paused --> death : reprise
```

### 4.1 Transitions et déclencheurs

| De | Vers | Déclencheur |
|---|---|---|
| (création) | `lobby` | `tv:create` |
| `lobby` | `adventureSelect` | `host:openAdventures` avec au moins 2 joueurs |
| `adventureSelect` | `lobby` | `host:back` |
| `adventureSelect` | `characterAssign` | `adventure:select` : nombre de joueurs compatible avec `players.min/max` |
| `characterAssign` | `adventureSelect` | `host:back` (les personnages choisis sont oubliés) |
| `characterAssign` | `narration`, `vote`, `puzzle`, `death` | `game:start` ; la phase dépend de la scène `start` |
| `narration` | `narration` | Dernière ligne terminée (ou `game:skip`) et la suite est une scène avec narration |
| `narration` | `vote` | Fin de la narration d'une scène `choice` |
| `narration` | `puzzle` | Fin de la narration d'une scène `puzzle` |
| `narration` | `death` | Fin de la narration d'un choix ou d'une issue dont les effets tuent |
| `narration` | `ending` | La suite est une fin, ou plus aucun joueur vivant |
| `vote` | `reveal` | Tous les votants attendus ont voté, ou minuteur écoulé |
| `reveal` | `narration`, `vote`, `puzzle`, `death`, `ending` | Fin de la révélation (6 s, 9 s avec tirage) ou `game:skip` ; suite du choix gagnant |
| `puzzle` | `narration`, `vote`, `puzzle`, `death`, `ending` | Bonne réponse (`onSuccess`) ou temps écoulé (`onTimeout`) |
| `death` | `death` | Annonce terminée et une autre mort attend |
| `death` | `narration`, `vote`, `puzzle`, `ending` | Dernière annonce terminée (6 s) ou `game:skip` |
| `narration`, `vote`, `reveal`, `puzzle`, `death` | `paused` | `game:pause` (hôte) |
| `paused` | `narration`, `vote`, `reveal`, `puzzle`, `death` | `game:resume` (hôte) : retour à la phase mémorisée, avec le temps restant |
| `ending` | `lobby` | `game:restart` (hôte) : même salle, mêmes joueurs, partie remise à zéro |

Toute autre transition est interdite (`assertTransition`). Les phases avant lancement acceptent de nouveaux joueurs ; ensuite, seules les reconnexions sont acceptées.

### 4.2 Enchaînement d'une scène

Le moteur remplit une file d'étapes (`queue`) et la vide dans cet ordre.

**À l'entrée dans une scène**

1. Pour chaque palier de Menace franchi et pas encore joué : ses `effects`, ses `lines` en tête de la narration.
2. Effets `onEnter` de la scène.
3. Une étape `death` par personnage tué.
4. Lignes de la scène (`narration`), en ignorant celles dont la `condition` est fausse.
5. Selon le type : suite (`next`), `vote` ou `puzzle`.

**Après un vote ou une énigme**

1. `lines` du choix gagnant ou de l'issue (`narration`).
2. `effects`, dans l'ordre du tableau.
3. Une étape `death` par personnage tué.
4. Évaluation de `next` **après** les effets : la première règle vraie l'emporte.

Une phase vide est sautée. S'il ne reste aucun joueur vivant, la partie va à la fin : la fin explicite si `next` en désigne une, sinon la sélection automatique.

**Sélection automatique d'une fin** (`autoEnding`) : première fin du tableau `endings` dont `condition` et `survivors` sont vraies. `survivors` compte les personnages vivants, joués ou non.

## 5. Règles de vote

- **Durée : 2 minutes** (`RULES.VOTE_SECONDS` = 120). Priorité : `scene.timerSeconds`, puis `settings.voteSeconds`, puis 120.
- **Votants attendus** : les joueurs dont le personnage est vivant et qui ne sont pas `away` (coupés depuis plus de 15 s). Pour une décision solitaire : le seul joueur concerné.
- **Vote modifiable** tant que le vote est ouvert.
- **Clôture immédiate** dès que tous les votants attendus ont voté, sans attendre le minuteur. La liste est réévaluée à chaque vote, retour, ou passage en `away`. Si elle est vide, seul le minuteur clôt le vote.
- **Dépouillement** : le choix le plus voté l'emporte. Les votes d'un joueur déconnecté restent comptés.
- **Égalité : tirage au hasard** entre les choix à égalité (pièce à 2, roulette à partir de 3).
- **Aucun vote** : tirage au hasard parmi tous les choix ouverts.
- **Choix ouverts** : calculés à l'ouverture. La `condition` doit être vraie ; un choix `onlyFor` exige que ce personnage soit joué et vivant.
- **Choix réservé** (`onlyFor`) : visible sur le seul téléphone concerné. Si ce joueur le sélectionne, il l'emporte sur le vote du groupe, car ce joueur décide seul de cette action (ADR-5). Plusieurs choix réservés sélectionnés par des joueurs différents sont départagés au hasard.
- **Décision solitaire** (`decidedBy`) : seul ce joueur reçoit les choix. S'il n'est pas joué ou est mort, `soloFallback` s'applique : `group` (vote de tous), `random` ou un choix imposé. Pour ces deux derniers cas, la phase `vote` est traversée instantanément vers `reveal`.
- **Confidentialité** : pendant le vote, on diffuse qui a voté, jamais pour quoi. La répartition n'est envoyée qu'à la clôture.

## 6. Énigmes, Menace, morts, secrets

- **Réponse** : acceptée depuis n'importe quel téléphone (joueur mort compris), comparée avec `normalizeAnswer()`. La première bonne réponse valide.
- **Mauvaise réponse** : Menace + `puzzle.wrongAnswerMenace`, sinon `menace.wrongAnswer`, sinon 10. Le serveur limite chaque joueur à une réponse toutes les 2 secondes.
- **Indice** : proposé après `hint.afterErrors` erreurs (3 par défaut), seulement si l'énigme a un `hint`. N'importe quel téléphone peut le prendre, une seule fois. Coût : `hint.menaceCost`, sinon `menace.hintCost`, sinon 10.
- **Temps écoulé** : `onTimeout`.
- **Menace** : bornée de 0 à 100. Un palier ne joue qu'une fois, au changement de scène suivant son franchissement.
- **Mort** : un personnage mort ne vote plus et ne reçoit plus d'indices ni de secrets. Son joueur reste dans la salle en spectateur. Tuer un personnage déjà mort est sans effet.
- **Destinataire absent** (indice privé ou secret dont le personnage n'est pas joué ou est mort) : `fallback` = `randomPlayer` (défaut), `tv` ou `none`. Un destinataire seulement déconnecté garde son information et la retrouve en revenant.

## 7. Salle, hôte, reconnexion, pause

- Code de 4 lettres tiré dans `ROOM.CODE_ALPHABET`, unique parmi les salles ouvertes.
- Prénom de 16 caractères au plus, unique dans la salle.
- Le premier arrivé est l'hôte. Après 60 s de coupure, le rôle passe au joueur connecté le plus ancien et n'est pas repris au retour.
- Chaque joueur et la télé reçoivent un jeton aléatoire (`crypto.randomUUID()`), conservé dans `localStorage`. Il n'est jamais diffusé aux autres.
- La déconnexion de la télé ne met pas la partie en pause automatiquement (ADR-7).
- La pause gèle le minuteur ; votes et réponses sont refusés pendant la pause.
- Une salle sans aucune connexion est supprimée après 30 minutes.

## 8. Format des aventures

La référence est [`adventures/schema.json`](../adventures/schema.json) (`schemaVersion` 1 ou 2, voir §12). L'exemple complet en version 1 est `adventures/examples/mini-aventure.json` ; l'exemple de référence de la version 2 est `adventures/test/fixtures/v2-complet.json`.

| Élément | Contenu |
|---|---|
| Métadonnées | `id`, `title`, `summary`, `players`, `durationMinutes`, `settings`, `menace` |
| `characters[]` | `id`, `name`, `description`, `color`, `portrait` |
| `flags`, `counters` | Variables déclarées, utilisées par `condition` et `effects` |
| `scenes{}` | `narration` (`lines`, `next`), `choice` (`prompt`, `choices`, `timerSeconds`, `decidedBy`), `puzzle` (`puzzle`) |
| `endings[]` | `id`, `title`, `lines`, `condition`, `survivors` |

`validateAdventure()` ajoute les contrôles de références croisées et d'impasses (une scène sans aucun chemin vers une fin est une erreur ; une fin qui dépend uniquement d'un choix conditionnel ou réservé donne un avertissement). Une aventure invalide n'est jamais chargée.

`npm test` joue aussi chaque aventure du catalogue avec le vrai moteur (`packages/engine/test/explore.js`) et échoue si une de ses fins devient inatteignable.

```bash
npm run validate:adventures
npm test
```

## 9. Stack et déploiement

| Choix | Raison |
|---|---|
| Node.js 20+, npm workspaces | Un seul langage, une seule installation (`npm install`) |
| Express + Socket.IO | Temps réel avec accusés de réception, salons et reconnexion intégrés |
| React + Vite | Deux petits clients, construction rapide |
| Vitest | Tests du moteur sans serveur ni navigateur |
| JSON + Ajv | Aventures vérifiables, ajoutées sans toucher au code |
| Capacitor | APK Android TV à partir de `client-tv`, construit par GitHub Actions |
| Render, offre gratuite | Un seul service web qui sert l'API temps réel et les deux clients |

Tout est gratuit : aucun service ni SDK payant, pas de Chromecast, pas de base de données (état en mémoire).

**Déploiement**

- Un service web Render. Express sert le build de `client-phone` sur `/` et celui de `client-tv` sur `/tv/`, avec une route de santé `GET /health`.
- Variables : `PORT` (fournie par Render), `PUBLIC_URL` (à défaut `RENDER_EXTERNAL_URL`), utilisée pour l'adresse de connexion et le QR.
- L'APK embarque le build de `client-tv` ; l'adresse du serveur est fixée à la construction par `VITE_SERVER_URL`. Le serveur doit autoriser l'origine de la WebView Capacitor (`https://localhost`).
- Le QR est dessiné par la télé avec une bibliothèque libre, sans service externe.
- La télé se pilote à la télécommande : aucune action indispensable n'y requiert un clavier ou un écran tactile.

## 10. Risques

| Risque | Effet | Parade |
|---|---|---|
| Mise en veille de l'offre gratuite Render | Premier chargement lent | La télé affiche « Réveil du serveur… » et réessaie |
| Redémarrage du serveur | Salles en mémoire perdues | Réponse `ROOM_NOT_FOUND`, les clients effacent leur jeton et reviennent à l'accueil |
| Téléphone qui se met en veille | Vote bloqué ou joueur perdu | Délai de grâce, jeton, `session:sync` |
| Messages en retard après un changement d'étape | Vote compté sur la mauvaise question | `voteId`, `puzzleId`, `stepId` obligatoires, sinon `STALE` |
| Aventure incohérente (vote sans aucun choix) | Partie bloquée | Garder au moins un choix sans `condition` ni `onlyFor` (avertissement du validateur, à traiter comme une erreur) |
| Fuite d'informations privées | Énigmes gâchées | Envoi ciblé et tests du moteur sur le champ `to` |
| Fuite par les données v2 (variante masquée, action privée, inventaire, `examineText`) | La télé ou un autre joueur apprend ce qu'il ne devait pas savoir | Règles de §13 à §15 : envoi au seul salon `player:<CODE>:<playerId>` ; la télé ne reçoit un objet qu'à `item:show`. Tests anti-triche à étendre dans `packages/server/test/security.test.js` |
| Image ou son absent | Écran vide ou erreur | Repli sur l'illustration actuelle, silence pour un son (§17, §18) ; le serveur répond 404 sous `/images/` et `/sounds/` |
| APK trop lourd à cause des médias | Installation lente sur la télé | Formats et tailles imposés en §17 (sons) et §18 (images) |

## 11. Décisions (ADR)

| N° | Décision | Raison | Statut |
|---|---|---|---|
| ADR-1 | Serveur autoritaire, moteur pur sous forme de réducteur | Testable, reproductible avec un `random` injecté | Adoptée |
| ADR-2 | État en mémoire, sans base de données | Gratuit et simple ; une partie dure moins d'une heure | Adoptée |
| ADR-3 | Un événement par fait, plus un instantané `session:sync` à la reconnexion | Écrans simples, reprise fiable | Adoptée |
| ADR-4 | Un joueur coupé depuis plus de 15 s n'est plus attendu au vote | Évite d'attendre 2 minutes un téléphone éteint | À valider |
| ADR-5 | Un choix `onlyFor` sélectionné par son joueur l'emporte sur le vote du groupe | Le cahier des charges dit que ce joueur « décide seul » ; avec une voix sur six, l'action ne passerait presque jamais | À valider |
| ADR-6 | Plus aucun joueur vivant : la partie se termine, même s'il reste des personnages non joués | Personne ne peut plus agir | À valider (vérifier que les 7 fins restent atteignables) |
| ADR-7 | La coupure de la télé ne met pas en pause | L'hôte garde la main ; la télé se resynchronise | À valider |
| ADR-8 | L'APK embarque `client-tv` au lieu d'ouvrir l'URL distante | Écran d'attente affichable même quand le serveur dort ; il faut reconstruire l'APK si l'adresse change | À valider |
| ADR-9 | Format v2 additif : `schemaVersion` 1 ou 2 ; tous les champs v2 sont facultatifs en v1, et la v2 rend obligatoires `context`, `estimatedSeconds` et une durée de 45 à 60 min | Les aventures existantes restent valides sans retouche ; une aventure réécrite ne peut pas oublier les champs qui comptent | Adoptée |
| ADR-10 | Une action personnelle est résolue dès sa réception ; seules les morts qu'elle provoque attendent la clôture du vote | Retour immédiat au joueur, sans changer la liste des votants pendant le vote | À valider |
| ADR-11 | Les objets d'un personnage qui meurt passent à un personnage vivant joué, tiré au hasard | Une énigme ne devient pas insoluble parce que le porteur de l'objet est mort | À valider |
| ADR-12 | Un seul dossier `assets/`, copié par Vite (`publicDir`) dans les deux builds | Une seule source pour la télé, l'APK et le téléphone ; l'APK fonctionne même si le serveur dort | Adoptée |
| ADR-13 | Seule la télé joue des sons ; seul l'hôte règle leur volume ou les coupe | Pas d'écho entre six téléphones ; un réglage unique pour la pièce | Adoptée |
| ADR-14 | La Menace reste publique, même quand elle monte à cause d'une action privée | La jauge est la tension partagée du groupe ; le texte de l'action, lui, reste privé | À valider |
| ADR-15 | Un choix masqué pour au moins un joueur n'apparaît dans la répartition que s'il a reçu une voix ou gagné | Le joueur visé ne découvre pas l'option « trahison » si personne ne l'a choisie | À valider |

## 12. Format d'aventure v2

La version 2 du format ajoute sept éléments. Tous sont **facultatifs** dans une aventure `schemaVersion: 1` : les aventures actuelles (`adventures/catalog`, `adventures/examples`) valident sans retouche, ce que vérifie `adventures/test/schema-v2.test.js`.

| Élément | Où dans le JSON | Section |
|---|---|---|
| Contexte d'un vote | `scenes.<id>.context { tv, phone }` (scène `choice`) | §13 |
| Variantes par personnage | `choices[].variants[] { for, label \| hidden }` | §13 |
| Actions personnelles | `scenes.<id>.personalActions[]` (scène `choice`) | §14 |
| Objets et inventaire | `items[]`, effets `giveItem` et `takeItem`, conditions `hasItem` et `itemShown` | §15 |
| Blessures | effets `wound` et `heal`, condition `wounded` | §14 |
| Énigmes liées aux objets et aux personnages | `tvClues[].item`, `tvClues[].about`, `privateClues[].holderOf`, `puzzle.reasoning[]` | §16 |
| Repères sonores | `sound.menaceMusic`, `scenes.<id>.sound`, `lines[].sfx`, `kill.sfx`, `endings[].music` | §17 |
| Images | `scenes.<id>.image`, `items[].image`, `endings[].image`, convention de chemins | §18 |
| Durées | `scenes.<id>.estimatedSeconds`, `scenes.<id>.danger` | §19 |

**Exigences propres à `schemaVersion: 2`** (contrôlées par le schéma) :

- chaque scène porte `estimatedSeconds` ;
- chaque scène `choice` porte `context` ;
- `durationMinutes.min` ≥ 45 et `durationMinutes.max` ≤ 60.

Nouvelle cible dynamique d'effet : `@actor`, le personnage qui a fait l'action personnelle. Hors d'une action personnelle, `@actor` ne désigne personne et l'effet est sans effet.

Le protocole reste en version 1 : les ajouts sont des champs et des événements nouveaux, qu'un client plus ancien ignore.

## 13. Contexte et variantes

**Contexte.** `context.tv` (1 à 3 phrases, 360 caractères au plus) est affiché sur la télé pendant tout le vote, sous la question. `context.phone` (une phrase, 100 caractères au plus) est affiché au-dessus des choix sur chaque téléphone. Ni l'un ni l'autre n'est secret.

**Variantes.** Une variante vise le joueur qui incarne `for` :

- `label` : ce joueur voit ce libellé, à la 1re personne (« Je soigne la cheville de Tom »), au lieu du libellé commun ;
- `hidden: true` : le choix est retiré de la liste de ce joueur. Il ne peut pas le voter (`NOT_ALLOWED`).

Règles :

1. Les variantes sont résolues par le moteur au moment de construire le `vote:open` **de chaque joueur**. Elles ne partent jamais à la télé ni à un autre joueur.
2. La télé utilise toujours le `label` commun. À la révélation, un joueur visé par une variante `label` reçoit sa version dans son `vote:result` (et dans `session:sync`), jamais le libellé commun ; les voix comptent pour le même `choiceId`.
3. Un choix masqué pour au moins un joueur suit la règle des choix réservés à la révélation : il n'apparaît dans `tally` que s'il a reçu une voix ou gagné (ADR-15).
4. Un personnage non joué ou mort n'a pas de variante à appliquer.
5. Si un joueur n'a plus aucun choix visible, il reçoit `canVote: false` et n'est pas attendu au vote.

## 14. Actions personnelles

Une action personnelle est un bouton proposé sur le téléphone **en même temps que le vote du groupe**. Elle ne compte pas comme un vote et ne retarde pas la clôture.

**Qui la voit.** À l'ouverture du vote, le moteur calcule pour chaque joueur vivant les actions dont `for` est absent ou désigne son personnage, dont `condition` est vraie et, si `requiresItem` est présent, dont il détient l'objet. Ces actions partent dans le `vote:open` du seul joueur concerné (`id`, `label`, `risk`, `riskHint`). La télé n'en connaît ni la liste ni le nombre.

**Indice de risque.** `risk` (`faible`, `moyen`, `eleve`) et `riskHint` (une phrase) sont obligatoires : le téléphone affiche toujours l'indice sous le libellé, avant que le joueur appuie.

**Déroulement.**

1. Le joueur envoie `action:perform` pendant le vote ouvert, hors pause. Une seule action par joueur et par vote (`ALREADY_DONE` ensuite).
2. Le moteur choisit l'issue : la première de `outcomes` dont `when` est vraie et dont le tirage `chance` réussit (`random() * 100 < chance`). Si aucune ne convient, la dernière est retenue.
3. Les effets s'appliquent immédiatement, dans l'ordre, avec `@actor` = le personnage du joueur. Exceptions : une mort (`kill`) est mise en attente dans `vote.pendingKills` et jouée juste après la révélation du vote, avant la narration du choix gagnant (ADR-10). Le joueur tué garde donc son vote.
4. Le texte de l'issue part toujours au téléphone de l'acteur (`action:result`) et y reste (comme les secrets).
5. `announce: "tv"` : l'issue est dramatique ; la télé reçoit aussi `action:announce` (personnage, texte, `sfx`). `announce: "private"` : l'issue est utile au groupe ; seul l'acteur la voit et décide de la partager à voix haute. Un `sfx` d'une issue privée n'est jamais joué.
6. Une hausse de Menace est publique (`menace:update`, raison `action`), même pour une issue privée (ADR-14). Un palier franchi joue au changement de scène suivant, comme d'habitude.
7. Un objet gagné part au seul acteur (`inventory:update`).

Avec un `soloFallback` `random` ou imposé, le vote est traversé instantanément : aucune action personnelle n'est possible.

**Blessures.** `wound` rend un personnage vivant « blessé » (`characters.<id>.wounded`, condition `wounded`), `heal` le soigne. Une blessure ne tue pas d'elle-même : c'est l'aventure qui en tire les conséquences par ses conditions. Une blessure est publique, comme une mort : `room:state` porte `wounded` pour chaque joueur et le joueur blessé reçoit `player:state`. Une issue qui blesse ou tue doit donc être annoncée à la télé (`announce: "tv"`), sinon le validateur avertit (§19).

## 15. Objets et inventaire

Un objet (`items[]`) a un `id`, un `name`, une `description`, une `image` (clé, défaut : son id), un `examineText` facultatif et un détenteur (`holder`, un personnage, ou personne).

| Événement | Effet |
|---|---|
| Lancement de la partie | Chaque objet avec `holder` est donné à ce personnage. S'il n'est pas joué : `fallback` (`randomPlayer` par défaut, `tv` = montré d'office, `none` = reste au personnage non joué) |
| Effet `giveItem` | Le détenteur change ; l'ancien perd l'objet. `text` est un message privé au nouveau détenteur |
| Effet `takeItem` | L'objet n'est plus à personne |
| Mort du détenteur | Ses objets passent à un personnage vivant joué tiré au hasard, avec un message privé (ADR-11) |
| `item:examine` | Le détenteur, seul, reçoit `examineText` dans l'accusé ; l'objet est marqué examiné et le texte reste dans son inventaire |
| `item:show` | L'objet est montré : la salle reçoit `item:shown` (nom, description, image, qui le montre) ; `items.<id>.shown` passe à vrai (condition `itemShown`). Si une énigme est ouverte, ses indices télé liés à cet objet apparaissent (`puzzle:clue`) |

Règles anti-triche :

- l'inventaire (`inventory:update`, bloc `inventory` de `session:sync`) part **uniquement** au salon `player:<CODE>:<playerId>` du détenteur ;
- la télé **ne reçoit un objet que lorsqu'il est montré** (`item:shown`), et jamais son `examineText` ;
- un objet montré figure ensuite dans le bloc `shownItems` du `session:sync` de la télé ;
- examiner ou montrer un objet qu'on ne détient pas : `NOT_ALLOWED`. Les deux actions sont possibles dans toutes les phases de jeu, hors pause.

## 16. Énigmes v2

- **Indice lié à un objet** (`tvClues[].item`) : absent de `puzzle:open` tant que l'objet n'a pas été montré ; il apparaît par `puzzle:clue` dès qu'il l'est. S'il l'a déjà été avant l'ouverture, il figure directement dans `tvClues`.
- **Indice lié à un personnage** (`tvClues[].about`) : la télé l'affiche avec le portrait du personnage.
- **Indice privé du détenteur** (`privateClues[].holderOf`) : envoyé au joueur qui détient l'objet à l'ouverture, puis au nouveau détenteur si l'objet change de main pendant l'énigme. Sans détenteur joué : `fallback`.
- **Raisonnement** (`puzzle.reasoning[]`) : les étapes de déduction, de l'observation à la réponse. Il n'est **jamais** envoyé aux clients ; il sert à l'auteur et au validateur (§19).
- **Indice payant** : inchangé. Proposé après `hint.afterErrors` erreurs (3 par défaut), contre une hausse de Menace.

## 17. Son

Seule la télé joue des sons ; les téléphones restent muets (ADR-13). Les identifiants de repères forment une **liste fermée**, donnée dans [`protocol.md`](protocol.md) §15 et reprise par les énumérations `ambienceCue`, `musicCue` et `sfxCue` du schéma.

| Couche | Source | Règle |
|---|---|---|
| Ambiance (boucle) | `scenes.<id>.sound.ambience` | Absente : on garde l'ambiance précédente. `amb_aucune` la coupe |
| Musique (boucle) | `scenes.<id>.sound.music`, sinon `sound.menaceMusic` | Palier retenu : le plus grand `from` ≤ Menace. Défaut : 0 `mus_calme`, 40 `mus_tension`, 70 `mus_danger`, 90 `mus_poursuite`. À la fin : `endings[].music`, sinon selon `tone` |
| Effet d'histoire (une fois) | `scenes.<id>.sound.sfx`, `lines[].sfx`, `kill.sfx`, issue d'action annoncée à la télé | Joué avec l'événement qui le porte |
| Effet système (une fois) | Événements du protocole | Déclenché par la télé elle-même (`sfx_sys_*`, table en `protocol.md` §15) |

Le serveur calcule l'ambiance et la musique et les envoie (`scene:state.sound`, `sound:music`) : la télé ne déduit rien de la Menace.

**Volume et coupure.** Réservés à l'hôte (`audio:set`, sinon `NOT_HOST`), possibles dans toutes les phases, pause comprise. Le serveur garde `audio { volume, muted }` (défaut 80 et `false`) et le relaie à la salle (`audio:set`). La télé l'applique ; le téléphone de l'hôte affiche le réglage courant.

**Fichiers.** `assets/sounds/<repère>.mp3`, MP3 mono, 96 kbit/s ; boucles (`amb_*`, `mus_*`) de 30 s à 2 min, avec les points de bouclage du manifeste `assets/sounds/sounds.json` (`protocol.md` §15). Licences libres seulement (CC0, domaine public ou CC-BY), crédits dans [`CREDITS.md`](../CREDITS.md) à la racine. Les fichiers se reconstruisent avec `node scripts/preparer-sons.js`. Un fichier absent ou illisible donne un silence, sans erreur affichée.

## 18. Images

**Emplacement unique.** Toutes les images et tous les sons vivent dans `assets/` à la racine du dépôt. Les deux `vite.config.js` le déclarent comme `publicDir` : Vite le copie dans chaque `dist`, donc :

| Client | Adresse d'un fichier `assets/images/x.jpg` |
|---|---|
| Télé servie par Render | `/tv/images/x.jpg` |
| Télé dans l'APK (`client-tv/dist` embarqué) | `./images/x.jpg` (aucun appel réseau) |
| Téléphone | `/images/x.jpg` |

Les clients construisent l'adresse avec `import.meta.env.BASE_URL` + le chemin relatif reçu. Le serveur envoie toujours un chemin **relatif** (ex. `images/nuit-a-malbrume/scenes/salon.jpg`), jamais une URL absolue.

**Conventions de chemins** (sous `assets/`) :

| Image | Chemin | Format |
|---|---|---|
| Décor de scène | `images/<aventure>/scenes/<clé>.jpg`, clé = `scenes.<id>.image`, sinon l'id de la scène | JPEG 16:9, 1920 × 1080, 400 Ko au plus |
| Décor de fin | `images/<aventure>/scenes/<clé>.jpg`, clé = `endings[].image`, sinon `fin-<id de la fin>` | idem |
| Couverture | `images/<aventure>/cover.jpg` | JPEG 16:9, 1280 × 720 |
| Portrait | `images/<aventure>/portraits/<id du personnage>.jpg` (ou `characters[].portrait` s'il est donné) | JPEG 1:1, 512 × 512, visage centré (affiché en cercle) |
| Objet | `images/<aventure>/items/<clé>.png`, clé = `items[].image`, sinon l'id de l'objet | PNG 1:1, 512 × 512, fond transparent |

Priorité pour un décor : `image` (v2), puis `media.background` (v1), puis la convention par id.

**Repli si le fichier manque.** Le client écoute l'erreur de chargement et garde l'illustration actuelle : fond dégradé de la télé (tons de `game.css`), pastille de couleur et initiale pour un portrait, icône générique pour un objet. Le serveur doit répondre **404** sous `/images/`, `/sounds/`, `/tv/images/` et `/tv/sounds/` au lieu de renvoyer `index.html` (aujourd'hui, le repli SPA de `serveClient` renvoie la page avec un code 200).

**Qui reçoit quoi.** Télé : décors, portraits, couverture, objets **montrés**. Téléphone : portraits et images des objets **qu'il détient**.

## 19. Durées et règles du validateur

`estimatedSeconds` est la durée vécue d'une scène : narration, vote ou énigme (temps moyen, pas le minuteur maximal) et narration de l'issue. Une scène est un **danger** si `danger: true`, ou si un de ses effets tue ou blesse (`onEnter`, choix, actions personnelles, issues d'énigme).

Contrôles appliqués par `validateAdventure()`. Les références inconnues, les doublons et les contrôles sur les actions personnelles valent pour toute aventure ; le reste seulement en `schemaVersion: 2` (`adventures/src/rules.js`), une fois le schéma et les références sains.

**Règles de conception (v2).** Chaque message porte un champ `rule`.

| `rule` | Contrôle | Niveau |
|---|---|---|
| `noms` | Un libellé de choix qui cite un personnage a une variante ou un masquage pour lui, et la variante ne cite plus son nom. Si `prompt` ou `context.phone` le cite, tous les choix qu'il peut voir ont une variante ou un masquage pour lui. Une action personnelle qui le cite est réservée à un autre (`for`). `context.tv` n'est pas concerné. Nom en mot entier, casse respectée | Erreur |
| `indices` | Les objets de `tvClues[].item` et `privateClues[].holderOf` sont garantis sur **tous** les chemins avant l'énigme (détenteur initial, `giveItem`, condition `hasItem` ou `itemShown` ; jamais par une action personnelle, facultative ; ni avec `fallback: "none"`). Un indice privé n'a pas `fallback: "none"` | Erreur |
| `code` | Énigme `code` : indices privés détenus par au moins 2 personnages différents, `reasoning` déclaré, aucun motif à trous (`20**`, `..04`) ni 2 chiffres consécutifs de la réponse dans les textes de l'énigme et de ses objets liés | Erreur |
| `risque` | Une action risquée (`moyen`, `eleve`, ou dont une issue nuit) a un `riskHint` non vide, différent du libellé | Erreur |
| `contexte` | `context.tv` et `context.phone` non vides sur chaque vote | Erreur |
| `duree` | Voir le tableau suivant | |
| `fins` | Aucune fin n'est impossible (non citée sans `autoEnding`, masquée par une fin sans condition, survivants impossibles, drapeau jamais posé). La preuve d'atteignabilité reste la simulation (`packages/engine/test/endings*.test.js`) | Erreur |

Pour un détenteur d'objet qui n'est pas connu d'avance (plusieurs `giveItem` possibles, `@actor`…), la règle `code` le compte comme un détenteur à part.

**Durées et autres contrôles.**

| Contrôle | Niveau |
|---|---|
| Sur tout chemin depuis `start`, le cumul des `estimatedSeconds` des scènes **avant** le premier danger est ≤ 360 s (premier danger avant 6 min) | Erreur |
| Le chemin le plus long de `start` à une fin dure de 2 700 à 3 600 s (45 à 60 min) | Erreur |
| Un chemin vers une fin dont `tone` n'est pas `tragique` dure moins de 2 700 s | Avertissement |
| Dans un cycle, chaque scène n'est comptée qu'une fois | Règle de calcul |
| `context.tv` compte plus de 3 phrases, ou `context.phone` plus d'une (phrases terminées par `.`, `!`, `?` ou `…`) | Avertissement |
| Références inconnues : `items[].holder`, `variants[].for`, `personalActions[].for`, `requiresItem`, `giveItem`, `takeItem`, `hasItem`, `itemShown`, `holderOf`, `tvClues[].item`, `tvClues[].about`, `wound`, `heal` | Erreur |
| Deux variantes pour le même personnage dans un choix, ou deux actions personnelles de même `id` dans une scène | Erreur |
| Un objet en double dans `items` | Erreur |
| Dernière issue d'une action personnelle avec `when` ou `chance` | Avertissement |
| Issue `announce: "private"` dont un effet tue ou blesse | Avertissement |
| Une énigme v2 sans aucun indice lié à un objet ou à un personnage (`item`, `about`, `holderOf` ou `for`), ou, hors type `code` (erreur dans ce cas), sans `reasoning` | Avertissement |
| Une fin peut être atteinte sans avoir rencontré aucun danger | Erreur |
| Un choix masqué pour tous les personnages | Erreur |

## 20. Plateforme multi-jeux : registre, menu, scores, moteur de vote

Une salle accueille plusieurs jeux à la suite avec les mêmes joueurs : menu → jeu → menu → autre jeu. Les événements sont décrits dans `docs/protocol.md` §16.

### 20.1 Fichiers

| Fichier | Rôle |
|---|---|
| `packages/games/<id>/index.js` | Un module de jeu par dossier (export par défaut). `aventure/` enveloppe le moteur `@malbrume/engine` |
| `packages/server/src/games.js` | Contrat de module (`checkGameModule`), registre (`createRegistry`, `loadGameModules`), réglages de l'hôte (`resolveSettings`), entrée du menu (`menuEntry`) |
| `packages/server/src/rooms.js` | `RoomManager` : menu, module actif, minuteur, scores cumulés, vues publiques et privées, garde-fou `PRIVATE_EVENTS` |
| `packages/server/src/gateway.js` | Événements `menu:list`, `menu:select`, `menu:return`, `game:action` |
| `packages/engine/src/vote.js` | Moteur de vote réutilisable, exporté par `@malbrume/engine` sous `vote` |

Au démarrage, le serveur charge tous les dossiers de `packages/games/` (`await import`). Un module qui ne respecte pas le contrat, ou un identifiant en double, empêche le démarrage avec un message clair. Les tests ajoutent des modules par l'option `games` de `createGameServer` (module factice `packages/server/test/fixtures/sondage.js`).

### 20.2 Contrat d'un module de jeu

Toutes les fonctions sont **pures** : elles ne font aucune I/O et n'appellent ni `Date.now()` ni `Math.random()`. L'heure et l'aléa arrivent par `now` et `random`, ce qui rend les tests déterministes.

| Membre | Forme | Rôle |
|---|---|---|
| `id` | `[a-z0-9-]{1,32}` | Identifiant unique |
| `name`, `description` | texte | Affichés dans le menu |
| `minPlayers`, `maxPlayers` | entiers | Nombre de joueurs accepté, vérifié à `menu:select` |
| `settings` | tableau, ou `({ catalog }) => tableau` | Réglages de l'hôte : `{ id, label, type: 'integer'\|'select'\|'boolean', min, max, options, default, optional }` |
| `createState({ players, settings, hostId, now, random, catalog })` | → `{ state, messages?, error? }` | Création de l'état d'une partie |
| `actions` | `{ [type]: (state, action, ctx) => résultat }` | Actions joueur. `action = { type, playerId, data, now }` |
| `onTimeout(state, timerId, ctx)` | facultatif | Minuteur échu |
| `onPlayersChanged(state, ctx)` | facultatif | Connexion, absence, départ, changement d'hôte |
| `publicView(state, ctx)` | → objet | Vue de la télé et de toute la salle, sans aucun secret |
| `privateView(state, playerId, ctx)` | → objet ou `null` | Vue d'un seul joueur |
| `isOver(state)` | → booléen | La partie est terminée |
| `scores(state, ctx)` | → `{ [playerId]: points }` | Points gagnés pendant la partie |

Un résultat a la forme `{ state, messages?, error?: { code, message }, ack? }`. En cas d'`error`, l'état est inchangé. Un message a la forme `{ to: 'room' | 'tv' | { playerId }, event, payload }`.

Le contexte vaut `ctx = { players, settings, now, random, catalog }`. `players` est une copie de la liste de la salle : `{ id, name, connected, away, isHost }`.

**Minuteur.** Le module pose `state.timer = { id, durationMs }` et `state.timerDeadline`, une échéance absolue. Le serveur arme un seul `setTimeout` par salle, puis appelle `onTimeout` avec cet `id`. Chaque nouveau minuteur doit avoir un `id` nouveau.

**Diffusion.** Après chaque appel, le serveur envoie :

1. les `messages` du module ;
2. `game:state`, la vue publique, à la salle ;
3. `game:private`, à chaque joueur dont la vue privée a changé, sur son seul salon.

Quand `isOver` devient vrai, il ajoute une fois `scores:update`, puis `room:state`.

### 20.3 Le module « aventure », module de base

L'aventure garde toutes ses fonctions : votes, actions personnelles, énigmes, objets, secrets, son et image. Elle reste pilotée par ses événements dédiés et par le moteur `@malbrume/engine`, inchangé à part l'extraction du vote. Le module `packages/games/aventure` l'expose selon le contrat :

- `createState` ouvre le choix d'aventure et applique les réglages ;
- `actions` transmet chaque type au moteur ;
- `publicView` et `privateView` renvoient `buildSync` pour la télé ou pour le joueur ;
- `isOver` vaut vrai en phase `ending` ;
- `scores` donne 10 points par joueur dont le personnage survit.

**Choix de conception.** C'est le module de base (`base: true`) : son état porte aussi la **salle**, c'est-à-dire les joueurs, l'hôte, les connexions et l'absence. Le moteur gère déjà tout cela dans toutes ses phases, et des centaines de tests le couvrent. Sa phase `lobby` sert donc de menu. Pendant un autre module, le moteur reste au `lobby` et ne reçoit plus que la présence et le son (`ALWAYS_ALLOWED` dans `rooms.js`). Les autres modules lisent la liste des joueurs dans `ctx.players`.

Le module de base fournit en plus `createRoomState`, `reduce`, `returnToMenu`, `isMenu` et `isActive`. Un seul module peut être de base, et c'est toujours `aventure`.

### 20.4 Salle, menu et scores

| État de la salle | `room.state.phase` | `room.game` | `room:state.phase` |
|---|---|---|---|
| Menu | `lobby` | `null` | `lobby` (`menu: true`) |
| Aventure | `adventureSelect` … `ending` | `null` | phase de l'aventure |
| Autre module | `lobby` | `{ id, module, state, settings, run, scored }` | `game` |

- **Retour au menu.** Pour l'aventure, `menu:return` applique `RESTART` en fin de partie, ou `BACK` avant le lancement. Pour un autre module, il exige `isOver` et efface `room.game`. Les joueurs, les jetons et les `playerId` sont conservés.
- **Scores.** `room.scores` (`playerId → points`) s'additionne à chaque fin de partie. `room.history` garde les points de chaque partie. Un joueur qui quitte la salle perd ses points.
- **Arrivées et départs.** Pendant un autre module, `player:join` est refusé. `player:leave` n'est permis qu'une fois la partie terminée.
- **Reprise.** `session:sync` contient l'état de la salle, la liste des jeux, le jeu en cours, les vues publique et privée du module et les scores. Une reprise rend donc l'état complet dans tous les cas.
- **Nettoyage.** `reclaimRoom` ne sacrifie jamais une salle qui a un module en cours.

### 20.5 Moteur de vote réutilisable (`vote.js`)

Il applique les règles du cahier des charges (§2, « Votes ») :

| Fonction | Rôle |
|---|---|
| `openVote({ voteId, choices, voterIds, durationMs = 120 000, now })` | Ouvre un vote. Le minuteur est réglable et l'échéance absolue |
| `castVote(vote, voterId, choiceId)` | Enregistre un vote, qu'on peut changer tant que le vote est ouvert. Refuse avec `STALE` ou `NOT_ALLOWED` |
| `isComplete(vote, expectedVoterIds)` et `allVoted` | Clôture dès que tous les votants vivants attendus ont voté |
| `decideVote({ choiceIds, ballots, random, noVotePool })` | Majorité, égalité tirée au hasard (`tiebreak` : `coin` pour 2 choix, `roulette` pour 3 et plus), personne n'a voté → hasard |
| `closeVote(vote, { random, reason })` | Dépouillement, répartition (`tally` avec `playerIds`) et raison |
| `randomIndex`, `pickRandom`, `tiebreakFor`, `votedIds` | Outils communs |

Le moteur de l'aventure s'en sert pour `decideVote`, `tiebreakFor`, `allVoted` et le tirage. L'aléa est consommé exactement comme avant, donc les parties simulées et les 7 fins restent identiques. Les règles propres à l'aventure restent dans `engine.js` : choix réservés, décision solitaire, choix imposé par l'histoire.

### 20.6 Information secrète

Une information privée ne part que vers le salon `player:<code>:<playerId>`. `attachPlayer` et `session:replaced` garantissent que ce salon ne contient que le socket courant du joueur. `route()` refuse tout événement de `PRIVATE_EVENTS` adressé à `room` ou `tv`, et le consigne en erreur.

`packages/server/test/secrets-generiques.test.js` intercepte toutes les émissions d'une séquence aventure → module factice, reprise comprise. Il vérifie :

- que chaque émission privée vise un salon qui ne contient que le socket de son joueur ;
- qu'aucun secret n'apparaît chez un autre client ni sur la télé.
