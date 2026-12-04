# Nuit à Malbrume

Jeu d'aventure narratif à choix, joué **à plusieurs, dans la même pièce**. La télé affiche l'histoire, chaque téléphone sert de manette pour voter. Tout est gratuit.

## À quoi ça sert

- **La télé** affiche la narration, les dialogues, les énigmes, le minuteur et le résultat des votes. Elle n'affiche jamais les boutons de choix.
- **Chaque téléphone** est une manette : on y vote, on y tape les codes des énigmes, et on y reçoit parfois une information secrète à lire à voix haute. Rien à installer : tout se passe dans le navigateur.
- **Le choix majoritaire l'emporte** à chaque décision. Un mauvais choix peut tuer un personnage, ou tout le groupe. Plusieurs fins sont possibles.
- **Les aventures sont des fichiers JSON** : on peut en écrire de nouvelles sans toucher au code.

Première aventure : **Nuit à Malbrume**. Six amis passent le week-end dans un chalet au fond de la forêt. La brume tombe, le réseau disparaît, et quelqu'un frappe à la porte.

| Pour… | Lire |
| --- | --- |
| Jouer | [`docs/regles.md`](docs/regles.md) |
| Installer et déployer (Render, APK sur la télé) | [`docs/deploiement.md`](docs/deploiement.md) |
| Écrire une aventure | [`docs/creer-une-aventure.md`](docs/creer-une-aventure.md) |
| Comprendre l'architecture et le protocole | [`docs/architecture.md`](docs/architecture.md), [`docs/protocol.md`](docs/protocol.md) |
| Savoir ce qui reste à vérifier | [`docs/recette.md`](docs/recette.md) |
| Faire les essais sur matériel | [`docs/mode-operatoire-recette.md`](docs/mode-operatoire-recette.md) |
| Travailler sur l'écran télé | [`packages/client-tv/README.md`](packages/client-tv/README.md) |

## État du projet

**L'objectif « une partie complète jouée avec une vraie télé et de vrais téléphones » n'est pas encore atteint : il n'a pas été vérifié.** La recette ([`docs/recette.md`](docs/recette.md)) est incomplète.

- Le serveur, la manette des téléphones et les écrans de jeu de la télé sont écrits. La recette indique que les 7 fins sont atteintes par des tests automatiques, hors navigateur.
- Jamais essayés : un vrai navigateur de bout en bout, un QR code scanné, le workflow d'APK sur GitHub, l'APK sur une télé.
- La durée de 30 à 45 minutes n'est pas validée.
- La télé n'affiche pas encore les décors, les sons ni les portraits.

Les guides décrivent ce que fait le code. Ils ne garantissent pas qu'un premier essai réel se passera sans problème.

## Prérequis

- **Node.js 20 ou plus récent** (et npm, fourni avec Node.js).
- Un navigateur récent sur chaque téléphone, et de 2 à 6 joueurs.
- Pour la télé : au choix, un navigateur (ordinateur branché à la télé) ou une Android TV, Google TV ou Fire TV (Android) pour l'appli.

## Démarrage rapide en local

Depuis la racine du dépôt, une commande par ligne :

```
npm install
npm run build
npm start
```

Le serveur écoute sur le port **3000**. Pour vérifier, ouvrir `http://localhost:3000/health` : la réponse contient `"status":"ok"`.

### Jouer sur le réseau de la maison

L'ordinateur et les téléphones doivent être sur le même réseau Wi-Fi.

1. Trouver l'adresse IP de l'ordinateur (`ipconfig` sous Windows), par exemple `192.168.1.20`.
2. Sur l'écran qui sert de télé, ouvrir `http://192.168.1.20:3000/tv/`. Utiliser l'adresse IP, pas `localhost` : le QR code reprend cette adresse.
3. Choisir **Créer une salle** : le code à 4 lettres et le QR code s'affichent.
4. Chaque joueur scanne le QR code, puis tape son prénom.
5. Le premier arrivé choisit l'aventure sur son téléphone et lance la partie.

Si les téléphones n'atteignent pas l'ordinateur, vérifier que le pare-feu autorise Node.js sur le réseau privé.

L'appli Android TV exige une adresse en `https` : elle ne se connecte pas à ce serveur local. Pour elle, déployer sur Render ([`docs/deploiement.md`](docs/deploiement.md)).

### Changer de port

Sous Windows PowerShell :

```
$env:PORT = "10000"
npm start
```

## Commandes utiles

| Commande | Effet |
| --- | --- |
| `npm install` | Installe tout le monorepo. |
| `npm run build` | Construit les clients téléphone et télé (`dist/`). |
| `npm start` | Lance le serveur. |
| `npm test` | Lance les tests. |
| `npm run validate:adventures` | Valide les aventures du catalogue et les exemples. |
| `npm run dev -w @malbrume/client-phone` | Client téléphone en rechargement à chaud (le serveur doit tourner sur le port 3000). |
| `node scripts/check-health.js 3000` | Dans un second terminal : interroge `/health`, `/` et `/tv/` du serveur local. |

## Organisation du dépôt

```
adventures/             Aventures (JSON), schéma, catalogue et validation
packages/engine/        Moteur de jeu pur (règles, votes, énigmes, Menace)
packages/server/        Serveur Express + Socket.IO (salles, joueurs, temps réel)
packages/client-phone/  Manette des téléphones (React + Vite)
packages/client-tv/     Client télé (React + Vite), emballé en appli Android TV (Capacitor)
docs/                   Guides, architecture, protocole, design, recette
scripts/                Build Render et contrôle de santé
render.yaml             Déploiement Render (offre gratuite)
```

## Tout est gratuit

Hébergement Render en plan gratuit, GitHub Actions, Capacitor, Socket.IO, React, Vite. Aucun service ni SDK payant, aucun Chromecast.

## Statut du code

Projet privé (`"private": true` dans `package.json`).
