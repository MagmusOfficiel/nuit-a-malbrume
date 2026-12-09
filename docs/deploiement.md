# Déployer et installer GameNight

Ce guide suit deux parcours :

1. **Le serveur sur Render** (offre gratuite). Déjà en place pour ce projet ; à refaire seulement pour un autre compte.
2. **L'appli sur la télé** (APK Android TV, Google TV ou Fire TV) depuis les artefacts GitHub Actions. Une fois par télé.

Les téléphones des joueurs n'ont rien à installer : ils ouvrent simplement l'adresse du jeu dans le navigateur.

> **État réel au 8 décembre 2026 (renommage GameNight, T-44).**
> - **Nouvelle adresse :** https://game-night-qnj2.onrender.com. Elle n'existe qu'une fois le service Render créé ou renommé à la main (section 1.8) : **non vérifiée en ligne** à ce jour.
> - **Avant le renommage :** l'ancien service répondait 200 sur `/health`, `/` et `/tv/` (T-21), et le workflow « APK Android TV » était vert (run 47348293374, commit `05a3b6e`).
> - **APK :** il s'appelle désormais GameNight (artefact `GameNight`). Il vise `https://game-night-qnj2.onrender.com` par défaut, sauf si la variable GitHub `SERVER_URL` contient encore l'ancienne adresse (section 2.1).
> - **Pas encore vérifié :** la durée du réveil à froid (estimée à environ 50 secondes, non mesurée), l'onglet Environment de Render, l'installation de l'APK sur une vraie télé, et une partie jouée avec de vrais téléphones. Voir [`recette.md`](recette.md).

## À quoi ça sert

- Héberger le jeu gratuitement pour que les téléphones et la télé puissent s'y connecter.
- Installer l'appli sur la télé, sans passer par le Play Store.

## Démarrage rapide

**Pour jouer avec ce serveur (télé seule) :**

1. Télécharger l'APK (section 2.1) et l'installer sur la télé (section 2.3).
2. Ouvrir l'appli. Si elle demande une adresse, taper `https://game-night-qnj2.onrender.com`.
3. Ouvrir l'appli une minute avant la partie, à cause de la mise en veille (section 1.6).

**Pour mettre le serveur en ligne sur un autre compte :**

1. Pousser le dépôt sur GitHub, avec `package-lock.json` et le dossier `packages/client-tv/android/`.
2. Sur Render : **New → Blueprint**, choisir le dépôt. Render lit `render.yaml` et crée le service `game-night`.
3. Ouvrir `https://<nom>.onrender.com/health` : la page doit afficher `"status":"ok"`.
4. Dans GitHub, définir la variable `SERVER_URL` puis lancer le workflow (section 2.1).

## Partie 1 : Render

### 1.1 Ce qui tourne sur Render

Un seul service web sert tout le jeu :

| Adresse | Contenu |
| --- | --- |
| `/` | La manette des téléphones (navigateur). |
| `/tv/` | Le client télé. L'appli Android TV le charge une fois le serveur réveillé ; un navigateur peut aussi l'ouvrir. |
| `/download` | Page d'installation de l'appli télé GameNight (nom, adresse à saisir, artefact GitHub). |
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

### 1.3 Liaison avec GitHub et déploiement automatique

- Le service `game-night` est créé à partir du Blueprint `render.yaml` et relié au dépôt GitHub du projet, branche `master`.
- **Chaque push sur `master` déclenche un nouveau déploiement** de Render. Le réglage se lit dans l'onglet **Settings** du service. Cet onglet n'a pas été relu depuis Render pour ce guide.
- Le déploiement de Render et la construction de l'APK sont indépendants : un push lance les deux, chacun de son côté.

### 1.4 Première mise en ligne (autre compte)

1. Pousser le dépôt sur GitHub.
2. Sur Render : **New → Blueprint**, puis choisir le dépôt. Render crée le service `game-night` (plan `free`).
3. Attendre la fin du build. Les journaux affichent `[render-build] Construction terminée.`
4. Ouvrir `https://<nom>.onrender.com/health`. La réponse doit avoir le code 200 et cette forme (`uptimeSeconds`, `adventures`, `rooms` et `players` varient) :

   ```json
   {"status":"ok","protocol":1,"uptimeSeconds":2,"adventures":1,"rooms":0,"players":0}
   ```

5. Ouvrir `https://<nom>.onrender.com/` sur un téléphone : la page de la manette doit s'afficher.
6. Ouvrir `https://<nom>.onrender.com/tv/` : le client télé doit s'afficher. Tant que le client télé n'est pas construit, cette adresse répond **503** avec « Client télé non construit ».

### 1.5 Variables d'environnement

Le fichier `render.yaml` ne déclare que `NODE_VERSION` et `CORS_ORIGINS`. Les autres valeurs viennent de Render ou du code.

