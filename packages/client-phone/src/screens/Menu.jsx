// PH-02c : menu GameNight. L'hôte choisit le jeu puis le règle ; les autres attendent.
import { useState } from 'react';
import { playerFit, playersLabel, ranking } from '../../../ui-commun/src/menu.js';
import { compteJoueurs } from '../../../ui-commun/src/jeux.js';
import { findMe } from '../state/reducer.js';
import { Footer, PlayerList, Screen, TvIcon } from '../components/ui.jsx';
import GameSettings from './GameSettings.jsx';

const hostName = (game) => game.room.players.find((p) => p.isHost)?.name ?? 'L’hôte';

/** Scores cumulés de la salle (affichés dès qu'une partie a rapporté des points). */
export function Scores({ game }) {
  const rows = ranking(game.room.players, game.scores ?? {});
  if (!rows.some((p) => p.points !== 0)) return null;
  return (
    <section className="scores" aria-labelledby="scores-title">
      <h2 id="scores-title" className="ph-kicker">
        Scores de la salle
      </h2>
      <ol className="score-rows">
        {rows.map((p) => (
          <li key={p.id}>
            <span>
              {p.name}
              {p.id === game.playerId ? ' (vous)' : ''}
            </span>
            <b>{p.points}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Liste des jeux pour l'hôte. */
function GameList({ game, onPick, onLeave }) {
  const count = game.room.players.length;
  const games = game.games ?? [];
  return (
    <>
      <Screen>
        <div className="pill ember">♛ Vous êtes l’hôte</div>
        <h1 className="ph-h1">À quoi on joue ?</h1>
        <p className="muted">
          {count} joueur{count > 1 ? 's' : ''} dans la salle. Choisissez un jeu, puis réglez-le.
        </p>
        <ul className="game-list" aria-label="Jeux">
          {games.map((entry) => {
            const fit = playerFit(entry, count);
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  className={`choice game-choice${fit.ok ? '' : ' closed'}`}
                  disabled={!fit.ok}
                  aria-describedby={`game-${entry.id}-players`}
                  onClick={() => onPick(entry.id)}
                >
                  <span className="adventure-title">{entry.name}</span>
                  {entry.description ? <span className="adventure-subtitle">{entry.description}</span> : null}
                  <span className="pills">
                    <span className="pill" id={`game-${entry.id}-players`}>
                      👥 {playersLabel(entry)}
                    </span>
                  </span>
                  {fit.ok ? null : <span className="err small">{fit.reason}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {games.length === 0 ? <p className="muted">Aucun jeu disponible.</p> : null}
        <Scores game={game} />
        <PlayerList game={game} />
      </Screen>
      <Footer>
        <button type="button" className="btn ghost" onClick={onLeave}>
          Quitter la salle
        </button>
      </Footer>
    </>
  );
}

/** Hôte : liste des jeux, puis réglages du jeu choisi. Le jeu regardé est mis en avant sur la télé. */
export function GameMenu({ game, actions }) {
  const [pickedId, setPickedId] = useState(null);
  const count = game.room.players.length;
  // Le jeu reste ouvert même hors nombre de joueurs : « Lancer » est alors grisé avec le message.
  const picked = (game.games ?? []).find((g) => g.id === pickedId) ?? null;

  const pick = (gameId) => {
    setPickedId(gameId);
    actions.highlightGame?.(gameId);
  };
  const back = () => {
    setPickedId(null);
    actions.highlightGame?.(null);
  };

  if (picked) {
    return (
      <GameSettings
        key={picked.id}
        entry={picked}
        playerCount={count}
        onBack={back}
        onLaunch={(settings) => actions.selectGame(picked.id, settings)}
      />
    );
  }
  return <GameList game={game} onPick={pick} onLeave={actions.leave} />;
}

/** Joueurs autres que l'hôte : écran d'attente pendant que l'hôte choisit. */
export function MenuWaiting({ game, actions }) {
  const highlight = (game.games ?? []).find((g) => g.id === game.room.menuHighlight) ?? null;
  // Le compte de joueurs est visible de tous ; seul l'hôte a le bouton « Lancer ».
  const count = game.room.players.length;
  const compte = highlight ? compteJoueurs({ actuel: count, min: highlight.minPlayers, max: highlight.maxPlayers }) : null;
  return (
    <>
      <Screen center>
        <TvIcon />
        <h1 className="ph-h1">{hostName(game)} choisit le jeu…</h1>
        <p className="muted" aria-live="polite">
          {highlight ? `Il ou elle regarde « ${highlight.name} ».` : 'Le menu des jeux est affiché sur la télé.'}
        </p>
        {compte ? (
          <p className="pill">
            👥 {compte.libelle}
            {compte.message ? ` · ${compte.message}` : ''}
          </p>
        ) : null}
        <Scores game={game} />
        <PlayerList game={game} />
      </Screen>
      <Footer>
        <button type="button" className="btn ghost" onClick={actions.leave}>
          Quitter la salle
        </button>
      </Footer>
    </>
  );
}

/** Salle au menu : l'hôte choisit, les autres attendent. */
export function MenuScreen({ game, actions }) {
  const me = findMe(game);
  return me?.isHost ? <GameMenu game={game} actions={actions} /> : <MenuWaiting game={game} actions={actions} />;
}
