# Déployer et installer « Nuit à Malbrume »

Ce guide suit deux parcours, dans l'ordre :

1. **Mettre le serveur en ligne sur Render** (offre gratuite). Une seule fois, par une personne.
2. **Installer l'appli sur la télé** (APK Android TV, Google TV ou Fire TV) depuis les artefacts GitHub Actions. Une fois par télé.

Les téléphones des joueurs n'ont rien à installer : ils ouvrent simplement l'adresse du jeu dans le navigateur.

> **État actuel du projet.** Le serveur, la manette et les écrans de la télé sont écrits et couverts par des tests automatiques. En revanche, **ce parcours n'a jamais été suivi en réel** : pas de déploiement Render confirmé, workflow d'APK jamais exécuté sur GitHub, APK jamais installé sur une télé. Les noms de menus de Render, GitHub et des télés peuvent différer. Voir [`recette.md`](recette.md).

## À quoi ça sert

- Héberger le jeu gratuitement pour que les téléphones et la télé puissent s'y connecter.
- Installer l'appli sur la télé, sans passer par le Play Store.

## Démarrage rapide

Il faut un compte GitHub et un compte Render, tous deux gratuits.

1. Pousser le dépôt sur GitHub, avec `package-lock.json` et le dossier `packages/client-tv/android/` : la construction de l'APK en a besoin.
2. Sur Render : **New → Blueprint**, choisir le dépôt. Render lit `render.yaml` et crée le service `nuit-a-malbrume`.
3. Attendre la fin du build, puis ouvrir `https://<nom>.onrender.com/health` : la page doit afficher `"status":"ok"`.
4. Dans GitHub, définir la variable `SERVER_URL`, lancer le workflow, télécharger l'APK (section 3.1), puis l'installer sur la télé (sections 3.2 et 3.3).
5. Jouer (section 3.4).

## Partie 1 : Render

### 1.1 Ce qui tourne sur Render

Un seul service web sert tout le jeu :

| Adresse | Contenu |
| --- | --- |
| `/` | La manette des téléphones (navigateur). |
| `/tv/` | Le client télé dans un navigateur. L'appli Android TV, elle, n'utilise que `/health` et `/socket.io/` sur le serveur. |
| `/socket.io/` | Le temps réel (Socket.IO, WebSocket avec repli en polling). |
| `/health` | Contrôle de santé, en JSON. Code 200 quand le serveur tourne. |

Tout est gratuit : plan `free` de Render, aucun service payant, aucun SDK payant.

### 1.2 Fichiers concernés

| Fichier | Rôle |
| --- | --- |
| `render.yaml` | Blueprint : service web, plan `free`, commandes de build et de démarrage, contrôle de santé. |
| `scripts/render-build.js` | Build : installation complète (dépendances de développement incluses), puis `npm run build`. |
| `packages/server/src/index.js` | Point d'entrée : lit `PORT`, `PUBLIC_URL`, `RENDER_EXTERNAL_URL`, `CORS_ORIGINS`, `ADVENTURES_DIR`. |
| `packages/server/src/server.js` | Express + Socket.IO, CORS, service des clients construits. |

Commandes utilisées par Render : build `npm run render:build`, démarrage `npm start`. Aucune ne contient `&&` ni `|`.

### 1.3 Première mise en ligne

1. Pousser le dépôt sur GitHub.
2. Sur Render : **New → Blueprint**, puis choisir le dépôt. Render crée le service `nuit-a-malbrume` (plan `free`).
3. Attendre la fin du build. Les journaux affichent `[render-build] Construction terminée.`
4. Ouvrir `https://<nom>.onrender.com/health`. La réponse doit avoir le code 200 et cette forme (`uptimeSeconds`, `adventures`, `rooms` et `players` varient) :

   ```json
   {"status":"ok","protocol":1,"uptimeSeconds":2,"adventures":1,"rooms":0,"players":0}
   ```

5. Ouvrir `https://<nom>.onrender.com/` sur un téléphone : la page de la manette doit s'afficher.

Tant que le client télé n'est pas construit, `/tv/` répond **503** avec « Client télé non construit ».

### 1.4 Variables d'environnement

