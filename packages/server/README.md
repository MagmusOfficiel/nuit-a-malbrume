# @malbrume/server

Serveur Express + Socket.IO de « Nuit à Malbrume ». Il fait autorité sur l'état de chaque salle, mais **ne contient aucune règle de jeu** : il traduit les événements du protocole (`docs/protocol.md`) en actions du moteur pur (`@malbrume/engine`) et route les messages produits.

## Démarrer

```bash
npm install
npm start
```

`npm start` à la racine lance `packages/server/src/index.js`. Ensuite, `GET /health` doit répondre `{"status":"ok",…}`.

| Variable | Rôle | Défaut |
|---|---|---|
| `PORT` | Port d'écoute (fourni par Render) | `3000` |
| `PUBLIC_URL` | Adresse publique, utilisée pour `joinUrl` (QR) et le CORS | `RENDER_EXTERNAL_URL`, sinon déduite de la requête |
| `CORS_ORIGINS` | Origines supplémentaires autorisées, séparées par des virgules | aucune |
| `ADVENTURES_DIR` | Dossier des aventures JSON | `adventures/catalog` |

Origines toujours autorisées : `https://localhost`, `http://localhost`, `capacitor://localhost` (WebView de l'APK Android TV) et `http://localhost:*` (Vite en développement).

## HTTP

- `GET /health` : état, version du protocole, nombre d'aventures, de salles et de joueurs.
- `/tv/` : build de `client-tv` (`packages/client-tv/dist`), avec repli SPA sur `index.html`.
- `/` : build de `client-phone` (`packages/client-phone/dist`), avec repli SPA. `/?code=KFTR` est l'adresse du QR.
- Si un client n'est pas construit, le serveur répond 503 avec un message d'attente.

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/index.js` | Point d'entrée : lit l'environnement, démarre, arrêt propre sur SIGTERM et SIGINT. |
| `src/server.js` | `createGameServer(options)` : Express, Socket.IO, CORS, nettoyage périodique. N'a aucun effet de bord à l'import. |
| `src/gateway.js` | Événements Socket.IO : association socket ↔ télé ou joueur, accusés, reprise, `session:replaced`. |
| `src/rooms.js` | `RoomManager` : salles, codes, jetons, application des actions du moteur, routage, minuteurs, présence et nettoyage. Indépendant de Socket.IO ; l'horloge, l'aléa, les jetons et `setTimeout` sont injectables. |
| `src/validation.js` | Validation des charges utiles : objet, code, jeton, prénom, identifiants, réponse. |
| `src/catalog.js` | Chargement et validation des aventures. Une aventure invalide est ignorée et signalée dans les journaux. |

## Fonctionnement

- **Salons Socket.IO** : `room:<CODE>` (télé et téléphones), `tv:<CODE>`, `player:<CODE>:<playerId>`. Les messages `{ to }` du moteur y sont routés tels quels : une information privée (choix réservé, indice privé, secret) ne part que sur le salon du joueur concerné.
- **Minuteurs** : quand `state.timer.id` change, le serveur annule l'ancien `setTimeout` et en arme un nouveau, calé sur `state.timerDeadline`. À l'échéance, il envoie l'action `TIMEOUT` au moteur. Les événements minutés reçoivent un champ `deadline` (échéance absolue).
- **Reconnexion** : à l'arrivée, chaque joueur reçoit un jeton `crypto.randomUUID()`, et la télé un `tvToken`. `player:resume` et `tv:resume` réassocient le nouveau socket, puis renvoient `session:sync`. L'ancien socket reçoit `session:replaced`.
- **Absence** : après 15 s de coupure, l'action `PLAYER_AWAY` est envoyée (le joueur n'est plus attendu au vote). Après 60 s, si c'est l'hôte, l'action `HOST_TIMEOUT` lui retire le rôle. Si personne n'était connecté à l'échéance, le rôle passe au premier joueur qui revient.
- **Nettoyage** : une salle sans aucune connexion (ni télé, ni joueur) depuis 30 minutes est supprimée, avec l'émission de `room:closed`. Au plus 500 salles sont ouvertes en même temps.

## Tests

`npm test` à la racine. Les tests se trouvent dans `test/` :

- `rooms.test.js` : `RoomManager`, sans socket. Codes, jetons, minuteurs, pause, absence, transfert d'hôte, nettoyage et validation.
- `gateway.test.js` : intégration avec un vrai serveur et `socket.io-client`. HTTP, création, arrivée, refus, lancement, émissions ciblées (vote, indices privés), reprise, second onglet, absence et fermeture.

Les deux fichiers utilisent une horloge simulée (`test/helpers.js`, `FakeTime`) : la partie avance sans attente réelle.
