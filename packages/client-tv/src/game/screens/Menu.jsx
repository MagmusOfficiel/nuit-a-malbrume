// TV-03 bis : menu GameNight. Rejoindre (QR + code), cartes des jeux, scores cumulés de la salle.
// La télé n'a aucune commande de jeu : l'hôte choisit sur son téléphone. Les cartes restent
// focusables pour être parcourues à la télécommande (flèches) ; « OK » ne lance rien.
import { useEffect, useRef } from 'react';
import { playerFit, playersLabel, ranking } from '../../../../ui-commun/src/menu.js';
import { hostName } from '../ui.jsx';
import { Qr, address } from './PreGame.jsx';
import { ModuleSlot } from '../../../../ui-commun/src/ModuleSlot.jsx';
import { TV_SCREENS } from '../../modules/index.js';

/** Indicateur d'action globale : une flèche, jamais « OK » (qui activerait le bouton focusé). */
export function DpadHint({ children }) {
  return (
    <p className="dpad-hint" role="note">
      <span className="dpad-keys" aria-hidden="true">
        ◀ ▶
      </span>
      {children}
    </p>
  );
}

function GameCard({ entry, count, highlighted, host, autoFocusRef }) {
  const fit = playerFit(entry, count);
  const classes = ['game-card', fit.ok ? '' : 'is-disabled', highlighted ? 'is-highlighted' : ''].filter(Boolean).join(' ');
  return (
    <li>
      <article
        ref={autoFocusRef}
        className={classes}
        tabIndex={0}
        data-focusable=""
        aria-current={highlighted ? 'true' : undefined}
        aria-label={`${entry.name}, ${playersLabel(entry)}${fit.ok ? '' : `. ${fit.reason}`}${highlighted ? `. Choisi par ${host}` : ''}`}
      >
        {highlighted ? <span className="game-card-badge">♛ {host} regarde ce jeu</span> : null}
        <h3>{entry.name}</h3>
        {entry.description ? <p className="small">{entry.description}</p> : null}
        <p className={`game-card-players${fit.ok ? '' : ' warning'}`}>
          👥 {playersLabel(entry)}
          {fit.ok ? '' : ` · ${fit.reason}`}
        </p>
      </article>
    </li>
  );
}

export function GameMenu({ game }) {
  const games = game.games ?? [];
  const count = game.room.players.length;
  const highlight = game.room.menuHighlight ?? null;
  const host = hostName(game);
  const firstRef = useRef(null);

  // Focus de départ sur la première carte (et non sur « Fermer la salle », qu'un « OK » activerait).
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || !document.body.contains(active)) firstRef.current?.focus();
  }, []);

  return (
    <section className="menu-games" aria-labelledby="menu-games-title">
      <h2 id="menu-games-title">Les jeux</h2>
      <ul className="game-cards" role="list">
        {games.map((entry, i) => (
          <GameCard
            key={entry.id}
            entry={entry}
            count={count}
            host={host}
            highlighted={entry.id === highlight}
            autoFocusRef={i === 0 ? firstRef : undefined}
          />
        ))}
      </ul>
      {games.length === 0 ? <p className="muted">Aucun jeu disponible.</p> : null}
    </section>
  );
}

export function Scoreboard({ game }) {
  const rows = ranking(game.room.players, game.scores ?? {});
  const gained = game.lastScores?.gained ?? {};
  return (
    <aside className="scoreboard" aria-labelledby="scoreboard-title">
      <h2 id="scoreboard-title">Scores de la salle</h2>
      {game.lastScores ? <p className="small muted">Dernière partie : {game.lastScores.name}</p> : null}
      {rows.length === 0 ? (
        <p className="muted">En attente des joueurs…</p>
      ) : (
        <ol className="score-list">
          {rows.map((p) => (
            <li key={p.id} className={p.connected ? '' : 'is-offline'}>
              <span className="score-name">
                {p.isHost ? '♛ ' : ''}
                {p.name}
              </span>
              {gained[p.id] ? <span className="score-gain">+{gained[p.id]}</span> : null}
              <span className="score-points" aria-label={`${p.points} points`}>
                {p.points}
              </span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

/** Salle au menu : rejoindre, choisir un jeu (sur le téléphone de l'hôte), scores. */
export function MenuLobby({ game, joinUrl, onCloseRoom }) {
  const { players, code } = game.room;
  return (
    <main className="screen menu-screen">
      <h1 className="brand">GameNight</h1>
      <div className="menu-layout">
        <section className="menu-join" aria-label="Rejoindre la salle">
          {joinUrl ? <Qr value={joinUrl} /> : null}
          {joinUrl ? <p className="address">{address(joinUrl)}</p> : null}
          <p className="code" aria-label="Code de la salle">
            {code}
          </p>
        </section>
        <GameMenu game={game} />
        <Scoreboard game={game} />
      </div>
      <p className="muted">
        {players.length === 0 ? 'Scannez le QR code avec votre téléphone.' : `${hostName(game)} choisit le jeu sur son téléphone.`}
      </p>
      <DpadHint>Flèches : parcourir les jeux</DpadHint>
      <div className="actions">
        <button type="button" className="mb-focusable" onClick={onCloseRoom}>
          Fermer la salle
        </button>
      </div>
    </main>
  );
}

/** Écran générique d'un module sans écran télé dédié. */
function GenericModuleTv({ game }) {
  const current = game.room.game;
  return (
    <main className="screen">
      <h1 className="brand">GameNight</h1>
      <h2>{current?.name ?? 'Partie en cours'}</h2>
      <p>{current?.over ? 'Partie terminée !' : 'La partie se joue sur vos téléphones.'}</p>
      {current?.over ? <p className="muted">{hostName(game)} peut revenir au menu.</p> : null}
      <Scoreboard game={game} />
    </main>
  );
}

/** Partie d'un module autre que l'aventure : son écran est monté dans l'emplacement commun. */
export function ModuleScreen({ game }) {
  const gameId = game.room.game?.id ?? null;
  return (
    <ModuleSlot
      gameId={gameId}
      screens={TV_SCREENS}
      fallback={<GenericModuleTv game={game} />}
      screenProps={{
        view: game.gameState?.gameId === gameId ? game.gameState.view : null,
        room: game.room,
        players: game.room.players,
        scores: game.scores,
        clockOffset: game.clockOffset ?? 0
      }}
    />
  );
}
