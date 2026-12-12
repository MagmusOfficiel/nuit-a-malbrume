// @vitest-environment jsdom
// T-93 : plus de tutoriel « Comment jouer » au lancement. Le premier écran après game:start
// est l'écran de jeu, sans dialogue ni appui sur la télécommande.
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { GameScreen } from '../src/game/GameScreen.jsx';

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

describe('aucun tutoriel au lancement des 5 jeux', () => {
  it.each(['aventure', 'loups', 'manoir', 'imposteur', 'tournee'])('%s : écran de jeu direct, sans dialogue', (id) => {
    const { container } = render(<GameScreen game={partie(id)} joinUrl="" onCloseRoom={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelector('.howto')).toBeNull();
    expect(container.querySelector('.game')).not.toBeNull();
  });
});
