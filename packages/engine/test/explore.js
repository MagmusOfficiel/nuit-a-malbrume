// Simulation automatique d'une aventure : explore, avec le VRAI moteur, toutes les parties
// possibles (chaque choix gagnant, chaque issue d'énigme, chaque tirage au sort) et note les
// fins obtenues. Aucun chemin n'est écrit à la main : si une modification du scénario ou du
// moteur rend une fin inatteignable, elle disparaît du résultat.
//
// Sûreté : chaque coup joué est une action légale du moteur, donc une fin trouvée est
// réellement atteignable. La recherche ne tente pas les mauvaises réponses d'énigme ni les
// indices payants (une fin qui ne serait atteignable que par ces moyens serait signalée).
import { applyAction, createRoomState, PHASES, RULES } from '../src/index.js';
import { choicesForPlayer, isPlayerAlive } from '../src/views.js';

// Six valeurs qui couvrent chaque case d'un tirage parmi 2 à 6 éléments.
const DRAWS = [0.083, 0.25, 0.417, 0.583, 0.75, 0.917];

/** Joue une action avec toutes les suites de tirages au sort possibles. */
function* outcomes(state, action, catalog) {
  const stack = [[]];
  while (stack.length) {
    const prefix = stack.pop();
    let calls = 0;
    const random = () => DRAWS[prefix[calls++] ?? 0];
    const result = applyAction(state, action, { catalog, random });
    if (result.error) throw new Error(`${action.type} refusé : ${result.error.code} (${state.sceneId})`);
    // Variantes des tirages non encore fixés par ce préfixe.
    for (let i = prefix.length; i < calls; i += 1) {
      const base = [...prefix];
      while (base.length < i) base.push(0);
      for (let d = DRAWS.length - 1; d >= 1; d -= 1) stack.push([...base, d]);
    }
    yield result.state;
  }
}

/** Drapeaux et compteurs réellement lus par une condition : seuls eux changent la suite. */
function readVariables(adventure) {
  const flags = new Set();
  const counters = new Set();
  (function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return undefined;
    if (typeof node.flag === 'string') flags.add(node.flag);
    // Un effet { counter, add } modifie le compteur ; une condition { counter, gte… } le lit.
    if (typeof node.counter === 'string' && node.add === undefined && node.set === undefined) counters.add(node.counter);
    return Object.values(node).forEach(walk);
  })(adventure);
  return { flags: [...flags].sort(), counters: [...counters].sort() };
}

/** Empreinte de tout ce qui peut influencer la suite de la partie. */
function signature(state, read) {
  return JSON.stringify([
    state.phase,
    state.sceneId,
    state.endingId,
    state.menace,
    state.firedThresholds,
    state.pendingThresholds,
    Object.values(state.characters).map((c) => (c.alive ? 1 : 0)),
    read.flags.map((f) => (state.flags[f] ? 1 : 0)),
    read.counters.map((c) => state.counters[c] ?? 0),
    state.narration ? [state.narration.index, state.narration.lines.length] : null,
    state.death?.characterId ?? null,
    state.voteResult && state.phase === PHASES.REVEAL ? state.voteResult.winnerChoiceId : null,
    state.queue
  ]);
}

