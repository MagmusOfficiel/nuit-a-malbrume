// Aventure de test des objets et des énigmes à indices combinés (v2), partagée par les tests du
// moteur (items.test.js) et les tests Socket.IO du serveur (items-socket.test.js).
// Personnages a, b, c, d ; dans les tests, seuls a (Alice) et b (Bruno) sont joués.
//   carnet : détenu par Alice au lancement ; indice privé « holderOf » de l'énigme.
//   cle    : trouvée par Bruno si le groupe choisit « fouiller » ; indice télé lié à l'objet.
//   lettre : trouvée par Alice avec l'action personnelle « chercher ».
//   photo  : détenue par Chloé, non jouée, repli « tv » : montrée d'office au lancement.

export const CARNET_EXAMINE = 'Dernière page : « lire l’année à l’envers ».';
export const CLE_EXAMINE = 'Gravé sur l’anneau : 7891.';
export const CLE_DESCRIPTION = 'Une petite clé de cadenas.';
export const CLE_TV_CLUE = 'Sur la clé montrée, un nombre gravé.';
export const CARNET_PRIVATE_CLUE = 'Le carnet dit : lire l’année à l’envers.';
export const CLE_PRIVATE_CLUE = 'Au dos de la clé : 7891.';
export const ANSWER = '1987';

export function itemsAdventure() {
  return {
    schemaVersion: 1,
    id: 'test-objets',
    title: 'Objets et énigmes',
    summary: 'Aventure de test des objets.',
    durationMinutes: { min: 1, max: 5 },
    players: { min: 2, max: 4 },
    characters: [
      { id: 'a', name: 'Alice', description: 'A' },
      { id: 'b', name: 'Bruno', description: 'B' },
      { id: 'c', name: 'Chloé', description: 'C' },
      { id: 'd', name: 'Dan', description: 'D' }
    ],
    items: [
      { id: 'carnet', name: 'Carnet du gardien', description: 'Un carnet relié de cuir.', examineText: CARNET_EXAMINE, holder: 'a' },
      { id: 'cle', name: 'Petite clé', description: CLE_DESCRIPTION, examineText: CLE_EXAMINE, image: 'cle-cadenas' },
      { id: 'lettre', name: 'Lettre froissée', description: 'Une lettre pliée en quatre.' },
      { id: 'photo', name: 'Photo de famille', description: 'Une photo jaunie.', holder: 'c', fallback: 'tv' }
    ],
    flags: { ouvert: {} },
    start: 'cuisine',
    scenes: {
      cuisine: {
        type: 'choice',
        title: 'La cuisine',
        prompt: 'Que faites-vous ?',
        timerSeconds: 60,
        choices: [
          {
            id: 'fouiller',
            label: 'Fouiller le tiroir',
            effects: [{ giveItem: 'cle', to: 'b', text: 'Tu ramasses une petite clé.' }],
            next: 'cadenas'
          },
          { id: 'sacrifier', label: 'Alice fait diversion dehors', effects: [{ kill: 'a', text: 'Alice ne revient pas.' }], next: 'cadenas' },
          { id: 'attendre', label: 'Attendre', next: 'cadenas' }
        ],
        personalActions: [
          {
            id: 'chercher',
            label: 'Je cherche sous la table',
            risk: 'faible',
            riskHint: 'Le parquet craque un peu.',
            for: 'a',
            outcomes: [{ announce: 'private', text: 'Une lettre traîne sous la table.', effects: [{ giveItem: 'lettre', to: '@actor' }] }]
          }
        ]
      },
      cadenas: {
        type: 'puzzle',
        lines: [{ text: 'Un cadenas bloque la trappe.' }],
        puzzle: {
          title: 'Le cadenas de la trappe',
          prompt: 'Quel est le code à 4 chiffres ?',
          answerType: 'code',
          answerLength: 4,
          answers: [ANSWER],
          tvClues: [
            { text: 'Un cadenas à quatre chiffres.' },
            { text: CLE_TV_CLUE, item: 'cle' },
            { text: 'Alice a connu le gardien.', about: 'a' },
            { text: 'La photo date de l’hiver où tout a commencé.', item: 'photo' }
          ],
          privateClues: [
            { holderOf: 'carnet', text: CARNET_PRIVATE_CLUE },
            { holderOf: 'cle', text: CLE_PRIVATE_CLUE, fallback: 'none' }
          ],
          timeLimitSeconds: 120,
          wrongAnswerMenace: 10,
          hint: { text: 'Retournez le nombre de la clé.', afterErrors: 3, menaceCost: 20 },
          onSuccess: { lines: [{ text: 'La trappe s’ouvre.' }], effects: [{ setFlag: 'ouvert' }], next: { autoEnding: true } },
          onTimeout: { effects: [{ kill: '@all', text: 'Le tueur entre.' }], next: { autoEnding: true } }
        }
      }
    },
    endings: [
      { id: 'sauves', title: 'Sauvés', lines: [{ text: 'Vous fuyez par la trappe.' }], condition: { flag: 'ouvert' } },
      { id: 'fin', title: 'Fin', lines: [{ text: 'Fin.' }] }
    ]
  };
}
