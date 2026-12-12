# GameNight

GameNight est une salle de jeux entre amis, dans la même pièce. La télé affiche le jeu, chaque téléphone sert de manette. Tout est gratuit.

**Adresse : https://game-night-qnj2.onrender.com** (téléphones sur `/`, télé sur `/tv/`, installation de l'appli télé sur `/download`).

Premier jeu disponible : **« Nuit à Malbrume »**, une aventure narrative à choix. Le choix majoritaire l'emporte.

## Jouer

Il faut une télé (Android TV, Google TV ou Fire TV Android) et un téléphone par joueur, avec un navigateur. Le nombre de joueurs dépend du jeu (voir le tableau plus bas). **Rien n'est à installer sur les téléphones.**

1. **Installer l'appli GameNight sur la télé** (une seule fois par télé). Télécharger l'APK depuis GitHub Actions (artefact `GameNight`) et l'installer. L'appli charge ensuite le jeu depuis le serveur : les nouveaux jeux apparaissent sans la réinstaller. Pas à pas : [`docs/deploiement.md`](docs/deploiement.md), partie 2.
2. **Ouvrir l'appli sur la télé une minute avant de jouer.** Le serveur gratuit (Render) se met en veille quand personne ne s'en sert : le premier chargement prend environ 50 secondes (estimation, non mesurée). L'appli affiche « Réveil du serveur… » pendant l'attente.
3. Sur la télé, choisir **Créer une salle**. Un code à 4 lettres et un QR code s'affichent.
4. Chaque joueur **scanne le QR code**, ou ouvre **https://game-night-qnj2.onrender.com** dans son navigateur et tape le code à 4 lettres. Il tape ensuite son prénom.
5. Le premier arrivé, l'hôte, choisit le jeu et le lance, de l'une des deux façons suivantes :
   - **à la télécommande de la télé** : les flèches ◀ ▶ parcourent les cartes des jeux, **OK** lance le jeu sous le focus ;
   - **sur son téléphone** : il touche le jeu, puis « Lancer ».

   Chacun vote ensuite sur son téléphone. Le choix majoritaire l'emporte : la télé ne montre jamais les boutons de choix.

### Nombre de joueurs

| Jeu | Joueurs |
| --- | --- |
| Nuit à Malbrume | exactement 6 (un par personnage) |
| L'Imposteur | de 3 à 15 |
| Les Loups de Malbrume | de 5 à 12 |
| Meurtre au manoir | de 3 à 6 |
| Tournée générale | de 2 à 12 |

Si le nombre de joueurs présents ne convient pas, le bouton « Lancer » reste grisé, et un message indique l'écart : « Il manque 2 joueurs », « Il manque 1 joueur », « 1 joueur en trop », « 2 joueurs en trop ». Sur la télé, la carte sous le focus affiche « Lancement impossible » ; OK affiche la même raison en message d'erreur.

Règles complètes : [`docs/regles.md`](docs/regles.md). L'hôte règle le volume de la télé et peut couper le son depuis son téléphone, à tout moment : [`docs/creer-une-aventure.md`](docs/creer-une-aventure.md), section 16. La télé n'a pas de bouton « Couper le son ». Il n'y a pas non plus de tutoriel au début d'un jeu : les règles sont dans `docs/regles.md`.

## À quoi ça sert

- **La télé** affiche la narration, les dialogues, les énigmes, le minuteur et le résultat des votes.
- **Chaque téléphone** est une manette : on y vote, on y tape les codes des énigmes, et on y reçoit parfois une information secrète à lire à voix haute.
- **Les aventures sont des fichiers JSON.** On peut en écrire de nouvelles sans toucher au code : [`docs/creer-une-aventure.md`](docs/creer-une-aventure.md).

L'aventure **Nuit à Malbrume** : six amis passent le week-end dans un chalet au fond de la forêt. La brume tombe, le réseau disparaît, et quelqu'un frappe à la porte.

## État du projet