/** Coups possibles depuis un état : suites d'actions qui font progresser la partie. */
function moves(state, adventure) {
  if (state.phase === PHASES.VOTE) {
    const voteId = state.vote.voteId;
    const living = state.players.filter((p) => isPlayerAlive(state, p));
    return state.vote.choices.flatMap((choice) => {
      const voters = living.filter((p) => choicesForPlayer(state, p.id).some((c) => c.id === choice.id));
      if (voters.length === 0) return [];
      // Choix commun : tous votent pareil. Choix réservé : son joueur le prend, les autres
      // votent un choix ouvert à tous (le réservé l'emporte quand même). Un joueur à qui le
      // choix est masqué (variante v2) vote le premier choix qu'il voit.
      const fallback = (p) => {
        const mine = choicesForPlayer(state, p.id);
        return (mine.find((c) => !c.onlyFor) ?? mine[0]).id;
      };
      const actions = living
        .filter((p) => choicesForPlayer(state, p.id).length > 0)
        .map((p) => ({ type: 'VOTE', playerId: p.id, voteId, choiceId: voters.includes(p) ? choice.id : fallback(p) }));
      // Le joueur du choix réservé vote en premier, avant que le vote ne puisse se clore.
      actions.sort((a, b) => Number(b.choiceId === choice.id) - Number(a.choiceId === choice.id));
      return [actions];
    });
  }
  if (state.phase === PHASES.PUZZLE) {
    const solver = state.players.find((p) => isPlayerAlive(state, p)) ?? state.players[0];
    const answer = adventure.scenes[state.puzzle.sceneId].puzzle.answers[0];
    return [
      [{ type: 'ANSWER', playerId: solver.id, puzzleId: state.puzzle.puzzleId, answer }],
      [{ type: 'TIMEOUT', timerId: state.timer.id }]
    ];
  }
  return [[{ type: 'TIMEOUT', timerId: state.timer.id }]];
}

/** Applique une suite d'actions (les votes s'arrêtent dès que le vote est clos). */
function* play(state, actions, catalog, i = 0) {
  const action = actions[i];
  if (!action || (action.type === 'VOTE' && state.phase !== PHASES.VOTE)) {
    yield state;
    return;
  }
  for (const next of outcomes(state, { now: 0, ...action }, catalog)) yield* play(next, actions, catalog, i + 1);
}

/** Partie lancée, les joueurs incarnant les personnages demandés. */
function startGame(adventure, characters, catalog) {
  let state = createRoomState({ code: 'TEST' });
  const act = (action) => {
    const r = applyAction(state, { now: 0, ...action }, { catalog, random: () => 0 });
    if (r.error) throw new Error(`${action.type} refusé : ${r.error.code}`);
    state = r.state;
  };
  characters.forEach((_, i) => act({ type: 'PLAYER_JOIN', playerId: `p${i + 1}`, name: `Joueur${i + 1}` }));
  act({ type: 'OPEN_ADVENTURES', playerId: 'p1' });
  act({ type: 'SELECT_ADVENTURE', playerId: 'p1', adventureId: adventure.id });
  if (state.assignMode === 'choice') {
    characters.forEach((c, i) => act({ type: 'CHOOSE_CHARACTER', playerId: `p${i + 1}`, characterId: c }));
  }
  act({ type: 'START', playerId: 'p1' });
  return state;
}

/** Propriétés qui doivent rester vraies dans tous les états rencontrés. */
function violations(state, previous, adventure) {
  const found = [];
  if (!(state.menace >= RULES.MENACE_MIN && state.menace <= RULES.MENACE_MAX)) {
    found.push(`Menace hors bornes : ${state.menace}`);
  }
  for (const [id, c] of Object.entries(state.characters)) {
    if (c.alive && previous && !previous.characters[id].alive) found.push(`${id} ressuscite en ${state.sceneId}`);
  }
  const speaker = state.phase === PHASES.NARRATION ? state.line?.speaker : null;
  if (speaker && !state.characters[speaker].alive) found.push(`${state.sceneId} : ${speaker} parle alors qu'il est mort`);
  if (state.phase === PHASES.VOTE) {
    for (const choice of state.vote.choices) {
      const scene = adventure.scenes[state.sceneId];
      const reservedForDead = choice.onlyFor && !state.characters[choice.onlyFor].alive;
      // Dernier recours du moteur : une scène dont tous les choix sont réservés.
      if (reservedForDead && scene.choices.some((c) => !c.onlyFor)) {
        found.push(`${state.sceneId} : choix « ${choice.id} » réservé à un mort`);
      }
    }
    if (state.players.every((p) => choicesForPlayer(state, p.id).length === 0) && !state.vote.forced) {
      found.push(`${state.sceneId} : personne ne peut voter`);
    }
  }
  if (state.phase !== PHASES.ENDING && !state.timer) found.push(`${state.sceneId} : aucun minuteur (partie bloquée)`);
  return found;
}

