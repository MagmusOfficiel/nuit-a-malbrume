// Minuteur d'une échéance du serveur (télé et téléphone). L'heure locale est corrigée par
// `clockOffset` (voir remainingMs dans loups.js). Rafraîchi 4 fois par seconde.
import { useEffect, useState } from 'react';
import { formatSeconds, remainingMs } from './loups.js';

export function useServerCountdown(deadline, clockOffset = 0) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (typeof deadline !== 'number') return undefined;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [deadline]);
  return remainingMs(deadline, clockOffset);
}

/**
 * @param {object} props
 * @param {number|null} props.deadline échéance à l'heure du serveur
 * @param {number|null} [props.durationMs] durée totale, pour la barre
 * @param {number} [props.clockOffset]
 * @param {string} [props.label] nom du minuteur pour les lecteurs d'écran
 */
export function Countdown({ deadline, durationMs = null, clockOffset = 0, label = 'Temps restant', className = '' }) {
  const left = useServerCountdown(deadline, clockOffset);
  if (left === null) return null;
  const ratio = durationMs ? Math.min(1, left / durationMs) : null;
  const urgent = left <= 10000 && left > 0;
  return (
    <div className={`lg-timer${urgent ? ' is-urgent' : ''} ${className}`.trim()} role="timer" aria-label={`${label} : ${formatSeconds(left)}`}>
      <span className="lg-timer-value">{formatSeconds(left)}</span>
      {ratio !== null ? (
        <span className="lg-timer-bar" aria-hidden="true">
          <b style={{ width: `${ratio * 100}%` }} />
        </span>
      ) : null}
    </div>
  );
}
