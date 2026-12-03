// Règles du cahier des charges, partagées par le moteur, le serveur et les clients.
// Une aventure peut surcharger certaines valeurs (settings.voteSeconds, timerSeconds,
// menace.*, puzzle.hint.afterErrors…) : ces constantes sont les valeurs par défaut.

export const RULES = Object.freeze({
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 6,
  VOTE_SECONDS: 120, // minuteur de vote par défaut : 2 minutes
  MENACE_MIN: 0,
  MENACE_MAX: 100,
  WRONG_ANSWER_MENACE: 10, // hausse de Menace par mauvaise réponse (défaut)
  HINT_AFTER_ERRORS: 3, // indice proposé après 3 erreurs
  HINT_MENACE_COST: 10, // prix de l'indice en Menace (défaut)
  ANSWER_COOLDOWN_MS: 2000 // une réponse d'énigme par joueur toutes les 2 secondes
});

export const ROOM = Object.freeze({
  CODE_LENGTH: 4,
  // Lettres sans ambiguïté à l'écran ou à l'oral (pas de I, O, Q, ni de 0/1).
  CODE_ALPHABET: 'ABCDEFGHJKLMNPRSTUVWXYZ',
  NAME_MAX_LENGTH: 16,
  // Une salle sans aucune connexion (télé ni joueur) est supprimée après ce délai.
  IDLE_TTL_MS: 30 * 60 * 1000,
  // Délai pendant lequel un joueur déconnecté est encore attendu au vote.
  DISCONNECT_GRACE_MS: 15 * 1000,
  // Un hôte déconnecté depuis ce délai cède son rôle au joueur connecté le plus ancien.
  HOST_TRANSFER_MS: 60 * 1000
});

// Cadence de la narration, pilotée par le serveur (la télé ne fait qu'afficher).
export const PACING = Object.freeze({
  LINE_BASE_MS: 2500,
  LINE_PER_CHAR_MS: 50,
  LINE_MIN_MS: 3000,
  LINE_MAX_MS: 12000,
  REVEAL_MS: 6000, // révélation des votes
  REVEAL_TIEBREAK_MS: 9000, // révélation avec animation pièce / roulette
  DEATH_MS: 6000 // annonce d'une mort
});

/** Durée d'affichage d'une ligne de narration, en millisecondes. */
export function lineDurationMs(text) {
  const raw = PACING.LINE_BASE_MS + PACING.LINE_PER_CHAR_MS * String(text ?? '').length;
  return Math.min(PACING.LINE_MAX_MS, Math.max(PACING.LINE_MIN_MS, raw));
}

/**
 * Normalisation des réponses d'énigme : insensible à la casse, aux accents,
 * aux espaces et aux séparateurs (- _ . ,). « Rouge-Bleu vert » == « ROUGEBLEUVERT ».
 */
export function normalizeAnswer(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[\s\-_.,]/g, '');
}
