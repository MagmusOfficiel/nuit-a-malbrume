// Moteur pur de « L'Imposteur » : ni I/O, ni Date.now(), ni Math.random().
// L'horloge (`now`) et l'aléa (`random`) sont injectés ; chaque fonction renvoie un nouvel état.
//
// Rôles : les civils reçoivent le mot des civils, les imposteurs un mot proche, Mr. White aucun mot.
// Seul Mr. White connaît son rôle : un civil et un imposteur voient seulement un mot.
//
// Déroulement d'une partie (plusieurs parties possibles, points cumulés) :
//   decouverte (chacun regarde son mot, « J'ai vu » ou minuteur)
//   -> parole (ordre de parole tiré au hasard à chaque manche)
//   -> vote (moteur de vote commun, clos dès que tous les vivants présents ont voté)
//   -> [mrwhite : Mr. White éliminé tape le mot des civils]
//   -> revelation (rôle de l'éliminé) -> parole (manche suivante) ... jusqu'à la victoire
//   -> bilan (fin d'une partie) -> decouverte (partie suivante) ... -> fin.
//
// Règle de discrétion : la vue publique (télé et toute la salle) ne contient jamais aucun mot,
// ni le thème de la paire, ni le rôle d'un joueur encore en jeu.

import { vote as voteEngine } from '@malbrume/engine';
import { CONTENT } from './contenu.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 15;
export const ROLES = ['civil', 'imposteur', 'mrwhite'];
export const DIFFICULTES = ['facile', 'moyen', 'difficile'];
export const TOUS = 'tous';
export const GUESS_MAX_LENGTH = 40;

const SECONDS = 1000;
/** Durées fixes (secondes). La durée du vote est un réglage de l'hôte. */
export const DUREES = Object.freeze({
  decouverte: 30,
  paroleBase: 30,
  paroleParJoueur: 15,
  revelation: 8,
  mrwhite: 45,
  bilan: 15
});

/** Barème par partie gagnée. */
export const POINTS = Object.freeze({ civil: 2, imposteur: 3, mrwhite: 3, mrwhiteDevine: 4 });

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function fail(state, code, message) {
  return { state, error: { code, message } };
}

