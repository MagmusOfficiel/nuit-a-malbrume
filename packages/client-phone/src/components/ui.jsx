import { useEffect, useRef } from 'react';
import { formatTime, useRemaining, vibrate } from '../hooks.js';
import { playerBadge } from '../characters.js';

export function Screen({ children, center = false, className = '' }) {
  return <div className={`ph-body${center ? ' center' : ''} ${className}`}>{children}</div>;
}

/**
 * Indique toujours à qui c'est de jouer : « À toi : … » quand c'est ce joueur,
 * sinon « Au tour de X : … » (`who` : prénom de la personne attendue).
 */
export function Turn({ who = null, children }) {
  const mine = who === null;
  return (
    <p className={`ph-turn${mine ? ' mine' : ''}`} role="status" data-turn={mine ? 'mine' : 'other'}>
      <b>{mine ? 'À toi' : `Au tour de ${who}`}</b>
      {children ? ` : ${children}` : ''}
    </p>
  );
}

export function Footer({ children }) {
  return <div className="ph-foot">{children}</div>;
}

export function TvIcon() {
  return (
    <div className="tv-icon" aria-hidden="true">
      <b />
    </div>
  );
}

export function Dots() {
  return (
    <span className="dots" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function PlayerList({ game }) {
  return (
    <ul className="plist">
      {game.room.players.map((p) => {
        const badge = playerBadge(game, p);
        return (
          <li key={p.id} className={`p${p.connected ? '' : ' off'}`} style={{ '--c': badge.color }}>
            <i aria-hidden="true">{badge.initial}</i>
            <span>
              {p.name}
              {p.id === game.playerId ? ' (vous)' : ''}
            </span>
            <span className={`st${p.isHost ? ' host' : ''}`}>
              {p.isHost ? '♛ Hôte' : ''}
              {!p.connected ? (p.isHost ? ' · hors ligne' : 'Hors ligne') : p.isHost ? '' : 'Prêt'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Minuteur linéaire ; `frozenMs` fige l'affichage pendant la pause. */
export function Timer({ deadline, durationMs, frozenMs = null }) {
  const remaining = useRemaining(deadline, frozenMs);
  const urgent = remaining !== null && remaining <= 10000 && remaining > 0;
  const buzzed = useRef(false);
  useEffect(() => {
    if (urgent && !buzzed.current) vibrate(40);
    buzzed.current = urgent;
  }, [urgent]);
  if (remaining === null) return null;
  const ratio = durationMs > 0 ? Math.min(1, remaining / durationMs) : 0;
  return (
    <div className={`ph-timer${urgent ? ' urgent' : ''}`} role="timer" aria-label={`Temps restant ${formatTime(remaining)}`}>
      <span>{formatTime(remaining)}</span>
      <span className="bar">
        <b style={{ width: `${ratio * 100}%` }} />
      </span>
    </div>
  );
}

/** Carte papier d'un secret ou d'un indice privé. */
export function Paper({ tag, text, aloud = true }) {
  return (
    <div className="paper">
      <span className="tag">{tag}</span>
      <span className="aloud">{aloud ? '🔊 À lire à voix haute' : '🤫 À vous de voir si vous le partagez'}</span>
      <p>{text}</p>
    </div>
  );
}

/** Feuille modale en bas de l'écran. */
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="sheet-layer" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="grab" aria-hidden="true" />
        <b className="sheet-title">{title}</b>
        {children}
      </div>
    </div>
  );
}
