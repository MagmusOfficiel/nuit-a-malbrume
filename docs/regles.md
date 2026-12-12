# Règles du jeu pour les joueurs

Ce guide explique comment jouer à **Nuit à Malbrume**, ou à toute autre aventure du jeu. Il ne contient aucun spoiler.

## À quoi ça sert

Un jeu d'aventure à choix, joué **entre amis, dans la même pièce** :

- **la télé** affiche l'histoire : narration, dialogues, énigmes, minuteur, résultat des votes ;
- **chaque téléphone** sert de manette : on y vote, on y tape les codes des énigmes, et on y reçoit parfois une information secrète à lire à voix haute.

Rien à installer sur les téléphones : tout se passe dans le navigateur. Le jeu est gratuit.

## Démarrage rapide

1. Ouvrir le jeu sur la télé et choisir **Créer une salle** : un **code à 4 lettres** et un **QR code** s'affichent.
2. Chaque joueur scanne le QR code avec son téléphone, ou ouvre l'adresse du jeu et tape le code.
3. Chaque joueur tape son **prénom** (16 caractères maximum, et pas deux fois le même dans la salle).
4. L'hôte (le premier arrivé) choisit l'aventure, attribue les personnages et lance la partie.
5. À chaque décision, on vote sur son téléphone. Le choix majoritaire l'emporte.

## Joueurs et personnages

- **Nuit à Malbrume** se joue à **exactement 6 joueurs**, un par personnage. Une autre aventure peut accepter une fourchette : son nombre accepté est alors affiché dans le choix de l'aventure.
- Le menu affiche le nombre de joueurs de chaque jeu. Si le nombre présent ne convient pas, le bouton « Lancer » reste grisé et un message dit l'écart : « Il manque 2 joueurs », « Il manque 1 joueur », « 1 joueur en trop », « 2 joueurs en trop ». Le serveur refuse aussi le lancement dans ce cas, avec le message « … se joue à 3 à 15 joueurs ».
- Chaque joueur incarne **un personnage**. Les personnages sans joueur restent présents : l'histoire les contrôle.
- L'hôte choisit le mode d'attribution quand l'aventure le permet :
  - **au choix** : chacun prend le personnage qu'il veut, tant qu'il est libre ;
  - **au hasard** : le jeu distribue les personnages.
- L'hôte est le **premier joueur arrivé**. Il choisit l'aventure, lance la partie, met en pause et peut passer une narration. S'il quitte la partie pendant plus de 60 secondes, le rôle passe à un autre joueur.
- Avant le lancement, on peut quitter la salle. Pendant la partie, on ne peut plus la quitter : il suffit de recharger la page pour revenir.

## Voter

- Chaque choix a un **minuteur**. Il dure **2 minutes** par défaut. Une scène d'urgence peut le raccourcir, par exemple à 30 secondes.
- Les choix apparaissent **sur les téléphones**, pas sur la télé. La télé montre seulement **qui a voté** (les pastilles des joueurs), pas pour quoi.
- On peut **changer son vote** tant que le vote n'est pas clos.
- Le vote se termine **dès que tous les joueurs vivants ont voté**, sans attendre la fin du minuteur.
- À la fin, la télé **révèle la répartition** des votes, puis annonce le choix retenu :
  - **le choix le plus voté** l'emporte ;
  - **en cas d'égalité**, le jeu tire au hasard parmi les choix à égalité (animation de pièce ou de roulette) ;
  - **si personne n'a voté**, le jeu tire au hasard parmi tous les choix : l'hésitation coûte cher.
- Certains choix sont **réservés à un personnage**. Ils n'apparaissent que sur le téléphone du joueur qui incarne ce personnage.
- Certaines décisions sont **solitaires** : seul le joueur concerné voit les choix et décide, dans le temps imparti. S'il ne peut pas décider (personnage non joué ou mort), le groupe vote à sa place, ou le jeu tire au sort, selon l'aventure.

## Énigmes

- La télé affiche l'énoncé et les **indices visibles par tous**.
- Certains indices n'apparaissent **que sur le téléphone d'un joueur précis**. Ce joueur doit **les lire à voix haute**, sans montrer son téléphone.
- La réponse (un code, un mot ou une combinaison) se tape **sur n'importe quel téléphone**. La première bonne réponse valide l'énigme.
- La réponse n'est pas sensible à la casse, aux accents ni aux espaces : `ÉTÉ`, `ete` et ` été ` sont équivalents.
- Chaque **mauvaise réponse** fait monter la **Menace**.
- Après **3 mauvaises réponses**, le groupe peut acheter un **indice**. L'indice fait aussi monter la Menace.
- Chaque énigme a un **temps limite**. Quand il est écoulé, la conséquence prévue s'applique, souvent : le tueur frappe.

## Secrets

Une information secrète arrive sur le téléphone d'un joueur. Elle commence presque toujours par **« À lire à voix haute »** : le joueur la lit aux autres. Les textes sont écrits à la troisième personne, pour que n'importe qui puisse la lire.

Si le joueur destinataire n'est plus là (personnage non joué ou mort), le secret va en général à un autre joueur vivant, tiré au hasard.

## La Menace

La **Menace** (de 0 à 100) représente le danger qui se rapproche. Elle se voit sur la télé.

- Elle monte avec les mauvaises réponses, les indices achetés et certains mauvais choix.
- Elle descend avec certains bons choix.
- Dans **Nuit à Malbrume**, elle commence à 10. Des paliers arrivent à **40** (des pas autour du chalet) puis à **70** (« Il est tout près »). À **100**, le danger frappe : un personnage meurt au hasard, puis la Menace redescend à 60.

