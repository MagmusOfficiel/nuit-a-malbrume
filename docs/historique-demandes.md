# Historique des demandes : de « Nuit à Malbrume » à GameNight

> **Reconstitution.** Ce document est reconstitué à partir du dépôt (historique git, documentation, rapports de recette) et de la liste des tickets. Ce n'est **pas** la copie mot pour mot de tes messages : les formulations sont résumées.

Les tickets sont cités avec leur numéro. Quand un ticket n'a pas de commit propre, le document le signale.

Légende des états :
- **Fait** : livré et vérifié selon le ticket.
- **Clos par dérogation** : clôturé sans que la vérification prévue ait été faite, avec une dérogation consignée dans `docs/recette.md`.
- **À confirmer** : aucune trace dans le dépôt, ou trace incomplète.

---

## Phase 1 : la demande initiale, « Nuit à Malbrume » (T-1 à T-14)

Tu as demandé un jeu d'aventure narratif à choix, joué à plusieurs dans la même pièce. La télé affiche l'aventure, dans une appli Android TV à installer. Chaque téléphone sert de manette pour voter, dans le navigateur, sans rien installer. Le choix majoritaire l'emporte. Tout doit être gratuit, hébergé sur Render, sans Chromecast. Le cahier des charges « cahier-des-charges-jeu-aventure.md » sert de référence.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-1 | Architecture, schéma JSON des aventures, protocole Socket.IO. | Fait |
| T-2 | Maquettes et système visuel de la télé et du téléphone. | Fait |
| T-3 | Moteur de jeu pur, indépendant de l'affichage (`packages/engine`). | Fait |
| T-4 | Serveur Express et Socket.IO : salles, joueurs, reconnexion par jeton. | Fait |
| T-5 | Écriture de l'aventure « Nuit à Malbrume » en JSON. | Fait |
| T-6 | Manette des téléphones en React et Vite. | Fait |
| T-7 | Client télé en React et Vite. La première livraison n'avait pas les écrans de jeu ; ce point a été corrigé plus tard. | Fait |
| T-8 | Tests du moteur et vérification que les 7 fins sont atteignables. | Fait |
| T-9 | Tests d'intégration Socket.IO avec plusieurs clients. | Fait |
| T-10 | Appli Android TV avec Capacitor et workflow GitHub Actions. | Fait |
| T-11 | Déploiement sur Render, offre gratuite. | Fait |
| T-12 | Revue de code et audit anti-triche (`docs/audit.md`). | Fait |
| T-13 | Documentation : README, installation, création d'aventures. | Fait |
| T-14 | Recette finale de bout en bout. Clôturée avec une dérogation datée du 4 décembre 2026 (`docs/recette.md`, en tête) : des cases restent « à vérifier par l'utilisateur », notamment le QR code et les animations de vote. | Clos par dérogation |

---

## Phase 2 : vérifications réelles et corrections (T-15 à T-24)

Tu as demandé de vérifier pour de vrai : le monorepo et `npm test`, le schéma JSON, l'APK réellement construit, la recette sur du matériel, Render en production, l'adresse de l'APK et la documentation du déploiement.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-15 | Monorepo en npm workspaces, et un `npm test` minimal qui tourne. | Fait |
| T-16 | Schéma JSON d'aventure, mini-exemple et test de validation. | Fait |
| T-17 | Documents d'architecture et de protocole Socket.IO. | Fait |
| T-18 | Préparer puis construire réellement l'APK avec GitHub Actions. | Fait |
| T-19 | Recette réelle sur matériel. L'agent n'avait ni télé ni téléphone : rien n'a été essayé sur un vrai appareil. La clôture a été demandée et datée du 4 décembre 2026 (`docs/recette.md`, section « Recette réelle sur matériel »). | Clos par dérogation |
| T-20 | Nettoyage des tests et mise à jour de la documentation. | Fait |
| T-21 | Vérifier le déploiement Render en production. | Fait |
| T-22 | Contrôler la valeur de `SERVER_URL` dans l'APK. Aucun commit propre : la trace est dans `docs/android-tv.md`, section 2. | Fait, trace dans la doc |
| T-23 | Mettre toute la documentation à jour pour le déploiement Render. | Fait |
| T-24 | Relecture de cohérence de la documentation. | Fait |

---

## Phase 3 : version 2 de l'aventure (T-25 à T-43)

