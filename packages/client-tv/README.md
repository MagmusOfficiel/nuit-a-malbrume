# @malbrume/client-tv

Écran de la télé (React + Vite). Le même build est servi sur `/tv/` par le serveur et embarqué dans l'APK Android TV (Capacitor). La télé affiche l'aventure ; elle ne montre jamais les boutons de choix.

Les écrans n'ont pas encore été essayés dans un vrai navigateur ni sur une télé : voir [`docs/recette.md`](../../docs/recette.md).

## Commandes

Depuis la racine du dépôt, une commande par ligne :

| Commande | Effet |
| --- | --- |
| `npm run dev -w @malbrume/client-tv` | Développement sur le port 5174. `/socket.io` et `/health` sont relayés vers `http://localhost:3000` (ou la variable `SERVER_URL`). Lancer le serveur à côté avec `npm start`. |
| `npm run build -w @malbrume/client-tv` | Build dans `dist/`. Le serveur répond 503 sur `/tv/` tant qu'il manque. |
| `npm run preview -w @malbrume/client-tv` | Sert le build avec Vite. |
| `npm run android:sync -w @malbrume/client-tv` | Copie le build dans le projet Android. |
| `npm run android:assets -w @malbrume/client-tv` | Régénère la bannière, les icônes et les écrans de démarrage. |
| `npm test` | Tous les tests du dépôt. |

Construction et installation de l'APK : [`docs/android-tv.md`](../../docs/android-tv.md).

## Organisation

