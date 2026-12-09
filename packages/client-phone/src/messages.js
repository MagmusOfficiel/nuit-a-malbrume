// Textes d'erreur du téléphone (docs/design.md §8).

const MESSAGES = {
  ROOM_NOT_FOUND: "Cette salle n'existe pas. Vérifiez le code sur la télé.",
  ROOM_FULL: 'La salle est complète.',
  GAME_IN_PROGRESS: 'La partie a déjà commencé. Attendez la prochaine !',
  NAME_INVALID: 'Choisissez un prénom de 1 à 16 caractères.',
  NAME_TAKEN: 'Ce prénom est déjà pris dans la salle.',
  BAD_TOKEN: 'Votre place a expiré. Rejoignez de nouveau la salle.',
  NOT_HOST: "Seul l'hôte peut faire cela.",
  WRONG_PHASE: 'Pas maintenant.',
  NOT_ENOUGH_PLAYERS: 'Il faut au moins 2 joueurs.',
  PLAYER_COUNT_MISMATCH: "Ce jeu n'est pas prévu pour ce nombre de joueurs.",
  UNKNOWN_GAME: "Ce jeu n'existe plus. Choisissez-en un autre.",
  CHARACTER_TAKEN: 'Ce personnage vient d’être pris.',
  NOT_ALLOWED: 'Vous ne pouvez pas faire cela.',
  STALE: 'Trop tard, l’histoire a avancé.',
  ALREADY_DONE: 'Vous avez déjà agi pendant ce vote.',
  HINT_UNAVAILABLE: 'L’indice n’est pas disponible.',
  RATE_LIMITED: 'Doucement ! Attendez 2 secondes.',
  BAD_REQUEST: 'Cette action n’est pas possible pour le moment.',
  INTERNAL: 'Le serveur a rencontré un problème. Réessayez.',
  OFFLINE: 'Pas de connexion. Patientez un instant.',
  TIMEOUT: 'Le serveur ne répond pas. Réessayez.'
};

/** Refus attendus après une transition rapide : l'écran est déjà à jour. */
export const SILENT_CODES = Object.freeze(['STALE', 'WRONG_PHASE']);

export function messageFor(code) {
  return MESSAGES[code] ?? 'Quelque chose s’est mal passé. Réessayez.';
}