Tu as demandé une version 2 de l'aventure : contexte des votes, actions personnelles, objets et inventaire, 5 énigmes à indices combinés, sons libres avec crédits, moteur audio, liste d'images pour Anifusion. Tu as aussi demandé de remettre la durée à 45-60 min.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-25 | Schéma d'aventure v2 et protocole : contexte, variantes, actions personnelles, objets, sons, images. | Fait |
| T-26 | Moteur et serveur : les actions personnelles ne bloquent pas le vote. | Fait |
| T-27 | Moteur et serveur : inventaire, examen d'un objet, montrer un objet à la télé, énigmes à indices combinés. | Fait |
| T-28 | Serveur : contexte des votes, choix adaptés à chaque joueur, relais du son et des images. | Fait |
| T-29 | Validateur d'aventures : nouvelles règles et tests. | Fait |
| T-30 | Aventure : exploration, objets et 5 énigmes à indices combinés. | Fait |
| T-31 | Aventure : conversations, actions personnelles, contextes, variantes à la première personne, repères de son et d'image. | Fait |
| T-32 | Client télé : contexte de vote, images avec repli, objets montrés, annonces des actions personnelles. | Fait |
| T-33 | Client téléphone : contexte, choix adaptés, actions personnelles, inventaire, son réglé par l'hôte. | Fait |
| T-34 | Bibliothèque sonore libre de droits et fichier `CREDITS.md`. | Fait |
| T-35 | Moteur audio de la télé : ambiances, effets, musique de tension, volume réglé par l'hôte. | Fait |
| T-36 | Liste d'images pour Anifusion (`images/LISTE-IMAGES.md`). | Fait |
| T-37 | Recette de bout en bout des nouveautés. Le rapport figure dans `docs/audit.md`. | Fait |
| T-38 | Documentation des nouveautés. | Fait |
| T-39 | Exploration et objets, tests de recette réalignés. | Fait |
| T-40 | 5 énigmes à indices combinés. | Fait |
| T-41 | Aucune trace dans le dépôt ni dans la liste des tickets. | À confirmer |
| T-42 | Publication de la v2. Aucun commit ne porte ce numéro. Une note de suivi signale un blocage sur `git add` pendant la publication. | À confirmer |
| T-43 | Remettre la durée réelle d'une partie entre 45 et 60 min. Changement de cap, voir plus bas. | Fait |

---

## Phase 4 : plateforme GameNight multi-jeux (T-44 à T-67)

Tu as demandé de renommer le projet en GameNight et d'en faire une plateforme avec un menu, des scores et plusieurs jeux : L'Imposteur, Les Loups de Malbrume, la Tournée générale et Meurtre au manoir. Tu as aussi demandé des images et des sons pour chaque jeu, une capacité de salle propre à chaque jeu, puis un redéploiement avec une nouvelle adresse Render.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-44 | Renommer en GameNight côté infrastructure, avec une nouvelle adresse Render. Changement de cap, voir plus bas. | Fait |
| T-45 | Plateforme serveur multi-jeux : registre des jeux, menu, salle persistante, scores, moteur de vote réutilisable. | Fait |
| T-46 | Clients télé et téléphone : menu GameNight, réglages de l'hôte, composant de secret, image de remplacement. | Fait |
| T-47 | Contenus JSON : L'Imposteur (200 paires et plus) et Meurtre au manoir. | Fait |
| T-48 | Contenu JSON de la Tournée générale (300 cartes et plus). | Fait |
| T-49 | L'Imposteur complet : moteur, serveur, télé, téléphone. | Fait |
| T-50 | Les Loups de Malbrume : moteur pur, rôles en JSON, module serveur. | Fait |
| T-51 | Les Loups de Malbrume : écrans de la télé (narrateur) et du téléphone (rôles, nuit, jour). | Fait |
| T-52 | Tournée générale complète : moteur, serveur, télé, téléphone. | Fait |
| T-53 | Meurtre au manoir : moteur pur et module serveur. | Fait |
| T-54 | Meurtre au manoir : écrans de la télé (plan, pions) et du téléphone (dé, hypothèse, carnet). | Fait |
| T-55 | `images/LISTE-IMAGES.md` : logo, icône et bannière Android TV, une section par jeu. | Fait |
| T-56 | Sons libres de droits pour les 4 jeux et `CREDITS.md`. | Fait |
| T-57 | Recette GameNight de bout en bout et audit des informations secrètes. | Fait |
| T-58 | Aucune trace dans le dépôt ni dans la liste des tickets. | À confirmer |
| T-59 | Tests de composants : menu, réglages de l'hôte, carte secrète, image de repli. | Fait |
| T-60 | Renommage côté clients et builds. La vérification n'a relevé aucun écart, donc aucun fichier modifié. | Fait |
| T-61 | Noms attendus par le code et section GameNight de la liste d'images. | Fait |
| T-62 | Sections de la liste d'images pour L'Imposteur et la Tournée générale. | Fait |
| T-63 | Sections de la liste d'images pour Les Loups de Malbrume et Meurtre au manoir. | Fait |
| T-64 | Écrans téléphone des 4 jeux branchés dans le registre `PHONE_SCREENS`. | Fait |
| T-65 | Capacité de salle propre à chaque jeu. Changement de cap, voir plus bas. | Fait |
| T-66 | Images, icônes Android TV, scripts de téléchargement, correctifs ; adresse Render réelle `game-night-qnj2.onrender.com`. | Fait |
| T-67 | Mettre `SERVER_URL` à la nouvelle adresse et reconstruire l'APK. Aucun commit propre : la modification se fait aussi à la main dans Render et GitHub. | Fait |

