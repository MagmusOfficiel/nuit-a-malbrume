import { useState } from 'react';
import { findMe } from '../state/reducer.js';
import { Footer, PlayerList, Screen, TvIcon } from '../components/ui.jsx';

const MIN_PLAYERS = 2;
const hostName = (game) => game.room.players.find((p) => p.isHost)?.name ?? 'L’hôte';

const plural = (n) => (n > 1 ? 's' : '');

/** PH-02 et PH-02b : attente dans la salle. */
export function Waiting({ game, actions }) {
  const me = findMe(game);
  const count = game.room.players.length;
  const choosing = game.room.phase === 'adventureSelect';
  return (
    <>
      <Screen center={!me?.isHost}>
        {me?.isHost ? (
          <>
            <div className="pill ember">♛ Vous êtes l’hôte</div>
            <h1 className="ph-h1">
              {count} joueur{plural(count)} connecté{plural(count)}
            </h1>
            <p className="muted">
              Attendez tout le monde (6 au maximum), puis choisissez l’aventure. Vous pourrez mettre en pause et passer les
              narrations.
            </p>
          </>
        ) : (
          <>
            <TvIcon />
            <h1 className="ph-h1">{choosing ? `${hostName(game)} choisit l’aventure…` : 'Vous êtes dans la salle'}</h1>
            <p className="muted">
              {choosing
                ? 'La télé présente les aventures.'
                : `${hostName(game)} (l’hôte) va choisir l’aventure. Posez votre téléphone, servez-vous un verre.`}
            </p>
          </>
        )}
        <PlayerList game={game} />
      </Screen>
      <Footer>
        {me?.isHost ? (
          <>
            <button type="button" className="btn primary" disabled={count < MIN_PLAYERS} onClick={actions.openAdventures}>
              Choisir l’aventure →
            </button>
            <span className="muted small center-text">Il faut au moins {MIN_PLAYERS} joueurs.</span>
          </>
        ) : null}
        <button type="button" className="btn ghost" onClick={actions.leave}>
          Quitter la salle
        </button>
      </Footer>
    </>
  );
}

const range = (r, unit) => (r.min === r.max ? `${r.min} ${unit}` : `${r.min}-${r.max} ${unit}`);

/** PH-03 : choix de l'aventure par l'hôte. */
export function AdventurePicker({ game, actions }) {
  const adventures = game.adventureList ?? [];
  const count = game.room.players.length;
  const fits = (a) => count >= a.players.min && count <= a.players.max;
  const [picked, setPicked] = useState(null);
  const selected = adventures.find((a) => a.id === picked && fits(a)) ?? adventures.find(fits) ?? null;

  return (
    <>
      <Screen>
        <h1 className="ph-h1">Quelle aventure ?</h1>
        {adventures.map((a) => (
          <button
            type="button"
            key={a.id}
            className={`choice adventure${selected?.id === a.id ? ' selected' : ''}${fits(a) ? '' : ' closed'}`}
            disabled={!fits(a)}
            aria-pressed={selected?.id === a.id}
            onClick={() => setPicked(a.id)}
          >
            <span className="adventure-title">{a.title}</span>
            {a.subtitle ? <span className="adventure-subtitle">{a.subtitle}</span> : null}
            <span className="pills">
              {a.durationMinutes ? <span className="pill">{range(a.durationMinutes, 'min')}</span> : null}
              <span className="pill">{range(a.players, 'joueurs')}</span>
            </span>
            {a.contentWarning ? <span className="warning">⚠ {a.contentWarning}</span> : null}
            {fits(a) ? null : (
              <span className="err small">
                Prévue pour {a.players.min} à {a.players.max} joueurs : vous êtes {count}.
              </span>
            )}
          </button>
        ))}
        {adventures.length === 0 ? <p className="muted">Aucune aventure disponible.</p> : null}
      </Screen>
      <Footer>
        <button type="button" className="btn primary" disabled={!selected} onClick={() => actions.selectAdventure(selected.id)}>
          {selected ? `Jouer « ${selected.title} »` : 'Jouer'}
        </button>
        <button type="button" className="btn ghost" onClick={actions.back}>
          ← Retour
        </button>
      </Footer>
    </>
  );
}
