// Moteur de jeu : réducteur pur.
//   createRoomState({ code })            -> état initial (phase lobby)
//   applyAction(state, action, env)      -> { state, messages, error, ack }
// Aucune entrée/sortie, aucun Date.now() ni Math.random() : le temps vient de action.now,
// l'aléa de env.random, l'aventure de env.catalog. Aucune logique d'histoire ici :
// tout vient des données de l'aventure. Voir docs/architecture.md §2.1 et §4 à §7.

import { RULES, PACING, lineDurationMs, normalizeAnswer, ROOM } from './constants.js';
import { PHASES, PRE_GAME_PHASES, PAUSABLE_PHASES, SKIPPABLE_PHASES } from './phases.js';
import { getAdventure, normalizeNext, voteDurationMs, assignmentModes, summarizeAdventure } from './adventure.js';
import { evalCondition, selectAutoEnding, countSurvivors } from './conditions.js';
import {
  findPlayer,
  isPlayerAlive,
  roomStatePayload,
  playerStatePayload,
  characterStatePayload,
  adventureListPayload,
  expectedVoters,
  choicesForPlayer,
  voteTvView,
  votePlayerView,
  voteProgressPayload,
  puzzlePublicView,
  endingCharacters
} from './views.js';

/** Erreur métier : refus d'une action, renvoyé au client dans l'accusé. */
class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MESSAGES = {
  BAD_REQUEST: 'Requête invalide.',
  ROOM_FULL: 'La salle est complète.',
  GAME_IN_PROGRESS: 'La partie est déjà lancée.',
  NAME_INVALID: `Le prénom doit faire de 1 à ${ROOM.NAME_MAX_LENGTH} caractères.`,
  NAME_TAKEN: 'Ce prénom est déjà pris.',
  NOT_HOST: "Seul l'hôte peut faire cela.",
  WRONG_PHASE: "Impossible pour l'instant.",
  NOT_ENOUGH_PLAYERS: `Il faut au moins ${RULES.MIN_PLAYERS} joueurs.`,
  UNKNOWN_ADVENTURE: 'Aventure inconnue.',
  PLAYER_COUNT_MISMATCH: "Le nombre de joueurs ne convient pas à cette aventure.",
  CHARACTER_TAKEN: 'Ce personnage est déjà pris.',
  UNKNOWN_CHARACTER: 'Personnage inconnu.',
  NOT_ALLOWED: "Vous ne pouvez pas faire cela.",
  STALE: 'Cette étape est terminée.',
  HINT_UNAVAILABLE: "L'indice n'est pas disponible.",
  RATE_LIMITED: 'Attendez un peu avant de proposer une autre réponse.'
};

function fail(code, message) {
  throw new GameError(code, message ?? MESSAGES[code] ?? code);
}

// ---------------------------------------------------------------------------
// État initial
// ---------------------------------------------------------------------------

function emptyGame() {
  return {
    characters: {},
    flags: {},
    counters: {},
    menace: 0,
    firedThresholds: [],
    pendingThresholds: [],
    sceneId: null,
    scene: null,
    queue: [],
    narration: null,
    line: null,
    vote: null,
    voteResult: null,
    puzzle: null,
    death: null,
    deaths: [],
    secrets: {},
    publicSecrets: [],
    endingId: null,
    ending: null,
    timer: null,
    timerDeadline: null,
    pause: null,
    resumePhase: null
  };
}

/** État initial d'une salle (phase lobby). Sérialisable en JSON. */
export function createRoomState({ code } = {}) {
  return {
    code: code ?? null,
    phase: PHASES.LOBBY,
    stepId: 1,
    players: [],
    nextJoinOrder: 1,
    adventureId: null,
    assignMode: null,
    seq: { vote: 0, puzzle: 0, secret: 0, timer: 0 },
    ...emptyGame()
  };
}

// ---------------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------------

/**
 * Applique une action au state, sans le modifier.
 * @param {object} state
 * @param {{ type: string, now?: number, playerId?: string }} action
 * @param {{ catalog?: Map|object, random?: () => number }} env
 * @returns {{ state: object, messages: {to: any, event: string, payload: object}[], error: null|{code:string,message:string}, ack: object|null }}
 *   ack : champs supplémentaires de l'accusé de réception (ex. { correct } pour puzzle:answer).
 */
export function applyAction(state, action, env = {}) {
  if (!action || typeof action.type !== 'string' || !HANDLERS[action.type]) {
    return refusal(state, new GameError('BAD_REQUEST', MESSAGES.BAD_REQUEST));
  }
  const draft = structuredClone(state);
  const random = typeof env.random === 'function' ? env.random : () => 0;
  const ctx = {
    state: draft,
    env,
    adv: getAdventure(env.catalog, draft.adventureId),
    now: typeof action.now === 'number' ? action.now : 0,
    random,
    messages: [],
    ack: null
  };
  try {
    HANDLERS[action.type](ctx, action);
  } catch (e) {
    if (e instanceof GameError) return refusal(state, e);
    throw e;
  }
  return { state: draft, messages: ctx.messages, error: null, ack: ctx.ack };
}

function refusal(state, e) {
  return { state, messages: [], error: { code: e.code, message: e.message }, ack: null };
}

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function emit(ctx, to, event, payload) {
  ctx.messages.push({ to, event, payload });
}

function emitRoomState(ctx) {
  emit(ctx, 'room', 'room:state', roomStatePayload(ctx.state));
}

