# Créer une aventure

Une aventure est un **fichier JSON**. Toute l'histoire y vit : textes, choix, énigmes, morts et fins. Le code du jeu n'en contient aucune. Pour ajouter une aventure, on écrit un fichier, on le valide, et le serveur la propose à l'hôte.

Ce guide suit le format `adventures/schema.json` (version 1, en français).

## À quoi ça sert

- Écrire une nouvelle histoire sans toucher au code.
- Vérifier automatiquement qu'elle est correcte (références, scènes, fins) avant de la jouer.

## Démarrage rapide

L'exemple de référence est [`adventures/examples/mini-aventure.json`](../adventures/examples/mini-aventure.json). Les tests vérifient qu'il passe la validation sans erreur ni avertissement (`adventures/test/schema.test.js`).

1. Copier cet exemple vers `adventures/catalog/<id>.json`, par exemple `adventures/catalog/ma-cabane.json`.
2. Dans la copie, remplacer `"id": "mini-cabane"` par l'identifiant choisi (`"ma-cabane"`), puis changer `title`, `subtitle`, `summary` et `author`. Le `summary` de l'exemple dit « pas une aventure du catalogue » : il faut le réécrire.
3. Corriger la fin impossible de l'exemple (voir ci-dessous).
4. Modifier le contenu, puis valider :

   ```
   npm run validate:adventures
   ```

5. Corriger les erreurs et les avertissements affichés (chaque ligne indique le chemin du problème).
6. Lancer les tests :

   ```
   npm test
   ```

7. Redémarrer le serveur (`npm start`) : l'aventure apparaît dans la liste de l'hôte.

### La fin impossible de l'exemple

La mini-aventure illustre le format, elle n'est pas prête pour le catalogue. Sa fin `massacre` (dans le tableau `endings`) n'est atteignable que si aucun personnage ne survit (`"survivors": { "lte": 0 }`). Or le chemin le plus meurtrier ne tue que **deux personnages sur trois** : la scène `fuite` tue le décideur (choix `affronter`), puis la scène `coffre` peut tuer un second personnage (`onTimeout`). `massacre` ne peut donc jamais être atteinte. `npm test` exige que **chaque fin d'une aventure du catalogue soit atteignable** (`packages/engine/test/endings.test.js`) ; l'exemple reste hors de ce test, mais la copie du catalogue y est soumise. Dans votre copie `adventures/catalog/ma-cabane.json` :

- supprimer l'objet `{ "id": "massacre", ... }` du tableau `endings`. Le tableau doit garder `aube` et `survivants` ;
- dans `scenes.fuite.choices`, le choix dont `"id": "affronter"` : remplacer son champ `next` (la liste de règles) par `"next": "coffre"`. La scène `coffre` existe dans l'exemple : c'est une scène `puzzle`, sous `scenes.coffre`.

Cette correction repose sur la lecture de `mini-aventure.json` et de `endings.test.js`. Elle n'a pas été exécutée. Pour la confirmer : `npm run validate:adventures`, puis `npm test`.

## Exigences pour le catalogue

Le serveur et les tests n'ont pas la même sévérité.

| Contrôle | Effet |
| --- | --- |
| Erreur de validation | Le serveur ne charge pas l'aventure (`[catalogue] Aventure ignorée` dans ses journaux) et les tests échouent. |
| Avertissement de validation | Le serveur charge l'aventure, mais **`npm test` échoue** (`adventures/test/impasses.test.js`). |
| Fin jamais atteignable | **`npm test` échoue** (`packages/engine/test/endings.test.js`). |

Le test des fins joue l'aventure avec le nombre minimal puis maximal de joueurs, en prenant les premiers personnages du tableau `characters`. Il n'essaie ni les mauvaises réponses ni les indices payants : une fin accessible uniquement par ces moyens est signalée comme inatteignable.

## 1. Structure générale

| Champ | Obligatoire | Rôle |
| --- | --- | --- |
| `schemaVersion` | oui | Toujours `1`. |
| `id` | oui | Identifiant unique dans le catalogue. Par convention, le fichier se nomme `<id>.json`. |
| `title` | oui | Titre affiché. |
| `summary` | oui | Résumé affiché sur l'écran de choix de l'aventure. |
| `subtitle`, `author`, `contentWarning`, `language`, `cover` | non | Sous-titre, auteur, avertissement, langue (`fr`), image de couverture. |
| `durationMinutes` | oui | `{ "min": 30, "max": 45 }` : durée indicative. |
| `players` | oui | `{ "min": 2, "max": 6 }` : nombre de joueurs accepté, de 2 à 6. |
| `characters` | oui | Au moins 2 personnages, et **au moins autant que `players.max`**. |
| `start` | oui | Identifiant de la première scène. |
| `scenes` | oui | Les scènes, indexées par identifiant. |
| `endings` | oui | Au moins une fin. |
| `settings` | non | `voteSeconds` (120 par défaut, de 10 à 600) et `assignmentModes` (`random`, `choice`). |
| `menace` | non | Jauge de Menace : `initial`, `wrongAnswer`, `hintCost` et `thresholds`. |
| `flags` | non | Drapeaux (vrai ou faux) déclarés. |
| `counters` | non | Compteurs entiers déclarés. |