| Variable | Obligatoire | Valeur | Rôle |
| --- | --- | --- | --- |
| `NODE_VERSION` | Déjà dans `render.yaml` | `20` | Version de Node.js. |
| `PORT` | Non (fournie par Render) | fixée par Render | Port d'écoute. `3000` par défaut en local. |
| `RENDER_EXTERNAL_URL` | Non (fournie par Render) | `https://<nom>.onrender.com` | Adresse publique : QR code et CORS. Attendu en production : `https://game-night-qnj2.onrender.com/?code=…`. |
| `CORS_ORIGINS` | Non | origines séparées par des virgules | Origines web supplémentaires. Déclarée `sync: false` : à renseigner dans le tableau de bord si besoin. Non renseignée pour ce projet. |
| `PUBLIC_URL` | Non | adresse publique complète | Remplace `RENDER_EXTERNAL_URL`. Inutile sur Render. |
| `ADVENTURES_DIR` | Non | chemin d'un dossier | Dossier des aventures (défaut : `adventures/catalog`). |

Aucun secret n'est nécessaire. L'onglet **Environment** du tableau de bord Render n'a pas été relu pour ce guide.

### 1.6 Démarrage à froid (offre gratuite)

Render met un service gratuit en veille après environ 15 minutes sans trafic. La **première requête** après la veille attend le redémarrage : compter **environ 50 secondes**. C'est une estimation, non mesurée sur ce projet.

Conséquences :

- ouvrir l'appli de la télé quelques minutes avant la partie ;
- la télé affiche « Réveil du serveur… » pendant l'attente ;
- une salle en cours est **perdue** si le service s'endort entre deux parties : il faut en recréer une.

### 1.7 CORS et WebSocket

- Sont autorisées : les origines de l'appli Android TV (`https://localhost`, `http://localhost`, `capacitor://localhost`), l'adresse publique (`PUBLIC_URL` ou `RENDER_EXTERNAL_URL`), les origines de `CORS_ORIGINS`, et `localhost` / `127.0.0.1` en développement. Une autre origine est refusée.
- Render gère les WebSocket sur ses services web : rien à configurer.
- Un message Socket.IO est limité à 16 Ko.
- Dans un navigateur, `/` et `/tv/` partagent le même domaine : CORS n'intervient pas.

### 1.8 Passer à GameNight : étapes manuelles sur Render

Le dépôt nomme le service `game-night` (`render.yaml`), ce qui donne l'adresse **https://game-night-qnj2.onrender.com** (sans `www`). Render ne renomme rien tout seul : il faut agir dans son tableau de bord. Ces étapes n'ont pas été faites ni vérifiées par l'équipe.

**Option A (conseillée) : créer un nouveau service par Blueprint.**

1. Pousser le dépôt sur GitHub (`render.yaml` à jour).
2. Sur [dashboard.render.com](https://dashboard.render.com) : **New → Blueprint**, choisir le dépôt, valider. Render crée le service `game-night` (plan `free`).
3. Si Render indique que le nom `game-night` est pris (les sous-domaines `onrender.com` sont uniques pour tous les comptes), il ajoute un suffixe (par exemple `game-night-ab12`). Noter l'adresse réelle, puis la mettre dans la variable GitHub `SERVER_URL` (section 2.1) et dans la documentation.
4. Vérifier `https://game-night-qnj2.onrender.com/health` (code 200, `"status":"ok"`), puis `/`, `/tv/` et `/download`. Ou, depuis la racine du dépôt : `node scripts/probe-join-url.js https://game-night-qnj2.onrender.com` (le `joinUrl` affiché doit commencer par cette adresse).
5. Supprimer l'ancien service quand le nouveau fonctionne (**Settings → Delete Web Service**), pour ne pas laisser deux services se réveiller.

**Option B : renommer le service existant.**

1. Ouvrir l'ancien service, onglet **Settings**, champ **Name** : taper `game-night`, enregistrer.
2. Le nom affiché change, mais **le sous-domaine `onrender.com` reste en général l'ancien**. Si l'adresse affichée en haut de la page du service n'est pas `https://game-night-qnj2.onrender.com`, revenir à l'option A.
3. Le Blueprint relié au service peut aussi demander de synchroniser le nouveau nom : accepter.

**Après l'une ou l'autre option :**

- Sur GitHub : mettre `SERVER_URL` à `https://game-night-qnj2.onrender.com` (ou la supprimer), puis relancer le workflow « APK Android TV » (section 2.1).
- Sur chaque télé où l'ancienne appli est installée : installer le nouvel APK. Si l'appli a mémorisé l'ancienne adresse, l'écran « Réveil du serveur… » échouera : choisir **Changer l'adresse** et taper `https://game-night-qnj2.onrender.com`.
- Tout reste gratuit : plan `free`, aucun domaine personnalisé, aucune option payante.

## Partie 2 : Installer l'appli sur la télé

### 2.1 Récupérer l'APK depuis GitHub Actions

Le workflow « APK Android TV » construit l'APK sur GitHub, sans rien installer sur votre ordinateur.

1. **Vérifier l'adresse du serveur.** Sur GitHub : **Settings → Secrets and variables → Actions → Variables**. La variable `SERVER_URL` doit valoir `https://game-night-qnj2.onrender.com` (ou l'adresse de votre service), ou être absente : le workflow prend alors `https://game-night-qnj2.onrender.com`. **Si elle contient l'ancienne adresse, la corriger** : elle l'emporte sur la valeur par défaut. Elle doit être en **https**, sans chemin ni `/` final. Pour créer la variable : **New repository variable**.
2. **Lancer le workflow.** Onglet **Actions**, workflow **APK Android TV**, bouton **Run workflow**. Le workflow se lance aussi à chaque push sur `master` ou `main`. Il lance les tests puis construit l'APK.
3. **Télécharger l'APK.** Être connecté à GitHub, ouvrir l'exécution terminée (coche verte), section **Artifacts**, télécharger **GameNight**. GitHub livre un fichier `.zip` : l'extraire. L'APK s'y trouve, normalement dans un sous-dossier `debug` (ou `release`). Un artefact expire après un délai (90 jours par défaut) : relancer alors le workflow.

