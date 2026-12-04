// Adresse du serveur de jeu.
// APK : adresse saisie sur la télé (mémorisée), sinon variable de build VITE_SERVER_URL.
// Navigateur (/tv/) : variable de build, sinon l'origine de la page.

export const STORAGE_KEY = 'malbrume.tv.serverUrl';

/**
 * Transforme une saisie en origine (« https://hote[:port] »), ou null si elle est inutilisable.
 * Le chemin est ignoré : « mon-jeu.onrender.com/tv/ » devient « https://mon-jeu.onrender.com ».
 */
export function normalizeServerUrl(input, { requireHttps = false } = {}) {
  let text = String(input ?? '').trim();
  if (!text || /\s/.test(text)) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = `https://${text}`;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (requireHttps && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  // Un nom sans point (hors localhost) est presque toujours une faute de frappe à la télécommande.
  if (url.hostname !== 'localhost' && !url.hostname.includes('.')) return null;
  return url.origin;
}

export function resolveServerUrl({ native, stored, buildUrl, pageOrigin }) {
  const options = { requireHttps: native };
  if (native) {
    return normalizeServerUrl(stored, options) ?? normalizeServerUrl(buildUrl, options);
  }
  return normalizeServerUrl(buildUrl, options) ?? pageOrigin ?? null;
}

// localStorage peut être indisponible : l'appli reste utilisable.
export function readStoredUrl(storage) {
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeUrl(storage, url) {
  try {
    storage.setItem(STORAGE_KEY, url);
  } catch {
    // L'adresse ne sera pas mémorisée.
  }
}