---

## Phase 5 : recette et finitions (T-68 à T-83)

Tu as demandé de tester chaque jeu de bout en bout, de rendre le réseau plus robuste, de clarifier l'écran de la télé et celui du téléphone, d'ajouter un écran « Comment jouer », de relire tous les textes, d'optimiser les images et les sons, puis de mettre en production. Tu as enfin demandé une recette finale et un ordre conseillé pour la soirée.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-68 | « Nuit à Malbrume » de bout en bout à 3, 5 et 8 clients, avec les 7 fins. | Fait |
| T-69 | « Les Loups de Malbrume » de bout en bout à 3, 5 et 8 clients. | Fait |
| T-70 | « Meurtre au manoir » de bout en bout, et cohérence de la solution. | Fait |
| T-71 | « L'Imposteur » de bout en bout à 3, 5 et 8 clients. | Fait |
| T-72 | « Tournée générale » de bout en bout, sans répétition de carte, sortie propre. | Fait |
| T-73 | Robustesse réseau et salle, commune aux 5 jeux (rechargement, veille, déconnexion, double appui). | Fait |
| T-74 | Clarté côté télé et écran « Comment jouer » pour chaque jeu. | Fait |
| T-75 | Clarté côté téléphone : choix compréhensibles seuls, tour et minuteur. | Fait |
| T-76 | Relecture de tous les textes des 5 jeux (`docs/relecture-textes.md`). | Fait |
| T-77 | Images : chemins, affichage et poids sur le téléphone. | Fait |
| T-78 | Sons : volume cohérent, pas de boucle intempestive, bouton pour couper le son. | Fait |
| T-79 | Redéploiement sur Render, APK et vérification en production. | Fait |
| T-80 | Recette finale, rapport jeu par jeu et ordre conseillé de la soirée (`docs/rapport-soiree-12-12.md`). | Fait |
| T-81 | Render et APK alignés sur le dernier commit. | Fait |
| T-82 | Fumée en production et mesures du réveil à froid (`docs/checklist-soiree.md`). | Fait |
| T-83 | Expliquer le code de sortie 1 de `npm test` : la plateforme coupe la commande à 120 s, alors que les tests passent. | Fait |

---

## Phase 6 : nombre de joueurs, télécommande et retraits (T-84 à T-100)

Tu as demandé que le nombre de joueurs soit le même partout (serveur, télé, téléphone), avec des messages clairs (« Il manque N joueurs »). Tu as demandé de piloter le menu à la télécommande, puis de retirer le bouton « couper le son » de la télé, le bruit d'oiseau de Nuit à Malbrume et le tutoriel « Comment jouer ». Tu as enfin demandé une non-régression sur le nombre de joueurs et une documentation à jour.

| Tickets | Ce que tu as demandé | État |
| --- | --- | --- |
| T-84 | Fichier récapitulatif de toutes tes demandes (ce document). | Fait |
| T-85 | Vérifier et corriger `SERVER_URL`, puis reconstruire l'APK. | À confirmer |
| T-86 | Prouver que l'APK Android TV pointe vers `game-night-qnj2.onrender.com`. | À confirmer |
| T-87 | Serveur : nombre de joueurs exact pour chaque aventure, plage min–max pour les autres jeux, métadonnées des cartes. | Fait |
| T-88 | Télé : écran de sélection des jeux à la télécommande (◀ ▶ pour parcourir, OK pour lancer). | Fait |
| T-89 | Télé : salon d'attente « 4/6 joueurs », bouton Lancer grisé et message explicatif. | Fait |
| T-90 | Téléphone de l'hôte : même compte, bouton Lancer grisé et même message. | Fait |
| T-91 | Télé : retirer le bouton « couper le son ». Le son se coupe depuis le téléphone de l'hôte. | Fait |
| T-92 | Nuit à Malbrume : supprimer le bruit d'oiseau et tous ses déclenchements. | Fait |
| T-93 | Supprimer le tutoriel « Comment jouer » au début de chaque jeu. | Fait |
| T-94 | Non-régression : contrôle du nombre de joueurs identique côté serveur et télé, pour tous les jeux. | Fait |
| T-95 | Documentation : écran de choix à la télécommande, nombre de joueurs, retraits. | Fait |
| T-97 | Remplacer `amb_foret_nuit` dans les 7 scènes de Nuit à Malbrume. | Fait |
| T-98 | Supprimer `amb_foret_nuit.mp3` et ses métadonnées. | Fait |
| T-99 | Téléphone : test du refus serveur `PLAYER_COUNT_MISMATCH`. | Fait |
| T-100 | Télé : remplacer l'attente supprimée dans `recette.test.js`. | Fait |