const survivors = (state) => Object.values(state.characters).filter((c) => c.alive).length;

// Ordres de recherche essayés à tour de rôle (à score égal : en profondeur). Un seul ordre peut se perdre
// dans une branche immense : « survivants » vise les fins où le groupe s'en sort,
// « victimes » les fins tragiques, « neutre » suit l'ordre du scénario.
const STRATEGIES = [
  { name: 'survivants', score: (s) => survivors(s) },
  { name: 'victimes', score: (s) => -survivors(s) },
  { name: 'neutre', score: () => 0 }
];

/**
 * Explore les parties d'une aventure pour un groupe de joueurs donné.
 * La recherche s'arrête dès que toutes les fins de `wanted` sont trouvées.
 *
 * @param {object} adventure aventure déjà validée
 * @param {string[]} characters personnages joués (un par joueur)
 * @param {{ wanted?: string[], maxStates?: number }} [opts] maxStates : limite par ordre de recherche
 * @returns {Promise<{ endings: Set<string>, missing: string[], states: number, complete: boolean, violations: Set<string> }>}
 *   complete : false si toutes les recherches ont été interrompues par maxStates alors qu'il manque une fin.
 *
 * Asynchrone : la recherche rend la main tous les 250 états. Un calcul synchrone de plus de 60 s
 * empêche le worker Vitest de lire les réponses du processus principal (« Timeout calling onTaskUpdate »).
 */
export async function explore(adventure, characters, opts = {}) {
  const wanted = opts.wanted ?? adventure.endings.map((e) => e.id);
  const maxStates = opts.maxStates ?? 20_000;
  const catalog = new Map([[adventure.id, adventure]]);
  const read = readVariables(adventure);
  const missing = new Set(wanted);
  const endings = new Set();
  const broken = new Set();
  const start = startGame(adventure, characters, catalog);
  violations(start, null, adventure).forEach((v) => broken.add(v));
  let states = 0;
  let complete = false;

  for (const { score } of STRATEGIES) {
    if (!missing.size || complete) break;
    const seen = new Set([signature(start, read)]);
    // File de priorité globale : une pile par score, on dépile toujours le meilleur score.
    // (Un simple tri entre branches voisines ne suffit pas : les morts surviennent plusieurs
    // pas après le vote qui les provoque.)
    const buckets = new Map([[score(start), [start]]]);
    let pending = 1;
    let visited = 0;
    while (pending && missing.size && visited < maxStates) {
      const best = Math.max(...buckets.keys());
      const state = buckets.get(best).pop();
      if (buckets.get(best).length === 0) buckets.delete(best);
      pending -= 1;
      visited += 1;
      if (visited % 250 === 0) await new Promise((resolve) => setImmediate(resolve));
      if (state.phase === PHASES.ENDING) {
        endings.add(state.endingId);
        missing.delete(state.endingId);
        continue;
      }
      for (const actions of moves(state, adventure)) {
        for (const next of play(state, actions, catalog)) {
          const key = signature(next, read);
          if (seen.has(key)) continue;
          seen.add(key);
          violations(next, state, adventure).forEach((v) => broken.add(v));
          const rank = score(next);
          if (!buckets.has(rank)) buckets.set(rank, []);
          buckets.get(rank).push(next);
          pending += 1;
        }
      }
    }
    states += visited;
    complete = pending === 0; // tout l'espace de jeu a été parcouru
  }
  return { endings, missing: [...missing], states, complete: complete || missing.size === 0, violations: broken };
}

/** Tous les groupes de `n` personnages parmi `ids`. */
export function combinations(ids, n) {
  if (n === 0) return [[]];
  if (ids.length < n) return [];
  const [first, ...rest] = ids;
  return [...combinations(rest, n - 1).map((c) => [first, ...c]), ...combinations(rest, n)];
}
