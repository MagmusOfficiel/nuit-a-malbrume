// Logique commune du menu GameNight (télé et téléphone), sans React : nombre de joueurs et
// réglages construits d'après la description envoyée par le serveur (docs/protocol.md §16).

/** Bornes de joueurs d'un jeu, en texte : « 2 à 6 joueurs », « 3 joueurs ». */
export function playersLabel(entry) {
  if (entry.minPlayers === entry.maxPlayers) return `${entry.minPlayers} joueur${entry.minPlayers > 1 ? 's' : ''}`;
  return `${entry.minPlayers} à ${entry.maxPlayers} joueurs`;
}

/**
 * Le jeu est-il jouable avec `count` joueurs ? `reason` explique pourquoi pas.
 * @returns {{ ok: boolean, reason: string|null }}
 */
export function playerFit(entry, count) {
  if (count < entry.minPlayers) {
    const missing = entry.minPlayers - count;
    return { ok: false, reason: `Il manque ${missing} joueur${missing > 1 ? 's' : ''}.` };
  }
  if (count > entry.maxPlayers) return { ok: false, reason: `${entry.maxPlayers} joueurs au maximum.` };
  return { ok: true, reason: null };
}

/** Unité d'un réglage entier, devinée d'après son identifiant (durées). */
export function settingUnit(def) {
  if (/seconds?$/i.test(def.id)) return 's';
  if (/minutes?$/i.test(def.id)) return 'min';
  return '';
}

/** Valeur de départ d'un réglage : défaut du serveur, sinon vide (facultatif) ou première valeur permise. */
export function initialValue(def) {
  if (def.default !== null && def.default !== undefined) return def.default;
  if (def.optional) return null;
  if (def.type === 'integer') return def.min ?? 0;
  if (def.type === 'boolean') return false;
  return def.options?.[0]?.value ?? null;
}

export function initialValues(defs = []) {
  return Object.fromEntries(defs.map((d) => [d.id, initialValue(d)]));
}

/** Entier borné par min et max. */
export function clampInteger(def, value) {
  let n = Math.round(Number(value));
  if (!Number.isFinite(n)) n = initialValue(def) ?? 0;
  if (def.min !== null && def.min !== undefined) n = Math.max(def.min, n);
  if (def.max !== null && def.max !== undefined) n = Math.min(def.max, n);
  return n;
}

/** Réglages à envoyer avec menu:select : les valeurs vides (réglages facultatifs) sont omises. */
export function settingsPayload(defs = [], values = {}) {
  const out = {};
  for (const def of defs) {
    const value = values[def.id];
    if (value === null || value === undefined || value === '') continue;
    out[def.id] = def.type === 'integer' ? clampInteger(def, value) : value;
  }
  return out;
}

/** Joueurs classés par score cumulé (décroissant), à égalité dans l'ordre d'arrivée. */
export function ranking(players = [], scores = {}) {
  return players
    .map((p, index) => ({ ...p, points: scores[p.id] ?? 0, index }))
    .sort((a, b) => b.points - a.points || a.index - b.index);
}
