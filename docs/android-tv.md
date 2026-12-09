# Appli Android TV (Capacitor)

L'APK embarque le build de `packages/client-tv` (React + Vite) dans une WebView Capacitor 6. Tout est gratuit : aucun SDK payant, aucun service Google (ni Play Services, ni Firebase, ni Chromecast).

> **État actuel :** les écrans TV existent. L'APK contient la connexion au serveur, l'accueil, la salle (code et QR), le choix de l'aventure et des personnages, la narration, le vote et sa révélation, les énigmes, la mort, la pause et la fin. Les décors, portraits et images d'objets s'affichent quand leur fichier existe dans `assets/images/` au moment du build. La télé joue les sons embarqués depuis `assets/sounds/` ; la WebView de Capacitor autorise leur lecture sans appui préalable (aucun réglage à ajouter). Rien n'a encore été essayé sur un appareil : voir [`recette.md`](recette.md). Organisation du code : [`packages/client-tv/README.md`](../packages/client-tv/README.md).

## 1. Contenu

| Élément | Emplacement |
| --- | --- |
| Écrans de jeu | `packages/client-tv/src/GameRoot.jsx` et `src/game/` |
| Configuration Capacitor (`fr.malbrume.tv`) | `packages/client-tv/capacitor.config.json` |
| Projet Android (à versionner en entier, voir § 3) | `packages/client-tv/android/` |
| Manifeste : leanback et tactile facultatifs, `LAUNCHER` et `LEANBACK_LAUNCHER`, paysage | `android/app/src/main/AndroidManifest.xml` |
| Bannière TV 320 × 180 | `android/app/src/main/res/drawable-xhdpi/banner.png` |
| Générateur de la bannière, des icônes et des écrans de démarrage | `packages/client-tv/scripts/generate-assets.js` |
| Workflow de construction | `.github/workflows/android-tv.yml` |

Versions : Node.js 20, JDK 17, Android minimum 5.1 (API 22), cible API 34. Capacitor 7 et suivants exigent le JDK 21 : ne pas monter de version sans changer le workflow.

## 2. Adresse du serveur

Ordre de priorité dans l'APK :

1. l'adresse saisie sur la télé (mémorisée) ;
2. la variable de build `VITE_SERVER_URL` ;
3. sinon, l'écran de saisie s'affiche au démarrage.

Le workflow GitHub Actions remplit `VITE_SERVER_URL` dans cet ordre : adresse saisie dans « Run workflow », sinon variable de dépôt `SERVER_URL`, sinon **`https://game-night-qnj2.onrender.com`** (adresse par défaut de GameNight). Si la variable `SERVER_URL` existe encore avec une ancienne adresse, elle l'emporte : la mettre à jour ou la supprimer (**Settings → Secrets and variables → Actions → Variables**).

L'application exige `https`. Un chemin éventuel (`/tv/`) est ignoré.

Dans un navigateur (`/tv/` sur le serveur), l'adresse est celle de la page.

### Chargement du site distant

L'APK embarque une petite coquille (saisie de l'adresse, écran « Réveil du serveur… »). Dès que `/health` répond, elle charge **`<adresse>/tv/`**, le client télé servi par le serveur. Les nouveaux jeux déployés sur Render apparaissent donc sans réinstaller l'appli.

- Les hôtes autorisés sont listés dans `server.allowNavigation` de `packages/client-tv/capacitor.config.json` (`game-night-qnj2.onrender.com` et `*.onrender.com`) et, à l'identique, dans `REMOTE_HOSTS` de `packages/client-tv/src/serverUrl.js`.
- Pour un serveur hors de `onrender.com`, l'APK garde le client embarqué (sinon Android ouvrirait le navigateur). Ajouter l'hôte aux deux listes, puis reconstruire l'APK.
- Une fois sur la page distante, l'adresse du serveur est celle de la page.
- Non vérifié sur une vraie télé : le chargement distant et la touche Retour sur la page distante.

## 2 bis. Nom, icône et bannière

- Nom affiché : **GameNight** (`appName` de `capacitor.config.json`, `app_name` de `res/values/strings.xml`). L'identifiant `fr.malbrume.tv` ne change pas, pour que l'appli déjà installée se mette à jour.
- Icône et bannière (320 × 180) : déposer les fichiers dans `packages/client-tv/branding/`, puis lancer `npm run android:assets -w @malbrume/client-tv`. Détail : [`packages/client-tv/branding/README.md`](../packages/client-tv/branding/README.md). Sans fichier, des images provisoires « GAME NIGHT » sont générées.
- Fichiers produits par Gradle : `GameNight-debug.apk` ou `GameNight-release.apk`.

