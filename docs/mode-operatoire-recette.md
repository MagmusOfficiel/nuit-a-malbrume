# Mode opératoire : les essais qui restent à faire

Ces essais demandent votre matériel. Ils complètent le bilan [`recette.md`](recette.md), qui dit ce qui est déjà vérifié et où reporter vos résultats. Ce parcours n'a jamais été suivi en réel : les noms de menus peuvent différer.

**Il vous faut :** le PC du projet, un compte GitHub et un compte Render (gratuits), une télé Android TV (ou Google TV, Fire TV Android), 2 à 6 téléphones, des amis et un chronomètre.

Tapez les commandes une par une, dans PowerShell, depuis le dossier du projet.

## Étape 1 : essai à la maison, sans rien publier (environ 20 min)

Le PC et les téléphones doivent être sur le même Wi-Fi.

1. Installer et construire :
   ```
   npm install
   npm run build
   ```
2. Trouver l'adresse du PC, ligne « Adresse IPv4 » :
   ```
   ipconfig
   ```
3. Démarrer le serveur, en remplaçant `192.168.1.20` par votre adresse :
   ```
   $env:PUBLIC_URL = "http://192.168.1.20:3000"
   npm start
   ```
   Si Windows demande une autorisation du pare-feu, l'accepter pour les réseaux privés.
4. Sur le PC (relié si possible à un grand écran), ouvrir `http://192.168.1.20:3000/tv/`. Ne pas utiliser `localhost` : les téléphones ne pourraient pas rejoindre.
5. Cliquer sur « Créer une salle », puis scanner le QR code avec 2 téléphones.
6. Jouer et cocher :
   - [ ] le QR code ouvre la page avec le code déjà rempli ;
   - [ ] les textes de la télé sont lisibles depuis le canapé et rien ne dépasse de l'écran (salle, narration, vote, énigme, mort, fin) ;
   - [ ] à un vote, les deux joueurs choisissent différemment : la **pièce** s'anime et s'arrête sur le choix gagnant ;
   - [ ] à un vote qui propose au moins 3 choix (par exemple le choix du plan, tard dans la partie), personne ne vote pendant 2 min : la **roulette** s'anime et s'arrête sur le gagnant ;
   - [ ] l'hôte met en pause puis reprend : « PAUSE » s'affiche et le minuteur repart où il était ;
   - [ ] l'hôte passe une narration ;
   - [ ] un téléphone coupe le Wi-Fi puis le remet : il retrouve son personnage ;
   - [ ] la page de la télé est rechargée (F5) : la partie revient au même endroit ;
   - [ ] une énigme : les indices privés n'apparaissent que sur le téléphone visé, une mauvaise réponse fait monter la Menace, la bonne réponse débloque la suite ;
   - [ ] une mort : la télé l'annonce et le joueur mort ne peut plus voter ;
   - [ ] la partie va jusqu'à une fin, puis revient au salon.
7. Arrêter le serveur avec `Ctrl+C`.

## Étape 2 : mettre le code sur GitHub

1. Voir ce qui n'est pas encore commité :
   ```
   git status
   ```
2. S'il reste des fichiers, vérifier qu'aucun mot de passe ni fichier de clés n'est listé, puis :
   ```
   git add -A
   git commit -m "Recette T-14"
   ```
3. Contrôler que ces fichiers sont bien suivis (la commande doit les afficher tous) :
   ```
   git ls-files package-lock.json packages/client-tv/src/game packages/client-tv/android/gradlew packages/client-tv/android/gradle
   ```
4. Vérifier le lien avec GitHub :
   ```
   git remote -v
   ```
   Si `origin` apparaît, le projet est déjà relié : passer à la ligne suivante. Sinon, sur github.com, créer un dépôt **vide** (sans README). Un dépôt privé évite que les joueurs lisent les réponses des énigmes. Puis, avec votre adresse :
   ```
   git remote add origin https://github.com/VOTRE-COMPTE/VOTRE-DEPOT.git
   ```
   Pousser ensuite :
   ```
   git push -u origin master
   ```
   Le push lance déjà le workflow « APK Android TV ».
5. Vérifier que le dépôt est **privé** : sur la page du dépôt, **Settings → General**, zone **Danger Zone**. Si le bouton **Make public** apparaît, le dépôt est privé. Cocher :
   - [ ] le dépôt est privé (non vérifié à la rédaction de ce document : à confirmer par l'utilisateur) ;

## Étape 3 : mettre le serveur sur Render

1. Sur render.com : **New → Blueprint**, choisir le dépôt. Garder le plan `free`.
2. Attendre la fin du build.
3. Ouvrir `https://<nom>.onrender.com/health` :
   - [ ] la page affiche `"status":"ok"`.

Détails et pannes fréquentes : [`deploiement.md`](deploiement.md).

## Étape 4 : construire l'APK

1. Sur GitHub : **Settings → Secrets and variables → Actions → Variables → New repository variable**. Nom `SERVER_URL`, valeur `https://<nom>.onrender.com` (sans `/` à la fin).
2. Onglet **Actions → APK Android TV → Run workflow**. Ce lancement est nécessaire si la variable `SERVER_URL` a été créée après le push : le run du push initial a été construit sans elle. Un lancement manuel réussi (run `05a3b6e`, avec la variable) contient déjà l'adresse ; relancer seulement si la variable a changé.
3. Cocher :
   - [ ] l'exécution finit avec une coche verte (sinon, copier les dernières lignes de l'étape en rouge et les transmettre) ;
   - [ ] l'artefact **nuit-a-malbrume-tv** se télécharge et contient un fichier `.apk`.

## Étape 5 : installer sur la télé

Suivre [`deploiement.md`](deploiement.md), sections 2.2 et 2.3. Puis cocher :

- [ ] l'appli apparaît sur l'accueil de la télé ;
- [ ] elle se connecte au serveur (jusqu'à environ 50 s de réveil) ;
- [ ] les flèches et OK de la télécommande fonctionnent, un bouton est toujours entouré ;
- [ ] la touche Retour ouvre « Quitter », avec « Rester » présélectionné.

## Étape 6 : la vraie partie chronométrée

Avec la télé, de préférence 4 à 6 joueurs qui ne connaissent pas l'histoire. Discutez normalement, sans vous presser.

1. Démarrer le chronomètre à la première ligne de narration.
2. L'arrêter à l'affichage de la fin.
3. Noter :

| Partie | Joueurs | Durée | Fin obtenue | Problèmes vus |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |

- [ ] la durée est comprise entre 30 et 45 minutes ;
- [ ] sur la vraie télé, à 3 m, narration, choix révélés, indices et minuteur se lisent sans se lever, et rien n'est coupé sur les bords ;
- [ ] sur la version Render avec l'APK, une partie à **2 téléphones** se termine sans blocage ;
- [ ] sur la version Render avec l'APK, une partie à **6 téléphones** se termine sans blocage.

Il n'est pas nécessaire d'obtenir les 7 fins à la main : les tests automatiques les couvrent.

## À renvoyer

Les cases cochées ou non, le tableau des durées et, pour chaque problème, ce que vous avez fait, ce que vous attendiez et ce que vous avez vu (une photo de la télé aide beaucoup).
