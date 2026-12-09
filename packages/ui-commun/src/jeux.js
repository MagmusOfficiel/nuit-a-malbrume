// Libellés et calculs partagés par les écrans de « L'Imposteur » et de « Tournée générale »
// (télé et téléphone). Purs : aucun accès au réseau ni à l'horloge.

export const IMPOSTEUR_ROLES = Object.freeze({ civil: 'Civil', imposteur: 'Imposteur', mrwhite: 'Mr. White' });
export const IMPOSTEUR_CAMPS = Object.freeze({ civils: 'les civils', imposteurs: 'les imposteurs', mrwhite: 'Mr. White' });

export const imposteurRole = (id) => IMPOSTEUR_ROLES[id] ?? '';
export const imposteurCamp = (id) => IMPOSTEUR_CAMPS[id] ?? '';

const IMPOSTEUR_TITRES = {
  decouverte: 'Découvrez votre mot',
  parole: 'Chacun donne un indice',
  vote: 'Qui est l’imposteur ?',
  mrwhite: 'Mr. White tente sa chance',
  revelation: 'Le verdict',
  bilan: 'Bilan de la partie',
  fin: 'Fin du jeu'
};

export const imposteurTitre = (phase) => IMPOSTEUR_TITRES[phase] ?? 'L’Imposteur';

/** Nom d'un joueur d'après la liste de la vue publique. */
export function nomDe(players, id) {
  return (players ?? []).find((p) => p.id === id)?.name ?? '';
}

/** Répartition d'un vote clos : lignes triées du plus au moins voté, sans les choix à 0. */
export function repartition(tally = []) {
  return [...tally].filter((row) => row.count > 0).sort((a, b) => b.count - a.count);
}

export const TOURNEE_TYPES_VOTE = Object.freeze(['vote', 'jamais']);

/** Une carte de Tournée générale appelle-t-elle un vote ? */
export const carteAVote = (carte) => Boolean(carte) && TOURNEE_TYPES_VOTE.includes(carte.type);
