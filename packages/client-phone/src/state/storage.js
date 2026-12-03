// Jeton de reprise dans le localStorage. Toutes les erreurs sont absorbées :
// Safari en navigation privée peut refuser l'écriture.

export const STORAGE_KEY = 'malbrume.session';

export function createSessionStorage(backend = safeLocalStorage()) {
  let memory = null; // repli si le stockage du navigateur est indisponible
  return {
    load() {
      try {
        const raw = backend?.getItem(STORAGE_KEY);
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
        backend?.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch {
        // écriture refusée : la session reste valable tant que la page est ouverte
      }
    },
    clear() {
      memory = null;
      try {
        backend?.removeItem(STORAGE_KEY);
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