function emitPlayerState(ctx, playerId) {
  const payload = playerStatePayload(ctx.state, playerId);
  if (payload) emit(ctx, { playerId }, 'player:state', payload);
}

function setPhase(ctx, phase, { force = false } = {}) {
  const changed = ctx.state.phase !== phase;
  ctx.state.phase = phase;
  if (changed || force) emitRoomState(ctx);
}

function setTimer(ctx, durationMs) {
  const s = ctx.state;
  s.seq.timer += 1;
  s.timer = { id: `t${s.seq.timer}`, durationMs };
  s.timerDeadline = ctx.now + durationMs;
}

function clearTimer(ctx) {
  ctx.state.timer = null;
  ctx.state.timerDeadline = null;
}

function nextStep(ctx) {
  ctx.state.stepId += 1;
  return ctx.state.stepId;
}

/** Index aléatoire dans [0, n[ à partir de l'aléa injecté. */
function randomIndex(ctx, n) {
  const r = Number(ctx.random());
  const i = Math.floor((Number.isFinite(r) ? r : 0) * n);
  return Math.min(n - 1, Math.max(0, i));
}

function pick(ctx, list) {
  return list[randomIndex(ctx, list.length)];
}

function shuffle(ctx, list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randomIndex(ctx, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function requirePlayer(ctx, action) {
  const p = findPlayer(ctx.state, action.playerId);
  if (!p) fail('BAD_REQUEST', 'Joueur inconnu.');
  return p;
}

function requireHost(ctx, action) {
  const p = requirePlayer(ctx, action);
  if (!p.isHost) fail('NOT_HOST');
  return p;
}

function requirePhase(ctx, ...phases) {
  if (!phases.includes(ctx.state.phase)) fail('WRONG_PHASE');
}

function requireAdventure(ctx) {
  if (!ctx.adv) fail('UNKNOWN_ADVENTURE');
  return ctx.adv;
}

function playerOfCharacter(state, characterId) {
  return state.players.find((p) => p.characterId === characterId) ?? null;
}

function alivePlayers(state) {
  return state.players.filter((p) => p.characterId && isPlayerAlive(state, p));
}

function characterName(ctx, characterId) {
  return ctx.adv?.characters.find((c) => c.id === characterId)?.name ?? characterId;
}

/** Transmet le rôle d'hôte au joueur connecté le plus ancien (sinon au plus ancien). */
function transferHost(ctx, excludeId) {
  const s = ctx.state;
  const candidates = s.players.filter((p) => p.id !== excludeId).sort((a, b) => a.joinOrder - b.joinOrder);
  const next = candidates.find((p) => p.connected) ?? null;
  if (!next) return null;
  s.players.forEach((p) => {
    p.isHost = p.id === next.id;
  });
  return next;
}

// ---------------------------------------------------------------------------
// Menace
// ---------------------------------------------------------------------------

function changeMenace(ctx, delta, reason) {
  const s = ctx.state;
  const before = s.menace;
  s.menace = Math.min(RULES.MENACE_MAX, Math.max(RULES.MENACE_MIN, before + delta));
  const applied = s.menace - before;
  if (applied > 0) markThresholds(ctx);
  emit(ctx, 'room', 'menace:update', { menace: s.menace, delta: applied, reason });
}

/** Repère les paliers atteints (en montant) ; ils joueront au prochain changement de scène. */
function markThresholds(ctx) {
  const s = ctx.state;
  (ctx.adv?.menace?.thresholds || []).forEach((t, i) => {
    if (s.menace >= t.at && !s.firedThresholds.includes(i) && !s.pendingThresholds.includes(i)) {
      s.pendingThresholds.push(i);
    }
  });
}

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

function characterOfPlayer(state, playerId) {
  const p = findPlayer(state, playerId);
  return p?.characterId ?? null;
}

function resolveKillTargets(ctx, target, item) {
  const s = ctx.state;
  const alive = Object.keys(s.characters).filter((id) => s.characters[id].alive);
  switch (target) {
    case '@all':
      return alive;
    case '@random':
      return alive.length ? [pick(ctx, alive)] : [];
    case '@randomPlayed': {
      const played = alive.filter((id) => playerOfCharacter(s, id));
      return played.length ? [pick(ctx, played)] : [];
    }
    case '@decider': {
      const id = characterOfPlayer(s, item.decider);
      return id && s.characters[id]?.alive ? [id] : [];
    }
    case '@solver': {
      const id = characterOfPlayer(s, item.solver);
      return id && s.characters[id]?.alive ? [id] : [];
    }
    default:
      return s.characters[target]?.alive ? [target] : [];
  }
}

/** Destinataires (joueurs) d'une cible de secret. */
function resolveSecretPlayers(ctx, target, item) {
  const s = ctx.state;
  const living = alivePlayers(s);
  switch (target) {
    case '@all':
      return { players: living.map((p) => p.id), missing: living.length === 0 };
    case '@random':
    case '@randomPlayed':
      return living.length ? { players: [pick(ctx, living).id], missing: false } : { players: [], missing: true };
    case '@decider':
    case '@solver': {
      const pid = target === '@decider' ? item.decider : item.solver;
      const p = findPlayer(s, pid);
      return p && isPlayerAlive(s, p) && p.characterId ? { players: [p.id], missing: false } : { players: [], missing: true };
    }
    default: {
      const p = playerOfCharacter(s, target);
      return p && isPlayerAlive(s, p) ? { players: [p.id], missing: false } : { players: [], missing: true };
    }
  }
}

function deliverSecret(ctx, secret, item) {
  const s = ctx.state;
  const { players, missing } = resolveSecretPlayers(ctx, secret.to, item);
  let targets = players;
  if (missing) {
    const fallback = secret.fallback ?? 'randomPlayer';
    if (fallback === 'tv') {
      s.seq.secret += 1;
      const entry = { secretId: `s${s.seq.secret}`, text: secret.text };
      s.publicSecrets.push(entry);
      emit(ctx, 'tv', 'secret:public', { ...entry });
      return;
    }
    if (fallback === 'none') return;
    const living = alivePlayers(s);
    targets = living.length ? [pick(ctx, living).id] : [];
  }
  for (const pid of targets) {
    s.seq.secret += 1;
    const entry = { secretId: `s${s.seq.secret}`, text: secret.text };
    (s.secrets[pid] ||= []).push(entry);
    emit(ctx, { playerId: pid }, 'secret:reveal', { ...entry });
  }
}

/** Applique des effets dans l'ordre ; renvoie les étapes « death » à jouer. */
function applyEffects(ctx, effects, item) {
  const s = ctx.state;
  const deaths = [];
  for (const e of effects || []) {
    if (e.menace !== undefined) changeMenace(ctx, e.menace, 'effect');
    else if (e.setMenace !== undefined) changeMenace(ctx, e.setMenace - s.menace, 'effect');
    else if (e.setFlag !== undefined) s.flags[e.setFlag] = true;
    else if (e.clearFlag !== undefined) s.flags[e.clearFlag] = false;
    else if (e.counter !== undefined) {
      if (e.set !== undefined) s.counters[e.counter] = e.set;
      else s.counters[e.counter] = (s.counters[e.counter] ?? 0) + (e.add ?? 0);
    } else if (e.kill !== undefined) {
      for (const characterId of resolveKillTargets(ctx, e.kill, item)) {
        s.characters[characterId].alive = false;
        const playerId = playerOfCharacter(s, characterId)?.id ?? null;
        s.deaths.push({ characterId, playerId, sceneId: s.sceneId });
        deaths.push({ kind: 'death', characterId, text: e.text ?? null, media: e.media ?? null });
      }
    } else if (e.secret !== undefined) deliverSecret(ctx, e.secret, item);
  }
  return deaths;
}

// ---------------------------------------------------------------------------
// File d'étapes
// ---------------------------------------------------------------------------

function outcomeSteps(outcome, extra) {
  return [
    { kind: 'lines', lines: outcome.lines || [] },
    { kind: 'effects', effects: outcome.effects || [], ...extra },
    { kind: 'goto', next: outcome.next }
  ];
}

/** Dépile la file jusqu'à la prochaine étape qui attend (ligne, mort, vote, énigme, fin). */
function advance(ctx) {
  const s = ctx.state;
  s.narration = null;
  s.line = null;
  s.death = null;
  for (;;) {
    const item = s.queue.shift();
    if (!item) return endGame(ctx, null);
    if (item.kind === 'lines') {
      const lines = item.lines.filter((l) => evalCondition(l.condition, s));
      if (lines.length === 0) continue;
      s.narration = { lines: lines.map((l) => ({ speaker: l.speaker ?? null, text: l.text, mood: l.mood ?? null })), index: 0 };
      return showLine(ctx);
    }
    if (item.kind === 'effects') {
      s.queue.unshift(...applyEffects(ctx, item.effects, item));
      continue;
    }
    if (item.kind === 'death') return showDeath(ctx, item);
    if (item.kind === 'goto') return goNext(ctx, item.next);
    if (item.kind === 'open') {
      if (alivePlayers(s).length === 0) return endGame(ctx, null);
      return item.type === 'vote' ? openVote(ctx) : openPuzzle(ctx);
    }
  }
}

function goNext(ctx, next) {
  const s = ctx.state;
  const rule = normalizeNext(next).find((r) => evalCondition(r.when, s));
  if (rule?.ending !== undefined) return endGame(ctx, rule.ending);
  if (!rule || rule.autoEnding || alivePlayers(s).length === 0) return endGame(ctx, null);
  return enterScene(ctx, rule.scene);
}

function enterScene(ctx, sceneId) {
  const s = ctx.state;
  const adv = ctx.adv;
  const scene = adv.scenes[sceneId];
  s.sceneId = sceneId;
  s.vote = null;
  s.voteResult = null;
  s.puzzle = null;
  const stepId = nextStep(ctx);
  s.scene = {
    stepId,
    sceneId,
    type: scene.type,
    chapter: scene.chapter ?? null,
    title: scene.title ?? null,
    media: scene.media ? { background: null, music: null, ambience: null, sfx: null, ...scene.media } : null
  };
  emitRoomState(ctx);
  emit(ctx, 'room', 'scene:state', { ...s.scene });

  // Paliers de Menace franchis depuis le dernier changement de scène (dans l'ordre croissant).
  const thresholds = adv.menace?.thresholds || [];
  const pending = [...s.pendingThresholds].sort((a, b) => thresholds[a].at - thresholds[b].at);
  s.pendingThresholds = [];
  const queue = [];
  const thresholdLines = [];
  for (const i of pending) {
    s.firedThresholds.push(i);
    queue.push({ kind: 'effects', effects: thresholds[i].effects || [] });
    thresholdLines.push(...(thresholds[i].lines || []));
  }
  queue.push({ kind: 'effects', effects: scene.onEnter || [] });
  queue.push({ kind: 'lines', lines: [...thresholdLines, ...(scene.lines || [])] });
  if (scene.type === 'narration') queue.push({ kind: 'goto', next: scene.next });
  else queue.push({ kind: 'open', type: scene.type === 'choice' ? 'vote' : 'puzzle' });
  s.queue = queue;
  return advance(ctx);
}

// ---------------------------------------------------------------------------
// Narration et mort
// ---------------------------------------------------------------------------

function showLine(ctx) {
  const s = ctx.state;
  const { lines, index } = s.narration;
  const line = lines[index];
  const durationMs = lineDurationMs(line.text);
  s.line = { stepId: nextStep(ctx), index, total: lines.length, speaker: line.speaker, text: line.text, mood: line.mood, durationMs };
  setPhase(ctx, PHASES.NARRATION);
  emit(ctx, 'room', 'narration:line', { ...s.line });
  setTimer(ctx, durationMs);
}

function showDeath(ctx, item) {
  const s = ctx.state;
  const playerId = playerOfCharacter(s, item.characterId)?.id ?? null;
  s.death = {
    stepId: nextStep(ctx),
    characterId: item.characterId,
    playerId,
    name: characterName(ctx, item.characterId),
    text: item.text,
    media: item.media,
    survivors: countSurvivors(s),
    durationMs: PACING.DEATH_MS
  };
  setPhase(ctx, PHASES.DEATH, { force: true });
  emit(ctx, 'room', 'death:announce', { ...s.death });
  if (playerId) emitPlayerState(ctx, playerId);
  setTimer(ctx, PACING.DEATH_MS);
}

// ---------------------------------------------------------------------------
// Vote
// ---------------------------------------------------------------------------

function openVote(ctx) {
  const s = ctx.state;
  const adv = ctx.adv;
  const scene = adv.scenes[s.sceneId];
  s.seq.vote += 1;
  nextStep(ctx);

  // Choix ouverts : condition vraie ; un choix réservé exige un personnage joué et vivant.
  let choices = scene.choices.filter((c) => {
    if (!evalCondition(c.condition, s)) return false;
    if (c.onlyFor) {
      const p = playerOfCharacter(s, c.onlyFor);
      return Boolean(p) && isPlayerAlive(s, p);
    }
    return true;
  });
  if (choices.length === 0) choices = scene.choices.filter((c) => !c.onlyFor);
  if (choices.length === 0) choices = [...scene.choices];

  let solo = null;
  let forced = null; // 'random' ou id de choix imposé (soloFallback)
  if (scene.decidedBy) {
    const decider = playerOfCharacter(s, scene.decidedBy);
    if (decider && isPlayerAlive(s, decider)) {
      solo = { playerId: decider.id, characterId: scene.decidedBy };
      choices = choices.filter((c) => !c.onlyFor || c.onlyFor === scene.decidedBy);
    } else {
      const fb = scene.soloFallback ?? 'group';
      if (fb !== 'group') forced = fb;
    }
  }

  const durationMs = voteDurationMs(adv, scene);
  s.vote = {
    voteId: `v${s.seq.vote}`,
    sceneId: s.sceneId,
    prompt: scene.prompt,
    durationMs,
    solo,
    forced,
    closed: false,
    choices: choices.map((c) => ({ id: c.id, label: c.label, onlyFor: c.onlyFor ?? null })),
    ballots: {}
  };
  setTimer(ctx, durationMs);
  setPhase(ctx, PHASES.VOTE, { force: true });
  emit(ctx, 'tv', 'vote:open', voteTvView(s, { now: ctx.now }));
  for (const p of s.players) emit(ctx, { playerId: p.id }, 'vote:open', votePlayerView(s, p.id, { now: ctx.now }));

  if (forced) return closeVote(ctx, 'story');
}

/** Clôt le vote si tous les votants attendus ont voté (liste non vide). */
function maybeCloseVote(ctx) {
  const s = ctx.state;
  if (s.phase !== PHASES.VOTE || !s.vote || s.vote.closed) return;
  const expected = expectedVoters(s);
  if (expected.length > 0 && expected.every((id) => s.vote.ballots[id] !== undefined)) closeVote(ctx, 'all_voted');
}

function tiebreakFor(among) {
  if (among.length < 2) return null;
  return { animation: among.length === 2 ? 'coin' : 'roulette', among: [...among] };
}

/** Dépouillement : renvoie { winnerChoiceId, method, tiebreak }. */
function decideVote(ctx, reason) {
  const s = ctx.state;
  const v = s.vote;
  const open = v.choices;
  if (reason === 'story') {
    const imposed = open.find((c) => c.id === v.forced);
    if (imposed) return { winnerChoiceId: imposed.id, method: 'story', tiebreak: null };
    const pool = open.filter((c) => !c.onlyFor);
    const among = (pool.length ? pool : open).map((c) => c.id);
    return { winnerChoiceId: pick(ctx, among), method: 'story', tiebreak: among.length > 1 ? { animation: 'roulette', among } : null };
  }

  // Choix réservé sélectionné par son joueur : il décide seul (ADR-5).
  const reservedPicked = [];
  for (const [pid, choiceId] of Object.entries(v.ballots)) {
    const c = open.find((x) => x.id === choiceId);
    if (c?.onlyFor && characterOfPlayer(s, pid) === c.onlyFor && !reservedPicked.includes(c.id)) reservedPicked.push(c.id);
  }
  if (reservedPicked.length > 0) {
    return { winnerChoiceId: pick(ctx, reservedPicked), method: 'reserved', tiebreak: tiebreakFor(reservedPicked) };
  }

  const counts = new Map(open.map((c) => [c.id, 0]));
  for (const choiceId of Object.values(v.ballots)) {
    if (counts.has(choiceId)) counts.set(choiceId, counts.get(choiceId) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) {
    // « L'hésitation coûte cher » : tirage parmi tous les choix ouverts (hors réservés non choisis).
    const pool = open.filter((c) => !c.onlyFor);
    const among = (pool.length ? pool : open).map((c) => c.id);
    return { winnerChoiceId: pick(ctx, among), method: 'no_vote', tiebreak: tiebreakFor(among) };
  }
  const max = Math.max(...counts.values());
  const top = open.filter((c) => counts.get(c.id) === max).map((c) => c.id);
  if (top.length === 1) return { winnerChoiceId: top[0], method: 'majority', tiebreak: null };
  return { winnerChoiceId: pick(ctx, top), method: 'tie', tiebreak: tiebreakFor(top) };
}

function closeVote(ctx, reason) {
  const s = ctx.state;
  const v = s.vote;
  v.closed = true;
  clearTimer(ctx);
  const { winnerChoiceId, method, tiebreak } = decideVote(ctx, reason);

  const tally = v.choices
    .map((c) => {
      const playerIds = Object.keys(v.ballots).filter((pid) => v.ballots[pid] === c.id);
      return { choiceId: c.id, label: c.label, count: playerIds.length, playerIds, reserved: Boolean(c.onlyFor) };
    })
    .filter((t) => !t.reserved || t.count > 0 || t.choiceId === winnerChoiceId)
    .map(({ reserved, ...rest }) => rest);

  const durationMs = tiebreak ? PACING.REVEAL_TIEBREAK_MS : PACING.REVEAL_MS;
  emit(ctx, 'room', 'vote:closed', { voteId: v.voteId, reason });
  const stepId = nextStep(ctx);
  s.voteResult = { stepId, voteId: v.voteId, tally, winnerChoiceId, method, tiebreak, durationMs };
  setPhase(ctx, PHASES.REVEAL);
  emit(ctx, 'room', 'vote:result', structuredClone(s.voteResult));
  setTimer(ctx, durationMs);

  // Suite du choix gagnant : lignes, effets, morts, puis « next » évalué après les effets.
  const choice = ctx.adv.scenes[v.sceneId].choices.find((c) => c.id === winnerChoiceId);
  let decider = v.solo?.playerId ?? null;
  if (method === 'reserved') decider = Object.keys(v.ballots).find((pid) => v.ballots[pid] === winnerChoiceId) ?? null;
  s.queue = outcomeSteps(choice, { decider, solver: null });
}

// ---------------------------------------------------------------------------
// Énigme
// ---------------------------------------------------------------------------

function openPuzzle(ctx) {
  const s = ctx.state;
  const adv = ctx.adv;
  const pz = adv.scenes[s.sceneId].puzzle;
  s.seq.puzzle += 1;
  nextStep(ctx);

  const tvClues = (pz.tvClues || []).map((c) => ({ text: c.text, image: c.image ?? null }));
  const privateClues = {};
  for (const clue of pz.privateClues || []) {
    const entry = { text: clue.text, image: clue.image ?? null };
    const owner = playerOfCharacter(s, clue.for);
    if (owner && isPlayerAlive(s, owner)) {
      (privateClues[owner.id] ||= []).push(entry);
      continue;
    }
    const fallback = clue.fallback ?? 'randomPlayer';
    if (fallback === 'tv') tvClues.push(entry);
    else if (fallback === 'randomPlayer') {
      const living = alivePlayers(s);
      if (living.length) (privateClues[pick(ctx, living).id] ||= []).push(entry);
    }
  }

  const afterErrors = pz.hint?.afterErrors ?? RULES.HINT_AFTER_ERRORS;
  const durationMs = pz.timeLimitSeconds * 1000;
  s.puzzle = {
    puzzleId: `z${s.seq.puzzle}`,
    sceneId: s.sceneId,
    title: pz.title,
    prompt: pz.prompt,
    answerType: pz.answerType,
    answerLength: pz.answerLength ?? null,
    tvClues,
    privateClues,
    durationMs,
    errors: 0,
    hasHint: Boolean(pz.hint),
    hintText: pz.hint?.text ?? null,
    hintAvailable: Boolean(pz.hint) && afterErrors <= 0,
    hintTaken: false,
    afterErrors,
    hintCost: pz.hint?.menaceCost ?? adv.menace?.hintCost ?? RULES.HINT_MENACE_COST,
    wrongMenace: pz.wrongAnswerMenace ?? adv.menace?.wrongAnswer ?? RULES.WRONG_ANSWER_MENACE,
    lastAnswerAt: {}
  };
  setTimer(ctx, durationMs);
  setPhase(ctx, PHASES.PUZZLE, { force: true });
  emit(ctx, 'room', 'puzzle:open', puzzlePublicView(s, { now: ctx.now }));
  for (const [pid, clues] of Object.entries(privateClues)) {
    emit(ctx, { playerId: pid }, 'puzzle:private', { puzzleId: s.puzzle.puzzleId, privateClues: clues.map((c) => ({ ...c })) });
  }
}

function closePuzzle(ctx, outcome, solverPlayerId) {
  const s = ctx.state;
  const z = s.puzzle;
  const pz = ctx.adv.scenes[z.sceneId].puzzle;
  clearTimer(ctx);
  emit(ctx, 'room', 'puzzle:closed', { puzzleId: z.puzzleId, outcome, solverPlayerId });
  const branch = outcome === 'solved' ? pz.onSuccess : pz.onTimeout;
  s.queue = outcomeSteps(branch, { decider: null, solver: solverPlayerId });
  advance(ctx);
}

// ---------------------------------------------------------------------------
// Fin
// ---------------------------------------------------------------------------

function endGame(ctx, endingId) {
  const s = ctx.state;
  const adv = ctx.adv;
  const ending = (endingId && adv.endings.find((e) => e.id === endingId)) || selectAutoEnding(adv, s);
  clearTimer(ctx);
  s.queue = [];
  s.narration = null;
  s.line = null;
  s.vote = null;
  s.puzzle = null;
  s.death = null;
  s.endingId = ending.id;
  s.ending = {
    endingId: ending.id,
    title: ending.title,
    tone: ending.tone ?? null,
    // « Fin N sur T » (TV-14) : position dans le tableau endings de l'aventure.
    number: adv.endings.indexOf(ending) + 1,
    total: adv.endings.length,
    lines: ending.lines
      .filter((l) => evalCondition(l.condition, s))
      .map((l) => ({ speaker: l.speaker ?? null, text: l.text, mood: l.mood ?? null })),
    media: ending.media ?? null,
    characters: endingCharacters(s, adv)
  };
  setPhase(ctx, PHASES.ENDING, { force: true });
  emit(ctx, 'room', 'ending:show', structuredClone(s.ending));
}

// ---------------------------------------------------------------------------
// Gestionnaires d'actions
// ---------------------------------------------------------------------------

function validName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0 || trimmed.length > ROOM.NAME_MAX_LENGTH) return null;
  return trimmed;
}

function roomCapacity(ctx) {
  const advMax = ctx.adv && ctx.state.phase === PHASES.CHARACTER_ASSIGN ? ctx.adv.players.max : RULES.MAX_PLAYERS;
  return Math.min(RULES.MAX_PLAYERS, advMax);
}

function emitCharacterState(ctx) {
  if (ctx.adv) emit(ctx, 'room', 'character:state', characterStatePayload(ctx.state, ctx.adv));
}

const HANDLERS = {
  PLAYER_JOIN(ctx, action) {
    const s = ctx.state;
    if (typeof action.playerId !== 'string' || action.playerId.length === 0) fail('BAD_REQUEST');
    if (findPlayer(s, action.playerId)) fail('BAD_REQUEST', 'Joueur déjà présent.');
    if (!PRE_GAME_PHASES.includes(s.phase)) fail('GAME_IN_PROGRESS');
    const name = validName(action.name);
    if (!name) fail('NAME_INVALID');
    if (s.players.some((p) => p.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'))) fail('NAME_TAKEN');
    if (s.players.length >= roomCapacity(ctx)) fail('ROOM_FULL');
    s.players.push({
      id: action.playerId,
      name,
      characterId: null,
      connected: true,
      away: false,
      isHost: s.players.length === 0,
      joinOrder: s.nextJoinOrder
    });
    s.nextJoinOrder += 1;
    emitRoomState(ctx);
    if (s.phase === PHASES.CHARACTER_ASSIGN) emitCharacterState(ctx);
  },

  PLAYER_LEAVE(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    if (!PRE_GAME_PHASES.includes(s.phase) && s.phase !== PHASES.ENDING) fail('WRONG_PHASE');
    s.players = s.players.filter((x) => x.id !== p.id);
    delete s.secrets[p.id];
    let newHost = null;
    if (p.isHost) {
      newHost = transferHost(ctx, p.id);
      if (!newHost && s.players.length > 0) {
        newHost = [...s.players].sort((a, b) => a.joinOrder - b.joinOrder)[0];
        newHost.isHost = true;
      }
    }
    emitRoomState(ctx);
    if (s.phase === PHASES.CHARACTER_ASSIGN) emitCharacterState(ctx);
    if (newHost) emitPlayerState(ctx, newHost.id);
  },

  PLAYER_CONNECTION(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    if (typeof action.connected !== 'boolean') fail('BAD_REQUEST');
    p.connected = action.connected;
    if (action.connected) p.away = false;
    emitRoomState(ctx);
    if (s.phase === PHASES.VOTE && s.vote) emit(ctx, 'room', 'vote:progress', voteProgressPayload(s));
  },

  PLAYER_AWAY(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    if (p.connected || p.away) return; // revenu entre-temps, ou déjà absent
    p.away = true;
    emitRoomState(ctx);
    if (s.phase === PHASES.VOTE && s.vote) {
      emit(ctx, 'room', 'vote:progress', voteProgressPayload(s));
      maybeCloseVote(ctx);
    }
  },

  HOST_TIMEOUT(ctx, action) {
    const p = requirePlayer(ctx, action);
    if (!p.isHost || p.connected) return;
    const next = transferHost(ctx, p.id);
    if (!next) return;
    emitRoomState(ctx);
    emitPlayerState(ctx, p.id);
    emitPlayerState(ctx, next.id);
  },

  OPEN_ADVENTURES(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.LOBBY);
    if (s.players.length < RULES.MIN_PLAYERS) fail('NOT_ENOUGH_PLAYERS');
    setPhase(ctx, PHASES.ADVENTURE_SELECT);
    emit(ctx, 'room', 'adventure:list', adventureListPayload(ctx.env.catalog));
  },

  BACK(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.ADVENTURE_SELECT, PHASES.CHARACTER_ASSIGN);
    if (s.phase === PHASES.ADVENTURE_SELECT) {
      setPhase(ctx, PHASES.LOBBY);
      return;
    }
    s.adventureId = null;
    s.assignMode = null;
    s.players.forEach((p) => {
      p.characterId = null;
    });
    setPhase(ctx, PHASES.ADVENTURE_SELECT);
    emit(ctx, 'room', 'adventure:list', adventureListPayload(ctx.env.catalog));
  },

  SELECT_ADVENTURE(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.ADVENTURE_SELECT);
    const adv = getAdventure(ctx.env.catalog, action.adventureId);
    if (!adv) fail('UNKNOWN_ADVENTURE');
    if (s.players.length < adv.players.min || s.players.length > adv.players.max) fail('PLAYER_COUNT_MISMATCH');
    ctx.adv = adv;
    s.adventureId = adv.id;
    s.assignMode = assignmentModes(adv).includes('choice') ? 'choice' : 'random';
    s.players.forEach((p) => {
      p.characterId = null;
    });
    setPhase(ctx, PHASES.CHARACTER_ASSIGN);
    emit(ctx, 'room', 'adventure:selected', { adventure: summarizeAdventure(adv) });
    emitCharacterState(ctx);
  },

  SET_ASSIGN_MODE(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.CHARACTER_ASSIGN);
    const adv = requireAdventure(ctx);
    if (!assignmentModes(adv).includes(action.mode)) fail('BAD_REQUEST', "Mode d'attribution non proposé.");
    s.assignMode = action.mode;
    s.players.forEach((p) => {
      p.characterId = null;
    });
    emitRoomState(ctx);
    emitCharacterState(ctx);
  },

  CHOOSE_CHARACTER(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    requirePhase(ctx, PHASES.CHARACTER_ASSIGN);
    const adv = requireAdventure(ctx);
    if (s.assignMode !== 'choice') fail('NOT_ALLOWED');
    const characterId = action.characterId ?? null;
    if (characterId !== null) {
      if (!adv.characters.some((c) => c.id === characterId)) fail('UNKNOWN_CHARACTER');
      const holder = playerOfCharacter(s, characterId);
      if (holder && holder.id !== p.id) fail('CHARACTER_TAKEN');
    }
    p.characterId = characterId;
    emitRoomState(ctx);
    emitCharacterState(ctx);
    emitPlayerState(ctx, p.id);
  },

  START(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.CHARACTER_ASSIGN);
    const adv = requireAdventure(ctx);
    if (s.players.length < RULES.MIN_PLAYERS) fail('NOT_ENOUGH_PLAYERS');
    if (s.players.length < adv.players.min || s.players.length > adv.players.max) fail('PLAYER_COUNT_MISMATCH');

    // Attribution : tous au hasard en mode random ; sinon les joueurs sans personnage.
    if (s.assignMode === 'random') s.players.forEach((p) => (p.characterId = null));
    const ordered = [...s.players].sort((a, b) => a.joinOrder - b.joinOrder);
    let free = shuffle(
      ctx,
      adv.characters.map((c) => c.id).filter((id) => !s.players.some((p) => p.characterId === id))
    );
    for (const p of ordered) {
      if (!p.characterId) {
        p.characterId = free[0];
        free = free.slice(1);
      }
    }

    // Remise à zéro de la partie à partir des données de l'aventure.
    Object.assign(s, emptyGame());
    s.characters = Object.fromEntries(adv.characters.map((c) => [c.id, { alive: true }]));
    s.flags = Object.fromEntries(Object.entries(adv.flags || {}).map(([k, v]) => [k, v.default ?? false]));
    s.counters = Object.fromEntries(Object.entries(adv.counters || {}).map(([k, v]) => [k, v.default ?? 0]));
    s.menace = Math.min(RULES.MENACE_MAX, Math.max(RULES.MENACE_MIN, adv.menace?.initial ?? 0));
    s.players.forEach((p) => (s.secrets[p.id] = []));
    markThresholds(ctx);

    emitCharacterState(ctx);
    for (const p of s.players) emitPlayerState(ctx, p.id);
    emitRoomState(ctx);
    enterScene(ctx, adv.start);
  },

  SKIP(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    if (!SKIPPABLE_PHASES.includes(s.phase)) fail('WRONG_PHASE');
    if (action.stepId !== undefined && action.stepId !== s.stepId) fail('STALE');
    clearTimer(ctx);
    advance(ctx);
  },

  PAUSE(ctx, action) {
    const s = ctx.state;
    const host = requireHost(ctx, action);
    if (!PAUSABLE_PHASES.includes(s.phase)) fail('WRONG_PHASE');
    const timed = s.phase === PHASES.VOTE || s.phase === PHASES.PUZZLE;
    const remainingMs = timed ? Math.max(0, (s.timerDeadline ?? ctx.now) - ctx.now) : null;
    s.resumePhase = s.phase;
    s.pause = { remainingMs, byPlayerId: host.id };
    clearTimer(ctx);
    setPhase(ctx, PHASES.PAUSED);
    emit(ctx, 'room', 'game:paused', { resumePhase: s.resumePhase, remainingMs, byPlayerId: host.id });
  },

  RESUME(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.PAUSED);
    const phase = s.resumePhase;
    const remainingMs = s.pause?.remainingMs ?? null;
    s.resumePhase = null;
    s.pause = null;
    setPhase(ctx, phase);
    if (phase === PHASES.VOTE || phase === PHASES.PUZZLE) {
      setTimer(ctx, remainingMs ?? 0);
      emit(ctx, 'room', 'game:resumed', { phase, remainingMs });
      // Un votant a pu passer « absent » pendant la pause : tous les présents ont peut-être voté.
      if (phase === PHASES.VOTE) maybeCloseVote(ctx);
    } else {
      emit(ctx, 'room', 'game:resumed', { phase, remainingMs: null });
      if (phase === PHASES.NARRATION) {
        emit(ctx, 'room', 'narration:line', { ...s.line });
        setTimer(ctx, s.line.durationMs);
      } else if (phase === PHASES.REVEAL) setTimer(ctx, s.voteResult.durationMs);
      else if (phase === PHASES.DEATH) setTimer(ctx, s.death.durationMs);
    }
    // Un vote dont le temps était déjà écoulé se clôt à la reprise par TIMEOUT.
  },

  RESTART(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    requirePhase(ctx, PHASES.ENDING);
    Object.assign(s, emptyGame());
    s.adventureId = null;
    s.assignMode = null;
    s.players.forEach((p) => {
      p.characterId = null;
      p.away = false;
    });
    nextStep(ctx);
    setPhase(ctx, PHASES.LOBBY);
    for (const p of s.players) emitPlayerState(ctx, p.id);
  },

  VOTE(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    requirePhase(ctx, PHASES.VOTE);
    if (!s.vote || action.voteId !== s.vote.voteId || s.vote.closed) fail('STALE');
    if (!isPlayerAlive(s, p)) fail('NOT_ALLOWED', 'Votre personnage est mort.');
    if (!choicesForPlayer(s, p.id).some((c) => c.id === action.choiceId)) fail('NOT_ALLOWED');
    s.vote.ballots[p.id] = action.choiceId;
    emit(ctx, 'room', 'vote:progress', voteProgressPayload(s));
    maybeCloseVote(ctx);
  },

  ANSWER(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    requirePhase(ctx, PHASES.PUZZLE);
    const z = s.puzzle;
    if (!z || action.puzzleId !== z.puzzleId) fail('STALE');
    if (typeof action.answer !== 'string' || action.answer.length > 64) fail('BAD_REQUEST');
    const given = normalizeAnswer(action.answer);
    if (given.length === 0) fail('BAD_REQUEST', 'Réponse vide.');
    const last = z.lastAnswerAt[p.id];
    if (last !== undefined && ctx.now - last < RULES.ANSWER_COOLDOWN_MS) fail('RATE_LIMITED');
    z.lastAnswerAt[p.id] = ctx.now;

    const pz = ctx.adv.scenes[z.sceneId].puzzle;
    const correct = pz.answers.some((a) => normalizeAnswer(a) === given);
    ctx.ack = { correct };
    if (correct) return closePuzzle(ctx, 'solved', p.id);

    z.errors += 1;
    emit(ctx, 'room', 'puzzle:wrong', { puzzleId: z.puzzleId, playerId: p.id, answer: action.answer.trim(), errors: z.errors });
    changeMenace(ctx, z.wrongMenace, 'wrong_answer');
    if (z.hasHint && !z.hintAvailable && !z.hintTaken && z.errors >= z.afterErrors) {
      z.hintAvailable = true;
      emit(ctx, 'room', 'puzzle:hintAvailable', { puzzleId: z.puzzleId, menaceCost: z.hintCost });
    }
  },

  HINT(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    requirePhase(ctx, PHASES.PUZZLE);
    const z = s.puzzle;
    if (!z || action.puzzleId !== z.puzzleId) fail('STALE');
    if (!z.hintAvailable || z.hintTaken) fail('HINT_UNAVAILABLE');
    z.hintTaken = true;
    z.hintAvailable = false;
    emit(ctx, 'room', 'puzzle:hint', { puzzleId: z.puzzleId, text: z.hintText, menaceCost: z.hintCost, requestedBy: p.id });
    changeMenace(ctx, z.hintCost, 'hint');
  },

  TIMEOUT(ctx, action) {
    const s = ctx.state;
    if (!s.timer || action.timerId !== s.timer.id) fail('STALE');
    clearTimer(ctx);
    switch (s.phase) {
      case PHASES.NARRATION:
        s.narration.index += 1;
        if (s.narration.index < s.narration.lines.length) return showLine(ctx);
        return advance(ctx);
      case PHASES.VOTE:
        return closeVote(ctx, 'timeout');
      case PHASES.PUZZLE:
        return closePuzzle(ctx, 'timeout', null);
      case PHASES.REVEAL:
      case PHASES.DEATH:
        return advance(ctx);
      default:
        return undefined;
    }
  }
};
