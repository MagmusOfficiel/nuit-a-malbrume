# Déploiement de « Nuit à Malbrume » sur Render (offre gratuite)

Un seul service web sert tout le jeu :

- **`/`** : le client téléphone (manette de vote, dans le navigateur) ;
- **`/tv/`** : le client télé dans un navigateur (l'appli Android TV, elle, embarque ce client dans l'APK et ne contacte le serveur que pour `/health` et `/socket.io/`) ;
- **`/socket.io/`** : le temps réel (Socket.IO, transport WebSocket avec repli en polling) ;
- **`/health`** : contrôle de santé (JSON, code 200 quand le serveur tourne).

Tout est gratuit : hébergement Render en plan `free`, aucun service payant, aucun SDK payant.

## 1. Fichiers concernés

| Fichier | Rôle |
| --- | --- |
| `render.yaml` | Blueprint Render : service web, plan `free`, commandes de build et de démarrage, contrôle de santé. |
| `scripts/render-build.js` | Commande de build : installation complète (devDependencies incluses), puis `npm run build`. |
| `packages/server/src/index.js` | Point d'entrée : lit `PORT`, `PUBLIC_URL`, `RENDER_EXTERNAL_URL`, `CORS_ORIGINS`, `ADVENTURES_DIR`. |
| `packages/server/src/server.js` | Express + Socket.IO, CORS, service des clients construits. |

Commandes utilisées par Render (définies dans `render.yaml`) :

- build : `npm run render:build` (qui lance `npm install --include=dev` puis `npm run build`) ;
- démarrage : `npm start` (qui lance `node packages/server/src/index.js`).

Ces commandes n'enchaînent rien avec `&&` ni `|`.

## 2. Première mise en ligne

1. Pousser le dépôt sur GitHub.
2. Sur Render : **New → Blueprint**, puis choisir le dépôt. Render lit `render.yaml` et crée le service `nuit-a-malbrume` (plan `free`).
3. Attendre la fin du build (les journaux affichent `[render-build] Construction terminée.`).
4. Ouvrir l'adresse `https://<nom>.onrender.com/health` : la réponse doit avoir le code 200 et la forme suivante (`uptimeSeconds`, `rooms` et `players` varient) :
   `{"status":"ok","protocol":1,"uptimeSeconds":2,"adventures":1,"rooms":0,"players":0}`
5. Ouvrir `https://<nom>.onrender.com/` sur un téléphone : la page de la manette doit s'afficher.

Pour la télé, l'adresse à donner à l'appli Android TV est `https://<nom>.onrender.com` (voir [`android-tv.md`](android-tv.md)). `https://<nom>.onrender.com/tv/` affiche le même client dans un navigateur.

Tant que le client télé n'est pas construit, `/tv/` répond **503** avec le message « Client télé non construit ». Les écrans de jeu de la télé ne sont pas encore dans le dépôt : `/tv/` s'arrête à « Serveur connecté ».

## 3. Variables d'environnement

| Variable | Obligatoire | Valeur | Rôle |
| --- | --- | --- | --- |
| `PORT` | Non (fournie par Render) | `10000` sur Render | Port d'écoute. Par défaut `3000` en local. |
| `RENDER_EXTERNAL_URL` | Non (fournie par Render) | `https://<nom>.onrender.com` | Adresse publique utilisée pour le QR code et CORS. |
| `PUBLIC_URL` | Non | adresse publique complète | Remplace `RENDER_EXTERNAL_URL` si elle est définie (utile hors Render). |
| `CORS_ORIGINS` | Non | origines séparées par des virgules | Origines web supplémentaires autorisées pour Socket.IO. Déclarée `sync: false` dans `render.yaml` : elle se renseigne dans le tableau de bord Render si besoin. |
| `ADVENTURES_DIR` | Non | chemin d'un dossier | Dossier des aventures (défaut : `adventures/catalog`). |
| `NODE_VERSION` | Non | `20` | Version de Node.js utilisée par Render (déjà dans `render.yaml`). |

Aucun secret n'est nécessaire.

## 4. CORS et WebSocket

- **CORS** : le serveur autorise, pour Socket.IO, les origines de la WebView Capacitor de l'appli Android TV (`https://localhost`, `http://localhost`, `capacitor://localhost`), l'origine de `PUBLIC_URL` / `RENDER_EXTERNAL_URL`, les origines de `CORS_ORIGINS`, et `localhost` / `127.0.0.1` en développement. Une autre origine est refusée.
- **WebSocket** : Socket.IO commence en polling puis passe en WebSocket. Render gère les WebSocket sur ses services web : aucune configuration supplémentaire. Le serveur accepte les messages Socket.IO de 16 Ko au maximum (`maxHttpBufferSize` dans `server.js`).
- **Même origine** : dans un navigateur, le téléphone (`/`) et la télé (`/tv/`) sont servis par le même domaine, donc CORS n'intervient pas. L'APK Android TV a pour origine `https://localhost` : elle dépend de la liste ci-dessus, et `/health` autorise toute origine.

## 5. Démarrage à froid (offre gratuite)

Render met en veille un service gratuit après environ 15 minutes sans trafic. La **première requête** après la veille attend le redémarrage du serveur : compter **environ 50 secondes**. C'est une estimation fondée sur l'offre gratuite de Render, non mesurée sur ce projet ; le délai réel peut être différent. L'écran de la télé attend jusqu'à 90 secondes.

Conséquences pour les joueurs :

- ouvrir l'adresse du jeu quelques minutes avant la partie ;
- la télé affiche un écran « Réveil du serveur… » pendant l'attente (`/health` est lisible depuis toute origine pour cela) ;
- une fois réveillé, le serveur reste disponible tant qu'il reçoit du trafic. Une salle en cours est perdue si le service s'endort entre deux parties : il faut recréer une salle.

Le contrôle de santé `/health` sert aussi à Render pour savoir si le service répond.

## 6. Vérifier en local comme Render

Une installation propre suivie du build et du démarrage reproduit le déploiement :

```
npm install
npm run build
PORT=10000 npm start
```

La syntaxe `PORT=10000 npm start` vaut pour un shell POSIX (Linux, macOS, Git Bash). Puis, dans un autre terminal :

```
node scripts/check-health.js 10000
```

Ce script affiche le code et le corps de `/health`, `/` et `/tv/`, et sort en erreur si `/health` ou `/` ne répond pas 200. Vérifier ensuite :

- `/health` doit répondre 200 avec `"status":"ok"` ;
- `/` doit afficher la page de la manette ;
- `/tv/` doit afficher le client télé (ou 503 tant qu'il n'est pas construit).

Les tests automatiques vérifient ces points sur un vrai serveur (`packages/server/test/deploy.test.js`) : `npm test`.

## 7. Dépannage

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Build Render en échec | Dépendance ou version de Node | Vérifier `NODE_VERSION` (20) et les journaux `[render-build]`. |
| `/health` ne répond pas au démarrage | Premier réveil (environ 50 s, estimation) | Attendre puis réessayer. |
| `npm start` échoue avec `EADDRINUSE` | Un autre processus (souvent un ancien serveur) occupe le port | Arrêter ce processus ou choisir un autre `PORT`. |
| `/tv/` renvoie 503 | Client télé non construit | Lancer `npm run build`. |
| Téléphones bloqués à la connexion | Origine refusée par CORS | Ajouter l'origine dans `CORS_ORIGINS`. |
| Aventure absente du catalogue | Fichier JSON invalide | Lire le message `[catalogue] Aventure ignorée` dans les journaux. |
