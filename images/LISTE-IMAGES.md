# Liste des images de « Nuit à Malbrume » (prompts Anifusion)

Ce document liste toutes les images de l'aventure `nuit-a-malbrume` : décors de scène, décors de fin, portraits et objets. Chaque nom de fichier est **identique** à l'identifiant ou à la clé déclarée dans `adventures/catalog/nuit-a-malbrume.json`. Les prompts sont en anglais, pour Anifusion.

Les fichiers se déposent dans `assets/images/nuit-a-malbrume/` (voir la section 6). Le dossier `images/` de ce document n'est qu'un emplacement de documentation : il ne doit pas servir de dossier de dépôt.

---

## 1. Décompte

| Catégorie | Source dans le JSON | Nombre de fichiers |
|---|---|---|
| Décors de scène (16:9) | `scenes.<id>.image` (39 clés distinctes pour 53 scènes) | **39** |
| Décors de fin (16:9) | `endings[].image` (7 fins) | **7** |
| Portraits (1:1) | `characters[].id` (6 personnages) | **6** |
| Objets (1:1) | `items[].image` (9 objets) | **9** |
| **Total** | | **61** |

Notes sur le décompte :

- Le JSON compte **53 scènes**. Chaque scène figure une fois dans la table de la section 3. Les 6 conversations ajoutées par T-43 réutilisent des décors existants : aucune image de plus.
- Plusieurs scènes partagent un même décor (par exemple `salon_cheminee` pour `s02_soiree`, `s03b_veillee` et `s14_guet`). On produit donc **un seul fichier par clé**, pas un fichier par scène.
- Les 9 objets sont listés, y compris les 3 sans `examineText` (`fusee_detresse`, `corde`, `pistolet_fusee`) : ils s'affichent dans l'inventaire, donc ils ont besoin d'une icône.
- Les couvertures (`cover.jpg`) ne sont pas dans ce lot.

---

## 2. Préambule de style et consignes communes

Le préambule et les consignes négatives sont repris **mot pour mot** dans chaque prompt de la section 4.

**Préambule de style (`PREAMBLE`) :**

> Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory.

**Consignes négatives (`NEGATIVE`) :**

> No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.

**Règle de composition des prompts :** `PREAMBLE` + sujet de l'image + `NEGATIVE`.

**Règle des décors :** aucun personnage humain n'apparaît dans les décors. Cela évite les incohérences avec les portraits et laisse le suspense au texte de la télé. Les horloges et les cadrans sont illisibles, car leurs détails sont des indices d'énigme qui doivent rester dans le texte.

---

## 3. Correspondance scène → fichier (les 53 scènes, une fois chacune)

