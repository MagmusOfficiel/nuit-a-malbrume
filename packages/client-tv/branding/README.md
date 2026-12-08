# Icône et bannière de l'appli télé GameNight

Ce dossier reçoit les images définitives de l'appli Android TV (fichiers de Clara, ticket T12). Tant qu'il est vide, le script génère une icône et une bannière provisoires (texte « GAME NIGHT » sur fond nuit).

## Fichiers attendus

Tous les fichiers sont facultatifs. Chacun remplace l'image générée correspondante.

| Fichier | Format exigé | Rôle |
| --- | --- | --- |
| `banner.png` | PNG de **320 × 180** pixels exactement | Bannière de l'écran d'accueil Android TV et Google TV (leanback). |
| `icon.png` | PNG carré, au moins 192 × 192 (512 × 512 conseillé) | Icône de l'appli (Fire TV, téléphone, liste des applis). |
| `icon-foreground.png` | PNG carré, au moins 192 × 192, fond transparent | Premier plan de l'icône adaptative (Android 8 et plus). Le dessin doit tenir dans le disque central (66 % du côté). Sans ce fichier, `icon.png` est utilisé. |

Le script refuse un fichier qui n'est pas un PNG ou qui n'a pas les bonnes dimensions, et s'arrête avec un message.

## Appliquer les images

Depuis la racine du dépôt, une commande par ligne :

```
npm run android:assets -w @malbrume/client-tv
npm test
```

La première commande recopie les images dans `packages/client-tv/android/app/src/main/res/` (`drawable-xhdpi/banner.png`, `mipmap-*/ic_launcher*.png`). Commiter ensuite ce dossier `branding/` **et** les fichiers modifiés sous `res/` : GitHub Actions ne relance pas le script, il construit l'APK avec les images commitées.

Le fond de l'icône adaptative reste la couleur `#07090C` (fichier `res/values/ic_launcher_background.xml`).
