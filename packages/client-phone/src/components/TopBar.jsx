import { findMe } from '../state/reducer.js';
import { playerBadge } from '../characters.js';

const menaceState = (v) => (v < 40 ? 'calme' : v < 70 ? 'tendu' : v < 100 ? 'proche' : 'frappe');

/** Barre du haut : code de salle · Menace · moi. */
export default function TopBar({ game, inGame, children }) {
  const me = findMe(game);
  const badge = me ? playerBadge(game, me) : null;
  const menace = game.room.menace;
  const dead = me && !me.alive;
  return (
    <header className="ph-top">
      <span className="code">{game.room.code}</span>
      {dead ? <span className="pill">👻 Spectateur</span> : null}
      {inGame ? (
        <span className={`mini-menace is-${menaceState(menace)}`} role="img" aria-label={`Menace ${menace} sur 100`}>
          👁
          <span className="bar">
            <b style={{ width: `${menace}%` }} />
          </span>
          {menace}
        </span>
      ) : null}
      {me ? (
        <span className="me" style={{ '--c': badge.color }}>
          <i aria-hidden="true">{badge.initial}</i>
          <span className="me-name">{badge.label}</span>
          {me.isHost ? (
            <span className="host" role="img" aria-label="hôte">
              ♛
            </span>
          ) : null}
        </span>
      ) : null}
      {children}
    </header>
  );
}