| Scène (`scenes.<id>`) | Fichier de décor | Dossier |
|---|---|---|
| s01_arrivee | `chemin_chalet.jpg` | `assets/images/nuit-a-malbrume/scenes/` |
| s02_soiree | `salon_cheminee.jpg` | idem |
| s03_cabanon | `cabanon.jpg` | idem |
| s03c_vitre | `fenetre_givre.jpg` | idem |
| s03b_veillee | `salon_cheminee.jpg` | idem |
| s04_coupure | `porte_entree.jpg` | idem |
| s05_porte | `porte_entree.jpg` | idem |
| s06_noir | `salon_noir.jpg` | idem |
| s07_compteur | `boitier_electrique.jpg` | idem |
| s08_choix_piste | `couloir_lumiere.jpg` | idem |
| s09_grenier | `grenier_radio.jpg` | idem |
| s10_radio | `grenier_radio.jpg` | idem |
| s12_garage | `garage_4x4.jpg` | idem |
| s13_cles | `garage_4x4.jpg` | idem |
| s11_dehors | `porte_derriere.jpg` | idem |
| s11a_remise | `remise_bateaux.jpg` | idem |
| s11b_barques | `armoire_remise.jpg` | idem |
| s11c_lisiere | `lisiere_masques.jpg` | idem |
| s11d_cache | `poste_de_guet.jpg` | idem |
| s14_guet | `salon_cheminee.jpg` | idem |
| s14b_sommeil | `salon_braises.jpg` | idem |
| s15_assaut | `salon_vitre_brisee.jpg` | idem |
| s16_blessure | `cuisine_soins.jpg` | idem |
| s17_plan | `cuisine_plan.jpg` | idem |
| s18_foret | `foret_brume.jpg` | idem |
| s18b_malo | `neige_sang.jpg` | idem |
| s18c_sentier | `ruisseau_gele.jpg` | idem |
| s19_ravin | `ravin_pont.jpg` | idem |
| s21_route | `route_aube.jpg` | idem |
| s20_voiture | `garage_phares.jpg` | idem |
| s20c_enlise | `chemin_boue.jpg` | idem |
| s20b_route | `route_4x4.jpg` | idem |
| s20d_barriere | `barriere_foret.jpg` | idem |
| s20e_village | `vallee_village.jpg` | idem |
| s22_siege | `etage_barricade.jpg` | idem |
| s22b_heures | `etage_lampe.jpg` | idem |
| s23_escalier | `porte_chambre.jpg` | idem |
| s23b_lache | `porte_chambre.jpg` | idem |
| s24_aube_siege | `aube_chalet.jpg` | idem |
| s25_piege | `trappe_cave.jpg` | idem |
| s26_trappe | `leviers_cave.jpg` | idem |
| s27_appat | `cuisine_appat.jpg` | idem |
| s29_cave | `escalier_cave.jpg` | idem |
| s28_corps_a_corps | `salon_veilleur.jpg` | idem |
| s30_masque | `trappe_fermee.jpg` | idem |
| s31_aube_piege | `aube_chalet.jpg` | idem |
| s32_verite | `trappe_fermee.jpg` | idem |
| s03d_retour | `salon_cheminee.jpg` | idem |
| s07b_photos | `couloir_lumiere.jpg` | idem |
| s10b_theories | `salon_noir.jpg` | idem |
| s13b_retour | `porte_derriere.jpg` | idem |
| s14c_veille | `salon_braises.jpg` | idem |
| s16b_souffle | `salon_vitre_brisee.jpg` | idem |

Les 7 fins (`endings[].id`) ont chacune un décor, listé en section 4.2 : `fin-massacre.jpg`, `fin-dernier-temoin.jpg`, `fin-visage-sous-le-masque.jpg`, `fin-route-de-brume.jpg`, `fin-aube-ensemble.jpg`, `fin-veilleur-pris.jpg`, `fin-aube-grise.jpg`.

---

## 4. Fiches et prompts

### 4.1 Décors de scène (39 fichiers, 16:9)

Format commun : JPEG, 16:9, 1920 × 1080, 400 Ko au plus. Dossier : `assets/images/nuit-a-malbrume/scenes/`.

