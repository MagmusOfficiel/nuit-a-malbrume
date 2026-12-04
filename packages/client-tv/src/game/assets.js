// Adresses des images du dossier assets/ (docs/architecture.md §18). Fonctions pures.
// Le build fournit la liste des images présentes (__MB_IMAGES__, voir vite.config.js) : une image
// absente n'est pas demandée, ce qui évite les 404 dans la console. Sans liste (tests), on tente
// le chargement et le composant se replie sur « onError ».

const ABSOLUTE = /^(https?:|data:)/i;

/** @returns {string|null} adresse à charger, ou null si l'image est connue comme absente. */
export function assetUrl(path) {
  if (!path) return null;
  if (ABSOLUTE.test(path)) return path;
  const relative = path.replace(/^(\.?\/)+/, '');
  const manifest = typeof __MB_IMAGES__ === 'undefined' ? null : __MB_IMAGES__;
  if (manifest && !manifest.includes(relative)) return null;
  return `${import.meta.env.BASE_URL}${relative}`;
}

export function portraitPath(adventureId, character) {
  if (character?.portrait) return character.portrait;
  return adventureId && character ? `images/${adventureId}/portraits/${character.id}.jpg` : null;
}

export function itemImagePath(adventureId, imageKey) {
  return adventureId && imageKey ? `images/${adventureId}/items/${imageKey}.png` : null;
}
