// Mesure unique de la durée d'une partie, partagée par le validateur (via estimatedSeconds) et par
// les parties simulées (packages/client-tv/test/recette.test.js).
//
//   durée = temps minuté par le serveur (narration, révélation des votes, morts, énigme non résolue)
//         + réflexion des joueurs à chaque vote et à chaque énigme résolue.
//
// La réflexion est une hypothèse (aucune partie réelle chronométrée). Elle ne dépasse jamais le
// minuteur : un vote d'urgence de 30 s ne peut pas durer 90 s.

import { PACING, RULES, lineDurationMs } from '../../packages/engine/src/constants.js';

export const THINKING = Object.freeze({
  VOTE_SECONDS: 90, // milieu de « 1 à 2 minutes »
  PUZZLE_SECONDS: 150 // milieu de « 2 à 3 minutes »
});

/** Réflexion comptée pour le vote d'une scène, en secondes. */
export function voteThinkingSeconds(adv, scene) {
  const timer = scene.timerSeconds ?? adv.settings?.voteSeconds ?? RULES.VOTE_SECONDS;
  return Math.min(THINKING.VOTE_SECONDS, timer);
}

/** Réflexion comptée pour une énigme résolue, en secondes. */
export function puzzleThinkingSeconds(scene) {
  return Math.min(THINKING.PUZZLE_SECONDS, scene.puzzle.timeLimitSeconds);
}

/** Une ligne conditionnelle n'est lue qu'une partie du temps : elle compte pour moitié. */
function linesSeconds(lines = []) {
  return lines.reduce((sum, l) => sum + (lineDurationMs(l.text) / 1000) * (l.condition ? 0.5 : 1), 0);
}

function deathsSeconds(effects = []) {
  return effects.filter((e) => e.kill !== undefined).length * (PACING.DEATH_MS / 1000);
}

/**
 * Durée d'une scène d'après son contenu, arrondie à 5 s : lignes d'entrée, puis vote (réflexion,
 * révélation, suite moyenne des choix) ou énigme (réflexion, suite en cas de réussite).
 * C'est la valeur attendue dans « estimatedSeconds ».
 */
export function estimateSceneSeconds(adv, scene) {
  let seconds = linesSeconds(scene.lines) + deathsSeconds(scene.onEnter);
  if (scene.type === 'choice') {
    const outcomes = scene.choices.map((c) => linesSeconds(c.lines) + deathsSeconds(c.effects));
    seconds += voteThinkingSeconds(adv, scene) + PACING.REVEAL_MS / 1000;
    seconds += outcomes.reduce((a, b) => a + b, 0) / outcomes.length;
  } else if (scene.type === 'puzzle') {
    const { onSuccess } = scene.puzzle;
    seconds += puzzleThinkingSeconds(scene) + linesSeconds(onSuccess.lines) + deathsSeconds(onSuccess.effects);
  }
  return Math.max(5, Math.round(seconds / 5) * 5);
}