#### `chemin_chalet.jpg`  (s01_arrivee)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A dirt track through a dense pine forest at dusk, an old car's headlights cutting through rolling fog, a wooden log chalet with a dark sloped roof at the end of the path, a few windows lit in amber. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `salon_cheminee.jpg`  (s02_soiree, s03b_veillee, s14_guet)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Inside a rustic mountain chalet living room at night, a stone fireplace with a dying fire and glowing embers, a low wooden table with empty glasses and a bottle, sagging old armchairs, heavy curtains, faint shadows on the walls, warm amber light fading into darkness at the edges. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `cabanon.jpg`  (s03_cabanon)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A ramshackle wooden storage shed at the edge of a dark forest, its door hanging off one hinge, fresh wood chips scattered on the snow, a half-carved wooden mask on a workbench seen through the open doorway, a hatchet lodged in the doorframe. Night, pale fog, the trees fading into black. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fenetre_givre.jpg`  (s03c_vitre)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Interior view of a dark chalet living room facing a large window covered in spreading frost crystals, a bare tree and fog outside, faint footprints in the snow below the glass, cold blue light. Wide 16:9 composition. No people, no hands. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `porte_entree.jpg`  (s04_coupure, s05_porte)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The front door of a wooden chalet at night, a heavy door with an iron latch, a porch with a snow-dusted step, an unlit lantern hanging beside the door, thick fog pressing against the glass panel, the whole house dark after a power cut, cold grey-blue moonlight. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `salon_noir.jpg`  (s06_noir)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A pitch-black chalet living room lit only by the faint flare of a lighter held low, the outlines of sofas and a wooden table barely visible, a drawn curtain, a sense of suspicion and dread. Very low key, mostly black. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `boitier_electrique.jpg`  (s07_compteur)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A narrow dark chalet corridor, an old grey metal electrical fuse box on the wall with a heavy padlock, an old wooden wall clock above it whose face is too dark to read, a yellowed wall calendar, a torch beam on the floor. Tense, eerie. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `couloir_lumiere.jpg`  (s08_choix_piste)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A long wooden hallway in a chalet at night, the lights just restored and flickering warm and harsh down the corridor, a folding attic ladder under a trapdoor in the ceiling, and at the far end an open door onto a garage where an old 4x4 stands in silhouette. No people. Wide 16:9 composition. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `grenier_radio.jpg`  (s09_grenier, s10_radio)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. An attic with sloped wooden beams, dust in the air, an old military radio on a table under a half-pulled tarp, a worn leather notebook beside it, a small round skylight showing grey fog, a single pale shaft of light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `garage_4x4.jpg`  (s12_garage, s13_cles)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. An old wooden-and-concrete garage at night, a vintage 4x4 under a dusty tarp, a grimy workbench, a dented metal box with a letter padlock on a shelf, long fresh hatchet gouges across the inside of the garage door, one work lamp. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `porte_derriere.jpg`  (s11_dehors)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The back door of a chalet opening onto a snowy clearing at night, a path forking into the dark pine forest: to the left a track sloping down toward a black lake and a wooden boathouse, to the right a tall wooden lookout post on stilts at the forest edge. Fog and frost. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `remise_bateaux.jpg`  (s11a_remise)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A wooden boathouse at the edge of a black lake at night, a small wooden jetty, a dark rowboat floating at the pontoon, a slightly open door, faint mist over still black water, cold blue moonlight. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `armoire_remise.jpg`  (s11b_barques)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Inside a dim boathouse, a tall old wooden cabinet with a padlock at its base, a carved pattern on its door, four small upturned boats hanging along the wall in faded paint, seen from a distance with no readable detail, water dripping, one lantern. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `lisiere_masques.jpg`  (s11c_lisiere)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The edge of a dense pine forest covered in white frost, dozens of carved wooden masks hanging from the branches like grim ornaments, some very old and cracked, a rickety lookout post on stilts in the distance, a metal box chained to a tree trunk. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `poste_de_guet.jpg`  (s11d_cache)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A wooden lookout post on stilts at the forest edge at night, a ladder leading up to a trapdoor hatch in the platform, a metal box chained to the foot of the post with a padlock, an old forest map nailed under the shelter roof with illegible details, a compass screwed to the wood, frost on everything, one faint lamp. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `salon_braises.jpg`  (s14b_sommeil)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet living room at night seen from floor level, the fireplace embers almost dead, two blankets rumpled on the floor, a faint trail of melted snow across the wooden boards leading toward a back door that hangs slightly open. Dim red-amber light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `salon_vitre_brisee.jpg`  (s15_assaut)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet living room with a window shattered inward, glass shards across the floorboards, wooden shutters with planks nailed across them straining, snow and fog flowing through the broken pane, overturned furniture, cold blue light. Wide 16:9 composition. No people, no blood. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `cuisine_soins.jpg`  (s16_blessure)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A rustic chalet kitchen at night, a wooden table with an open first-aid kit, rolls of white gauze, a spool of thread and a needle, a kettle on an old stove, one warm lamp lighting the table while the rest of the kitchen sinks into shadow. Wide 16:9 composition. No people, no blood. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `cuisine_plan.jpg`  (s17_plan)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet kitchen at night, a paper map of the forest spread on the table and held down by mugs, a compass and a car key on top, a pencil mark on the map with illegible detail, a trapdoor set into the kitchen floor, fog pressing against the window, dim amber light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `foret_brume.jpg`  (s18_foret)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A dense dark forest of tall pines in thick white fog, paths barely visible, a rotten wooden sign tilted on a tree with illegible lettering, snow between the trunks, a sense of being watched. Grey-blue palette. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `neige_sang.jpg`  (s18b_malo)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A snowy forest path at night, a trail of small dark red traces in the snow winding between the trees, a torn strip of cloth caught on a low branch, soft fog. Dark, restrained and tragic. Wide 16:9 composition. No people, no body. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `ruisseau_gele.jpg`  (s18c_sentier)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A narrow frozen stream in a dark forest at night, thin grey ice over dark water still flowing underneath, an old wooden trail marker post on the bank with a faded arrow pointing upstream, fog and frost. Cold blue light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `ravin_pont.jpg`  (s19_ravin)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A deep ravine at night with a dark torrent far below, an old rope suspension bridge with weathered wooden planks spanning the void, a narrow muddy path clinging to the cliff edge, dense fog. Dramatic and precarious. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `route_aube.jpg`  (s21_route)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A paved mountain road emerging from the fog at first light, blue emergency lights flickering faintly in the mist far ahead, dark forest on both sides, a grey-blue dawn sky. Hopeful but uneasy. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `garage_phares.jpg`  (s20_voiture)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The open door of a dark wooden garage at night, the headlights of an old 4x4 blazing forward through fog, a wooden mask lying on the concrete in the glare of the headlights, the rest of the garage in shadow. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `chemin_boue.jpg`  (s20c_enlise)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A muddy forest track at night, a dark 4x4 sunk deep into mud and water, wheels spinning, mud splashed up the dark body, fog hanging over the bog, tree trunks around. Bleak and heavy. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `route_4x4.jpg`  (s20b_route)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Interior view of a 4x4 on a winding forest road at night, the dashboard glowing blue and amber, fog in the headlight beams, the rear-view mirror reflecting only darkness, a misty road ahead. Empty seats. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `barriere_foret.jpg`  (s20d_barriere)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A forest road at night blocked by a wooden barrier gate fastened with a new shiny metal chain, headlights lighting the barrier, ferns in the ditches on both sides, fog. Ominous calm. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `vallee_village.jpg`  (s20e_village)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A misty valley at dawn with a small village below, a few warm orange street lamps glowing through the thinning fog, dark pines on the hillside, a pale grey-pink sky. Hopeful and quiet. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `etage_barricade.jpg`  (s22_siege)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Upstairs in a wooden chalet at night, furniture piled against a bedroom door (a wardrobe, a chest, a bed frame), a small frosted window, sleeping bags on the floorboards, dim lantern light. Claustrophobic. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `etage_lampe.jpg`  (s22b_heures)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A hallway at the top of a wooden chalet staircase at night, a storm lantern on a dresser glowing warmly, its light spilling under a barricaded door, the dark stairwell falling away below. Tense. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `porte_chambre.jpg`  (s23_escalier, s23b_lache)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A wooden bedroom door at night, deep hatchet cuts splitting the planks, a crack of pale light through the gap, a torn door frame, the dark hallway pressing around it. No people, no blood. Wide 16:9 composition. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `aube_chalet.jpg`  (s24_aube_siege, s31_aube_piege)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The exterior of a wooden chalet at dawn in a forest clearing, the fog slowly lifting, a pale pink and grey sky, light snow on the roof, a few birds silhouetted at the top of the frame. A sense of relief tinged with unease. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `trappe_cave.jpg`  (s25_piege)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet kitchen floor with a heavy wooden cellar trapdoor, a thick iron bolt, and three plain cast-iron levers rising from the boards, a dim dusty light, a dark cellar opening below. No people. Wide 16:9 composition. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `leviers_cave.jpg`  (s26_trappe)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Close view of three cast-iron levers rising from a wooden trapdoor, one lever painted red, one green, one black, with no engraving or symbol on them, warm lamplight and deep shadow. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `cuisine_appat.jpg`  (s27_appat)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet kitchen at night, a cellar trapdoor lying open in the floor beside a wooden counter, pots and a ladle left on the counter as bait, a tall candle, cold lamp light, the darkness of the cellar below. No people. Wide 16:9 composition. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `escalier_cave.jpg`  (s29_cave)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A steep wooden cellar staircase descending into darkness below a chalet kitchen trapdoor, damp stone walls, a single lantern at the top, the bottom lost in black. Oppressive. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `salon_veilleur.jpg`  (s28_corps_a_corps)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A chalet living room in disarray at night, a broken chair, an overturned low table, a back door visible at the right edge of the frame in faint light, a narrow staircase at the far end, fog at the window. Chaotic and tense. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `trappe_fermee.jpg`  (s30_masque, s32_verite)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A heavy closed wooden cellar trapdoor in a chalet kitchen floor, bolted shut with a thick iron bar, scratches on the wood, a single lantern on the floorboards throwing light across the planks. Silent and heavy. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