- **En ligne :** https://game-night-qnj2.onrender.com (service Render « game-night », suffixe ajouté par Render). `/health`, `/` et `/tv/` répondent 200 au 9 décembre 2026. Voir [`docs/deploiement.md`](docs/deploiement.md), section 1.8.
- **APK :** construit par GitHub Actions. L'artefact `GameNight` (`GameNight-debug.apk`) est publié à chaque run réussi. Icône et bannière provisoires : les définitives se déposent dans `packages/client-tv/branding/`.
- **Non vérifié :** l'APK n'a pas encore été installé sur une vraie télé, la durée de réveil du serveur n'est pas mesurée, et une partie complète avec de vrais joueurs n'a pas eu lieu. Voir [`docs/recette.md`](docs/recette.md).
- **Sons :** la télé joue les ambiances, la musique et les effets de `assets/sounds/` (crédits : [`CREDITS.md`](CREDITS.md)). Ce moteur audio n'est pas vérifié sur une vraie télé.
- **Absents :** les décors, les portraits et les images d'objets. Aucun fichier n'est encore déposé dans `assets/images/` : la télé et les téléphones affichent alors leur repli (fond dégradé, pastille de couleur, icône générique). Procédure de dépôt : [`docs/creer-une-aventure.md`](docs/creer-une-aventure.md), section 15.

Les guides décrivent ce que fait le code. Ils ne garantissent pas qu'un premier essai réel se passera sans problème.

## Documentation

| Pour… | Lire |
| --- | --- |
| Jouer, règles et fins | [`docs/regles.md`](docs/regles.md) |
| Installer l'appli sur la télé, mettre le serveur sur Render | [`docs/deploiement.md`](docs/deploiement.md) |
| Construire l'APK, Android Studio, sideload | [`docs/android-tv.md`](docs/android-tv.md) |
| Écrire une aventure (versions 1 et 2 du format), ajouter un son ou une image | [`docs/creer-une-aventure.md`](docs/creer-une-aventure.md) |
| Architecture et protocole Socket.IO | [`docs/architecture.md`](docs/architecture.md), [`docs/protocol.md`](docs/protocol.md) |
| Ce qui reste à vérifier | [`docs/recette.md`](docs/recette.md) |
| Faire les essais sur matériel | [`docs/mode-operatoire-recette.md`](docs/mode-operatoire-recette.md) |
| Travailler sur l'écran télé | [`packages/client-tv/README.md`](packages/client-tv/README.md) |

## Développement local (optionnel)

Cette section concerne les contributeurs. Les joueurs n'en ont pas besoin.

Depuis la racine du dépôt, une commande par ligne :

```
npm install
npm run build
npm start
```

Le serveur écoute sur le port **3000**. Vérifier : ouvrir `http://localhost:3000/health`, la réponse contient `"status":"ok"`.

Faire jouer des téléphones sur le réseau local, changer de port, pare-feu, `EADDRINUSE` et `ipconfig` : voir [`docs/deploiement.md`](docs/deploiement.md), partie 4. L'appli Android TV exige une adresse en `https` : elle ne se connecte pas à un serveur local.

Commandes utiles :

| Commande | Effet |
| --- | --- |
| `npm install` | Installe tout le monorepo. |
| `npm run build` | Construit les clients téléphone et télé (`dist/`). |
| `npm start` | Lance le serveur. |
| `npm test` | Lance les tests. |
| `npm run validate:adventures` | Valide les aventures du catalogue et les exemples. |
| `node scripts/check-health.js 3000` | Interroge `/health`, `/` et `/tv/` du serveur local (à lancer dans un second terminal). |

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

## Prérequis (développement)

- **Node.js 20 ou plus récent**, avec npm.
- Pour l'APK en local : JDK 17 et le SDK Android (sinon, GitHub Actions le construit).

## Tout est gratuit

Hébergement Render en plan gratuit, GitHub Actions, Capacitor, Socket.IO, React, Vite. Aucun service ni SDK payant, aucun Chromecast.

## Statut du code

Projet privé (`"private": true` dans `package.json`).
