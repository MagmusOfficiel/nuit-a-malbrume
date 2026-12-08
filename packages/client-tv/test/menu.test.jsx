// @vitest-environment jsdom
// T-59 : menu GameNight de la télé. Cartes des jeux, nombre de joueurs requis, jeu choisi par
// l'hôte, scores de la salle, navigation aux flèches et indicateur « flèche » (jamais « OK »).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MenuLobby, DpadHint } from '../src/game/screens/Menu.jsx';
import { handleDpadKey } from '../src/dpad.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const GAMES = [
  { id: 'aventure', name: 'Nuit à Malbrume', description: 'Aventure à choix.', minPlayers: 2, maxPlayers: 6, settings: [] },
  { id: 'imposteur', name: "L'Imposteur", description: 'Trouvez l’intrus.', minPlayers: 3, maxPlayers: 8, settings: [] },
  { id: 'duel', name: 'Duel', description: null, minPlayers: 2, maxPlayers: 2, settings: [] }
];

function makeGame({ players, menuHighlight = null, scores = {}, lastScores = null } = {}) {
  return {
    games: GAMES,
    scores,
    lastScores,
    room: {
      code: 'ABCD',
      phase: 'lobby',
      menuHighlight,
      players: players ?? [
        { id: 'p1', name: 'Alice', isHost: true, connected: true, alive: true },
        { id: 'p2', name: 'Bruno', isHost: false, connected: true, alive: true }
      ]
    }
  };
}

const cards = () => Array.from(document.querySelectorAll('.game-card'));

describe('menu de la télé : cartes des jeux', () => {
  it('affiche une carte par jeu, avec son nom, sa description et le nombre de joueurs', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Les jeux' })).toBeTruthy();
    expect(cards()).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Nuit à Malbrume' })).toBeTruthy();
    expect(screen.getByText('Aventure à choix.')).toBeTruthy();
    expect(cards()[0].textContent).toContain('2 à 6 joueurs');
    expect(cards()[2].textContent).toContain('2 joueurs');
    expect(screen.getByLabelText('Code de la salle').textContent).toBe('ABCD');
  });

  it('signale un jeu injouable avec le nombre de joueurs présents', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const [aventure, imposteur] = cards();
    expect(aventure.classList.contains('is-disabled')).toBe(false);
    expect(imposteur.classList.contains('is-disabled')).toBe(true);
    expect(imposteur.textContent).toContain('Il manque 1 joueur.');
    expect(imposteur.getAttribute('aria-label')).toContain('Il manque 1 joueur.');
  });

  it('signale un jeu dépassé par le nombre de joueurs', () => {
    const players = ['Alice', 'Bruno', 'Chloé'].map((name, i) => ({
      id: `p${i}`,
      name,
      isHost: i === 0,
      connected: true,
      alive: true
    }));
    render(<MenuLobby game={makeGame({ players })} joinUrl={null} onCloseRoom={() => {}} />);
    const duel = cards()[2];
    expect(duel.classList.contains('is-disabled')).toBe(true);
    expect(duel.textContent).toContain('2 joueurs au maximum.');
  });

  it('met en avant le jeu que regarde l’hôte', () => {
    render(<MenuLobby game={makeGame({ menuHighlight: 'imposteur' })} joinUrl={null} onCloseRoom={() => {}} />);
    const [aventure, imposteur] = cards();
    expect(imposteur.getAttribute('aria-current')).toBe('true');
    expect(imposteur.classList.contains('is-highlighted')).toBe(true);
    expect(within(imposteur).getByText('♛ Alice regarde ce jeu')).toBeTruthy();
    expect(aventure.getAttribute('aria-current')).toBeNull();
    expect(screen.getByText('Alice choisit le jeu sur son téléphone.')).toBeTruthy();
  });

  it('sans joueur : invite à scanner le QR code et attend les joueurs', () => {
    render(<MenuLobby game={makeGame({ players: [] })} joinUrl={null} onCloseRoom={() => {}} />);
    expect(screen.getByText('Scannez le QR code avec votre téléphone.')).toBeTruthy();
    expect(screen.getByText('En attente des joueurs…')).toBeTruthy();
  });
});

describe('menu de la télé : scores de la salle', () => {
  it('classe les joueurs par points et montre les gains de la dernière partie', () => {
    const game = makeGame({
      scores: { p1: 3, p2: 7 },
      lastScores: { name: "L'Imposteur", gained: { p2: 4 } }
    });
    render(<MenuLobby game={game} joinUrl={null} onCloseRoom={() => {}} />);
    const board = screen.getByRole('complementary', { name: 'Scores de la salle' });
    const rows = within(board).getAllByRole('listitem');
    expect(rows.map((r) => r.querySelector('.score-name').textContent)).toEqual(['Bruno', '♛ Alice']);
    expect(within(rows[0]).getByLabelText('7 points')).toBeTruthy();
    expect(within(rows[0]).getByText('+4')).toBeTruthy();
    expect(within(rows[1]).queryByText(/^\+/)).toBeNull();
    expect(within(board).getByText("Dernière partie : L'Imposteur")).toBeTruthy();
  });
});

describe('menu de la télé : télécommande', () => {
  it('le focus part sur la première carte, pas sur « Fermer la salle »', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    expect(document.activeElement).toBe(cards()[0]);
  });

  it('les flèches parcourent les cartes ; « OK » sur une carte ne lance rien', () => {
    const onCloseRoom = vi.fn();
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={onCloseRoom} />);
    // jsdom ne calcule pas de mise en page : trois cartes côte à côte, « Fermer la salle » dessous.
    const rect = (left, top) => ({ left, top, width: 100, height: 80, right: left + 100, bottom: top + 80 });
    cards().forEach((card, i) => vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(rect(i * 120, 0)));
    const close = screen.getByRole('button', { name: 'Fermer la salle' });
    vi.spyOn(close, 'getBoundingClientRect').mockReturnValue(rect(0, 400));

    const press = (key) => {
      const event = { key, preventDefault: vi.fn() };
      handleDpadKey(event, document);
      return event;
    };

    expect(document.activeElement).toBe(cards()[0]);
    expect(press('ArrowRight').preventDefault).toHaveBeenCalled();
    expect(document.activeElement).toBe(cards()[1]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards()[2]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards()[2]);
    press('ArrowLeft');
    expect(document.activeElement).toBe(cards()[1]);

    // « OK » (Entrée) sur une carte : la télé n'a aucune commande de jeu.
    fireEvent.keyDown(document.activeElement, { key: 'Enter' });
    fireEvent.click(document.activeElement);
    expect(onCloseRoom).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(cards()[1]);

    press('ArrowDown');
    expect(document.activeElement).toBe(close);
  });

  it('l’indicateur d’action globale demande une flèche, jamais « OK »', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const hint = screen.getByRole('note');
    expect(hint.textContent).toContain('◀ ▶');
    expect(hint.textContent).toContain('Flèches : parcourir les jeux');
    expect(hint.textContent).not.toMatch(/\bOK\b/);
  });

  it('DpadHint affiche toujours les flèches devant le texte fourni', () => {
    render(<DpadHint>Flèche droite : passer</DpadHint>);
    const hint = screen.getByRole('note');
    expect(hint.querySelector('.dpad-keys').textContent).toContain('▶');
    expect(hint.querySelector('.dpad-keys').getAttribute('aria-hidden')).toBe('true');
    expect(hint.textContent).not.toMatch(/\bOK\b/);
  });
});
