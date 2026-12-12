// Module de jeu « L'Imposteur » (contrat : packages/server/src/games.js).
// Adaptateur mince autour du moteur pur ./moteur.js ; les paires de mots sont dans
// ./content/mots.json. Protocole : docs/protocol.md §19.

import * as moteur from './moteur.js';
import { CONTENT } from './contenu.js';

const settings = [
  { id: 'imposteurs', label: "Nombre d'imposteurs", type: 'integer', min: 0, max: 4, default: 1 },
  { id: 'mrWhite', label: 'Mr. White (joueur sans mot)', type: 'boolean', default: false },
  {
    id: 'theme',
    label: 'Thème des mots',
    type: 'select',
    options: [{ value: moteur.TOUS, label: 'Tous les thèmes' }, ...CONTENT.themes.map((t) => ({ value: t, label: t }))],
    default: moteur.TOUS
  },
  {
    id: 'difficulte',
    label: 'Difficulté',
    type: 'select',
    options: [
      { value: moteur.TOUS, label: 'Toutes' },
      { value: 'facile', label: 'Facile (mots bien distincts)' },
      { value: 'moyen', label: 'Moyenne' },
      { value: 'difficile', label: 'Difficile (mots presque identiques)' }
    ],
    default: moteur.TOUS
  },
  { id: 'voteSecondes', label: 'Durée du vote (s)', type: 'integer', min: 20, max: 180, default: 60 },
  { id: 'parties', label: 'Nombre de parties', type: 'integer', min: 1, max: 10, default: 3 }
];

const imposteur = {
  id: 'imposteur',
  name: "L'Imposteur",
  description: 'Chacun reçoit un mot secret… sauf que certains ont un mot différent. Démasquez-les !',
  minPlayers: moteur.MIN_PLAYERS,
  maxPlayers: moteur.MAX_PLAYERS,
  durationMinutes: { min: 10, max: 25 },
  menuImage: 'images/imposteur/menu.jpg',
  settings,

  createState({ players, settings: chosen, now, random, memory }) {
    return moteur.createGame({ players, settings: chosen, now, random, usedPairIds: memory?.usedPairIds ?? [] });
  },

  /** Ce que la salle retient entre deux jeux : les paires déjà jouées (pas de répétition immédiate). */
  remember: (state) => ({ usedPairIds: [...state.usedPairIds] }),

  actions: {
    PRET: (state, action, ctx) => moteur.pret(state, action.playerId, ctx.now, ctx.random, ctx.players),
    VOTE: (state, action, ctx) => moteur.voter(state, action.playerId, action.data, ctx.now, ctx.random, ctx.players),
    DEVINER: (state, action, ctx) => moteur.deviner(state, action.playerId, action.data, ctx.now, ctx.random),
    PASSER: (state, action, ctx) => moteur.passer(state, action.playerId, ctx.now, ctx.random, ctx.players, action.data)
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

export default imposteur;
