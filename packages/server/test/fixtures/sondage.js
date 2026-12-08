// Module de jeu factice pour les tests de la plateforme : un « sondage » en quelques manches.
// Il respecte le contrat de module (packages/server/src/games.js) et utilise le moteur de vote
// commun (@malbrume/engine, vote.js). Chaque joueur reçoit un mot secret dans sa vue privée.

import { vote as voteEngine } from '@malbrume/engine';

const WORDS = ['LANTERNE', 'BOUSSOLE', 'FOUGERE', 'CORBEAU', 'GIROUETTE', 'CHAUDRON'];
const CHOICES = [
  { id: 'nord', label: 'Vers le nord' },
  { id: 'sud', label: 'Vers le sud' }
];

/** Votants attendus : connectés et non absents (comme dans l'aventure). */
function expectedVoters(state, ctx) {
  const present = new Set(ctx.players.filter((p) => p.connected || !p.away).map((p) => p.id));
  return state.vote.voterIds.filter((id) => present.has(id));
}

function openRound(state, now) {
  const round = state.round + 1;
  const vote = voteEngine.openVote({
    voteId: `r${round}`,
    choices: CHOICES,
    voterIds: state.playerIds,
    durationMs: state.durationMs,
    now
  });
  return { ...state, round, vote, timer: { id: `sondage-${round}`, durationMs: state.durationMs }, timerDeadline: vote.deadline };
}

function closeRound(state, ctx, reason) {
  const closed = voteEngine.closeVote(state.vote, { random: ctx.random, reason });
  const results = [...state.results, { round: state.round, ...closed.result }];
  const messages = [{ to: 'room', event: 'sondage:result', payload: { round: state.round, ...closed.result } }];
  let next = { ...state, vote: closed, results, timer: null, timerDeadline: null };
  if (state.round >= state.rounds) next = { ...next, over: true };
  else next = openRound(next, ctx.now);
  return { state: next, messages };
}

const sondage = {
  id: 'sondage',
  name: 'Sondage',
  description: 'Module factice des tests : un vote par manche.',
  minPlayers: 2,
  maxPlayers: 6,
  settings: [
    { id: 'rounds', label: 'Manches', type: 'integer', min: 1, max: 3, default: 1 },
    { id: 'durationSeconds', label: 'Temps de vote', type: 'integer', min: 10, max: 120, default: 30 }
  ],

  createState({ players, settings, now, random }) {
    const secrets = {};
    players.forEach((p, i) => {
      secrets[p.id] = WORDS[(voteEngine.randomIndex(random, WORDS.length) + i) % WORDS.length];
    });
    const base = {
      playerIds: players.map((p) => p.id),
      rounds: settings.rounds,
      durationMs: settings.durationSeconds * 1000,
      round: 0,
      vote: null,
      results: [],
      secrets,
      over: false,
      timer: null,
      timerDeadline: null
    };
    return { state: openRound(base, now), messages: [] };
  },

  actions: {
    VOTE(state, action, ctx) {
      if (state.over || !state.vote) return { state, error: { code: 'WRONG_PHASE', message: 'Pas de vote ouvert.' } };
      if (typeof action.data.choiceId !== 'string') return { state, error: { code: 'BAD_REQUEST', message: 'Choix manquant.' } };
      const { vote, error } = voteEngine.castVote(state.vote, action.playerId, action.data.choiceId);
      if (error) return { state, error };
      const next = { ...state, vote };
      if (voteEngine.isComplete(vote, expectedVoters(next, ctx))) return closeRound(next, ctx, 'all_voted');
      return { state: next, messages: [] };
    }
  },

  onTimeout(state, timerId, ctx) {
    if (!state.timer || state.timer.id !== timerId || state.over) return null;
    return closeRound(state, ctx, 'timeout');
  },

  onPlayersChanged(state, ctx) {
    if (state.over || !state.vote || state.vote.closed) return null;
    if (voteEngine.isComplete(state.vote, expectedVoters(state, ctx))) return closeRound(state, ctx, 'all_voted');
    return null;
  },

  publicView(state) {
    return {
      round: state.round,
      rounds: state.rounds,
      voteId: state.vote?.voteId ?? null,
      choices: CHOICES,
      voted: state.vote ? voteEngine.votedIds(state.vote) : [],
      deadline: state.timerDeadline,
      results: state.results,
      over: state.over
    };
  },

  privateView(state, playerId) {
    if (!state.playerIds.includes(playerId)) return null;
    return { secretWord: state.secrets[playerId], myChoiceId: state.vote?.ballots[playerId] ?? null };
  },

  isOver(state) {
    return state.over;
  },

  /** 1 point par manche où le joueur a voté pour le choix gagnant. */
  scores(state) {
    const out = Object.fromEntries(state.playerIds.map((id) => [id, 0]));
    for (const r of state.results) {
      for (const t of r.tally) if (t.choiceId === r.winnerChoiceId) for (const pid of t.playerIds) out[pid] += 1;
    }
    return out;
  }
};

export default sondage;
