# Design : système visuel et parcours TV et téléphone

Document de référence pour `packages/client-tv` et `packages/client-phone`. Il complète [`architecture.md`](architecture.md) (phases) et [`protocol.md`](protocol.md) (événements). En cas d'écart sur un nom d'événement ou de champ, le protocole fait foi.

| Livrable | Rôle |
|---|---|
| [`design/tokens.css`](design/tokens.css) | Design tokens : couleurs, typographies, espacements, focus, animations (`@keyframes`). À importer tel quel par les deux clients. |
| [`design/maquettes-tv.html`](design/maquettes-tv.html) | 19 planches TV (1920 × 1080, affichées à 50 %). Les flèches et Entrée simulent le D-pad sur TV-01. |
| [`design/maquettes-telephone.html`](design/maquettes-telephone.html) | 19 planches téléphone (390 × 844). |
| [`design/maquettes.css`](design/maquettes.css) | Mise en page des planches uniquement (ne pas reprendre). |

Pour voir les maquettes, ouvrez les fichiers HTML dans un navigateur. Ils fonctionnent hors ligne ; seules les polices retombent alors sur leurs remplacements.

---

## 1. Principes

1. **La télé raconte, le téléphone décide.** La télé n'affiche **jamais** de boutons de choix, ni le contenu des votes avant la clôture, ni un indice privé ou un secret (seule exception : le repli `tv`, par `secret:public`). Le téléphone n'affiche jamais la narration : il renvoie vers la télé.
2. **Lisible à 3 mètres.** Aucun texte sous 28 px sur le canevas TV de 1920 × 1080. Contraste du texte d'au moins 4,5:1 (texte principal : 17:1).
3. **Une main, dans le noir.** Le téléphone a des cibles d'au moins 56 px, les actions en bas de l'écran et un fond très sombre, pour ne pas éblouir la pièce.
4. **La peur par la suggestion.** Brume, grain, vignette, lumière qui grésille, battements. Jamais d'image gore : les morts sont annoncées par le texte, un flash rouge et un nom barré.
5. **Le serveur décide, l'écran met en scène.** Les animations (pièce, roulette, jauge) illustrent un résultat déjà connu. Elles suivent les `durationMs` reçus et ne bloquent jamais la logique.
6. **Données, pas de code en dur.** Noms, couleurs des personnages, paliers de Menace, titres et fins viennent du JSON de l'aventure.

---

## 2. Palette

Tous les noms sont des variables CSS de `tokens.css` (préfixe `--mb-`).

| Famille | Token | Valeur | Usage |
|---|---|---|---|
| Nuit | `night-900` | `#07090C` | Fond principal |
| | `night-800` | `#0E1217` | Panneaux, barre de l'hôte |
| | `night-700` | `#161C23` | Cartes, champs, choix |
| | `night-600` | `#222B35` | Touches du clavier, badges |
| | `night-500` | `#2E3A46` | Bordures |
| Brume | `fog-100` | `#E8ECEF` | Texte principal (17:1) |
| | `fog-300` | `#AEB8C2` | Texte secondaire (9,6:1) |
| | `fog-500` | `#6F7C88` | Texte tertiaire, désactivé (4,6:1) |
| Sang | `blood-300` | `#FF5A5F` | **Texte** rouge sur fond sombre (6,5:1) |
| | `blood-400` | `#D62A33` | Jauges, traits, bordures d'erreur (pas pour du texte) |
| | `blood-500` | `#B3121B` | Aplats ; texte blanc dessus (7:1) |
| | `blood-900` | `#2A0306` | Fond des écrans de mort |
| Braise | `ember-400` | `#F2A33A` | **Focus TV**, bouton principal, sélection, hôte |
| | `ember-300` | `#FFC46B` | Code de salle, textes d'accent |
| Givre | `frost-400` | `#7FB6D9` | Minuteurs, Menace calme, chargement |
| Mousse | `moss-400` / `moss-300` | `#5FA37A` / `#8FD3A8` | A voté, survivant, bonne réponse, Menace qui baisse |
| Papier | `paper-100` + `ink-900` | `#EFE6D2` / `#1D1712` | Cartes d'indice et de secret, façon Unlock (14:1) |

