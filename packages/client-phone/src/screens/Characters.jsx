import { useEffect } from 'react';
import { findMe } from '../state/reducer.js';
import { characterById } from '../characters.js';
import { Footer, Screen } from '../components/ui.jsx';

const MODE_LABELS = { choice: 'Au choix', random: 'Au hasard' };

/** PH-04 : choix du personnage. */
export function CharacterSelect({ game, actions }) {
  const me = findMe(game);
  const { adventure, characters, room } = game;
  if (!adventure || !characters) {
    return (
      <Screen center>
        <p className="muted">Préparation des personnages…</p>
      </Screen>
    );
  }
  const count = room.players.length;
  const fits = count >= Math.max(2, adventure.players.min) && count <= adventure.players.max;
  const holderOf = (id) => {
    const playerId = characters.assignments.find((a) => a.characterId === id)?.playerId;
    return room.players.find((p) => p.id === playerId) ?? null;
  };

  return (
    <>
      <Screen>
        <h1 className="ph-h1">{characters.mode === 'choice' ? 'Choisissez votre personnage' : 'Personnages'}</h1>
        {me?.isHost && adventure.assignmentModes.length > 1 ? (
          <div className="segmented" role="group" aria-label="Attribution des personnages">
            {adventure.assignmentModes.map((mode) => (
              <button
                type="button"
                key={mode}
                aria-pressed={characters.mode === mode}
                className={characters.mode === mode ? 'on' : ''}
                onClick={() => characters.mode !== mode && actions.setMode(mode)}
              >
                {MODE_LABELS[mode]}
              </button>
            ))}
          </div>
        ) : null}
        {characters.mode === 'random' ? (
          <p className="muted">Les personnages seront tirés au sort au lancement.</p>
        ) : (
          <div className="chars">
            {adventure.characters.map((c) => {
              const character = characterById(adventure, c.id);
              const holder = holderOf(c.id);
              const mine = holder?.id === game.playerId;
              const taken = Boolean(holder) && !mine;
              return (
                <button
                  type="button"
                  key={c.id}
                  className={`char${mine ? ' mine' : ''}${taken ? ' taken' : ''}`}
                  style={{ '--c': character.color }}
                  disabled={taken}
                  aria-pressed={mine}
                  onClick={() => actions.chooseCharacter(mine ? null : c.id)}
                >
                  <span className="av" aria-hidden="true">
                    {character.name.charAt(0)}
                  </span>
                  <b>
                    {character.name}
                    {mine ? ' ✓' : ''}
                  </b>
                  <span>{taken ? `Pris par ${holder.name}` : character.description}</span>
                </button>
              );
            })}
          </div>
        )}
      </Screen>
      <Footer>
        {me?.isHost ? (
          <>
            <button type="button" className="btn primary" disabled={!fits} onClick={actions.start}>
              Lancer la partie
            </button>
            <button type="button" className="btn ghost" onClick={actions.back}>
              ← Retour
            </button>
          </>
        ) : (
          <>
            <span className="muted small center-text">
              {characters.mode === 'choice' ? 'Touchez votre personnage pour le libérer. ' : ''}
              En attente du lancement par {room.players.find((p) => p.isHost)?.name ?? 'l’hôte'}.
            </span>
            <button type="button" className="btn ghost" onClick={actions.leave}>
              Quitter la salle
            </button>
          </>
        )}
      </Footer>
    </>
  );
}

/** Carte « Vous êtes … » juste après le lancement (4 s, ou un toucher). */
export function CharacterIntro({ game, onClose }) {
  const character = characterById(game.adventure, game.intro);
  useEffect(() => {
    const id = setTimeout(onClose, 4000);
    return () => clearTimeout(id);
  }, [onClose]);
  if (!character) return null;
  return (
    <>
      <div className="ph-body center" style={{ '--c': character.color }}>
        <p className="ph-kicker">Vous êtes</p>
        <div className="portrait" aria-hidden="true">
          {character.name.charAt(0)}
        </div>
        <h1 className="ph-h1 character-name">{character.name}</h1>
        <p className="muted">{character.description}</p>
      </div>
      <Footer>
        <button type="button" className="btn primary" onClick={onClose}>
          C’est parti
        </button>
      </Footer>
    </>
  );
}
