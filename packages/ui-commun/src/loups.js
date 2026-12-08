// Logique d'affichage des « Loups de Malbrume », commune à la télé et au téléphone (sans React).
// Les noms et descriptions des rôles, les répartitions proposées et les durées fixes viennent du
// contenu JSON du jeu (packages/games/loups/content/loups.json) : rien n'est écrit en dur ici.
// Ces données ne sont pas secrètes : seule l'attribution des rôles l'est, et elle vient du serveur.
import CONTENT from '../../games/loups/content/loups.json';

export const LOUPS_ID = 'loups';

const ROLES = new Map(CONTENT.roles.map((r) => [r.id, r]));

/** Ordre d'affichage des rôles (celui du contenu JSON). */
export const ROLE_ORDER = CONTENT.roles.map((r) => r.id);

/** Rôles spéciaux réglables par l'hôte (cases à cocher du module serveur). */
export const SPECIAL_ROLES = ['voyante', 'sorciere', 'chasseur', 'cupidon'];

/** Réglages qui n'ont de sens qu'avec « Rôles choisis par l'hôte ». */
export const CUSTOM_ROLE_SETTINGS = ['loups', ...SPECIAL_ROLES];

/** Nom affiché d'un rôle (« Loup de Malbrume »), ou l'identifiant s'il est inconnu. */
export function roleName(roleId) {
  return ROLES.get(roleId)?.nom ?? roleId ?? '';
}

/** Fiche complète d'un rôle : { id, nom, camp, description, but }, ou null. */
export function roleCard(roleId) {
  return ROLES.get(roleId) ?? null;
}

const CAMPS = {
  loups: 'Les loups',
  villageois: 'Les villageois',
  amoureux: 'Les amoureux',
  personne: 'Personne'
};

export function campName(camp) {
  return CAMPS[camp] ?? camp;
}

// ---------------------------------------------------------------------------
// Images : noms de fichiers de images/LISTE-IMAGES.md, section 8 (dossier assets/images/loups/).
// Une image absente est remplacée par l'image de remplacement de FallbackImage.
// ---------------------------------------------------------------------------

const IMAGE_DIR = 'images/loups';

/** Portrait de rôle (1:1) : images/loups/roles/<roleId>.jpg */
export function roleImagePath(roleId) {
  return ROLES.has(roleId) ? `${IMAGE_DIR}/roles/${roleId}.jpg` : null;
}

/** Décor de la télé (16:9) selon la phase et le vainqueur. */
export function sceneImagePath(view) {
  if (!view) return null;
  if (view.over && view.winner) return `${IMAGE_DIR}/scenes/fin-${view.winner.camp}.jpg`;
  switch (view.phase) {
    case 'prelude':
      return `${IMAGE_DIR}/scenes/village.jpg`;
    case 'nuit':
      return `${IMAGE_DIR}/scenes/nuit.jpg`;
    case 'aube':
      return `${IMAGE_DIR}/scenes/aube.jpg`;
    case 'debat':
    case 'vote':
    case 'verdict':
      return `${IMAGE_DIR}/scenes/place.jpg`;
    case 'chasseur':
    case 'tir':
      return `${IMAGE_DIR}/scenes/chasseur.jpg`;
    default:
      return null;
  }
}

/** Toutes les images du jeu (vérifiées par les tests contre LISTE-IMAGES.md). */
export function allImagePaths() {
  const scenes = ['village', 'nuit', 'aube', 'place', 'chasseur', 'fin-villageois', 'fin-loups', 'fin-amoureux', 'fin-personne'];
  return [...ROLE_ORDER.map(roleImagePath), ...scenes.map((s) => `${IMAGE_DIR}/scenes/${s}.jpg`)];
}

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

const PHASE_TITLES = {
  prelude: 'Chacun découvre son rôle',
  nuit: 'La nuit',
  aube: "L'aube",
  debat: 'Le débat',
  vote: 'Le vote du village',
  verdict: 'Le verdict',
  chasseur: 'Le dernier tir du chasseur',
  tir: 'Le coup de feu',
  fin: 'Fin de la partie'
};

