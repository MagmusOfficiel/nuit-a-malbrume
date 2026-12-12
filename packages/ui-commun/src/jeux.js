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

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Libellé du nombre de joueurs d'une carte de jeu : « 6 joueurs » (exact) ou « 3–8 joueurs » (plage). */
export function plageJoueurs({ min, max }) {
  return min === max ? `${max} joueur${max > 1 ? 's' : ''}` : `${min}–${max} joueurs`;
}

/**
 * Nombre de joueurs d'un jeu, pour la télé et le téléphone (une seule règle).
 * - nombre exact (min = max, aventures) : libellé « 4/6 joueurs » ;
 * - plage (min < max) : libellé « 3–8 joueurs ».
 * `peutLancer` est vrai quand min ≤ actuel ≤ max ; sinon `message` dit « Il manque 2 joueurs »,
 * « Il manque 1 joueur », « 1 joueur en trop » ou « 2 joueurs en trop » (null si tout va bien).
 * @param {{ actuel: number, min: number, max: number }} compte
 * @returns {{ libelle: string, peutLancer: boolean, message: string|null, manque: number, enTrop: number }}
 */
export function compteJoueurs({ actuel, min, max }) {
  const n = Number.isFinite(actuel) ? Math.max(0, Math.floor(actuel)) : 0;
  const libelle = min === max ? `${n}/${max} joueur${max > 1 ? 's' : ''}` : `${min}–${max} joueurs`;
  const manque = Math.max(0, min - n);
  const enTrop = Math.max(0, n - max);
  let message = null;
  if (manque > 0) message = `Il manque ${pluriel(manque, 'joueur')}`;
  else if (enTrop > 0) message = `${pluriel(enTrop, 'joueur')} en trop`;
  return { libelle, peutLancer: manque === 0 && enTrop === 0, message, manque, enTrop };
}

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