**Couleurs des personnages** : le champ `color` du personnage dans le JSON (Malbrume : Camille `#4FC3F7`, Malo `#FFB74D`, Jade `#BA68C8`, Sacha `#81C784`, Nora `#E57373`, Théo `#FFF176`). Elles servent aux pastilles, portraits, noms des répliques et bordures des choix réservés. Le texte posé sur ces couleurs est toujours `night-900`. Si `color` manque, on prend `--mb-char-1…6` dans l'ordre des personnages. Avant l'attribution (lobby), chaque joueur prend `--mb-char-N` selon son ordre d'arrivée.

### Jauge de Menace : 4 états

| État | Plage | Couleur | Comportement |
|---|---|---|---|
| `is-calme` | 0-39 | `frost-400` | Statique |
| `is-tendu` | 40-69 | `ember-400` | Statique |
| `is-proche` | 70-99 | `blood-400` (texte `blood-300`) | L'œil et la valeur battent (`mb-heartbeat` 1,2 s), son de battement sourd |
| `is-frappe` | 100 | `blood-300` | Pulsation, flash rouge plein écran, puis mort |

Les bornes 40 et 70 sont celles de Malbrume. Le front les lit dans `menace.thresholds` de l'aventure (repères verticaux sur la jauge) ; les états de couleur gardent les plages ci-dessus.

---

## 3. Typographie

Toutes les polices sont **gratuites (SIL Open Font License)**. En production, elles sont auto-hébergées avec les paquets npm `@fontsource/*`, incluses dans le build Vite et donc dans l'APK : aucun appel à un service externe. Seules les maquettes chargent Google Fonts, pour l'aperçu.

| Rôle | Police | Paquet | Graisses | Usage |
|---|---|---|---|---|
| Display | **Cinzel** | `@fontsource/cinzel` | 500, 700 | Logo, titres d'écran, code de salle, noms des morts, fins |
| Narration | **Cormorant Garamond** | `@fontsource/cormorant-garamond` | 500, 600, 500 italique | Lignes de narration, questions de vote, textes de mort |
| Interface | **Inter** | `@fontsource/inter` | 400, 500, 600, 700 | Boutons, libellés, choix, listes |
| Papier | **Special Elite** | `@fontsource/special-elite` | 400 | Indices, secrets (machine à écrire) |
| Code | **JetBrains Mono** | `@fontsource/jetbrains-mono` | 500, 700 | Minuteurs, valeur de la Menace, cases de code |

Toutes couvrent les accents français. Remplacements système définis dans `--mb-font-*`.

### Échelles

| Token TV | px | Usage | Token téléphone | px | Usage |
|---|---|---|---|---|---|
| `tv-text-xs` | 28 | Légendes, pastilles (minimum absolu) | `ph-text-xs` | 14 | Mentions (minimum) |
| `tv-text-s` | 32 | Secondaire | `ph-text-s` | 16 | Secondaire |
| `tv-text-m` | 40 | Corps d'interface | `ph-text-m` | 18 | Corps, boutons, choix |
| `tv-text-l` | 52 | Narration | `ph-text-l` | 22 | Questions |
| `tv-text-xl` | 72 | Question de vote, titre | `ph-text-xl` | 28 | Titres d'écran |
| `tv-text-xxl` | 112 | Titre de fin, PAUSE | `ph-text-xxl` | 40 | — |
| `tv-text-code` | 200 | Code de salle | `ph-text-code` | 44 | Cases de code |

Interlignage de la narration : 1,45. Les textes longs de la télé tiennent dans 1500 px de large au maximum (70 caractères environ).

---

## 4. Espacements, formes, mouvement

- Espacements : base 4 px (`--mb-space-1` à `--mb-space-9` : 4, 8, 12, 16, 24, 32, 48, 64, 96). La télé utilise en pratique le double des valeurs téléphone.
- **Zone sûre TV** : 96 px à gauche et à droite, 54 px en haut et en bas (5 %, contre le surbalayage). Rien d'important en dehors.
- Rayons : 6, 12, 20 px, pilule.
- Courbes : `ease-out` (entrées), `ease-in-out` (brume), `ease-dread` (montée lente puis brutale).
- Durées : 80 ms (instantané), 160 ms (focus, appui), 280 ms (changement d'état), 600 ms (entrée d'écran, ligne de narration), 1200 ms (fondu entre scènes).

