// Repères de son et d'image envoyés à la télé (docs/protocol.md §13 à §15). Fonctions pures.
// Le moteur calcule tout : la télé ne déduit rien de la Menace. Les chemins d'image sont
// relatifs au dossier assets/ (docs/architecture.md §18).

export const AUDIO_DEFAULTS = Object.freeze({ volume: 80, muted: false });

export const NO_AMBIENCE = 'amb_aucune';
export const NO_MUSIC = 'mus_aucune';

const DEFAULT_MENACE_MUSIC = Object.freeze([
  { from: 0, cue: 'mus_calme' },
  { from: 40, cue: 'mus_tension' },
  { from: 70, cue: 'mus_danger' },
  { from: 90, cue: 'mus_poursuite' }
]);

const ENDING_MUSIC = Object.freeze({
  victoire: 'mus_fin_victoire',
  amere: 'mus_fin_amere',
  tragique: 'mus_fin_tragique',
  mystere: 'mus_fin_mystere'
});

/**
 * Palier de Menace : celui de plus grand « from » inférieur ou égal à la Menace.
 * level : rang du palier à partir de 0 (-1 si la Menace est sous le premier).
 */
export function menaceTier(adv, menace) {
  const tiers = [...(adv?.sound?.menaceMusic ?? DEFAULT_MENACE_MUSIC)].sort((a, b) => a.from - b.from);
  let level = -1;
  while (level + 1 < tiers.length && tiers[level + 1].from <= menace) level += 1;
  return { level, cue: level < 0 ? NO_MUSIC : tiers[level].cue };
}

/** Repères de la scène : la musique imposée par la scène remplace celle de la Menace. */
export function sceneSound(adv, state, scene) {
  const tier = menaceTier(adv, state.menace);
  return {
    ambience: state.ambience ?? NO_AMBIENCE,
    music: scene?.sound?.music ?? tier.cue,
    sfx: scene?.sound?.sfx ?? null,
    menaceTier: tier.level
  };
}

export function endingSound(adv, state, ending) {
  return {
    ambience: state.ambience ?? NO_AMBIENCE,
    music: ending.music ?? ENDING_MUSIC[ending.tone] ?? NO_MUSIC,
    sfx: null,
    menaceTier: menaceTier(adv, state.menace).level
  };
}

/** Boucles à jouer maintenant (sans effet ponctuel), ou null hors partie. */
export function currentSound(adv, state) {
  if (!adv || !state.sceneId) return null;
  const full = state.ending?.sound ?? sceneSound(adv, state, adv.scenes[state.sceneId]);
  return { ambience: full.ambience, music: full.music, menaceTier: full.menaceTier };
}

function imagePath(adv, key) {
  return `images/${adv.id}/scenes/${key}.jpg`;
}

/** Priorité : image (v2), puis media.background (v1), puis la convention par identifiant. */
function imageOf(adv, entry, defaultKey) {
  const imageKey = entry.image ?? defaultKey;
  const image = entry.image ? imagePath(adv, entry.image) : entry.media?.background ?? imagePath(adv, defaultKey);
  return { imageKey, image };
}

export function sceneImage(adv, sceneId, scene) {
  return imageOf(adv, scene, sceneId);
}

export function endingImage(adv, ending) {
  return imageOf(adv, ending, `fin-${ending.id}`);
}