| Variable | Obligatoire | Valeur | Rôle |
| --- | --- | --- | --- |
| `PORT` | Non (fournie par Render) | `10000` sur Render | Port d'écoute. `3000` par défaut en local. |
| `RENDER_EXTERNAL_URL` | Non (fournie par Render) | `https://<nom>.onrender.com` | Adresse publique : QR code et CORS. |
| `PUBLIC_URL` | Non | adresse publique complète | Remplace `RENDER_EXTERNAL_URL` (utile hors Render). |
| `CORS_ORIGINS` | Non | origines séparées par des virgules | Origines web supplémentaires. Déclarée `sync: false` dans `render.yaml` : à renseigner dans le tableau de bord si besoin. |
| `ADVENTURES_DIR` | Non | chemin d'un dossier | Dossier des aventures (défaut : `adventures/catalog`). |
| `NODE_VERSION` | Non | `20` | Version de Node.js (déjà dans `render.yaml`). |

Aucun secret n'est nécessaire.

### 1.5 Démarrage à froid (offre gratuite)

Render met un service gratuit en veille après environ 15 minutes sans trafic. La **première requête** après la veille attend le redémarrage : compter **environ 50 secondes**. C'est une estimation, non mesurée sur ce projet.

Conséquences :

- ouvrir l'adresse du jeu quelques minutes avant la partie ;
- la télé affiche « Réveil du serveur… » pendant l'attente ;
- une salle en cours est **perdue** si le service s'endort entre deux parties : il faut en recréer une.

### 1.6 CORS et WebSocket

- Sont autorisées : les origines de l'appli Android TV (`https://localhost`, `http://localhost`, `capacitor://localhost`), l'adresse publique (`PUBLIC_URL` ou `RENDER_EXTERNAL_URL`), les origines de `CORS_ORIGINS`, et `localhost` / `127.0.0.1` en développement. Une autre origine est refusée.
- Render gère les WebSocket sur ses services web : rien à configurer.
- Un message Socket.IO est limité à 16 Ko.
- Dans un navigateur, `/` et `/tv/` partagent le même domaine : CORS n'intervient pas.

## Partie 2 : Vérifier en local

Ce parcours reproduit le déploiement sur votre ordinateur. Commandes à lancer une par une.

```
npm install
npm run build
npm start
```

Sous Windows PowerShell, pour un autre port que 3000, définir la variable d'abord :

```
$env:PORT = "10000"
npm start
```

Sous Linux, macOS ou Git Bash : `PORT=10000 npm start`.

Dans un second terminal, vérifier :

```
node scripts/check-health.js 3000
```

Ce script affiche le code et le corps de `/health`, `/` et `/tv/`, puis sort en erreur si `/health` ou `/` ne répond pas 200. Remplacer `3000` par le port utilisé.

Attendus :

- `/health` : code 200, `"status":"ok"` ;
- `/` : la page de la manette ;
- `/tv/` : le client télé, ou 503 tant qu'il n'est pas construit.

Les tests automatiques vérifient ces points sur un vrai serveur : `npm test`.

## Partie 3 : Installer l'appli sur la télé

### 3.1 Récupérer l'APK depuis GitHub Actions

Le workflow « APK Android TV » construit l'APK sur GitHub, sans rien installer sur votre ordinateur.

1. **Donner l'adresse du serveur.** Sur GitHub : **Settings → Secrets and variables → Actions → Variables → New repository variable**. Nom : `SERVER_URL`. Valeur : l'adresse Render, par exemple `https://nuit-a-malbrume.onrender.com`. Il faut une adresse en **https**, sans chemin.
2. **Lancer le workflow.** Onglet **Actions**, workflow **APK Android TV**, bouton **Run workflow**. Le workflow se lance aussi à chaque push sur `master` ou `main`. Il lance les tests puis construit l'APK.
3. **Télécharger l'APK.** Être connecté à GitHub, ouvrir l'exécution terminée (coche verte), section **Artifacts**, télécharger **nuit-a-malbrume-tv**. GitHub livre un fichier `.zip` : l'extraire. L'APK s'y trouve, normalement dans un sous-dossier `debug` (ou `release`). Un artefact expire après un délai (90 jours par défaut) : relancer alors le workflow.

Sans secret de signature, le fichier est `app-debug.apk`. La clé de debug change à chaque exécution du workflow : **désinstaller l'ancienne version** avant d'installer la nouvelle. Avec les secrets de signature, le fichier est `app-release.apk` : remplacer le nom dans les commandes ci-dessous.