### Règles sur les identifiants

- Lettres minuscules, chiffres, tiret ou souligné, en commençant par une lettre ou un chiffre : `porte-nord`, `code_2004`.
- 64 caractères au maximum.
- Un personnage, une scène, une fin, un drapeau ou un compteur cité doit exister, sinon la validation échoue.

Les extraits des sections 2 à 8 illustrent chacun un élément. Ce ne sont pas des fichiers complets.

## 2. Personnages

```json
{ "id": "ana", "name": "Ana", "description": "Randonneuse, la première à entrer.", "color": "#4FC3F7" }
```

- `id`, `name`, `description` sont obligatoires.
- `color` (facultatif) : une couleur `#RRGGBB`, pour la pastille du personnage.
- `portrait` (facultatif) : chemin vers une image.

## 3. Scènes

Chaque scène a un `type` :

| `type` | Usage | Champs propres |
| --- | --- | --- |
| `narration` | Texte seul, puis suite. | `lines`, `next` (obligatoires) |
| `choice` | Vote du groupe, ou décision solitaire. | `prompt`, `choices` (obligatoires) ; `timerSeconds`, `decidedBy`, `soloFallback` |
| `puzzle` | Énigme. | `puzzle` (obligatoire) |

Champs communs : `title`, `chapter`, `media` (fond, musique, ambiance, effet sonore), `lines` (narration à l'entrée), `onEnter` (effets à l'entrée).

### Lignes de narration

```json
{ "speaker": "ana", "text": "Il y a de la lumière… mais personne ne répond.", "mood": "tendu" }
```

- `text` est obligatoire. `speaker` (identifiant de personnage) est facultatif : sans lui, c'est le narrateur.
- `mood` (facultatif) : `calme`, `tendu`, `peur`, `colere`, `chuchote` ou `cri`.
- `condition` (facultatif) : la ligne n'est affichée que si la condition est vraie.

### Choix (scène `choice`)

```json
{
  "id": "entrer",
  "label": "Entrer",
  "lines": [{ "text": "Vous poussez la porte." }],
  "effects": [{ "menace": -10 }],
  "next": "coffre"
}
```

- `id` et `label` sont obligatoires. `label` est le texte du bouton sur le téléphone.
- `next` est obligatoire : où va l'histoire si ce choix gagne.
- `onlyFor` (facultatif) : personnage auquel le choix est **réservé**. Il n'apparaît que sur son téléphone.
- `condition` (facultatif) : le choix n'est proposé que si la condition est vraie à l'ouverture du vote.
- `lines` et `effects` (facultatifs) : narration et conséquences si ce choix l'emporte.

Garder dans chaque scène au moins un choix sans `onlyFor` ni `condition`, sinon la validation avertit.

Pour une **décision solitaire**, ajouter à la scène `"decidedBy": "<personnage>"`. `soloFallback` dit quoi faire si ce personnage n'est pas joué ou est mort : `group` (vote de tous, par défaut), `random` (tirage) ou l'identifiant d'un choix imposé. `timerSeconds` (de 5 à 600) remplace la durée par défaut du vote.

### Énigme (scène `puzzle`)

Contenu du champ `puzzle` :

```json
{
  "title": "Le cadenas",
  "prompt": "Trouvez le code à 4 chiffres.",
  "answerType": "code",
  "answerLength": 4,
  "answers": ["1987"],
  "tvClues": [{ "text": "Sur le couvercle, les chiffres « 87 » sont gravés." }],
  "privateClues": [{ "for": "ana", "text": "À lire à voix haute : « né en 19.. ».", "fallback": "randomPlayer" }],
  "timeLimitSeconds": 120,
  "wrongAnswerMenace": 10,
  "hint": { "text": "Le millésime commence par 19.", "afterErrors": 3, "menaceCost": 15 },
  "onSuccess": { "lines": [{ "text": "Le cadenas cède." }], "next": { "ending": "radio" } },
  "onTimeout": { "lines": [{ "text": "Quelque chose gratte à la fenêtre." }], "effects": [{ "menace": 20 }], "next": { "ending": "noir" } }
}
```

