// Vues filtrées par destinataire (TV ou joueur X). Fonctions pures.
// Règle d'or : une donnée privée n'apparaît que dans la vue de son destinataire.
// Jamais exposés : réponses d'énigme, indice non acheté, scènes futures, conditions, effets.

import { PHASES } from './phases.js';
import { getAdventure, listAdventures, summarizeAdventure, assignmentModes } from './adventure.js';
import { countSurvivors } from './conditions.js';
import { currentSound, AUDIO_DEFAULTS } from './sound.js';

export function findPlayer(state, playerId) {
  return state.players.find((p) => p.id === playerId) ?? null;
}

/** Un joueur est vivant tant que son personnage l'est (ou s'il n'en a pas encore). */
export function isPlayerAlive(state, player) {
  if (!player || !player.characterId) return true;
  return Boolean(state.characters?.[player.characterId]?.alive ?? true);
}

/** Phase affichée : la phase gelée pendant la pause. */
export function effectivePhase(state) {
  return state.phase === PHASES.PAUSED ? state.resumePhase : state.phase;
}

function remainingMs(state, env) {
  if (state.phase === PHASES.PAUSED) return state.pause?.remainingMs ?? null;
  if (state.timerDeadline === null || state.timerDeadline === undefined) return null;
  if (typeof env?.now !== 'number') return state.timer?.durationMs ?? null;
  return Math.max(0, state.timerDeadline - env.now);
}

export function roomStatePayload(state) {
  return {
    code: state.code,
    phase: state.phase,
    resumePhase: state.resumePhase ?? null,
    stepId: state.stepId,
    menace: state.menace,
    adventureId: state.adventureId ?? null,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      characterId: p.characterId ?? null,
      connected: p.connected,
      away: p.away,
      alive: isPlayerAlive(state, p),
      wounded: isWounded(state, p),
      isHost: p.isHost
    }))
  };
}

/** Blessure (v2) : publique, comme une mort. */
function isWounded(state, player) {
  if (!player?.characterId) return false;
  const c = state.characters?.[player.characterId];
  return Boolean(c?.alive && c?.wounded);
}

export function playerStatePayload(state, playerId) {
  const p = findPlayer(state, playerId);
  if (!p) return null;
  return {
    playerId: p.id,
    name: p.name,
    characterId: p.characterId ?? null,
    alive: isPlayerAlive(state, p),
    wounded: isWounded(state, p),
    isHost: p.isHost
  };
}

/**
 * Inventaire d'un joueur (v2) : envoyé UNIQUEMENT à son salon privé. examineText n'y figure
 * qu'une fois l'objet examiné par ce joueur.
 */
export function inventoryPayload(state, adv, playerId) {
  const p = findPlayer(state, playerId);
  if (!p) return null;
  const items = (adv?.items || [])
    .filter((def) => p.characterId && state.items?.[def.id]?.holder === p.characterId)
    .map((def) => {
      const examined = (state.items[def.id].examinedBy || []).includes(p.id);
      return {
        id: def.id,
        name: def.name,
        description: def.description,
        image: def.image ?? def.id,
        examined,
        examineText: examined ? def.examineText ?? null : null,
        shown: Boolean(state.items[def.id].shown)
      };
    });
  return { items };
}

/** Objets déjà montrés à la salle (vue télé). */
export function shownItemsPayload(state, adv) {
  return (adv?.items || [])
    .filter((def) => state.items?.[def.id]?.shown)
    .map((def) => ({ itemId: def.id, name: def.name, description: def.description, image: def.image ?? def.id }));
}

export function characterStatePayload(state, adv) {
  return {
    mode: state.assignMode,
    assignments: adv.characters.map((c) => ({
      characterId: c.id,
      playerId: state.players.find((p) => p.characterId === c.id)?.id ?? null
    }))
  };
}

export function adventureListPayload(catalog) {
  return { adventures: listAdventures(catalog).map(summarizeAdventure) };
}

export { summarizeAdventure, assignmentModes };

// ---------- Vote ----------

function variantFor(choice, characterId) {
  return characterId ? choice.variants?.find((v) => v.for === characterId) ?? null : null;
}

/** Le choix tel que le voit ce personnage : libellé à la 1re personne, ou null s'il est masqué. */
function choiceAs(choice, characterId) {
  const variant = variantFor(choice, characterId);
  if (!variant) return choice;
  if (variant.hidden) return null;
  return { ...choice, label: variant.label ?? choice.label };
}

