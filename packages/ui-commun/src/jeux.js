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

/**
 * Écran « Comment jouer » de la télé au lancement d'un jeu : 5 phrases courtes au maximum,
 * lisibles en 30 secondes. Clé = identifiant du module (« aventure » pour l'histoire à choix).
 */
export const COMMENT_JOUER_MAX_PHRASES = 5;

export const COMMENT_JOUER = Object.freeze({
  aventure: Object.freeze({
    titre: 'Nuit à Malbrume : comment jouer',
    phrases: Object.freeze([
      'La télé raconte l’histoire, vos téléphones servent de manettes.',
      'À chaque choix, tout le monde vote : la majorité l’emporte.',
      'Le vote se ferme quand tout le monde a voté, ou à la fin du minuteur.',
      'Pour les énigmes, lisez vos indices secrets à voix haute.',
      'Attention : la Menace monte à chaque erreur, et on peut mourir.'
    ])
  }),
  loups: Object.freeze({
    titre: 'Les Loups de Malbrume : comment jouer',
    phrases: Object.freeze([
      'Chacun reçoit en secret un rôle sur son téléphone.',
      'La nuit, tout le monde ferme les yeux : les loups choisissent une victime.',
      'Le jour, le village débat puis vote pour éliminer un suspect.',
      'Les villageois gagnent s’ils éliminent tous les loups.',
      'Les loups gagnent quand ils sont aussi nombreux que les villageois.'
    ])
  }),
  manoir: Object.freeze({
    titre: 'Meurtre au manoir : comment jouer',
    phrases: Object.freeze([
      'Un meurtre a eu lieu : trouvez le coupable, l’arme et la pièce.',
      'À votre tour, lancez le dé et déplacez votre pion.',
      'Dans une pièce, faites une hypothèse sur votre téléphone.',
      'Les autres joueurs peuvent la réfuter en montrant une carte.',
      'Notez vos déductions dans le carnet, puis accusez au bon moment.'
    ])
  }),
  imposteur: Object.freeze({
    titre: 'L’Imposteur : comment jouer',
    phrases: Object.freeze([
      'Chacun reçoit un mot secret sur son téléphone.',
      'L’imposteur a un mot différent, sans le savoir.',
      'À tour de rôle, donnez un indice sans dire votre mot.',
      'Puis votez pour démasquer l’imposteur.',
      'Mr. White, s’il y en a un, n’a aucun mot et doit bluffer.'
    ])
  }),
  tournee: Object.freeze({
    titre: 'Tournée générale : comment jouer',
    phrases: Object.freeze([
      'Jeu réservé aux plus de 18 ans, à jouer avec modération.',
      'Une carte apparaît à la télé : défi, vote, « je n’ai jamais » ou règle.',
      'Suivez la consigne et répondez sur votre téléphone.',
      'Personne n’est obligé de boire : le mode Sans alcool existe.',
      'Les points s’ajoutent au score de la salle.'
    ])
  })
});

/** Contenu de l'écran « Comment jouer » d'un jeu, ou null s'il n'en a pas. */
export const commentJouer = (gameId) => COMMENT_JOUER[gameId] ?? null;