/** Mélange de Fisher-Yates avec l'aléa injecté. */
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = voteEngine.randomIndex(random, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Forme comparable d'un mot : sans accents, sans casse, ligatures dépliées, ponctuation légère
 * (tiret, apostrophe, point) et espaces multiples ramenés à un seul espace.
 */
export function normaliser(mot) {
  if (typeof mot !== 'string') return '';
  return mot
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[-_'’.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Le mot proposé par Mr. White est-il celui des civils (accents et casse ignorés) ? */
export function sameWord(a, b) {
  const na = normaliser(a);
  return na.length > 0 && na === normaliser(b);
}

function alive(state) {
  return state.playerIds.filter((id) => state.alive[id]);
}

function isUndercover(state, id) {
  return state.roles[id] === 'imposteur' || state.roles[id] === 'mrwhite';
}

/** Passe à une phase minutée. L'identifiant du minuteur est unique pour toute la partie. */
function schedule(state, phase, durationMs, now) {
  const seq = state.seq + 1;
  const id = `${phase}-${seq}`;
  return { ...state, phase, seq, timer: { id, durationMs }, timerDeadline: now + durationMs };
}

// ---------------------------------------------------------------------------
// Composition et paires
// ---------------------------------------------------------------------------

/**
 * Nombre de civils, d'imposteurs et de Mr. White pour `count` joueurs.
 * Il faut au moins un infiltré (imposteur ou Mr. White), au moins deux civils, et plus de civils
 * que d'infiltrés au départ.
 * @returns {{ composition: { civil: number, imposteur: number, mrwhite: number } } | { error: { code: string, message: string } }}
 */
export function buildComposition(settings = {}, count) {
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
    return { error: { code: 'PLAYER_COUNT_MISMATCH', message: `L'Imposteur se joue de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.` } };
  }
  const imposteur = settings.imposteurs ?? 1;
  const mrwhite = settings.mrWhite ? 1 : 0;
  if (!Number.isInteger(imposteur) || imposteur < 0) return { error: { code: 'BAD_REQUEST', message: "Nombre d'imposteurs invalide." } };
  const infiltres = imposteur + mrwhite;
  if (infiltres === 0) return { error: { code: 'BAD_REQUEST', message: 'Il faut au moins un imposteur ou Mr. White.' } };
  const civil = count - infiltres;
  if (civil < 2 || civil <= infiltres) {
    return {
      error: {
        code: 'BAD_REQUEST',
        message: `Trop d'imposteurs pour ${count} joueurs : il faut plus de civils que d'imposteurs et de Mr. White réunis.`
      }
    };
  }
  return { composition: { civil, imposteur, mrwhite } };
}

/** Paires compatibles avec les réglages (thème, difficulté), hors paires déjà jouées. */
export function candidatePairs(settings = {}, usedIds = [], paires = CONTENT.paires) {
  const used = new Set(usedIds);
  const theme = settings.theme ?? TOUS;
  const difficulte = settings.difficulte ?? TOUS;
  return paires.filter(
    (p) => !used.has(p.id) && (theme === TOUS || p.theme === theme) && (difficulte === TOUS || p.difficulte === difficulte)
  );
}

/**
 * Tire une paire au hasard. Si aucune paire ne correspond (filtre trop strict ou toutes jouées),
 * la difficulté puis le thème sont relâchés, puis les paires déjà jouées sont réautorisées.
 */
export function pickPair(settings = {}, usedIds = [], random, paires = CONTENT.paires) {
  const attempts = [
    [settings, usedIds],
    [{ ...settings, difficulte: TOUS }, usedIds],
    [{ ...settings, difficulte: TOUS, theme: TOUS }, usedIds],
    [{ ...settings, difficulte: TOUS, theme: TOUS }, []]
  ];
  for (const [s, used] of attempts) {
    const pool = candidatePairs(s, used, paires);
    if (pool.length) {
      const p = voteEngine.pickRandom(random, pool);
      return { id: p.id, theme: p.theme, difficulte: p.difficulte, civil: p.civil, imposteur: p.imposteur };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/**
 * @param {object} p
 * @param {{id: string, name: string}[]} p.players
 * @param {object} p.settings réglages validés (voir index.js)
 * @param {number} p.now
 * @param {() => number} p.random
 * @param {{id?: string, civil: string, imposteur: string}} [p.pair] paire imposée pour la 1re partie (tests)
 * @param {Record<string, string>} [p.roles] distribution imposée pour la 1re partie (tests)
 */
export function createGame({ players, settings = {}, now = 0, random, pair, roles, usedPairIds = [] }) {
  const ids = players.map((p) => p.id);
  const built = buildComposition(settings, ids.length);
  if (built.error) return { error: built.error };
  const state = {
    playerIds: ids,
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    composition: built.composition,
    options: {
      theme: settings.theme ?? TOUS,
      difficulte: settings.difficulte ?? TOUS,
      voteMs: (settings.voteSecondes ?? 60) * SECONDS,
      parties: settings.parties ?? 1
    },
    partie: 0,
    usedPairIds: [...usedPairIds],
    points: Object.fromEntries(ids.map((id) => [id, 0])),
    history: [],
    seq: 0,
    phase: null,
    pair: null,
    roles: {},
    alive: {},
    ready: [],
    tour: 0,
    ordre: [],
    vote: null,
    announcement: null,
    eliminated: [],
    winner: null,
    over: false,
    timer: null,
    timerDeadline: null
  };
  return startPartie(state, now, random, { pair, roles });
}

/** Nouvelle partie : nouvelle paire, nouveaux rôles, tout le monde en jeu. */
function startPartie(state, now, random, forced = {}) {
  const ids = state.playerIds;
  const pair = forced.pair
    ? { id: forced.pair.id ?? 'imposee', theme: forced.pair.theme ?? null, difficulte: forced.pair.difficulte ?? null, civil: forced.pair.civil, imposteur: forced.pair.imposteur }
    : pickPair(state.options, state.usedPairIds, random);
  if (!pair) return { error: { code: 'INTERNAL', message: 'Aucune paire de mots disponible.' } };
  let roles;
  if (forced.roles) {
    roles = { ...forced.roles };
    const counts = { civil: 0, imposteur: 0, mrwhite: 0 };
    for (const id of ids) if (ROLES.includes(roles[id])) counts[roles[id]] += 1;
    if (ids.some((id) => !ROLES.includes(roles[id])) || ROLES.some((r) => counts[r] !== state.composition[r])) {
      return { error: { code: 'BAD_REQUEST', message: 'Distribution des rôles incohérente.' } };
    }
  } else {
    const deck = [];
    for (const role of ROLES) for (let i = 0; i < state.composition[role]; i += 1) deck.push(role);
    const dealt = shuffle(deck, random);
    roles = Object.fromEntries(ids.map((id, i) => [id, dealt[i]]));
  }
  const next = {
    ...state,
    partie: state.partie + 1,
    usedPairIds: [...state.usedPairIds, pair.id],
    pair,
    roles,
    alive: Object.fromEntries(ids.map((id) => [id, true])),
    ready: [],
    tour: 0,
    ordre: [],
    vote: null,
    announcement: null,
    eliminated: [],
    winner: null
  };
  return { state: schedule(next, 'decouverte', DUREES.decouverte * SECONDS, now) };
}

// ---------------------------------------------------------------------------
// Manches
// ---------------------------------------------------------------------------

/** Durée de la parole : une base, plus un temps par joueur encore en jeu. */
export function paroleMs(state) {
  return (DUREES.paroleBase + DUREES.paroleParJoueur * alive(state).length) * SECONDS;
}

/** Nouvelle manche : ordre de parole tiré au hasard parmi les joueurs en jeu. */
function startParole(state, now, random) {
  const next = { ...state, tour: state.tour + 1, ordre: shuffle(alive(state), random), vote: null, announcement: null };
  return schedule(next, 'parole', paroleMs(next), now);
}

function openVote(state, now) {
  const ids = alive(state);
  const vote = voteEngine.openVote({
    voteId: `vote-${state.partie}-${state.tour}`,
    choices: ids.map((id) => ({ id, label: state.names[id] })),
    voterIds: ids,
    durationMs: state.options.voteMs,
    now
  });
  return schedule({ ...state, vote }, 'vote', state.options.voteMs, now);
}

/** Votants encore attendus : en jeu, et connectés ou pas encore déclarés absents. */
export function expectedVoters(state, players) {
  if (!state.vote) return [];
  if (!Array.isArray(players)) return state.vote.voterIds;
  const present = new Set(players.filter((p) => p.connected || !p.away).map((p) => p.id));
  return state.vote.voterIds.filter((id) => present.has(id));
}

/** Clôture du vote : l'éliminé quitte la partie ; Mr. White a encore une chance. */
function closeVote(state, now, random, reason) {
  const closed = voteEngine.closeVote(state.vote, { random, reason });
  const eliminatedId = closed.result.winnerChoiceId;
  const role = state.roles[eliminatedId];
  const next = {
    ...state,
    vote: closed,
    alive: { ...state.alive, [eliminatedId]: false },
    eliminated: [...state.eliminated, { id: eliminatedId, role, tour: state.tour }],
    announcement: {
      kind: 'elimination',
      tour: state.tour,
      eliminatedId,
      name: state.names[eliminatedId],
      role,
      result: closed.result,
      guess: null
    }
  };
  if (role === 'mrwhite') return schedule(next, 'mrwhite', DUREES.mrwhite * SECONDS, now);
  return schedule(next, 'revelation', DUREES.revelation * SECONDS, now);
}

/** Camp vainqueur de la partie en cours, ou null si elle continue. */
export function winnerOf(state) {
  const ids = alive(state);
  const infiltres = ids.filter((id) => isUndercover(state, id)).length;
  const civils = ids.length - infiltres;
  if (infiltres === 0) return { camp: 'civils', playerIds: state.playerIds.filter((id) => state.roles[id] === 'civil') };
  if (civils <= 1) return { camp: 'imposteurs', playerIds: state.playerIds.filter((id) => isUndercover(state, id)) };
  return null;
}

/** Points gagnés par chaque joueur pour une partie remportée par `winner`. */
export function partiePoints(state, winner) {
  const out = Object.fromEntries(state.playerIds.map((id) => [id, 0]));
  for (const id of winner.playerIds) {
    if (winner.camp === 'mrwhite') out[id] = POINTS.mrwhiteDevine;
    else out[id] = POINTS[state.roles[id]] ?? 0;
  }
  return out;
}

/** Fin d'une partie : points ajoutés, bilan (ou fin du jeu après la dernière partie). */
function finishPartie(state, winner, now) {
  const gained = partiePoints(state, winner);
  const points = { ...state.points };
  for (const [id, pts] of Object.entries(gained)) points[id] = (points[id] ?? 0) + pts;
  const history = [
    ...state.history,
    { partie: state.partie, winner, roles: { ...state.roles }, gained, eliminated: state.eliminated.map((e) => e.id) }
  ];
  const next = { ...state, points, history, winner, vote: null };
  if (state.partie >= state.options.parties) {
    return { ...next, phase: 'fin', over: true, timer: null, timerDeadline: null };
  }
  return schedule(next, 'bilan', DUREES.bilan * SECONDS, now);
}

/** Après la révélation : victoire, ou manche suivante. */
function afterRevelation(state, now, random) {
  const winner = winnerOf(state);
  if (winner) return finishPartie(state, winner, now);
  return startParole(state, now, random);
}

// ---------------------------------------------------------------------------
// Actions des joueurs
// ---------------------------------------------------------------------------

function isHost(players, playerId) {
  return Array.isArray(players) && players.some((p) => p.id === playerId && p.isHost);
}

/** Tous les joueurs en jeu et présents ont vu leur mot. */
function allReady(state, players) {
  const present = Array.isArray(players) ? new Set(players.filter((p) => p.connected || !p.away).map((p) => p.id)) : null;
  const expected = alive(state).filter((id) => !present || present.has(id));
  return expected.length > 0 && expected.every((id) => state.ready.includes(id));
}

/** « J'ai vu mon mot » : la parole commence dès que tout le monde est prêt. */
export function pret(state, playerId, now = 0, random, players) {
  if (state.over || state.phase !== 'decouverte') return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  if (!state.playerIds.includes(playerId)) return fail(state, 'NOT_ALLOWED', 'Joueur inconnu.');
  if (state.ready.includes(playerId)) return { state };
  const next = { ...state, ready: [...state.ready, playerId] };
  if (allReady(next, players)) return { state: startParole(next, now, random) };
  return { state: next };
}

/** Vote d'élimination (on ne vote pas contre soi-même ; on peut changer d'avis tant que le vote est ouvert). */
export function voter(state, playerId, data = {}, now = 0, random, players) {
  if (state.over || state.phase !== 'vote' || !state.vote) return fail(state, 'WRONG_PHASE', 'Le vote est terminé.');
  if (!state.alive[playerId]) return fail(state, 'NOT_ALLOWED', 'Les joueurs éliminés ne votent plus.');
  const targetId = data?.targetId;
  if (typeof targetId !== 'string') return fail(state, 'BAD_REQUEST', 'Choisissez un joueur.');
  if (targetId === playerId) return fail(state, 'BAD_REQUEST', 'Vous ne pouvez pas voter contre vous-même.');
  const { vote, error } = voteEngine.castVote(state.vote, playerId, targetId);
  if (error) return fail(state, error.code, error.message);
  const next = { ...state, vote };
  if (voteEngine.isComplete(vote, expectedVoters(next, players))) return { state: closeVote(next, now, random, 'all_voted') };
  return { state: next };
}

/** Mr. White éliminé tente le mot des civils : s'il trouve, il gagne la partie. */
export function deviner(state, playerId, data = {}, now = 0, random) {
  if (state.over || state.phase !== 'mrwhite') return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  if (state.announcement?.eliminatedId !== playerId || state.roles[playerId] !== 'mrwhite') {
    return fail(state, 'NOT_ALLOWED', 'Seul Mr. White éliminé peut proposer un mot.');
  }
  const mot = data?.mot;
  if (typeof mot !== 'string' || normaliser(mot).length === 0) return fail(state, 'BAD_REQUEST', 'Tapez un mot.');
  if (mot.length > GUESS_MAX_LENGTH) return fail(state, 'BAD_REQUEST', `Le mot ne doit pas dépasser ${GUESS_MAX_LENGTH} caractères.`);
  const correct = sameWord(mot, state.pair.civil);
  const next = { ...state, announcement: { ...state.announcement, guess: { correct } } };
  if (correct) return { state: finishPartie(next, { camp: 'mrwhite', playerIds: [playerId] }, now) };
  return { state: schedule(next, 'revelation', DUREES.revelation * SECONDS, now) };
}

/** L'hôte passe l'étape en cours (découverte, parole, révélation, bilan). */
export function passer(state, playerId, now = 0, random, players, data = {}) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (!isHost(players, playerId)) return fail(state, 'NOT_HOST', "Seul l'hôte peut passer cette étape.");
  // Double appui ou requête renvoyée : l'étape vue par l'hôte est déjà passée, on ne saute pas la suivante.
  if (typeof data?.phase === 'string' && data.phase !== state.phase) return fail(state, 'STALE', 'Cette étape est déjà passée.');
  switch (state.phase) {
    case 'decouverte':
      return { state: startParole(state, now, random) };
    case 'parole':
      return { state: openVote(state, now) };
    case 'revelation':
      return { state: afterRevelation(state, now, random) };
    case 'bilan':
      return startPartie(state, now, random);
    default:
      return fail(state, 'WRONG_PHASE', 'Cette étape ne se passe pas.');
  }
}

// ---------------------------------------------------------------------------
// Minuteurs et présence
// ---------------------------------------------------------------------------

/** Minuteur échu : renvoie le nouvel état, ou null si le minuteur est périmé. */
export function timeout(state, timerId, now, random) {
  if (state.over || !state.timer || state.timer.id !== timerId) return null;
  switch (state.phase) {
    case 'decouverte':
      return startParole(state, now, random);
    case 'parole':
      return openVote(state, now);
    case 'vote':
      return closeVote(state, now, random, 'timeout');
    case 'mrwhite':
      // Mr. White n'a rien proposé à temps : il a perdu sa chance.
      return schedule({ ...state, announcement: { ...state.announcement, guess: { correct: false, timeout: true } } }, 'revelation', DUREES.revelation * SECONDS, now);
    case 'revelation':
      return afterRevelation(state, now, random);
    case 'bilan': {
      const r = startPartie(state, now, random);
      return r.error ? null : r.state;
    }
    default:
      return null;
  }
}

/** Un joueur coupé ou absent ne bloque ni la découverte ni le vote. */
export function playersChanged(state, now, random, players) {
  if (state.over) return null;
  if (state.phase === 'decouverte' && allReady(state, players)) return startParole(state, now, random);
  if (state.phase === 'vote' && state.vote && !state.vote.closed && voteEngine.isComplete(state.vote, expectedVoters(state, players))) {
    return closeVote(state, now, random, 'all_voted');
  }
  return null;
}

// ---------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------

/** Les rôles de tous sont dévoilés en fin de partie ; sinon seuls ceux des éliminés. */
function roleVisible(state, id) {
  return state.phase === 'bilan' || state.phase === 'fin' || !state.alive[id];
}

/** Vue de la télé et de toute la salle : jamais aucun mot, ni rôle d'un joueur en jeu. */
export function publicView(state) {
  return {
    phase: state.phase,
    partie: state.partie,
    parties: state.options.parties,
    tour: state.tour,
    deadline: state.timerDeadline,
    composition: { ...state.composition },
    players: state.playerIds.map((id) => ({
      id,
      name: state.names[id],
      alive: Boolean(state.alive[id]),
      role: roleVisible(state, id) ? state.roles[id] : null,
      ready: state.ready.includes(id),
      points: state.points[id] ?? 0
    })),
    ordre: [...state.ordre],
    vote:
      state.phase === 'vote' && state.vote
        ? {
            voteId: state.vote.voteId,
            choices: state.vote.choices.map((c) => ({ ...c })),
            voted: voteEngine.votedIds(state.vote),
            deadline: state.vote.deadline
          }
        : null,
    announcement: state.announcement
      ? {
          kind: state.announcement.kind,
          tour: state.announcement.tour,
          eliminatedId: state.announcement.eliminatedId,
          name: state.announcement.name,
          role: state.announcement.role,
          result: state.announcement.result,
          guess: state.announcement.guess ? { correct: state.announcement.guess.correct, timeout: Boolean(state.announcement.guess.timeout) } : null
        }
      : null,
    winner: state.winner ? { camp: state.winner.camp, playerIds: [...state.winner.playerIds] } : null,
    history: state.history.map((h) => ({ partie: h.partie, winner: { camp: h.winner.camp, playerIds: [...h.winner.playerIds] }, gained: { ...h.gained } })),
    points: { ...state.points },
    over: state.over
  };
}

/** Le secret du joueur : son mot, ou « Tu es Mr. White ». Jamais son rôle s'il a un mot. */
function secretOf(state, playerId) {
  const role = state.roles[playerId];
  if (role === 'mrwhite') return { type: 'mrwhite' };
  return { type: 'mot', mot: role === 'imposteur' ? state.pair.imposteur : state.pair.civil };
}

/** Vue privée d'un joueur, envoyée à son seul socket. */
export function privateView(state, playerId) {
  if (!state.playerIds.includes(playerId) || !state.roles[playerId]) return null;
  const view = {
    me: { id: playerId, name: state.names[playerId], alive: Boolean(state.alive[playerId]) },
    phase: state.phase,
    partie: state.partie,
    tour: state.tour,
    deadline: state.timerDeadline,
    secret: secretOf(state, playerId),
    ready: state.ready.includes(playerId),
    vote: null,
    canGuess: false,
    reveal: null
  };
  if (state.phase === 'vote' && state.vote && state.alive[playerId]) {
    view.vote = {
      voteId: state.vote.voteId,
      choices: state.vote.choices.filter((c) => c.id !== playerId).map((c) => ({ ...c })),
      myChoiceId: state.vote.ballots[playerId] ?? null
    };
  }
  if (state.phase === 'mrwhite' && state.announcement?.eliminatedId === playerId) view.canGuess = true;
  if (state.phase === 'bilan' || state.phase === 'fin') {
    // Fin de partie : chacun découvre, sur son seul téléphone, les deux mots et son rôle.
    view.reveal = { role: state.roles[playerId], civil: state.pair.civil, imposteur: state.pair.imposteur };
  }
  return view;
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

/** Points cumulés sur toutes les parties de ce jeu. */
export function scores(state) {
  return { ...state.points };
}
