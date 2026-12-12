# Créer une aventure

Une aventure est un **fichier JSON**. Toute l'histoire y vit : textes, choix, énigmes, morts et fins. Le code du jeu n'en contient aucune. Pour ajouter une aventure, on écrit un fichier, on le valide, et le serveur la propose à l'hôte.

Ce guide couvre les deux versions du format `adventures/schema.json` :

- **version 1** (`"schemaVersion": 1`) : le format d'origine, toujours accepté. Sections 1 à 11.
- **version 2** (`"schemaVersion": 2`) : contexte des votes, variantes à la 1re personne, actions personnelles, objets, énigmes à indices combinés, sons, images, durées. Sections 12 à 16.

## À quoi ça sert

- Écrire une nouvelle histoire sans toucher au code.
- Vérifier automatiquement qu'elle est correcte (références, scènes, fins, règles de conception) avant de la jouer.

## Démarrage rapide

Deux points de départ :

- **Version 1** : l'exemple de référence [`adventures/examples/mini-aventure.json`](../adventures/examples/mini-aventure.json). Les tests vérifient qu'il passe la validation sans erreur ni avertissement (`adventures/test/schema.test.js`).
- **Version 2** : la fixture [`adventures/test/fixtures/v2-complet.json`](../adventures/test/fixtures/v2-complet.json), qui montre chaque champ v2. Elle est testée (`adventures/test/schema-v2.test.js`, `adventures/test/regles-v2.test.js`).

Les étapes suivantes valent pour les deux :

1. Copier l'exemple vers `adventures/catalog/<id>.json`, par exemple `adventures/catalog/ma-cabane.json`.
2. Dans la copie, remplacer l'`id` par l'identifiant choisi (`"ma-cabane"`), puis changer `title`, `subtitle`, `summary` et `author`. Le `summary` de la mini-aventure dit « pas une aventure du catalogue » : il faut le réécrire. La fixture v2 a le même problème, dans son `summary`.
3. Si la copie vient de la fixture v2, corriger la ligne `"$schema"` : dans le catalogue, le chemin est `"../schema.json"`.
4. Pour la version 1 seulement, corriger la fin impossible de l'exemple (voir ci-dessous).
5. Modifier le contenu, puis valider :

   ```
   npm run validate:adventures
   ```

6. Corriger les erreurs et les avertissements affichés (chaque ligne indique le chemin du problème).
7. Lancer les tests :

   ```
   npm test
   ```

8. Redémarrer le serveur (`npm start`) : l'aventure apparaît dans la liste de l'hôte.

### La fin impossible de l'exemple (version 1)

La mini-aventure illustre le format, elle n'est pas prête pour le catalogue. Sa fin `massacre` (dans le tableau `endings`) n'est atteignable que si aucun personnage ne survit (`"survivors": { "lte": 0 }`). Or le chemin le plus meurtrier ne tue que **deux personnages sur trois** : la scène `fuite` tue le décideur (choix `affronter`), puis la scène `coffre` peut tuer un second personnage (`onTimeout`). `massacre` ne peut donc jamais être atteinte. `npm test` exige que **chaque fin d'une aventure du catalogue soit atteignable** (`packages/engine/test/endings.test.js`) ; l'exemple reste hors de ce test, mais la copie du catalogue y est soumise. Dans votre copie `adventures/catalog/ma-cabane.json` :

- supprimer l'objet `{ "id": "massacre", ... }` du tableau `endings`. Le tableau doit garder `aube` et `survivants` ;
- dans `scenes.fuite.choices`, le choix dont `"id": "affronter"` : remplacer son champ `next` (la liste de règles) par `"next": "coffre"`. La scène `coffre` existe dans l'exemple : c'est une scène `puzzle`, sous `scenes.coffre`.

Cette correction repose sur la lecture de `mini-aventure.json` et de `endings.test.js`. Pour la confirmer : `npm run validate:adventures`, puis `npm test`.

## Exigences pour le catalogue

Le serveur et les tests n'ont pas la même sévérité.

| Contrôle | Effet |
| --- | --- |
| Erreur de validation | Le serveur ne charge pas l'aventure (`[catalogue] Aventure ignorée` dans ses journaux) et les tests échouent. |
| Avertissement de validation | Le serveur charge l'aventure, mais **`npm test` échoue** (`adventures/test/impasses.test.js`). |
| Fin jamais atteignable | **`npm test` échoue** (`packages/engine/test/endings*.test.js`). |

