# Nuit à Malbrume : les 7 fins et comment les atteindre

Fichier de l'aventure : [`adventures/catalog/nuit-a-malbrume.json`](../adventures/catalog/nuit-a-malbrume.json).
Ce document contient des révélations sur l'histoire : il est réservé à l'équipe.

## 1. Les 7 fins

La plupart des scènes finales utilisent `autoEnding`. Le moteur retient alors **la première fin du tableau** dont la condition et le nombre de survivants sont vrais. L'ordre ci-dessous est donc l'ordre de priorité. « Survivants » compte tous les personnages vivants, **joués ou non**.

| # | Fin (`id`) | Ton | Condition d'obtention | Exemple de chemin (votes et énigmes) |
|---|---|---|---|---|
| 1 | **Personne ne reverra l'aube** (`massacre`) | tragique | Plus aucun personnage joué n'est vivant. Le moteur arrête la partie dès que le dernier joueur meurt. | 2 joueurs (Jade, Théo) : cabanon → légende → **barricader** → code 2120 → grenier → canal 42 → remise → armoire 8563 → garde → garrot → **piège** → leviers ROUGE-VERT-NOIR → casseroles → **pelle** (un joueur meurt) → **étage** → lampe allumée → **fenêtre** (le dernier joueur meurt) |
| 2 | **Le dernier témoin** (`dernier-temoin`) | tragique | Un seul survivant (`survivors ≤ 1`), et c'est un personnage joué. | 6 joueurs : cabanon → légende → **ouvrir** (2 morts) → code 2120 **raté** (1 mort) → garage → cadenas BRUME **raté** (1 mort) → lisière → boîte du guet **ratée** (1 mort) → garde → forêt → balise → sentier |
| 3 | **Le visage sous le masque** (`visage-sous-le-masque`) | mystère | Fin explicite : le Veilleur est enfermé, puis le groupe lui **parle** (il faut au moins 2 indices sur l'oncle). | Cabanon → **légende** → barricader → 2120 → **grenier** → 42 → lisière → 0270 → garde → recoudre → **piège** → ROUGE-VERT-NOIR → lumière → **refermer la trappe** → **parler à l'homme** |
| 4 | **La route de brume** (`route-de-brume`) | amère | Fuite en 4x4 (`fuite_voiture`), au moins 2 survivants. | Rester au chaud → musique → se taire → 2120 → **garage** → **BRUME** → lisière → 0270 → dormir (1 mort) → garrot → **4x4** → foncer → défoncer la barrière |
| 5 | **L'aube, tous ensemble** (`aube-ensemble`) | victoire | **Aucun mort** (6 survivants), et le Veilleur enfermé **ou** les secours appelés (radio ou fusée). | Cabanon → légende → **barricader** → 2120 → grenier → **42** → remise → 8563 → **garde** → recoudre → **tenir à l'étage** → éteindre la lampe → **retenir la porte** |
| 6 | **Le Veilleur pris au piège** (`veilleur-pris`) | victoire | Veilleur enfermé (`veilleur_enferme`), au moins 2 survivants mais au moins un mort, sans parler à l'homme. | Rester au chaud → musique → **ouvrir** (2 morts) → 2120 → garage → BRUME → remise → 8563 → garde → **piège** → ROUGE-VERT-NOIR → « Oncle Anselme ! » (Sacha) → **refermer** → **monter la garde** |
| 7 | **L'aube grise** (`aube-grise`) | amère | Fin par défaut : toutes les autres issues. Par exemple, une fuite à pied sans secours, ou des secours avec des morts. | Cabanon → légende → se taire → 2120 → grenier → **canal raté** (pas de secours) → remise → 8563 → garde → recoudre → **forêt** → balise → **sentier** |

Ces chemins sont joués avec la télé et les téléphones dans `packages/client-tv/test/recette.test.js`, et par le moteur seul dans `packages/engine/test/malbrume.test.js`, avec 2 à 6 joueurs et l'aléa fixé, ce qui donne des morts déterministes. Le second fichier joue aussi 300 parties au hasard (2 à 6 joueurs) : chacune doit se terminer sur l'une des 7 fins.

### Scènes d'exploration et objets

| Scène | Ce qu'elle apporte | Objet | Image attendue |
|---|---|---|---|
| Grenier (`s09_grenier`) | Radio, carnet, 1 indice sur l'oncle | `carnet_anselme` | `assets/images/nuit-a-malbrume/items/carnet_anselme.png` |
| Garage (`s12_garage`) | 4x4, entailles de hache | `carte_routiere` | `assets/images/nuit-a-malbrume/items/carte_routiere.png` |
| Sortie (`s11_dehors`) | Choix entre la remise et la lisière | aucun | |
| Remise à bateaux (`s11a_remise`) | Il vient par le lac, 1 indice ; corde si l'énigme est réussie | `corde` | `assets/images/nuit-a-malbrume/items/corde.png` |
| Abords de la forêt (`s11c_lisiere`) | Les masques, 1 indice ; pistolet si l'énigme est réussie | `pistolet_fusee` | `assets/images/nuit-a-malbrume/items/pistolet_fusee.png` |

Tant qu'une image manque, le téléphone affiche l'icône de repli.

## 2. Plan du graphe

```
Prologue   s01_arrivee
Acte I     s02_soiree ─┬─ s03_cabanon ─┐
                       └───────────────┴─ s03b_veillee ─ s04_coupure ─ s05_porte (30 s)
Acte II    s06_noir ─ s07_compteur [énigme 2120] ─ s08_choix_piste ⇄ s08_aveu (Sacha)
             ├─ grenier : s09_grenier ─ s10_radio [énigme 42] ──┐
             └─ garage  : s12_garage  ─ s13_cles  [énigme BRUME] ┴─ s11_dehors
           s11_dehors
             ├─ remise  : s11a_remise  ─ s11b_barques [énigme 8563] ─┐
             └─ lisière : s11c_lisiere ─ s11d_cache   [énigme 0270] ─┴─ s14_guet ─(dormir)─ s14b_sommeil
Acte III   s15_assaut ─ (Malo vivant) s16_blessure [Camille décide, 60 s] ─ s17_plan
             ├─ 4x4    : s20_voiture (30 s, Malo décide) ─ [s20c_enlise] ─ s20b_route ─ s20d_barriere (60 s) ─ s20e_village ─ fin auto
             ├─ étage  : s22_siege ─ s22b_heures (90 s) ─ s23_escalier (30 s) ─ s24_aube_siege ─ fin auto
             ├─ forêt  : s18_foret ─ [s18b_malo] ─ s18c_sentier (60 s) ─ s19_ravin (30 s) ─ [s19b_nora] ─ s21_route ─ fin auto
             └─ piège  : s25_piege ─ s26_trappe [énigme leviers]
                           ├─ réussite : s27_appat (90 s) ─ s29_cave (30 s)
                           │                ├─ refermer : s30_masque ─ s31_aube_piege (fin auto)
                           │                │                          └─ s32_verite (fin 3)
                           │                └─ pelle ─┐
                           └─ temps écoulé ───────────┴─ s28_corps_a_corps (30 s) → forêt ou étage
```

Le graphe a été vérifié : toutes les scènes sont atteignables, chacune mène à une fin, et chaque vote garde au moins un choix ouvert à tous (`adventures/test/nuit-a-malbrume.test.js`).

## 3. Morts annoncées par des indices

| Mort | Indice préalable |
|---|---|
| Ouvrir la porte (2 morts) | Secret de Nora : « il tient une hache ». Sacha : « personne ne m'appelle comme ça ». La légende : « il ne tue que ceux qui lui ouvrent ». |
| Disjoncteur, clés, armoire, boîte du guet ou leviers non trouvés à temps | Minuteur visible et Menace qui monte. Indice payant après 3 erreurs. La radio ratée ne tue pas : elle fait monter la Menace. |
| La glace du ruisseau | « La glace est grise et fine. » |
| Descendre lever la chaîne | « Il voulait que vous descendiez de voiture. » |
| Dormir tous ensemble | Le carnet : « Il attend toujours qu'on dorme. » Les pas qui se taisent. |
| Malo dans la forêt | « Sans vrais soins, il ne tiendra pas une longue course. » |
| Le pont de corde | La pancarte « Pont du ravin : FERMÉ, danger ». |
| Nora appât quand la Menace atteint 60 ou plus | « On ne distance le Veilleur que s'il est encore loin », et la jauge de Menace. |
| Le 4x4 qui recule | « Le chemin est boueux, gorgé d'eau » (mort si la Menace atteint 70 ou plus). |
| Sauter par la fenêtre | Secret de Théo dès le prologue : le râteau caché sous la neige. |
| Le coup de pelle | Secret de Malo : « Ne l'affrontez jamais au corps-à-corps. » |
| Menace à 100 | Paliers annoncés à 40 et 70 (« Encore une erreur, et il entrera »). |

## 3 bis. Énigmes à indices combinés

Aucun code n'est écrit dans un indice. Chaque réponse combine au moins 2 indices tenus par des personnages différents, plus une étape de raisonnement. Partout : +10 de Menace par erreur, indice payant après 3 erreurs (+15 de Menace).

| Énigme (scène) | Indices observés | Détenteur | Raisonnement | Réponse | Temps dépassé |
|---|---|---|---|---|---|
| Disjoncteur (`s07_compteur`, 180 s) | Gravure du couvercle ; horloge arrêtée ; calendrier ; étiquette du cadenas | Télé ; Malo ; Jade ; Camille (repli télé) | Horloge : 9 h 20. Calendrier : ronde du soir, donc 21 h 20. Étiquette : 24 heures sur 4 chiffres | `2120` | Un mort au hasard, +15 |
| Radio (`s10_radio`, 180 s) | Étiquette « canaux 1 à 80 » ; couverture du carnet (si montré) ; pins par la lucarne ; enjambées du perron ; page du carnet | Télé ; télé ; Théo ; Nora ; détenteur du carnet (Camille) | 7 pins. 3 enjambées de 2 marches = 6 marches. Le carnet dit de multiplier : 7 × 6 | `42` | Pas de mort, +20 |
| Boîte à clés (`s13_cles`, 150 s) | Gravure de la boîte ; photo devant le panneau du village ; souvenir des marais ; carte routière ; dos de la photo | Télé ; télé ; Sacha ; détenteur de la carte (Malo) ; Jade (repli télé) | Carte : Malbrume, 3 premières lettres barrées, il reste un mot de 5 lettres. Marais et « elle est tombée sur nous » confirment | `BRUME` | Un mort au hasard, +15 |
| Armoire (`s11b_barques`, 180 s) | Gravure « de la plus claire à la plus sombre » ; « une encoche, un chiffre » ; couleurs des barques ; encoches ; mot sur l'établi | Télé ; télé ; Nora ; Théo ; Camille (repli télé) | Ordre du coucher de soleil : jaune, rouge, bleue, noire. Encoches : 8, 5, 6, 3 | `8563` | Un mort au hasard, +15 |
| Boîte du guet (`s11d_cache`, 180 s) | Plaque « direction du lac en degrés » ; boussole ; photo d'Anselme (si montrée) ; dos de la photo ; mode d'emploi de la boussole ; carte clouée | Télé ; télé ; télé ; détenteur de la photo (Sacha) ; Théo ; Nora | Soleil couchant sur le lac : le lac est à l'ouest. Ouest = 3 quarts de tour = 270°. Caps sur 4 chiffres | `0270` | Un mort au hasard, +15 |
| Leviers (`s26_trappe`, 150 s) | Leviers rouge, vert, noir ; gravure « suivent ma journée » ; emploi du temps de l'oncle ; symboles des leviers | Télé ; télé ; Jade ; Camille | Aube : feu, midi : forêt, soir : nuit. Flamme rouge, sapin vert, lune noire | `ROUGE-VERT-NOIR` | Un mort au hasard, +20, corps-à-corps |

Un personnage absent ou mort : son indice part chez un autre joueur vivant (`randomPlayer`) ou s'affiche sur la télé (`tv`). Un indice lié à un objet va à son détenteur ; si l'objet n'a pas de détenteur vivant, il part chez un joueur vivant au hasard.

## 4. Personnages, choix réservés et parties de 2 à 6 joueurs

| Personnage | Choix réservé ou décision | Indices privés et secrets |
|---|---|---|
| Camille | Trousse de secours (veillée), décide seule des soins de Malo (60 s) | Étiquette du disjoncteur, ordre du coucher de soleil, symboles des leviers ; reçoit le carnet au grenier |
| Malo | Décide seul au volant du 4x4 (30 s) | Horloge arrêtée, secret du corps-à-corps ; reçoit la carte routière au garage |
| Jade | Photo au flash de la lisière | Calendrier, dos de la photo punaisée, emploi du temps de l'oncle |
| Sacha | Révéler le secret de l'oncle, appeler « Oncle Anselme ! » | Secret de famille, souvenir des marais, dos de la photo d'Anselme (objet de départ) |
| Nora | Ronde des fenêtres, sprint pour servir d'appât | Hache vue par la fenêtre, marches du perron, barques, caps sur 4 chiffres, vitre fêlée |
| Théo | Lance-flammes improvisé | Râteau sous la neige, 7 pins, encoches, boussole |

Ce qui se passe quand un personnage n'est pas joué ou est mort :
- Ses choix réservés ne sont pas proposés.
- Ses décisions solitaires passent au vote du groupe (`soloFallback: group`).
- Ses indices indispensables partent chez un autre joueur vivant (`randomPlayer`). Tous ces textes commencent par « À lire à voix haute » et sont écrits à la troisième personne, pour que n'importe quel joueur puisse les lire.
- Aucun indice d'énigme n'est perdu : le validateur refuse `none` sur un indice privé. Seul le secret de famille de Sacha (`none`) disparaît si Sacha n'est pas joué.
- Toutes ses répliques sont conditionnées à `alive`. Les tests vérifient qu'aucun mort ne parle.
- Chaque énigme garde assez d'indices à l'écran et de repli pour rester soluble à 2 joueurs.

## 5. Durée estimée

Chaque scène porte `estimatedSeconds` (lecture, vote ou énigme, issue). Le validateur (règle `duree`) contrôle ces valeurs :

| Mesure | Valeur | Limite |
|---|---|---|
| Premier danger (cabanon ou vitre, scènes `danger`) | 240 s (s01 + s02) | 360 s au plus |
| Chemin le plus court vers une fin (4x4) | 2 740 s, soit 45 min 40 s | 45 min au moins |
| Chemin le plus long (piège, pelle, puis forêt) | 3 585 s, soit 59 min 45 s | 60 min au plus |

L'aventure annonce 45 à 60 minutes. Les chemins de la recette donnent moins pour plusieurs fins. Calcul : temps minuté par le serveur, plus 1 à 2 min de réflexion par vote et 2 à 3 min par énigme (hypothèses, aucune partie réelle chronométrée).

| Fin jouée | Votes | Énigmes | Durée estimée |
|---|---|---|---|
| `massacre` | 13 | 4 | 33 à 50 min |
| `dernier-temoin` | 9 | 3 | 34 à 46 min |
| `visage-sous-le-masque` | 11 | 4 | 30 à 45 min |
| `route-de-brume` | 10 | 3 | 26 à 39 min |
| `aube-ensemble` | 10 | 3 | 27 à 40 min |
| `veilleur-pris` | 10 | 4 | 28 à 42 min |
| `aube-grise` | 10 | 3 | 30 à 43 min |

## 6. Menace

Elle commence à **10**. Une mauvaise réponse ajoute +10 et l'indice payant +15. Les paliers sont les suivants :
- **40** : des pas autour du chalet ;
- **70** : « Il est tout près », avec le drapeau `veilleur_proche` qui ajoute une réplique au plan ;
- **100** : le Veilleur tue un personnage au hasard, puis la Menace redescend à 60.

Les bons choix la font baisser : barricader, réussir une énigme, monter la garde, la fusée, le lance-flammes, enfermer le Veilleur.