### 4.2 Décors de fin (7 fichiers, 16:9)

Format commun : JPEG, 16:9, 1920 × 1080, 400 Ko au plus. Dossier : `assets/images/nuit-a-malbrume/scenes/`.

#### `fin-massacre.jpg`  (fin « massacre », ton tragique)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Dawn over an abandoned wooden chalet in a sea of white fog, its door left open, a pale sun rising behind dark pines, a desaturated and empty mood. Tragic. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-dernier-temoin.jpg`  (fin « dernier témoin », ton tragique)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A long empty forest road at dawn through thin fog, one grey car far away, and a warm lamp left burning in a window of a small house at the edge of a village. Haunted and quiet. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-visage-sous-le-masque.jpg`  (fin « visage sous le masque », ton mystère)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Inside a cellar at dawn, an open trapdoor, a stone wall pulled aside to reveal a dark tunnel, a carved wooden mask placed carefully on the last step, a faint violet glow, a palette sliding from dark violet (#1a1024) to black. Mysterious. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-route-de-brume.jpg`  (fin « route de brume », ton amer)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A winding forest road at night in thick fog, the red tail lights of a 4x4 disappearing into the mist, a distant warm glow of a village, bitter grey tones. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-aube-ensemble.jpg`  (fin « aube, tous ensemble », ton victoire)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. The chalet porch at dawn, the fog lifting, a pale blue-grey light, warm light spilling from the open front door, the chalet intact, birds crossing a clearing sky. Victory, subdued and hopeful. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-veilleur-pris.jpg`  (fin « le Veilleur pris au piège », ton victoire)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A cellar trapdoor propped open at dawn, grey daylight falling down the stairs, a heavy iron chain and padlock hanging from the hatch, a carved wooden mask on the floor. Victory in cold light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fin-aube-grise.jpg`  (fin « l'aube grise », ton amer)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A grey, cold dawn over the forest of Malbrume, a flat pale sky, bare frost-covered trees, a few folded survival blankets on a snowy bench at a roadside. Bitter and quiet. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

