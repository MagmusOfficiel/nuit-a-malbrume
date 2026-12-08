# Liste des images de GameNight et de ses jeux (prompts Anifusion)

Ce document liste les images de la plateforme GameNight et de ses jeux : « Nuit à Malbrume » (aventure, sections 1 à 7), « Les Loups de Malbrume » (section 8), GameNight lui-même (section 9), « L'Imposteur » (section 10), « Tournée générale » (section 11) et « Meurtre au manoir » (section 12). Les prompts sont en anglais, pour Anifusion.

Chaque nom de fichier est **identique** à l'identifiant ou à la clé que lit le code : clé du JSON de l'aventure, identifiant de rôle, identifiant de suspect, d'arme ou de pièce. Les sections 1 à 8 reprennent les noms attendus par le code existant, sauf la carte du menu de Loups (`menu.jpg`), proposée. La section 9 (GameNight) reprend les noms lus par le projet Android et le manifest PWA. Elle propose aussi quatre fichiers que le code ne lit pas : le logo, la bannière 1280 × 720 (optionnelle), l'icône de fond `icon-background.png` et les icônes PWA PNG. Les sections 10 et 11 proposent des noms qu'aucun client ne lit encore. La section 12 reprend les noms lus par `packages/ui-commun/src/manoir.js`, sauf la carte du menu et le plan (voir le statut de chaque section). L'annexe A ci-dessous relève tous les noms d'images cités dans le code.

