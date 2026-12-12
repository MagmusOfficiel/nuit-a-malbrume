// Module de jeu « Tournée générale » (contrat : packages/server/src/games.js).
// Adaptateur mince autour du moteur pur ./moteur.js ; les cartes sont dans ./content/cartes.json.
// Protocole : docs/protocol.md §21. Réservé aux plus de 18 ans : rien ne se joue tant que l'hôte
// n'a pas confirmé l'âge des joueurs (phase « accueil »).

import * as moteur from './moteur.js';

const settings = [
  { id: 'soft', label: 'Ambiance Soft', type: 'boolean', default: true },
  { id: 'delire', label: 'Ambiance Délire', type: 'boolean', default: true },
  { id: 'epice', label: 'Ambiance Épicé', type: 'boolean', default: false },
  { id: 'sansAlcool', label: 'Mode Sans alcool (gages et points)', type: 'boolean', default: false },
  { id: 'cartes', label: 'Nombre de cartes', type: 'integer', min: moteur.CARTES.min, max: moteur.CARTES.max, default: moteur.CARTES.defaut },
  {
    id: 'voteSecondes',
    label: 'Durée des votes (s)',
    type: 'integer',
    min: moteur.VOTE_SECONDES.min,
    max: moteur.VOTE_SECONDES.max,
    default: moteur.VOTE_SECONDES.defaut
  }
];

const tournee = {
  id: 'tournee',
  name: 'Tournée générale',
  description: 'Défis, votes, « je n’ai jamais » et règles virus. Réservé aux plus de 18 ans, mode Sans alcool disponible.',
  minPlayers: moteur.MIN_PLAYERS,
  maxPlayers: moteur.MAX_PLAYERS,
  durationMinutes: { min: 20, max: 45 },
  menuImage: 'images/tournee/menu.jpg',
  settings,

  createState({ players, settings: chosen, now, random }) {
    return moteur.createGame({ players, settings: chosen, now, random });
  },

  actions: {
    CONFIRMER: (state, action, ctx) => moteur.confirmer(state, action.playerId, action.data, ctx.now, ctx.random, ctx.players),
    SUIVANTE: (state, action, ctx) =>
      moteur.suivante(state, action.playerId, ctx.now, ctx.random, ctx.players, { numero: action.data?.numero }),
    REPONSE: (state, action, ctx) => moteur.repondre(state, action.playerId, action.data, ctx.now, ctx.random, ctx.players),
    POINTS: (state, action, ctx) => moteur.ajusterPoints(state, action.playerId, action.data, ctx.players),
    ARRETER: (state, action, ctx) => moteur.arreter(state, action.playerId, ctx.players)
  },

  // Actions permises à la télé (événement tv:action) : un appui sur la télécommande passe la carte.
  tvActions: {
    SUIVANTE: (state, action, ctx) =>
      moteur.suivante(state, null, ctx.now, ctx.random, ctx.players, { fromTv: true, numero: action.data?.numero })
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

export default tournee;
