# Checklist de soirée GameNight

Adresse du serveur : https://game-night-qnj2.onrender.com

Le serveur gratuit de Render s'endort après environ 15 minutes sans visite. Le premier accès le réveille, ce qui prend du temps (voir « Temps de réveil mesuré »). Tout le reste de la soirée est ensuite rapide.

## 1. Cinq minutes avant les invités : réveiller le serveur

1. Sur un téléphone ou un ordinateur, ouvrir https://game-night-qnj2.onrender.com/health.
2. Attendre la réponse. Elle ressemble à `{"status":"ok","protocol":1,"uptimeSeconds":12,"adventures":1,"games":5,"commit":"…",...}`.
3. `"status":"ok"` et `"games":5` : le serveur est prêt. Un `uptimeSeconds` petit est normal juste après le réveil.
4. Si rien ne répond au bout de 2 minutes, recharger la page une fois, puis attendre encore 1 minute.
5. Pour une soirée longue, rouvrir `/health` toutes les 10 minutes évite une nouvelle mise en veille. La partie en cours garde elle-même le serveur éveillé.

## 2. Installer l'appli sur la télé (une seule fois)

1. Récupérer l'APK : sur GitHub, onglet **Actions**, workflow « APK Android TV », dernier run vert, artefact **GameNight** (fichier zip contenant l'APK). Dernier build vérifié : https://github.com/MagmusOfficiel/nuit-a-malbrume/actions/runs/48381598149
2. Mettre l'APK sur la télé : clé USB, ou appli de transfert de fichiers (Send Files to TV), ou `adb install`.
3. Sur la télé, autoriser « Sources inconnues » pour l'appli qui ouvre l'APK, puis installer.
4. Lancer **GameNight** depuis la liste des applis de la télé.
5. Si l'écran « réveil du serveur » s'affiche, patienter : il disparaît quand le serveur répond.
6. Si l'appli demande l'adresse du serveur, saisir `https://game-night-qnj2.onrender.com`.

## 3. Rejoindre la salle avec le QR code

1. La télé affiche un **code à 4 lettres** et un **QR code**.
2. Chaque joueur scanne le QR code avec l'appareil photo de son téléphone, ou ouvre l'adresse du serveur et tape le code.
3. Saisir un prénom. Le premier arrivé est l'**hôte** : il choisit le jeu et lance la partie.
4. Nombre de joueurs : Nuit à Malbrume exactement 6, L'Imposteur 3 à 15, Les Loups de Malbrume 5 à 12, Meurtre au manoir 3 à 6, Tournée générale 2 à 12. Si le nombre ne convient pas, le bouton « Lancer » reste grisé avec « Il manque N joueurs » ou « N joueurs en trop ».
5. Quand tout le monde est présent, l'hôte choisit le jeu : à la télécommande de la télé (◀ ▶ pour parcourir, OK pour lancer) ou sur son téléphone.

## 4. En cas de déconnexion

- **Un téléphone se coupe ou se recharge** : rouvrir la même page dans le même navigateur. Le jeton enregistré dans le navigateur redonne sa place au joueur, sans retaper le code. Ne pas passer en navigation privée.
- **Le téléphone semble figé** : vérifier le Wi-Fi ou la 4G, patienter 10 secondes. Ne rien retaper.
- **L'hôte est coupé** : la partie continue. À son retour, il retrouve ses commandes. En attendant, la télé peut passer la narration.
- **La télé perd la connexion** : relancer l'appli GameNight, puis rejoindre à nouveau la salle. Si la salle a disparu, créer une nouvelle salle (nouveau code) et rescanner le QR code.
- **Le serveur redémarre en pleine partie** : les salles sont en mémoire et sont perdues. Ouvrir `/health`, attendre la réponse, créer une salle et recommencer. Cela n'arrive pas sans redéploiement ou sans 15 minutes d'inactivité.
- **Un joueur arrive en retard** : il peut rejoindre au menu. Pendant une partie, il reçoit « partie en cours » jusqu'au retour au menu.
- **Rien ne marche** : ouvrir `/health` sur un téléphone. Si la page répond `ok`, le problème vient du Wi-Fi de la télé ou du téléphone. Sinon, attendre le réveil.

## 5. Vérification rapide avant la soirée (facultatif)

Depuis un ordinateur avec le projet : `node scripts/smoke-prod.js https://game-night-qnj2.onrender.com 5`. Le script réveille le serveur, crée une salle par jeu avec 5 clients simulés, choisit le jeu et lance la partie. Il termine par « Fumée réussie. »

## Temps de réveil mesuré

Mesures du 2026-12-09 (heure de Paris), sur le commit `67f4d63` :

| Mesure | Dernière requête | Premier appel à `/health` | Durée de la réponse | `uptimeSeconds` juste après |
|---|---|---|---|---|
| 1 | avant 21:57:24 | 22:15:46 (plus de 18 min après) | **16,4 s** | 7 |
| 2 | avant 22:16:44 | 22:34:46 (plus de 18 min après) | **16,3 s** | 3 |

Un `uptimeSeconds` de quelques secondes confirme que le serveur venait de redémarrer. La documentation de l'offre gratuite annonce plutôt environ 50 s : prévoir large et réveiller le serveur au moins 5 minutes avant.