Sans secret de signature, le fichier est `GameNight-debug.apk`. La clé de debug change à chaque exécution du workflow : **désinstaller l'ancienne version** avant d'installer la nouvelle. Avec les secrets de signature, le fichier est `GameNight-release.apk` : remplacer le nom dans les commandes ci-dessous.

Un APK signé avec une clé stable (mises à jour sans désinstaller) est décrit dans [`android-tv.md`](android-tv.md#3-construire-avec-github-actions).

### 2.2 Préparer la télé

Sur la télé, activer les **options pour les développeurs** :

- **Android TV / Google TV** : dans les réglages (souvent À propos), appuyer 7 fois sur le numéro de build pour activer les options pour les développeurs. Puis y activer **Débogage réseau** (ou **Débogage USB**). Les menus varient selon le modèle.
- **Fire TV** : Paramètres → Ma Fire TV → Options développeur : activer **Débogage ADB** et **Applications de sources inconnues** (ou « Installer des applis inconnues »). Si « Options développeur » n'apparaît pas : Ma Fire TV → À propos, puis appuyer 7 fois sur le nom de l'appareil.

### 2.3 Installer l'APK

Trois moyens, du plus simple au plus technique.

**A. Avec une clé USB** (Android TV, Google TV avec un port USB) : sur un ordinateur, copier `GameNight-debug.apk` sur la clé. La brancher sur la télé et ouvrir l'APK avec un gestionnaire de fichiers gratuit (à installer depuis la boutique de la télé s'il n'y en a pas). Quand le système le demande, autoriser ce gestionnaire à installer des applis inconnues.

**B. Avec Downloader** (Fire TV) : installer l'application gratuite **Downloader**, et l'autoriser dans les options développeur à installer des applis inconnues. Saisir un lien direct vers l'APK, puis installer. Le lien de l'artefact GitHub ne convient pas (il demande une connexion et livre un `.zip`) : il faut d'abord extraire l'APK et le mettre en ligne soi-même.

**C. Avec un ordinateur et adb** (Android TV, Google TV, Fire TV ; même réseau Wi-Fi que la télé). `adb` fait partie des « SDK Platform-Tools » gratuits d'Android : les télécharger et les extraire. Puis, depuis le dossier qui contient l'APK :

```
adb connect ADRESSE_IP_DE_LA_TELE
adb install -r GameNight-debug.apk
```

L'adresse IP de la télé se lit dans ses réglages réseau. Au premier `adb connect`, accepter la demande d'autorisation affichée sur la télé.

L'appli apparaît sur l'écran d'accueil avec sa bannière (Android TV et Google TV), ou dans « Vos applications » (Fire TV). Les Fire TV sous Vega OS (non Android) ne peuvent pas installer d'APK.

### 2.4 Premier lancement

1. Ouvrir « GameNight » sur la télé.
2. Si l'adresse du serveur n'a pas été fixée à la construction, l'écran de saisie s'affiche : taper `https://game-night-qnj2.onrender.com` (ou l'adresse de votre service). L'adresse est mémorisée.
3. L'écran « Réveil du serveur… » interroge le serveur pendant 90 secondes au plus (réveil d'environ 50 secondes). « Réessayer maintenant » apparaît après 20 secondes.
4. L'appli charge le client télé du serveur (`/tv/`), toujours à jour : les nouveaux jeux apparaissent sans réinstaller l'appli. L'écran d'accueil apparaît, avec la mention « Serveur connecté. » Choisir **Créer une salle** : le code à 4 lettres et le QR code s'affichent.
5. Chaque joueur (2 à 6) scanne le QR code ou ouvre l'adresse du jeu, tape le code, puis son prénom. Le premier arrivé choisit l'aventure sur son téléphone et lance la partie. Règles : [`regles.md`](regles.md).

Sans appli, la télé peut aussi être un navigateur ouvert sur `https://game-night-qnj2.onrender.com/tv/`. La page `https://game-night-qnj2.onrender.com/download` résume l'installation.

### 2.5 Télécommande

- Flèches : déplacer le focus. OK : activer.
- Retour : revenir en arrière, ou ouvrir « Quitter ».

## Partie 3 : Problèmes fréquents

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Build Render en échec | Dépendance ou version de Node | Vérifier `NODE_VERSION` (20) et les journaux `[render-build]`. |
| `/health` ne répond pas tout de suite | Premier réveil (environ 50 s) | Attendre puis réessayer. |
| `/tv/` renvoie 503 | Client télé non construit | Vérifier dans les journaux Render que le build (`npm run render:build`) a réussi. |
| Téléphones bloqués à la connexion | Origine refusée par CORS | Ajouter l'origine dans `CORS_ORIGINS`. |
| Aventure absente du jeu | JSON invalide | Lire `[catalogue] Aventure ignorée` dans les journaux, puis `npm run validate:adventures`. |
| Workflow GitHub en échec | Tests ou build | Ouvrir l'exécution, lire la dernière étape en échec. |
| Variable `SERVER_URL` absente | Définie après le dernier run | La définir, puis relancer le workflow. |
| Mise à jour de l'APK refusée | Signature différente | Désinstaller l'ancienne version. |
| « Le serveur ne répond pas » sur la télé | Adresse fausse, pas d'Internet ou serveur arrêté | Choisir « Changer l'adresse » et vérifier `/health` depuis un téléphone. |

Pour aller plus loin (construction locale, Gradle, Android Studio, images) : [`android-tv.md`](android-tv.md). Pour jouer : [`regles.md`](regles.md). Pour écrire une aventure : [`creer-une-aventure.md`](creer-une-aventure.md).

## Partie 4 : Développement local (optionnel)

Cette partie concerne les contributeurs. Les joueurs n'en ont pas besoin : ils utilisent l'adresse Render.

L'appli Android TV exige une adresse en `https` : elle ne se connecte pas à un serveur local. Un serveur local sert donc aux tests du code et aux essais sur un réseau de maison, avec un navigateur.

### 4.1 Lancer le serveur

Lancer les commandes une par une, depuis la racine du projet :

```
npm install
npm run build
npm start
```

Le serveur écoute sur le port **3000**. Vérifier, dans un second terminal :

```
node scripts/check-health.js 3000
```

Ce script affiche le code et le corps de `/health`, `/` et `/tv/`, puis sort en erreur si `/health` ou `/` ne répond pas 200. Remplacer `3000` par le port utilisé. Les tests automatiques vérifient ces points sur un vrai serveur : `npm test`.

### 4.2 Changer de port

Sous Windows PowerShell :

```
$env:PORT = "10000"
npm start
```

Sous Linux, macOS ou Git Bash : `PORT=10000 npm start`.

### 4.3 Erreur EADDRINUSE

`npm start` affiche `EADDRINUSE` quand le port est déjà occupé, souvent par un ancien serveur resté ouvert. Sous Windows, trouver le processus avec `netstat -ano` (colonne PID, pour le port concerné), puis l'arrêter. Autre solution : choisir un autre port (section 4.2).

### 4.4 Faire jouer des téléphones sur le réseau local

Le PC et les téléphones doivent être sur le même Wi-Fi.

1. Trouver l'adresse IPv4 du PC : `ipconfig` sous Windows (ligne « Adresse IPv4 »), par exemple `192.168.1.20`.
2. Démarrer le serveur avec cette adresse, pour que le QR code la reprenne :

   ```
   $env:PUBLIC_URL = "http://192.168.1.20:3000"
   npm start
   ```

3. Sur l'écran qui sert de télé, ouvrir `http://192.168.1.20:3000/tv/`. Ne pas utiliser `localhost` : les téléphones ne pourraient pas rejoindre le serveur.
4. Si Windows demande une autorisation du pare-feu, autoriser Node.js sur les **réseaux privés**. Si les téléphones n'atteignent toujours pas le PC, vérifier ce réglage du pare-feu.

### 4.5 Tests

```
npm test
```

Ce lancement regroupe les tests du moteur, du serveur, des deux clients et des aventures. Pour valider une aventure seule : `npm run validate:adventures`.