### 4.3 Portraits (6 fichiers, 1:1)

Format commun : JPEG, 1:1, 512 × 512, visage centré, affiché en cercle. Dossier : `assets/images/nuit-a-malbrume/portraits/`.

**Descriptions physiques fixes.** Chaque portrait reprend exactement la description de son personnage. Pour garder le même visage d'un portrait à l'autre, on recommande de réutiliser une image de référence du personnage dans Anifusion, si l'outil le permet.

| Fichier | Personnage | Description physique fixe | Couleur du personnage |
|---|---|---|---|
| `camille.jpg` | Camille, infirmière de nuit | A woman in her mid-thirties, shoulder-length straight chestnut hair tied back, thin rectangular glasses, calm steady gaze, dark navy coat with a pale sky-blue scarf | #4FC3F7 |
| `malo.jpg` | Malo, mécanicien | A man in his early thirties, short dark brown hair, light stubble, broad build, a worn ochre-orange work jacket over a dark shirt, a small scar above the left eyebrow | #FFB74D |
| `jade.jpg` | Jade, photographe | A woman in her late twenties, black chin-length bob with straight bangs, a lilac-purple knit beanie, a film camera strap across her chest | #BA68C8 |
| `sacha.jpg` | Sacha, hôte du week-end | A man in his early thirties, messy curly blond hair, light stubble, tired kind face, a sage-green knit sweater | #81C784 |
| `nora.jpg` | Nora, coureuse de trail | A woman in her mid-twenties, lean athletic build, copper-red hair in a tight ponytail, freckles, a coral-red running jacket zipped up | #E57373 |
| `theo.jpg` | Théo, le blagueur | A man in his late twenties, shoulder-length tousled brown hair, half-smile, playful eyes, a pale butter-yellow sweater under a dark jacket | #FFF176 |

#### `camille.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A woman in her mid-thirties, shoulder-length straight chestnut hair tied back, thin rectangular glasses, calm steady gaze, dark navy coat with a pale sky-blue scarf. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `malo.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A man in his early thirties, short dark brown hair, light stubble, broad build, a worn ochre-orange work jacket over a dark shirt, a small scar above the left eyebrow. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `jade.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A woman in her late twenties, black chin-length bob with straight bangs, a lilac-purple knit beanie, a film camera strap across her chest. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `sacha.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A man in his early thirties, messy curly blond hair, light stubble, tired kind face, a sage-green knit sweater. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `nora.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A woman in her mid-twenties, lean athletic build, copper-red hair in a tight ponytail, freckles, a coral-red running jacket zipped up. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `theo.jpg`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. Head-and-shoulders portrait, square 1:1 framing, face centered and clearly visible, soft dark background with fog, lit by a cool key light and a faint amber rim light. A man in his late twenties, shoulder-length tousled brown hair, half-smile, playful eyes, a pale butter-yellow sweater under a dark jacket. No other people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

