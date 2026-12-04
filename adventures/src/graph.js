// Lecture du graphe des scènes, partagée par validate.js et rules.js.

/** Normalise le champ « next » en liste de règles { when?, scene? | ending? | autoEnding? }. */
export function normalizeNext(next) {
  if (next === undefined || next === null) return [];
  if (typeof next === 'string') return [{ scene: next }];
  if (Array.isArray(next)) return next;
  return [next];
}

/** Suites que le moteur peut réellement suivre : rien après la première règle sans « when ». */
export function liveRules(next) {
  const rules = normalizeNext(next);
  const fallback = rules.findIndex((r) => !r.when);
  // Aucune règle par défaut : le moteur retombe sur la sélection automatique d'une fin.
  return fallback === -1 ? [...rules, { autoEnding: true }] : rules.slice(0, fallback + 1);
}

/**
 * Toutes les sorties d'une scène : { rule, effects, condition } où effects sont les effets de la
 * branche suivie (choix ou issue d'énigme) et condition celle du choix.
 */
export function sceneBranches(scene) {
  const branch = (next, effects = [], condition = undefined) =>
    liveRules(next).map((rule) => ({ rule, effects, condition }));
  if (scene.type === 'narration') return branch(scene.next);
  if (scene.type === 'puzzle') {
    const { onSuccess, onTimeout } = scene.puzzle;
    return [...branch(onSuccess.next, onSuccess.effects), ...branch(onTimeout.next, onTimeout.effects)];
  }
  return scene.choices.flatMap((c) => branch(c.next, c.effects, c.condition));
}

/** Tous les effets qu'une scène peut appliquer. */
export function sceneEffects(scene) {
  const out = [...(scene.onEnter || [])];
  if (scene.type === 'choice') {
    for (const c of scene.choices) out.push(...(c.effects || []));
    for (const a of scene.personalActions || []) {
      for (const o of a.outcomes) out.push(...(o.effects || []));
    }
  }
  if (scene.type === 'puzzle') {
    out.push(...(scene.puzzle.onSuccess.effects || []), ...(scene.puzzle.onTimeout.effects || []));
  }
  return out;
}

/** Scènes accessibles depuis la scène de départ. */
export function reachableScenes(adv) {
  const seen = new Set();
  const queue = adv.scenes[adv.start] ? [adv.start] : [];
  queue.forEach((id) => seen.add(id));
  while (queue.length) {
    const id = queue.shift();
    for (const { rule } of sceneBranches(adv.scenes[id])) {
      if (rule.scene !== undefined && adv.scenes[rule.scene] && !seen.has(rule.scene)) {
        seen.add(rule.scene);
        queue.push(rule.scene);
      }
    }
  }
  return seen;
}
