# Nuit à Malbrume : les 7 fins et comment les atteindre

Fichier de l'aventure : [`adventures/catalog/nuit-a-malbrume.json`](../adventures/catalog/nuit-a-malbrume.json).
Ce document contient des révélations sur l'histoire : il est réservé à l'équipe.

## 1. Les 7 fins

La plupart des scènes finales utilisent `autoEnding`. Le moteur retient alors **la première fin du tableau** dont la condition et le nombre de survivants sont vrais. L'ordre ci-dessous est donc l'ordre de priorité. « Survivants » compte tous les personnages vivants, **joués ou non**.

| # | Fin (`id`) | Ton | Condition d'obtention | Exemple de chemin (votes et énigmes) |
|---|---|---|---|---|
| 1 | **Personne ne reverra l'aube** (`massacre`) | tragique | Plus aucun personnage joué n'est vivant. Le moteur arrête la partie dès que le dernier joueur meurt. | 2 joueurs (Jade, Théo) : cabanon → légende → **barricader** → code 2004 → grenier → canal 42 → garde → garrot → **piège** → leviers ROUGE-VERT-NOIR → casseroles → **pelle** (un joueur meurt) → **étage** → **fenêtre** (le dernier joueur meurt) |
| 2 | **Le dernier témoin** (`dernier-temoin`) | tragique | Un seul survivant (`survivors ≤ 1`), et c'est un personnage joué. | 6 joueurs : cabanon → légende → **ouvrir** (2 morts) → code 2004 **raté** (1 mort) → garage → cadenas BRUME **raté** (1 mort) → **dormir** (1 mort) → forêt → sentier |
| 3 | **Le visage sous le masque** (`visage-sous-le-masque`) | mystère | Fin explicite : le Veilleur est enfermé, puis le groupe lui **parle** (il faut au moins 2 indices sur l'oncle). | Cabanon → **légende** → barricader → 2004 → **grenier** → 42 → garde → recoudre → **piège** → ROUGE-VERT-NOIR → lumière → **refermer la trappe** → **parler à l'homme** |
| 4 | **La route de brume** (`route-de-brume`) | amère | Fuite en 4x4 (`fuite_voiture`), au moins 2 survivants. | Rester au chaud → musique → se taire → 2004 → **garage** → **BRUME** → dormir (1 mort) → garrot → **4x4** → foncer (ou reculer) |
| 5 | **L'aube, tous ensemble** (`aube-ensemble`) | victoire | **Aucun mort** (6 survivants), et le Veilleur enfermé **ou** les secours appelés (radio ou fusée). | Cabanon → légende → **barricader** → 2004 → grenier → **42** → **garde** → recoudre → **tenir à l'étage** → **retenir la porte** |
| 6 | **Le Veilleur pris au piège** (`veilleur-pris`) | victoire | Veilleur enfermé (`veilleur_enferme`), au moins 2 survivants mais au moins un mort, sans parler à l'homme. | Rester au chaud → musique → **ouvrir** (2 morts) → 2004 → garage → BRUME → garde → **piège** → ROUGE-VERT-NOIR → « Oncle Anselme ! » (Sacha) → **refermer** → **monter la garde** |
| 7 | **L'aube grise** (`aube-grise`) | amère | Fin par défaut : toutes les autres issues. Par exemple, une fuite à pied sans secours, ou des secours avec des morts. | Cabanon → légende → se taire → 2004 → grenier → **canal raté** (pas de secours) → garde → recoudre → **forêt** → **sentier** |

Chacun de ces chemins est joué de bout en bout par le vrai moteur dans `packages/engine/test/malbrume.test.js`, avec 2 à 6 joueurs et l'aléa fixé, ce qui donne des morts déterministes. Le même fichier joue aussi 300 parties au hasard (2 à 6 joueurs) : chacune doit se terminer sur l'une des 7 fins.

## 2. Plan du graphe

```
Prologue   s01_arrivee
Acte I     s02_soiree ─┬─ s03_cabanon ─┐
                       └───────────────┴─ s03b_veillee ─ s04_coupure ─ s05_porte (30 s)
Acte II    s06_noir ─ s07_compteur [énigme 2004] ─ s08_choix_piste ⇄ s08_aveu (Sacha)
             ├─ grenier : s09_grenier ─ s10_radio [énigme 42] ──┐
             └─ garage  : s12_garage  ─ s13_cles  [énigme BRUME] ┴─ s14_guet ─(dormir)─ s14b_sommeil
Acte III   s15_assaut ─ (Malo vivant) s16_blessure [Camille décide, 60 s] ─ s17_plan
             ├─ 4x4    : s20_voiture (30 s, Malo décide) ─ [s20c_enlise] ─ s20b_route ─ fin auto
             ├─ étage  : s22_siege ─ s23_escalier (30 s) ─ s24_aube_siege ─ fin auto
             ├─ forêt  : s18_foret ─ [s18b_malo] ─ s19_ravin (30 s) ─ [s19b_nora] ─ s21_route ─ fin auto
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
| Disjoncteur, radio, clés ou leviers non trouvés à temps | Minuteur visible et Menace qui monte. Indice payant après 3 erreurs. |
| Dormir tous ensemble | Le carnet : « Il attend toujours qu'on dorme. » Les pas qui se taisent. |
| Malo dans la forêt | « Sans vrais soins, il ne tiendra pas une longue course. » |
| Le pont de corde | La pancarte « Pont du ravin : FERMÉ, danger ». |
| Nora appât quand la Menace atteint 60 ou plus | « On ne distance le Veilleur que s'il est encore loin », et la jauge de Menace. |
| Le 4x4 qui recule | « Le chemin est boueux, gorgé d'eau » (mort si la Menace atteint 70 ou plus). |
| Sauter par la fenêtre | Secret de Théo dès le prologue : le râteau caché sous la neige. |
| Le coup de pelle | Secret de Malo : « Ne l'affrontez jamais au corps-à-corps. » |
| Menace à 100 | Paliers annoncés à 40 et 70 (« Encore une erreur, et il entrera »). |

## 4. Personnages, choix réservés et parties de 2 à 6 joueurs

| Personnage | Choix réservé ou décision | Indices privés et secrets |
|---|---|---|
| Camille | Trousse de secours (veillée), décide seule des soins de Malo (60 s) | Calendrier, carnet (canal 16, fausse piste), levier noir |
| Malo | Décide seul au volant du 4x4 (30 s) | Étiquette « 20.. », molette B, secret du corps-à-corps |
| Jade | Photo au flash de la lisière | Coupure de journal « ..04 », flamme peinte |
| Sacha | Révéler le secret de l'oncle, appeler « Oncle Anselme ! » | Secret de famille, souvenir des marais |
| Nora | Ronde des fenêtres, sprint pour servir d'appât | Hache vue par la fenêtre, marches du perron, vitre fêlée |
| Théo | Lance-flammes improvisé | Râteau sous la neige, 7 pins |

Ce qui se passe quand un personnage n'est pas joué ou est mort :
- Ses choix réservés ne sont pas proposés.
- Ses décisions solitaires passent au vote du groupe (`soloFallback: group`).
- Ses indices indispensables partent chez un autre joueur vivant (`randomPlayer`). Tous ces textes commencent par « À lire à voix haute » et sont écrits à la troisième personne, pour que n'importe quel joueur puisse les lire.
- Les indices de simple ambiance sont perdus (`none`).
- Toutes ses répliques sont conditionnées à `alive`. Les tests vérifient qu'aucun mort ne parle.
- Chaque énigme garde assez d'indices à l'écran et de repli pour rester soluble à 2 joueurs.

## 5. Durée estimée (30 à 45 minutes)

Hypothèse de calcul : environ 40 s à 1 min de lecture par scène, 1 à 2 min par vote, 2 à 3 min par énigme.

| Chemin | Scènes | Votes | Énigmes | Durée estimée |
|---|---|---|---|---|
| Étage ou 4x4 | ~18 | 8 | 2 | 30 à 38 min |
| Forêt | ~19 | 8 ou 9 | 2 | 32 à 40 min |
| Piège à la cave | ~21 | 10 | 3 | 38 à 45 min |
| Mort rapide de tout le groupe (2 joueurs) | moins de scènes | | | ~25 min |

## 6. Menace

Elle commence à **10**. Une mauvaise réponse ajoute +10 et l'indice payant +15. Les paliers sont les suivants :
- **40** : des pas autour du chalet ;
- **70** : « Il est tout près », avec le drapeau `veilleur_proche` qui ajoute une réplique au plan ;
- **100** : le Veilleur tue un personnage au hasard, puis la Menace redescend à 60.

Les bons choix la font baisser : barricader, réussir une énigme, monter la garde, la fusée, le lance-flammes, enfermer le Veilleur.
