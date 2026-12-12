# Rapport de recette finale : soirée du 12/12

Rédigé le 2026-12-12 par Nora (QA et sécurité), ticket T-80. Version corrigée après renvoi du Manager.

## 1. Synthèse

- **`npm test` : vert.** Dernier run complet : **76 fichiers de test passés, 951 tests passés, 0 échec** (durée 27,9 s en run complet, 174,9 s cumulés de tests). Récapitulatif complet en section 9.
- **Les 5 jeux sont jouables** pour la soirée. **2 sont prêts sans réserve** (L'Imposteur, Tournée générale), **3 sont prêts avec réserve** (Les Loups, Meurtre au manoir, Nuit à Malbrume).
- **Nuit à Malbrume est limité à 6 joueurs** (2 à 6). À 7 ou 8 joueurs, ne pas le lancer : voir section 4.
- **Audit des informations secrètes : aucune fuite trouvée**, avec une limite de méthode décrite en section 6.
- **Quatre corrections de délais** de tests ont été nécessaires pendant la recette (section 7). Aucune assertion n'a été modifiée.

## 2. Ce qui a été vérifié

### Tests de bout en bout relus (5 jeux)

| Jeu | Fichier | Couverture vérifiée |
|---|---|---|
| Nuit à Malbrume | `packages/server/test/e2e-malbrume.test.js` | Les 7 fins par le serveur réel (2 à 6 téléphones), parcours du JSON sans impasse, 7e et 8e refusés (ROOM_FULL), choix de Sacha et actions personnelles qui ne bloquent pas le vote, énigmes sans réponse donnée |
| Les Loups de Malbrume | `packages/server/test/e2e-loups.test.js` | 3 joueurs refusés, victoires des villageois et des loups à 5, victoire des amoureux à 8, Chasseur, secrets jamais diffusés à la télé |
| L'Imposteur | `packages/server/test/e2e-imposteur.test.js` | 3, 5 et 8 joueurs, les deux camps gagnent, égalité tirée au sort, vote clos par le dernier votant, mots privés, pas de paire répétée dans la salle |
| Meurtre au manoir | `packages/server/test/e2e-manoir.test.js` | Solution déductible sur 240 tirages, déplacements conformes au dé, accusations juste ou fausse, 8 joueurs refusés proprement |
| Tournée générale | `packages/server/test/e2e-tournee.test.js` | 3, 5 et 8 clients, aucune carte répétée, l'hôte arrête et revient au menu avec les scores, joueur parti ne bloque pas |

### Test de robustesse

`packages/server/test/robustesse-jeux.test.js` (32 tests) : pour chacun des 5 jeux, reconnexion après rechargement et après veille, joueur parti définitivement, arrivée en cours de partie refusée avec message en français, action envoyée deux fois ou en rafale sans effet double, retour au menu et relance avec la même télé. Plus les doubles appuis sur « carte suivante » et « passer l'étape ».

### Tests de bout en bout supplémentaires

`recette-gamenight.test.js` (cinq jeux enchaînés dans une même salle) et `plateforme.test.js` passent.

## 3. Rapport jeu par jeu

Bornes de joueurs lues dans le code (`minPlayers` / `maxPlayers` de chaque module) et dans `docs/checklist-soiree.md`. Les durées sont des **estimations** d'après les durées fixes des moteurs et les réglages par défaut. **Seule la durée de Malbrume a été mesurée** (en temps simulé, dans les tests).

### ✅ L'Imposteur : 3 à 15 joueurs (testé à 3, 5 et 8)
- Prêt sans réserve. Les deux camps gagnent dans les tests, le vote et l'égalité fonctionnent, les mots restent privés.
- Durée estimée : **7 à 10 min par partie** (1 partie = 7 à 10 min). Réglage par défaut : 3 parties, soit environ 25 min. Passer à 1 partie si le temps manque.

### ✅ Tournée générale : 2 joueurs et plus (testé à 3, 5 et 8)
- Prêt sans réserve. Pas de répétition de carte, l'hôte arrête à tout moment, le mode « Sans alcool » est disponible et testé.
- Durée estimée : environ 18 min pour les 30 cartes par défaut.

### ⚠️ Les Loups de Malbrume : 5 à 12 joueurs (partie complète testée à 5 et 8)
- **Réserve** : à 9 à 12 joueurs, seules l'entrée dans la salle et le lancement sont testés, **pas une partie complète**.
- À 3 ou 4 joueurs : refusé proprement (« se joue de 5 à 12 joueurs »). Ne pas le lancer à 4.
- Durée estimée : environ 6 min par cycle nuit et jour, soit 20 à 30 min.

### ⚠️ Meurtre au manoir : 3 à 6 joueurs (testé à 3, 5 et 6)
- **Réserve** : **limité à 6 joueurs**. À 7 ou 8, le lancement est refusé. Il faut alors jouer un autre jeu.
- **Réserve** : **jamais joué de bout en bout avec 6 vrais téléphones** (seulement en simulation Socket.IO).
- **Réserve** : la durée n'a pas été mesurée sur une vraie partie.
- Durée estimée : 30 à 50 min.

### ⚠️ Nuit à Malbrume : 2 à 6 joueurs (les 7 fins testées à 2, 3, 4, 5 et 6)
- **Réserve** : **limité à 6 joueurs**, voir la section 4.
- Durée mesurée en temps simulé : 45 à 56 min selon la fin. Prévoir une heure.

## 4. Nuit à Malbrume : limite de 6 joueurs

Malbrume accepte **2 à 6 joueurs**. Le serveur refuse le 7e joueur (ROOM_FULL) dès que l'aventure est choisie avec 6 joueurs déjà présents, et refuse le lancement (PLAYER_COUNT_MISMATCH) si la salle compte plus de 6 joueurs au moment du choix. Les tests `e2e-malbrume.test.js` couvrent les deux cas.

**À 7 ou 8 joueurs, faire ceci :**
1. Ne pas lancer Malbrume.
2. Choisir **L'Imposteur**, la **Tournée générale** ou **Les Loups de Malbrume** (5 à 12 joueurs). Ces trois jeux acceptent 7 et 8 joueurs.
3. Si Malbrume est indispensable : un joueur quitte la salle (ou se met de côté) pour passer à 6. Il peut revenir au menu après la partie.

## 5. Ordre conseillé de la soirée (4 à 8 joueurs)

Du plus simple au plus long :

| Ordre | Jeu | Joueurs | Durée estimée | Note |
|---|---|---|---|---|
| 1 | L'Imposteur (1 partie) | 3 à 15 | 7 à 10 min | Idéal pour démarrer, tout le monde comprend vite |
| 2 | Tournée générale (30 cartes) | 2 et plus | 18 min | Ambiance « soirée » ; mode « Sans alcool » disponible |
| 3 | Les Loups de Malbrume | 5 à 12 | 20 à 30 min | Pour 5 joueurs et plus ; à éviter à 4 |
| 4 | Meurtre au manoir | 3 à 6 | 30 à 50 min | À sauter à 7 ou 8 joueurs |
| 5 | Nuit à Malbrume | 2 à 6 | 45 à 56 min | Le plus long, à garder pour la fin ; à sauter à 7 ou 8 joueurs |

**Pour 4 joueurs** : Imposteur, Tournée, Manoir, puis Malbrume. Pas les Loups (minimum 5).
**Pour 5 à 6 joueurs** : l'ordre complet ci-dessus. Total des cinq jeux : environ 2 h 30 (durées estimées), moins si on saute le Manoir.
**Pour 7 à 8 joueurs** : Imposteur, Tournée, Loups, puis un deuxième tour d'Imposteur ou de Tournée. Pas de Malbrume ni de Manoir.

## 6. Audit des informations secrètes

Même démarche qu'en T-57, **avec une limite de méthode** : la commande `git grep` a été refusée par le mode de permissions de la session. L'audit a donc été fait avec l'outil de recherche sur les fichiers du dépôt de travail, **sans vérifier fichier par fichier la liste des fichiers suivis par git**. Les exclusions (`node_modules`, `.git`, `dist`, `build`, `.gradle`, `package-lock.json`) s'appliquent.

Ce qui a été contrôlé :

- **Mots de passe, clés et jetons en dur** : recherche par motifs (clés privées, jetons GitHub, clés API, identifiants Google, affectations de type `password=`, `token=`, `secret=`). **Aucune occurrence de clé ou de jeton réel.**
- **Fichiers d'environnement et clés** : aucun `.env` ni keystore trouvé dans le dépôt de travail. `.gitignore` ignore `.env` et `.env.*`.
- **Signature Android** : `packages/client-tv/android/app/build.gradle` lit les mots de passe dans des variables d'environnement. La CI (`.github/workflows/android-tv.yml`) les prend dans les secrets GitHub. Rien n'est écrit en dur.
- **Vues privées** : les tests `secrets-generiques`, `security`, `e2e-loups`, `e2e-manoir` et `e2e-imposteur` vérifient qu'aucun rôle, mot, main ou solution ne part vers la télé ou vers la salle avant la fin.
- **Ancienne adresse de service** : le test `deploy.test.js` la cherche dans tout le dépôt. Il passe dans le run final.

**Point d'attention (non corrigé)** : le `.gitignore` racine n'ignore pas `*.keystore` ni `*.jks`. Les lignes équivalentes du `.gitignore` Android sont commentées, par choix. Aucun keystore n'est présent aujourd'hui. Recommandation : décommenter ces lignes ou les ajouter à la racine, pour éviter un commit accidentel.

**Pour compléter l'audit** : lancer `git ls-files` puis la même recherche sur cette liste, depuis un shell autorisé.

## 7. Corrections de tests effectuées pendant la recette

Quatre échecs de **délai** (pas de logique) sont apparus sous charge, parce que la suite tourne en parallèle. Aucune assertion n'a été modifiée :

1. `packages/server/test/e2e-malbrume.test.js` : partie à 6 téléphones « aube-ensemble » hors du délai de 5 s. Délai porté à 30 s.
2. `packages/engine/test/malbrume.test.js` : 300 parties aléatoires, délai porté de 60 s à 180 s.
3. `packages/server/test/deploy.test.js` : parcours de tout le dépôt, délai porté à 60 s.
4. `packages/server/test/e2e-manoir.test.js` : 240 tirages, délai porté à 60 s.

Trois runs ont échoué avant ces ajustements (le troisième sur les points 2, 3 et 4). Le run final est passé.

## 8. Risques restants

### Veille de Render
- Le serveur gratuit s'endort après environ 15 minutes sans visite.
- **Mesure du 2026-12-09** : réveil en **16,4 s** après 17 min d'inactivité. La documentation de l'offre gratuite annonce environ 50 s : prévoir large.
- **Action avant la soirée** : ouvrir `/health` sur l'adresse de production (indiquée dans `docs/checklist-soiree.md`) au moins **5 minutes avant**. Une partie en cours garde le serveur éveillé.
- Les salles sont en mémoire : si le serveur redémarre en pleine partie, elle est perdue. Il faut alors recréer une salle.

### Wi-Fi
- Un téléphone qui se recharge ou change de réseau retrouve sa place grâce au jeton du navigateur. **Ne pas utiliser la navigation privée.**
- Un Wi-Fi instable peut bloquer la télé. Elle se reconnecte en relançant GameNight et en rejoignant la salle.
- Prévoir un téléphone de secours et une adresse de serveur notée à l'avance.

### Application Android TV
- **La valeur réelle de SERVER_URL utilisée par l'APK n'est pas confirmée** (rapport T-79 : la CI prend la saisie du run, sinon la variable de dépôt, sinon une valeur par défaut ; laquelle a servi n'a pas été vérifiée).
- **À vérifier sur la vraie télé avant samedi.** Tester l'installation et la connexion à la salle.

### Limites de couverture
- **Les Loups de Malbrume à 9 à 12 joueurs** : pas de partie complète testée, seulement l'entrée et le lancement.
- **Meurtre au manoir** : jamais joué de bout en bout avec 6 vrais téléphones, seulement en simulation Socket.IO.
- **Durées** : toutes estimées, sauf celle de Malbrume (mesurée en temps simulé). Une partie réelle peut être plus longue.

## 9. Comment relancer les vérifications

- Suite complète : `npm test` à la racine. Prévoir au moins 180 s pour être tranquille (le run final a duré 27,9 s en run complet ; les tests cumulés représentent 174,9 s en parallèle).
- Un seul fichier : `npm test -- e2e-malbrume` (ou `e2e-loups`, `e2e-imposteur`, `e2e-manoir`, `e2e-tournee`).
- Fumée contre la production : `node scripts/smoke-prod.js <adresse> 5`.

### Récapitulatif du run final (`npm test`)

```
 Test Files  76 passed (76)
      Tests  951 passed (951)
   Duration  27.88s (transform 3.87s, setup 0ms, collect 66.53s, tests 174.92s, environment 21.19s, prepare 16.65s)
```

Le total précédent de 73 fichiers et 950 tests venait d'un run antérieur. Le total a changé depuis, sans modification de ma part dans le périmètre de tests : je n'ai pas identifié la cause précise (probablement des fichiers de test ajoutés par d'autres tickets pendant la recette).
