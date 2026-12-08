# @malbrume/client-phone : la manette

Client téléphone React + Vite. Il s'ouvre dans le navigateur (rien à installer), suit [`docs/protocol.md`](../../docs/protocol.md) et [`docs/design.md`](../../docs/design.md) §6.

## Commandes (depuis la racine du dépôt)

| Commande | Effet |
|---|---|
| `npm install` | Installe tout le monorepo |
| `npm run build` | Construit le client dans `packages/client-phone/dist`, servi sur `/` par le serveur |
| `npm start` | Démarre le serveur (port 3000) |
| `npm run dev -w @malbrume/client-phone` | Vite avec rechargement à chaud ; relaie Socket.IO vers `http://localhost:3000` (variable `SERVER_URL` pour changer) |
| `npm test` | Tous les tests, dont ceux du client |

`vite` est en dépendance de développement : au déploiement, il faut installer les dépendances de développement avant le build. Sur Render, la commande `npm run render:build` s'en charge (voir [`docs/deploiement.md`](../../docs/deploiement.md)).

## Arborescence

```
index.html
vite.config.js
src/
  main.jsx              socket, polices @fontsource, tokens.css, montage
  App.jsx               choisit l'écran selon l'état, bandeaux, calques
  styles.css            composants repris des maquettes
  messages.js           textes d'erreur (design.md §8)
  characters.js         noms et couleurs, lus dans le résumé d'aventure
  hooks.js              minuteur, vibration, Wake Lock
  state/
    reducer.js          événements du serveur -> état (pur)
    controller.js       socket, reconnexion, commandes (sans React)
    storage.js          jeton dans localStorage (clé malbrume.session)
  components/           ui.jsx, TopBar, HostBar, Secrets, Tabs, ActionResults, Audio
  screens/              Join, Lobby, Characters, Vote, PersonalActions, Inventory, Puzzle, Story (mort, pause, fin)
    Menu.jsx            menu GameNight : liste des jeux (hôte), attente (autres), scores
    GameSettings.jsx    réglages construits d'après settings du serveur (entier, liste, oui/non)
    ModuleScreen.jsx    phase « game » : monte l'écran du module (ModuleSlot) ou l'écran générique
  modules/index.js      registre { [gameId]: Composant } des écrans téléphone des modules
  menu.css              styles du menu et des réglages
../ui-commun/src/       SecretCard, FallbackImage, ModuleSlot, menu.js, commun.css (partagés avec la télé)
../../assets/manifest.webmanifest   manifest PWA « GameNight » (icônes SVG dans assets/icons/)
test/
  game-flow.test.js     contre le vrai serveur : partie complète, reconnexion, mort
  screens.test.jsx      composants (jsdom) avec un socket simulé
  v2.test.jsx           contexte, actions personnelles, inventaire, son de l'hôte (jsdom)
  v2-server.test.js     les commandes v2 contre le vrai serveur
```

## Écrans v2

- **Contexte** : la phrase `context` de `vote:open` s'affiche au-dessus des choix. Les libellés viennent du serveur, déjà adaptés au joueur.
- **Actions personnelles** : panneau sous les choix, jouable avant ou après son vote (`action:perform`). Le résultat reste affiché jusqu'à ce que le joueur le referme (« J'en parle » ou « Je le garde »), puis se relit dans l'onglet Inventaire. Ce choix reste sur le téléphone.
- **Inventaire** : onglet présent pendant la partie. Image attendue : `assets/images/<aventure>/items/<clé>.png`, remplacée par une icône si elle manque.
- **Son de la télé** (hôte seul) : en partie dans le menu ⋯ ; dans le salon et à la fin, bouton 🔊 de la barre du haut.

## Comportements à connaître

- **QR** : `?code=KFTR` pré-remplit le code. Une fois dans la salle, le paramètre est retiré de l'adresse.
- **Reconnexion** : `player:resume` à chaque `connect`, et au retour au premier plan. Le jeton est effacé sur `ROOM_NOT_FOUND`, `BAD_TOKEN`, salle fermée ou départ volontaire.
- **Hors ligne** : les commandes sont bloquées et rien n'est mis en file.
- **Deux onglets** du même navigateur partagent le jeton : le second reprend la place, le premier propose « Reprendre ici ». Pour simuler plusieurs joueurs sur un ordinateur, utilisez des fenêtres privées ou des profils différents.
- Vibration et Wake Lock sont ignorés quand le navigateur ne les gère pas (Safari iOS ne vibre pas). Le Wake Lock exige HTTPS (ou `localhost`).

## Tester à la main

1. `npm run build` puis `npm start`.
2. Il faut une salle : elle est créée par la télé (`tv:create`). Tant que le client télé n'existe pas, depuis la console d'une page qui dispose de `socket.io-client`, ou avec ce script Node lancé à la racine et laissé ouvert :

```js
import { io } from 'socket.io-client';
const tv = io('http://localhost:3000');
tv.emit('tv:create', { protocol: 1 }, (ack) => console.log('Code de la salle :', ack.code));
```

3. Sur les téléphones (même réseau Wi-Fi) : `http://<adresse-de-l-ordinateur>:3000/?code=XXXX`.
