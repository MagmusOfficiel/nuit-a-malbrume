# Nuit à Malbrume : les 7 fins et comment les atteindre

Fichier de l'aventure : [`adventures/catalog/nuit-a-malbrume.json`](../adventures/catalog/nuit-a-malbrume.json).
Ce document contient des révélations sur l'histoire : il est réservé à l'équipe.

## 1. Les 7 fins

La plupart des scènes finales utilisent `autoEnding`. Le moteur retient alors **la première fin du tableau** dont la condition et le nombre de survivants sont vrais. L'ordre ci-dessous est donc l'ordre de priorité. « Survivants » compte tous les personnages vivants, **joués ou non**.

| # | Fin (`id`) | Ton | Condition d'obtention | Exemple de chemin (votes et énigmes) |
|---|---|---|---|---|
| 1 | **Personne ne reverra l'aube** (`massacre`) | tragique | Plus aucun personnage joué n'est vivant. Le moteur arrête la partie dès que le dernier joueur meurt. | 2 joueurs (Jade, Théo) : cabanon → légende → **barricader** → se serrer les coudes → code 2120 → grenier → canal 42 → remise → armoire 8563 → garde → garrot → **piège** → leviers ROUGE-VERT-NOIR → casseroles → **pelle** (un joueur meurt) → **étage** → souvenirs → lampe allumée → **fenêtre** (le dernier joueur meurt) |
| 2 | **Le dernier témoin** (`dernier-temoin`) | tragique | Un seul survivant (`survivors ≤ 1`), et c'est un personnage joué. | 6 joueurs : cabanon → légende → **ouvrir** (2 morts) → se serrer les coudes → code 2120 **raté** (1 mort) → garage → cadenas BRUME **raté** (1 mort) → lisière → boîte du guet **ratée** (1 mort) → garde → forêt → balise → sentier |
| 3 | **Le visage sous le masque** (`visage-sous-le-masque`) | mystère | Fin explicite : le Veilleur est enfermé, puis le groupe lui **parle** (il faut au moins 2 indices sur l'oncle). | Cabanon → **légende** → barricader → se serrer les coudes → 2120 → **grenier** → 42 → lisière → 0270 → garde → recoudre → **piège** → ROUGE-VERT-NOIR → lumière → **refermer la trappe** → **parler à l'homme** |
| 4 | **La route de brume** (`route-de-brume`) | amère | Fuite en 4x4 (`fuite_voiture`), au moins 2 survivants. | Rester au chaud → musique → se taire → se serrer les coudes → 2120 → **garage** → **BRUME** → lisière → 0270 → dormir (1 mort) → garrot → **4x4** → foncer → **tout raconter** (ou le pacte du silence) → défoncer la barrière |
| 5 | **L'aube, tous ensemble** (`aube-ensemble`) | victoire | **Aucun mort** (6 survivants), et le Veilleur enfermé **ou** les secours appelés (radio ou fusée). | Cabanon → légende → **barricader** → **se serrer les coudes** → 2120 → grenier → **42** → remise → 8563 → **garde** → recoudre → **tenir à l'étage** → **souvenirs** → éteindre la lampe → **retenir la porte** (il faut `confiance ≥ 1`) |
| 6 | **Le Veilleur pris au piège** (`veilleur-pris`) | victoire | Veilleur enfermé (`veilleur_enferme`), au moins 2 survivants mais au moins un mort, sans parler à l'homme. | Rester au chaud → musique → **ouvrir** (2 morts) → se serrer les coudes → 2120 → garage → BRUME → remise → 8563 → garde → **piège** → ROUGE-VERT-NOIR → lumière → **refermer** → **monter la garde** |
| 7 | **L'aube grise** (`aube-grise`) | amère | Fin par défaut : toutes les autres issues. Par exemple, une fuite à pied sans secours, ou des secours avec des morts. | Cabanon → légende → se taire → se serrer les coudes → 2120 → grenier → **canal raté** (pas de secours) → remise → 8563 → garde → recoudre → **forêt** → balise → **sentier** |

Les exemples ne citent pas les six conversations ajoutées sur le tronc commun (§2 ter) : leur issue ne change aucune fin.

Ces chemins sont joués avec la télé et les téléphones dans `packages/client-tv/test/recette.test.js`, par le réseau dans `packages/server/test/malbrume-socket.test.js` (fins 4 et 5), et par le moteur seul dans `packages/engine/test/malbrume.test.js`, avec 2 à 6 joueurs et l'aléa fixé, ce qui donne des morts déterministes. Le moteur joue aussi 300 parties au hasard (2 à 6 joueurs) : chacune doit se terminer sur l'une des 7 fins. `packages/engine/test/endings.test.js` prouve que les 7 fins restent atteignables pour chacun des 15 duos de personnages et à 6 joueurs. Aucune fin ne dépend d'une action personnelle.

### Scènes d'exploration et objets

| Scène | Ce qu'elle apporte | Objet | Image attendue |
|---|---|---|---|
| Veillée (`s03b_veillee`), action de Camille | La trousse du garde | `trousse_garde` | `assets/images/nuit-a-malbrume/items/trousse_garde.png` |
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
                       └─ s03c_vitre ──┴─ s03d_retour [conversation] ─ s03b_veillee ─ s04_coupure ─ s05_porte (30 s)
Acte II    s06_noir [conversation, 90 s] ─ s07_compteur [énigme 2120] ─ s07b_photos [conversation] ─ s08_choix_piste
             ├─ grenier : s09_grenier ─ s10_radio [énigme 42] ──┐
             └─ garage  : s12_garage  ─ s13_cles  [énigme BRUME] ┴─ s10b_theories [conversation] ─ s11_dehors
           s11_dehors
             ├─ remise  : s11a_remise  ─ s11b_barques [énigme 8563] ─┐
             └─ lisière : s11c_lisiere ─ s11d_cache   [énigme 0270] ─┴─ s13b_retour [conversation] ─ s14_guet
           s14_guet ─(dormir : s14b_sommeil)─ s14c_veille [conversation]
Acte III   s15_assaut ─ (Malo vivant : s16_blessure [Camille décide, 60 s]) ─ s16b_souffle [conversation] ─ s17_plan
             ├─ 4x4    : s20_voiture (30 s, Malo décide) ─ [s20c_enlise] ─ s20b_route [conversation, 60 s] ─ s20d_barriere (60 s) ─ s20e_village ─ fin auto
             ├─ étage  : s22_siege [conversation, 90 s] ─ s22b_heures (90 s) ─ s23_escalier (30 s) ─ [s23b_lache] ─ s24_aube_siege ─ fin auto
             ├─ forêt  : s18_foret ─ [s18b_malo] ─ s18c_sentier (60 s) ─ s19_ravin (30 s) ─ s21_route ─ fin auto
             └─ piège  : s25_piege ─ s26_trappe [énigme leviers]
                           ├─ réussite : s27_appat (90 s) ─ s29_cave (30 s)
                           │                ├─ refermer : s30_masque ─ s31_aube_piege (fin auto)
                           │                │                          └─ s32_verite (fin 3)
                           │                └─ pelle ─┐
                           └─ temps écoulé ───────────┴─ s28_corps_a_corps (30 s) → forêt ou étage
```

53 scènes, dont 27 votes et 6 énigmes. Supprimées depuis T-31 : `s08_aveu` (l'aveu de Sacha est une action personnelle) et `s19b_nora` (le sacrifice de Nora est l'issue de son action). Ajoutée : `s23b_lache` (la porte lâchée). Devenues des conversations : `s06_noir`, `s20b_route`, `s22_siege`.

Le graphe a été vérifié : toutes les scènes sont atteignables, chacune mène à une fin, et chaque vote garde au moins un choix ouvert à tous (`adventures/test/nuit-a-malbrume.test.js`).

## 2 bis. Conversations et conséquences différées

Trois votes sont des conversations entre personnages. Leurs réponses posent une variable, relue plus tard. Le test `a des conversations dont les réponses sont relues plus tard` vérifie chaque lecture.

| Conversation | Réponses | Variable posée | Où elle est relue |
|---|---|---|---|
| **Dans le noir** (`s06_noir`) : Malo soupçonne Sacha, Camille et Théo calment le jeu | Se serrer les coudes / Exiger que Sacha dise ce qu'il sait (variante de Sacha : « Accepter de dire aux autres ce que je sais ») / Chercher la lumière sans rien dire | `confiance` +1 ; `sacha_soupconne`, `indices` +1, `confiance` −1, Menace +5 ; Menace −5 | `s08_choix_piste` (Sacha à l'écart), `s15_assaut` (« épaule contre épaule »), **`s23_escalier` : retenir la porte avec `confiance < 1` tue quelqu'un (`s23b_lache`)**, `s32_verite`, fin `aube-ensemble` |
| **L'étage** (`s22_siege`) : Nora, Théo et Sacha se livrent | Souvenirs / Rassembler ce qu'on sait sur l'oncle / Se taire | `confiance` +1 ; `oncle_evoque`, `indices` +1 ; Menace −5 | `s23_escalier` : `oncle_evoque` ouvre le choix « Crier son vrai nom : « Anselme Vautrin ! » », qui fait fuir le Veilleur sans mort |
| **La route de brume** (`s20b_route`) : Camille, Théo, Jade et Sacha dans le 4x4 | Tout raconter aux gendarmes / Jurer de ne jamais reparler de Malbrume | `temoignage` ; `pacte_silence` | Fin `route-de-brume` : le tunnel vide trouvé par les gendarmes, ou les cartes postales sans signature |

L'action de Sacha « Je révèle aux autres le secret de l'oncle Anselme » ajoute aussi `confiance` +1. `sacha_avoue` est relu dans `s09_grenier`, `s14_guet`, `s20b_route` et la fin `veilleur-pris`.

## 2 ter. Conversations du tronc commun (T-43)

Elles ramènent la durée entre 45 et 60 minutes. Aucune ne touche à la Menace, à la confiance, aux morts ni aux fins : elles changent le dialogue, et deux d'entre elles une réplique plus tard.

| Scène | Question | Réponses | Écho plus tard |
|---|---|---|---|
| `s03d_retour` | Prenez-vous la menace au sérieux ? | `prendre_au_serieux` / `se_rassurer` | aucun |
| `s07b_photos` | Les portraits au visage gratté | `examiner_portraits` / `retourner_cadres` | aucun |
| `s10b_theories` | Qui est dehors ? | `rodeur` / `homme_du_pays` | aucun |
| `s13b_retour` | Le verre plein sur la table | `fouiller_chalet` / `se_rechauffer` | aucun |
| `s14c_veille` | La promesse de deux heures | `promesse_revenir` (`promesse`) / `pas_de_promesse` | fins `aube-ensemble` et `aube-grise` |
| `s16b_souffle` | Le répit après l'assaut | `ecouter_dehors` (`ronde_comprise`) / `rassembler_affaires` | `s17_plan` |

## 3. Morts annoncées par des indices

| Mort | Indice préalable |
|---|---|
| Ouvrir la porte (2 morts) | Secret de Nora : « il tient une hache ». Sacha : « personne ne m'appelle comme ça ». La légende : « il ne tue que ceux qui lui ouvrent ». |
| Disjoncteur, clés, armoire, boîte du guet ou leviers non trouvés à temps | Minuteur visible et Menace qui monte. Indice payant après 3 erreurs. La radio ratée ne tue pas : elle fait monter la Menace. |
| La glace du ruisseau | « La glace est grise et fine. » |
| Descendre lever la chaîne | « Il voulait que vous descendiez de voiture. » |
| Dormir tous ensemble | Le carnet : « Il attend toujours qu'on dorme. » Sacha, s'il a avoué : « Mon oncle ne dormait jamais, les nuits de brume. » Les pas qui se taisent. |
| Malo dans la forêt | « Sans vrais soins, il ne tiendra pas une longue course. » |
| Le pont de corde | La pancarte « Pont du ravin : FERMÉ, danger ». |
| Nora appât quand la Menace atteint 60 ou plus | Indice de risque de l'action : « S'il est déjà trop près (Menace à 60 ou plus)… », et la jauge sur la télé. |
| Le 4x4 qui recule | « Le chemin est boueux, gorgé d'eau » (mort si la Menace atteint 70 ou plus). |
| Retenir la porte sans confiance (`s23b_lache`) | Fin de `s06_noir` : « il faudra pouvoir compter les uns sur les autres ». Contexte de `s23_escalier` : « il faudra un groupe soudé ». |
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

## 4. Personnages, actions personnelles et parties de 2 à 6 joueurs

Il n'y a plus aucun choix de vote réservé (`onlyFor`). Ce qui ne concerne qu'un personnage est une **action personnelle** : proposée sur son téléphone pendant le vote du groupe, sans le bloquer. Chaque action porte un indice de risque. `announce: tv` pour un résultat dramatique (montré à tous), `private` pour un résultat utile que le joueur choisit de partager.

| Scène | Action (`id`) | Réservée à | Risque | Issues |
|---|---|---|---|---|
| `s02_soiree` | `fouiller_buffet` | tous | faible | privé : coupure de journal, `indices` +1 |
| `s02_soiree` | `photographier_lisiere` | détenteur de l'appareil photo (Jade) | moyen | privé : la silhouette masquée, `photo_silhouette`, `indices` +1, Menace +5 |
| `s03b_veillee` | `inspecter_trousse` | Camille | faible | privé : `trousse` et l'objet `trousse_garde` (ouvre « Utiliser la trousse du garde » en `s16_blessure`) |
| `s08_choix_piste` | `ecouter_porte` | tous | moyen | 50 % télé : il est derrière la porte, Menace +5 ; sinon privé : il passe par le lac, `indices` +1 |
| `s08_choix_piste` | `reveler_secret` | Sacha | faible | télé : l'aveu, `sacha_avoue`, `indices` +1, `confiance` +1 |
| `s14_guet` | `guetter_etage` | tous | moyen | 40 % télé : il lève la tête, Menace +10 ; sinon privé : ses traces |
| `s14_guet` | `ronde_fenetres` | Nora | moyen | 30 % télé : un masque derrière la vitre, Menace +10 ; sinon privé : la vitre fêlée, `guet`, Menace −5 |
| `s14_guet` | `clouer_volets` | Malo | moyen | 40 % télé : le bruit l'attire, Menace +10 ; sinon télé : volets renforcés, Menace −5 (les deux posent `volets_cloues`) |
| `s17_plan` | `tester_flamme` | détenteur du briquet (Théo) | moyen | 50 % télé : il a vu, Menace +5 ; sinon privé. Les deux posent `flamme_testee` |
| `s19_ravin` | `servir_appat` | Nora | élevé | Menace ≥ 60 : télé, **Nora meurt** ; sinon télé : elle l'entraîne au loin. `nora_appat`, Menace −10 |
| `s23_escalier` | `tirer_fusee` | détenteur du pistolet | élevé | 50 % télé : il fuit, Menace −15 ; sinon télé : **blessure** du tireur, Menace +10 |
| `s23_escalier` | `lance_flammes` | détenteur du briquet (Théo) | élevé | Réussite assurée si `flamme_testee`, sinon 50 % : `veilleur_blesse`, Menace −20 ; échec : **blessure**, Menace +10 |
| `s27_appat` | `appeler_oncle` | Sacha | moyen | télé : « Sacha… », `indices` +1, Menace +5 |

| Personnage | Actions et décisions | Indices privés et secrets |
|---|---|---|
| Camille | Trousse du garde ; décide seule des soins de Malo (60 s) | Étiquette du disjoncteur, ordre du coucher de soleil, symboles des leviers ; reçoit le carnet au grenier |
| Malo | Clouer les volets ; décide seul au volant du 4x4 (30 s) | Horloge arrêtée, secret du corps-à-corps ; reçoit la carte routière au garage |
| Jade | Photo au flash (avec l'appareil) | Calendrier, dos de la photo punaisée, emploi du temps de l'oncle |
| Sacha | Révéler le secret, appeler son oncle ; visé par la conversation de `s06_noir` | Secret de famille, souvenir des marais, dos de la photo d'Anselme (objet de départ) |
| Nora | Ronde des fenêtres, sprint pour servir d'appât | Hache vue par la fenêtre, marches du perron, barques, caps sur 4 chiffres |
| Théo | Tester puis utiliser le lance-flammes (avec le briquet) | Râteau sous la neige, 7 pins, encoches, boussole |

Ce qui se passe quand un personnage n'est pas joué ou est mort :
- Ses actions personnelles ne sont proposées à personne. Une action liée à un objet (`requiresItem`) suit l'objet : si Jade ou Théo n'est pas joué, son objet part chez un joueur au hasard, qui peut faire l'action.
- Ses décisions solitaires passent au vote du groupe (`soloFallback: group`).
- Ses indices indispensables partent chez un autre joueur vivant (`randomPlayer`). Tous ces textes commencent par « À lire à voix haute » et sont écrits à la troisième personne, pour que n'importe quel joueur puisse les lire.
- Aucun indice d'énigme n'est perdu : le validateur refuse `none` sur un indice privé. Seul le secret de famille de Sacha (`none`) disparaît si Sacha n'est pas joué.
- Toutes ses répliques sont conditionnées à `alive`. Les tests vérifient qu'aucun mort ne parle. « Exiger que Sacha dise ce qu'il sait » n'est proposé que si Sacha est vivant.
- Chaque énigme garde assez d'indices à l'écran et de repli pour rester soluble à 2 joueurs.

## 5. Durée

L'aventure annonce 45 à 60 minutes (`durationMinutes`). Une seule mesure sert au validateur et aux parties simulées (`adventures/src/duration.js`) :

- le temps minuté par le serveur : narration, révélation des votes (6 s), morts (6 s), énigme non résolue ;
- la réflexion : **90 s par vote** et **150 s par énigme résolue**, sans dépasser le minuteur (un vote d'urgence compte 30 s).

Ces deux valeurs de réflexion sont des **hypothèses** (milieux de « 1 à 2 min » et « 2 à 3 min »). Aucune partie réelle n'a été chronométrée.

`estimatedSeconds` est le résultat de cette mesure pour chaque scène, arrondi à 5 s (une ligne conditionnelle compte pour moitié). Après une modification de texte ou de minuteur, `adventures/test/nuit-a-malbrume.test.js` indique les scènes à recaler.

Contrôle statique (règle `duree`, somme des `estimatedSeconds`) :

| Mesure | Valeur | Limite |
|---|---|---|
| Premier danger (cabanon ou vitre) | 165 s (s01 + s02) | 360 s au plus |
| Chemin le plus court vers une fin non tragique | 2 705 s, soit 45 min 05 s | 45 min au moins |
| Chemin le plus long | 3 345 s, soit 55 min 45 s | 60 min au plus |

Parties simulées (`packages/client-tv/test/recette.test.js`, lignes `[durée]`). Le test échoue si une fin sort de 45 à 60 min ou si les deux mesures s'écartent de plus de 2 min.

| Fin jouée | Votes | Énigmes | Durée simulée | Somme des `estimatedSeconds` |
|---|---|---|---|---|
| `massacre` | 21 | 4 | 56,4 min | 54,8 min |
| `dernier-temoin` | 16 | 3 | 46,3 min | 45,3 min |
| `visage-sous-le-masque` | 18 | 4 | 52,6 min | 51,3 min |
| `route-de-brume` | 18 | 3 | 48,3 min | 47,5 min |
| `aube-ensemble` | 18 | 3 | 49,7 min | 48,3 min |
| `veilleur-pris` | 17 | 4 | 49,2 min | 49,2 min |
| `aube-grise` | 17 | 3 | 48,4 min | 46,8 min |

Limites : ces durées valent pour les 7 parcours ci-dessus. Un groupe dont tous les joueurs meurent tôt (par exemple 2 joueurs qui ouvrent la porte) termine bien avant 45 min. Un groupe qui vote vite, ou un hôte qui passe la narration, finit aussi plus tôt.

## 6. Menace

Elle commence à **10**. Une mauvaise réponse ajoute +10 et l'indice payant +15. Les paliers sont les suivants :
- **40** : des pas autour du chalet ;
- **70** : « Il est tout près », avec le drapeau `veilleur_proche` qui ajoute une réplique au plan ;
- **100** : le Veilleur tue un personnage au hasard, puis la Menace redescend à 60.

Les bons choix la font baisser : barricader, chercher la lumière en silence, réussir une énigme, monter la garde, la fusée, le lance-flammes, crier le nom d'Anselme, enfermer le Veilleur.

Musique de Menace (`sound.menaceMusic`) : 0 `mus_calme`, 40 `mus_tension`, 70 `mus_danger`, 90 `mus_poursuite`. Certaines scènes imposent leur musique (voir §7).

## 7. Images et sons de chaque scène

Chemins relatifs à `assets/` : décor `images/nuit-a-malbrume/scenes/<clé>.jpg` (16:9), portrait `images/nuit-a-malbrume/portraits/<id>.jpg`, objet `images/nuit-a-malbrume/items/<id>.png`. Une même clé de décor sert à plusieurs scènes. Les effets système (cadenas, mort, révélation du vote) sont joués par la télé elle-même et ne s'écrivent pas dans l'aventure.

| Scène | Décor (`image`) | Ambiance | Musique imposée | Effet d'entrée | Effets dans le texte |
|---|---|---|---|---|---|
| `s01_arrivee` | `chemin_chalet` | `amb_voiture` | `mus_calme` | | radio, branche qui casse |
| `s02_soiree` | `salon_cheminee` | `amb_cheminee` | | | porte qui grince |
| `s03_cabanon` | `cabanon` | `amb_foret_nuit` | | `sfx_porte_grince` | lame |
| `s03c_vitre` | `fenetre_givre` | `amb_vent` | | | coups, pas dehors |
| `s03b_veillee` | `salon_cheminee` | `amb_cheminee` | | | |
| `s04_coupure` | `porte_entree` | `amb_chalet` | | | coups à la porte |
| `s05_porte` | `porte_entree` | `amb_chalet` | `mus_tension` | | coups, lame, cri, pas dehors |
| `s06_noir` | `salon_noir` | `amb_chalet` | | `sfx_coeur` | pas dehors, parquet |
| `s07_compteur` | `boitier_electrique` | `amb_chalet` | | | clé, porte qui grince, cri |
| `s08_choix_piste` | `couloir_lumiere` | `amb_chalet` | | | parquet, respiration |
| `s09_grenier` | `grenier_radio` | `amb_vent` | | `sfx_porte_grince` | radio |
| `s10_radio` | `grenier_radio` | `amb_vent` | | | radio, respiration |
| `s12_garage` | `garage_4x4` | `amb_vent` | | | |
| `s13_cles` | `garage_4x4` | `amb_vent` | | | clé, moteur, cri |
| `s11_dehors` | `porte_derriere` | `amb_foret_nuit` | | | loup, pas dehors |
| `s11a_remise` | `remise_bateaux` | `amb_lac` | | `sfx_porte_grince` | |
| `s11b_barques` | `armoire_remise` | `amb_lac` | | | clé, cri |
| `s11c_lisiere` | `lisiere_masques` | `amb_foret_nuit` | | | branche |
| `s11d_cache` | `poste_de_guet` | `amb_foret_nuit` | | | clé, porte qui claque |
| `s14_guet` | `salon_cheminee` | `amb_cheminee` | | | cœur, pas dehors |
| `s14b_sommeil` | `salon_braises` | `amb_vent` | | `sfx_porte_claque` | |
| `s15_assaut` | `salon_vitre_brisee` | `amb_vent` | `mus_danger` | | vitre brisée |
| `s16_blessure` | `cuisine_soins` | `amb_chalet` | | | pas dehors |
| `s17_plan` | `cuisine_plan` | `amb_chalet` | | | pas dehors |
| `s18_foret` | `foret_brume` | `amb_foret_nuit` | `mus_poursuite` | `sfx_porte_claque` | branche |
| `s18b_malo` | `neige_sang` | `amb_foret_nuit` | | `sfx_chute` | |
| `s18c_sentier` | `ruisseau_gele` | `amb_foret_nuit` | `mus_poursuite` | | pas dehors, chute |
| `s19_ravin` | `ravin_pont` | `amb_vent` | `mus_poursuite` | | pas dehors, chute, cri |
| `s21_route` | `route_aube` | `amb_vent` | `mus_calme` | | |
| `s20_voiture` | `garage_phares` | `amb_voiture` | `mus_poursuite` | | moteur, chute |
| `s20c_enlise` | `chemin_boue` | `amb_voiture` | | `sfx_verre_brise` | moteur |
| `s20b_route` | `route_4x4` | `amb_voiture` | `mus_tension` | | |
| `s20d_barriere` | `barriere_foret` | `amb_voiture` | | | branche, vitre brisée, lame |
| `s20e_village` | `vallee_village` | `amb_voiture` | `mus_calme` | | |
| `s22_siege` | `etage_barricade` | `amb_chalet` | | | |
| `s22b_heures` | `etage_lampe` | `amb_chalet` | | | parquet |
| `s23_escalier` | `porte_chambre` | `amb_chalet` | `mus_danger` | | lame, coups, chute, porte qui claque, cri |
| `s23b_lache` | `porte_chambre` | `amb_chalet` | | `sfx_cri` | lame |
| `s24_aube_siege` | `aube_chalet` | `amb_vent` | `mus_calme` | | |
| `s25_piege` | `trappe_cave` | `amb_cave` | | | |
| `s26_trappe` | `leviers_cave` | `amb_cave` | | | clé, parquet |
| `s27_appat` | `cuisine_appat` | `amb_chalet` | | | coups |
| `s29_cave` | `escalier_cave` | `amb_cave` | `mus_danger` | | parquet, porte qui claque, cri, lame |
| `s28_corps_a_corps` | `salon_veilleur` | `amb_chalet` | `mus_poursuite` | | pas dehors, parquet |
| `s30_masque` | `trappe_fermee` | `amb_cave` | | | coups |
| `s31_aube_piege` | `aube_chalet` | `amb_cave` | `mus_calme` | | |
| `s32_verite` | `trappe_fermee` | `amb_cave` | `mus_fin_mystere` | | respiration |
| `s03d_retour` | `salon_cheminee` | `amb_cheminee` | | | |
| `s07b_photos` | `couloir_lumiere` | `amb_chalet` | | | parquet |
| `s10b_theories` | `salon_noir` | `amb_chalet` | | | loup |
| `s13b_retour` | `porte_derriere` | `amb_chalet` | | `sfx_porte_claque` | |
| `s14c_veille` | `salon_braises` | `amb_cheminee` | | | |
| `s16b_souffle` | `salon_vitre_brisee` | `amb_vent` | | | vitre brisée, lame |

Fins : décor `fin-<id>` (`fin-massacre`, `fin-dernier-temoin`, `fin-visage-sous-le-masque`, `fin-route-de-brume`, `fin-aube-ensemble`, `fin-veilleur-pris`, `fin-aube-grise`) ; musique selon le ton (`mus_fin_tragique`, `mus_fin_mystere`, `mus_fin_amere`, `mus_fin_victoire`).

**Décors à produire (39) :** `chemin_chalet`, `salon_cheminee`, `cabanon`, `fenetre_givre`, `porte_entree`, `salon_noir`, `boitier_electrique`, `couloir_lumiere`, `grenier_radio`, `garage_4x4`, `porte_derriere`, `remise_bateaux`, `armoire_remise`, `lisiere_masques`, `poste_de_guet`, `salon_braises`, `salon_vitre_brisee`, `cuisine_soins`, `cuisine_plan`, `foret_brume`, `neige_sang`, `ruisseau_gele`, `ravin_pont`, `route_aube`, `garage_phares`, `chemin_boue`, `route_4x4`, `barriere_foret`, `vallee_village`, `etage_barricade`, `etage_lampe`, `porte_chambre`, `aube_chalet`, `trappe_cave`, `leviers_cave`, `cuisine_appat`, `escalier_cave`, `salon_veilleur`, `trappe_fermee`, plus les 7 décors de fin.

**Portraits (6) :** `camille`, `malo`, `jade`, `sacha`, `nora`, `theo`.

**Objets (9) :** `photo_anselme`, `appareil_photo`, `briquet_laque`, `fusee_detresse`, `trousse_garde`, `carnet_anselme`, `carte_routiere`, `corde`, `pistolet_fusee`.
