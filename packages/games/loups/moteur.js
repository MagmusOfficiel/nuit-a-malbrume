// Moteur pur des « Loups de Malbrume » : ni I/O, ni Date.now(), ni Math.random().
// L'horloge (`now`) et l'aléa (`random`) sont injectés ; chaque fonction renvoie un nouvel état.
//
// Déroulement :
//   prelude (chacun découvre son rôle)
//   -> nuit : étapes à durée fixe [cupidon (1re nuit seulement)], voyante, loups, sorciere
//   -> aube (annonce des morts) -> [chasseur -> tir] -> debat -> vote -> verdict -> [chasseur -> tir]
//   -> nuit suivante ... jusqu'à la victoire (fin).
//
// Règle de discrétion : chaque étape de nuit dure exactement `nuitSecondes`, que le rôle soit en
// jeu ou non, vivant ou mort, qu'il agisse ou pas. Rien ne clôt une étape de nuit en avance.

import { vote as voteEngine } from '@malbrume/engine';
import { CONTENT } from './contenu.js';

export const ROLE_IDS = ['loup', 'villageois', 'voyante', 'sorciere', 'chasseur', 'cupidon'];
export const SPECIAL_ROLES = ['voyante', 'sorciere', 'chasseur', 'cupidon'];
export const FIRST_NIGHT_STEPS = ['cupidon', 'voyante', 'loups', 'sorciere'];
export const NIGHT_STEPS = ['voyante', 'loups', 'sorciere'];
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 12;

const ROLES = new Map(CONTENT.roles.map((r) => [r.id, r]));
const SECONDS = 1000;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function fail(state, code, message) {
  return { state, error: { code, message } };
}

/** Texte du narrateur, variables {nom}, {noms}, {role} remplacées. */
export function narrate(key, vars = {}) {
  let text = CONTENT.narration[key] ?? '';
  for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}

export function roleInfo(roleId) {
  const r = ROLES.get(roleId);
  return r ? { id: r.id, nom: r.nom, camp: r.camp, description: r.description, but: r.but } : null;
}

function roleName(roleId) {
  return ROLES.get(roleId)?.nom ?? roleId;
}

function alivePlayers(state) {
  return state.playerIds.filter((id) => state.alive[id]);
}

function isWolf(state, id) {
  return state.roles[id] === 'loup';
}