Le test des fins joue l'aventure avec le nombre minimal puis maximal de joueurs, en prenant les premiers personnages du tableau `characters`. Il n'essaie ni les mauvaises réponses ni les indices payants : une fin accessible uniquement par ces moyens est signalée comme inatteignable.

## 1. Structure générale

| Champ | Obligatoire | Rôle |
| --- | --- | --- |
| `schemaVersion` | oui | `1` ou `2`. Voir les sections 12 et suivantes pour la version 2. |
| `id` | oui | Identifiant unique dans le catalogue. Par convention, le fichier se nomme `<id>.json`. |
| `title` | oui | Titre affiché. |
| `summary` | oui | Résumé affiché sur l'écran de choix de l'aventure. |
| `subtitle`, `author`, `contentWarning`, `language`, `cover` | non | Sous-titre, auteur, avertissement, langue (`fr`), image de couverture. |
| `durationMinutes` | oui | `{ "min": 30, "max": 45 }` : durée indicative. **En version 2 : de 45 à 60 minutes.** |
| `players` | oui | `{ "min": 2, "max": 3 }` : nombre de joueurs accepté, de `min` à `max` inclus. Avec `min` = `max`, le nombre est exact. Voir « Nombre de joueurs » ci-dessous. |
| `characters` | oui | Au moins 2 personnages, et **au moins autant que `players.max`**. |
| `start` | oui | Identifiant de la première scène. |
| `scenes` | oui | Les scènes, indexées par identifiant. |
| `endings` | oui | Au moins une fin. |
| `settings` | non | `voteSeconds` (120 par défaut, de 10 à 600) et `assignmentModes` (`random`, `choice`). |
| `menace` | non | Jauge de Menace : `initial`, `wrongAnswer`, `hintCost` et `thresholds`. |
| `flags` | non | Drapeaux (vrai ou faux) déclarés. |
| `counters` | non | Compteurs entiers déclarés. |
| `items`, `sound` | non (v2) | Objets de l'aventure ; réglages sonores de l'aventure. Voir sections 12.4 et 12.6. |

### Nombre de joueurs

Le nombre de joueurs ne se règle pas dans le code. Il vient de deux champs du JSON :

1. **`players`** donne la fourchette acceptée. Quand l'hôte lance l'aventure, le serveur compte les joueurs connectés. Hors de `min` à `max`, il refuse (erreur `PLAYER_COUNT_MISMATCH`, « Le nombre de joueurs ne convient pas à cette aventure. »).
2. **`characters`** doit compter au moins `players.max` personnages : chaque joueur possible doit avoir son personnage. Le validateur le vérifie (`il faut au moins N personnages`).

Le menu de GameNight n'affiche pas la fourchette d'une aventure, mais celle du **catalogue** : le plus petit `min` et le plus grand `max` de toutes les aventures chargées (`playerRange` dans `packages/games/aventure/index.js`). Avec une seule aventure, le menu affiche donc sa fourchette exacte. Au choix de l'aventure, les écrans de la télé et du téléphone griseront celles qui ne conviennent pas au nombre présent.

Deux exemples :

- `"players": { "min": 6, "max": 6 }` avec 6 personnages : l'aventure se joue à **exactement 6 joueurs**. C'est le cas de Nuit à Malbrume. Le test `adventures/test/nuit-a-malbrume.test.js` vérifie que `min` égale le nombre de personnages.
- `"players": { "min": 2, "max": 3 }` avec 3 personnages : 2 ou 3 joueurs. C'est le cas de `adventures/examples/mini-aventure.json`.

### Règles sur les identifiants

- Lettres minuscules, chiffres, tiret ou souligné, en commençant par une lettre ou un chiffre : `porte-nord`, `code_2004`.
- 64 caractères au maximum.
- Un personnage, une scène, une fin, un drapeau, un compteur, un objet ou un repère cité doit exister, sinon la validation échoue.

Les extraits des sections 2 à 11 illustrent chacun un élément. Ce ne sont pas des fichiers complets.

## 2. Personnages

```json
{ "id": "ana", "name": "Ana", "description": "Randonneuse, la première à entrer.", "color": "#4FC3F7" }
```

- `id`, `name`, `description` sont obligatoires.
- `color` (facultatif) : une couleur `#RRGGBB`, pour la pastille du personnage.
- `portrait` (facultatif) : chemin vers une image. Sans lui, la télé cherche `images/<aventure>/portraits/<id>.jpg` (voir section 15).