Un APK signé avec une clé stable (mises à jour sans désinstaller) est décrit dans [`android-tv.md`](android-tv.md#3-construire-avec-github-actions).

### 3.2 Préparer la télé

Sur la télé, activer les **options pour les développeurs** :

- **Android TV / Google TV** : dans les réglages (souvent À propos), appuyer 7 fois sur le numéro de build pour activer les options pour les développeurs. Puis y activer **Débogage réseau** (ou **Débogage USB**). Les menus varient selon le modèle.
- **Fire TV** : Paramètres → Ma Fire TV → Options développeur : activer **Débogage ADB** et **Applications de sources inconnues** (ou « Installer des applis inconnues »). Si « Options développeur » n'apparaît pas : Ma Fire TV → À propos, puis appuyer 7 fois sur le nom de l'appareil.

### 3.3 Installer l'APK

Trois moyens, du plus simple au plus technique.

**A. Avec une clé USB** (Android TV, Google TV avec un port USB) : sur un ordinateur, copier `app-debug.apk` sur la clé. La brancher sur la télé et ouvrir l'APK avec un gestionnaire de fichiers gratuit (à installer depuis la boutique de la télé s'il n'y en a pas). Quand le système le demande, autoriser ce gestionnaire à installer des applis inconnues.

**B. Avec Downloader** (Fire TV) : installer l'application gratuite **Downloader**, et l'autoriser dans les options développeur à installer des applis inconnues. Saisir un lien direct vers l'APK, puis installer. Le lien de l'artefact GitHub ne convient pas (il demande une connexion et livre un `.zip`) : il faut d'abord extraire l'APK et le mettre en ligne soi-même.

**C. Avec un ordinateur et adb** (Android TV, Google TV, Fire TV ; même réseau Wi-Fi que la télé). `adb` fait partie des « SDK Platform-Tools » gratuits d'Android : les télécharger et les extraire. Puis, depuis le dossier qui contient l'APK :

```
adb connect ADRESSE_IP_DE_LA_TELE
adb install -r app-debug.apk
```

L'adresse IP de la télé se lit dans ses réglages réseau. Au premier `adb connect`, accepter la demande d'autorisation affichée sur la télé.

L'appli apparaît sur l'écran d'accueil avec sa bannière (Android TV et Google TV), ou dans « Vos applications » (Fire TV). Les Fire TV sous Vega OS (non Android) ne peuvent pas installer d'APK.

### 3.4 Premier lancement

1. Ouvrir « Nuit à Malbrume » sur la télé.
2. Si l'adresse du serveur n'a pas été fixée à la construction, l'écran de saisie s'affiche : taper `https://<nom>.onrender.com`. L'adresse est mémorisée.
3. L'écran « Réveil du serveur… » interroge le serveur pendant 90 secondes au plus (réveil d'environ 50 secondes). « Réessayer maintenant » apparaît après 20 secondes.
4. L'écran d'accueil apparaît, avec la mention « Serveur connecté. » Choisir **Créer une salle** : le code à 4 lettres et le QR code s'affichent.
5. Chaque joueur (2 à 6) scanne le QR code et tape son prénom. Le premier arrivé choisit l'aventure sur son téléphone et lance la partie. Règles : [`regles.md`](regles.md).

Sans appli, la télé peut aussi être un navigateur ouvert sur `https://<nom>.onrender.com/tv/`.

### 3.5 Télécommande

- Flèches : déplacer le focus. OK : activer.
- Retour : revenir en arrière, ou ouvrir « Quitter ».

## Partie 4 : Problèmes fréquents

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Build Render en échec | Dépendance ou version de Node | Vérifier `NODE_VERSION` (20) et les journaux `[render-build]`. |
| `/health` ne répond pas au démarrage | Premier réveil (environ 50 s) | Attendre puis réessayer. |
| `npm start` échoue avec `EADDRINUSE` | Un autre processus occupe le port (souvent un ancien serveur) | Arrêter ce processus, ou choisir un autre `PORT`. |
| `/tv/` renvoie 503 | Client télé non construit | Lancer `npm run build`. |
| Téléphones bloqués à la connexion | Origine refusée par CORS | Ajouter l'origine dans `CORS_ORIGINS`. |
| Aventure absente du jeu | JSON invalide | Lire `[catalogue] Aventure ignorée` dans les journaux, puis `npm run validate:adventures`. |
| Workflow GitHub en échec | Tests ou build | Ouvrir l'exécution, lire la dernière étape en échec. |
| Mise à jour de l'APK refusée | Signature différente | Désinstaller l'ancienne version. |
| « Le serveur ne répond pas » sur la télé | Adresse fausse, pas d'Internet ou serveur arrêté | Choisir « Changer l'adresse » et vérifier `/health` depuis un téléphone. |

Pour aller plus loin (construction locale, Gradle, Android Studio, images) : [`android-tv.md`](android-tv.md). Pour jouer : [`regles.md`](regles.md). Pour écrire une aventure : [`creer-une-aventure.md`](creer-une-aventure.md).