function nameList(state, ids) {
  return ids.map((id) => state.names[id]).join(', ');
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

/** Passe à une phase minutée. L'identifiant du minuteur est unique pour toute la partie. */
function schedule(state, phase, step, durationMs, now, narration) {
  const seq = state.seq + 1;
  const id = `${phase}${step ? `-${step}` : ''}-${seq}`;
  return { ...state, phase, step, seq, timer: { id, durationMs }, timerDeadline: now + durationMs, narration };
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

/**
 * Composition de la partie : répartition proposée du contenu JSON, ou rôles choisis par l'hôte.
 * @returns {{ composition: Record<string, number> } | { error: { code: string, message: string } }}
 */
export function buildComposition(settings, count) {
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
    return { error: { code: 'PLAYER_COUNT_MISMATCH', message: `Les Loups de Malbrume se jouent de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.` } };
  }
  if (!settings || settings.composition !== 'personnalisee') {
    return { composition: { ...CONTENT.repartitions[String(count)] } };
  }
  const loups = settings.loups ?? 1;
  if (!Number.isInteger(loups) || loups < 1) return { error: { code: 'BAD_REQUEST', message: 'Il faut au moins un loup.' } };
  const composition = { loup: loups, villageois: 0 };
  for (const role of SPECIAL_ROLES) composition[role] = settings[role] ? 1 : 0;
  const used = ROLE_IDS.reduce((sum, r) => sum + (composition[r] ?? 0), 0);
  if (used > count) return { error: { code: 'BAD_REQUEST', message: `Trop de rôles pour ${count} joueurs.` } };
  composition.villageois = count - used;
  if (loups * 2 >= count) {
    return { error: { code: 'BAD_REQUEST', message: 'Les loups doivent être moins nombreux que les villageois au départ.' } };
  }
  return { composition };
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
 * @param {Record<string, string>} [p.roles] distribution imposée (tests) : joueur -> rôle
 */
export function createGame({ players, settings = {}, now = 0, random, roles: forcedRoles }) {
  const ids = players.map((p) => p.id);
  const built = buildComposition(settings, ids.length);
  if (built.error) return { error: built.error };
  const { composition } = built;
  let roles;
  if (forcedRoles) {
    roles = { ...forcedRoles };
    const counts = {};
    for (const id of ids) counts[roles[id]] = (counts[roles[id]] ?? 0) + 1;
    if (ids.some((id) => !ROLES.has(roles[id])) || ROLE_IDS.some((r) => (counts[r] ?? 0) !== (composition[r] ?? 0))) {
      return { error: { code: 'BAD_REQUEST', message: 'Distribution des rôles incohérente.' } };
    }
  } else {
    const deck = [];
    for (const role of ROLE_IDS) for (let i = 0; i < (composition[role] ?? 0); i += 1) deck.push(role);
    const dealt = shuffle(deck, random);
    roles = Object.fromEntries(ids.map((id, i) => [id, dealt[i]]));
  }
  const state = {
    playerIds: ids,
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    roles,
    alive: Object.fromEntries(ids.map((id) => [id, true])),
    composition,
    durations: {
      stepMs: (settings.nuitSecondes ?? 25) * SECONDS,
      debateMs: (settings.debatSecondes ?? 120) * SECONDS,
      voteMs: (settings.voteSecondes ?? 120) * SECONDS
    },
    night: 0,
    day: 0,
    phase: null,
    step: null,
    stepIndex: 0,
    nightSteps: [],
    seq: 0,
    narration: null,
    lovers: null,
    cupidonDone: false,
    seer: [],
    seerThisNight: null,
    wolfVote: null,
    victimId: null,
    potions: { vie: true, mort: true },
    witch: { saved: false, killId: null },
    announcement: null,
    afterAnnounce: null,
    hunterQueue: [],
    hunter: null,
    dayVote: null,
    deaths: [],
    winner: null,
    over: false,
    timer: null,
    timerDeadline: null
  };
  return { state: schedule(state, 'prelude', null, CONTENT.durees.prelude * SECONDS, now, narrate('prelude')) };
}

// ---------------------------------------------------------------------------
// Morts, amoureux, chasseur, victoire
// ---------------------------------------------------------------------------

/** Tue les joueurs indiqués ; l'amoureux survivant meurt de chagrin ; le chasseur mort est mis en file. */
export function kill(state, entries) {
  const alive = { ...state.alive };
  const died = [];
  const queue = [...entries];
  while (queue.length) {
    const e = queue.shift();
    if (!alive[e.id]) continue;
    alive[e.id] = false;
    died.push(e);
    if (state.lovers && state.lovers.includes(e.id)) {
      const other = state.lovers.find((x) => x !== e.id);
      if (alive[other]) queue.push({ id: other, cause: 'chagrin' });
    }
  }
  const hunters = died.filter((d) => state.roles[d.id] === 'chasseur').map((d) => d.id);
  const deaths = [
    ...state.deaths,
    ...died.map((d) => ({ id: d.id, role: state.roles[d.id], cause: d.cause, night: state.night, day: state.day }))
  ];
  return { state: { ...state, alive, deaths, hunterQueue: [...state.hunterQueue, ...hunters] }, died };
}

/** Camp vainqueur, ou null si la partie continue. */
export function winnerOf(state) {
  const alive = alivePlayers(state);
  if (alive.length === 0) return { camp: 'personne', playerIds: [] };
  if (state.lovers && alive.length === 2 && state.lovers.every((id) => state.alive[id])) {
    return { camp: 'amoureux', playerIds: [...state.lovers] };
  }
  const wolves = alive.filter((id) => isWolf(state, id)).length;
  if (wolves === 0) return { camp: 'villageois', playerIds: state.playerIds.filter((id) => !isWolf(state, id)) };
  if (wolves >= alive.length - wolves) return { camp: 'loups', playerIds: state.playerIds.filter((id) => isWolf(state, id)) };
  return null;
}

function finish(state, winner) {
  return {
    ...state,
    phase: 'fin',
    step: null,
    winner,
    over: true,
    timer: null,
    timerDeadline: null,
    narration: narrate(`victoire_${winner.camp}`)
  };
}

/** Annonce publique d'une série de morts (le rôle des morts est révélé ; la cause d'une mort de nuit ne l'est pas). */
function publicDeaths(state, died, nightTime) {
  return died.map((d) => ({
    id: d.id,
    name: state.names[d.id],
    role: state.roles[d.id],
    cause: nightTime && d.cause !== 'chagrin' ? 'nuit' : d.cause
  }));
}

/** Après une annonce : tir du chasseur en attente, puis victoire, puis phase suivante. */
function afterAnnouncement(state, now) {
  if (state.hunterQueue.length) {
    const [hunterId, ...rest] = state.hunterQueue;
    const next = { ...state, hunterQueue: rest, hunter: { id: hunterId } };
    return schedule(next, 'chasseur', null, CONTENT.durees.chasseur * SECONDS, now, narrate('chasseur', { nom: state.names[hunterId] }));
  }
  const cleared = { ...state, hunter: null };
  const winner = winnerOf(cleared);
  if (winner) return finish(cleared, winner);
  if (cleared.afterAnnounce === 'nuit') return startNight(cleared, now);
  return schedule(cleared, 'debat', null, cleared.durations.debateMs, now, narrate('debat'));
}

// ---------------------------------------------------------------------------
// Nuit
// ---------------------------------------------------------------------------

function startNight(state, now) {
  const night = state.night + 1;
  const next = {
    ...state,
    night,
    nightSteps: night === 1 ? FIRST_NIGHT_STEPS : NIGHT_STEPS,
    seerThisNight: null,
    wolfVote: null,
    victimId: null,
    witch: { saved: false, killId: null },
    dayVote: null
  };
  return enterStep(next, 0, now);
}

function enterStep(state, index, now) {
  const step = state.nightSteps[index];
  let next = { ...state, stepIndex: index };
  if (step === 'loups') {
    const alive = alivePlayers(state);
    next = {
      ...next,
      wolfVote: voteEngine.openVote({
        voteId: `loups-${state.night}`,
        choices: alive.filter((id) => !isWolf(state, id)).map((id) => ({ id, label: state.names[id] })),
        voterIds: alive.filter((id) => isWolf(state, id)),
        durationMs: state.durations.stepMs,
        now
      })
    };
  }
  const text = index === 0 ? `${narrate('nuit')} ${narrate(`etape_${step}`)}` : narrate(`etape_${step}`);
  return schedule(next, 'nuit', step, state.durations.stepMs, now, text);
}

function endStep(state, now, random) {
  let next = state;
  if (state.step === 'loups' && state.wolfVote) {
    const closed = voteEngine.closeVote(state.wolfVote, { random, reason: 'timeout' });
    next = { ...next, wolfVote: closed, victimId: closed.result.winnerChoiceId };
  }
  if (next.stepIndex + 1 < next.nightSteps.length) return enterStep(next, next.stepIndex + 1, now);
  return dawn(next, now);
}

function dawn(state, now) {
  const entries = [];
  if (state.victimId && !state.witch.saved) entries.push({ id: state.victimId, cause: 'loups' });
  if (state.witch.killId && !entries.some((e) => e.id === state.witch.killId)) entries.push({ id: state.witch.killId, cause: 'sorciere' });
  const { state: after, died } = kill(state, entries);
  const deaths = publicDeaths(after, died, true);
  const next = {
    ...after,
    day: after.day + 1,
    announcement: { kind: 'aube', night: after.night, deaths },
    afterAnnounce: 'debat'
  };
  const text = deaths.length ? narrate('aube_morts', { noms: nameList(after, died.map((d) => d.id)) }) : narrate('aube_paisible');
  return schedule(next, 'aube', null, CONTENT.durees.aube * SECONDS, now, text);
}

// ---------------------------------------------------------------------------
// Jour
// ---------------------------------------------------------------------------

function openDayVote(state, now) {
  const alive = alivePlayers(state);
  const dayVote = voteEngine.openVote({
    voteId: `jour-${state.day}`,
    choices: alive.map((id) => ({ id, label: state.names[id] })),
    voterIds: alive,
    durationMs: state.durations.voteMs,
    now
  });
  return schedule({ ...state, dayVote }, 'vote', null, state.durations.voteMs, now, narrate('vote'));
}

function closeDayVote(state, now, random, reason) {
  const closed = voteEngine.closeVote(state.dayVote, { random, reason });
  const eliminatedId = closed.result.winnerChoiceId;
  const { state: after, died } = kill({ ...state, dayVote: closed }, [{ id: eliminatedId, cause: 'vote' }]);
  const deaths = publicDeaths(after, died, false);
  const next = {
    ...after,
    announcement: { kind: 'verdict', day: after.day, eliminatedId, result: closed.result, deaths },
    afterAnnounce: 'nuit'
  };
  let text = narrate('verdict', { nom: after.names[eliminatedId], role: roleName(after.roles[eliminatedId]) });
  const grief = died.filter((d) => d.cause === 'chagrin').map((d) => d.id);
  if (grief.length) text = `${text} ${narrate('chagrin', { noms: nameList(after, grief) })}`;
  return schedule(next, 'verdict', null, CONTENT.durees.verdict * SECONDS, now, text);
}

/** Votants du jour encore attendus : vivants, et connectés ou pas encore déclarés absents. */
export function expectedVoters(state, players) {
  if (!state.dayVote) return [];
  if (!Array.isArray(players)) return state.dayVote.voterIds;
  const present = new Set(players.filter((p) => p.connected || !p.away).map((p) => p.id));
  return state.dayVote.voterIds.filter((id) => present.has(id));
}

// ---------------------------------------------------------------------------
// Actions des joueurs
// ---------------------------------------------------------------------------

function checkTarget(state, targetId, { notSelf = null } = {}) {
  if (typeof targetId !== 'string' || !state.playerIds.includes(targetId)) return 'Joueur inconnu.';
  if (!state.alive[targetId]) return 'Ce joueur est déjà mort.';
  if (notSelf && targetId === notSelf) return 'Vous ne pouvez pas vous choisir.';
  return null;
}

/** Le joueur vivant a ce rôle et l'étape de nuit correspondante est en cours. */
function nightActor(state, playerId, role, step) {
  if (state.over || state.phase !== 'nuit' || state.step !== step) return 'WRONG_PHASE';
  if (state.roles[playerId] !== role || !state.alive[playerId]) return 'NOT_ALLOWED';
  return null;
}

const MESSAGES = {
  WRONG_PHASE: "Ce n'est pas le moment.",
  NOT_ALLOWED: "Vous ne pouvez pas faire cela."
};

function actorFail(state, code) {
  return fail(state, code, MESSAGES[code]);
}

export function cupidon(state, playerId, data = {}) {
  const code = nightActor(state, playerId, 'cupidon', 'cupidon');
  if (code) return actorFail(state, code);
  if (state.cupidonDone) return fail(state, 'NOT_ALLOWED', 'Les amoureux sont déjà liés.');
  const { premierId, secondId } = data;
  const problem = checkTarget(state, premierId) ?? checkTarget(state, secondId);
  if (problem) return fail(state, 'BAD_REQUEST', problem);
  if (premierId === secondId) return fail(state, 'BAD_REQUEST', 'Choisissez deux habitants différents.');
  return { state: { ...state, lovers: [premierId, secondId], cupidonDone: true } };
}

export function voyante(state, playerId, data = {}) {
  const code = nightActor(state, playerId, 'voyante', 'voyante');
  if (code) return actorFail(state, code);
  if (state.seerThisNight) return fail(state, 'NOT_ALLOWED', 'Vous avez déjà sondé un habitant cette nuit.');
  const problem = checkTarget(state, data.targetId, { notSelf: playerId });
  if (problem) return fail(state, 'BAD_REQUEST', problem);
  const vision = { night: state.night, targetId: data.targetId, role: state.roles[data.targetId] };
  return { state: { ...state, seer: [...state.seer, vision], seerThisNight: data.targetId } };
}

export function loups(state, playerId, data = {}) {
  const code = nightActor(state, playerId, 'loup', 'loups');
  if (code) return actorFail(state, code);
  if (typeof data.targetId !== 'string') return fail(state, 'BAD_REQUEST', 'Choisissez une proie.');
  const { vote, error } = voteEngine.castVote(state.wolfVote, playerId, data.targetId);
  if (error) return fail(state, error.code, error.message);
  return { state: { ...state, wolfVote: vote } };
}

export function potionVie(state, playerId) {
  const code = nightActor(state, playerId, 'sorciere', 'sorciere');
  if (code) return actorFail(state, code);
  if (!state.potions.vie) return fail(state, 'NOT_ALLOWED', 'La potion de vie est déjà utilisée.');
  if (!state.victimId) return fail(state, 'NOT_ALLOWED', "Personne n'a été attaqué cette nuit.");
  return { state: { ...state, potions: { ...state.potions, vie: false }, witch: { ...state.witch, saved: true } } };
}

export function potionMort(state, playerId, data = {}) {
  const code = nightActor(state, playerId, 'sorciere', 'sorciere');
  if (code) return actorFail(state, code);
  if (!state.potions.mort) return fail(state, 'NOT_ALLOWED', 'La potion de mort est déjà utilisée.');
  const problem = checkTarget(state, data.targetId, { notSelf: playerId });
  if (problem) return fail(state, 'BAD_REQUEST', problem);
  return { state: { ...state, potions: { ...state.potions, mort: false }, witch: { ...state.witch, killId: data.targetId } } };
}

export function chasseur(state, playerId, data = {}, now = 0) {
  if (state.over || state.phase !== 'chasseur') return actorFail(state, 'WRONG_PHASE');
  if (!state.hunter || state.hunter.id !== playerId) return actorFail(state, 'NOT_ALLOWED');
  const problem = checkTarget(state, data.targetId, { notSelf: playerId });
  if (problem) return fail(state, 'BAD_REQUEST', problem);
  const { state: after, died } = kill(state, [{ id: data.targetId, cause: 'chasseur' }]);
  const deaths = publicDeaths(after, died, false);
  const next = { ...after, announcement: { kind: 'tir', hunterId: playerId, deaths } };
  let text = narrate('tir', { noms: state.names[data.targetId] });
  const grief = died.filter((d) => d.cause === 'chagrin').map((d) => d.id);
  if (grief.length) text = `${text} ${narrate('chagrin', { noms: nameList(after, grief) })}`;
  return { state: schedule(next, 'tir', null, CONTENT.durees.tir * SECONDS, now, text) };
}

export function voteJour(state, playerId, data = {}, now = 0, random, players) {
  if (state.over || state.phase !== 'vote' || !state.dayVote) return actorFail(state, 'WRONG_PHASE');
  if (!state.alive[playerId]) return fail(state, 'NOT_ALLOWED', 'Les morts ne votent plus.');
  if (typeof data.targetId !== 'string') return fail(state, 'BAD_REQUEST', 'Choisissez un habitant.');
  const { vote, error } = voteEngine.castVote(state.dayVote, playerId, data.targetId);
  if (error) return fail(state, error.code, error.message);
  const next = { ...state, dayVote: vote };
  if (voteEngine.isComplete(vote, expectedVoters(next, players))) return { state: closeDayVote(next, now, random, 'all_voted') };
  return { state: next };
}

export function passerDebat(state, playerId, now = 0, players = []) {
  if (state.over || state.phase !== 'debat') return actorFail(state, 'WRONG_PHASE');
  const host = players.find((p) => p.id === playerId);
  if (!host || !host.isHost) return fail(state, 'NOT_HOST', "Seul l'hôte peut écourter le débat.");
  return { state: openDayVote(state, now) };
}

// ---------------------------------------------------------------------------
// Minuteurs et présence
// ---------------------------------------------------------------------------

/** Minuteur échu : renvoie le nouvel état, ou null si le minuteur est périmé. */
export function timeout(state, timerId, now, random) {
  if (state.over || !state.timer || state.timer.id !== timerId) return null;
  switch (state.phase) {
    case 'prelude':
      return startNight(state, now);
    case 'nuit':
      return endStep(state, now, random);
    case 'aube':
    case 'verdict':
    case 'tir':
    case 'chasseur':
      return afterAnnouncement(state, now);
    case 'debat':
      return openDayVote(state, now);
    case 'vote':
      return closeDayVote(state, now, random, 'timeout');
    default:
      return null;
  }
}

/** Un joueur coupé ou absent ne bloque pas le vote du jour. */
export function playersChanged(state, now, random, players) {
  if (state.over || state.phase !== 'vote' || !state.dayVote || state.dayVote.closed) return null;
  if (voteEngine.isComplete(state.dayVote, expectedVoters(state, players))) return closeDayVote(state, now, random, 'all_voted');
  return null;
}

// ---------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------

/** Vue de la télé et de toute la salle : aucun rôle de vivant avant la fin. */
export function publicView(state) {
  const revealAll = state.over;
  return {
    phase: state.phase,
    step: state.step,
    night: state.night,
    day: state.day,
    deadline: state.timerDeadline,
    narration: state.narration,
    composition: { ...state.composition },
    players: state.playerIds.map((id) => ({
      id,
      name: state.names[id],
      alive: state.alive[id],
      role: revealAll || !state.alive[id] ? state.roles[id] : null
    })),
    announcement: state.announcement,
    vote:
      state.phase === 'vote' && state.dayVote
        ? {
            voteId: state.dayVote.voteId,
            choices: state.dayVote.choices,
            voted: voteEngine.votedIds(state.dayVote),
            deadline: state.dayVote.deadline
          }
        : null,
    hunterId: state.phase === 'chasseur' && state.hunter ? state.hunter.id : null,
    winner: state.winner,
    roles: revealAll ? { ...state.roles } : null,
    lovers: revealAll && state.lovers ? [...state.lovers] : null,
    over: state.over
  };
}

function targetsOf(state, ids) {
  return ids.map((id) => ({ id, name: state.names[id] }));
}

/** Action de nuit proposée à ce joueur pendant l'étape en cours, ou null (écran de nuit neutre). */
function nightAction(state, playerId) {
  if (state.phase !== 'nuit' || !state.alive[playerId]) return null;
  const role = state.roles[playerId];
  const alive = alivePlayers(state);
  if (state.step === 'cupidon' && role === 'cupidon') {
    return { type: 'cupidon', targets: targetsOf(state, alive), done: state.cupidonDone, lovers: state.lovers ? [...state.lovers] : null };
  }
  if (state.step === 'voyante' && role === 'voyante') {
    const result = state.seerThisNight
      ? { id: state.seerThisNight, name: state.names[state.seerThisNight], role: state.roles[state.seerThisNight] }
      : null;
    return { type: 'voyante', targets: targetsOf(state, alive.filter((id) => id !== playerId)), result };
  }
  if (state.step === 'loups' && role === 'loup' && state.wolfVote) {
    return {
      type: 'loups',
      targets: state.wolfVote.choices.map((c) => ({ id: c.id, name: c.label })),
      ballots: state.wolfVote.voterIds.map((id) => ({ wolfId: id, name: state.names[id], targetId: state.wolfVote.ballots[id] ?? null })),
      myTargetId: state.wolfVote.ballots[playerId] ?? null
    };
  }
  if (state.step === 'sorciere' && role === 'sorciere') {
    return {
      type: 'sorciere',
      victim: state.victimId ? { id: state.victimId, name: state.names[state.victimId] } : null,
      potions: { ...state.potions },
      saved: state.witch.saved,
      killId: state.witch.killId,
      targets: targetsOf(state, alive.filter((id) => id !== playerId))
    };
  }
  return null;
}

/** Le chasseur mort garde ses secrets jusqu'à son tir (il ne doit pas viser en connaissant les rôles). */
function pendingHunter(state, playerId) {
  return state.hunterQueue.includes(playerId) || (state.phase === 'chasseur' && state.hunter?.id === playerId);
}

/** Vue privée d'un joueur, envoyée à son seul socket. */
export function privateView(state, playerId) {
  const roleId = state.roles[playerId];
  if (!roleId) return null;
  const view = {
    me: { id: playerId, name: state.names[playerId], roleId, role: roleInfo(roleId), alive: state.alive[playerId] },
    phase: state.phase,
    step: state.step,
    night: state.night,
    day: state.day,
    deadline: state.timerDeadline
  };
  if (state.lovers && state.lovers.includes(playerId)) {
    const other = state.lovers.find((id) => id !== playerId);
    view.amoureux = { id: other, name: state.names[other] };
  }
  if (roleId === 'loup') {
    view.meute = state.playerIds.filter((id) => isWolf(state, id)).map((id) => ({ id, name: state.names[id], alive: state.alive[id] }));
  }
  if (roleId === 'voyante') {
    view.visions = state.seer.map((v) => ({ night: v.night, id: v.targetId, name: state.names[v.targetId], role: v.role }));
  }
  if (roleId === 'sorciere') view.potions = { ...state.potions };

  if (state.over) {
    view.screen = 'fin';
    view.roles = state.playerIds.map((id) => ({ id, name: state.names[id], roleId: state.roles[id], alive: state.alive[id] }));
    view.lovers = state.lovers ? [...state.lovers] : null;
    return view;
  }
  if (state.phase === 'chasseur' && state.hunter?.id === playerId) {
    view.screen = 'action';
    view.action = { type: 'chasseur', targets: targetsOf(state, alivePlayers(state).filter((id) => id !== playerId)) };
    return view;
  }
  if (!state.alive[playerId] && !pendingHunter(state, playerId)) {
    // Spectateur : il voit tous les rôles mais n'agit plus.
    view.screen = 'spectateur';
    view.roles = state.playerIds.map((id) => ({ id, name: state.names[id], roleId: state.roles[id], alive: state.alive[id] }));
    view.lovers = state.lovers ? [...state.lovers] : null;
    return view;
  }
  if (state.phase === 'nuit') {
    const action = nightAction(state, playerId);
    // Écran neutre : même échéance que les joueurs actifs et même contenu pour tous les inactifs.
    if (action) {
      view.screen = 'action';
      view.action = action;
    } else view.screen = 'nuit';
    return view;
  }
  if (state.phase === 'vote' && state.dayVote && state.alive[playerId]) {
    view.screen = 'vote';
    view.vote = {
      voteId: state.dayVote.voteId,
      choices: state.dayVote.choices,
      myChoiceId: state.dayVote.ballots[playerId] ?? null
    };
    return view;
  }
  view.screen = state.phase === 'prelude' ? 'role' : 'jour';
  return view;
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

/** Barème : camp vainqueur 2 points, +1 s'il est en vie ; amoureux vainqueurs 3 points chacun. */
export function scores(state) {
  const out = Object.fromEntries(state.playerIds.map((id) => [id, 0]));
  if (!state.winner) return out;
  for (const id of state.winner.playerIds) {
    out[id] = state.winner.camp === 'amoureux' ? 3 : 2 + (state.alive[id] ? 1 : 0);
  }
  return out;
}
