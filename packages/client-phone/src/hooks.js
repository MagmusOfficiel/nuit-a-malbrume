import { useEffect, useState } from 'react';

/** Millisecondes restantes avant une échéance locale (null : pas de minuteur). */
export function useRemaining(deadline, frozenMs = null) {
  const compute = () => (frozenMs ?? (deadline === null ? null : Math.max(0, deadline - Date.now())));
  const [, tick] = useState(0);
  useEffect(() => {
    if (frozenMs !== null || deadline === null) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [deadline, frozenMs]);
  return compute();
}

export function formatTime(ms) {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Vibration facultative : sans effet sur les navigateurs qui ne la gèrent pas (Safari iOS). */
export function vibrate(pattern) {
  try {
    globalThis.navigator?.vibrate?.(pattern);
  } catch {
    // certains navigateurs refusent la vibration sans geste préalable
  }
}

/** Empêche la mise en veille de l'écran pendant la partie, quand le navigateur le permet. */
export function useWakeLock(active) {
  useEffect(() => {
    const api = globalThis.navigator?.wakeLock;
    if (!active || !api) return undefined;
    let lock = null;
    let stopped = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await api.request('screen');
        if (stopped) next.release();
        else lock = next;
      } catch {
        // refusé (batterie faible…) : sans conséquence
      }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release?.().catch(() => {});
    };
  }, [active]);
}