## 3. Construire avec GitHub Actions

Le workflow « APK Android TV » s'exécute sur chaque push de `master` ou `main`, sur les pull requests et à la demande. Il lance `npm ci`, `npm test`, le build du client télé, `cap sync android`, puis Gradle. L'APK est publié dans l'artefact **GameNight** de l'exécution (le télécharger donne un `.zip` contenant l'APK).

GitHub Actions est gratuit pour un dépôt public ; un dépôt privé dispose d'un quota mensuel gratuit.

### Run de référence

Historique : les runs ci-dessous datent d'avant le renommage GameNight (T-44). Leur artefact portait l'ancien nom `malbrume-tv` et leur APK visait l'ancien service Render. Les prochains runs publient l'artefact **GameNight**.

Le premier run du dépôt `<compte>/<dépôt>` (remplacer par le compte GitHub et le nom du dépôt du projet) a réussi : tests, build du client télé, APK de debug et publication de l'artefact.

| Date | Lien du run | Commit | Artefact |
| --- | --- | --- | --- |
| 4 décembre 2026 | run n° 1 (`https://github.com/<compte>/<dépôt>/actions/runs/47307591263`) | `ac10377` | ancien artefact (environ 4,5 Mo, APK de debug), disponible jusqu'au 4 mars 2027 |
| 4 décembre 2026 | run n° 47348293374 (`https://github.com/<compte>/<dépôt>/actions/runs/47348293374`) | `05a3b6e` | ancien artefact (APK de debug), réussi, déclenché à la main |

Pour télécharger l'APK : se connecter à GitHub, ouvrir le lien du run, puis cliquer sur **GameNight** dans la section « Artifacts » en bas de page. Après expiration, relancer le workflow avec **Run workflow**. Les runs sont listés dans l'onglet **Actions** du dépôt sur GitHub.

**Adresse du serveur dans cet APK :** la variable `SERVER_URL` visait l'ancien service Render au moment du run `05a3b6e` (contrôle de la valeur par comparaison, T-22). Pour GameNight, mettre `SERVER_URL` à `https://game-night-qnj2.onrender.com` (ou la supprimer) avant le prochain run. Si la télé demande quand même l'adresse au démarrage, la saisir, puis vérifier la variable (§ 2) et relancer le workflow. L'APK n'a pas encore été installé ni essayé sur un appareil.

### Première publication

Déjà faite pour ce dépôt : le projet est relié à GitHub (remote `origin`). La procédure reste utile pour le publier ailleurs. Lancer les commandes depuis la racine du projet, une par une.

**1. Tout commiter.** GitHub ne construit que ce qui est commité. Il faut notamment `package-lock.json`, tous les `package.json` modifiés (sinon `npm ci` échoue), le code modifié et le projet `packages/client-tv/android/` (`gradlew`, wrapper Gradle, `MainActivity.java`, ressources).

```
git status
git add -A
git status
git commit -m "Préparer la construction de l'APK par GitHub Actions"
```

Avant le `git commit`, relire la liste : aucun mot de passe, fichier `.env` ni magasin de clés (`*.keystore`, `*.jks`) ne doit y figurer. Les dépendances et les fichiers générés (`node_modules/`, `dist/`, `build/`, `assets/public`) sont exclus par les `.gitignore`. Après le commit, `git status` ne doit plus rien lister.

**2. Relier le dépôt à GitHub.** Vérifier d'abord avec `git remote -v`. Si `origin` apparaît, passer à l'étape suivante. Sinon, créer un dépôt vide sur GitHub ([github.com/new](https://github.com/new)), sans README, `.gitignore` ni licence, puis :

```
git remote add origin https://github.com/<compte>/<depot>.git
```

Remplacer `<compte>` et `<depot>` par les valeurs du dépôt créé.

**3. Définir la variable `SERVER_URL` avant de pousser**, pour que la première exécution l'utilise. Si le service Render n'existe pas encore (voir [`deploiement.md`](deploiement.md)), passer cette étape : l'APK se construit quand même et demande l'adresse sur la télé. Définir la variable plus tard, puis relancer le workflow. Sur le site GitHub : **Settings → Secrets and variables → Actions → Variables → New repository variable**, nom `SERVER_URL`, valeur l'adresse du serveur (par exemple `https://mon-jeu.onrender.com`).

L'outil en ligne de commande `gh` est facultatif : tout se fait avec `git` et le site GitHub. Il n'était pas installé sur le poste de développement au 4 décembre 2026. S'il est installé et connecté (`gh auth login`) :

```
gh variable set SERVER_URL --body https://game-night-qnj2.onrender.com
```

**4. Pousser.** Le push de `master` lance le workflow :

```
git push -u origin master
```

**5. Suivre l'exécution et récupérer l'APK** : ouvrir l'onglet **Actions**, choisir « APK Android TV », puis l'exécution. L'artefact **GameNight** est en bas de la page de résumé (il faut être connecté à GitHub pour le télécharger). Copier l'adresse de la page dans le tableau « Run de référence ». Pour relancer à la main : bouton **Run workflow**.

Équivalent avec `gh`, s'il est installé :

```
gh run list --workflow android-tv.yml
gh run watch
gh run download --name GameNight
gh workflow run android-tv.yml
```

En cas d'échec, ouvrir l'étape en rouge et conserver son journal pour la correction.

### Fins de ligne et droits de `gradlew`

Le `.gitattributes` de la racine impose des fins de ligne LF à `gradlew` et aux fichiers `*.sh`, même sur un poste Windows. Windows n'enregistre pas le droit d'exécution : le workflow lance donc `chmod +x` sur `gradlew` avant Gradle.

### APK de debug ou release

Sans secrets : `app-debug.apk`. La clé de debug change à chaque exécution de la CI : **désinstaller l'ancienne version** avant d'installer la nouvelle.

Pour un APK release signé avec une clé stable (mises à jour sans désinstaller), créer un magasin de clés une seule fois, avec l'outil du JDK :

```
keytool -genkeypair -v -keystore release.keystore -alias malbrume -keyalg RSA -keysize 2048 -validity 10000
```

Puis ajouter les quatre secrets du dépôt : `ANDROID_KEYSTORE_BASE64` (le fichier encodé en base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Conserver le fichier en lieu sûr et ne jamais le mettre dans le dépôt.

## 4. Construire en local (facultatif)

Il faut le JDK 17 et le SDK Android. Lancer les commandes une par une :

```
npm ci
npm run build -w @malbrume/client-tv
npm exec -w @malbrume/client-tv -- cap sync android
```

Puis, depuis `packages/client-tv/android` : `./gradlew assembleDebug` (`gradlew.bat assembleDebug` sous Windows). Android Studio peut aussi ouvrir ce dossier.

Pour régénérer les images : `npm run android:assets -w @malbrume/client-tv`.

## 5. Installer en sideload

Préparation commune : activer les options pour les développeurs (**Paramètres → À propos**, appuyer 7 fois sur le numéro de build), puis le débogage.

**Avec adb** (ordinateur sur le même réseau que la télé) :

```
adb connect ADRESSE_IP_DE_LA_TELE
adb install -r app-debug.apk
```

| Appareil | Réglages | Sans ordinateur |
| --- | --- | --- |
| Android TV / Google TV | Activer « Débogage USB » ou « Débogage réseau » | Clé USB et un gestionnaire de fichiers autorisé à installer des applis inconnues |
| Fire TV | **Ma Fire TV → Options développeur** : « Débogage ADB » et « Applications de sources inconnues » | Application gratuite « Downloader » avec un lien direct vers l'APK |

L'appli apparaît avec sa bannière sur Android TV et Google TV, et dans « Vos applications » sur Fire TV. Fire TV sous Vega OS (non Android) ne peut pas installer d'APK.

## 6. Télécommande et réveil du serveur

- Flèches : déplacent le focus (anneau braise). OK : active. Retour : ferme la boîte « Quitter » ou la saisie de l'adresse (si une adresse est déjà connue) ; partout ailleurs, ouvre « Quitter ».
- Le serveur gratuit s'endort : l'écran « Réveil du serveur… » interroge `/health` toutes les 5 s pendant 90 s (réveil d'environ 50 s). « Réessayer maintenant » apparaît après 20 s.

## 7. À vérifier sur un vrai appareil

Les tests automatiques contrôlent le manifeste, la bannière, le workflow et les écrans dans un DOM simulé. Ils ne remplacent pas un essai réel :

- présence de l'appli et de la bannière sur l'écran d'accueil ;
- saisie de l'adresse avec le clavier à l'écran ;
- touche Retour, focus et mise à l'échelle ;
- WebView ancienne sur les vieux appareils Fire TV.
