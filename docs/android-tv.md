# Appli Android TV (Capacitor)

L'APK embarque le build de `packages/client-tv` (React + Vite) dans une WebView Capacitor 6. Tout est gratuit : aucun SDK payant, aucun service Google (ni Play Services, ni Firebase, ni Chromecast).

> **État actuel :** l'APK contient la connexion au serveur (saisie de l'adresse, réveil, navigation à la télécommande). Les écrans de jeu de la télé (salle, QR, narration, votes…) ne sont **pas** encore dans le dépôt. Après la connexion, l'appli affiche « Serveur connecté ». Les écrans de jeu se branchent dans `packages/client-tv/src/GameRoot.jsx`.

## 1. Contenu

| Élément | Emplacement |
| --- | --- |
| Configuration Capacitor (`fr.malbrume.tv`) | `packages/client-tv/capacitor.config.json` |
| Projet Android (versionné) | `packages/client-tv/android/` |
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

L'application exige `https`. Un chemin éventuel (`/tv/`) est ignoré. Pour fixer l'adresse dans l'APK construit par GitHub : **Settings → Secrets and variables → Actions → Variables**, créer `SERVER_URL` (par exemple `https://mon-jeu.onrender.com`), ou la saisir dans « Run workflow ».

Dans un navigateur (`/tv/` sur le serveur), l'adresse est celle de la page.

## 3. Construire avec GitHub Actions

Le workflow « APK Android TV » s'exécute sur chaque push de `master` ou `main`, sur les pull requests et à la demande. Il lance `npm ci`, `npm test`, le build du client télé, `cap sync android`, puis Gradle. L'APK est publié dans l'artefact **nuit-a-malbrume-tv** de l'exécution (le télécharger donne un `.zip` contenant l'APK).

GitHub Actions est gratuit pour un dépôt public ; un dépôt privé dispose d'un quota mensuel gratuit.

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

- Flèches : déplacent le focus (anneau braise). OK : active. Retour : revient en arrière ou ouvre « Quitter ».
- Le serveur gratuit s'endort : l'écran « Réveil du serveur… » interroge `/health` toutes les 5 s pendant 90 s (réveil d'environ 50 s). « Réessayer maintenant » apparaît après 20 s.

## 7. À vérifier sur un vrai appareil

Les tests automatiques contrôlent le manifeste, la bannière, le workflow et les écrans dans un DOM simulé. Ils ne remplacent pas un essai réel :

- présence de l'appli et de la bannière sur l'écran d'accueil ;
- saisie de l'adresse avec le clavier à l'écran ;
- touche Retour, focus et mise à l'échelle ;
- WebView ancienne sur les vieux appareils Fire TV.