## Mort

- Un personnage mort **ne vote plus** et ne reçoit plus de choix. Son joueur reste dans la salle et **suit la partie** sur son téléphone.
- Les répliques du personnage mort ne sont plus jouées. Ses indices privés et secrets sont reportés sur un autre joueur vivant, ou perdus, selon ce que l'aventure prévoit.
- Quand tout le monde est mort, la partie se termine.

## Fins

Une aventure a **plusieurs fins**. La fin obtenue dépend des décisions prises, des énigmes réussies et du nombre de survivants. **Nuit à Malbrume** en propose **7**.

## Connexion et reconnexion

- Un téléphone qui recharge sa page, ou qui perd le réseau, **retrouve sa place** : le jeu se souvient du joueur grâce à un jeton stocké dans le navigateur.
- Une coupure de plus de **15 secondes** retire le joueur de la liste des votants attendus. Le vote peut alors se clore sans lui.
- Le téléphone **ne met rien en file d'attente** pendant une coupure : les boutons sont bloqués tant que la connexion n'est pas revenue.
- Si on ouvre le jeu dans un **second onglet** du même navigateur, le second reprend la place et le premier propose « Reprendre ici ».
- Quand on joue avec un seul téléphone pour plusieurs personnages, il faut des **fenêtres privées** ou des profils différents, sinon tous les onglets partagent le même joueur.

## Conseils

- **Lire à voix haute** les indices privés : c'est le cœur du jeu. Le téléphone ne les lit pas à votre place.
- Ne pas montrer son téléphone aux autres quand on reçoit un indice privé.
- Garder la télé à portée de vue : la narration et le minuteur s'y affichent.
- « Nuit à Malbrume » annonce **45 à 60 minutes** (un groupe qui vote vite peut finir plus tôt).
- Une aventure peut contenir de la peur et de la violence : l'avertissement est affiché avant le lancement.

## Problèmes fréquents

| Message affiché sur le téléphone | Quoi faire |
| --- | --- |
| « Cette salle n'existe pas. Vérifiez le code sur la télé. » | Vérifier le code à 4 lettres : la salle a peut-être été fermée. |
| « Ce prénom est déjà pris dans la salle. » | Choisir un autre prénom. |
| « Pas de connexion. Patientez un instant. » | Vérifier le Wi-Fi ou les données mobiles ; les boutons reviennent dès que la connexion est rétablie. |
| « Le serveur ne répond pas. Réessayez. » | Le serveur gratuit s'endort : attendre environ 50 secondes, puis réessayer. |
| « Votre place a expiré. Rejoignez de nouveau la salle. » | Ressaisir le code et le prénom. |
| « Pas maintenant. » | L'action n'est pas permise dans cette phase : regarder la télé. |
| Pas de boutons de vote | Le choix est réservé à un autre personnage, ou on est mort. |

Pour l'installation et le déploiement, voir [`deploiement.md`](deploiement.md). Pour écrire une nouvelle aventure, voir [`creer-une-aventure.md`](creer-une-aventure.md).

## Sources des règles

Le cahier des charges « cahier-des-charges-jeu-aventure.md » n'est **pas dans le dépôt**. Chaque règle ci-dessus vient de l'une des sources suivantes, à vérifier si elle change :

| Règle | Source |
| --- | --- |
| Durée de vote de 2 minutes, décision solitaire, égalité, personne n'a voté | Extrait du cahier des charges (contexte de la tâche) ; `schemaVersion` 1, `settings.voteSeconds` par défaut 120 dans `adventures/schema.json` ; `docs/protocol.md` §6 (`tiebreak`, `method`) |
| Durée d'un vote ajustable (30 s en urgence) | `timerSeconds` dans `adventures/schema.json` |
| Validation dès que tous les vivants ont voté | `docs/protocol.md` §6 (`vote:closed`, `all_voted`) |
| Réponses insensibles à la casse, aux accents et aux espaces | `adventures/schema.json`, champ `answers` |
| Indice après 3 erreurs, hausse de Menace | `adventures/schema.json`, champ `hint` ; `docs/protocol.md` §7 |
| Menace de 0 à 100, départ à 10, paliers 40 / 70 / 100, redescente à 60 après le mort au hasard | `adventures/catalog/nuit-a-malbrume.json` (`menace`) ; `docs/malbrume-fins.md` §6 |
| Un personnage mort ne vote plus | `docs/protocol.md` §6 (`canVote: false`) |
| Coupure de 15 s, transmission de l'hôte après 60 s | `docs/protocol.md` §11 |
| Prénom de 16 caractères au plus, prénom unique | `docs/protocol.md` §1 (`NAME_INVALID`, `NAME_TAKEN`) |
| Messages d'erreur du tableau de dépannage | `packages/client-phone/src/messages.js` (copiés à l'identique) |
| Mode hors ligne sans file d'attente | `packages/client-phone/README.md` |
| Durée 45 à 60 minutes, 6 joueurs exactement | `adventures/catalog/nuit-a-malbrume.json` (`durationMinutes`, `players`) |

Cette liste ne couvre pas tout : les autres règles (quitter la salle avant la partie, fin de partie quand tout le monde est mort, conseils) se déduisent de `docs/protocol.md` et de `docs/malbrume-fins.md`. Ce dernier est réservé à l'équipe : il contient les révélations de l'histoire.
