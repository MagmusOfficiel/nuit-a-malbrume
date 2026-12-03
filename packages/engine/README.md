# @malbrume/engine

Moteur de jeu pur de « Nuit à Malbrume ». Il ne fait aucune entrée/sortie et n'appelle jamais `Date.now()`, `Math.random()` ni `setTimeout`. Il ne contient aucune logique d'histoire : tout vient du JSON de l'aventure.
Le contrat complet est décrit dans `docs/architecture.md` (§2.1, §4 à §7) et dans `docs/protocol.md`.

## API

| Fonction | Rôle |
|---|---|
| `loadAdventure(jsonOuObjet, { validate })` | Lit et valide une aventure. `validate` est le validateur complet injecté (`validateAdventure` de `adventures/src/validate.js`) ; `checkPlayable` vérifie en plus ce dont le moteur a besoin. Lève une erreur si l'aventure est invalide. |
| `createCatalog(aventures, { validate })` | Construit une `Map` id → aventure et refuse les doublons. |
| `createRoomState({ code })` | Crée l'état initial d'une salle (phase `lobby`), sérialisable en JSON. |
| `applyAction(state, action, env)` | Réducteur pur qui renvoie `{ state, messages, error, ack }`. `action.now` donne l'horloge, `env.random` l'aléa (`() => [0,1[`), `env.catalog` le catalogue. L'état reçu n'est jamais modifié. |
| `buildSync(state, viewer, env)` | Construit l'instantané complet d'un destinataire (`{ role: 'tv' }` ou `{ role: 'player', playerId }`), à envoyer à la reconnexion. |
| `voteTvView`, `votePlayerView`, `puzzlePublicView`, `puzzlePlayerView` | Vues filtrées : la télé ne reçoit jamais les choix ; un joueur ne voit que ses choix, ses indices et ses secrets. |
| `evalCondition`, `selectAutoEnding`, `endingMatches`, `countSurvivors` | Évaluent les conditions et calculent la fin. |

Chaque message a la forme `{ to, event, payload }`, où `to` vaut `'room'`, `'tv'` ou `{ playerId }`. Le serveur se contente de les émettre.

## Minuteurs

Quand une étape est minutée, le moteur pose `state.timer = { id, durationMs }` et `state.timerDeadline`. Le serveur arme un `setTimeout` correspondant. À l'échéance, il envoie l'action `{ type: 'TIMEOUT', timerId }`. Un identifiant périmé est refusé avec `STALE`.

## Actions

`PLAYER_JOIN`, `PLAYER_LEAVE`, `PLAYER_CONNECTION`, `PLAYER_AWAY`, `HOST_TIMEOUT`, `OPEN_ADVENTURES`, `BACK`, `SELECT_ADVENTURE`, `SET_ASSIGN_MODE`, `CHOOSE_CHARACTER`, `START`, `SKIP`, `PAUSE`, `RESUME`, `RESTART`, `VOTE`, `ANSWER`, `HINT`, `TIMEOUT`.

## Tests

`npm test` à la racine. Les tests sont dans `packages/engine/test/` :

- `lobby` : salle, hôte, personnages ;
- `vote` : votes, égalités, choix réservés, décision solitaire ;
- `puzzle` : énigmes, indice, délai ;
- `menace` : jauge et paliers ;
- `flow` : scènes, secrets, morts, personnages sans joueur, fins, pause, passer, vues, pureté ;
- `conditions` : conditions et calcul de la fin ;
- `adventure` : chargement et validation.
