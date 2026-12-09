// Adresse du serveur de jeu.
// APK : adresse saisie sur la télé (mémorisée), sinon variable de build VITE_SERVER_URL
// (https://game-night-qnj2.onrender.com par défaut dans le workflow GitHub Actions).
// Une fois le serveur réveillé, l'APK charge le client télé distant (« <serveur>/tv/ »).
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

/**
 * Vrai si la page vient d'un serveur distant en https (la WebView de l'APK a chargé « …/tv/ »),
 * faux pour la coquille embarquée dans l'APK (https://localhost) ou le développement local.
 */
export function isRemotePage(pageOrigin) {
  try {
    const url = new URL(pageOrigin);
    return url.protocol === 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1';
  } catch {
    return false;
  }
}

/** Origines de la coquille embarquée dans l'APK (WebView Capacitor). */
const SHELL_ORIGINS = ['https://localhost', 'http://localhost', 'capacitor://localhost'];

export function isEmbeddedShell(pageOrigin) {
  return SHELL_ORIGINS.includes(pageOrigin);
}

/**
 * Hôtes que la WebView peut charger : même liste que server.allowNavigation de capacitor.config.json.
 * Pour un autre hôte, l'APK garde le client embarqué (sinon Android ouvrirait le navigateur).
 */
export const REMOTE_HOSTS = ['game-night-qnj2.onrender.com', '*.onrender.com'];

export function canOpenRemote(serverUrl) {
  let host;
  try {
    host = new URL(serverUrl).hostname;
  } catch {
    return false;
  }
  return REMOTE_HOSTS.some((mask) => (mask.startsWith('*.') ? host.endsWith(mask.slice(1)) : host === mask));
}

/**
 * Adresse du client télé servi par le serveur. L'APK y bascule une fois le serveur réveillé :
 * les écrans et les jeux ajoutés plus tard arrivent sans réinstaller l'appli.
 */
export function remoteTvUrl(serverUrl) {
  return `${serverUrl}/tv/`;
}

export function resolveServerUrl({ native, stored, buildUrl, pageOrigin }) {
  const options = { requireHttps: native };
  // Page chargée depuis le serveur : c'est lui le serveur de jeu.
  if (native && isRemotePage(pageOrigin)) return pageOrigin;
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
