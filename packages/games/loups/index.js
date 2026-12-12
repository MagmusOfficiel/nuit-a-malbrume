// Module de jeu « Les Loups de Malbrume » (contrat : packages/server/src/games.js).
// Adaptateur mince autour du moteur pur ./moteur.js ; le contenu (rôles, répartitions,
// narration) est dans ./content/loups.json. Protocole : docs/protocol.md §17.

import * as moteur from './moteur.js';

const settings = [
  {
    id: 'composition',
    label: 'Rôles',
    type: 'select',
    options: [
      { value: 'proposee', label: 'Répartition proposée selon le nombre de joueurs' },
      { value: 'personnalisee', label: "Rôles choisis par l'hôte" }
    ],
    default: 'proposee'
  },
  { id: 'loups', label: 'Nombre de loups (rôles choisis)', type: 'integer', min: 1, max: 4, default: 2 },
  { id: 'voyante', label: 'Voyante (rôles choisis)', type: 'boolean', default: true },
  { id: 'sorciere', label: 'Sorcière (rôles choisis)', type: 'boolean', default: true },
  { id: 'chasseur', label: 'Chasseur (rôles choisis)', type: 'boolean', default: true },
  { id: 'cupidon', label: 'Cupidon (rôles choisis)', type: 'boolean', default: false },
  { id: 'nuitSecondes', label: 'Durée de chaque étape de nuit (s)', type: 'integer', min: 15, max: 60, default: 25 },
  { id: 'debatSecondes', label: 'Temps de débat (s)', type: 'integer', min: 30, max: 300, default: 120 },
  { id: 'voteSecondes', label: 'Temps de vote (s)', type: 'integer', min: 30, max: 180, default: 120 }
];

const loups = {
  id: 'loups',
  name: 'Les Loups de Malbrume',
  description: 'Rôles cachés : la meute rôde la nuit, le village débat et vote le jour.',
  minPlayers: moteur.MIN_PLAYERS,
  maxPlayers: moteur.MAX_PLAYERS,
  durationMinutes: { min: 20, max: 40 },
  menuImage: 'images/loups/menu.jpg',
  settings,

  createState({ players, settings: chosen, now, random }) {
    return moteur.createGame({ players, settings: chosen, now, random });
  },

  actions: {
    CUPIDON: (state, action) => moteur.cupidon(state, action.playerId, action.data),
    VOYANTE: (state, action) => moteur.voyante(state, action.playerId, action.data),
    LOUPS: (state, action) => moteur.loups(state, action.playerId, action.data),
    POTION_VIE: (state, action) => moteur.potionVie(state, action.playerId),
    POTION_MORT: (state, action) => moteur.potionMort(state, action.playerId, action.data),
    CHASSEUR: (state, action, ctx) => moteur.chasseur(state, action.playerId, action.data, ctx.now),
    VOTE: (state, action, ctx) => moteur.voteJour(state, action.playerId, action.data, ctx.now, ctx.random, ctx.players),
    PASSER_DEBAT: (state, action, ctx) => moteur.passerDebat(state, action.playerId, ctx.now, ctx.players)
  },

  onTimeout(state, timerId, ctx) {
    const next = moteur.timeout(state, timerId, ctx.now, ctx.random);
    return next ? { state: next } : null;
  },

  onPlayersChanged(state, ctx) {
    const next = moteur.playersChanged(state, ctx.now, ctx.random, ctx.players);
    return next ? { state: next } : null;
  },

  publicView: (state) => moteur.publicView(state),
  privateView: (state, playerId) => moteur.privateView(state, playerId),
  isOver: (state) => state.over,
  scores: (state) => moteur.scores(state)
};

export default loups;
