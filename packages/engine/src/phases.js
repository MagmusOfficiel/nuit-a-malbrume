// Machine à états d'une salle de jeu (contrat partagé moteur / serveur / clients).
// Voir docs/architecture.md, section « Machine à états ».
// Ce fichier ne contient AUCUNE logique d'histoire : seulement les phases et les
// transitions autorisées. Le moteur (T-2) décide quand passer d'une phase à l'autre.

export const PHASES = Object.freeze({
  LOBBY: 'lobby', // la télé affiche le code et le QR, les joueurs rejoignent
  ADVENTURE_SELECT: 'adventureSelect', // l'hôte choisit l'aventure
  CHARACTER_ASSIGN: 'characterAssign', // attribution des personnages (hasard ou choix)
  NARRATION: 'narration', // la télé déroule des lignes de narration / dialogue
  VOTE: 'vote', // vote en cours (ou décision solitaire), minuteur actif
  REVEAL: 'reveal', // révélation de la répartition des votes (+ tirage en cas d'égalité)
  PUZZLE: 'puzzle', // énigme en cours, minuteur actif
  DEATH: 'death', // annonce de la mort d'un personnage
  ENDING: 'ending', // fin atteinte, récapitulatif
  PAUSED: 'paused' // pause de l'hôte : minuteurs gelés, retour à la phase précédente
});

export const ALL_PHASES = Object.freeze(Object.values(PHASES));

/** Phases avant le lancement : on peut encore rejoindre la salle. */
export const PRE_GAME_PHASES = Object.freeze([PHASES.LOBBY, PHASES.ADVENTURE_SELECT, PHASES.CHARACTER_ASSIGN]);

/** Phases de jeu pendant lesquelles l'hôte peut mettre en pause. */
export const PAUSABLE_PHASES = Object.freeze([
  PHASES.NARRATION,
  PHASES.VOTE,
  PHASES.REVEAL,
  PHASES.PUZZLE,
  PHASES.DEATH
]);

/** Phases que l'hôte peut écourter (« passer une narration »). */
export const SKIPPABLE_PHASES = Object.freeze([PHASES.NARRATION, PHASES.REVEAL, PHASES.DEATH]);

/** Phases qui portent un minuteur (gelé pendant la pause). */
export const TIMED_PHASES = Object.freeze([PHASES.VOTE, PHASES.PUZZLE]);

// Transitions autorisées : from -> [to...]
// Toute phase de jeu peut aller vers ENDING (plus aucun joueur vivant, ou fin directe).
export const TRANSITIONS = Object.freeze({
  [PHASES.LOBBY]: [PHASES.ADVENTURE_SELECT],
  [PHASES.ADVENTURE_SELECT]: [PHASES.LOBBY, PHASES.CHARACTER_ASSIGN],
  [PHASES.CHARACTER_ASSIGN]: [PHASES.ADVENTURE_SELECT, PHASES.NARRATION, PHASES.VOTE, PHASES.PUZZLE, PHASES.DEATH],
  [PHASES.NARRATION]: [PHASES.NARRATION, PHASES.VOTE, PHASES.PUZZLE, PHASES.DEATH, PHASES.ENDING, PHASES.PAUSED],
  [PHASES.VOTE]: [PHASES.REVEAL, PHASES.PAUSED],
  [PHASES.REVEAL]: [PHASES.NARRATION, PHASES.VOTE, PHASES.PUZZLE, PHASES.DEATH, PHASES.ENDING, PHASES.PAUSED],
  [PHASES.PUZZLE]: [PHASES.NARRATION, PHASES.VOTE, PHASES.PUZZLE, PHASES.DEATH, PHASES.ENDING, PHASES.PAUSED],
  [PHASES.DEATH]: [PHASES.DEATH, PHASES.NARRATION, PHASES.VOTE, PHASES.PUZZLE, PHASES.ENDING, PHASES.PAUSED],
  [PHASES.ENDING]: [PHASES.LOBBY],
  // Depuis la pause, on revient à la phase mémorisée (resumePhase) : voir canTransition.
  [PHASES.PAUSED]: [...PAUSABLE_PHASES]
});

/**
 * Indique si la transition from -> to est autorisée.
 * Pour PAUSED -> x, resumePhase (la phase mise en pause) doit être égale à x.
 */
export function canTransition(from, to, resumePhase) {
  const allowed = TRANSITIONS[from];
  if (!allowed || !allowed.includes(to)) return false;
  if (from === PHASES.PAUSED && resumePhase !== undefined) return to === resumePhase;
  return true;
}

/** Lève une erreur si la transition est interdite. */
export function assertTransition(from, to, resumePhase) {
  if (!canTransition(from, to, resumePhase)) {
    throw new Error(`Transition interdite : ${from} -> ${to}`);
  }
}

export function isInGame(phase) {
  return !PRE_GAME_PHASES.includes(phase) && phase !== PHASES.ENDING;
}
