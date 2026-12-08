// TV-03 Salle, TV-04 Choix de l'aventure, TV-05 Personnages.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { characterById, hostName, Pip, playerById } from '../ui.jsx';

/** QR dessiné localement : aucun service externe. */
export function Qr({ value }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { margin: 2, width: 420 })
      .then((url) => alive && setSrc(url))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [value]);
  return <div className="qr">{src && <img src={src} alt="QR code pour rejoindre la salle" />}</div>;
}

export const address = (joinUrl) => {
  try {
    return new URL(joinUrl).host;
  } catch {
    return joinUrl;
  }
};

export function Lobby({ game, joinUrl, onCloseRoom }) {
  const { players, code } = game.room;
  return (
    <main className="screen">
      <h2>Rejoignez la partie</h2>
      <div className="join">
        {joinUrl && <Qr value={joinUrl} />}
        <div>
          {joinUrl && <p className="address">{address(joinUrl)}</p>}
          <p className="code" aria-label="Code de la salle">
            {code}
          </p>
        </div>
      </div>
      <div className="pips">
        {players.map((p) => (
          <Pip key={p.id} game={game} player={p} status={p.connected ? null : { label: 'hors ligne' }} />
        ))}
        {Array.from({ length: Math.max(0, 6 - players.length) }, (_, i) => (
          <div key={i} className="pip is-free">
            <span className="disc" />
            <span className="who">Libre</span>
          </div>
        ))}
      </div>
      <p className="muted">
        {players.length < 2 ? 'Il faut de 2 à 6 joueurs.' : `${hostName(game)} choisit l'aventure sur son téléphone.`}
      </p>
      <div className="actions">
        <button type="button" className="mb-focusable" data-autofocus autoFocus onClick={onCloseRoom}>
          Fermer la salle
        </button>
      </div>
    </main>
  );
}

export function Adventures({ game }) {
  const count = game.room.players.length;
  return (
    <main className="screen">
      <h2>Choisissez votre aventure</h2>
      <div className="cards">
        {(game.adventureList ?? []).map((a) => {
          const fits = count >= a.players.min && count <= a.players.max;
          return (
            <article key={a.id} className={`card${fits ? '' : ' is-disabled'}`}>
              <h3>{a.title}</h3>
              {a.subtitle && <p className="muted">{a.subtitle}</p>}
              <p className="small">
                {a.durationMinutes ? `${a.durationMinutes.min} à ${a.durationMinutes.max} min · ` : ''}
                {a.players.min} à {a.players.max} joueurs
              </p>
              <p className="small">{a.summary}</p>
              {a.contentWarning && <p className="warning">⚠ {a.contentWarning}</p>}
              {!fits && <p className="warning">Prévue pour {a.players.min} à {a.players.max} joueurs.</p>}
            </article>
          );
        })}
      </div>
      <p className="muted">{hostName(game)} choisit sur son téléphone.</p>
    </main>
  );
}

export function Characters({ game }) {
  const assignments = game.characters?.assignments ?? [];
  return (
    <main className="screen">
      <h2>{game.adventure?.title}</h2>
      <p className="muted">
        {game.characters?.mode === 'random'
          ? 'Les personnages seront tirés au sort.'
          : 'Choisissez votre personnage sur votre téléphone.'}
      </p>
      <div className="cards">
        {(game.adventure?.characters ?? []).map((c) => {
          const playerId = assignments.find((a) => a.characterId === c.id)?.playerId;
          const player = playerId ? playerById(game, playerId) : null;
          return (
            <article
              key={c.id}
              className={`card character${player ? ' is-taken' : ''}`}
              style={{ '--c': characterById(game, c.id).color }}
            >
              <h3>{c.name}</h3>
              <p className="small">{c.description}</p>
              <p className="small">{player ? player.name : 'Libre'}</p>
            </article>
          );
        })}
      </div>
      <p className="muted">
        Les personnages sans joueur restent dans l'histoire. {hostName(game)} lance la partie.
      </p>
    </main>
  );
}
