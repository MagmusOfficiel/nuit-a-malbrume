// Éléments communs aux écrans de jeu de la télé.
import { useEffect, useState } from 'react';

/** Heure rafraîchie tant que `active` est vrai (minuteurs, chorégraphie de la révélation). */
export function useNow(active, stepMs = 200) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), stepMs);
    return () => clearInterval(id);
  }, [active, stepMs]);
  return now;
}

export function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Personnage du résumé d'aventure, avec une couleur de repli. */
export function characterById(game, characterId) {
  const index = game.adventure?.characters.findIndex((c) => c.id === characterId) ?? -1;
  if (index < 0) return null;
  const c = game.adventure.characters[index];
  return { ...c, color: c.color ?? `var(--mb-char-${(index % 6) + 1})` };
}

export function playerById(game, playerId) {
  return game.room?.players.find((p) => p.id === playerId) ?? null;
}

export function hostName(game) {
  return game.room?.players.find((p) => p.isHost)?.name ?? "L'hôte";
}

export function Pip({ game, player, status }) {
  const index = game.room.players.findIndex((p) => p.id === player.id);
  const character = characterById(game, player.characterId);
  const color = character?.color ?? `var(--mb-char-${(Math.max(0, index) % 6) + 1})`;
  const classes = ['pip', player.connected ? '' : 'is-offline', player.alive ? '' : 'is-dead', status?.className ?? ''];
  return (
    <div className={classes.filter(Boolean).join(' ')} style={{ '--c': color }}>
      <span className="disc">{(character?.name ?? player.name).charAt(0).toUpperCase()}</span>
      <span className="who">
        {player.isHost ? '♛ ' : ''}
        {player.name}
      </span>
      {status?.label && <span className="status">{status.label}</span>}
    </div>
  );
}

export function Timer({ block, paused, frozenMs }) {
  const now = useNow(!paused);
  const left = paused ? (frozenMs ?? block.remainingMs) : block.localDeadline - now;
  const urgent = left <= 10000;
  return (
    <div className={`timer${urgent ? ' is-urgent' : ''}`} role="timer">
      {formatTime(left)}
    </div>
  );
}

const menaceClass = (value) => (value >= 100 ? 'is-frappe' : value >= 70 ? 'is-proche' : value >= 40 ? 'is-tendu' : 'is-calme');

export function Menace({ value, delta }) {
  return (
    <div className={`menace ${menaceClass(value)}`} aria-label={`Menace ${value} sur 100`}>
      <span className="label">👁 Menace</span>
      <span className="track">
        <span className="fill" style={{ width: `${value}%` }} />
        <span className="mark" style={{ left: '40%' }} />
        <span className="mark" style={{ left: '70%' }} />
      </span>
      <span className="value">{value}</span>
      {delta ? (
        <span key={`${value}:${delta}`} className={`delta ${delta > 0 ? 'up' : 'down'}`}>
          {delta > 0 ? `+${delta}` : `−${-delta}`}
        </span>
      ) : null}
    </div>
  );
}

export function Hud({ game }) {
  return (
    <header className="hud">
      <div>
        {game.scene?.chapter && <div className="chapter">{game.scene.chapter}</div>}
        {game.scene?.title && <div className="scene-title">{game.scene.title}</div>}
      </div>
      <Menace value={game.room.menace} delta={game.menaceDelta} />
    </header>
  );
}

export function Paper({ title, text, children }) {
  return (
    <div className="paper">
      {title && <strong>{title}</strong>}
      <span>{text}</span>
      {children}
    </div>
  );
}