### Animations fournies (`tokens.css`)

| `@keyframes` | Où | Déclencheur |
|---|---|---|
| `mb-fog-drift` | Calques de brume du fond TV (40 à 60 s, aller-retour) | Toujours |
| `mb-grain` | Grain de film (`.mb-grain`) | En jeu |
| `mb-flicker` | Logo, titres pendant une coupure de courant | Accueil, humeur `tendu` |
| `mb-line-in` | Apparition d'une ligne de narration (600 ms) | `narration:line` |
| `mb-voted-pop` | Pastille « a voté » | `vote:progress` (nouveau votant) |
| `mb-heartbeat` | Menace 70-99, minuteur sous 10 s | État |
| `mb-pulse-blood` | Jauge qui monte | `menace:update` avec `delta > 0` |
| `mb-shake` | Cases d'une mauvaise réponse, humeur `cri` | `puzzle:wrong` |
| `mb-blood-flash` | Flash rouge plein écran (1,2 s) | `death:announce`, Menace à 100 |
| `mb-bar-grow` | Barres de répartition (`--mb-bar-to`) | `vote:result` |
| `mb-coin-flip` | Pièce (`--mb-coin-end` : 0deg ou 180deg) | `tiebreak.animation = coin` |
| `mb-roulette-spin` | Roulette (`--mb-roulette-end`) | `tiebreak.animation = roulette` |
| `mb-card-flip-in` | Carte papier qui se retourne | `secret:reveal`, `puzzle:private`, `secret:public` |
| `mb-breathe` | Points d'attente | Réveil du serveur, reconnexion |
| `mb-fade-in` / `mb-fade-out` | Transitions d'écran | Changement de phase |

`prefers-reduced-motion` coupe les animations. La pièce et la roulette s'affichent alors directement arrêtées sur le gagnant, qui clignote deux fois. Android TV n'expose pas ce réglage : prévoir une option « Animations réduites » dans « Comment jouer » côté TV, enregistrée dans `localStorage`.

### Chorégraphie de la révélation (`vote:result.durationMs`, 9 s par défaut)

| Temps | TV | Téléphone |
|---|---|---|
| 0 à 1,5 s | Titre de `method` ; les barres montent ensemble, avec les mini-pastilles de qui a voté quoi | « Regardez la télé… » |
| 1,5 à 6 s | Égalité : pièce (2 choix) ou roulette (3 et plus). Sinon, suspense : rien ne bouge | idem |
| 6 à 9 s | Le gagnant s'illumine (braise), les perdants passent à 55 % | Gagnant + « Vous avez voté avec la majorité / pas été suivi / pas voté » |

Si `durationMs` diffère, on garde les mêmes proportions (1/6, 1/2, 1/3). Quand l'hôte passe l'écran (`game:skip`), on saute directement à l'état final.

### Sons (facultatifs, libres de droits)

Ambiance de scène (`media.ambience`), tintement de pièce, cliquetis de roulette, battement de cœur (Menace proche), coup sourd (mort), grésillement (mauvaise réponse). Les sons sont joués par la **télé uniquement** ; le téléphone utilise la vibration (`navigator.vibrate`, sans effet si le navigateur ne la gère pas).

---

## 5. Télévision (Android TV, D-pad)

### 5.1 Navigation à la télécommande

