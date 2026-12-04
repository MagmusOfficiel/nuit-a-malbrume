// Réveil du serveur : l'offre gratuite de Render s'endort et met environ 50 s à redémarrer.
// On interroge /health toutes les 5 s pendant 90 s au maximum (docs/design.md, TV-02).

export const RETRY_MS = 5000;
export const GIVE_UP_MS = 90000;
export const ATTEMPT_TIMEOUT_MS = 8000;

/** Une tentative : vrai seulement si /health répond {"status":"ok"} dans le délai. */
export async function checkHealth(serverUrl, { fetchFn = fetch, timeoutMs = ATTEMPT_TIMEOUT_MS, signal } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeoutMs);
  signal?.addEventListener('abort', abort);
  try {
    const res = await fetchFn(`${serverUrl}/health`, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.status === 'ok';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function sleep(ms, signal) {
  return new Promise((done) => {
    if (signal?.aborted) {
      done();
      return;
    }
    let timer = null;
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      done();
    };
    timer = setTimeout(finish, ms);
    signal?.addEventListener('abort', finish);
  });
}

/**
 * Attend que le serveur réponde. Résout avec 'ok', 'timeout' ou 'aborted'.
 * onAttempt(n) est appelé avant chaque tentative.
 */
export async function waitForServer(serverUrl, options = {}) {
  const {
    signal,
    onAttempt,
    retryMs = RETRY_MS,
    giveUpMs = GIVE_UP_MS,
    now = Date.now,
    ...healthOptions
  } = options;
  const start = now();
  for (let attempt = 1; ; attempt += 1) {
    if (signal?.aborted) return 'aborted';
    onAttempt?.(attempt);
    const ok = await checkHealth(serverUrl, { ...healthOptions, signal });
    if (signal?.aborted) return 'aborted';
    if (ok) return 'ok';
    if (now() - start + retryMs >= giveUpMs) return 'timeout';
    await sleep(retryMs, signal);
  }
}