- `title`, `prompt`, `answerType`, `answers`, `timeLimitSeconds`, `onSuccess` et `onTimeout` sont obligatoires.
- `answerType` : `code` (chiffres uniquement), `word` (mot) ou `combination` (suite de symboles, par exemple `ROUGE-BLEU-VERT`).
- `answers` : réponses acceptées. La comparaison ignore la casse, les accents et les espaces.
- `tvClues` : indices visibles par tous, sur la télé.
- `privateClues` : indices sur le téléphone d'un seul personnage (`for`). Commencer le texte par **« À lire à voix haute »** pour que le joueur sache qu'il doit le partager. `fallback` : `randomPlayer` (défaut : un joueur vivant au hasard), `tv` (affiché sur la télé) ou `none` (perdu).
- `timeLimitSeconds` : de 10 à 1800.
- `wrongAnswerMenace` : hausse de Menace par mauvaise réponse (sinon `menace.wrongAnswer`).
- `hint` (facultatif) : indice payant, proposé après `afterErrors` mauvaises réponses (3 par défaut).
- `onSuccess` et `onTimeout` : chacun a `next` et peut avoir `lines` et `effects`.

## 4. Destinations (`next`)

`next` peut prendre trois formes :

- **un identifiant de scène** : `"next": "coffre"` ;
- **une destination unique** : `{ "scene": "coffre" }`, `{ "ending": "radio" }` ou `{ "autoEnding": true }` ;
- **une liste de règles** : la première dont `when` est vrai l'emporte. La dernière règle n'a pas de `when` :

```json
"next": [
  { "when": { "menace": { "gte": 50 } }, "scene": "fuite" },
  { "scene": "coffre" }
]
```

`autoEnding: true` laisse le moteur choisir la fin : il retient la **première fin du tableau** dont la condition et la contrainte de survivants sont vraies. **L'ordre des fins est donc leur priorité.**

## 5. Conditions

Une condition est un objet à une seule forme :