- La télé ne pilote pas la partie : le protocole ne lui donne aucune commande de jeu (tout passe par l'hôte). Les seuls éléments focusables sont donc ses propres commandes : accueil, réveil du serveur, salle (« Fermer la salle ») et calque « Quitter ».
- **Focus** : anneau `ember-400` de 6 px, décalé de 6 px, halo braise et agrandissement de 6 % (`.mb-focusable:focus-visible` ou `.is-focused`). Il y a toujours exactement un élément focusé quand l'écran contient des commandes. On ne supprime jamais `outline`.
- **Touches** : flèches = déplacement spatial vers l'élément le plus proche dans la direction (algorithme de la démo TV-01) ; OK / Entrée (`keyCode` 13, `DPAD_CENTER`) = activer ; Retour (événement `backButton` de Capacitor) = remonter d'un niveau, ou ouvrir le calque « Quitter » en partie.
- Les boutons TV font au moins 104 px de haut, avec 32 px d'écart entre eux.
- Focus initial : l'action principale (« Créer une salle », « Réessayer ») ; sur le calque « Quitter », l'action sûre (« Rester »).

### 5.2 Gabarit en jeu

```
┌──────────────────────────────────────────────────────────────────┐
│ CHAPITRE (28, capitales)                     👁 MENACE ▓▓▓░░│░│ 45 │  ← HUD (zone sûre)
│ Titre de scène (Cinzel 40)                                       │
│                                                                  │
│                    [ décor plein écran + brume ]                 │
│                                                                  │
│                    NOM DU PERSONNAGE (couleur)                   │
│          « Ligne de narration, Cormorant 52, centrée »           │
│                           ● ● ● ○                                │
│ Ligne 3/4                        ♛ Camille peut passer ou pause  │
└──────────────────────────────────────────────────────────────────┘
```

### 5.3 Écrans TV

| ID | Écran | Phase / événements | Contenu | Commandes D-pad |
|---|---|---|---|---|
| TV-01 | Accueil | avant `tv:create` | Logo qui grésille, accroche, « 2 à 6 joueurs » | **Créer une salle** (focus), Quitter (« Comment jouer » retiré, T-93) |
| TV-02 | Réveil du serveur | `GET /health` lent ou en échec | « Réveil du serveur… », explication de la mise en veille gratuite, tentative N et temps écoulé, points qui respirent. Réessai auto toutes les 5 s pendant 90 s, puis « Le serveur ne répond pas » | Réessayer maintenant, Quitter (actifs après 20 s) |
| TV-03 | Salle | `lobby` · `room:state` | Adresse courte, **code à 4 lettres** (Cinzel 200 px), **QR** (`joinUrl`, dessiné localement), 6 emplacements de pastilles (hôte ♛, hors ligne, libre), qui choisit l'aventure | Fermer la salle |
| TV-04 | Choix de l'aventure | `adventureSelect` · `adventure:list` | Cartes d'aventure : titre, sous-titre, durée, joueurs, **avertissement de contenu**, résumé. Aventure incompatible : 40 % + raison. « Camille choisit sur son téléphone » | — |
| TV-05 | Personnages | `characterAssign` · `adventure:selected`, `character:state` | Grille de personnages à leur couleur : pris (plein + joueur), libre (pointillés). Mode choix ou hasard. « Les personnages sans joueur restent dans l'histoire » | — |
| TV-06 | Narration | `narration` · `scene:state`, `narration:line` | Une ligne à la fois, nom coloré pour une réplique, points de progression, humeurs (§5.4). Carton titre de 2 s à chaque nouvelle scène | — |
| TV-06b | Secret affiché sur la télé | `secret:public` | Carte papier « Découverte » par-dessus la narration | — |
| TV-07 | Vote | `vote` · `vote:open` (variante TV), `vote:progress` | `prompt`, minuteur circulaire, « Votez sur votre téléphone », **pastilles a voté / réfléchit / hors ligne / mort**, « 2 votes sur 4 ». **Aucun choix, aucun bouton** | — |
| TV-07b | Décision solitaire | `vote:open` avec `solo` | Portrait géant du personnage, « Décision de Camille », minuteur | — |
| TV-08 | Révélation | `reveal` · `vote:closed`, `vote:result` | Titre de `method`, barres par choix avec compte et mini-pastilles, gagnant en braise | — |
| TV-09 | Égalité : pièce | `tiebreak.animation = coin` | Pièce 3D or/argent, légende A/B | — |
| TV-10 | Égalité : roulette | `roulette` (3 choix et plus, ou personne n'a voté) | Roue à secteurs numérotés, aiguille braise, légende | — |
| TV-11 | Énigme | `puzzle` · `puzzle:open`, `puzzle:wrong`, `puzzle:hintAvailable`, `puzzle:hint`, `puzzle:closed` | Énoncé, indices communs (papier), mention des joueurs qui ont un indice privé, minuteur, 3 témoins d'erreur, cases vides (`answerLength`), fil des réponses fausses, encadré « indice disponible : +15 Menace » | — |
| TV-12 | Jauge de Menace | `menace:update` | 4 états (§2), « +N » ou « −N » animé | — |
| TV-12b | Palier franchi | lignes de palier | Décor rouge sombre, grand œil qui bat | — |
| TV-13 | Mort | `death` · `death:announce` | Flash rouge, nom barré, « Joué par … » ou « Personnage de l'histoire », texte de mort, survivants, « X devient spectateur » | — |
| TV-14 | Fin | `ending` · `ending:show` | Lignes de fin défilées, puis titre, badge de ton, grille des personnages (survit / mort, joueur ou histoire), « Camille peut relancer » | — |
| TV-15 | Pause | `paused` · `game:paused`, `game:resumed` | Calque flou sur l'écran gelé, « PAUSE », par qui, temps figé, « Seul l'hôte peut reprendre » | — |
| TV-16 | Retour et reconnexion | touche Retour, coupure du socket | Calque « Quitter la partie ? » ; toast braise « Connexion perdue · reconnexion… » | **Rester** (focus), Quitter |

> **Retiré.** Le tutoriel « Comment jouer » n'existe plus (T-93) : ni bouton sur TV-01, ni écran, ni textes (`COMMENT_JOUER` supprimé de `ui-commun/src/jeux.js`). Les règles sont dans `docs/regles.md`. Le texte ci-dessous est conservé comme trace de la maquette.
>
> « Comment jouer » (depuis TV-01) : 4 panneaux fixes (Votez sur votre téléphone · Les énigmes se résolvent ensemble · La Menace monte à chaque erreur · Tout le monde n'en reviendra pas), l'option « Animations réduites », puis Retour.

### 5.4 Humeurs de narration (`mood`)

| `mood` | Rendu |
|---|---|
| `null` / `calme` | Défaut |
| `tendu` | Tremblement léger du décor (2 px), brume qui accélère |
| `peur` | Décor assombri de 30 %, vignette plus serrée |
| `cri` | Texte `blood-300` 600, entrée rapide + `mb-shake` |
| `colere` | Texte `ember-300` 600, grain plus fort pendant la ligne |
| `chuchote` | 44 px, `fog-300`, lettres un peu espacées |

Ce sont les six valeurs de `adventures/schema.json`. Une valeur inconnue est affichée comme `null`.

### 5.5 Fond selon le ton de fin (`tone`)

`victoire` : aube bleu-gris claire · `amere` : gris délavé · `mystere` : violet sombre (`#1a1024` → noir) · `tragique` : noir, vignette rouge. Ton inconnu : `amere`.

---

## 6. Téléphone (navigateur, portrait)

### 6.1 Gabarit

```
┌────────────────────────────┐
│ KFTR   👁▓▓░ 45   (J) Jade  │  ← barre du haut : code · Menace · moi
├────────────────────────────┤
│ 1:24 ▓▓▓▓▓▓▓░░░             │  ← minuteur (vote, énigme)
│ Question (Cormorant 22)     │
│ ┌────────────────────────┐ │
│ │ ○ Choix A              │ │  ← choix ≥ 72 px
│ └────────────────────────┘ │
│ ┌────────────────────────┐ │
│ │ ● Choix B (braise)     │ │
│ └────────────────────────┘ │
│ ✓ Vote enregistré…          │  ← bandeau d'état
├────────────────────────────┤
│ HÔTE │ ⏸ Pause │ ⏭ Passer │⋯│  ← barre de l'hôte (hôte seulement)
└────────────────────────────┘
```

- La page fait 100 % de la hauteur (`100dvh`), sans défilement général ; seule la liste des choix défile si nécessaire.
- Marges internes : 20 px. Respecter `env(safe-area-inset-*)` (encoche, barre d'accueil).
- **Wake Lock** (`navigator.wakeLock.request('screen')`) pendant la partie, pour que l'écran ne s'éteigne pas pendant une narration. Il est gratuit et ignoré s'il n'est pas disponible.
- Vibrations : ouverture d'un vote ou d'une énigme (80 ms), minuteur sous 10 s (40 ms), mauvaise réponse (60-40-60), secret reçu (200 ms), mort (400 ms).

### 6.2 Écrans téléphone

| ID | Écran | Phase / événements | Contenu | Actions |
|---|---|---|---|---|
| PH-01 | Rejoindre | `player:join` | Logo, champ **code** (4 lettres, pré-rempli par `?code=`), champ **prénom** (16 max), erreurs sous le champ concerné | Entrer dans la salle |
| PH-02 | Attente | `lobby`, `adventureSelect` | Icône télé, « Vous êtes dans la salle », liste des joueurs (hôte, hors ligne) | Quitter la salle |
| PH-02b | Attente, hôte | `lobby` | Badge hôte, nombre de joueurs, liste | **Choisir l'aventure** (désactivé sous 2 joueurs) |
| PH-03 | Choix de l'aventure, hôte | `adventureSelect` | Liste des aventures (durée, joueurs, avertissement), incompatibles grisées avec la raison | Jouer « … », Retour |
| PH-04 | Personnage | `characterAssign` · `character:state` | Grille 2 colonnes : le mien (plein, ✓), pris (45 %, « Pris par … »), libre. Hôte : sélecteur Au choix / Au hasard + **Lancer la partie**. Après le lancement : carte « Vous êtes Jade » (4 s) | Toucher = prendre ou libérer |
| PH-05 | Regardez la télé | `narration`, `death` (autres joueurs) | Icône télé, chapitre, « Regardez la télé », bouton « Mes secrets (N) » | Mes secrets |
| PH-06 | Vote | `vote` · `vote:open`, `vote:progress`, `vote:closed` | Minuteur, question, choix (un toucher = un vote, modifiable), bandeau « Vote enregistré », « 2 votes sur 4 » | Voter, changer de vote |
| PH-07 | Choix réservé | `choices[].reserved` | Choix à bordure pointillée à la couleur du personnage, étiquette « 🔒 Seulement pour vous · Jade » | Voter |
| PH-07b | Décision solitaire | `vote:open.solo` | Décideur : « Vous décidez seul(e) » + choix. Autres : portrait, « Camille décide seule », minuteur, pas de choix | Décideur : voter |
| PH-08 | Résultat | `reveal` · `vote:result` | « Regardez la télé… », puis le gagnant et sa position (majorité / pas suivi / pas voté) | — |
| PH-09 | Saisie d'un code | `puzzle` · `puzzle:open`, `puzzle:private` | Minuteur, titre, **mes indices privés** (papier, « 🔊 À lire à voix haute »), cases, clavier numérique intégré | Effacer, Valider |
| PH-09b | Erreur et indice | `puzzle:wrong`, `puzzle:hintAvailable`, `menace:update` | Bandeau « 1978 : faux, +10 », cases rouges qui tremblent, encadré « Acheter l'indice (+15 Menace) » | Acheter (avec confirmation), Réessayer |
| PH-10 | Indice secret | `secret:reveal` | « Ne montrez pas votre écran », carte papier, 🔊 À lire à voix haute ou 🤫 À vous de voir | J'ai compris |
| PH-11 | Mort | `death:announce` (moi), `player:state alive=false` | Fond rouge sombre, nom barré, texte, « vous suivez en spectateur » | Continuer en spectateur |
| PH-11b | Spectateur | toutes phases, mort | Badge 👻, interface désaturée, « Les vivants votent », secrets toujours lisibles | Mes secrets |
| PH-12 | Contrôles de l'hôte | `game:skip`, `game:pause` | Barre fixe en bas : ⏸ Pause, ⏭ Passer, ⋯ (feuille avec les mêmes actions en grand) | Pause, Passer |
| PH-13 | Pause | `paused` | « PAUSE », phase et temps figés. Hôte : **Reprendre**. Autres : « Camille reprendra » | Reprendre (hôte) |
| PH-14 | Fin | `ending:show` | Badge de ton, titre, mon sort, liste des personnages (joueur ou histoire, survit / mort) | Hôte : **Rejouer avec les mêmes joueurs** ; tous : Quitter la salle |
| PH-15 | Reconnexion | coupure, `session:sync`, `session:replaced`, `room:closed` | Bandeau braise « on vous remet à votre place… », écran à 45 % et bloqué ; puis bandeau vert « De retour ! » (2 s) | — |

### 6.3 Règles d'état des commandes de l'hôte

| Bouton | Actif dans | Événement |
|---|---|---|
| Choisir l'aventure | `lobby` avec au moins 2 joueurs | `host:openAdventures` |
| Retour | `adventureSelect`, `characterAssign` | `host:back` |
| Lancer la partie | `characterAssign`, nombre de joueurs dans les bornes | `game:start` |
| ⏭ Passer | `narration`, `reveal`, `death` (`SKIPPABLE_PHASES`) | `game:skip` avec le dernier `stepId` |
| ⏸ Pause | `narration`, `vote`, `reveal`, `puzzle`, `death` (`PAUSABLE_PHASES`) | `game:pause` |
| ▶ Reprendre | `paused` | `game:resume` |
| Rejouer | `ending` | `game:restart` |

Hors de leurs phases, les boutons sont **grisés, pas cachés** : la barre ne change pas de forme. L'hôte mort garde son rôle et sa barre. Si le rôle d'hôte change (`player:state.isHost`), un bandeau « Vous êtes maintenant l'hôte » s'affiche pendant 4 s et la barre apparaît.

---

## 7. Parcours clés

### 7.1 Mise en place (de la télé allumée à la première scène)

```
TV  : TV-01 Accueil ─OK─▶ [/health] ─lent─▶ TV-02 Réveil ─ok─▶ TV-03 Salle (code + QR)
Tél : scan du QR ─▶ PH-01 (code pré-rempli) ─prénom─▶ PH-02 Attente   (1er arrivé : PH-02b Hôte)
Hôte: PH-02b ─Choisir l'aventure─▶ PH-03 ─Jouer─▶ PH-04 (mode, personnages) ─Lancer─▶
TV  : TV-04 ─▶ TV-05 ─▶ TV-06 Narration          Tél : « Vous êtes Jade » ─▶ PH-05
```

Objectif : moins de 90 secondes entre l'arrivée du premier joueur et la première ligne de narration.

### 7.2 Une décision

```
TV-06 narration ─▶ TV-07 vote (pastilles)            Tél : vibration ─▶ PH-06 (ou PH-07 / PH-07b)
  tous les vivants ont voté OU fin du minuteur
TV-08 révélation (+ TV-09 pièce / TV-10 roulette)    Tél : PH-08 « Regardez la télé » puis gagnant
  ─▶ narration de la conséquence ─▶ (mort ? TV-13 / PH-11) ─▶ scène suivante
```

### 7.3 Une énigme

```
TV-11 énoncé + indices communs      Tél : PH-09 (indices privés à lire à voix haute)
  mauvaise réponse ─▶ TV : secousse, +10, fil    Tél : PH-09b sur tous les téléphones
  3 erreurs ─▶ encadré « indice disponible »     ─▶ achat confirmé ─▶ carte « Indice » sur la télé
  bonne réponse ─▶ « Clac. » cases vertes ─▶ suite
  temps écoulé ─▶ noir ─▶ narration de l'issue (souvent TV-13 mort)
```

### 7.4 Coupure et retour

Téléphone rechargé ou réseau perdu → bandeau PH-15. `player:resume` avec le jeton de `localStorage` → `session:sync` → l'écran courant est reconstruit (vote déjà émis re-sélectionné, indices, secrets). Sur la télé, la pastille passe « hors ligne » puis revient. Au bout de 15 s, le joueur n'est plus attendu au vote, ce qui peut le clore.

---

## 8. Textes d'interface et messages d'erreur

Ton : tutoiement collectif évité, vouvoiement de groupe (« Votez sur votre téléphone »). Phrases courtes, sans jargon technique.

| Code (`error.code`) | Message affiché (téléphone) |
|---|---|
| `ROOM_NOT_FOUND` | Cette salle n'existe pas. Vérifiez le code sur la télé. |
| `ROOM_FULL` | La salle est complète. |
| `GAME_IN_PROGRESS` | La partie a déjà commencé. Attendez la prochaine ! |
| `NAME_INVALID` | Choisissez un prénom de 1 à 16 caractères. |
| `NAME_TAKEN` | Ce prénom est déjà pris dans la salle. |
| `BAD_TOKEN` | Votre place a expiré. Rejoignez de nouveau la salle. |
| `NOT_HOST` | Seul l'hôte peut faire cela. |
| `WRONG_PHASE` | Pas maintenant. |
| `NOT_ENOUGH_PLAYERS` | Il faut au moins 2 joueurs. |
| `PLAYER_COUNT_MISMATCH` | Cette aventure n'est pas prévue pour ce nombre de joueurs. |
| `CHARACTER_TAKEN` | Ce personnage vient d'être pris. |
| `NOT_ALLOWED` | Vous ne pouvez pas faire cela. |
| `STALE` | Trop tard, l'histoire a avancé. |
| `HINT_UNAVAILABLE` | L'indice n'est pas disponible. |
| `RATE_LIMITED` | Doucement ! Attendez 2 secondes. |
| autre | Quelque chose s'est mal passé. Réessayez. |

Les erreurs s'affichent dans un bandeau `blood` en haut de l'écran pendant 3 s, ou sous le champ concerné dans PH-01. `STALE` et `WRONG_PHASE` après une transition rapide sont ignorés silencieusement (l'écran est déjà à jour).

---

## 9. Correspondance avec le cahier des charges

| Exigence | Où |
|---|---|
| Code à 4 lettres et QR code | TV-03 |
| Réveil du serveur gratuit | TV-02 |
| 2 à 6 joueurs, hôte = premier arrivé | TV-03, PH-02b |
| L'hôte choisit l'aventure, lance, met en pause, passe la narration | PH-03, PH-04, PH-12, PH-13, §6.3 |
| Personnage au hasard ou au choix ; personnages sans joueur présents | TV-05, PH-04, TV-14 |
| Reconnexion par jeton | PH-15, TV-16, §7.4 |
| La TV ne montre jamais les boutons de choix | TV-07, TV-07b, §1 |
| Minuteur de 2 min ou propre à la scène ; changement de vote | TV-07, PH-06 |
| Validation dès que tous les vivants ont voté | TV-07 (« 2 votes sur 4 »), §7.2 |
| Pastilles « a voté » sans le contenu, puis répartition révélée | TV-07, TV-08 |
| Égalité : pièce ou roulette ; personne n'a voté : tirage | TV-09, TV-10 |
| Choix réservé à un personnage | PH-07, PH-07b, TV-07b |
| Énigmes : indices TV et indices privés à lire à voix haute | TV-11, PH-09 |
| Réponse sur n'importe quel téléphone, première bonne réponse | PH-09, TV-11 |
| Erreur = Menace ; indice après 3 erreurs, payant | TV-11, PH-09b, TV-12 |
| Temps limite de l'énigme | TV-11, PH-09 |
| Jauge de Menace 0-100 et paliers | TV-12, TV-12b, barre du haut du téléphone |
| Morts, spectateur | TV-13, PH-11, PH-11b |
| Plusieurs fins | TV-14, PH-14 |
| Informations secrètes à partager | PH-10, TV-06b (repli télé) |
| 100 % gratuit | Polices OFL auto-hébergées (§3), QR dessiné localement, API navigateur gratuites |

---

## 10. Notes d'implémentation pour le front

- Importer `docs/design/tokens.css` une fois à la racine de chaque client (ou le copier dans `src/styles/`). Mettre `class="mb-root"` sur `<body>`.
- Les classes de composants des maquettes (`.pip`, `.menace`, `.timer`, `.paper`, `.choice`, `.cell`, `.keypad`, `.host-bar`…) sont écrites pour être reprises telles quelles dans des composants React.
- Couleur d'un personnage : variable `--c` posée en style inline (`style={{ '--c': character.color }}`).
- Jauge : classe d'état calculée d'après la valeur (`<40` calme, `<70` tendu, `<100` proche, `100` frappe). Largeur du remplissage = `menace %`. Repères = `menace.thresholds[].at`, à lire dans l'aventure si le client la reçoit, sinon 40 et 70 par défaut.
- Minuteurs : échéance locale = `Date.now() + remainingMs` à la réception ; affichage `m:ss` ; état urgent sous 10 s.
- Pièce : `--mb-coin-end` = `0deg` si `winnerChoiceId === among[0]`, sinon `180deg`. Roulette : n secteurs de `360/n` degrés, gagnant d'indice i dans `among` ; `--mb-roulette-end` = `1800deg + (360 - (i + 0.5) * 360/n)deg`, pour placer le centre du secteur sous l'aiguille (en haut).
- Canevas TV : composer en 1920 × 1080 et mettre à l'échelle avec `transform: scale(innerWidth / 1920)` (les WebView Android TV ont souvent une fenêtre de 960 × 540 en CSS).
- Le téléphone ne demande jamais d'autorisation (ni caméra, ni notification). Le scan du QR se fait avec l'appareil photo du téléphone, en dehors de l'application.