| Fichier | Rôle |
| --- | --- |
| `src/main.jsx` | Point d'entrée : polices locales (`@fontsource/*`), `docs/design/tokens.css`, styles. |
| `src/App.jsx` | Adresse du serveur, réveil, mise à l'échelle du canevas 1920 × 1080, télécommande, boîte « Quitter ». |
| `src/screens/ServerSetup.jsx`, `Wake.jsx` | Saisie de l'adresse et « Réveil du serveur… ». |
| `src/serverUrl.js`, `health.js` | Choix de l'adresse et interrogation de `/health`. |
| `src/dpad.js` | Déplacement du focus avec les flèches. |
| `src/GameRoot.jsx` | Connexion Socket.IO, accueil, aide, écran « salle affichée ailleurs ». |
| `src/game/controller.js` | Création et reprise de la salle ; indépendant de React. |
| `src/game/reducer.js` | État affiché, construit à partir des événements du serveur. |
| `src/game/GameScreen.jsx` | Choix de l'écran selon la phase, pause, découvertes publiques. |
| `src/game/screens/Menu.jsx`, `menu.css` | Menu GameNight (QR et code, cartes des jeux avec leur nombre de joueurs et le message « Il manque N joueurs » le cas échéant, jeu regardé par l'hôte, scores cumulés). ◀ ▶ parcourent les cartes, OK lance le jeu sous le focus (`menu:select`). L'indicateur affiche « Flèches : choisir un jeu · OK : lancer » (`DpadHint`). Emplacement des écrans de module (phase `game`). |
| `src/modules/index.js` | Registre `{ [gameId]: Composant }` des écrans télé des modules ; un module absent affiche l'écran générique. |
| `../ui-commun/src/` | Composants partagés avec le téléphone : `SecretCard`, `FallbackImage`, `ModuleSlot`, logique du menu (`menu.js`), `commun.css`. Importés par chemin relatif, sans paquet npm. |
| `src/game/screens/PreGame.jsx` | Ancien salon (si le serveur n'envoie pas de liste de jeux), choix de l'aventure, personnages. |
| `src/game/screens/Decision.jsx` | Vote et révélation. |
| `src/game/screens/Story.jsx` | Narration, énigme, mort, fin. |
| `src/game/ui.jsx`, `game.css` | Composants et styles communs aux écrans de jeu. |
| `src/game/assets.js` | Adresses des images de `assets/` (conventions de `docs/architecture.md` §18). |
| `src/game/media.jsx` | Décor, portrait et image d'objet, chacun avec son repli. |
| `src/game/overlays.jsx` | Objet montré par un joueur (8 s, à la file) et annonces d'actions personnelles. |

## Images

Le build (`vite.config.js`) relève les images présentes dans `assets/`. La télé ne demande que celles-là : une image absente ne produit ni erreur 404 dans la console, ni image cassée. **Après l'ajout d'une image, reconstruire** (ou relancer `npm run dev`). Une image illisible est aussi retirée (`onError`). Replis : fond dégradé pour un décor, pastille et initiale pour un portrait, icône pour un objet.

## Son

| Fichier | Rôle |
| --- | --- |
| `src/audio/audioManager.js` | Moteur Web Audio : boucles d'ambiance et de musique, fondus, effets, volume, déblocage. |
| `src/audio/gameSound.js` | Associe les événements du serveur aux commandes du moteur. |
| `src/audio/SoundBadge.jsx` | Indicateur « Son bloqué ». |

- **Boucles :** entre `debutBoucle` et `finBoucle` de `assets/sounds/sounds.json`. Une boucle identique d'une scène à l'autre continue ; sinon fondu enchaîné de 1,2 s.
- **Menace :** le serveur choisit la musique et le palier. Quand le palier monte, la transition dure 4 s. Les musiques `mus_calme`, `mus_tension`, `mus_danger` et `mus_poursuite` jouent à 70, 80, 90 puis 100 % de leur volume conseillé (paliers 0 à 3).
- **Volume :** réglage de l'hôte (`audio:set`) multiplié par le volume conseillé du manifeste.
- **Lecture automatique :** dans l'APK, Capacitor l'autorise. Dans un navigateur, la première touche ou le premier clic débloque le son ; en attendant, « Son bloqué : appuyez sur une flèche » s'affiche (pas « OK », qui activerait le bouton focusé). Les effets demandés pendant le blocage sont perdus.
- **Arrière-plan :** le son se suspend quand l'appli ou l'onglet est masqué. Pendant la pause du jeu, il continue.
- **Fichier absent ou illisible :** silence, la partie continue. Tout est lu depuis `sounds/`, à côté de la page.

## Règles à respecter

- **Anti-triche :** pendant un vote, aucun choix à l'écran ; jamais de réponse d'énigme. Un secret ou un indice privé n'arrive à la télé que si son destinataire manque et que l'aventure prévoit le repli `tv` (voir `docs/protocol.md`).
- **Télécommande :** tout écran qui propose des commandes a un élément `data-autofocus`. Un calque modal porte `data-focus-scope` pour garder le focus.
- **Aucun appel externe** (polices, QR code) : l'APK doit tout embarquer.
- **Anciennes WebView :** le build vise `es2019` et `chrome70` (`vite.config.js`).
- **Adresse du serveur :** dans l'APK, `https` obligatoire ; adresse saisie sur la télé, sinon `VITE_SERVER_URL`. Dans le navigateur, `VITE_SERVER_URL`, sinon l'origine de la page.

## Tests (`test/`)

| Fichier | Contenu |
| --- | --- |
| `connexion.test.js` | Adresse du serveur, réveil, focus à la télécommande. |
| `ecrans.test.jsx` | Écrans de connexion (saisie, réveil, « Quitter ») dans un DOM simulé. |
| `recette.test.js` | Les 7 fins, les règles et les reprises, télé et téléphones, contre le vrai serveur ; les écrans de jeu y sont rendus en HTML. |
| `android.test.js` | Manifeste, bannière, configuration Capacitor, workflow de l'APK. |
| `jeu-v2.test.jsx` | Repli des images, contexte de vote, objets montrés, annonces, indices v2. |
| `jeu-v2-serveur.test.js` | Les mêmes éléments avec le vrai serveur et l'aventure v2 de référence. |
| `audio.test.js` | Moteur audio avec un Web Audio simulé : ambiances, paliers, volume et coupure de l'hôte, fichier absent, son bloqué, repères du serveur. |

## Limites connues

Les sons n'ont été vérifiés qu'avec un audio simulé : rien n'a été écouté. `mus_accueil` n'est jouée que si le serveur la demande (pas de musique au salon). Aucune image n'est encore fournie dans `assets/images/`. Les autres écarts avec `docs/design.md` sont listés dans [`docs/recette.md`](../../docs/recette.md), section 7.