Les fichiers se déposent dans `assets/images/<jeu>/` (voir la section 6 pour l'aventure). Les images GameNight vont dans `packages/client-tv/branding/` et `assets/icons/` (voir la section 9). Le dossier `images/` de ce document n'est qu'un emplacement de documentation : il ne doit pas servir de dossier de dépôt.

## Annexe A. Noms attendus par le code

Relevé fait le 2026-12-09 dans `packages/client-tv`, `packages/client-phone`, `packages/ui-commun/src` (`loups.js`, `manoir.js`), `packages/engine/src`, `packages/games/*`, `assets/manifest.webmanifest`, le script `packages/client-tv/scripts/generate-assets.js` et le projet Android de `client-tv`. Les chemins sont relatifs à la racine du dépôt. Les tests et la documentation ne sont pas repris, sauf le test qui exige la bannière. Entre chevrons : une partie variable du nom.

### A.1 GameNight : icônes, bannière, écran de démarrage

| Nom de fichier | Dossier | Cité dans (fichier:ligne) |
|---|---|---|
| `gamenight.svg` | `assets/icons/` | `assets/manifest.webmanifest:13` ; `packages/client-tv/index.html:8` ; `packages/client-phone/index.html:13` et `:14` (apple-touch-icon) |
| `gamenight-maskable.svg` | `assets/icons/` | `assets/manifest.webmanifest:14` |
| `manifest.webmanifest` (manifest PWA, pas une image) | `assets/` | `packages/client-phone/index.html:12` |
| `banner.png` (fichier de remplacement) | `packages/client-tv/branding/` | `packages/client-tv/scripts/generate-assets.js:3` et `:177` |
| `icon.png` (fichier de remplacement) | `packages/client-tv/branding/` | `packages/client-tv/scripts/generate-assets.js:4` et `:180` |
| `icon-foreground.png` (fichier de remplacement) | `packages/client-tv/branding/` | `packages/client-tv/scripts/generate-assets.js:4` et `:181` |
| `banner.png` (bannière leanback) | `packages/client-tv/android/app/src/main/res/drawable-xhdpi/` | `packages/client-tv/scripts/generate-assets.js:183` ; `packages/client-tv/android/app/src/main/AndroidManifest.xml:10` (`@drawable/banner`) ; `packages/client-tv/test/android.test.js:20` et `:25` |
| `ic_launcher.png` | `…/res/mipmap-<densité>/` | `packages/client-tv/scripts/generate-assets.js:188` ; `packages/client-tv/android/app/src/main/AndroidManifest.xml:12` (`@mipmap/ic_launcher`) |
| `ic_launcher_round.png` | `…/res/mipmap-<densité>/` | `packages/client-tv/scripts/generate-assets.js:189` ; `packages/client-tv/android/app/src/main/AndroidManifest.xml:14` (`@mipmap/ic_launcher_round`) |
| `ic_launcher_foreground.png` | `…/res/mipmap-<densité>/` | `packages/client-tv/scripts/generate-assets.js:190` ; `…/res/mipmap-anydpi-v26/ic_launcher.xml:4` ; `…/res/mipmap-anydpi-v26/ic_launcher_round.xml:4` |
| `ic_launcher_background` (couleur `#07090C`, pas une image) | `…/res/values/ic_launcher_background.xml` | `packages/client-tv/scripts/generate-assets.js:193` et `:194` ; `…/res/mipmap-anydpi-v26/ic_launcher.xml:3` ; `…/res/mipmap-anydpi-v26/ic_launcher_round.xml:3` |
| `splash.png` (écran de démarrage) | `…/res/drawable/` et `…/res/drawable-<land\|port>-<densité>/` | `packages/client-tv/scripts/generate-assets.js:202` et `:206` ; `…/res/values/styles.xml:20` (`@drawable/splash`) |

Densités (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`) : `packages/client-tv/scripts/generate-assets.js:186`. Le préfixe `…/res/` désigne `packages/client-tv/android/app/src/main/res/`.

Aucun client ne lit de logo en image : le titre « GameNight » est du texte (`packages/client-tv/src/GameRoot.jsx:32`, `packages/client-phone/src/screens/Join.jsx:19`, classe `logo`).

### A.2 Aventures (moteur, télé, téléphone)

| Nom de fichier | Dossier | Cité dans (fichier:ligne) |
|---|---|---|
| `<clé>.jpg` : clé `scenes.<id>.image` du JSON, sinon identifiant de la scène | `assets/images/<aventure>/scenes/` | `packages/engine/src/sound.js:63` (règle de choix : `:69`, scène : `:74`) |
| `fin-<id>.jpg`, ou clé `endings[].image` du JSON | `assets/images/<aventure>/scenes/` | `packages/engine/src/sound.js:63` et `:78` |
| `<personnage>.jpg` (identifiant `characters[].id`, sauf si `characters[].portrait` donne un chemin) | `assets/images/<aventure>/portraits/` | `packages/client-tv/src/game/assets.js:19` et `:20` ; `packages/engine/src/adventure.js:146` |
| `<clé>.png` (clé `items[].image`) | `assets/images/<aventure>/items/` | `packages/client-tv/src/game/assets.js:24` ; `packages/client-phone/src/screens/Inventory.jsx:6` |
| couverture : chemin libre du champ `cover` du JSON | défini par le JSON | `packages/engine/src/adventure.js:134` |

Pour « Nuit à Malbrume », les noms concrets viennent de `adventures/catalog/nuit-a-malbrume.json` : voir les sections 3 et 4.

### A.3 « Les Loups de Malbrume »

| Nom de fichier | Dossier | Cité dans (fichier:ligne) |
|---|---|---|
| `<roleId>.jpg` : `loup`, `villageois`, `voyante`, `sorciere`, `chasseur`, `cupidon` (identifiants de `packages/games/loups/content/loups.json`) | `assets/images/loups/roles/` | `packages/ui-commun/src/loups.js:12` et `:50` |
| `village.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:59` et `:78` |
| `nuit.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:61` et `:78` |
| `aube.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:63` et `:78` |
| `place.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:67` et `:78` |
| `chasseur.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:70` et `:78` |
| `fin-villageois.jpg`, `fin-loups.jpg`, `fin-amoureux.jpg`, `fin-personne.jpg` | `assets/images/loups/scenes/` | `packages/ui-commun/src/loups.js:56` (`fin-<camp>`) et `:78` |

### A.4 « Meurtre au manoir »

| Nom de fichier | Dossier | Cité dans (fichier:ligne) |
|---|---|---|
| `<id>.jpg` (identifiant de suspect, d'arme ou de pièce) | `assets/images/manoir/suspects/`, `armes/`, `pieces/` | `packages/ui-commun/src/manoir.js:55` et `:60` |
| `manoir.jpg` | `assets/images/manoir/scenes/` | `packages/ui-commun/src/manoir.js:63` et `:69` |
| `fin-resolue.jpg`, `fin-impunie.jpg` | `assets/images/manoir/scenes/` | `packages/ui-commun/src/manoir.js:63` et `:68` |

### A.5 Modules sans nom d'image

`packages/games/*` (`aventure`, `imposteur`, `loups`, `manoir`, `tournee`) ne cite aucun nom de fichier image : les noms des Loups et du Manoir sont dans `packages/ui-commun/src/`. « L'Imposteur » et « Tournée générale » n'en citent aucun nulle part : les noms des sections 10 et 11 sont des propositions.

---

## Vue d'ensemble

| Ensemble | Section | Fichiers |
|---|---|---|
| « Nuit à Malbrume » (aventure) | 1 à 7 | 61 |
| « Les Loups de Malbrume » | 8 | 16 |
| GameNight (logo, icônes, bannières) : images à générer | 9 | 8 |
| « L'Imposteur » | 10 | 4 |
| « Tournée générale » | 11 | 4 |
| « Meurtre au manoir » | 12 | 26 |
| **Total** | | **119** |

Les 20 déclinaisons Android de la section 9.3 (mipmaps par densité) ne sont pas comptées : ce sont des exports des images 9.2, pas de nouvelles images à générer.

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

Identifiant du jeu : `loups`. Dossier de dépôt : `assets/images/loups/`. Tant qu'un fichier manque, la télé et le téléphone affichent l'image de remplacement de `FallbackImage` (cadre neutre et libellé) : le jeu reste jouable sans aucune image.

Statut : **noms lus par le code**, sauf la carte du menu. Les portraits et les fonds d'écran portent les noms que construit `packages/ui-commun/src/loups.js` : `roleImagePath` (`images/loups/roles/<roleId>.jpg`, un par rôle de `packages/games/loups/content/loups.json`, dans l'ordre du JSON) et `sceneImagePath` (`images/loups/scenes/<décor>.jpg`). `allImagePaths()` renvoie exactement les 15 chemins des sections 8.3 et 8.4. La carte du menu est une proposition : la carte `GameCard` du menu est en texte seul. Aucun test ne compare encore ces listes au code.

Les 16 fichiers se comptent ainsi : 1 carte du menu, 9 fonds d'écran, 6 portraits de rôle.

### 8.1 Ligne de style

Conte populaire sombre, dans l'univers de Malbrume mais sans lien avec le chalet de l'aventure : un hameau de montagne en pierre, perdu dans la brume et les sapins. Mêmes couleurs que l'interface du jeu : noir de nuit `#07090C` et `#0E1217`, gris de brume `#AEB8C2` et `#6F7C88`, bleu givre `#7FB6D9` (la nuit, la Voyante), ambre de lanterne `#F2A33A` (le village, les loups), rouge sang `#B3121B` en touche minuscule. Les portraits de rôle sont des **emblèmes** (objets, silhouettes), jamais des visages reconnaissables : un joueur ne doit pas se sentir désigné. Les portraits sont affichés dans un **cercle** (`.lg-portrait`, `border-radius: 50%`) : le sujet tient dans le disque central.

Consigne de style, au début de chaque prompt (`STYLE_LOUPS`) :
> Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory.

Consignes négatives, à la fin de chaque prompt (`NEGATIVE_LOUPS`) :
> No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.

### 8.2 Carte du menu (1 fichier)

#### `menu.jpg`
- Dossier : `assets/images/loups/` · JPEG, 16:9, 960 × 540, 250 Ko au plus · nom proposé (aucun client ne le lit)
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. The hamlet under a crescent moon, a few windows lit in amber, the pine forest rising into fog, a single pair of amber wolf's eyes glinting at the forest edge. Wide 16:9 composition, the left side kept calm and dark for a title. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

### 8.3 Fonds d'écran de la télé (9 fichiers)

Décors plein écran de la télé (`.lg-backdrop`, affichés à 35 % d'opacité, recadrés en `cover`) : le centre doit rester lisible et calme. Dossier : `assets/images/loups/scenes/`. JPEG, 16:9, 1920 × 1080, 400 Ko au plus. La phase entre parenthèses est celle que `sceneImagePath` associe au fichier.

#### `scenes/village.jpg`  (phase `prelude`)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. The hamlet at dusk, smoke rising from the chimneys, the first lanterns lit in amber, fog rolling down from the pine forest above the roofs. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/nuit.jpg`  (phase `nuit`)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. The same hamlet at deep night, every shutter closed, a pale moon behind the fog, a line of fresh wolf tracks crossing the snowy lane between the houses, cold frost-blue light. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/aube.jpg`  (phase `aube`)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Cold grey dawn over the hamlet, a door left ajar, a dropped lantern lying on its side in the snow, crows watching from a roof. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/place.jpg`  (phases `debat`, `vote` et `verdict`)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. The village square in overcast daylight, an old stone well at the centre, a blank wooden notice board, empty wooden benches set in a circle around the well. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/chasseur.jpg`  (phases `chasseur` et `tir`)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. A snowy path at the edge of the forest, a thin trail of gun smoke drifting in the air, a flock of black birds bursting out of the pines. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/fin-villageois.jpg`  (fin, camp `villageois` vainqueur)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Sunrise breaking through the fog over the hamlet, every door open, warm amber light spreading over the snow, the forest edge quiet and empty. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/fin-loups.jpg`  (fin, camp `loups` vainqueur)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. The hamlet swallowed by fog at night, every window dark, several pairs of glowing amber eyes watching from the forest edge. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/fin-amoureux.jpg`  (fin, camp `amoureux` vainqueur)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Two sets of footprints leaving the empty hamlet side by side along a snowy road at dawn, a thin red thread caught on a fence post beside the road. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `scenes/fin-personne.jpg`  (fin, camp `personne` : aucun survivant)
- Dossier : `assets/images/loups/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Thick white fog over abandoned houses, a single extinguished lantern on a doorstep, no tracks in the fresh snow, utter silence. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

### 8.4 Portraits de rôle (6 fichiers)

Un portrait par rôle de `packages/games/loups/content/loups.json` (`roles[].id`), affiché sur le téléphone (carte secrète du rôle) et sur la télé (mort annoncée, écran de fin), toujours dans un cercle. Dossier : `assets/images/loups/roles/`. JPEG, 1:1, 512 × 512, 150 Ko au plus.

| `roles[].id` | Nom (`roles[].nom`) | Camp | Fichier |
|---|---|---|---|
| `loup` | Loup de Malbrume | loups | `roles/loup.jpg` |
| `villageois` | Villageois | villageois | `roles/villageois.jpg` |
| `voyante` | Voyante | villageois | `roles/voyante.jpg` |
| `sorciere` | Sorcière | villageois | `roles/sorciere.jpg` |
| `chasseur` | Chasseur | villageois | `roles/chasseur.jpg` |
| `cupidon` | Cupidon | villageois | `roles/cupidon.jpg` |

#### `roles/loup.jpg`  (Loup de Malbrume)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. The hooded cloak of a villager seen from behind, its shadow on the fog shaped like a grey wolf's head with two glowing amber eyes, night forest edge behind. No face. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `roles/villageois.jpg`  (Villageois)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. A worn tin lantern glowing amber on a rough wooden table beside a frosted window, a simple wool cap next to it. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `roles/voyante.jpg`  (Voyante)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. An open hand raising a small brass lantern whose cold frost-blue beam pierces the fog, faint stars above. Only the hand, no face. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `roles/sorciere.jpg`  (Sorcière)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. Two small corked glass vials side by side on a wooden shelf, one glowing soft green, the other dark red, bundles of dried herbs hanging above, a candle flame. The vials have no labels. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `roles/chasseur.jpg`  (Chasseur)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. An old hunting rifle leaning against a log cabin wall, a fur hat and a pair of snowshoes beside it, morning frost on the wood. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

#### `roles/cupidon.jpg`  (Cupidon)
- Dossier : `assets/images/loups/roles/` · JPEG, 512 × 512, 150 Ko au plus
```
Dark folk-tale anime style, painted backgrounds with clean linework, a mountain hamlet of stone houses lost in fog and pine forest. Palette: deep night blacks #07090C and #0E1217, cold fog greys #AEB8C2 and #6F7C88, frost blue #7FB6D9, warm lantern amber #F2A33A, blood red #B3121B only as a tiny accent. Heavy fog, film grain, soft vignette, quiet and unsettling, never gory. Square 1:1 emblem, subject centred inside a central circle. A thin red thread tied between two plain wooden rings resting on a snowy fence post, soft pink dawn light behind. No people. No text, no letters, no captions, no logos, no watermark, no interface. No gore, no visible wounds, no blood. No modern objects.
```

**Décompte « Les Loups de Malbrume » :** 16 fichiers : 1 carte du menu (`menu.jpg`), 9 fonds d'écran (`scenes/village.jpg`, `scenes/nuit.jpg`, `scenes/aube.jpg`, `scenes/place.jpg`, `scenes/chasseur.jpg`, `scenes/fin-villageois.jpg`, `scenes/fin-loups.jpg`, `scenes/fin-amoureux.jpg`, `scenes/fin-personne.jpg`), 6 portraits de rôle (`roles/loup.jpg`, `roles/villageois.jpg`, `roles/voyante.jpg`, `roles/sorciere.jpg`, `roles/chasseur.jpg`, `roles/cupidon.jpg`).

---

## 9. GameNight : logo, icônes et bannières

Images de la plateforme elle-même, communes à tous les jeux. Les noms Android et PWA sont ceux que lit le code (annexe A.1). Seuls le logo, la bannière 1280 × 720 et les icônes PWA PNG sont des propositions, signalées dans leur fiche.

### 9.0 Ligne de style commune

**Motif unique :** une lune de braise (`#F2A33A`) voilée par une bande de brume (`#E8ECEF`) sur un fond presque noir (`#07090C`). Une fine touche rouge sang (`#D62A33`) est admise, rien de plus. C'est déjà le motif de l'icône et de la bannière provisoires que dessine `packages/client-tv/scripts/generate-assets.js` (couleurs `NIGHT`, `EMBER`, `FOG` et `BLOOD`, lignes 38 à 41). Les images définitives le reprennent, pour que l'icône, la bannière et l'écran de démarrage forment une seule famille.

**Règles :** formes géométriques simples, lisibles à 48 px ; pas de personnage, pas de tueur, pas de sang. Le logo et les icônes ne contiennent **aucun texte**. Le mot « GameNight » reste du texte dans l'interface (`h1.logo`), pour rester net et modifiable.

**Préambule de style (`STYLE_GN`), à reprendre mot pour mot en tête de chaque prompt :**

> Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory.

**Consignes négatives (`NEGATIVE_GN`), à reprendre mot pour mot en fin de chaque prompt :**

> No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.

**Règle de composition :** `STYLE_GN` + sujet + `NEGATIVE_GN`. Les prompts ci-dessous sont déjà complets.

**Générer, puis exporter :** Anifusion produit une image carrée (ou 16:9) en grande taille. Les tailles exactes s'obtiennent ensuite par **réduction** dans un logiciel d'image, sans recadrage, sauf mention contraire. Si Anifusion ne rend pas la transparence, générer sur fond uni `#07090C`, puis retirer ce fond.

### 9.1 Logo

#### `logo.png`
- Dossier : `assets/images/gamenight/` · PNG, fond transparent · 1024 × 1024
- Statut : proposé. Aucun client ne lit ce fichier (le titre est du texte). Il sert de source aux autres images et aux supports hors appli.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. A brand emblem: a glowing ember moon partly hidden behind a single horizontal band of cold fog, a thin red line under the fog band, perfectly centred, symbol only, isolated on a plain flat background, no cast shadow, generous empty margin around it. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

### 9.2 Icône de lancement et sources de l'icône adaptative

Dossier de dépôt : `packages/client-tv/branding/` (voir son `README.md`). `npm run android:assets -w @malbrume/client-tv` lit `icon.png` et `icon-foreground.png` (annexe A.1). Il ne lit pas `icon-background.png`, qui sert de source au fond de la section 9.3.

#### `icon.png`
- Dossier : `packages/client-tv/branding/` · PNG, opaque · **512 × 512**
- Rôle : icône de lancement (Fire TV, liste des applis, Android 7 et moins). Le script refuse une image non carrée ou de moins de 192 px.
- Composition : lune centrée, environ 60 % de la largeur ; fond plein `#07090C` jusqu'aux bords.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. Square app icon: a glowing ember moon about 60% of the width, partly hidden behind a horizontal band of cold fog, centred on a flat near-black background that fills the whole square edge to edge, bold readable silhouette even at very small size. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

#### `icon-foreground.png`
- Dossier : `packages/client-tv/branding/` · PNG, fond transparent · **512 × 512**
- Rôle : premier plan de l'icône adaptative (Android 8 et plus). La lune et la brume tiennent dans le disque central de 61 % du côté (312 px sur 512), seule zone toujours visible. Le halo peut aller jusqu'à 66 % (338 px), la limite de `packages/client-tv/branding/README.md`. Au-delà, le lanceur rogne.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. The same emblem drawn alone as an icon foreground layer: a glowing ember moon partly hidden behind a band of cold fog, centred and fully inside a central circle whose diameter is 61% of the image width, only the soft glow reaching 66%, isolated on a plain flat near-black background to be removed afterwards, nothing touching the edges, no cast shadow. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

#### `icon-background.png`
- Dossier : `packages/client-tv/branding/` · PNG, opaque · **512 × 512**
- Rôle : source du fond de l'icône adaptative (section 9.3). Le fond est aujourd'hui une couleur unie `#07090C` (annexe A.1). Cette image donne le même rendu, avec un grain léger. Elle reste sans effet tant qu'un développeur n'a pas fait pointer `mipmap-anydpi-v26/ic_launcher*.xml` vers `@mipmap/ic_launcher_background`.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. A plain square background texture for an app icon: flat near-black night colour #07090C with a barely visible darker vignette toward the corners and a very faint cold mist low in the frame, no subject, no shape, uniform enough to sit behind any emblem. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

### 9.3 Mipmaps de l'icône adaptative (par densité)

Dossier : `packages/client-tv/android/app/src/main/res/mipmap-<densité>/`. Format : PNG. Premier plan et fond à 108 dp ; icône classique et ronde à 48 dp. Ces fichiers ne se génèrent pas dans Anifusion : ce sont des **réductions** des images 9.2. Le prompt de chaque fichier est donc celui de sa source.

| Densité | Dossier | `ic_launcher_foreground.png` (premier plan) | `ic_launcher_background.png` (fond) | `ic_launcher.png` | `ic_launcher_round.png` |
|---|---|---|---|---|---|
| mdpi (×1) | `mipmap-mdpi/` | 108 × 108, transparent | 108 × 108, opaque | 48 × 48, opaque | 48 × 48, disque, coins transparents |
| hdpi (×1,5) | `mipmap-hdpi/` | 162 × 162, transparent | 162 × 162, opaque | 72 × 72, opaque | 72 × 72, disque, coins transparents |
| xhdpi (×2) | `mipmap-xhdpi/` | 216 × 216, transparent | 216 × 216, opaque | 96 × 96, opaque | 96 × 96, disque, coins transparents |
| xxhdpi (×3) | `mipmap-xxhdpi/` | 324 × 324, transparent | 324 × 324, opaque | 144 × 144, opaque | 144 × 144, disque, coins transparents |
| xxxhdpi (×4) | `mipmap-xxxhdpi/` | 432 × 432, transparent | 432 × 432, opaque | 192 × 192, opaque | 192 × 192, disque, coins transparents |
| **Source et prompt** | | `icon-foreground.png` | `icon-background.png` | `icon.png` | `icon.png`, détouré en disque |

À savoir avant de déposer :
- **Le script écrase les mipmaps.** `npm run android:assets` réécrit `ic_launcher.png`, `ic_launcher_round.png` et `ic_launcher_foreground.png` dans chaque densité. Avec un fichier de `branding/`, il copie ce fichier **sans le réduire** : les cinq densités reçoivent donc l'image de 512 px. Android la met à l'échelle, et l'icône s'affiche correctement. Sans fichier de `branding/`, il dessine l'icône provisoire aux tailles du tableau. Pour obtenir les tailles exactes du tableau à partir des images définitives, déposer les 20 fichiers directement dans `res/` et ne plus relancer le script.
- **Fond :** `ic_launcher_background.png` n'est lu par aucun fichier aujourd'hui. Le fond affiché est la couleur `@color/ic_launcher_background` (`#07090C`), écrite par le script dans `res/values/ic_launcher_background.xml`.
- **Zone sûre du premier plan :** dans les 108 dp, seul le disque central de 66 dp (soit 61 %) reste toujours visible. Il fait 66 px en mdpi, 99 en hdpi, 132 en xhdpi, 198 en xxhdpi et 264 en xxxhdpi. La lune et la brume restent dans ce disque ; seul le halo peut en sortir.
- Les fichiers `res/drawable/ic_launcher_background.xml` et `res/drawable-v24/ic_launcher_foreground.xml` viennent du gabarit Capacitor : aucun fichier ne les cite, il n'y a rien à produire pour eux.

### 9.4 Bannières Android TV

#### `banner.png` (bannière leanback)
- Dossier de dépôt : `packages/client-tv/branding/`. Le script la copie dans `packages/client-tv/android/app/src/main/res/drawable-xhdpi/banner.png`.
- PNG, opaque · **exactement 320 × 180** (xhdpi) : le script refuse toute autre taille, et `packages/client-tv/test/android.test.js` vérifie ces dimensions.
- Composition : la lune et la brume sur le tiers droit ; les deux tiers gauches restent calmes et sombres, car Android TV y superpose parfois le nom de l'appli. Si `banner-1280x720.png` est produite (voir ci-dessous), la réduire à cette taille ; sinon, générer directement à 320 × 180 avec le prompt ci-dessous.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. Wide 16:9 TV home screen banner: flat layered silhouettes of a pine forest at night, a glowing ember moon low in the right third partly veiled by a horizontal band of cold fog, a thin red line on the horizon, the left two thirds kept calm, dark and empty, bold shapes readable at very small size. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

#### `banner-1280x720.png` (optionnelle, non produite par le script actuel)
- Dossier : `packages/client-tv/branding/` · PNG, opaque · **1280 × 720**
- Décision : **non retenue pour le build.** Statut : optionnelle, non produite par le script actuel. Ni `generate-assets.js` ni le projet Android ne la lisent. C'est la version haute définition de `banner.png` : on la génère d'abord, puis on la réduit à 320 × 180. Elle peut aussi servir de visuel de présentation (fiche d'un magasin d'applications, page de téléchargement).
- Prompt : le même que `banner.png`, mot pour mot.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. Wide 16:9 TV home screen banner: flat layered silhouettes of a pine forest at night, a glowing ember moon low in the right third partly veiled by a horizontal band of cold fog, a thin red line on the horizon, the left two thirds kept calm, dark and empty, bold shapes readable at very small size. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

### 9.5 Icônes PWA (192 et 512)

Dossier de dépôt : `assets/icons/`. Le build les copie dans `dist/` des deux clients (`publicDir: '../../assets'`).

Le manifest `assets/manifest.webmanifest` cite aujourd'hui deux icônes, à garder :

| Entrée du manifest (`src`) | Fichier | `purpose` | Ligne |
|---|---|---|---|
| `icons/gamenight.svg` | `assets/icons/gamenight.svg` | `any` | `assets/manifest.webmanifest:13` |
| `icons/gamenight-maskable.svg` | `assets/icons/gamenight-maskable.svg` | `maskable` | `assets/manifest.webmanifest:14` |

Les deux PNG ci-dessous sont **proposés** : le manifest ne les cite pas encore. Un développeur devra ajouter ces deux entrées au tableau `icons` (`src` relatif au dossier `assets/`, comme les SVG) :

```json
{ "src": "icons/gamenight-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
{ "src": "icons/gamenight-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" }
```

#### `gamenight-192.png`
- Dossier : `assets/icons/` · PNG, opaque · **192 × 192** · nom dans le manifest : `icons/gamenight-192.png`
- Réduction de `icon.png` (même dessin, fond `#07090C` jusqu'aux bords). Prompt : celui de `icon.png`.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. Square app icon: a glowing ember moon about 60% of the width, partly hidden behind a horizontal band of cold fog, centred on a flat near-black background that fills the whole square edge to edge, bold readable silhouette even at very small size. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

#### `gamenight-512.png`
- Dossier : `assets/icons/` · PNG, opaque · **512 × 512** · nom dans le manifest : `icons/gamenight-512.png`
- Copie de `icon.png` à l'identique. Prompt : celui de `icon.png`.
```
Minimal flat emblem style for a game night brand, clean geometric shapes, soft inner glow, very subtle film grain. Palette: near-black night (#07090C, #0E1217), ember amber (#F2A33A), cold fog white (#E8ECEF), a thin blood red accent (#D62A33) used sparingly. Calm, nocturnal, slightly eerie, never gory. Square app icon: a glowing ember moon about 60% of the width, partly hidden behind a horizontal band of cold fog, centred on a flat near-black background that fills the whole square edge to edge, bold readable silhouette even at very small size. No text, no letters, no wordmark, no watermark, no interface, no people, no photographic detail. No gore, no blood.
```

### 9.6 Écrans de démarrage (rien à générer)

`splash.png` (dossiers `res/drawable/` et `res/drawable-<land|port>-<densité>/`, cité par `res/values/styles.xml:20`) est redessiné par `generate-assets.js` : mot « GAMENIGHT » couleur braise sur fond `#07090C`, aux dimensions du fichier existant. Aucune image Anifusion n'est prévue : un texte généré serait illisible.

### 9.7 Décompte GameNight

| Image à générer ou à préparer | Dossier | Taille | Statut |
|---|---|---|---|
| `logo.png` | `assets/images/gamenight/` | 1024 × 1024 | proposé, non lu |
| `icon.png` | `packages/client-tv/branding/` | 512 × 512 | lu par le script |
| `icon-foreground.png` | `packages/client-tv/branding/` | 512 × 512 | lu par le script |
| `icon-background.png` | `packages/client-tv/branding/` | 512 × 512 | source du fond 9.3, non lu |
| `banner.png` | `packages/client-tv/branding/` | 320 × 180 | lu par le script, vérifié par un test |
| `banner-1280x720.png` | `packages/client-tv/branding/` | 1280 × 720 | optionnelle, non produite par le script actuel |
| `gamenight-192.png` | `assets/icons/` | 192 × 192 | proposé, à ajouter au manifest |
| `gamenight-512.png` | `assets/icons/` | 512 × 512 | proposé, à ajouter au manifest |

**8 fichiers**, dont 4 demandent une génération distincte dans Anifusion : `logo.png`, `icon.png` (avec `icon-foreground.png`, même emblème détouré) et `icon-background.png`, puis `banner.png`, généré à 320 × 180 ou réduit de `banner-1280x720.png` si celle-ci est produite. Les icônes PWA sont des réductions de `icon.png`. À ces 8 images s'ajoutent les **20 mipmaps** de la section 9.3 (4 fichiers × 5 densités), tous réduits depuis les images 9.2.

---

## 10. « L'Imposteur »

Identifiant du jeu : `imposteur`. Dossier de dépôt : `assets/images/imposteur/`. Aucune image n'est prévue par le contenu (`mots.json`) ; le jeu reste jouable sans image.

Statut : **noms proposés.** Le code (`packages/games/imposteur/`, annexe A.5) ne cite aucun fichier image, et aucun module client de « L'Imposteur » n'existe encore. Les fonds ne se distinguent donc pas entre télé et téléphone : un seul jeu de fichiers sert aux deux écrans. Le téléphone n'a pas d'image propre à ce jeu. Les 4 fichiers se comptent ainsi : 1 carte du menu, 3 fonds d'écran.

Ligne de style commune : illustration graphique de jeu de société, formes simples et audacieuses, grain de papier visible, palette limitée : sarcelle profond `#0F3B3F`, crème `#F3E9D2`, corail `#E8795B`, moutarde `#E0B33C`. Ton joueur mais tendu, aucun gore.

Consigne de style à reprendre dans chaque prompt : « Flat graphic board-game illustration, bold simple shapes, visible paper grain, limited palette of deep teal #0F3B3F, cream #F3E9D2, coral #E8795B and mustard #E0B33C, playful yet tense, no gore. »

### 10.1 Carte du menu

#### `menu.jpg`
- Dossier : `assets/images/imposteur/` · JPEG, 960 × 540, 250 Ko au plus
```
Flat graphic board-game illustration, bold simple shapes, visible paper grain, limited palette of deep teal #0F3B3F, cream #F3E9D2, coral #E8795B and mustard #E0B33C, playful yet tense, no gore. A stack of face-down cream playing cards on a teal table, one card slightly lifted to show a blank cream back, a mustard desk lamp, a coral shadow shaped like a question mark on the wall. Wide 16:9 composition, the top left kept calm for a title. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 10.2 Fonds d'écran

#### `fonds/accueil.jpg`
- Dossier : `assets/images/imposteur/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Flat graphic board-game illustration, bold simple shapes, visible paper grain, limited palette of deep teal #0F3B3F, cream #F3E9D2, coral #E8795B and mustard #E0B33C, playful yet tense, no gore. A round table in a warm teal-walled room, a ring of empty chairs around it, a small candle and a deck of cards at the centre. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `fonds/revelation.jpg`
- Dossier : `assets/images/imposteur/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Flat graphic board-game illustration, bold simple shapes, visible paper grain, limited palette of deep teal #0F3B3F, cream #F3E9D2, coral #E8795B and mustard #E0B33C, playful yet tense, no gore. A single blank cream card lying face-up in the middle of a dark teal table under a soft mustard spotlight, the rest of the room in shadow, a faint coral glow at the edges. Wide 16:9 composition. The card is blank, with no writing on it. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `fonds/vote.jpg`
- Dossier : `assets/images/imposteur/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Flat graphic board-game illustration, bold simple shapes, visible paper grain, limited palette of deep teal #0F3B3F, cream #F3E9D2, coral #E8795B and mustard #E0B33C, playful yet tense, no gore. A wooden round table seen from above, five cream tokens set in a ring, one coral token standing apart from the others, a mustard light over the centre. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

**Décompte « L'Imposteur » :** 4 fichiers (`menu.jpg`, `fonds/accueil.jpg`, `fonds/revelation.jpg`, `fonds/vote.jpg`).

---

## 11. « Tournée générale »

Identifiant du jeu : `tournee`. Dossier de dépôt : `assets/images/tournee/`. Le contenu (`cartes.json`) ne prévoit aucune image ; le jeu reste jouable sans image. Le jeu est réservé aux plus de 18 ans : les images ne montrent ni personne, ni nudité, ni marque d'alcool, ni boisson mise en avant.

Statut : **noms proposés.** Le code (`packages/games/tournee/`, annexe A.5) ne cite aucun fichier image, et aucun module client de « Tournée générale » n'existe encore. Les fonds ne se distinguent donc pas entre télé et téléphone : un seul jeu de fichiers sert aux deux écrans. Les 4 fichiers se comptent ainsi : 1 carte du menu, 3 fonds d'écran.

Ligne de style commune : illustration pop de fête, trame de points et grain de risographie, rose néon `#FF4FA3`, jaune électrique `#FFE14D`, turquoise `#27C4B5` sur un fond violet très sombre `#1A0F2E`. Énergique et malicieux.

Consigne de style à reprendre dans chaque prompt : « Bold pop-art party illustration, halftone dots and riso grain, neon pink #FF4FA3, electric yellow #FFE14D, teal #27C4B5 on deep violet-black #1A0F2E, energetic and cheeky, no nudity, no visible alcohol brands. »

### 11.1 Carte du menu

#### `menu.jpg`
- Dossier : `assets/images/tournee/` · JPEG, 960 × 540, 250 Ko au plus
```
Bold pop-art party illustration, halftone dots and riso grain, neon pink #FF4FA3, electric yellow #FFE14D, teal #27C4B5 on deep violet-black #1A0F2E, energetic and cheeky, no nudity, no visible alcohol brands. A neon-lit table at night with playing cards fanned out, two dice, confetti and a streak of light. Wide 16:9 composition, the left side calm for a title. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 11.2 Fonds d'écran

#### `fonds/accueil.jpg`
- Dossier : `assets/images/tournee/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Bold pop-art party illustration, halftone dots and riso grain, neon pink #FF4FA3, electric yellow #FFE14D, teal #27C4B5 on deep violet-black #1A0F2E, energetic and cheeky, no nudity, no visible alcohol brands. A party room at night, a disco-ball reflection on violet walls, confetti scattered over the floor, neon stripes. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `fonds/defi.jpg`
- Dossier : `assets/images/tournee/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Bold pop-art party illustration, halftone dots and riso grain, neon pink #FF4FA3, electric yellow #FFE14D, teal #27C4B5 on deep violet-black #1A0F2E, energetic and cheeky, no nudity, no visible alcohol brands. A spotlight on an empty wooden table, one large card standing at the centre, streaks of confetti and light around it. Wide 16:9 composition. The card is blank. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `fonds/vote.jpg`
- Dossier : `assets/images/tournee/fonds/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Bold pop-art party illustration, halftone dots and riso grain, neon pink #FF4FA3, electric yellow #FFE14D, teal #27C4B5 on deep violet-black #1A0F2E, energetic and cheeky, no nudity, no visible alcohol brands. A circle of empty stools around a neon table, a large yellow arrow shape pointing down at the centre of the table. Wide 16:9 composition. No people, no hands. No text, no letters, no captions, no logos, no watermark, no interface.
```

**Décompte « Tournée générale » :** 4 fichiers (`menu.jpg`, `fonds/accueil.jpg`, `fonds/defi.jpg`, `fonds/vote.jpg`).

---

## 12. « Meurtre au manoir »

Identifiant du jeu : `manoir`. Dossier de dépôt : `assets/images/manoir/`. Les identifiants des fichiers sont ceux de `packages/games/manoir/content/manoir.json` : suspects (`suspects[].id`), armes (`armes[].id`), pièces (`pieces[].id`). Tant qu'un fichier manque, la télé et le téléphone affichent l'image de remplacement de `FallbackImage` : le jeu reste jouable sans aucune image.

Statut : **noms lus par le code**, sauf la carte du menu et le plan. `packages/ui-commun/src/manoir.js` construit les chemins : `cardImagePath` (`images/manoir/<suspects|armes|pieces>/<id>.jpg`, illustration 1:1 de chaque carte, **en JPEG pour les trois types**) et `sceneImagePath` (`images/manoir/scenes/manoir.jpg` pendant l'enquête, `scenes/fin-resolue.jpg` ou `scenes/fin-impunie.jpg` à la fin). `allImagePaths()` renvoie exactement les 24 chemins des sections 12.2 à 12.5 (3 fonds, 6 suspects, 6 armes, 9 pièces). Les illustrations de pièce servent deux fois : en vignette de carte (`.mn-card-art`, carré arrondi) et en fond de chaque case du plan de la télé (`.mn-room-art`, recadré en `cover`). La carte du menu (`GameCard` en texte seul) et le plan (dessiné par la télé à partir de la grille `plan.cases` du JSON) sont des propositions : aucun client ne les lit. Aucun test ne compare encore ces listes au code.

Les 26 fichiers se comptent ainsi : 1 carte du menu, 3 fonds d'écran, 6 suspects, 6 armes, 9 pièces, 1 plan.

### 12.0 Ligne de style

Ligne de style commune : illustration à l'encre et à l'aquarelle, hachures fines, palette sourde : vert poussiéreux `#2E3B32`, sépia `#8A7450`, parchemin `#D9CBA3`, ambre de bougie `#E0A458`, ombre profonde `#120F0C`. Ambiance de manoir victorien, calme et légèrement inquiétante, aucun gore, aucun sang.

Consigne de style à reprendre dans chaque prompt : « Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. »

### 12.1 Carte du menu

#### `menu.jpg`
- Dossier : `assets/images/manoir/` · JPEG, 16:9, 960 × 540, 250 Ko au plus · nom proposé (aucun client ne le lit)
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A large old manor house on a hill under a stormy sky, one lit window, a few crows crossing the moon. Wide 16:9 composition, the top left calm for a title. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 12.2 Fonds d'écran de la télé (3 fichiers)

Décors plein écran de la télé (`.mn-backdrop`, affichés à 25 % d'opacité derrière le plan, recadrés en `cover`) : composition sombre et calme, sans détail fort au centre. Dossier : `assets/images/manoir/scenes/`. JPEG, 16:9, 1920 × 1080, 400 Ko au plus. Ce sont les trois noms de `SCENES` dans `manoir.js`.

#### `scenes/manoir.jpg`  (pendant toute l'enquête)
- Dossier : `assets/images/manoir/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. The Vasseur family manor at Malbrume on a stormy night, seen from the gravel drive: a tall Victorian house with a glass dome on one wing, a single lit window upstairs, bare trees bending in the wind, fog over the lawn. Wide 16:9 composition, dark and calm at the centre. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `scenes/fin-resolue.jpg`  (fin : un joueur a trouvé la solution, `gagnantId` présent)
- Dossier : `assets/images/manoir/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. The manor dining room at dawn, the heavy curtains drawn open, pale golden light falling across a long table with six empty chairs, the candles just blown out and still smoking, a sense of relief. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `scenes/fin-impunie.jpg`  (fin : personne n'a trouvé, le coupable reste impuni)
- Dossier : `assets/images/manoir/scenes/` · JPEG, 1920 × 1080, 400 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. The manor's front door left wide open onto a stormy night, rain blowing into the entrance hall, a single line of wet footprints leading out into the dark, a candelabra knocked over and extinguished on the floor. Wide 16:9 composition. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 12.3 Suspects (6)

Un portrait par suspect de `manoir.json` (`suspects[].id`). Portraits 1:1, visage centré (vignette carrée arrondie, recadrée en `cover`). Dossier : `assets/images/manoir/suspects/`. JPEG, 512 × 512, 150 Ko au plus. Le fond de chaque portrait reprend la couleur du suspect (`couleur.hex` dans le JSON).

| `suspects[].id` | Nom (`suspects[].nom`) | `couleur.hex` | Fichier |
|---|---|---|---|
| `helene` | Hélène Vasseur | `#2E7D4F` | `suspects/helene.jpg` |
| `leon` | Léon Vasseur | `#2B4C8C` | `suspects/leon.jpg` |
| `bastien` | Bastien Roche | `#7A4E2D` | `suspects/bastien.jpg` |
| `margaux` | Margaux Lenoir | `#E8E2D0` | `suspects/margaux.jpg` |
| `florentin` | Père Florentin | `#6B3FA0` | `suspects/florentin.jpg` |
| `capucine` | Capucine Delorme | `#B3262E` | `suspects/capucine.jpg` |

#### `suspects/helene.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. A discreet woman in her forties, dark hair in a low bun, small round spectacles, a muddy-green botanist's apron over a cream blouse, a sprig of fern pinned to the collar. Background accent deep fir green #2E7D4F. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `suspects/leon.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. A charming man in his thirties, slicked-back hair, a navy velvet dinner jacket with a loosened bow tie, a sly half-smile, a playing card tucked in the breast pocket. Background accent midnight blue #2B4C8C. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `suspects/bastien.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. A stern man in his fifties, short grey hair, a neat moustache, a brown wool waistcoat, a ring of old iron keys on a chain at his hip. Background accent tobacco brown #7A4E2D. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `suspects/margaux.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. A woman in her thirties, hair pinned under a starched white nurse's cap, calm and tired eyes, an off-white uniform collar, a small enamel medicine case in her hand. Background accent off-white #E8E2D0. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `suspects/florentin.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. An elderly priest in his sixties, white hair, a black cassock with a violet stole, kind but evasive eyes, a rosary wrapped around his hands. Background accent bishop violet #6B3FA0. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `suspects/capucine.jpg`
- Dossier : `assets/images/manoir/suspects/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. Head-and-shoulders portrait, square framing, face centred and clearly visible. A sharp-eyed woman in her fifties, auburn hair in a severe chignon, a tailored carmine-red jacket, round silver spectacles, a leather document folder under one arm. Background accent carmine #B3262E. No other people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 12.4 Armes (6)

Une illustration par arme de `manoir.json` (`armes[].id`). Objets isolés, 1:1, centrés. Dossier : `assets/images/manoir/armes/`. **JPEG** (le code lit `<id>.jpg`, pas de PNG), 512 × 512, 150 Ko au plus, sur un fond uni d'ombre profonde : pas de transparence. Les flacons et contenants n'ont aucune étiquette lisible.

| `armes[].id` | Nom (`armes[].nom`) | Fichier |
|---|---|---|
| `tisonnier` | Le tisonnier | `armes/tisonnier.jpg` |
| `digitaline` | Le flacon de digitaline | `armes/digitaline.jpg` |
| `piolet` | Le piolet | `armes/piolet.jpg` |
| `secateur` | Le sécateur | `armes/secateur.jpg` |
| `carafe` | La carafe en cristal | `armes/carafe.jpg` |
| `presse-papier` | Le presse-papier en bronze | `armes/presse-papier.jpg` |

#### `armes/tisonnier.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: a black wrought-iron fireplace poker with a curled handle, its tip dull and grey. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `armes/digitaline.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: a small amber-brown glass medicine bottle with a cork stopper, a plain blank label, a little dark green liquid inside. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `armes/piolet.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: an old mountaineering ice axe with a worn wooden shaft, a steel head and a frayed leather wrist strap. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `armes/secateur.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: a pair of old garden secateurs with short steel blades and worn wooden handles, slightly open. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `armes/carafe.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: a heavy hand-cut crystal decanter with a stopper, faceted sides catching candle light, empty. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `armes/presse-papier.jpg`
- Dossier : `assets/images/manoir/armes/` · JPEG, 512 × 512, 150 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A single object, centred, square framing: a heavy bronze paperweight shaped as an owl, dark green patina, solid and heavy. Isolated on a plain flat deep shadow #120F0C background, soft candle light from the left. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 12.5 Pièces (9)

Une illustration par pièce de `manoir.json` (`pieces[].id`), sans personne. Le code les lit comme des cartes **1:1** : vignette carrée et fond de la case de la pièce sur le plan de la télé (recadré en `cover`, à 35 % d'opacité). Le sujet reste donc au centre, sans détail utile sur les bords. Dossier : `assets/images/manoir/pieces/`. JPEG, 1:1, 1024 × 1024, 300 Ko au plus.

| `pieces[].id` | Nom (`pieces[].nom`) | Lettre sur la grille (`code`) | Fichier |
|---|---|---|---|
| `cuisine` | La cuisine | `C` | `pieces/cuisine.jpg` |
| `bibliotheque` | La bibliothèque | `B` | `pieces/bibliotheque.jpg` |
| `observatoire` | L'observatoire | `O` | `pieces/observatoire.jpg` |
| `serre` | La serre | `S` | `pieces/serre.jpg` |
| `grand-hall` | Le grand hall | `H` | `pieces/grand-hall.jpg` |
| `salon-musique` | Le salon de musique | `M` | `pieces/salon-musique.jpg` |
| `cave` | La cave voûtée | `V` | `pieces/cave.jpg` |
| `chapelle` | La chapelle | `P` | `pieces/chapelle.jpg` |
| `trophees` | La salle des trophées | `T` | `pieces/trophees.jpg` |

#### `pieces/cuisine.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A large old manor kitchen, a cast-iron range still warm, copper pans on hooks, a scrubbed wooden table, a pot of broth on the stove. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/bibliotheque.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A manor library with floor-to-ceiling bookshelves, a rolling wooden ladder on a brass rail, leather armchairs, a reading lamp. The books have blank spines. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/observatoire.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A glass-domed observatory room at night, a brass telescope aimed through the glass at a lake, stars and fog outside. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/serre.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A Victorian glasshouse with giant ferns, panes fogged by humidity, overturned clay pots on the stone floor, pale moonlight. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/grand-hall.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A grand monumental hall with a sweeping staircase, a marble floor, a row of ancestor portraits with faces in shadow, an unlit chandelier overhead. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/salon-musique.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A music room with a grand piano, its lid closed and a brass key in the lock, dust on the wood, heavy velvet curtains. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/cave.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A vaulted wine cellar with dusty bottles on stone shelves, old wooden barrels, a draught through a small grate, one lantern on the floor. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/chapelle.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A small stone manor chapel, unlit candles in iron stands, a wooden pew pushed out of line, grey light through a stained-glass window. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

#### `pieces/trophees.jpg`
- Dossier : `assets/images/manoir/pieces/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A trophy hall with antlered stag heads on the walls, glass display cabinets holding old ornamental weapons, dim light. Square 1:1 composition, the room seen head-on with its main feature in the centre, nothing important near the edges. No people. No text, no letters, no captions, no logos, no watermark, no interface.
```

### 12.6 Plan

Plan vu de dessus, 1:1. Il reprend la grille `plan.cases` de 21 × 21 du JSON : neuf pièces de 5 × 5 cases en 3 × 3 (haut : cuisine `C`, bibliothèque `B`, observatoire `O` ; milieu : serre `S`, grand hall `H`, salon de musique `M` ; bas : cave `V`, chapelle `P`, salle des trophées `T`), séparées par des couloirs de 2 cases et entourées d'un mur. Pas de lettres ni de numéros : l'interface pose ses propres repères. Les passages secrets ne sont pas dessinés : ils se découvrent en jeu.

Statut : nom proposé. La télé dessine aujourd'hui le plan en grille CSS à partir du JSON (`buildLayout` de `manoir.js`) et ne lit aucune image de plan. Ce fichier pourra servir de fond au plan ou d'illustration de la règle.

#### `plan.jpg`
- Dossier : `assets/images/manoir/` · JPEG, 1:1, 1024 × 1024, 300 Ko au plus · nom proposé (aucun client ne le lit)
```
Gothic manor mystery, ink-and-watercolour illustration with fine hatching, muted palette of dusty green #2E3B32, sepia #8A7450, parchment #D9CBA3, candle amber #E0A458 and deep shadow #120F0C, quiet and slightly uneasy, no gore, no blood. A top-down architectural floor plan of a Victorian manor on aged parchment, nine rooms in a 3 by 3 layout: top row kitchen, library, observatory; middle row greenhouse, grand hall, music room; bottom row wine cellar, chapel, trophy hall. Thin corridors run between them, with a few doorways drawn in each room wall. Square 1:1 composition, ink lines only. No text, no letters, no numbers, no captions, no logos, no watermark, no interface.
```

**Décompte « Meurtre au manoir » :** 26 fichiers : 1 carte du menu (`menu.jpg`), 3 fonds d'écran (`scenes/manoir.jpg`, `scenes/fin-resolue.jpg`, `scenes/fin-impunie.jpg`), 6 suspects (`suspects/helene.jpg`, `suspects/leon.jpg`, `suspects/bastien.jpg`, `suspects/margaux.jpg`, `suspects/florentin.jpg`, `suspects/capucine.jpg`), 6 armes (`armes/tisonnier.jpg`, `armes/digitaline.jpg`, `armes/piolet.jpg`, `armes/secateur.jpg`, `armes/carafe.jpg`, `armes/presse-papier.jpg`), 9 pièces (`pieces/cuisine.jpg`, `pieces/bibliotheque.jpg`, `pieces/observatoire.jpg`, `pieces/serre.jpg`, `pieces/grand-hall.jpg`, `pieces/salon-musique.jpg`, `pieces/cave.jpg`, `pieces/chapelle.jpg`, `pieces/trophees.jpg`), 1 plan (`plan.jpg`). Tous en JPEG.

---

## 13. Vérification (sections 9 à 12)

- **Dépôt.** Chaque nom de fichier de ces sections doit être identique au nom ci-dessus, casse et tirets compris.
- **Aventure, Loups et Manoir.** Les noms des sections 1 à 8 et 12 sont ceux du code : les clés du JSON pour l'aventure, `allImagePaths()` de `packages/ui-commun/src/loups.js` pour Loups et de `packages/ui-commun/src/manoir.js` pour le Manoir (sauf `menu.jpg` et `plan.jpg`, proposés).
- **Branding Android.** Après dépôt de `icon.png`, `icon-foreground.png` et `banner.png` dans `packages/client-tv/branding/`, lancer `npm run android:assets -w @malbrume/client-tv` puis `npm test`, puis commiter `branding/` et `res/`.
- **Absence de fichier.** Les clients affichent le repli de `FallbackImage` : le jeu reste jouable sans image.
