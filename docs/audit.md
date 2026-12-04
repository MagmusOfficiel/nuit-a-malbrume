# Audit de sécurité et anti-triche (T-12)

Date : 4 décembre 2026.

## 1. Verdict

Aucune fuite de réponse d'énigme, d'indice privé, de secret ou de choix réservé vers la télé ou vers un autre téléphone n'a été trouvée dans le moteur, le serveur et le client téléphone. Cinq défauts de robustesse ont été corrigés.

**Le client télé n'a pas pu être audité : son code est absent du dépôt** (voir §5, A-01). La recette de bout en bout ne peut pas être validée en l'état.

## 2. Périmètre et méthode

| Élément | Audité |
|---|---|
| `packages/engine/src` | oui : `engine.js`, `views.js`, `adventure.js`, `conditions.js`, `constants.js`, `phases.js` |
| `packages/server/src` | oui, tous les fichiers |
| `packages/client-phone/src` | contrôleur, réducteur, stockage, écran d'énigme, point d'entrée ; recherche d'injections HTML dans tout `src` |
| `packages/client-tv` | **non : aucun code**, seulement `package.json` |
| Dépendances | versions installées relevées ; **`npm audit` non lancé** |

Méthode : relecture, puis reproduction de chaque défaut par un test contre le vrai serveur Express + Socket.IO (`packages/server/test/security.test.js`) avant correction.

## 3. Défauts corrigés

Criticité estimée pour ce jeu (partie privée, aucune donnée personnelle hormis un prénom).

| Réf. | Criticité | OWASP 2021 | Défaut | Correction |
|---|---|---|---|---|
| SEC-01 | Haute | A04 conception non sûre | Un seul client envoyant `tv:create` en boucle remplissait les 500 salles ; plus personne ne pouvait jouer pendant 30 minutes. | Quand le serveur est plein, `tv:create` libère une salle abandonnée (sans connexion, partie non lancée), la moins peuplée puis la plus ancienne (`reclaimRoom`). Une partie lancée n'est jamais supprimée. |
| SEC-02 | Moyenne | A05 mauvaise configuration | Une URL mal formée (`/%`) renvoyait la pile d'appels et les chemins du serveur quand `NODE_ENV` n'est pas `production`. | Gestionnaire d'erreurs Express : message neutre, détail dans les journaux pour les erreurs 500. |
| SEC-03 | Moyenne | A04 | Un téléphone déjà assis pouvait renvoyer `player:join` et occuper les 6 places avec des joueurs fantômes. | Refus `NOT_ALLOWED` si le socket est déjà joueur de cette salle. |
| SEC-04 | Moyenne | A04 | Le rôle d'hôte pouvait rester sur un joueur absent : délai expiré sans personne en ligne puis arrivée d'un nouveau joueur, ou rôle reçu par un joueur déjà hors ligne. La partie ne pouvait plus être lancée. | `checkStaleHost` est appelé aussi après une arrivée et un départ, et arme le minuteur manquant. |
| SEC-05 | Basse | A05 | Pas de protection contre l'intégration en cadre ; le code de salle de l'URL pouvait partir dans le référent. | En-têtes `X-Frame-Options: DENY` et `Referrer-Policy: no-referrer`. |

Durcissement ajouté : `.env` et `.env.*` dans `.gitignore`. `docs/protocol.md` est à jour pour SEC-01 et SEC-03.

## 4. Points contrôlés et conformes

### Fuites d'information

| Donnée | Constat |
|---|---|
| Réponses d'énigme | Jamais mises dans l'état public ni dans les vues. `puzzle:closed` ne porte que l'issue et le joueur. |
| Indice payant | `hint` vaut `null` tant qu'il n'est pas acheté, y compris dans `session:sync`. |
| Indices privés | `puzzle:private` va au seul salon `player:<CODE>:<playerId>` ; le repli `tv` est le seul cas prévu où la télé les voit. |
| Secrets | `secret:reveal` ciblé ; `session:sync` ne rend que ceux du demandeur, `null` pour la télé. |
| Choix | La télé reçoit `vote:open` sans choix ; un choix réservé ne part qu'à son joueur. |
| Votes en cours | `vote:progress` dit qui a voté, jamais pour quoi. |
| Après clôture | `vote:result` montre à tous la répartition et les libellés, dont un choix réservé s'il a reçu une voix ou gagné. C'est voulu. |
| Contenu futur | Le résumé d'aventure n'expose ni scènes, ni conditions, ni effets (seuls les seuils de Menace). Les JSON d'aventure ne sont pas servis en HTTP. |
| Salons | Un socket quitte ses salons quand il change de place ou est remplacé. |

### Validation des entrées et rythme

