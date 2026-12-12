# Protocole temps réel (Socket.IO)

Contrat entre le serveur, la télé et les téléphones. La machine à états et les règles sont dans [`architecture.md`](architecture.md). Version du protocole : **1**.

## 1. Conventions

- Noms d'événements : `domaine:action`. Charges utiles : un seul objet JSON.
- **C→S** = client vers serveur. **S→C** = serveur vers client.
- Destinataires S→C :

| Destinataire | Signification | Salon Socket.IO |
|---|---|---|
| **TV** | La télé de la salle | `tv:<CODE>` |
| **Salle** | La télé et tous les téléphones | `room:<CODE>` |
| **Joueur ciblé** | Un seul téléphone | `player:<CODE>:<playerId>` |

- Le serveur identifie l'émetteur par son socket (association faite à la création, à l'arrivée ou à la reprise). Un client n'envoie **jamais** son `playerId`.
- Les durées sont en millisecondes. Le serveur envoie `remainingMs` (temps restant à l'émission) ; chaque client calcule son échéance avec sa propre horloge.
- Les événements minutés (`vote:open`, `puzzle:open`, `narration:line`, `vote:result`, `death:announce`, `game:resumed`) portent aussi `deadline` : l'échéance absolue, en millisecondes epoch **selon l'horloge du serveur** (`null` si rien n'est minuté). `session:sync` porte `serverTime` (heure du serveur à l'émission) et `deadline` (échéance du minuteur courant, `null` en pause). Un client peut ainsi corriger le décalage de son horloge : `échéance locale = deadline - serverTime + Date.now()` à la réception.
- `stepId`, `voteId` et `puzzleId` identifient l'étape courante. Une valeur périmée est refusée (`STALE`).
- Les champs facultatifs absents valent `null`.
- Jamais transmis aux clients : réponses d'énigme, indice payant non acheté, scènes à venir, conditions, effets, jetons des autres.

### Accusés de réception

Tout événement C→S passe une fonction d'accusé. Succès, avec d'éventuels champs propres à l'événement :

```json
{ "ok": true }
```

Refus :

```json
{ "ok": false, "error": { "code": "NOT_HOST", "message": "Seul l'hôte peut faire cela." } }
```

| Code | Cas |
|---|---|
| `BAD_REQUEST` | Charge utile mal formée |
| `ROOM_NOT_FOUND` | Code inconnu ou salle supprimée |
| `ROOM_FULL` | 6 joueurs, ou maximum de l'aventure atteint |
| `GAME_IN_PROGRESS` | Partie déjà lancée |
| `NAME_INVALID` | Prénom vide ou de plus de 16 caractères |
| `NAME_TAKEN` | Prénom déjà utilisé dans la salle |
| `BAD_TOKEN` | Jeton de reprise inconnu |
| `NOT_HOST` | Action réservée à l'hôte |
| `WRONG_PHASE` | Action impossible dans la phase courante (pause comprise) |
| `NOT_ENOUGH_PLAYERS` | Moins de joueurs que le minimum |
| `UNKNOWN_ADVENTURE` | Aventure absente du catalogue |
| `PLAYER_COUNT_MISMATCH` | Nombre de joueurs connectés hors des bornes du jeu (`menu:select`, `game:start`). L'erreur porte `details: { actuel, min, max }`. Pour une aventure, les bornes sont `players.min` et `players.max` de son JSON (Nuit à Malbrume : 6 et 6, un par personnage) ; les autres jeux gardent leur plage fixe (`minPlayers`, `maxPlayers`). Dans le menu, la plage d'« Aventure » est celle du catalogue (`playerRange`, `packages/games/aventure/index.js`) |
| `CHARACTER_TAKEN` | Personnage déjà pris |
| `UNKNOWN_CHARACTER` | Personnage absent de l'aventure |
| `NOT_ALLOWED` | Joueur mort, non concerné, ou choix qui ne lui est pas proposé |
| `STALE` | Étape terminée |
| `HINT_UNAVAILABLE` | Indice pas encore proposé ou déjà pris |
| `RATE_LIMITED` | Réponses trop rapprochées (une toutes les 2 s), ou plus de 40 événements en 2 s sur un même socket |
| `INTERNAL` | Erreur inattendue du serveur (journalisée) |

`BAD_REQUEST` couvre aussi : socket qui n'a ni créé ni rejoint de salle, socket remplacé par une reprise ailleurs, version de `protocol` différente de 1, serveur saturé à la création de salle (après libération, si possible, d'une salle abandonnée dont la partie n'est pas lancée). Une action de joueur envoyée par la télé reçoit `NOT_ALLOWED`.

## 2. Récapitulatif

| Événement | Sens | Émetteur ou destinataire | Phases |
|---|---|---|---|
| `tv:create` | C→S | TV | (création) |
| `tv:resume` | C→S | TV | toutes |
| `player:join` | C→S | téléphone | avant lancement |
| `player:resume` | C→S | téléphone | toutes |
| `player:leave` | C→S | téléphone | avant lancement, `ending` |
| `host:openAdventures` | C→S | hôte | `lobby` |
| `host:back` | C→S | hôte | `adventureSelect`, `characterAssign` |
| `adventure:select` | C→S | hôte | `adventureSelect` |
| `character:mode` | C→S | hôte | `characterAssign` |
| `character:choose` | C→S | téléphone | `characterAssign` |
| `game:start` | C→S | hôte | `characterAssign` |
| `game:skip` | C→S | hôte | `narration`, `reveal`, `death` |
| `game:pause` | C→S | hôte | `narration`, `vote`, `reveal`, `puzzle`, `death` |
| `game:resume` | C→S | hôte | `paused` |
| `game:restart` | C→S | hôte | `ending` |
| `vote:cast` | C→S | téléphone | `vote` |
| `puzzle:answer` | C→S | téléphone | `puzzle` |
| `puzzle:requestHint` | C→S | téléphone | `puzzle` |
| `audio:set` (§14) | C→S | hôte | toutes |
| `audio:set` (§14) | S→C | Salle (appliqué par la TV) | toutes |
| `sound:music` (§14) | S→C | TV | en jeu |
| `session:sync` | S→C | TV ou joueur ciblé qui reprend | toutes |
| `session:replaced` | S→C | ancien socket | toutes |
| `room:state` | S→C | Salle | toutes |
| `room:closed` | S→C | Salle | toutes |
| `player:state` | S→C | Joueur ciblé | toutes |
| `adventure:list` | S→C | Salle | `adventureSelect` |
| `adventure:selected` | S→C | Salle | `characterAssign` |
| `character:state` | S→C | Salle | `characterAssign` |
| `scene:state` | S→C | Salle | en jeu |
| `narration:line` | S→C | Salle | `narration` |
| `secret:reveal` | S→C | Joueur ciblé | en jeu |
| `secret:public` | S→C | TV | en jeu |
| `vote:open` | S→C | TV (sans choix) et chaque joueur ciblé (ses choix) | `vote` |
| `vote:progress` | S→C | Salle | `vote` |
| `vote:closed` | S→C | Salle | `vote` |
| `vote:result` | S→C | Salle, ou TV puis chaque joueur ciblé (§12) | `reveal` |
| `puzzle:open` | S→C | Salle | `puzzle` |
| `puzzle:private` | S→C | Joueur ciblé | `puzzle` |
| `puzzle:wrong` | S→C | Salle | `puzzle` |
| `puzzle:hintAvailable` | S→C | Salle | `puzzle` |
| `puzzle:hint` | S→C | Salle | `puzzle` |
| `puzzle:closed` | S→C | Salle | `puzzle` |
| `menace:update` | S→C | Salle | en jeu |
| `death:announce` | S→C | Salle | `death` |
| `ending:show` | S→C | Salle | `ending` |
| `game:paused` | S→C | Salle | `paused` |
| `game:resumed` | S→C | Salle | reprise |

## 3. Création, arrivée, reconnexion

### `tv:create` (C→S, TV)

```json
{ "protocol": 1 }
```

Accusé :

```json
{ "ok": true, "code": "KFTR", "tvToken": "3f0c6a1e-8a53-4a8e-9d7e-1c2b3a4d5e6f", "joinUrl": "https://game-night-qnj2.onrender.com/?code=KFTR" }
```

Suivi de `room:state`. `joinUrl` est le contenu du QR code.

### `tv:resume` (C→S, TV)

```json
{ "protocol": 1, "code": "KFTR", "tvToken": "3f0c6a1e-8a53-4a8e-9d7e-1c2b3a4d5e6f" }
```

Accusé `{ "ok": true }`, suivi de `session:sync`.

### `player:join` (C→S, téléphone)

```json
{ "protocol": 1, "code": "KFTR", "name": "Camille" }
```

Accusé :

```json
{ "ok": true, "playerId": "p1", "token": "9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9" }
```

Un socket déjà assis dans la salle ne peut pas y prendre une seconde place (`NOT_ALLOWED`). Le code est accepté en minuscules. Suivi de `session:sync` (au nouveau joueur) et `room:state` (salle). Le client garde `code` et `token` dans `localStorage`.

### `player:resume` (C→S, téléphone)

```json
{ "protocol": 1, "code": "KFTR", "token": "9b1d2c3e-4f50-4617-8293-a4b5c6d7e8f9" }
```

Accusé :

```json
{ "ok": true, "playerId": "p1" }
```

Suivi de `session:sync` et `room:state`. À envoyer à chaque `connect` de Socket.IO. Sur `ROOM_NOT_FOUND` ou `BAD_TOKEN`, le client efface son jeton.

### `player:leave` (C→S, téléphone)

```json
{}
```

Libère la place et invalide le jeton. En cours de partie : `WRONG_PHASE`.

### `session:sync` (S→C, TV ou joueur ciblé)

Instantané complet de l'écran courant. Chaque bloc a la même forme que l'événement correspondant, ou vaut `null`. Exemple pour un téléphone qui revient pendant un vote :

```json
{
  "role": "player",
  "room": {
    "code": "KFTR",
    "phase": "vote",
    "resumePhase": null,
    "stepId": 12,
    "menace": 20,
    "adventureId": "mini-cabane",
    "players": [
      { "id": "p1", "name": "Camille", "characterId": "ines", "connected": true, "alive": true, "isHost": true },
      { "id": "p2", "name": "Sacha", "characterId": "tom", "connected": true, "alive": true, "isHost": false }
    ]
  },
  "you": { "playerId": "p1", "name": "Camille", "characterId": "ines", "alive": true, "isHost": true },
  "adventureList": null,
  "adventure": { "id": "mini-cabane", "title": "La Cabane du garde" },
  "characters": null,
  "scene": { "stepId": 11, "sceneId": "porte", "type": "choice", "chapter": null, "title": "La porte", "media": null },
  "line": null,
  "vote": {
    "voteId": "v3",
    "prompt": "Que faites-vous ?",
    "durationMs": 120000,
    "remainingMs": 84000,
    "solo": null,
    "voters": ["p1", "p2"],
    "votedPlayerIds": ["p2"],
    "canVote": true,
    "choices": [
      { "id": "barricader", "label": "Barricader la porte", "reserved": false },
      { "id": "sortir", "label": "Sortir voir", "reserved": false }
    ],
    "yourChoiceId": null
  },
  "voteResult": null,
  "puzzle": null,
  "secrets": [{ "secretId": "s1", "text": "Tu as vu une silhouette entre les arbres." }],
  "death": null,
  "ending": null
}
```

Pour la télé : `role` = `"tv"`, `you` et `secrets` valent `null`, et `vote` ne contient ni `canVote`, ni `choices`, ni `yourChoiceId`. Pour un téléphone, `puzzle` contient aussi `privateClues` (les siens).

En pause, `room.phase` vaut `"paused"`, `room.resumePhase` désigne la phase gelée et les blocs de cette phase sont remplis.

### `session:replaced` (S→C, ancien socket)

Le même jeton a été repris ailleurs (second onglet). L'ancien client s'arrête et ne se reconnecte pas.

```json
{ "reason": "resumed_elsewhere" }
```

### `room:state` (S→C, Salle)

Émis à chaque changement de joueurs, de connexion, d'hôte ou de phase.

```json
{
  "code": "KFTR",
  "phase": "lobby",
  "resumePhase": null,
  "stepId": 1,
  "menace": 0,
  "adventureId": null,
  "players": [
    { "id": "p1", "name": "Camille", "characterId": null, "connected": true, "alive": true, "isHost": true }
  ]
}
```

### `room:closed` (S→C, Salle)

```json
{ "reason": "expired" }
```

### `player:state` (S→C, Joueur ciblé)

Émis quand le personnage, la vie ou le rôle d'hôte du joueur change.

```json
{ "playerId": "p2", "name": "Sacha", "characterId": "tom", "alive": false, "isHost": false }
```

## 4. Choix de l'aventure et des personnages

### `host:openAdventures` (C→S, hôte)

```json
{}
```

### `host:back` (C→S, hôte)

```json
{}
```

### `adventure:list` (S→C, Salle)

Résumés produits par `summarizeAdventure()`.

```json
{
  "adventures": [
    {
      "id": "mini-cabane",
      "title": "La Cabane du garde",
      "subtitle": "Mini-aventure d'exemple",
      "summary": "Deux randonneurs se réfugient dans une cabane.",
      "cover": null,
      "contentWarning": "Peur légère.",
      "durationMinutes": { "min": 5, "max": 10 },
      "players": { "min": 2, "max": 3 },
      "assignmentModes": ["random", "choice"],
      "characters": [
        { "id": "ines", "name": "Inès", "description": "Infirmière, calme et méthodique.", "color": "#4FC3F7", "portrait": null }
      ]
    }
  ]
}
```

### `adventure:select` (C→S, hôte)

```json
{ "adventureId": "mini-cabane" }
```

### `adventure:selected` (S→C, Salle)

`adventure` est le résumé complet, de même forme que dans `adventure:list`. Suivi de `character:state`.

```json
{
  "adventure": {
    "id": "mini-cabane",
    "title": "La Cabane du garde",
    "subtitle": null,
    "summary": "Deux randonneurs se réfugient dans une cabane.",
    "cover": null,
    "contentWarning": "Peur légère.",
    "durationMinutes": { "min": 5, "max": 10 },
    "players": { "min": 2, "max": 3 },
    "assignmentModes": ["random", "choice"],
    "characters": [
      { "id": "ines", "name": "Inès", "description": "Infirmière, calme et méthodique.", "color": "#4FC3F7", "portrait": null }
    ]
  }
}
```

### `character:mode` (C→S, hôte)

`random` ou `choice`, parmi `assignmentModes`. Le mode initial est `choice` s'il est permis, sinon `random`. Changer de mode efface les choix.

```json
{ "mode": "choice" }
```

### `character:choose` (C→S, téléphone)

`null` libère le personnage. Refusé en mode `random`.

```json
{ "characterId": "ines" }
```

### `character:state` (S→C, Salle)

```json
{
  "mode": "choice",
  "assignments": [
    { "characterId": "ines", "playerId": "p1" },
    { "characterId": "tom", "playerId": null },
    { "characterId": "lea", "playerId": null }
  ]
}
```

### `game:start` (C→S, hôte)

Les joueurs sans personnage en reçoivent un au hasard (tous, en mode `random`). Le serveur émet alors `character:state`, `player:state`, `room:state`, puis la première scène.

```json
{}
```

## 5. Scène et narration

### `scene:state` (S→C, Salle)

Émis à chaque entrée dans une scène.

```json
{
  "stepId": 5,
  "sceneId": "arrivee",
  "type": "narration",
  "chapter": "Prologue",
  "title": "La cabane",
  "media": { "background": "backgrounds/cabane-nuit.jpg", "music": null, "ambience": "sounds/vent.mp3", "sfx": null }
}
```

### `narration:line` (S→C, Salle)

Une ligne à la fois, cadencée par le serveur. La télé l'affiche ; le téléphone invite à regarder la télé. Sert aussi aux lignes d'un choix, d'une issue d'énigme et d'un palier de Menace.

```json
{ "stepId": 6, "index": 1, "total": 2, "speaker": "tom", "text": "Il y a de la lumière… mais personne ne répond.", "mood": "tendu", "durationMs": 4850 }
```

### `game:skip` (C→S, hôte)

En narration, passe tout le bloc de lignes en cours. En révélation ou mort, passe l'écran.

```json
{ "stepId": 6 }
```

`stepId` est celui du dernier `narration:line`, `vote:result` ou `death:announce` reçu.

### `secret:reveal` (S→C, Joueur ciblé)

Information à lire à voix haute. Conservée sur le téléphone.

```json
{ "secretId": "s1", "text": "Tu as vu une silhouette entre les arbres. Dis-le aux autres." }
```

### `secret:public` (S→C, TV)

Secret dont le destinataire manque et dont le repli est `tv`.

```json
{ "secretId": "s2", "text": "Une silhouette se déplace entre les arbres." }
```

### `menace:update` (S→C, Salle)

```json
{ "menace": 40, "delta": 10, "reason": "wrong_answer" }
```

`reason` : `effect`, `wrong_answer` ou `hint`.

## 6. Vote

### `vote:open` (S→C, TV puis chaque joueur ciblé)

Le serveur envoie deux variantes. **À la TV, sans aucun choix** :

```json
{
  "voteId": "v3",
  "prompt": "Que faites-vous ?",
  "durationMs": 120000,
  "remainingMs": 120000,
  "solo": null,
  "voters": ["p1", "p2"],
  "votedPlayerIds": []
}
```

**À chaque téléphone**, avec les seuls choix qui le concernent :

```json
{
  "voteId": "v3",
  "prompt": "Que faites-vous ?",
  "durationMs": 120000,
  "remainingMs": 120000,
  "solo": null,
  "voters": ["p1", "p2"],
  "votedPlayerIds": [],
  "canVote": true,
  "choices": [
    { "id": "barricader", "label": "Barricader la porte", "reserved": false },
    { "id": "sortir", "label": "Sortir voir", "reserved": false },
    { "id": "soigner", "label": "Inès soigne la cheville de Tom", "reserved": true }
  ]
}
```

- Décision solitaire : `solo` = `{ "playerId": "p2", "characterId": "tom" }` ; seul ce joueur a `canVote: true` et une liste non vide.
- Joueur mort : `canVote: false`, `choices: []`.

### `vote:cast` (C→S, téléphone)

Renvoyer un autre `choiceId` modifie le vote tant qu'il est ouvert.

```json
{ "voteId": "v3", "choiceId": "barricader" }
```

### `vote:progress` (S→C, Salle)

Qui a voté, **jamais pour quoi**.

```json
{ "voteId": "v3", "voters": ["p1", "p2"], "votedPlayerIds": ["p2"] }
```

### `vote:closed` (S→C, Salle)

Les boutons se désactivent.

```json
{ "voteId": "v3", "reason": "all_voted" }
```

`reason` : `all_voted`, `timeout` ou `story` (choix imposé par `soloFallback`, sans vote).

### `vote:result` (S→C, Salle)

Suit immédiatement `vote:closed`.

```json
{
  "stepId": 13,
  "voteId": "v3",
  "tally": [
    { "choiceId": "barricader", "label": "Barricader la porte", "count": 1, "playerIds": ["p1"] },
    { "choiceId": "sortir", "label": "Sortir voir", "count": 1, "playerIds": ["p2"] }
  ],
  "winnerChoiceId": "sortir",
  "method": "tie",
  "tiebreak": { "animation": "coin", "among": ["barricader", "sortir"] },
  "durationMs": 9000
}
```

| `method` | Sens | `tiebreak` |
|---|---|---|
| `majority` | Le plus voté | `null` |
| `tie` | Égalité tirée au hasard | `coin` (2 choix) ou `roulette` (3 et plus) |
| `no_vote` | Personne n'a voté : tirage parmi tous les choix | idem ; `null` s'il n'y a qu'un choix |
| `reserved` | Choix réservé sélectionné | `null`, ou tirage entre plusieurs choix réservés |
| `story` | Imposé ou tiré par `soloFallback` | `roulette` si tiré, sinon `null` |

Le résultat est décidé avant l'animation : la télé ne fait que le mettre en scène. `tally` liste les choix ouverts, y compris à zéro voix ; un choix réservé n'y figure que s'il a reçu une voix ou gagné.

### Actions personnelles (v2)

Règles : [`architecture.md`](architecture.md) §14. Une action personnelle se joue **pendant** le vote du groupe ; elle ne compte pas comme un vote et ne retarde jamais sa clôture. Les offres partent dans le `vote:open` du seul joueur concerné ; la télé n'en reçoit ni la liste ni le nombre.

Champs ajoutés au `vote:open` **d'un joueur** (jamais à celui de la télé) :

```json
{
  "personalActions": [
    { "id": "fouiller-buffet", "label": "Je fouille le buffet", "risk": "moyen", "riskHint": "Les tiroirs grincent : ça peut s'entendre dehors." }
  ],
  "yourActionId": null
}
```

Un personnage sans joueur n'a aucune offre : son action n'est envoyée à personne et ne bloque rien.

#### `action:perform` (C→S, téléphone)

```json
{ "voteId": "v3", "actionId": "fouiller-buffet" }
```

Accusé : `{ "ok": true, "resultId": "a1", "announce": "private" }`. Erreurs : `STALE` (vote clos ou autre `voteId`), `WRONG_PHASE` (pause), `NOT_ALLOWED` (action non proposée à ce joueur, ou joueur mort), `ALREADY_DONE` (une action par joueur et par vote), `BAD_REQUEST` (charge utile invalide).

#### `action:result` (S→C, Joueur ciblé)

Toujours envoyé à l'acteur seul, quel que soit le mode d'annonce. Conservé dans `session:sync.actionResults`.

```json
{ "resultId": "a1", "voteId": "v3", "actionId": "fouiller-buffet", "label": "Je fouille le buffet", "text": "Sous les torchons, tu trouves le carnet du gardien.", "announce": "private" }
```

#### `action:announce` (S→C, TV)

Seulement si l'issue porte `announce: "tv"`. Conservé pendant le vote et la révélation dans `session:sync.actionAnnouncements` (télé).

```json
{ "voteId": "v3", "resultId": "a2", "characterId": "lea", "name": "Léa", "text": "Un visage apparaît derrière la vitre.", "sfx": "sfx_verre_brise" }
```

#### `action:expired` (S→C, Joueur ciblé)

À la clôture du vote (tous ont voté, minuteur écoulé ou décision imposée), chaque joueur qui avait des offres sans en jouer aucune est prévenu. Une action envoyée ensuite reçoit `STALE`.

```json
{ "voteId": "v3", "actionIds": ["fouiller-buffet", "regarder-fenetre"] }
```

#### Conséquences

| Effet de l'issue | Message | Destinataire |
|---|---|---|
| `giveItem`, `takeItem` | `inventory:update` `{ items: [{ id, name, description, image, examined, examineText, shown }], message? }` | Détenteur seul (ancien et nouveau) |
| `secret` (indice) | `secret:reveal` | Joueur ciblé (`@actor` = l'acteur) |
| `menace`, `setMenace` | `menace:update` avec `reason: "action"` | Salle (ADR-14) |
| `wound`, `heal` | `room:state` (`players[].wounded`) et `player:state` (`wounded`) du blessé | Salle, puis joueur ciblé |
| `kill` | Différée : `death:announce` juste après la révélation du vote, avant la narration du choix gagnant | Salle |

À la mort d'un détenteur, ses objets passent à un personnage vivant joué tiré au hasard (`inventory:update` à l'ancien et au nouveau détenteur, ADR-11). `session:sync` d'un joueur porte aussi `inventory` ; celui de la télé porte `shownItems` (objets montrés seulement).

### Objets (v2)

Règles : [`architecture.md`](architecture.md) §15. Examiner et montrer sont possibles dans toutes les phases de jeu (narration, vote, révélation, énigme, mort), **hors pause** (`WRONG_PHASE`). Un objet qu'on ne détient pas, un objet inconnu ou un personnage mort donnent `NOT_ALLOWED`, sans dire si l'objet existe. Une charge utile invalide donne `BAD_REQUEST`.

#### `inventory:update` (S→C, Joueur ciblé)

Liste complète des objets du joueur, à remplacer telle quelle. `message` (facultatif) : texte privé (objet trouvé, hérité).

```json
{
  "items": [
    { "id": "carnet", "name": "Carnet du gardien", "description": "Un carnet relié de cuir.", "image": "carnet", "examined": false, "examineText": null, "shown": false }
  ],
  "message": "Tu glisses le carnet dans ta poche."
}
```

`examineText` vaut `null` tant que ce joueur n'a pas examiné l'objet. `image` est une clé : `images/<aventure>/items/<clé>.png`.

#### `item:examine` (C→S, téléphone)

```json
{ "itemId": "carnet" }
```

Accusé, au seul détenteur :

```json
{ "ok": true, "itemId": "carnet", "name": "Carnet du gardien", "description": "Un carnet relié de cuir.", "image": "carnet", "examineText": "Dernière page : « lire l'année à l'envers »." }
```

Au premier examen, le détenteur reçoit aussi `inventory:update` (`examined: true`, `examineText` rempli). Rien ne part à la télé ni aux autres joueurs.

#### `item:show` (C→S, téléphone)

```json
{ "itemId": "carnet" }
```

Accusé : `{ "ok": true, "itemId": "carnet" }`. Le joueur garde l'objet. On peut le remontrer : la télé l'affiche de nouveau.

#### `item:shown` (S→C, Salle)

Jamais d'`examineText`. `byPlayerId` et `byCharacterId` valent `null` pour un objet montré d'office (repli `tv`).

```json
{ "itemId": "carnet", "name": "Carnet du gardien", "description": "Un carnet relié de cuir.", "image": "carnet", "byPlayerId": "p1", "byCharacterId": "ines" }
```

La première fois, le détenteur reçoit aussi `inventory:update` (`shown: true`). Pendant une énigme, `item:shown` est suivi de `puzzle:clue` pour chaque indice télé lié à cet objet.

## 7. Énigme

### `puzzle:open` (S→C, Salle)

```json
{
  "puzzleId": "z1",
  "title": "Le cadenas",
  "prompt": "Trouvez le code à 4 chiffres du cadenas.",
  "answerType": "code",
  "answerLength": 4,
  "tvClues": [{ "text": "Une photo encadrée : « Promotion des gardes forestiers ».", "image": "clues/photo.jpg" }],
  "durationMs": 180000,
  "remainingMs": 180000,
  "errors": 0,
  "hintAvailable": false,
  "hintCost": 15,
  "hint": null
}
```

Les indices privés repliés sur `tv` sont ajoutés à `tvClues`.

Chaque indice télé porte aussi `item` et `about` (v2, `null` sinon) : `{ "text", "image", "item": "cle", "about": "ines" }`. `about` : la télé affiche le portrait de ce personnage. Un indice lié à un objet (`item`) est **absent** de `puzzle:open` tant que l'objet n'a pas été montré ; s'il l'a été avant l'ouverture, il y figure directement.

### `puzzle:clue` (S→C, Salle)

Un indice télé lié à un objet apparaît, juste après le `item:shown` de cet objet. Il est ensuite conservé dans `tvClues` (`session:sync`).

```json
{ "puzzleId": "z1", "clue": { "text": "Sur la clé, un nombre gravé.", "image": null, "item": "cle", "about": null } }
```

### `puzzle:private` (S→C, Joueur ciblé)

**Uniquement au téléphone concerné**, jamais à la salle ni à la TV. Un joueur sans indice ne reçoit rien.

Indice `holderOf` (v2) : envoyé au joueur qui détient l'objet à l'ouverture (sinon `fallback`). Si l'objet change de main pendant l'énigme, le nouveau détenteur reçoit un `puzzle:private` avec **sa liste complète** d'indices, à remplacer telle quelle.

```json
{ "puzzleId": "z1", "privateClues": [{ "text": "Au dos de la photo : « 19.. ».", "image": null }] }
```

### `puzzle:answer` (C→S, téléphone)

```json
{ "puzzleId": "z1", "answer": "1978" }
```

Accusé (`ok: true` signifie « reçue », `correct` donne le verdict) :

```json
{ "ok": true, "correct": false }
```

### `puzzle:wrong` (S→C, Salle)

Suivi de `menace:update`.

```json
{ "puzzleId": "z1", "playerId": "p2", "answer": "1978", "errors": 1 }
```

### `puzzle:hintAvailable` (S→C, Salle)

Émis quand le nombre d'erreurs atteint `afterErrors` (3 par défaut).

```json
{ "puzzleId": "z1", "menaceCost": 15 }
```

### `puzzle:requestHint` (C→S, téléphone)

```json
{ "puzzleId": "z1" }
```

### `puzzle:hint` (S→C, Salle)

Indice payant, affiché à tous. Suivi de `menace:update`.

```json
{ "puzzleId": "z1", "text": "Assemblez les deux moitiés de l'année.", "menaceCost": 15, "requestedBy": "p1" }
```

### `puzzle:closed` (S→C, Salle)

```json
{ "puzzleId": "z1", "outcome": "solved", "solverPlayerId": "p1" }
```

`outcome` : `solved` ou `timeout` (`solverPlayerId` vaut alors `null`).

## 8. Mort et fin

### `death:announce` (S→C, Salle)

Un événement par personnage tué. Le joueur concerné reçoit aussi `player:state` avec `alive: false`.

```json
{
  "stepId": 18,
  "characterId": "tom",
  "playerId": "p2",
  "text": "Une ombre surgit de la fenêtre.",
  "media": null,
  "survivors": 2,
  "durationMs": 6000
}
```

`playerId` vaut `null` pour un personnage non joué.

### `ending:show` (S→C, Salle)

```json
{
  "endingId": "survivants",
  "title": "Les survivants",
  "tone": "amere",
  "lines": [{ "speaker": null, "text": "Les secours arrivent. Pas pour tout le monde.", "mood": null }],
  "media": null,
  "characters": [
    { "characterId": "ines", "playerId": "p1", "alive": true },
    { "characterId": "tom", "playerId": "p2", "alive": false },
    { "characterId": "lea", "playerId": null, "alive": true }
  ]
}
```

### `game:restart` (C→S, hôte)

Retour au `lobby` avec les mêmes joueurs. Le serveur émet `room:state` et `player:state`.

```json
{}
```

## 9. Pause et reprise

### `game:pause` (C→S, hôte)

```json
{}
```

### `game:paused` (S→C, Salle)

`remainingMs` vaut `null` hors `vote` et `puzzle`.

```json
{ "resumePhase": "vote", "remainingMs": 84000, "byPlayerId": "p1" }
```

### `game:resume` (C→S, hôte)

```json
{}
```

### `game:resumed` (S→C, Salle)

Les clients relancent leur compte à rebours avec `remainingMs`. Une narration reprend à la ligne interrompue (`narration:line` réémis) ; une révélation ou une mort reprend pour sa durée complète.

```json
{ "phase": "vote", "remainingMs": 84000 }
```

## 10. Ordre d'émission

À chaque changement de phase, `room:state` est émis **en premier**, puis les événements de la nouvelle étape.

| Moment | Séquence |
|---|---|
| Nouvelle scène | `room:state`, `scene:state`, `secret:reveal`, `narration:line`… |
| Ouverture d'un vote | `room:state`, `vote:open` |
| Clôture d'un vote | `vote:closed`, `room:state`, `vote:result` |
| Ouverture d'une énigme | `room:state`, `puzzle:open`, `puzzle:private` |
| Mauvaise réponse | `puzzle:wrong`, `menace:update`, `puzzle:hintAvailable` (si seuil atteint) |
| Fin d'une énigme | `puzzle:closed`, puis la suite |
| Mort | `room:state`, `death:announce`, `player:state` |

## 11. Reconnexion et absence

1. Coupure : le serveur émet `room:state` (`connected: false`).
2. Après 15 s, le joueur n'est plus attendu au vote ; cela peut clore le vote.
3. Après 60 s, si c'était l'hôte, le rôle est transmis (`room:state`, `player:state`).
4. Retour : `player:resume` ou `tv:resume`, puis `session:sync`. Le joueur retrouve son personnage, son vote, ses indices et ses secrets.

## 12. Contexte et variantes (v2)

Ces champs s'ajoutent aux événements du §6. Ils figurent aussi dans le bloc `vote` de `session:sync`.

| Destinataire | Champ de `vote:open` |
|---|---|
| TV | `context` : le contexte long (`context.tv` de la scène), ou `null` |
| Téléphone | `context` : la phrase courte (`context.phone`), ou `null` |

**Variantes.** La liste `choices` est construite joueur par joueur. Un choix qui vise son personnage porte le libellé à la 1re personne, ou est absent s'il est masqué. L'`id` du choix ne change pas : `vote:cast` et le dépouillement sont les mêmes pour tous. Voter un choix masqué : `NOT_ALLOWED`. Un joueur à qui tous les choix sont masqués reçoit `canVote: false` et n'est pas attendu.

**Révélation.** Quand un libellé à la 1re personne concerne un joueur de la salle, `vote:result` n'est pas diffusé à la salle : la TV reçoit les libellés communs et chaque téléphone sa propre version. Le bloc `voteResult` de `session:sync` suit la même règle. Un choix masqué à un joueur vivant ne figure dans `tally` que s'il a reçu une voix ou gagné.

## 13. Images (v2)

`scene:state` et `ending:show` portent `imageKey` (identifiant d'image) et `image` (chemin relatif à `assets/`) :

```json
{ "sceneId": "veillee", "imageKey": "salon-veillee", "image": "images/veillee-test/scenes/salon-veillee.jpg" }
```

Sans `image` dans l'aventure, la clé vaut l'identifiant de la scène, ou `fin-<id>` pour une fin. Le bloc `scene` (ou `ending`) de `session:sync` porte les mêmes champs.

## 14. Son de la télé (v2)

### Repères

`scene:state` et `ending:show` portent `sound` :

```json
{ "ambience": "amb_cheminee", "music": "mus_calme", "sfx": "sfx_porte_grince", "menaceTier": 0 }
```

`ambience` et `music` sont des boucles ; `sfx` se joue une fois (`null` s'il n'y en a pas). `menaceTier` est le rang du palier de Menace à partir de 0 (`-1` sous le premier palier). Les effets ponctuels sont aussi portés par `narration:line.sfx`, `death:announce.sfx` et `action:announce.sfx`.

### `sound:music` (S→C, TV)

Émis quand la musique ou le palier de Menace change en dehors d'un `scene:state` ou d'un `ending:show`.

```json
{ "music": "mus_tension", "menaceTier": 1, "menace": 45 }
```

### `audio:set` (C→S, hôte)

`volume` (entier de 0 à 100) et/ou `muted` (booléen), au moins l'un des deux. Possible dans toutes les phases, pause comprise.

```json
{ "volume": 30 }
```

Accusé : `{ "ok": true, "volume": 30, "muted": false }`. Refus : `NOT_HOST` (joueur non hôte), `NOT_ALLOWED` (télé), `BAD_REQUEST` (valeur invalide).

### `audio:set` (S→C, Salle)

Réglage complet, que la TV applique.

```json
{ "volume": 30, "muted": false }
```

`session:sync` porte `audio` (même forme, défaut `80` et `false`) pour tous, et `sound` (`ambience`, `music`, `menaceTier`) pour la TV seulement ; `sound` vaut `null` hors partie et pour les téléphones. Le réglage est conservé d'une partie à l'autre dans la même salle.

## 15. Liste des repères sonores (v2)

Fichier attendu : `assets/sounds/<repère>.mp3`. La liste fermée fait foi dans `adventures/schema.json`.

| Type | Repères |
|---|---|
| Ambiances | `amb_aucune`, `amb_vent`, `amb_pluie`, `amb_orage`, `amb_chalet`, `amb_cheminee`, `amb_cave`, `amb_lac`, `amb_voiture` |
| Musiques | `mus_aucune`, `mus_accueil`, `mus_calme`, `mus_tension`, `mus_danger`, `mus_poursuite`, `mus_fin_victoire`, `mus_fin_amere`, `mus_fin_tragique`, `mus_fin_mystere` |
| Effets d'histoire | `sfx_porte_grince`, `sfx_porte_claque`, `sfx_coups_porte`, `sfx_verre_brise`, `sfx_pas_neige`, `sfx_pas_plancher`, `sfx_branche_casse`, `sfx_cri`, `sfx_respiration`, `sfx_tonnerre`, `sfx_telephone`, `sfx_radio`, `sfx_moteur_refuse`, `sfx_moteur_demarre`, `sfx_cle_serrure`, `sfx_lame`, `sfx_chute`, `sfx_loup`, `sfx_coeur` |

Effets système, déclenchés par la télé elle-même (jamais écrits dans une aventure) :

| Repère | Moment |
|---|---|
| `sfx_sys_revelation_vote` | `vote:result` |
| `sfx_sys_cadenas` | `puzzle:closed` avec `outcome: "solved"` |
| `sfx_sys_mort` | `death:announce` (en plus du `sfx` éventuel de l'événement) |

Le manifeste `assets/sounds/sounds.json` donne pour chaque repère : `id`, `fichier`, `type` (`ambiance`, `musique`, `effet`), `boucle` et `volume` conseillé (0 à 100, à multiplier par le volume de la salle). Pour les boucles, il ajoute `debutBoucle` et `finBoucle` en secondes : la télé doit boucler entre ces deux points (Web Audio, `loop`, `loopStart`, `loopEnd`). Une simple balise `<audio loop>` rejouerait la marge et ferait entendre un raccord.

## 16. Plateforme multi-jeux : menu, jeux, scores

La salle survit aux parties. Après avoir rejoint, l'hôte choisit un **jeu** et ses **réglages** sur son téléphone ; en fin de partie, il ramène le groupe au **menu** sans quitter la salle. Joueurs, jetons et scores sont conservés. Le contrat des modules de jeu est décrit dans `docs/architecture.md` §20.

L'aventure garde tous ses événements (§4 à §15). Les autres modules passent par `game:action`, `game:state` et `game:private`.

### Récapitulatif

| Événement | Sens | Qui | Rôle |
|---|---|---|---|
| `menu:list` | C→S | joueur | Liste des jeux (accusé `{ ok, games }`) |
| `menu:select` | C→S | hôte | Choisit un jeu et ses réglages depuis le menu |
| `menu:highlight` | C→S puis S→C | hôte, puis Salle | Jeu que l'hôte regarde dans le menu, mis en avant sur la télé |
| `menu:return` | C→S | hôte | Revient au menu (fin de partie, ou aventure pas encore lancée) |
| `game:action` | C→S | joueur | Action de jeu d'un module autre que l'aventure |
| `game:selected` | S→C | Salle | Jeu choisi, avec ses réglages validés |
| `game:state` | S→C | Salle | Vue publique du module actif (télé et téléphones) |
| `game:private` | S→C | **Joueur ciblé** | Vue privée du module actif, pour ce seul joueur |
| `scores:update` | S→C | Salle | Points gagnés à la fin d'une partie et totaux cumulés |
| `menu:opened` | S→C | Salle | Retour au menu, avec la liste des jeux |

### Liste des jeux (`games`)

Elle figure dans l'accusé de `tv:create`, dans `session:sync`, dans `menu:opened` et dans l'accusé de `menu:list`.

```json
[
  {
    "id": "aventure", "name": "Aventure", "description": "…", "minPlayers": 6, "maxPlayers": 6, "duration": "45–60 min", "image": "images/nuit-a-malbrume/menu.jpg",
    "settings": [
      { "id": "adventureId", "label": "Aventure", "type": "select", "min": null, "max": null,
        "options": [{ "value": "nuit-a-malbrume", "label": "Nuit à Malbrume" }], "default": null, "optional": true },
      { "id": "assignMode", "label": "Personnages", "type": "select", "options": [{ "value": "random", "label": "Au hasard" }, { "value": "choice", "label": "Au choix" }], "default": null, "optional": true }
    ]
  }
]
```

Types de réglage : `integer` (avec `min` et `max`), `select` (avec `options`) et `boolean`. Un réglage absent prend sa valeur `default`. S'il n'a pas de défaut et n'est pas `optional`, il est obligatoire.

### `menu:select` (C→S, hôte)

```json
{ "gameId": "aventure", "settings": { "adventureId": "nuit-a-malbrume", "assignMode": "choice" } }
```

Accusé : `{ "ok": true, "gameId": "aventure" }`. Le serveur vérifie, dans cet ordre :

1. l'expéditeur est l'hôte (`NOT_HOST`) ;
2. la salle est au menu (`WRONG_PHASE`) ;
3. le jeu existe (`UNKNOWN_GAME`) ;
4. le nombre de joueurs est compris entre `minPlayers` et `maxPlayers` du jeu (`PLAYER_COUNT_MISMATCH`) ;
5. les réglages sont valides : clés connues, types et bornes (`BAD_REQUEST`).

**Aventure.** `menu:select` remplace `host:openAdventures`, qui reste accepté. Sans `adventureId`, la salle passe en `adventureSelect`. Avec `adventureId`, elle passe en `characterAssign`, et `assignMode` s'applique s'il est fourni. Ensuite, le déroulement ne change pas (§4 à §15).

**Autre module.** Le serveur émet `game:selected`, puis `room:state` avec `phase: "game"`, puis `game:state` à la salle et un `game:private` par joueur.

### `menu:highlight` (C→S hôte, puis S→C Salle)

```json
{ "gameId": "aventure" }
```

L'hôte ouvre la fiche d'un jeu sur son téléphone (`gameId: null` quand il revient à la liste). Le serveur vérifie que l'expéditeur est l'hôte (`NOT_HOST`), que la salle est au menu (`WRONG_PHASE`) et que le jeu existe (`UNKNOWN_GAME`), puis émet `menu:highlight` `{ gameId }` à toute la salle. La valeur courante figure aussi dans `room:state.menuHighlight` ; elle repasse à `null` au lancement d'un jeu et au retour au menu. Accusé : `{ "ok": true }`.

### `game:action` (C→S, joueur)

```json
{ "type": "VOTE", "data": { "choiceId": "nord" } }
```

`type` est un identifiant de 1 à 64 caractères, que le module doit déclarer dans `actions`. `data` est un objet simple, validé par le module. Accusé : `{ "ok": true, ... }`, avec les champs `ack` éventuels du module. Refus possibles :

- `WRONG_PHASE` : aucun module en cours ;
- `BAD_REQUEST` : action inconnue du module ;
- un code propre au module.

### `game:state` (S→C, Salle)

```json
{ "gameId": "sondage", "view": { "...": "vue publique du module" } }
```

Il est émis après chaque action, minuteur ou changement de présence traité par le module. La vue publique ne contient **jamais** d'information réservée à un joueur. Les échéances y figurent en temps absolu (horloge du serveur, ms).

### `game:private` (S→C, Joueur ciblé)

```json
{ "gameId": "sondage", "view": { "secretWord": "LANTERNE", "myChoiceId": null } }
```

Il n'est envoyé qu'au salon `player:<code>:<playerId>`, qui ne contient que le socket courant du joueur, et seulement quand sa vue a changé. `session:sync` en porte la dernière version (`gamePrivate`).

### `scores:update` (S→C, Salle)

```json
{ "gameId": "aventure", "name": "Aventure", "gained": { "p1": 10, "p2": 0 }, "totals": { "p1": 13, "p2": 2 } }
```

Il est émis une fois par partie, quand elle se termine (pour l'aventure : à `ending:show`). Les totaux s'additionnent d'un jeu à l'autre tant que la salle existe. Un joueur qui quitte la salle perd ses points. Barème de l'aventure : 10 points par joueur dont le personnage survit.

### `menu:return` (C→S, hôte)

Charge utile vide. Le retour au menu est accepté :

- quand la partie du module actif est terminée ;
- pour l'aventure, en `ending` (comme `game:restart`) et avant le lancement (`adventureSelect`, `characterAssign`).

Sinon, le refus est `WRONG_PHASE`. Le serveur émet `room:state` (`phase: "lobby"`, `menu: true`), puis `menu:opened` `{ games }`.

### Champs ajoutés à `room:state` et `session:sync`

`room:state` (et `session:sync.room`) :

| Champ | Contenu |
|---|---|
| `phase` | `"game"` pendant un module autre que l'aventure ; sinon, la phase de l'aventure (`lobby` = menu) |
| `menu` | `true` quand la salle est au menu |
| `menuHighlight` | identifiant du jeu regardé par l'hôte dans le menu, ou `null` |
| `game` | `{ id, name, settings, over }` du jeu en cours (aventure comprise), ou `null` au menu |
| `scores` | `{ [playerId]: points }` cumulés |

`session:sync` ajoute `games`, `menu`, `game`, `scores`, `gameState` (vue publique du module actif, ou `null`) et `gamePrivate` (vue privée de ce joueur, `null` pour la télé). `deadline` est celle du minuteur du module actif s'il y en a un. La reprise par jeton (`player:resume`, `tv:resume`) renvoie donc l'état complet dans tous les états : menu, aventure, autre jeu, fin de partie.

### Pendant un module autre que l'aventure

- `player:join` est refusé (`GAME_IN_PROGRESS`), jusqu'au retour au menu.
- `player:leave` est refusé (`WRONG_PHASE`) tant que la partie n'est pas terminée.
- Les événements de l'aventure (§4 à §13) sont refusés (`WRONG_PHASE`), sauf `audio:set`.
- Coupure, absence après 15 s et transmission du rôle d'hôte fonctionnent comme dans l'aventure (§11). Le module en est prévenu, pour ne plus attendre le vote d'un absent.

### Information secrète

Les événements `secret:reveal`, `puzzle:private`, `action:result`, `action:expired`, `inventory:update`, `player:state` et `game:private` ne partent **que** vers le salon d'un joueur. Le serveur refuse d'émettre l'un d'eux vers la salle ou la télé (`PRIVATE_EVENTS` dans `packages/server/src/rooms.js`). Le test `packages/server/test/secrets-generiques.test.js` le vérifie pour tous les jeux.

## 17. Les Loups de Malbrume (module `loups`)

Le module est dans `packages/games/loups/`. `moteur.js` est le moteur pur (horloge et aléa injectés), `index.js` est l'adaptateur au contrat de module et `content/loups.json` contient les rôles, les répartitions proposées de 5 à 12 joueurs, les durées fixes et la narration. Il se joue de 5 à 12 joueurs.

**Attention :** la salle accepte aujourd'hui 6 joueurs au plus (`RULES.MAX_PLAYERS`, la règle de l'aventure). Au-delà, il faut relever la capacité de la salle.

### Réglages (`menu:select`)

| Réglage | Type | Défaut | Rôle |
|---|---|---|---|
| `composition` | `proposee` \| `personnalisee` | `proposee` | Répartition du JSON selon le nombre de joueurs, ou rôles choisis par l'hôte |
| `loups` | entier 1 à 4 | 2 | Nombre de loups (rôles choisis) |
| `voyante`, `sorciere`, `chasseur`, `cupidon` | booléens | oui, oui, oui, non | Rôles spéciaux (rôles choisis) ; le reste est villageois |
| `nuitSecondes` | 15 à 60 | 25 | Durée de **chaque** étape de nuit |
| `debatSecondes` | 30 à 300 | 120 | Débat du jour |
| `voteSecondes` | 30 à 180 | 120 | Vote d'élimination |

Une composition impossible est refusée en `BAD_REQUEST` : trop de rôles, ou des loups aussi nombreux que les villageois.

### Phases (`view.phase`)

`prelude` (15 s) → `nuit` (étapes `cupidon` la 1re nuit seulement, puis `voyante`, `loups` et `sorciere`) → `aube` (10 s) → [`chasseur` (30 s) → `tir` (8 s)] → `debat` → `vote` → `verdict` (10 s) → [`chasseur` → `tir`] → `nuit` … → `fin`.

**Discrétion :** chaque étape de nuit dure exactement `nuitSecondes` et a toujours lieu, même si le rôle est absent, mort ou a déjà agi. Aucune action ne clôt une étape en avance. La durée d'une nuit ne trahit donc rien.

### Actions (`game:action`)

| `type` | `data` | Qui, quand |
|---|---|---|
| `CUPIDON` | `{ premierId, secondId }` | Cupidon vivant, étape `cupidon`, une fois |
| `VOYANTE` | `{ targetId }` | Voyante vivante, étape `voyante`, une fois par nuit |
| `LOUPS` | `{ targetId }` | Loup vivant, étape `loups` ; le vote peut changer jusqu'à la fin de l'étape (moteur de vote commun ; égalité ou absence de vote : hasard) |
| `POTION_VIE` | `{}` | Sorcière vivante, étape `sorciere`, une fois par partie |
| `POTION_MORT` | `{ targetId }` | Sorcière vivante, étape `sorciere`, une fois par partie |
| `CHASSEUR` | `{ targetId }` | Chasseur qui vient de mourir, phase `chasseur` |
| `VOTE` | `{ targetId }` | Joueur vivant, phase `vote` ; clôture dès que tous les vivants présents ont voté |
| `PASSER_DEBAT` | `{}` | Hôte, phase `debat` |

Les refus possibles sont `WRONG_PHASE`, `NOT_ALLOWED`, `NOT_HOST` et `BAD_REQUEST`.

### Vue publique (`game:state`, télé et salle)

Elle contient `phase`, `step`, `night`, `day`, `deadline` (absolue), `narration`, `composition` et `players` (`{ id, name, alive, role }`). `role` vaut `null` pour un joueur vivant : seul le rôle d'un mort est révélé. Elle contient aussi `announcement` (morts de l'aube sans leur cause, verdict avec répartition des votes, ou tir du chasseur), `vote` (`choices`, `voted` : qui a voté, jamais pour qui), `hunterId`, `winner`, et enfin `roles` et `lovers`, qui ne sont remplis qu'à la fin. Les votes de la meute, la victime, les potions et les visions n'y figurent jamais.

### Vue privée (`game:private`, socket du joueur seul)

Elle contient `me` (`roleId`, `role` : nom, camp, description, but), puis selon le cas `meute` (loups), `visions` (voyante), `potions` (sorcière) et `amoureux`. `screen` vaut :

- `role` (prélude) ou `jour` ;
- `nuit` : écran neutre, identique pour tous les inactifs, avec la même `deadline` que les joueurs actifs ;
- `action` : action de nuit (`cupidon`, `voyante`, `loups` avec les votes de chaque loup, `sorciere` avec la victime) ou tir du chasseur ;
- `vote` : `choices` et `myChoiceId` ;
- `spectateur` : joueur mort, qui voit tous les rôles (`roles`, `lovers`) et n'agit plus. Le chasseur mort ne devient spectateur qu'après son tir ;
- `fin`.

### Victoires et scores

Les amoureux gagnent s'ils sont les deux seuls survivants. Les villageois gagnent quand plus aucun loup ne vit. Les loups gagnent quand ils sont au moins aussi nombreux que les autres vivants. Si les amoureux meurent, ils meurent ensemble (cause `chagrin`).

Barème : 2 points par membre du camp vainqueur, 1 de plus s'il est vivant ; 3 points par amoureux vainqueur.

## 18. Meurtre au manoir (module `manoir`)

Le module est dans `packages/games/manoir/`. `moteur.js` est le moteur pur (horloge et aléa injectés), `index.js` est l'adaptateur au contrat de module, et `content/manoir.json` contient les 6 suspects, les 6 armes, les 9 pièces et le plan. Il se joue de 3 à 6 joueurs. Tests : `packages/games/test/manoir-moteur.test.js` et `packages/server/test/manoir-socket.test.js`.

Au lancement, le serveur tire une solution secrète (un suspect, une arme, une pièce). Les 18 autres cartes sont distribuées une à une dans l'ordre de jeu, donc les mains diffèrent d'une carte au plus. Chaque joueur reçoit un pion (un suspect) posé sur sa case de départ. Le premier joueur est tiré au hasard.

### Réglages (`menu:select`)

| Réglage | Type | Défaut | Rôle |
|---|---|---|---|
| `des` | entier 1 à 2 | 1 | Nombre de dés lancés |
| `tourSecondes` | 30 à 300 | 120 | Durée d'un tour ; à l'échéance, le joueur suivant prend la main |
| `refutationSecondes` | 15 à 120 | 45 | Temps pour montrer une carte ; à l'échéance, une carte possible est tirée au hasard |

### Phases et tour (`view.phase`, `view.tour.etape`)

- `tour`, avec l'étape `debut` : `LANCER`, ou `PASSAGE` depuis une pièce qui a un passage secret, ou `HYPOTHESE` si le pion du joueur a été appelé dans sa pièce depuis son dernier tour.
- `tour`, avec l'étape `deplacement` : `DEPLACER` vers une destination de `view.tour.destinations`.
- `tour`, avec l'étape `hypothese` : le joueur vient d'entrer dans une pièce. Il peut faire une `HYPOTHESE` ou `FINIR_TOUR`.
- `refutation` : le réfuteur choisit sa carte (`MONTRER`).
- `tour`, avec l'étape `apres` : il ne reste que `FINIR_TOUR`.
- `fin`.

**Déplacement :** le dé donne un nombre de pas maximal (on peut s'arrêter avant). Les cases de couloir occupées par un autre pion bloquent le passage. Sortir d'une pièce par une porte coûte un pas. Entrer dans une pièce coûte un pas et termine le déplacement. On ne peut pas revenir dans la pièce qu'on vient de quitter. S'arrêter dans un couloir ne permet pas d'hypothèse.

**Hypothèse :** elle désigne un suspect et une arme, dans la pièce où se trouve le pion. Le pion du suspect nommé est amené dans cette pièce ; si c'est le pion d'un joueur, celui-ci pourra y formuler une hypothèse à son prochain tour sans lancer le dé. On interroge ensuite les autres joueurs dans l'ordre de jeu, en partant de celui qui suit l'enquêteur. Le premier qui détient au moins une des trois cartes doit en choisir une. Les joueurs éliminés réfutent aussi. Si un joueur a quitté la salle, une de ses cartes est montrée pour lui.

**Accusation :** elle est possible à tout moment, même hors de son tour, pour tout joueur encore en lice. Une accusation juste fait gagner son auteur et termine la partie. Une accusation fausse élimine son auteur de l'enquête : il ne joue plus et ne peut plus accuser, mais il garde ses cartes et continue à réfuter. La solution ne lui est pas révélée. Si c'était son tour, ce tour s'arrête, réfutation en cours comprise. Quand tous les joueurs sont éliminés, la partie se termine sans gagnant.

### Actions (`game:action`)

| `type` | `data` | Qui, quand |
|---|---|---|
| `LANCER` | `{}` | Joueur dont c'est le tour, étape `debut` |
| `PASSAGE` | `{}` | Joueur dont c'est le tour, étape `debut`, dans une pièce reliée par un passage secret |
| `DEPLACER` | `{ x, y }` ou `{ pieceId }` | Joueur dont c'est le tour, étape `deplacement`, vers une destination proposée |
| `HYPOTHESE` | `{ suspectId, armeId }` | Joueur dont c'est le tour, dans une pièce (étape `hypothese`, ou `debut` s'il a été appelé) |
| `MONTRER` | `{ carteId }` | Le réfuteur désigné, phase `refutation`, une de ses cartes citées |
| `FINIR_TOUR` | `{}` | Joueur dont c'est le tour, hors réfutation |
| `ACCUSER` | `{ suspectId, armeId, pieceId }` | Tout joueur non éliminé, à tout moment |

Les refus possibles sont `WRONG_PHASE`, `NOT_ALLOWED` et `BAD_REQUEST`.

### Vue publique (`game:state`, télé et salle)

Elle contient :

- `phase`, `deadline` (absolue), `numeroTour` et `annonce` (par exemple « Noé a montré une carte à Camille. » ou « Personne n'a pu réfuter. ») ;
- `joueurs` : `{ id, name, pion, elimine, nbCartes }` ;
- `pions` : les 6 suspects, avec leur `position` (`{ x, y }` ou `{ piece }`) et leur `joueurId` (`null` pour un pion sans joueur) ;
- `tour` : `joueurId`, `etape`, `de` et `destinations` (`{ cases, pieces }`) ;
- `refutation` : `enqueteurId`, `hypothese`, `refuteurId` et `statut` (`attente`, `montree` ou `personne`), **jamais la carte** ;
- `historique` (hypothèses et accusations), `gagnantId`, `over` ;
- `solution`, qui vaut `null` tant que la partie n'est pas finie.

Les mains et la carte montrée n'y figurent jamais.

### Vue privée (`game:private`, socket du joueur seul)

Elle contient `me` (avec le pion), `main` (ses cartes), `elimine`, `monTour`, `actions` (les types d'action permis maintenant) et `piece` (la pièce où se trouve son pion). Elle contient aussi `notes`, les cartes qu'on lui a montrées, et `montrees`, celles qu'il a montrées. Le réfuteur désigné reçoit en plus `aRefuter` (`enqueteurId`, `hypothese`, `cartesPossibles`). L'enquêteur reçoit `carteMontree` (`parId` et `carte`) une fois la carte choisie. `solution` n'apparaît qu'à la fin.

### Scores

3 points pour l'enquêteur qui démasque le meurtrier, 0 pour les autres.