## 3. Scènes

Chaque scène a un `type` :

| `type` | Usage | Champs propres |
| --- | --- | --- |
| `narration` | Texte seul, puis suite. | `lines`, `next` (obligatoires) |
| `choice` | Vote du groupe, ou décision solitaire. | `prompt`, `choices` (obligatoires) ; `timerSeconds`, `decidedBy`, `soloFallback` ; en v2, `context` et `personalActions` |
| `puzzle` | Énigme. | `puzzle` (obligatoire) |

Champs communs : `title`, `chapter`, `media` (fond, musique, ambiance, effet sonore), `lines` (narration à l'entrée), `onEnter` (effets à l'entrée). En v2 : `estimatedSeconds` (obligatoire), `danger`, `image`, `sound`.

### Lignes de narration

```json
{ "speaker": "ana", "text": "Il y a de la lumière… mais personne ne répond.", "mood": "tendu" }
```

- `text` est obligatoire. `speaker` (identifiant de personnage) est facultatif : sans lui, c'est le narrateur.
- `mood` (facultatif) : `calme`, `tendu`, `peur`, `colere`, `chuchote` ou `cri`.
- `condition` (facultatif) : la ligne n'est affichée que si la condition est vraie.
- `sfx` (facultatif, v2) : effet sonore joué sur la télé avec cette ligne (voir section 12.6).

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
- `variants` (facultatif, v2) : libellés à la 1re personne ou choix masqués, voir section 12.2.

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
- `privateClues` : indices sur le téléphone d'un seul personnage (`for`). Commencer le texte par **« À lire à voix haute »** pour que le joueur sache qu'il doit le partager. `fallback` : `randomPlayer` (défaut : un joueur vivant au hasard), `tv` (affiché sur la télé) ou `none` (perdu ; **refusé** sur un indice privé d'énigme par le validateur).
- `timeLimitSeconds` : de 10 à 1800.
- `wrongAnswerMenace` : hausse de Menace par mauvaise réponse (sinon `menace.wrongAnswer`).
- `hint` (facultatif) : indice payant, proposé après `afterErrors` mauvaises réponses (3 par défaut).
- `onSuccess` et `onTimeout` : chacun a `next` et peut avoir `lines` et `effects`.
- `reasoning`, `item`, `about`, `holderOf` : en version 2, voir section 12.5.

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
| personnage blessé (v2) | `{ "wounded": "ana" }` | Vrai si le personnage est encore en vie mais blessé. |
| objet (v2) | `{ "hasItem": "carnet", "by": "tom" }` | Vrai si `by` détient l'objet ; sans `by`, vrai si l'objet a un détenteur. |
| objet montré (v2) | `{ "itemShown": "plaque" }` | Vrai si l'objet a déjà été montré à la télé pendant la partie. |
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
| blessure (v2) | `{ "wound": "ines", "text": "Une lame passe par la fente de la porte." }` | Le personnage reste en vie mais devient blessé. |
| soin (v2) | `{ "heal": "ines" }` | Retire l'état blessé. |
| donner un objet (v2) | `{ "giveItem": "carnet", "to": "tom", "text": "Le carnet traîne sur le coffre." }` | Change le détenteur. L'ancien le perd. |
| retirer un objet (v2) | `{ "takeItem": "lampe" }` | L'objet n'est plus à personne. |
| secret | `{ "secret": { "to": "ana", "text": "À lire à voix haute : …" } }` | Envoie une information secrète au téléphone d'un personnage. |

Cibles de `kill`, `wound`, `heal`, `to` (de `giveItem`) et `secret.to` : un identifiant de personnage, ou une cible dynamique :

- `@random` : un personnage vivant au hasard ;
- `@randomPlayed` : un personnage vivant joué par un joueur ;
- `@decider` : le joueur qui a décidé seul (scène `decidedBy`) ;
- `@solver` : le joueur qui a résolu l'énigme ;
- `@actor` (v2) : le joueur qui a fait l'action personnelle ;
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
- La musique qui suit la Menace se règle dans `sound.menaceMusic` (version 2, section 12.6).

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
- En version 2 : `image` (décor de la fin) et `music` (musique de la fin), voir section 12.7 et 12.6.

## 9. Lire l'exemple de référence (version 1)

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
- En `schemaVersion: 2`, elle vérifie aussi les règles de conception (section 13).
- `npm test` ajoute les exigences du tableau « Exigences pour le catalogue ».
- Jouer au moins une partie en vrai pour juger le rythme et la lisibilité des textes.

## 11. Erreurs fréquentes

| Message ou symptôme | Cause probable |
| --- | --- |
| `valeur attendue parmi : 1, 2` sur `/schemaVersion` | Mettre `1` ou `2`. |
| Erreur `pattern` sur un `id` | Majuscules, espaces ou accents : utiliser `[a-z0-9_-]`. |
| `scène inconnue « … »`, `personnage inconnu « … »`, `drapeau non déclaré`, `objet inconnu « … »` | Faute de frappe, ou élément non déclaré. |
| `propriété inconnue « … »` | Champ mal orthographié : les champs inconnus sont refusés. |
| `il faut au moins N personnages` | Moins de personnages que `players.max`. |
| `impasse : aucun chemin ne mène à une fin` | Ajouter une sortie vers une fin. |
| `autoEnding utilisé sans fin par défaut` | Ajouter en dernier une fin sans `condition` ni `survivors`. |
| `fins inatteignables` (dans `npm test`) | Revoir les conditions et l'ordre des fins. |
| `propriété obligatoire manquante « estimatedSeconds »` (v2) | Chaque scène d'une aventure v2 a besoin de sa durée estimée. |
| `propriété obligatoire manquante « context »` (v2) | Chaque scène `choice` d'une aventure v2 a besoin de son contexte. |
| Aventure absente du jeu | Erreur de validation (lire les journaux), ou serveur non redémarré. |

## 12. Version 2 : ce qui change

Passer à `"schemaVersion": 2` active les règles de conception (section 13) et rend obligatoires :

| Où | Exigence |
| --- | --- |
| `schemaVersion` | `2`. |
| `durationMinutes` | `min` d'au moins 45, `max` d'au plus 60. |
| Chaque scène | `estimatedSeconds`, de 5 à 900 : durée vécue estimée (narration, vote ou énigme, issue). |
| Chaque scène `choice` | `context` : `tv` (1 à 3 phrases, 360 caractères au plus) et `phone` (une phrase, 100 caractères au plus). |

`danger` (facultatif, booléen) marque une scène où un personnage est mis en danger. Une scène dont un effet tue ou blesse est un danger même sans ce marqueur. Cela sert au contrôle du premier danger (section 13).

Les sous-sections suivantes donnent un exemple par champ. Les exemples reprennent la syntaxe de la fixture `adventures/test/fixtures/v2-complet.json`, qui est testée, mais ce sont des **extraits** : ils ne se valident pas seuls. Pour une aventure complète en v2, partir de la fixture ou du catalogue `adventures/catalog/nuit-a-malbrume.json`.

### 12.1 Contexte d'un vote

```json
"context": {
  "tv": "Le poêle est froid. Des traces de bottes mouillées mènent à la trappe de la cave. Dehors, quelque chose racle le bardage.",
  "phone": "Des traces mènent à la cave ; quelque chose racle dehors."
}
```

- `tv` s'affiche sur la télé pendant le vote, `phone` au-dessus des choix sur les téléphones.
- Les phrases de `tv` se terminent par `.`, `!`, `?` ou `…`. Plus de 3 phrases, ou plus d'une phrase dans `phone`, donnent un avertissement.

### 12.2 Variantes à la 1re personne

Un choix peut avoir un libellé différent pour un personnage, ou être masqué pour lui :

```json
{
  "id": "abandonner",
  "label": "Laisser Inès garder la porte seule",
  "variants": [
    { "for": "ines", "hidden": true }
  ],
  "next": "coffre"
}
```

```json
{
  "id": "cave",
  "label": "Descendre à la cave",
  "variants": [{ "for": "tom", "label": "Je passe devant avec ma lampe" }],
  "next": "coffre"
}
```

- Une variante a soit `label`, soit `hidden: true`, jamais les deux. Elle n'est envoyée qu'au téléphone de `for`.
- Au plus une variante par personnage et par choix.
- La télé affiche toujours le `label` d'origine, sans variante.
- Le libellé de la variante écrit à la 1re personne ne cite pas le nom du personnage. Un libellé de choix qui cite un personnage **doit** avoir une variante ou un masquage pour lui (règle `noms`).

### 12.3 Actions personnelles et `announce`

Une action personnelle est un bouton proposé **pendant** le vote du groupe. Elle ne compte pas comme un vote, et elle ne bloque pas le vote. Un joueur fait au plus une action par vote.

```json
"personalActions": [
  {
    "id": "fouiller-buffet",
    "label": "Je fouille le buffet",
    "risk": "moyen",
    "riskHint": "Les tiroirs grincent : ça peut s'entendre dehors.",
    "outcomes": [
      {
        "chance": 60,
        "announce": "private",
        "text": "Sous les torchons, tu trouves le carnet du gardien.",
        "effects": [{ "giveItem": "carnet", "to": "@actor" }]
      },
      {
        "announce": "tv",
        "text": "Un tiroir tombe avec fracas.",
        "sfx": "sfx_chute",
        "effects": [{ "menace": 15 }]
      }
    ]
  }
]
```

- `label` : libellé à la 1re personne. `risk` : `faible`, `moyen` ou `eleve`. `riskHint` : phrase de risque obligatoire, affichée sous le libellé avant que le joueur appuie. Elle ne reprend pas le libellé (règle `risque`).
- `for` (facultatif) : réserve l'action au personnage. Sans `for`, elle est proposée à chaque joueur vivant.
- `condition` : proposée seulement si la condition est vraie à l'ouverture du vote.
- `requiresItem` : proposée seulement au joueur qui détient cet objet.
- `outcomes` : issues possibles. La **première** dont `when` est vrai et dont le tirage `chance` (pourcentage, de 1 à 99) réussit l'emporte. Mettre une dernière issue sans `when` ni `chance` : sinon le validateur avertit.
- `announce` : `tv` (l'issue est dramatique : la télé l'affiche aussi) ou `private` (l'issue est utile au seul acteur, qui décide de la partager à voix haute). Une issue `private` qui tue ou blesse donne un avertissement.
- `sfx` : effet joué sur la télé, seulement si `announce` vaut `tv`.
- `@actor` désigne le personnage de l'acteur dans `effects`.

### 12.4 Objets et inventaire

```json
"items": [
  {
    "id": "lampe",
    "name": "Lampe frontale",
    "description": "Une lampe frontale aux piles faiblardes.",
    "holder": "tom"
  },
  {
    "id": "carnet",
    "name": "Carnet du gardien",
    "description": "Un carnet à spirale, couverture humide.",
    "examineText": "Dernière page : « Le code, c'est l'année du refuge, à l'envers. »"
  }
]
```

- `id`, `name` et `description` sont obligatoires. `description` est ce que le détenteur voit dans son inventaire, et ce que la télé affiche quand l'objet est montré.
- `examineText` (facultatif) : détail révélé **au seul détenteur** quand il examine l'objet. Il doit le lire à voix haute.
- `holder` : détenteur au lancement. Sans `holder`, l'objet n'est à personne tant qu'un `giveItem` ne le donne pas.
- `fallback` : si le détenteur n'est pas joué : `randomPlayer` (défaut), `tv` (montré d'office) ou `none` (reste au personnage non joué, et perdu pour les énigmes).
- `image` : clé d'image, défaut : l'`id` de l'objet (voir section 15).

Un objet n'apparaît sur le téléphone de son détenteur que dans son inventaire. La télé ne le reçoit que **lorsqu'il est montré**. Un objet donné par un effet (`giveItem`) ou retiré (`takeItem`) est décrit en section 6. Une condition `hasItem` ou `itemShown` s'utilise en section 5.

### 12.5 Énigmes à indices combinés

Une énigme v2 peut lier ses indices à un objet, à un personnage, ou à un raisonnement :

```json
"puzzle": {
  "title": "Le cadenas",
  "prompt": "Trouvez le code à 4 chiffres du coffre.",
  "answerType": "code",
  "answerLength": 4,
  "answers": ["7891"],
  "tvClues": [
    { "text": "La plaque indique l'année de construction.", "item": "plaque" },
    { "text": "Tom se souvient que le gardien écrivait tout à l'envers.", "about": "tom" }
  ],
  "privateClues": [
    { "holderOf": "carnet", "text": "Le carnet parle d'un code, examine-le." },
    { "for": "ines", "text": "Le cadenas a quatre molettes, de 0 à 9." }
  ],
  "reasoning": [
    "La plaque montrée à la télé donne l'année 1987.",
    "Le carnet dit de lire l'année à l'envers : 7891."
  ],
  "timeLimitSeconds": 240,
  "onSuccess": { "lines": [{ "text": "Le coffre s'ouvre sur une radio de secours.", "sfx": "sfx_radio" }], "next": "attente" },
  "onTimeout": { "lines": [{ "text": "La trappe claque au-dessus de vos têtes.", "sfx": "sfx_porte_claque" }], "effects": [{ "kill": "@random", "text": "Une ombre dans l'escalier.", "sfx": "sfx_cri" }], "next": "attente" }
}
```

- `tvClues[].item` : l'indice n'apparaît sur la télé qu'**une fois l'objet montré**. `tvClues[].about` : l'indice s'affiche avec le portrait du personnage.
- `privateClues[].holderOf` (à la place de `for`) : l'indice part au détenteur de l'objet à l'ouverture de l'énigme, puis au nouveau détenteur si l'objet change de main.
- `reasoning` : les étapes de déduction, de l'observation à la réponse. Elles ne sont **jamais** envoyées aux clients : elles servent à l'auteur et au validateur. Pour `answerType: "code"`, `reasoning` est obligatoire.
- Un code ne doit pas se lire directement dans le texte : ni fragment (`20**`, `20..`), ni 2 chiffres consécutifs de la réponse dans les textes de l'énigme et de ses objets liés. Les indices privés doivent venir d'au moins 2 personnages différents (règle `code`).
- Un indice de l'énigme qui dépend d'un objet doit être garanti **sur tous les chemins** qui mènent à l'énigme (règle `indices`). Une action personnelle, qui est facultative, ne peut pas garantir un objet.

### 12.6 Sons

Les sons se règlent par des **repères** (noms fermés, listés dans `adventures/schema.json`). La télé les joue ; les téléphones restent muets.

```json
"sound": {
  "ambience": "amb_chalet",
  "music": "mus_tension",
  "sfx": "sfx_porte_grince"
}
```

Ce bloc est placé dans une scène :

- `ambience` : boucle d'ambiance. Absente : on garde l'ambiance précédente. `amb_aucune` la coupe.
- `music` : musique imposée pendant la scène, à la place de la musique de Menace.
- `sfx` : effet joué une fois à l'entrée dans la scène.

Au niveau de l'aventure, la musique suit la Menace :

```json
"sound": {
  "menaceMusic": [
    { "from": 0, "cue": "mus_calme" },
    { "from": 40, "cue": "mus_tension" },
    { "from": 70, "cue": "mus_danger" },
    { "from": 90, "cue": "mus_poursuite" }
  ]
}
```

Le palier retenu est celui de plus grand `from` inférieur ou égal à la Menace. Sans ce bloc, les paliers par défaut sont ceux de l'exemple.

Les effets ponctuels peuvent aussi être portés par une ligne, par une mort (`kill`), ou par une issue d'action personnelle annoncée à la télé :

```json
{ "speaker": "tom", "text": "Quelqu'un est passé avant nous.", "mood": "tendu", "sfx": "sfx_pas_plancher" }
```

Une fin peut imposer sa musique : `"music": "mus_fin_victoire"`. Sans cette propriété, elle dépend de `tone`.

Les noms de repères ne s'inventent pas : seuls ceux de la liste fermée sont acceptés. La liste complète est dans `docs/protocol.md` §15.

### 12.7 Images

Une scène, une fin et un objet acceptent un champ `image`, qui est une **clé** (un nom de fichier sans extension) :

```json
"salle": { "type": "choice", "image": "salle-commune", "estimatedSeconds": 900 }
```

```json
{ "id": "radio", "title": "L'appel passe", "tone": "victoire", "image": "fin-radio", "lines": [{ "text": "La radio grésille." }] }
```

```json
{ "id": "plaque", "name": "Plaque en laiton", "description": "Une plaque gravée.", "image": "plaque-laiton" }
```

- `image` d'une scène : clé du décor. Défaut : l'`id` de la scène.
- `image` d'une fin : clé du décor de la fin. Défaut : `fin-<id de la fin>`.
- `image` d'un objet : clé de l'icône. Défaut : l'`id` de l'objet.
- `image` d'un indice (`tvClues` ou `privateClues`) : **chemin** relatif vers une image, et non une clé. Il est affiché avec l'indice.

Les fichiers et les dossiers sont décrits en section 15.

### 12.8 Durées estimées

`estimatedSeconds` est la durée **vécue** d'une scène, en secondes : narration, vote ou énigme (temps moyen, pas le minuteur maximal), et narration de l'issue. Le validateur s'en sert pour deux contrôles (section 13) :

- **premier danger** : sur tout chemin depuis `start`, le cumul des durées des scènes **avant** le premier danger ne dépasse pas 360 s (6 min) ;
- **durée de la partie** : le chemin le plus long de `start` à une fin dure de 45 à 60 minutes.

Une scène est un danger si `danger: true`, ou si un de ses effets tue ou blesse.

Dans un cycle, chaque scène n'est comptée qu'une fois.

Pour que cette valeur reflète la vraie durée, calculez-la avec `estimateSceneSeconds` (`adventures/src/duration.js`) : temps de narration du serveur, plus 90 s de réflexion par vote et 150 s par énigme, sans dépasser le minuteur. « Nuit à Malbrume » est testée sur l'égalité exacte.

## 13. Validateur : règles de conception et lecture des erreurs

Les règles de conception ne s'appliquent qu'en `schemaVersion: 2`. Les aventures v1 restent valides sans elles.

| Règle | Ce qu'elle contrôle | Niveau |
| --- | --- | --- |
| `noms` | Un libellé de choix qui cite un personnage a une variante ou un masquage pour lui. Une action personnelle qui le cite est réservée à un autre personnage. | Erreur |
| `indices` | Un objet référencé par un indice est garanti sur tous les chemins avant l'énigme. Un indice privé n'a pas `fallback: "none"`. | Erreur |
| `code` | Une énigme `code` a des indices privés détenus par au moins 2 personnages, un `reasoning`, et aucun fragment direct de la réponse. | Erreur |
| `risque` | Une action risquée (`moyen`, `eleve`, ou dont une issue nuit) a un `riskHint` non vide, différent du libellé. | Erreur |
| `contexte` | `context.tv` et `context.phone` sont non vides sur chaque vote. | Erreur |
| `duree` | Premier danger avant 360 s ; partie de 45 à 60 min. Un chemin vers une fin qui n'est pas `tragique` dure moins de 45 min : avertissement. | Erreur ou avertissement |
| `fins` | Aucune fin n'est impossible à obtenir (fin jamais citée, masquée, survivants impossibles, drapeau jamais posé). | Erreur |

Lire la sortie de `npm run validate:adventures`. Chaque fichier a une ligne d'en-tête (`✓` ou `✗`), puis une ligne par problème :

- `erreur` : bloque le chargement de l'aventure, et la commande se termine avec un code d'erreur ;
- `attention` : ne bloque pas la validation, mais `npm test` échoue.
- Le chemin est un chemin JSON : `/scenes/salle/choices/0` désigne le premier choix de la scène `salle`.
- Le message dit ce qui cloche. Le nom de la règle (`noms`, `indices`…) figure dans la table ci-dessus : il indique la section à relire.

Sortie réelle au moment de la rédaction (`npm run validate:adventures` sur le catalogue et les exemples) :

```
> nuit-a-malbrume@0.1.0 validate:adventures
> node adventures/scripts/validate.js

✓ adventures/catalog/nuit-a-malbrume.json
✓ adventures/examples/mini-aventure.json
✓ adventures/examples/mini.json
```

Aucun problème signalé : ni erreur, ni avertissement.

Les autres messages (format, références, impasses) suivent la section 11.

## 14. Ajouter un son

Un son est un fichier de `assets/sounds/`, décrit par `assets/sounds/sounds.json`, et crédité dans `CREDITS.md`. Licences acceptées : **CC0 1.0, domaine public, ou CC BY 4.0**, jamais NC ni ND, jamais payant.

Pour ajouter un son, dans l'ordre :

1. **Choisir le repère** (`amb_…`, `mus_…` ou `sfx_…`) et le fichier correspondant : `assets/sounds/<repère>.mp3`, MP3 mono à 96 kbit/s. Les boucles (`amb_*`, `mus_*`) durent de 30 s à 2 min.
2. **Ajouter le repère à la liste fermée** du schéma : `ambienceCue`, `musicCue` ou `sfxCue` dans `adventures/schema.json`. Sans cela, une aventure ne peut pas le citer, et `adventures/test/sons.test.js` échoue.
3. **Décrire la source** dans `assets/sounds/sounds.json` : une entrée dans `sources` (titre, auteur, page, URL, licence) et une entrée dans `sons` (identifiant, fichier, type, boucle, volume, couches, montage, points de bouclage pour les boucles).
4. **Fabriquer le fichier** avec `node scripts/preparer-sons.js <repère>`. Pour n'utiliser que les sources déjà en cache, ajouter `--hors-ligne`.
5. **Mettre `CREDITS.md` à jour.** Ce fichier est généré : ne pas le modifier à la main. `node scripts/preparer-sons.js --credits` le régénère seul.
6. **Vérifier** : `npm test` (le test `sons.test.js` contrôle que la liste du manifeste est la liste du schéma, que chaque fichier est présent et lisible, et que `CREDITS.md` cite chaque fichier).

## 15. Générer et déposer les images

Les prompts des images de « Nuit à Malbrume » sont dans [`images/LISTE-IMAGES.md`](../images/LISTE-IMAGES.md). Chaque prompt est le préambule de style, le sujet de l'image, puis les consignes négatives. Le dossier `images/` n'est qu'un document : il ne sert pas au dépôt.

Pour une nouvelle aventure, la démarche est la même : écrire des prompts, générer les images, puis les déposer.

**Où les déposer.** Sous `assets/images/<aventure>/`, dans trois sous-dossiers :

| Dossier | Contenu | Format |
| --- | --- | --- |
| `scenes/` | Décors de scène et décors de fin | JPEG 16:9, 1920 × 1080, 400 Ko au plus |
| `portraits/` | Portraits (`<id du personnage>.jpg`) | JPEG 1:1, 512 × 512, visage centré |
| `items/` | Objets (`<clé>.png`) | PNG 1:1, 512 × 512, fond transparent |

Le nom du fichier est **la clé** de l'aventure, sans changer la casse ni les tirets :

- décor de scène : `scenes/<clé>.jpg`, avec `image` de la scène ou son `id` ;
- décor de fin : `scenes/<clé>.jpg`, avec `image` de la fin ou `fin-<id>` ;
- portrait : `portraits/<id>.jpg`, ou le chemin donné par `portrait` ;
- objet : `items/<clé>.png`, avec `image` de l'objet ou son `id`.

Si un fichier manque, le client garde son repli : fond dégradé pour un décor, pastille de couleur et initiale pour un portrait, icône générique pour un objet. Le jeu continue.

**Après le dépôt.** Reconstruire le client télé (`npm run build`), car les images sont copiées au moment de la construction. Puis, serveur lancé (`npm start`), ouvrir dans le navigateur l'adresse de l'image : `/images/<aventure>/scenes/<fichier>.jpg` pour un téléphone, `/tv/images/<aventure>/scenes/<fichier>.jpg` pour la télé. L'image doit s'afficher. Attention : d'après `docs/architecture.md` §18, un fichier absent renvoie aujourd'hui la page HTML avec le code 200, et non un 404. Vérifier donc que l'image s'affiche réellement, sans se fier au code de réponse.

Ne jamais déposer d'image dans le dossier `images/` à la racine : il n'est pas servi.

## 16. Réglage du son par l'hôte

Le son de la télé se règle depuis le **téléphone de l'hôte**, à tout moment, pause comprise :

- **Volume** : de 0 à 100 %, par pas de 5 avec le curseur, de 10 avec les boutons − et +. La valeur par défaut est 80 %.
- **Couper le son** / **Remettre le son** : coupe ou rétablit le son sans changer le volume.

La télé n'a pas de bouton « Couper le son » : seul le téléphone de l'hôte peut couper ou rétablir le son.

Pendant la partie, le réglage est dans la barre de l'hôte, sous « Son de la télé ». Ailleurs (salon, fin de partie), il est derrière le bouton 🔊 « Réglages de l'hôte ».

Le réglage est gardé d'une partie à l'autre dans la même salle. Seul l'hôte peut le modifier ; le serveur refuse le réglage venant d'un autre joueur.

## Limites actuelles

- Les images et sons (`media`, `portrait`, `cover`, `image`, `sound`) sont des **chemins** vers des fichiers à fournir avec le client télé. La télé affiche les décors, les portraits, les objets montrés et les images d'indice, avec un repli si le fichier manque. Elle joue les repères sonores (`sound`, `sfx`, `music`, voir `protocol.md` §15), pas les chemins de `media`.
- Le moteur audio et l'affichage des écrans v2 de la télé n'ont pas été vérifiés sur une vraie télé : voir [`recette.md`](recette.md).
- Le catalogue est lu au démarrage du serveur : **redémarrer** `npm start` après une modification.

Voir aussi : [`README.md`](../README.md), [`regles.md`](regles.md) pour les règles vues par les joueurs, `adventures/catalog/README.md`, et `docs/architecture.md` §14 à §19 pour le détail des mécanismes.