/** Vrai si tous les choix destinés à ce personnage lui sont masqués : il n'est pas attendu. */
function allHidden(vote, characterId) {
  const mine = vote.choices.filter((c) => !c.onlyFor || c.onlyFor === characterId);
  return mine.length > 0 && mine.every((c) => choiceAs(c, characterId) === null);
}

/** Votants attendus : vivants et non « away » ; pour une décision solitaire, le seul décideur. */
export function expectedVoters(state) {
  const vote = state.vote;
  if (!vote) return [];
  if (vote.solo) {
    const p = findPlayer(state, vote.solo.playerId);
    return p && isPlayerAlive(state, p) && !p.away && !allHidden(vote, p.characterId) ? [p.id] : [];
  }
  return state.players
    .filter((p) => p.characterId && isPlayerAlive(state, p) && !p.away && !allHidden(vote, p.characterId))
    .map((p) => p.id);
}

/** Choix proposés à un joueur (vide s'il est mort ou non concerné). */
export function choicesForPlayer(state, playerId) {
  const vote = state.vote;
  const p = findPlayer(state, playerId);
  if (!vote || !p || !p.characterId || !isPlayerAlive(state, p)) return [];
  if (vote.solo && vote.solo.playerId !== playerId) return [];
  if (vote.forced) return [];
  return vote.choices
    .filter((c) => !c.onlyFor || c.onlyFor === p.characterId)
    .map((c) => choiceAs(c, p.characterId))
    .filter(Boolean);
}

function voteBase(state, env) {
  const v = state.vote;
  return {
    voteId: v.voteId,
    prompt: v.prompt,
    durationMs: v.durationMs,
    remainingMs: remainingMs(state, env) ?? v.durationMs,
    solo: v.solo ? { ...v.solo } : null,
    voters: expectedVoters(state),
    votedPlayerIds: Object.keys(v.ballots)
  };
}

/** Vue TV d'un vote : jamais les choix ni qui a voté pour quoi. */
export function voteTvView(state, env) {
  if (!state.vote) return null;
  return { ...voteBase(state, env), context: state.vote.context?.tv ?? null };
}

/** Vue d'un joueur : ses seuls choix, et son propre vote. */
export function votePlayerView(state, playerId, env) {
  if (!state.vote) return null;
  const choices = choicesForPlayer(state, playerId).map((c) => ({ id: c.id, label: c.label, reserved: Boolean(c.onlyFor) }));
  return {
    ...voteBase(state, env),
    context: state.vote.context?.phone ?? null,
    canVote: choices.length > 0 && !state.vote.closed,
    choices,
    yourChoiceId: state.vote.ballots[playerId] ?? null,
    ...personalActionsView(state, playerId)
  };
}

/** Actions personnelles (v2) proposées à ce seul joueur, et celle qu'il a jouée. */
function personalActionsView(state, playerId) {
  const v = state.vote;
  const p = findPlayer(state, playerId);
  const alive = Boolean(p) && isPlayerAlive(state, p);
  const offers = alive && !v.closed ? v.offers?.[playerId] || [] : [];
  return {
    personalActions: offers.map((a) => ({ ...a })),
    yourActionId: v.actions?.[playerId] ?? null
  };
}

/** Révélation vue par un joueur : mêmes chiffres, avec ses variantes à la place des libellés. */
export function voteResultPlayerView(state, playerId) {
  if (!state.voteResult) return null;
  const result = structuredClone(state.voteResult);
  const characterId = findPlayer(state, playerId)?.characterId ?? null;
  for (const line of result.tally) {
    const choice = state.vote?.choices.find((c) => c.id === line.choiceId);
    const variant = choice ? variantFor(choice, characterId) : null;
    if (variant?.label) line.label = variant.label;
  }
  return result;
}

export function voteProgressPayload(state) {
  return { voteId: state.vote.voteId, voters: expectedVoters(state), votedPlayerIds: Object.keys(state.vote.ballots) };
}

// ---------- Énigme ----------