- Charge utile : objet simple obligatoire, types et longueurs vérifiés, messages limités à 16 Ko.
- Seuls les champs attendus sont recopiés vers le moteur : `playerId`, `type` ou `isHost` envoyés par un client sont ignorés.
- Un événement `error` envoyé par un client ne fait pas tomber le serveur (Socket.IO 4.8.4).
- Réponses d'énigme : 64 caractères au plus, une toutes les 2 secondes par joueur ; le délai survit à une reconnexion.
- Débit : 40 événements par tranche de 2 secondes et par socket.
- Aucun `dangerouslySetInnerHTML`, `innerHTML` ni `eval` dans le code des clients et du serveur ; React échappe les prénoms et les réponses.

### Jetons, hôte, déconnexions

- Jetons `crypto.randomUUID()` (122 bits aléatoires), jamais diffusés, invalidés au départ du joueur et à la fermeture de la salle.
- Un jeton de joueur n'ouvre ni la télé ni une autre salle.
- L'hôte est déduit de l'état du serveur et l'identité du socket : aucune usurpation trouvée.
- Un second onglet remplace le premier, qui ne peut plus agir.
- Vote, énigme, pause et reprise après coupure : couverts par les tests existants (`gateway.test.js`, `malbrume-socket.test.js`).

## 5. Problèmes ouverts

| Réf. | Criticité | Constat | Remédiation proposée |
|---|---|---|---|
| A-01 | Corrigé (T-14) | Les écrans de jeu de la télé manquaient. Ils sont dans `packages/client-tv/src/game/` ; le workflow APK existe (T-10). `test/recette.test.js` vérifie qu'aucun choix n'est affiché pendant un vote, ni aucun secret reçu par un téléphone ou réponse d'énigme. | Reste à vérifier sur GitHub et sur un appareil : voir `recette.md`. |
| A-10 | Basse | `npm audit --omit=dev` (T-14) : 3 alertes « high » sur `ws`, via `engine.io-client`. Les navigateurs et la WebView utilisent leur propre WebSocket ; seuls les tests Node chargent ce `ws`. | Mettre à jour `socket.io-client` quand un correctif compatible sort. Ne pas lancer `npm audit fix --force`, qui rétrograde la bibliothèque. |
| A-02 | Moyenne (anti-triche) | La limite de 2 secondes ne suffit pas pour les petits codes : `s10_radio` n'a que 100 possibilités, soit environ 34 s à 6 joueurs avec un script (180 s disponibles). Chaque palier de Menace ne joue qu'une fois : après celui de 100, les erreurs ne coûtent plus rien. | Décision de conception : allonger le délai après N erreurs sur une énigme, ou allonger ces codes. |
| A-03 | Basse | Incohérence : le moteur et `docs/architecture.md` §6 autorisent un joueur mort à répondre aux énigmes ; le client téléphone le lui interdit. Le serveur permet aussi à un joueur mort d'acheter l'indice. | Trancher d'après le cahier des charges, puis aligner serveur ou téléphone. |
| A-04 | Basse | Pas de limite par adresse IP : le débit se contourne avec plusieurs sockets (devinette de codes de salle parmi 279 841, saturation avec 500 connexions maintenues). Un inconnu qui devine un code avant le lancement peut rejoindre ; l'hôte ne peut pas l'exclure. | Limiter par IP après vérification de `X-Forwarded-For` sur Render ; ajouter « exclure un joueur » dans le salon. |
| A-05 | Basse | `npm audit` non lancé (il envoie la liste des dépendances à un service externe). Versions relevées : express 4.22.3, socket.io 4.8.4, socket.io-parser 4.2.7, engine.io 6.6.13, ws 8.23.1. | Lancer `npm audit` ou activer Dependabot. |
| A-06 | Information | Les réponses figurent dans `adventures/catalog/*.json` : un dépôt public permet de les lire. | Dépôt privé, ou risque accepté. |
| A-07 | Information | La liste d'origines CORS ne filtre pas le transport WebSocket. Sans cookie de session, le risque est négligeable. | Aucune, ou `allowRequest` si un filtrage est voulu. |
| A-08 | Information | Pas de `Content-Security-Policy`. | En ajouter une une fois les deux clients construits et testés. |
| A-09 | Corrigé (T-20) | `packages/engine/test/zz_probe.test.js` était un fichier vide marqué « à supprimer » (1 test ignoré). | Fichier supprimé. |

## 6. Vérifier

```
npm test
npx vitest run packages/server/test/security.test.js
```

Résultat au moment de l'audit : 21 fichiers réussis et 1 ignoré, 292 tests réussis et 1 ignoré. Les 7 fins sont couvertes par `packages/engine/test/endings.test.js`.