/** Titre de la phase ; la nuit porte son numéro, le jour aussi. */
export function phaseTitle(view) {
  if (!view) return '';
  if (view.phase === 'nuit') return `Nuit ${view.night}`;
  if (['aube', 'debat', 'vote', 'verdict'].includes(view.phase) && view.day) return `Jour ${view.day} · ${PHASE_TITLES[view.phase]}`;
  return PHASE_TITLES[view.phase] ?? '';
}

export const isNight = (view) => view?.phase === 'nuit';

/** Durée de chaque étape de nuit et du débat, pour la barre de progression (réglages de l'hôte). */
export function phaseDurationMs(view, settings = {}) {
  if (!view) return null;
  const fixed = CONTENT.durees;
  switch (view.phase) {
    case 'prelude':
      return fixed.prelude * 1000;
    case 'nuit':
      return (settings.nuitSecondes ?? 25) * 1000;
    case 'debat':
      return (settings.debatSecondes ?? 120) * 1000;
    case 'vote':
      return (settings.voteSecondes ?? 120) * 1000;
    case 'aube':
    case 'verdict':
    case 'tir':
    case 'chasseur':
      return fixed[view.phase] * 1000;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Réglages de l'hôte
// ---------------------------------------------------------------------------

/** Répartition proposée par le contenu JSON pour ce nombre de joueurs, ou null. */
export function proposedComposition(count) {
  const r = CONTENT.repartitions[String(count)];
  return r ? { ...r } : null;
}

/**
 * Composition qu'obtiendra la partie avec ces réglages (même calcul que le moteur serveur).
 * @returns {{ composition: Record<string, number>|null, error: string|null }}
 */
export function previewComposition(values = {}, count) {
  if (values.composition !== 'personnalisee') {
    const composition = proposedComposition(count);
    return composition ? { composition, error: null } : { composition: null, error: 'Il faut de 5 à 12 joueurs.' };
  }
  const loups = values.loups ?? 1;
  const composition = { loup: loups, villageois: 0 };
  for (const role of SPECIAL_ROLES) composition[role] = values[role] ? 1 : 0;
  const used = ROLE_ORDER.reduce((sum, r) => sum + (composition[r] ?? 0), 0);
  if (used > count) return { composition: null, error: `Trop de rôles pour ${count} joueurs.` };
  composition.villageois = count - used;
  if (loups * 2 >= count) return { composition: null, error: 'Les loups doivent être moins nombreux que les villageois au départ.' };
  return { composition, error: null };
}

/** « 1 Loup de Malbrume, 2 Villageois, 1 Voyante » (rôles absents omis). */
export function compositionText(composition) {
  if (!composition) return '';
  return ROLE_ORDER.filter((r) => composition[r] > 0)
    .map((r) => `${composition[r]} ${roleName(r)}`)
    .join(', ');
}

// ---------------------------------------------------------------------------
// Minuteurs : les échéances du moteur sont à l'heure du serveur. `clockOffset` (heure du serveur
// moins heure locale, mesuré à session:sync) corrige un téléphone ou une télé mal à l'heure.
// ---------------------------------------------------------------------------

/** Millisecondes restantes avant une échéance du serveur (null : pas de minuteur). */
export function remainingMs(deadline, clockOffset = 0, now = Date.now()) {
  if (typeof deadline !== 'number') return null;
  return Math.max(0, deadline - (now + (clockOffset || 0)));
}

export function formatSeconds(ms) {
  const total = Math.ceil((ms ?? 0) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Répartition des voix d'un vote clos, du plus voté au moins voté (sans les choix à 0). */
export function tallyRows(result, names = {}) {
  if (!result?.tally) return [];
  return result.tally
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((row) => ({ ...row, voters: row.playerIds.map((id) => names[id] ?? id) }));
}
