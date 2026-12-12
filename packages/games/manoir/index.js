// Module de jeu « Meurtre au manoir » (contrat : packages/server/src/games.js).
// Adaptateur mince autour du moteur pur ./moteur.js ; le contenu (suspects, armes, pièces, plan)
// est dans ./content/manoir.json. Protocole : docs/protocol.md §18.
//
// La solution, les mains et la carte montrée ne sortent que par privateView, vers le seul
// téléphone concerné : publicView (télé et salle) n'en contient jamais.

import * as moteur from './moteur.js';

const settings = [
  { id: 'des', label: 'Nombre de dés', type: 'integer', min: 1, max: 2, default: moteur.DEFAULTS.des },
  { id: 'tourSecondes', label: 'Durée d\'un tour (s)', type: 'integer', min: 30, max: 300, default: moteur.DEFAULTS.tourSecondes },
  {
    id: 'refutationSecondes',
    label: 'Temps pour montrer une carte (s)',
    type: 'integer',
    min: 15,
    max: 120,
    default: moteur.DEFAULTS.refutationSecondes
  }
];

const manoir = {
  id: 'manoir',
  name: 'Meurtre au manoir',
  description: 'Enquête au manoir Vasseur : qui, avec quoi, et dans quelle pièce ?',
  minPlayers: moteur.MIN_PLAYERS,
  maxPlayers: moteur.MAX_PLAYERS,
  durationMinutes: { min: 30, max: 60 },
  menuImage: 'images/manoir/menu.jpg',
  settings,

  createState({ players, settings: chosen, now, random }) {
    return moteur.createGame({ players, settings: chosen, now, random });
  },

  actions: {
    LANCER: (state, action, ctx) => moteur.lancer(state, action.playerId, ctx.random),
    PASSAGE: (state, action) => moteur.passage(state, action.playerId),
    DEPLACER: (state, action) => moteur.deplacer(state, action.playerId, action.data ?? {}),
    HYPOTHESE: (state, action, ctx) => moteur.hypothese(state, action.playerId, action.data ?? {}, ctx.now),
    MONTRER: (state, action, ctx) => moteur.montrer(state, action.playerId, action.data ?? {}, ctx.now),
    FINIR_TOUR: (state, action, ctx) => moteur.finirTour(state, action.playerId, ctx.now),
    ACCUSER: (state, action, ctx) => moteur.accuser(state, action.playerId, action.data ?? {}, ctx.now)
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

export default manoir;
