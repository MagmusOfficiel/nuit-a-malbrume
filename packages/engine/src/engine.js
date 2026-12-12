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
  voteResultPlayerView,
  puzzlePublicView,
  endingCharacters,
  inventoryPayload
} from './views.js';
import { sceneSound, endingSound, sceneImage, endingImage, AUDIO_DEFAULTS, NO_AMBIENCE } from './sound.js';
import { randomIndex as voteRandomIndex, tiebreakFor, allVoted, decideVote as decideBallots } from './vote.js';

/** Erreur métier : refus d'une action, renvoyé au client dans l'accusé. */
class GameError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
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
  RATE_LIMITED: 'Attendez un peu avant de proposer une autre réponse.',
  ALREADY_DONE: 'Vous avez déjà agi pendant ce vote.'
};

function fail(code, message, details) {
  throw new GameError(code, message ?? MESSAGES[code] ?? code, details);
}

/** Refus « nombre de joueurs » : même erreur pour tous les jeux, avec { actuel, min, max }. */
function failPlayerCount(actuel, { min, max }) {
  fail('PLAYER_COUNT_MISMATCH', MESSAGES.PLAYER_COUNT_MISMATCH, { actuel, min, max });
}

/** Joueurs réellement connectés (un joueur absent ne compte pas pour lancer la partie). */
function connectedCount(players) {
  return players.filter((p) => p.connected !== false).length;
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
    ambience: NO_AMBIENCE,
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
    actionResults: {},
    items: {},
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
    // Réglage du son de la télé : propre à la salle, conservé d'une partie à l'autre.
    audio: { ...AUDIO_DEFAULTS },
    seq: { vote: 0, puzzle: 0, secret: 0, timer: 0, action: 0 },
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
  const error = { code: e.code, message: e.message };
  if (e.details !== undefined) error.details = e.details;
  return { state, messages: [], error, ack: null };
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
  return voteRandomIndex(ctx.random, n);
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

/** Personnages vivants visés par une cible d'effet (kill, wound, heal, giveItem). */
function resolveCharacterTargets(ctx, target, item) {
  const s = ctx.state;
  const alive = Object.keys(s.characters).filter((id) => s.characters[id].alive);
  switch (target) {
    case '@actor': {
      const id = item?.actor ?? null;
      return id && s.characters[id]?.alive ? [id] : [];
    }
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
    case '@actor': {
      const p = item?.actor ? playerOfCharacter(s, item.actor) : null;
      return p && isPlayerAlive(s, p) ? { players: [p.id], missing: false } : { players: [], missing: true };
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

// ---------------------------------------------------------------------------
// Objets (v2) : l'inventaire part uniquement au joueur détenteur
// ---------------------------------------------------------------------------

function isPlayedAlive(s, characterId) {
  const p = characterId ? playerOfCharacter(s, characterId) : null;
  return Boolean(p) && isPlayerAlive(s, p);
}

function emitInventory(ctx, playerId, message = null) {
  const payload = inventoryPayload(ctx.state, ctx.adv, playerId);
  if (!payload) return;
  if (message) payload.message = message;
  emit(ctx, { playerId }, 'inventory:update', payload);
}

function itemDef(ctx, itemId) {
  return ctx.adv?.items?.find((i) => i.id === itemId) ?? null;
}

/** Change le détenteur d'un objet et prévient l'ancien et le nouveau détenteur (joueurs). */
function setItemHolder(ctx, itemId, characterId, message = null) {
  const s = ctx.state;
  const entry = (s.items[itemId] ||= { holder: null, shown: false, examinedBy: [] });
  const previous = entry.holder;
  entry.holder = characterId;
  const previousPlayer = previous && previous !== characterId ? playerOfCharacter(s, previous) : null;
  if (previousPlayer) emitInventory(ctx, previousPlayer.id);
  const nextPlayer = characterId ? playerOfCharacter(s, characterId) : null;
  if (nextPlayer && isPlayerAlive(s, nextPlayer)) {
    emitInventory(ctx, nextPlayer.id, message);
    if (previous !== characterId) handOverHolderClues(ctx, itemId, nextPlayer.id);
  }
}

/** Un objet est montré à la salle (repli « tv » ou geste du joueur). */
function markItemShown(ctx, itemId, byPlayerId) {
  const s = ctx.state;
  const def = itemDef(ctx, itemId);
  const entry = s.items[itemId];
  if (!def || !entry) return;
  entry.shown = true;
  const by = byPlayerId ? findPlayer(s, byPlayerId) : null;
  emit(ctx, 'room', 'item:shown', {
    itemId,
    name: def.name,
    description: def.description,
    image: def.image ?? def.id,
    byPlayerId: by?.id ?? null,
    byCharacterId: by?.characterId ?? null
  });
  revealItemClues(ctx, itemId);
}

/** Énigme en cours (phase puzzle) : les indices liés aux objets ne bougent qu'à ce moment-là. */
function openPuzzleState(s) {
  return s.phase === PHASES.PUZZLE && s.puzzle ? s.puzzle : null;
}

/** Indices télé liés à un objet (§16) : ils apparaissent dès que l'objet est montré. */
function revealItemClues(ctx, itemId) {
  const z = openPuzzleState(ctx.state);
  if (!z || !Array.isArray(z.hiddenClues)) return;
  const revealed = z.hiddenClues.filter((c) => c.item === itemId);
  if (revealed.length === 0) return;
  z.hiddenClues = z.hiddenClues.filter((c) => c.item !== itemId);
  for (const clue of revealed) {
    z.tvClues.push(clue);
    emit(ctx, 'room', 'puzzle:clue', { puzzleId: z.puzzleId, clue: { ...clue } });
  }
}

/**
 * Indices privés « holderOf » (§16) : quand l'objet change de main pendant l'énigme, le nouveau
 * détenteur reçoit l'indice. puzzle:private porte toujours la liste complète du joueur.
 */
function handOverHolderClues(ctx, itemId, playerId) {
  const z = openPuzzleState(ctx.state);
  if (!z || !Array.isArray(z.holderClues)) return;
  const mine = (z.privateClues[playerId] ||= []);
  let added = false;
  for (const hc of z.holderClues) {
    if (hc.itemId !== itemId) continue;
    if (mine.some((c) => c.text === hc.entry.text)) continue;
    mine.push({ ...hc.entry });
    added = true;
  }
  if (!added) {
    if (mine.length === 0) delete z.privateClues[playerId];
    return;
  }
  emit(ctx, { playerId }, 'puzzle:private', { puzzleId: z.puzzleId, privateClues: mine.map((c) => ({ ...c })) });
}

/** Objet détenu par le joueur vivant qui agit (examiner, montrer) ; refusé sinon, sans dire s'il existe. */
function requireHeldItem(ctx, action) {
  const s = ctx.state;
  const p = requirePlayer(ctx, action);
  if (!PAUSABLE_PHASES.includes(s.phase)) fail('WRONG_PHASE');
  if (!isPlayerAlive(s, p)) fail('NOT_ALLOWED', 'Votre personnage est mort.');
  const def = typeof action.itemId === 'string' ? itemDef(ctx, action.itemId) : null;
  if (!def || !p.characterId || s.items[def.id]?.holder !== p.characterId) fail('NOT_ALLOWED', "Vous n'avez pas cet objet.");
  return { p, def, entry: s.items[def.id] };
}

/** Effet giveItem : cible joueuse et vivante, sinon repli (randomPlayer, tv, none). */
function giveItem(ctx, e, item) {
  const s = ctx.state;
  if (!ctx.adv?.items?.some((i) => i.id === e.giveItem)) return;
  const targets = resolveCharacterTargets(ctx, e.to, item);
  let target = targets.find((id) => isPlayedAlive(s, id)) ?? targets[0] ?? null;
  if (!isPlayedAlive(s, target)) {
    const fallback = e.fallback ?? 'randomPlayer';
    if (fallback === 'randomPlayer') {
      const living = alivePlayers(s);
      target = living.length ? pick(ctx, living).characterId : null;
    } else if (fallback === 'tv') {
      setItemHolder(ctx, e.giveItem, null);
      markItemShown(ctx, e.giveItem, null);
      return;
    }
  }
  setItemHolder(ctx, e.giveItem, target, e.text ?? null);
}

/** Lancement : chaque objet avec « holder » est remis à ce personnage, ou au repli. */
function distributeItems(ctx) {
  const s = ctx.state;
  for (const def of ctx.adv.items || []) {
    s.items[def.id] = { holder: null, shown: false, examinedBy: [] };
    if (!def.holder) continue;
    if (isPlayedAlive(s, def.holder)) {
      s.items[def.id].holder = def.holder;
      continue;
    }
    const fallback = def.fallback ?? 'randomPlayer';
    if (fallback === 'none') s.items[def.id].holder = def.holder;
    else if (fallback === 'tv') markItemShown(ctx, def.id, null);
    else {
      const living = alivePlayers(s);
      if (living.length) s.items[def.id].holder = pick(ctx, living).characterId;
    }
  }
  for (const p of s.players) {
    if (Object.values(s.items).some((it) => it.holder && it.holder === p.characterId)) emitInventory(ctx, p.id);
  }
}

/** Mort d'un détenteur : ses objets passent à un personnage vivant joué (ADR-11). */
function inheritItems(ctx, deadCharacterId) {
  const s = ctx.state;
  const owned = Object.keys(s.items).filter((id) => s.items[id].holder === deadCharacterId);
  if (owned.length === 0) return;
  const living = alivePlayers(s);
  const heir = living.length ? pick(ctx, living) : null;
  for (const itemId of owned) {
    const name = ctx.adv?.items?.find((i) => i.id === itemId)?.name ?? itemId;
    const message = heir ? `Tu récupères « ${name} », qu'avait ${characterName(ctx, deadCharacterId)}.` : null;
    setItemHolder(ctx, itemId, heir ? heir.characterId : null, message);
  }
}

// ---------------------------------------------------------------------------
// Blessures (v2) : publiques, comme une mort
// ---------------------------------------------------------------------------

function setWounded(ctx, target, item, wounded) {
  const s = ctx.state;
  let changed = false;
  for (const characterId of resolveCharacterTargets(ctx, target, item)) {
    if (Boolean(s.characters[characterId].wounded) === wounded) continue;
    s.characters[characterId].wounded = wounded;
    changed = true;
    const p = playerOfCharacter(s, characterId);
    if (p) emitPlayerState(ctx, p.id);
  }
  if (changed) emitRoomState(ctx);
}

/**
 * Applique des effets dans l'ordre ; renvoie les étapes « death » à jouer.
 * item.actor : personnage auteur d'une action personnelle (@actor).
 * item.deferKills : les morts sont mises en attente dans vote.pendingKills (ADR-10).
 * item.menaceReason : raison publiée avec menace:update (défaut « effect »).
 */
function applyEffects(ctx, effects, item) {
  const s = ctx.state;
  const deaths = [];
  const reason = item?.menaceReason ?? 'effect';
  for (const e of effects || []) {
    if (e.menace !== undefined) changeMenace(ctx, e.menace, reason);
    else if (e.setMenace !== undefined) changeMenace(ctx, e.setMenace - s.menace, reason);
    else if (e.setFlag !== undefined) s.flags[e.setFlag] = true;
    else if (e.clearFlag !== undefined) s.flags[e.clearFlag] = false;
    else if (e.counter !== undefined) {
      if (e.set !== undefined) s.counters[e.counter] = e.set;
      else s.counters[e.counter] = (s.counters[e.counter] ?? 0) + (e.add ?? 0);
    } else if (e.kill !== undefined) {
      if (item?.deferKills && s.vote) {
        s.vote.pendingKills.push({ effect: { ...e }, actor: item.actor ?? null });
        continue;
      }
      for (const characterId of resolveCharacterTargets(ctx, e.kill, item)) {
        s.characters[characterId].alive = false;
        const playerId = playerOfCharacter(s, characterId)?.id ?? null;
        s.deaths.push({ characterId, playerId, sceneId: s.sceneId });
        deaths.push({ kind: 'death', characterId, text: e.text ?? null, media: e.media ?? null, sfx: e.sfx ?? null });
        inheritItems(ctx, characterId);
      }
    } else if (e.wound !== undefined) setWounded(ctx, e.wound, item, true);
    else if (e.heal !== undefined) setWounded(ctx, e.heal, item, false);
    else if (e.giveItem !== undefined) giveItem(ctx, e, item);
    else if (e.takeItem !== undefined) {
      if (s.items[e.takeItem]) setItemHolder(ctx, e.takeItem, null);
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
      s.narration = {
        lines: lines.map((l) => ({ speaker: l.speaker ?? null, text: l.text, mood: l.mood ?? null, sfx: l.sfx ?? null })),
        index: 0
      };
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
  // Sans repère d'ambiance, la scène garde celle de la précédente.
  if (scene.sound?.ambience) s.ambience = scene.sound.ambience;
  s.scene = {
    stepId,
    sceneId,
    type: scene.type,
    chapter: scene.chapter ?? null,
    title: scene.title ?? null,
    media: scene.media ? { background: null, music: null, ambience: null, sfx: null, ...scene.media } : null,
    ...sceneImage(adv, sceneId, scene),
    sound: sceneSound(adv, s, scene)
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
  s.line = {
    stepId: nextStep(ctx),
    index,
    total: lines.length,
    speaker: line.speaker,
    text: line.text,
    mood: line.mood,
    sfx: line.sfx,
    durationMs
  };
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
    sfx: item.sfx ?? null,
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
    context: scene.context ? { tv: scene.context.tv, phone: scene.context.phone } : null,
    choices: choices.map((c) => ({
      id: c.id,
      label: c.label,
      onlyFor: c.onlyFor ?? null,
      variants: (c.variants || []).map((v) => ({ for: v.for, label: v.label ?? null, hidden: v.hidden === true })),
      // Réservé, ou masqué à un joueur vivant : absent de la répartition sans voix ni victoire.
      restricted:
        Boolean(c.onlyFor) ||
        (c.variants || []).some((v) => v.hidden === true && isPlayedAlive(s, v.for))
    })),
    ballots: {},
    // Actions personnelles (v2) : offres par joueur, actions jouées, morts différées, annonces télé.
    offers: forced ? {} : personalOffers(ctx, scene),
    actions: {},
    pendingKills: [],
    announcements: []
  };
  setTimer(ctx, durationMs);
  setPhase(ctx, PHASES.VOTE, { force: true });
  emit(ctx, 'tv', 'vote:open', voteTvView(s, { now: ctx.now }));
  for (const p of s.players) emit(ctx, { playerId: p.id }, 'vote:open', votePlayerView(s, p.id, { now: ctx.now }));

  if (forced) return closeVote(ctx, 'story');
}

/**
 * Actions personnelles proposées à chaque joueur vivant à l'ouverture du vote : « for » absent
 * ou égal à son personnage, condition vraie, objet requis détenu. Un personnage sans joueur
 * n'a pas d'offre : il ne peut rien bloquer.
 */
function personalOffers(ctx, scene) {
  const s = ctx.state;
  const offers = {};
  const defs = scene.personalActions || [];
  if (defs.length === 0) return offers;
  for (const p of alivePlayers(s)) {
    const list = defs
      .filter((a) => (!a.for || a.for === p.characterId) && evalCondition(a.condition, s))
      .filter((a) => !a.requiresItem || s.items[a.requiresItem]?.holder === p.characterId)
      .map((a) => ({ id: a.id, label: a.label, risk: a.risk, riskHint: a.riskHint }));
    if (list.length > 0) offers[p.id] = list;
  }
  return offers;
}

/** Issue d'une action : première dont « when » est vraie et dont le tirage « chance » réussit, sinon la dernière. */
function pickOutcome(ctx, outcomes) {
  for (const o of outcomes) {
    if (!evalCondition(o.when, ctx.state)) continue;
    if (o.chance === undefined) return o;
    if (Number(ctx.random()) * 100 < o.chance) return o;
  }
  return outcomes[outcomes.length - 1];
}

/** Les offres non jouées expirent à la clôture du vote : chaque joueur concerné est prévenu en privé. */
function expireActions(ctx) {
  const v = ctx.state.vote;
  for (const [pid, list] of Object.entries(v.offers || {})) {
    if (v.actions[pid] !== undefined) continue;
    emit(ctx, { playerId: pid }, 'action:expired', { voteId: v.voteId, actionIds: list.map((a) => a.id) });
  }
}

/** Clôt le vote si tous les votants attendus ont voté (liste non vide). */
function maybeCloseVote(ctx) {
  const s = ctx.state;
  if (s.phase !== PHASES.VOTE || !s.vote || s.vote.closed) return;
  if (allVoted(s.vote.ballots, expectedVoters(s))) closeVote(ctx, 'all_voted');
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

  // Moteur de vote commun (vote.js) : majorité, égalité tirée au hasard, personne n'a voté.
  // « L'hésitation coûte cher » : tirage parmi tous les choix ouverts (hors réservés non choisis).
  const pool = open.filter((c) => !c.onlyFor);
  const { winnerChoiceId, method, tiebreak } = decideBallots({
    choiceIds: open.map((c) => c.id),
    ballots: v.ballots,
    random: ctx.random,
    noVotePool: (pool.length ? pool : open).map((c) => c.id)
  });
  return { winnerChoiceId, method, tiebreak };
}

function closeVote(ctx, reason) {
  const s = ctx.state;
  const v = s.vote;
  v.closed = true;
  clearTimer(ctx);
  expireActions(ctx);
  const { winnerChoiceId, method, tiebreak } = decideVote(ctx, reason);

  const tally = v.choices
    .map((c) => {
      const playerIds = Object.keys(v.ballots).filter((pid) => v.ballots[pid] === c.id);
      return { choiceId: c.id, label: c.label, count: playerIds.length, playerIds, restricted: c.restricted };
    })
    .filter((t) => !t.restricted || t.count > 0 || t.choiceId === winnerChoiceId)
    .map(({ restricted, ...rest }) => rest);

  const durationMs = tiebreak ? PACING.REVEAL_TIEBREAK_MS : PACING.REVEAL_MS;
  emit(ctx, 'room', 'vote:closed', { voteId: v.voteId, reason });
  const stepId = nextStep(ctx);
  s.voteResult = { stepId, voteId: v.voteId, tally, winnerChoiceId, method, tiebreak, durationMs };
  setPhase(ctx, PHASES.REVEAL);
  // Avec des libellés à la 1re personne, chacun reçoit sa version : jamais le libellé commun
  // d'un choix qui le vise.
  if (v.choices.some((c) => c.variants.some((x) => x.label && playerOfCharacter(s, x.for)))) {
    emit(ctx, 'tv', 'vote:result', structuredClone(s.voteResult));
    for (const p of s.players) emit(ctx, { playerId: p.id }, 'vote:result', voteResultPlayerView(s, p.id));
  } else emit(ctx, 'room', 'vote:result', structuredClone(s.voteResult));
  setTimer(ctx, durationMs);

  // Suite du choix gagnant : lignes, effets, morts, puis « next » évalué après les effets.
  const choice = ctx.adv.scenes[v.sceneId].choices.find((c) => c.id === winnerChoiceId);
  let decider = v.solo?.playerId ?? null;
  if (method === 'reserved') decider = Object.keys(v.ballots).find((pid) => v.ballots[pid] === winnerChoiceId) ?? null;
  // Morts causées par des actions personnelles : jouées juste après la révélation (ADR-10).
  const pendingKills = (v.pendingKills || []).map((k) => ({ kind: 'effects', effects: [k.effect], actor: k.actor, decider: null, solver: null }));
  s.queue = [...pendingKills, ...outcomeSteps(choice, { decider, solver: null })];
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

  // Indices télé : un indice lié à un objet attend que l'objet soit montré (§16).
  const tvClues = [];
  const hiddenClues = [];
  for (const c of pz.tvClues || []) {
    const entry = { text: c.text, image: c.image ?? null, item: c.item ?? null, about: c.about ?? null };
    if (c.item && !s.items[c.item]?.shown) hiddenClues.push(entry);
    else tvClues.push(entry);
  }
  // Indices privés : au joueur du personnage « for », ou au détenteur de l'objet « holderOf ».
  const privateClues = {};
  const holderClues = [];
  for (const clue of pz.privateClues || []) {
    const entry = { text: clue.text, image: clue.image ?? null };
    let owner;
    if (clue.holderOf) {
      holderClues.push({ itemId: clue.holderOf, entry: { ...entry } });
      const holder = s.items[clue.holderOf]?.holder ?? null;
      owner = holder ? playerOfCharacter(s, holder) : null;
    } else owner = playerOfCharacter(s, clue.for);
    if (owner && isPlayerAlive(s, owner)) {
      (privateClues[owner.id] ||= []).push(entry);
      continue;
    }
    const fallback = clue.fallback ?? 'randomPlayer';
    if (fallback === 'tv') tvClues.push({ ...entry, item: null, about: null });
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
    hiddenClues,
    privateClues,
    holderClues,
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
      .map((l) => ({ speaker: l.speaker ?? null, text: l.text, mood: l.mood ?? null, sfx: l.sfx ?? null })),
    media: ending.media ?? null,
    ...endingImage(adv, ending),
    sound: endingSound(adv, s, ending),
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

/**
 * Capacité de la salle. Au menu (lobby), aucun jeu n'est encore choisi : le serveur fournit
 * env.roomCapacity (plus grand maxPlayers des modules), et le menu refuse ensuite le jeu dont
 * les bornes ne conviennent pas. Dès qu'une aventure est ouverte, la règle de 6 s'applique.
 */
function roomCapacity(ctx) {
  const menuCap = ctx.env?.roomCapacity;
  if (ctx.state.phase === PHASES.LOBBY && Number.isInteger(menuCap) && menuCap >= RULES.MAX_PLAYERS) return menuCap;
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
    delete s.actionResults[p.id];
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
    if (s.players.length > RULES.MAX_PLAYERS) fail('ROOM_FULL');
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
    const count = connectedCount(s.players);
    if (count < adv.players.min || count > adv.players.max) failPlayerCount(count, adv.players);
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
    const count = connectedCount(s.players);
    if (count < adv.players.min || count > adv.players.max) failPlayerCount(count, adv.players);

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
    s.characters = Object.fromEntries(adv.characters.map((c) => [c.id, { alive: true, wounded: false }]));
    s.flags = Object.fromEntries(Object.entries(adv.flags || {}).map(([k, v]) => [k, v.default ?? false]));
    s.counters = Object.fromEntries(Object.entries(adv.counters || {}).map(([k, v]) => [k, v.default ?? 0]));
    s.menace = Math.min(RULES.MENACE_MAX, Math.max(RULES.MENACE_MIN, adv.menace?.initial ?? 0));
    s.players.forEach((p) => {
      s.secrets[p.id] = [];
      s.actionResults[p.id] = [];
    });
    markThresholds(ctx);

    emitCharacterState(ctx);
    for (const p of s.players) emitPlayerState(ctx, p.id);
    emitRoomState(ctx);
    distributeItems(ctx);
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

  // Volume et coupure du son de la télé : hôte seul, dans toutes les phases (pause comprise).
  SOUND_SETTINGS(ctx, action) {
    const s = ctx.state;
    requireHost(ctx, action);
    const { volume, muted } = action;
    if (volume === undefined && muted === undefined) fail('BAD_REQUEST');
    if (volume !== undefined && !(Number.isInteger(volume) && volume >= 0 && volume <= 100)) fail('BAD_REQUEST', 'Volume invalide.');
    if (muted !== undefined && typeof muted !== 'boolean') fail('BAD_REQUEST');
    s.audio = { volume: volume ?? s.audio.volume, muted: muted ?? s.audio.muted };
    ctx.ack = { ...s.audio };
    emit(ctx, 'room', 'audio:set', { ...s.audio });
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

  /**
   * Action personnelle (v2, docs/architecture.md §14) : jouée pendant le vote ouvert, sans
   * compter comme un vote ni retarder la clôture. Résolue immédiatement ; seules les morts
   * attendent la clôture du vote.
   */
  PERSONAL_ACTION(ctx, action) {
    const s = ctx.state;
    const p = requirePlayer(ctx, action);
    const v = s.vote;
    if (!v || action.voteId !== v.voteId || v.closed) fail('STALE');
    requirePhase(ctx, PHASES.VOTE);
    if (!isPlayerAlive(s, p)) fail('NOT_ALLOWED', 'Votre personnage est mort.');
    const offer = (v.offers?.[p.id] || []).find((a) => a.id === action.actionId);
    if (!offer) fail('NOT_ALLOWED');
    if (v.actions[p.id] !== undefined) fail('ALREADY_DONE');
    const def = (ctx.adv.scenes[v.sceneId].personalActions || []).find((a) => a.id === offer.id);
    if (!def || !Array.isArray(def.outcomes) || def.outcomes.length === 0) fail('NOT_ALLOWED');

    v.actions[p.id] = def.id;
    const outcome = pickOutcome(ctx, def.outcomes);
    const announce = outcome.announce === 'tv' ? 'tv' : 'private';

    // Le texte d'abord, puis les conséquences (objet, indice, Menace, blessure, mort différée).
    s.seq.action += 1;
    const result = { resultId: `a${s.seq.action}`, voteId: v.voteId, actionId: def.id, label: def.label, text: outcome.text, announce };
    (s.actionResults[p.id] ||= []).push(result);
    emit(ctx, { playerId: p.id }, 'action:result', { ...result });
    if (announce === 'tv') {
      const announcement = {
        voteId: v.voteId,
        resultId: result.resultId,
        characterId: p.characterId,
        name: characterName(ctx, p.characterId),
        text: outcome.text,
        sfx: outcome.sfx ?? null
      };
      v.announcements.push(announcement);
      emit(ctx, 'tv', 'action:announce', { ...announcement });
    }
    applyEffects(ctx, outcome.effects || [], { actor: p.characterId, deferKills: true, menaceReason: 'action', decider: null, solver: null });
    ctx.ack = { resultId: result.resultId, announce };
  },

  /**
   * Examiner un objet (v2, §15) : le détenteur seul reçoit description, image et examineText
   * dans l'accusé. L'objet est marqué examiné ; le texte reste dans son inventaire.
   */
  ITEM_EXAMINE(ctx, action) {
    const { p, def, entry } = requireHeldItem(ctx, action);
    entry.examinedBy ||= [];
    if (!entry.examinedBy.includes(p.id)) {
      entry.examinedBy.push(p.id);
      emitInventory(ctx, p.id);
    }
    ctx.ack = {
      itemId: def.id,
      name: def.name,
      description: def.description,
      image: def.image ?? def.id,
      examineText: def.examineText ?? null
    };
  },

  /**
   * Montrer un objet à la télé (v2, §15) : toute la salle reçoit item:shown (jamais examineText).
   * Pendant une énigme, les indices télé liés à cet objet apparaissent (puzzle:clue).
   */
  ITEM_SHOW(ctx, action) {
    const { p, def, entry } = requireHeldItem(ctx, action);
    const firstTime = !entry.shown;
    markItemShown(ctx, def.id, p.id);
    if (firstTime) emitInventory(ctx, p.id);
    ctx.ack = { itemId: def.id };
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
