// Jeton de reprise dans le localStorage. Toutes les erreurs sont absorbées :
// Safari en navigation privée peut refuser l'écriture.

export const STORAGE_KEY = 'malbrume.session';

/**
 * Clé du jeton pour une « place » : ?place=2 dans l'adresse donne malbrume.session.2. Cela permet
 * d'ouvrir plusieurs joueurs dans des onglets d'un même navigateur (essais). Sans place valide :
 * la clé habituelle, partagée par les onglets.
 */
export function storageKeyFor(place) {
  const clean = typeof place === 'string' ? place.trim() : '';
  return /^[a-z0-9]{1,8}$/i.test(clean) ? `${STORAGE_KEY}.${clean.toLowerCase()}` : STORAGE_KEY;
}

export function createSessionStorage(backend = safeLocalStorage(), key = STORAGE_KEY) {
  let memory = null; // repli si le stockage du navigateur est indisponible
  return {
    load() {
      try {
        const raw = backend?.getItem(key);
        if (raw) {
          const s = JSON.parse(raw);
          if (typeof s?.code === 'string' && typeof s?.token === 'string') return s;
        }
      } catch {
        // stockage illisible : on garde la copie en mémoire
      }
      return memory;
    },
    save(session) {
      memory = session;
      try {
        backend?.setItem(key, JSON.stringify(session));
      } catch {
        // écriture refusée : la session reste valable tant que la page est ouverte
      }
    },
    clear() {
      memory = null;
      try {
        backend?.removeItem(key);
      } catch {
        // rien à faire
      }
    }
  };
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