### 4.4 Objets (9 fichiers, 1:1)

Format commun : PNG, 1:1, 512 × 512, fond transparent. Dossier : `assets/images/nuit-a-malbrume/items/`. Les prompts demandent un fond uni et sans ombre portée, pour faciliter le détourage si Anifusion ne rend pas de transparence.

#### `photo_anselme.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: an old black-and-white photograph print with a white border and worn edges, showing a forest ranger in a uniform jacket smiling on a wooden porch, a lake in soft light behind him, no sun visible. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `appareil_photo.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: an analogue film SLR camera with a black body and brass details, a small flash unit on top, a worn leather strap. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `briquet_laque.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single group of objects, centered, square 1:1 framing: a chrome storm lighter with its lid open and a small steady flame, placed beside a spray can of hairspray with a plain dark unlabelled body. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `fusee_detresse.png`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: an unopened hand flare, a glossy bright red cylinder with a cap at one end and a striker strip. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `trousse_garde.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: a green canvas first-aid pouch with a folded flap, partly open to show rolled white bandages, spools of thread, needles and folded sterile white compresses. Isolated on a plain flat dark background, no cast shadow. No legible label, no text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `carnet_anselme.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: a closed notebook with a worn brown leather cover, a cracked spine, water-stained edges and a leather tie strap. The cover has no visible writing. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `carte_routiere.png`  (examinable)
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: a folded paper road map of a mountain forest, partly unfolded, covered in pencil annotations and a heavy pencil circle, a torn corner, the lines of the roads and contour curves visible, all lettering illegible. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `corde.png`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: a neatly coiled thick climbing rope in orange-red, with a metal carabiner at one end. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

#### `pistolet_fusee.png`
```
Dark anime style, nocturnal thriller atmosphere, painted backgrounds with clean linework. Palette: deep night blacks (#07090C, #0E1217), cold fog greys and blue-greys (#AEB8C2, #6F7C88), frost blue accents (#7FB6D9), rare warm amber light (#F2A33A) from fire or lamps, blood red (#B3121B) only where the subject asks for it. Heavy fog, film grain, soft vignette, cinematic lighting, quiet and unsettling, never gory. A single object, centered, square 1:1 framing: an old orange flare pistol with a short barrel and a worn wooden grip, two flare cartridges held in a small holder on the grip. Isolated on a plain flat dark background, no cast shadow. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no explicit violence, no blood spatter close-up. No modern electronics.
```

---

## 5. Où déposer les fichiers

Créer ces dossiers sous la racine du dépôt, puis y déposer les fichiers aux noms exacts de la section 4 :

| Dossier | Contenu | Nombre |
|---|---|---|
| `assets/images/nuit-a-malbrume/scenes/` | 39 décors de scène + 7 décors de fin | 46 |
| `assets/images/nuit-a-malbrume/portraits/` | 6 portraits | 6 |
| `assets/images/nuit-a-malbrume/items/` | 9 objets | 9 |

Le dossier `assets/images/` existe déjà (il contient `.gitkeep`). Le serveur sert `assets/images/` sous `/images/` (voir `docs/architecture.md` §18).

---

## 6. Vérification

**a) Décompte.** Il doit y avoir **61 fichiers** au total : 46 dans `scenes/`, 6 dans `portraits/`, 9 dans `items/`. Pour lister les fichiers présents, depuis la racine du dépôt, lancer la commande `dir /b /s assets\images\nuit-a-malbrume`. Comparer la liste aux noms de la section 3 et de la section 4.

**b) Noms exacts.** Chaque nom doit être identique à la clé du JSON, sans changer la casse ni les tirets :
- `fin-massacre.jpg` avec tiret (la clé JSON est `fin-massacre`), et non `fin_massacre.jpg` ;
- `leviers_cave.jpg` avec underscore, comme dans `scenes.s26_trappe.image` ;
- les portraits s'écrivent `camille.jpg` … `theo.jpg`, d'après `characters[].portrait`.

**c) Prise en compte dans l'appli.** Démarrer le serveur, puis ouvrir dans le navigateur `/images/nuit-a-malbrume/scenes/chemin_chalet.jpg` (ou un autre fichier). L'image doit s'afficher. Une page HTML ou un code 404 signale un fichier absent ou mal nommé. Lorsqu'un fichier manque, la télé garde son repli (fond dégradé, pastille de couleur, icône générique) et le jeu continue.