| Forme | Exemple | Sens |
| --- | --- | --- |
| drapeau | `{ "flag": "porte_barricadee" }` | Vrai si le drapeau est levé (`"is": false` pour l'inverse). |
| compteur | `{ "counter": "indices", "gte": 2 }` | Compare un compteur : `eq`, `gte` ou `lte`. |
| Menace | `{ "menace": { "gte": 40 } }` | Compare la jauge (`gte` et/ou `lte`). |
| survivants | `{ "survivors": { "lte": 0 } }` | Compare le nombre de personnages vivants. |
| personnage vivant | `{ "alive": "ana" }` | Vrai si le personnage est vivant. |
| personnage mort | `{ "dead": "ana" }` | Vrai si le personnage est mort. |
| personnage joué | `{ "played": "ana" }` | Vrai si un joueur incarne le personnage. |
| tout | `{ "all": [ ... ] }` | Vrai si toutes les conditions de la liste sont vraies. |
| au moins une | `{ "any": [ ... ] }` | Vrai si au moins une condition est vraie. |
| négation | `{ "not": { ... } }` | Inverse une condition. |

## 6. Effets

Les effets s'appliquent dans l'ordre du tableau `effects`.

| Effet | Exemple | Sens |
| --- | --- | --- |
| variation de Menace | `{ "menace": 15 }` | Ajoute ou retire (la jauge reste entre 0 et 100). |
| fixer la Menace | `{ "setMenace": 60 }` | Donne une valeur précise. |
| lever un drapeau | `{ "setFlag": "porte_barricadee" }` | Passe le drapeau à vrai. |
| baisser un drapeau | `{ "clearFlag": "porte_barricadee" }` | Passe le drapeau à faux. |
| compteur | `{ "counter": "indices", "add": 1 }` ou `{ "counter": "indices", "set": 0 }` | Modifie un compteur. |
| mort | `{ "kill": "@random", "text": "Une ombre surgit." }` | Tue un personnage, avec un texte. |
| secret | `{ "secret": { "to": "ana", "text": "À lire à voix haute : …" } }` | Envoie une information secrète au téléphone d'un personnage. |

Cibles de `kill` et `secret.to` : un identifiant de personnage, ou une cible dynamique :

- `@random` : un personnage vivant au hasard ;
- `@randomPlayed` : un personnage vivant joué par un joueur ;
- `@decider` : le joueur qui a décidé seul (scène `decidedBy`) ;
- `@solver` : le joueur qui a résolu l'énigme ;
- `@all` : tous les personnages vivants.

Avec une cible au hasard, le texte de mort doit convenir à n'importe quel personnage.

## 7. Drapeaux, compteurs et Menace

```json
"flags": { "porte_barricadee": { "description": "La porte est bloquée.", "default": false } },
"counters": { "indices": { "description": "Indices trouvés.", "default": 0 } },
"menace": {
  "initial": 10,
  "wrongAnswer": 10,
  "hintCost": 15,
  "thresholds": [
    { "at": 40, "lines": [{ "text": "Des pas font craquer la neige." }] },
    { "at": 70, "lines": [{ "text": "Il est tout près." }] }
  ]
}
```

- Tout drapeau ou compteur utilisé doit être déclaré dans `flags` ou `counters`.
- Un **palier** (`thresholds`) s'applique une seule fois, au prochain changement de scène, quand la Menace atteint ou dépasse `at`. Il peut porter des `lines` et des `effects`.

## 8. Fins

```json
{
  "id": "radio",
  "title": "Les secours",
  "tone": "victoire",
  "lines": [{ "text": "La radio annonce l'arrivée des secours." }],
  "condition": { "flag": "porte_barricadee" },
  "survivors": { "gte": 1 }
}
```

- `id`, `title` et `lines` sont obligatoires.
- `tone` : `victoire`, `amere`, `tragique` ou `mystere`.
- `condition` et `survivors` ne servent que pour la sélection automatique (`autoEnding`). Une fin sans ces champs convient à tout : la placer **en dernier**, comme solution de repli.

## 9. Lire l'exemple de référence

Ouvrir [`mini-aventure.json`](../adventures/examples/mini-aventure.json) à côté de ce guide. Elle compte 3 personnages, 4 scènes et 3 fins, pour 2 à 3 joueurs.

| Scène | Ce qu'elle montre |
| --- | --- |
| `arrivee` | Narration, dialogue, secret envoyé à l'entrée (`onEnter`). |
| `porte` | Vote, effets, suite conditionnelle, choix réservé à Inès. |
| `fuite` | Décision solitaire de 30 secondes, mort. Avec ses valeurs actuelles, cette scène n'est jamais jouée : la Menace n'y atteint que 40, sous le seuil de 50. |
| `coffre` | Énigme avec indices télé et privés, indice payant, `autoEnding`. |

## 10. Vérifier

- `npm run validate:adventures` valide le catalogue et les exemples. Pour un seul fichier : `node adventures/scripts/validate.js adventures/catalog/ma-cabane.json`.
- La validation contrôle le format, les références croisées et les impasses.
- En `schemaVersion: 2`, elle vérifie aussi les règles de conception (noms dans les votes, indices accessibles, codes sans fragment, risques, contextes, durées, fins) : voir [`architecture.md`](architecture.md) §19.
- `npm test` ajoute les exigences du tableau « Exigences pour le catalogue ».
- Jouer au moins une partie en vrai pour juger le rythme et la lisibilité des textes.

## 11. Erreurs fréquentes

| Message ou symptôme | Cause probable |
| --- | --- |
| `valeur attendue : 1` sur `/schemaVersion` | Mettre `1`. |
| Erreur `pattern` sur un `id` | Majuscules, espaces ou accents : utiliser `[a-z0-9_-]`. |
| `scène inconnue`, `personnage inconnu`, `drapeau non déclaré` | Faute de frappe, ou élément non déclaré. |
| `propriété inconnue « … »` | Champ mal orthographié : les champs inconnus sont refusés. |
| `il faut au moins N personnages` | Moins de personnages que `players.max`. |
| `impasse : aucun chemin ne mène à une fin` | Ajouter une sortie vers une fin. |
| `autoEnding utilisé sans fin par défaut` | Ajouter en dernier une fin sans `condition` ni `survivors`. |
| `fins inatteignables` (dans `npm test`) | Revoir les conditions et l'ordre des fins. |
| Aventure absente du jeu | Erreur de validation (lire les journaux), ou serveur non redémarré. |

## Limites actuelles

- Les images et sons (`media`, `portrait`, `cover`, `image`) sont des **chemins** vers des fichiers à fournir avec le client télé. La télé affiche les décors, les portraits, les objets montrés et les images d'indice, avec un repli si le fichier manque . Elle joue les sons désignés par les repères (`sound`, `sfx`, `music`, voir `protocol.md` §15), pas les chemins de `media`. Après l'ajout d'une image, reconstruire le client télé.
- Le catalogue est lu au démarrage du serveur : **redémarrer** `npm start` après une modification.

Voir aussi : [`README.md`](../README.md), [`regles.md`](regles.md) pour les règles vues par les joueurs, et `adventures/catalog/README.md`.
