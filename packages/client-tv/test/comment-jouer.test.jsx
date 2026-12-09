// @vitest-environment jsdom
// T-74 : chaque jeu montre « Comment jouer » au lancement, avec 5 phrases courtes au maximum,
// dont le texte vient de ui-commun/src/jeux.js.
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameScreen } from '../src/game/GameScreen.jsx';
import { COMMENT_JOUER, COMMENT_JOUER_MAX_PHRASES } from '../../ui-commun/src/jeux.js';

afterEach(cleanup);

const PLAYERS = [
  { id: 'a', name: 'Alice', isHost: true, connected: true },
  { id: 'b', name: 'Bruno', isHost: false, connected: true }
];

function partie(gameId) {
  const base = { players: PLAYERS, code: 'ABCD', menace: 0 };
  if (gameId === 'aventure') {
    return { room: { ...base, phase: 'vote' }, scene: null, line: null, items: {}, itemShows: [], scores: {} };
  }
  return {
    room: { ...base, phase: 'game', game: { id: gameId, name: gameId, over: false, settings: {} } },
    gameState: null,
    scores: {},
    clockOffset: 0
  };
}

describe('écran « Comment jouer » des 5 jeux', () => {
  it.each(['aventure', 'loups', 'manoir', 'imposteur', 'tournee'])('%s : affiché au lancement', (id) => {
    render(<GameScreen game={partie(id)} joinUrl="" onCloseRoom={() => {}} />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(COMMENT_JOUER[id].titre);
    for (const phrase of COMMENT_JOUER[id].phrases) expect(dialog.textContent).toContain(phrase);
    expect(dialog.querySelectorAll('li').length).toBeLessThanOrEqual(COMMENT_JOUER_MAX_PHRASES);
  });

  it('se ferme avec une touche (aucun bouton) et ne revient pas pour la même salle', () => {
    const game = partie('loups');
    const { rerender } = render(<GameScreen game={game} joinUrl="" onCloseRoom={() => {}} />);
    expect(document.querySelector('button')).toBeNull();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<GameScreen game={{ ...game }} joinUrl="" onCloseRoom={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('pas d’écran au menu', () => {
    const game = { ...partie('loups'), room: { ...partie('loups').room, phase: 'lobby' }, games: [] };
    render(<GameScreen game={game} joinUrl="" onCloseRoom={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('les textes sont courts : 5 phrases au plus, 90 caractères au plus chacune', () => {
    for (const { phrases } of Object.values(COMMENT_JOUER)) {
      expect(phrases.length).toBeLessThanOrEqual(COMMENT_JOUER_MAX_PHRASES);
      for (const p of phrases) expect(p.length).toBeLessThanOrEqual(90);
    }
  });
});