**d) Format.** Décors : JPEG 16:9, 1920 × 1080, 400 Ko au plus. Portraits : JPEG 1:1, 512 × 512. Objets : PNG 1:1, 512 × 512, fond transparent.

---

## 7. Points de vigilance

- Les décors ne montrent aucun détail résolvant une énigme : horloge illisible, leviers sans symbole, barques sans encoches, carte sans nom de village lisible. Les indices restent dans le texte et sur les téléphones.
- Les prompts ne demandent aucun texte. Les lettres ou chiffres qui apparaissent dans une image générée sont à rejeter.
- Le Veilleur n'a pas de portrait : il n'est pas un personnage du JSON. Il n'apparaît dans aucun décor, seulement sous forme de masques et de traces.

---

## 8. « Les Loups de Malbrume » (jeu GameNight)

Images du jeu de rôles cachés `loups`. Les noms sont fixés par `packages/ui-commun/src/loups.js` (`roleImagePath`, `sceneImagePath`) ; le test `packages/client-tv/test/loups-tv.test.jsx` vérifie que chaque nom utilisé figure dans cette section. Dossier de dépôt : `assets/images/loups/`. Tant qu'un fichier manque, la télé et le téléphone affichent l'image de remplacement de `FallbackImage` (cadre neutre et libellé) : le jeu reste jouable sans aucune image.

Même `PREAMBLE` et même `NEGATIVE` que la section 2. Le village est un hameau de montagne dans la brume, sans lien avec le chalet de l'aventure.

### 8.1 Portraits de rôle (6 fichiers, 1:1, `assets/images/loups/roles/`)

Affichés sur le téléphone (carte secrète du rôle) et sur la télé (mort annoncée, écran de fin).

| Fichier | Rôle | Sujet du prompt |
|---|---|---|
| `loup.jpg` | Loup de Malbrume | A grey wolf's glowing amber eyes in thick fog, the shoulders of a cloaked villager merging into fur, night forest edge. |
| `villageois.jpg` | Villageois | A worn lantern on a wooden table by a frosted window, a simple wool cap beside it, warm amber light. |
| `voyante.jpg` | Voyante | A small brass lantern casting a cold blue beam through fog, an open hand holding it, stars faintly visible. |
| `sorciere.jpg` | Sorcière | Two glass vials on a shelf, one glowing soft green, one dark red, dried herbs hanging, candlelight. |
| `chasseur.jpg` | Chasseur | An old hunting rifle leaning on a log cabin wall, snowshoes and a fur hat, morning frost. |
| `cupidon.jpg` | Cupidon | A red thread tied between two wooden rings on a snowy fence post, soft dawn light. |

### 8.2 Décors de la télé (9 fichiers, 16:9, `assets/images/loups/scenes/`)

| Fichier | Phase | Sujet du prompt |
|---|---|---|
| `village.jpg` | prélude | A mountain hamlet of stone houses at dusk, chimneys smoking, fog rolling down from pine forests. |
| `nuit.jpg` | nuit | The same hamlet at deep night, shutters closed, a pale moon behind fog, faint wolf tracks in the snow. |
| `aube.jpg` | aube | Cold grey dawn over the hamlet square, a dropped lantern in the snow, crows on a roof. |
| `place.jpg` | débat, vote, verdict | The village square with a well and a wooden notice board, empty benches in a circle, overcast daylight. |
| `chasseur.jpg` | chasseur, tir | A snowy path at the forest edge, smoke drifting from a single shot, birds taking off from pines. |
| `fin-villageois.jpg` | fin, villageois vainqueurs | Sunrise breaking through the fog over the hamlet, doors open, warm light on the snow. |
| `fin-loups.jpg` | fin, loups vainqueurs | The hamlet swallowed by fog at night, every window dark, several pairs of amber eyes at the forest edge. |
| `fin-amoureux.jpg` | fin, amoureux vainqueurs | Two sets of footprints leaving the empty hamlet side by side on a snowy road at dawn. |
| `fin-personne.jpg` | fin, aucun survivant | Thick white fog over abandoned houses, a single extinguished lantern, utter silence. |

**Décompte :** 15 fichiers (6 portraits, 9 décors). Formats : portraits JPEG 512 × 512, décors JPEG 1920 × 1080 (400 Ko au plus).
