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
| **client-tv** | `packages/client-tv` | Salle (code + QR), narration, décors, sons, pastilles de vote, révélation, pièce ou roulette, énigme, Menace, minuteurs, mort, fin, pause. | **Jamais de boutons de choix.** Aucun indice privé ni secret (sauf repli `tv`). Aucune règle. |
| **client-phone** | `packages/client-phone` | Rejoindre, choisir un personnage, voter, saisir les réponses, demander l'indice, lire ses informations secrètes, commandes de l'hôte. | Ne reçoit ni les réponses d'énigme ni les scènes futures. Aucune règle. |
| **adventures** | `adventures` | Aventures JSON, JSON Schema, validation, chargement (`loadCatalog`, `summarizeAdventure`). | Aucun code propre à une aventure. |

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

### 2.2 Contenu minimal de l'état

`code`, `phase`, `resumePhase`, `stepId` (incrémenté à chaque nouvelle étape), `players[]` (`id`, `name`, `characterId`, `connected`, `away`, `isHost`, `joinOrder`), `adventureId`, `assignMode`, `characters{ id: { alive } }`, `flags`, `counters`, `menace`, `firedThresholds[]`, `sceneId`, `queue[]` (étapes restant à jouer : lignes, morts, suite), `vote`, `puzzle`, `secrets{ playerId: [] }`, `deaths[]`, `endingId`, `timer`.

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
| Vote | `vote` | Question, minuteur, pastilles | Boutons de choix |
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

La référence est [`adventures/schema.json`](../adventures/schema.json) (`schemaVersion` 1). L'exemple complet est `adventures/examples/mini-aventure.json`.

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
