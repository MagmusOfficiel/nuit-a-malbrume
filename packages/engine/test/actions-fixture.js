// Aventure de test des actions personnelles (v2), partagée par les tests du moteur
// (personal-actions.test.js) et les tests Socket.IO du serveur (personal-actions-socket.test.js).
// Personnages a, b, c, d ; dans les tests, seuls a et b sont joués : c n'a pas de joueur.

export const PRIVATE_TEXT = 'Sous les torchons, tu trouves une petite clé.';
export const SECRET_TEXT = 'La clé porte le chiffre 42.';
export const TV_TEXT = 'Un tiroir tombe avec fracas.';

export function actionsAdventure() {
  return {
    schemaVersion: 1,
    id: 'test-actions',
    title: 'Actions personnelles',
    summary: 'Aventure de test des actions personnelles.',
    durationMinutes: { min: 1, max: 5 },
    players: { min: 2, max: 4 },
    characters: [
      { id: 'a', name: 'Alice', description: 'A' },
      { id: 'b', name: 'Bruno', description: 'B' },
      { id: 'c', name: 'Chloé', description: 'C' },
      { id: 'd', name: 'Dan', description: 'D' }
    ],
    items: [
      { id: 'cle', name: 'Petite clé', description: 'Une clé rouillée.', examineText: 'Gravée : 42.' },
      { id: 'lampe', name: 'Lampe', description: 'Une lampe frontale.', holder: 'b' }
    ],
    flags: { trouve: {} },
    start: 'salon',
    scenes: {
      salon: {
        type: 'choice',
        title: 'Le salon',
        prompt: 'Que faites-vous ?',
        timerSeconds: 60,
        choices: [
          { id: 'rester', label: 'Rester', next: 'suite' },
          { id: 'fuir', label: 'Fuir', next: 'suite' }
        ],
        personalActions: [
          {
            id: 'fouiller',
            label: 'Je fouille le buffet',
            risk: 'moyen',
            riskHint: 'Les tiroirs grincent.',
            outcomes: [
              {
                chance: 50,
                announce: 'private',
                text: PRIVATE_TEXT,
                effects: [
                  { giveItem: 'cle', to: '@actor', text: 'Tu glisses la clé dans ta poche.' },
                  { setFlag: 'trouve' },
                  { secret: { to: '@actor', text: SECRET_TEXT } }
                ]
              },
              { announce: 'tv', text: TV_TEXT, sfx: 'sfx_chute', effects: [{ menace: 15 }] }
            ]
          },
          {
            id: 'fenetre',
            label: 'Je regarde par la fenêtre',
            risk: 'eleve',
            riskHint: 'Quelqu’un regarde peut-être aussi.',
            for: 'a',
            outcomes: [{ announce: 'tv', text: 'Une main traverse la vitre.', effects: [{ wound: '@actor' }] }]
          },
          {
            id: 'sortir',
            label: 'Je sors seule',
            risk: 'eleve',
            riskHint: 'Dehors, il fait noir.',
            for: 'c',
            outcomes: [{ announce: 'tv', text: 'Chloé disparaît.', effects: [{ kill: '@actor' }] }]
          },
          {
            id: 'affronter',
            label: "J'affronte le tueur",
            risk: 'eleve',
            riskHint: 'Personne ne reviendrait de là.',
            for: 'b',
            outcomes: [{ announce: 'tv', text: 'Bruno sort affronter le tueur.', effects: [{ kill: '@actor', text: 'Bruno ne revient pas.' }] }]
          },
          {
            id: 'eclairer',
            label: "J'éclaire le couloir",
            risk: 'faible',
            riskHint: 'La lumière peut attirer.',
            requiresItem: 'lampe',
            outcomes: [{ announce: 'private', text: 'Le couloir est vide.' }]
          }
        ]
      },
      suite: {
        type: 'narration',
        lines: [{ text: 'La nuit continue.' }],
        next: { autoEnding: true }
      }
    },
    endings: [{ id: 'fin', title: 'Fin', lines: [{ text: 'Fin.' }] }]
  };
}
