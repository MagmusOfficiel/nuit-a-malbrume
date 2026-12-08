// Moteur de vote réutilisable (pur, sans I/O) : utilisé par l'aventure et par tout module de jeu.
// Règles du cahier des charges (§2 « Votes ») :
//   - minuteur réglable (durée par défaut 2 minutes) ; l'échéance est absolue (horloge injectée) ;
//   - on peut changer son vote tant que le vote n'est pas clos ;
//   - clôture dès que tous les votants vivants attendus ont voté ;
//   - le choix le plus voté l'emporte ; égalité : tirage au hasard, annoncé (pièce ou roulette) ;
//   - personne n'a voté : tirage au hasard parmi tous les choix (« l'hésitation coûte cher »).
// Aucune fonction ne modifie ses arguments : chacune renvoie un nouvel objet.

export const DEFAULT_VOTE_MS = 120_000;

/** Index aléatoire dans [0, n[ à partir d'un aléa injecté (valeur hors [0, 1[ ramenée dans les bornes). */
export function randomIndex(random, n) {
  const r = Number(typeof random === 'function' ? random() : 0);
  const i = Math.floor((Number.isFinite(r) ? r : 0) * n);
  return Math.min(n - 1, Math.max(0, i));
}

/** Élément tiré au hasard dans une liste non vide. */
export function pickRandom(random, list) {
  return list[randomIndex(random, list.length)];
}

/** Animation annoncée sur la télé quand plusieurs choix sont à égalité : pièce (2) ou roulette (3+). */
export function tiebreakFor(among) {
  if (!Array.isArray(among) || among.length < 2) return null;
  return { animation: among.length === 2 ? 'coin' : 'roulette', among: [...among] };
}

/** Tous les votants attendus ont voté (liste non vide). */
export function allVoted(ballots, expectedVoterIds) {
  return (
    Array.isArray(expectedVoterIds) &&
    expectedVoterIds.length > 0 &&
    expectedVoterIds.every((id) => ballots[id] !== undefined)
  );
}

/** Nombre de voix par choix (les bulletins pour un choix inconnu sont ignorés). */
export function countBallots(choiceIds, ballots) {
  const counts = new Map(choiceIds.map((id) => [id, 0]));
  for (const choiceId of Object.values(ballots || {})) {
    if (counts.has(choiceId)) counts.set(choiceId, counts.get(choiceId) + 1);
  }
  return counts;
}

/**
 * Dépouillement.
 * @param {object} p
 * @param {string[]} p.choiceIds choix ouverts, dans l'ordre d'affichage
 * @param {Record<string, string>} p.ballots votant -> choix
 * @param {() => number} p.random aléa injecté
 * @param {string[]} [p.noVotePool] choix tirables si personne n'a voté (défaut : tous)
 * @returns {{ winnerChoiceId: string, method: 'majority'|'tie'|'no_vote', tiebreak: null|{animation:string, among:string[]}, counts: Map<string, number> }}
 */
export function decideVote({ choiceIds, ballots, random, noVotePool }) {
  if (!Array.isArray(choiceIds) || choiceIds.length === 0) throw new Error('decideVote : aucun choix.');
  const counts = countBallots(choiceIds, ballots);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (total === 0) {
    const among = noVotePool && noVotePool.length ? [...noVotePool] : [...choiceIds];
    return { winnerChoiceId: pickRandom(random, among), method: 'no_vote', tiebreak: tiebreakFor(among), counts };
  }
  const max = Math.max(...counts.values());
  const top = choiceIds.filter((id) => counts.get(id) === max);
  if (top.length === 1) return { winnerChoiceId: top[0], method: 'majority', tiebreak: null, counts };
  return { winnerChoiceId: pickRandom(random, top), method: 'tie', tiebreak: tiebreakFor(top), counts };
}

// ---------------------------------------------------------------------------
// Vote complet (pour les modules de jeu) : ouverture, bulletins, clôture.
// ---------------------------------------------------------------------------

/**
 * Ouvre un vote.
 * @param {object} p
 * @param {string} p.voteId
 * @param {{id: string, label?: string}[]} p.choices
 * @param {string[]} p.voterIds votants autorisés (vivants)
 * @param {number} [p.durationMs] minuteur (défaut 2 minutes)
 * @param {number} p.now horloge injectée (ms)
 */
export function openVote({ voteId, choices, voterIds, durationMs = DEFAULT_VOTE_MS, now = 0 }) {
  if (!Array.isArray(choices) || choices.length === 0) throw new Error('openVote : aucun choix.');
  return {
    voteId,
    choices: choices.map((c) => ({ id: c.id, label: c.label ?? c.id })),
    voterIds: [...voterIds],
    durationMs,
    deadline: now + durationMs,
    ballots: {},
    closed: false,
    result: null
  };
}

/**
 * Enregistre (ou change) le bulletin d'un votant.
 * @returns {{ vote: object, error: null|{code: string, message: string} }}
 */
export function castVote(vote, voterId, choiceId) {
  if (!vote || vote.closed) return { vote, error: { code: 'STALE', message: 'Ce vote est terminé.' } };
  if (!vote.voterIds.includes(voterId)) return { vote, error: { code: 'NOT_ALLOWED', message: 'Vous ne votez pas.' } };
  if (!vote.choices.some((c) => c.id === choiceId)) return { vote, error: { code: 'NOT_ALLOWED', message: 'Choix inconnu.' } };
  return { vote: { ...vote, ballots: { ...vote.ballots, [voterId]: choiceId } }, error: null };
}

/** Votants qui ont déjà voté (pour les pastilles : qui a voté, jamais pour quoi). */
export function votedIds(vote) {
  return vote.voterIds.filter((id) => vote.ballots[id] !== undefined);
}

/** Tous les votants encore attendus (vivants, présents) ont voté. */
export function isComplete(vote, expectedVoterIds = vote.voterIds) {
  return allVoted(vote.ballots, expectedVoterIds);
}

/**
 * Clôt le vote et dépouille.
 * @param {object} vote
 * @param {{ random: () => number, reason?: 'all_voted'|'timeout'|string }} opts
 * @returns {object} le vote clos, avec `result` : { winnerChoiceId, method, tiebreak, tally, reason }
 */
export function closeVote(vote, { random, reason = 'timeout' } = {}) {
  if (vote.closed) return vote;
  const choiceIds = vote.choices.map((c) => c.id);
  const { winnerChoiceId, method, tiebreak, counts } = decideVote({ choiceIds, ballots: vote.ballots, random });
  const tally = vote.choices.map((c) => {
    const playerIds = Object.keys(vote.ballots).filter((pid) => vote.ballots[pid] === c.id);
    return { choiceId: c.id, label: c.label, count: counts.get(c.id), playerIds };
  });
  return { ...vote, closed: true, result: { winnerChoiceId, method, tiebreak, tally, reason } };
}