export function puzzlePublicView(state, env) {
  const z = state.puzzle;
  if (!z) return null;
  return {
    puzzleId: z.puzzleId,
    title: z.title,
    prompt: z.prompt,
    answerType: z.answerType,
    answerLength: z.answerLength,
    tvClues: z.tvClues.map((c) => ({ ...c })),
    durationMs: z.durationMs,
    remainingMs: remainingMs(state, env) ?? z.durationMs,
    errors: z.errors,
    hintAvailable: z.hintAvailable,
    hintCost: z.hasHint ? z.hintCost : null,
    hint: z.hintTaken ? z.hintText : null
  };
}

export function puzzlePlayerView(state, playerId, env) {
  const pub = puzzlePublicView(state, env);
  if (!pub) return null;
  return { ...pub, privateClues: (state.puzzle.privateClues[playerId] || []).map((c) => ({ ...c })) };
}

// ---------- Fin ----------

export function endingCharacters(state, adv) {
  return adv.characters.map((c) => ({
    characterId: c.id,
    playerId: state.players.find((p) => p.characterId === c.id)?.id ?? null,
    alive: Boolean(state.characters?.[c.id]?.alive)
  }));
}

export function survivorsCount(state) {
  return countSurvivors(state);
}

// ---------- Instantané session:sync ----------

/**
 * Instantané complet de l'écran courant pour un destinataire.
 * @param {object} state
 * @param {{ role: 'tv' } | { role: 'player', playerId: string }} viewer
 * @param {{ catalog?: Map|object, now?: number }} [env] now sert à calculer remainingMs.
 */
export function buildSync(state, viewer, env = {}) {
  const isTv = viewer?.role === 'tv';
  const playerId = isTv ? null : viewer?.playerId;
  const me = isTv ? null : findPlayer(state, playerId);
  const adv = getAdventure(env.catalog, state.adventureId);
  const phase = effectivePhase(state);

  return {
    role: isTv ? 'tv' : 'player',
    room: roomStatePayload(state),
    you: me ? playerStatePayload(state, me.id) : null,
    adventureList: phase === PHASES.ADVENTURE_SELECT ? adventureListPayload(env.catalog) : null,
    adventure: adv ? summarizeAdventure(adv) : null,
    characters: phase === PHASES.CHARACTER_ASSIGN && adv ? characterStatePayload(state, adv) : null,
    scene: state.scene ? { ...state.scene } : null,
    line: phase === PHASES.NARRATION && state.line ? { ...state.line } : null,
    vote: phase === PHASES.VOTE && state.vote ? (isTv ? voteTvView(state, env) : votePlayerView(state, playerId, env)) : null,
    voteResult:
      phase === PHASES.REVEAL && state.voteResult
        ? isTv
          ? structuredClone(state.voteResult)
          : voteResultPlayerView(state, playerId)
        : null,
    audio: { ...(state.audio ?? AUDIO_DEFAULTS) },
    // Boucles en cours, pour la télé seulement (l'effet d'entrée de scène n'est pas rejoué).
    sound: isTv ? currentSound(adv, state) : null,
    puzzle:
      phase === PHASES.PUZZLE && state.puzzle
        ? isTv
          ? puzzlePublicView(state, env)
          : puzzlePlayerView(state, playerId, env)
        : null,
    secrets: isTv ? null : me ? (state.secrets[me.id] || []).map((s) => ({ ...s })) : [],
    publicSecrets: isTv ? state.publicSecrets.map((s) => ({ ...s })) : null,
    // v2 : résultats d'actions personnelles et inventaire (joueur seul), annonces et objets montrés (télé).
    actionResults: isTv ? null : me ? (state.actionResults?.[me.id] || []).map((r) => ({ ...r })) : [],
    inventory: isTv ? null : me ? inventoryPayload(state, adv, me.id).items : [],
    actionAnnouncements:
      isTv && state.vote && (phase === PHASES.VOTE || phase === PHASES.REVEAL)
        ? (state.vote.announcements || []).map((a) => ({ ...a }))
        : isTv
          ? []
          : null,
    shownItems: isTv ? shownItemsPayload(state, adv) : null,
    death: phase === PHASES.DEATH && state.death ? { ...state.death } : null,
    ending: phase === PHASES.ENDING && state.ending ? structuredClone(state.ending) : null,
    pause:
      state.phase === PHASES.PAUSED
        ? { resumePhase: state.resumePhase, remainingMs: state.pause?.remainingMs ?? null, byPlayerId: state.pause?.byPlayerId ?? null }
        : null
  };
}
