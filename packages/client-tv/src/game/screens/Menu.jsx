// T-88 : menu GameNight. Rejoindre (QR + code), scores cumulés, puis une rangée de grandes cartes
// parcourue à la télécommande : ◀ ▶ changent de carte, OK / Entrée lance le jeu (menu:select).
import { useEffect, useRef, useState } from 'react';
import { ranking } from '../../../../ui-commun/src/menu.js';
import { compteJoueurs, plageJoueurs } from '../../../../ui-commun/src/jeux.js';
import { FallbackImage } from '../../../../ui-commun/src/FallbackImage.jsx';
import { assetUrl } from '../assets.js';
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

/** Une grande carte : visuel (avec image de remplacement), nom, joueurs, durée, « OK pour lancer ». */
function GameCard({ entry, count, highlighted, host, focused, cardRef, onFocus, onLaunch }) {
  const compte = compteJoueurs({ actuel: count, min: entry.minPlayers, max: entry.maxPlayers });
  const players = plageJoueurs({ min: entry.minPlayers, max: entry.maxPlayers });
  const classes = [
    'game-card',
    compte.peutLancer ? '' : 'is-disabled',
    highlighted ? 'is-highlighted' : '',
    focused ? 'is-focused' : ''
  ]
    .filter(Boolean)
    .join(' ');
  const label = [entry.name, players, entry.duration, compte.message, highlighted ? `Choisi par ${host}` : null]
    .filter(Boolean)
    .join(', ');
  return (
    <li>
      <button
        type="button"
        ref={cardRef}
        className={classes}
        tabIndex={focused ? 0 : -1}
        data-card=""
        aria-current={highlighted ? 'true' : undefined}
        aria-label={label}
        onFocus={onFocus}
        onClick={onLaunch}
      >
        <FallbackImage className="game-card-art" src={assetUrl(entry.image)} alt={entry.name} />
        {highlighted ? <span className="game-card-badge">♛ {host} regarde ce jeu</span> : null}
        <span className="game-card-body">
          <h3>{entry.name}</h3>
          <span className="game-card-meta">
            <span className="game-card-players">👥 {players}</span>
            {entry.duration ? <span className="game-card-duration">⏱ {entry.duration}</span> : null}
          </span>
          {compte.message ? <span className="game-card-warning">{compte.message}</span> : null}
        </span>
        {focused ? (
          <span className={`game-card-launch${compte.peutLancer ? '' : ' is-blocked'}`}>
            {compte.peutLancer ? 'OK pour lancer' : 'Lancement impossible'}
          </span>
        ) : null}
      </button>
    </li>
  );
}

/** Salon d'attente : compte en grand, bouton Lancer grisé tant que le nombre n'est pas bon (compteJoueurs). */
export function LobbyCount({ entry, count, sending, onLaunch }) {
  const compte = compteJoueurs({ actuel: count, min: entry.minPlayers, max: entry.maxPlayers });
  return (
    <section className="lobby-count" aria-label={`Salon d'attente : ${entry.name}`}>
      <p className="lobby-count-game">{entry.name}</p>
      <p className={`lobby-count-number${compte.peutLancer ? ' is-ok' : ''}`} role="status" data-testid="lobby-count">
        {compte.libelle}
      </p>
      {compte.message ? <p className="lobby-count-message">{compte.message}</p> : null}
      <button
        type="button"
        className={`mb-focusable lobby-launch${compte.peutLancer ? '' : ' is-disabled'}`}
        aria-disabled={compte.peutLancer && !sending ? undefined : 'true'}
        onClick={onLaunch}
      >
        Lancer
      </button>
    </section>
  );
}

/**
 * Choix du jeu à la télécommande : ◀ ▶ déplacent le focus d'une carte à l'autre (bloqué aux
 * extrémités, sans boucle), OK / Entrée lance le jeu sous focus (menu:select).
 */
export function GameMenu({ game, onSelectGame }) {
  const games = game.games ?? [];
  const count = game.room.players.length;
  const highlight = game.room.menuHighlight ?? null;
  const host = hostName(game);
  const refs = useRef([]);
  const [index, setIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  // Salon d'attente : seulement une fois un jeu réellement choisi par l'hôte (menuHighlight).
  const target = highlight ? (games.find((g) => g.id === highlight) ?? null) : null;

  // Focus de départ sur la première carte (et non sur « Fermer la salle »).
  useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || !document.body.contains(active)) refs.current[0]?.focus();
  }, []);

  const move = (to) => {
    const next = Math.min(Math.max(to, 0), games.length - 1);
    refs.current[next]?.focus();
    refs.current[next]?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  };

  const launch = async (entry) => {
    const compte = compteJoueurs({ actuel: count, min: entry.minPlayers, max: entry.maxPlayers });
    if (!compte.peutLancer) {
      setError(`${entry.name} : ${compte.message}.`);
      return;
    }
    if (sending || !onSelectGame) return;
    setError(null);
    setSending(true);
    const ack = await onSelectGame(entry.id);
    setSending(false);
    if (ack && ack.ok === false) setError(ack.error?.message ?? 'Impossible de lancer ce jeu.');
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation(); // la navigation générale ne doit pas aussi bouger le focus
      move(index + (event.key === 'ArrowRight' ? 1 : -1));
    } else if (event.key === 'Enter') {
      event.preventDefault(); // pas de clic natif en plus : un seul lancement
      if (games[index]) launch(games[index]);
    }
  };

  return (
    <section className="menu-games" aria-labelledby="menu-games-title">
      <h2 id="menu-games-title">Les jeux</h2>
      {target ? <LobbyCount entry={target} count={count} sending={sending} onLaunch={() => launch(target)} /> : null}
      <ul className="game-cards" role="list" onKeyDown={onKeyDown}>
        {games.map((entry, i) => (
          <GameCard
            key={entry.id}
            entry={entry}
            count={count}
            host={host}
            highlighted={entry.id === highlight}
            focused={i === index}
            cardRef={(el) => {
              refs.current[i] = el;
            }}
            onFocus={() => setIndex(i)}
            onLaunch={() => launch(entry)}
          />
        ))}
      </ul>
      {games.length === 0 ? <p className="muted">Aucun jeu disponible.</p> : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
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
export function MenuLobby({ game, joinUrl, onCloseRoom, onSelectGame }) {
  const { players, code } = game.room;
  return (
    <main className="screen menu-screen">
      <h1 className="brand">GameNight</h1>
      <div className="menu-top">
        <section className="menu-join" aria-label="Rejoindre la salle">
          {joinUrl ? <Qr value={joinUrl} /> : null}
          <div className="menu-join-text">
            {joinUrl ? <p className="address">{address(joinUrl)}</p> : null}
            <p className="code" aria-label="Code de la salle">
              {code}
            </p>
            <p className="muted">{players.length === 0 ? 'Scannez le QR code avec votre téléphone.' : `${players.length} joueur${players.length > 1 ? 's' : ''} dans la salle`}</p>
          </div>
        </section>
        <Scoreboard game={game} />
      </div>
      <GameMenu game={game} onSelectGame={onSelectGame} />
      <DpadHint>Flèches : choisir un jeu · OK : lancer</DpadHint>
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