T-96 n'apparaît ni dans le journal ni dans les résultats : à confirmer. Le ticket T-93 ne laisse aucune trace de tutoriel dans le serveur (le tutoriel n'existait que côté télé).

---

## Changements de cap

1. **Durée de la première aventure.** Tu avais demandé 30 à 45 minutes. Tu as demandé ensuite de la remettre à 45 à 60 minutes (T-43). La mesure de T-80 donne 45 à 56 minutes selon la fin.
2. **Un jeu devient une plateforme.** Au départ, il n'y avait qu'« aventure ». Avec T-44 et T-45, le projet devient GameNight : un menu, des scores et plusieurs jeux. « Nuit à Malbrume » n'est plus que l'un d'entre eux.
3. **Capacité de salle.** Au départ, la salle accueillait 2 à 6 joueurs. Avec T-65, chaque jeu a sa propre capacité. Au menu, la salle accepte jusqu'à 15 joueurs, pour L'Imposteur. « Nuit à Malbrume » reste limitée à 6 joueurs.
4. **Adresse Render.** Le service a d'abord été renommé avec T-44. L'adresse réelle retenue est `game-night-qnj2.onrender.com` (T-66).
5. **Nombre de joueurs exact.** Nuit à Malbrume se joue à exactement 6 joueurs, et non plus de 2 à 6. La télé et le téléphone affichent le même compte (« 4/6 joueurs », « Il manque 2 joueurs ») et refusent le lancement hors plage (T-87, T-89, T-90, T-94).

---

## Contraintes permanentes

Ces règles n'ont pas changé depuis le début :

- **100 % gratuit** : aucun service ni SDK payant, hébergement sur l'offre gratuite de Render.
- **Pas de Chromecast.**
- **Aventures en JSON** : les aventures sont des données, jamais codées en dur dans le moteur.
- **Textes du jeu en français.**
- **Commandes simples** : pas de `&&` ni de `|`.
- **`npm test` après chaque modification** du moteur ou d'une aventure.
- **Stack** : Node.js 20 ou plus, Express, Socket.IO, React et Vite, Vitest, Capacitor pour l'appli Android TV.

---

## Où en est le projet aujourd'hui

**Ce qui est en place**

- La plateforme GameNight, en ligne sur `https://game-night-qnj2.onrender.com`. Les téléphones se connectent sur `/`, la télé sur `/tv/`.
- Cinq jeux jouables, selon le rapport de recette T-80 :
  - Nuit à Malbrume, exactement 6 joueurs, mesurée à 45-56 minutes.
  - L'Imposteur, de 3 à 15 joueurs, environ 7 à 10 minutes par partie.
  - Tournée générale, de 2 à 12 joueurs, environ 18 minutes.
  - Les Loups de Malbrume, de 5 à 12 joueurs. Réserve : à 9-12 joueurs, seule l'entrée dans la salle est testée, pas une partie complète.
  - Meurtre au manoir, de 3 à 6 joueurs. Réserve : jamais joué avec 6 vrais téléphones.
- `npm test` est vert au dernier run de T-80 : 76 fichiers, 951 tests, 0 échec, en 27,9 s.
- L'APK Android TV est construit par GitHub Actions et publié comme artefact `GameNight`.
- Le réveil à froid de Render a été mesuré à environ 16 s (T-82), alors que la documentation de l'offre gratuite annonce environ 50 s.

**Ce qui n'est pas vérifié**

- L'APK n'a pas été installé sur une vraie télé (T-19 clos par dérogation, `docs/recette.md`).
- Le QR code n'a pas été scanné sur un vrai téléphone (T-14).
- Aucune partie complète n'a été jouée avec de vrais joueurs.
- La valeur de `SERVER_URL` utilisée par l'APK n'est pas confirmée (T-79).
- Les durées des jeux sont estimées, sauf celle de Nuit à Malbrume.

**Tickets à confirmer**

- T-41 et T-58 : aucune trace dans le dépôt ni dans la liste des tickets.
- T-42 : aucun commit ; une note de suivi signale un blocage sur `git add`.

**Prochaines étapes conseillées**

1. Installer l'APK sur la télé et tester la connexion à la salle.
2. Lancer la fumée contre la production : `node scripts/smoke-prod.js https://game-night-qnj2.onrender.com 5`.
3. Ouvrir `/health` au moins 5 minutes avant la soirée, pour réveiller le serveur.
4. Suivre l'ordre conseillé de `docs/rapport-soiree-12-12.md`, section 5.
