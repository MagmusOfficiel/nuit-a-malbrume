// Évaluation des conditions d'aventure sur l'état de la partie (fonctions pures).

/** Nombre de personnages vivants, joués ou non. */
export function countSurvivors(state) {
  return Object.values(state.characters || {}).filter((c) => c.alive).length;
}

export function isPlayed(state, characterId) {
  return state.players.some((p) => p.characterId === characterId);
}

export function isAlive(state, characterId) {
  return Boolean(state.characters?.[characterId]?.alive);
}

function inRange(value, range) {
  if (!range) return true;
  if (range.gte !== undefined && value < range.gte) return false;
  if (range.lte !== undefined && value > range.lte) return false;
  return true;
}

/** Évalue une condition ; une condition absente est vraie. */
export function evalCondition(cond, state) {
  if (cond === undefined || cond === null) return true;
  if (Array.isArray(cond.all)) return cond.all.every((c) => evalCondition(c, state));
  if (Array.isArray(cond.any)) return cond.any.some((c) => evalCondition(c, state));
  if (cond.not !== undefined) return !evalCondition(cond.not, state);
  if (cond.flag !== undefined) return Boolean(state.flags?.[cond.flag]) === (cond.is ?? true);
  if (cond.counter !== undefined) {
    const v = state.counters?.[cond.counter] ?? 0;
    if (cond.eq !== undefined && v !== cond.eq) return false;
    return inRange(v, cond);
  }
  if (cond.menace !== undefined) return inRange(state.menace, cond.menace);
  if (cond.survivors !== undefined) return inRange(countSurvivors(state), cond.survivors);
  if (cond.alive !== undefined) return isAlive(state, cond.alive);
  if (cond.dead !== undefined) return Boolean(state.characters?.[cond.dead]) && !isAlive(state, cond.dead);
  if (cond.played !== undefined) return isPlayed(state, cond.played);
  if (cond.wounded !== undefined) return isAlive(state, cond.wounded) && Boolean(state.characters[cond.wounded].wounded);
  if (cond.hasItem !== undefined) {
    const holder = state.items?.[cond.hasItem]?.holder ?? null;
    return cond.by !== undefined ? holder === cond.by : holder !== null;
  }
  if (cond.itemShown !== undefined) return Boolean(state.items?.[cond.itemShown]?.shown);
  return false;
}

/** Une fin est éligible à la sélection automatique si sa condition et ses survivants sont vrais. */
export function endingMatches(ending, state) {
  return evalCondition(ending.condition, state) && inRange(countSurvivors(state), ending.survivors);
}

/** Sélection automatique : première fin éligible, sinon la dernière du tableau. */
export function selectAutoEnding(adv, state) {
  return adv.endings.find((e) => endingMatches(e, state)) ?? adv.endings[adv.endings.length - 1];
}
