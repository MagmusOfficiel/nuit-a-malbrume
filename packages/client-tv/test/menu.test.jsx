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
  { id: 'aventure', name: 'Nuit à Malbrume', description: 'Aventure à choix.', minPlayers: 6, maxPlayers: 6, duration: '45–60 min', image: 'images/nuit-a-malbrume/menu.jpg', settings: [] },
  { id: 'imposteur', name: "L'Imposteur", description: 'Trouvez l’intrus.', minPlayers: 3, maxPlayers: 8, duration: '15–25 min', image: 'images/imposteur/menu.jpg', settings: [] },
  { id: 'duel', name: 'Duel', description: null, minPlayers: 2, maxPlayers: 2, duration: '5 min', image: null, settings: [] }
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
  it('affiche une grande carte par jeu : visuel, nom, nombre de joueurs et durée', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Les jeux' })).toBeTruthy();
    expect(cards()).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Nuit à Malbrume' })).toBeTruthy();
    // Aventure : nombre exact ; autres jeux : plage.
    expect(cards()[0].textContent).toContain('6 joueurs');
    expect(cards()[0].textContent).toContain('45–60 min');
    expect(cards()[1].textContent).toContain('3–8 joueurs');
    expect(cards()[1].textContent).toContain('15–25 min');
    expect(cards()[2].textContent).toContain('2 joueurs');
    expect(screen.getByLabelText('Code de la salle').textContent).toBe('ABCD');
  });

  it('affiche le visuel du jeu, ou l’image de remplacement si le fichier manque', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const [aventure, , duel] = cards();
    const img = aventure.querySelector('img');
    expect(img.getAttribute('src')).toContain('images/nuit-a-malbrume/menu.jpg');
    fireEvent.error(img);
    expect(aventure.querySelector('img')).toBeNull();
    expect(within(aventure).getByRole('img', { name: 'Nuit à Malbrume (image à venir)' })).toBeTruthy();
    // Sans chemin d'image : remplacement direct.
    expect(duel.querySelector('img')).toBeNull();
    expect(within(duel).getByRole('img', { name: 'Duel (image à venir)' })).toBeTruthy();
  });

  it('signale un jeu injouable avec le nombre de joueurs présents', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const [aventure, imposteur, duel] = cards();
    expect(aventure.classList.contains('is-disabled')).toBe(true);
    expect(aventure.textContent).toContain('Il manque 4 joueurs');
    expect(imposteur.classList.contains('is-disabled')).toBe(true);
    expect(imposteur.textContent).toContain('Il manque 1 joueur');
    expect(imposteur.getAttribute('aria-label')).toContain('Il manque 1 joueur');
    expect(duel.classList.contains('is-disabled')).toBe(false);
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
    expect(duel.textContent).toContain('1 joueur en trop');
  });

  it('met en avant le jeu que regarde l’hôte', () => {
    render(<MenuLobby game={makeGame({ menuHighlight: 'imposteur' })} joinUrl={null} onCloseRoom={() => {}} />);
    const [aventure, imposteur] = cards();
    expect(imposteur.getAttribute('aria-current')).toBe('true');
    expect(imposteur.classList.contains('is-highlighted')).toBe(true);
    expect(within(imposteur).getByText('♛ Alice regarde ce jeu')).toBeTruthy();
    expect(aventure.getAttribute('aria-current')).toBeNull();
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

const trois = () =>
  ['Alice', 'Bruno', 'Chloé'].map((name, i) => ({ id: `p${i}`, name, isHost: i === 0, connected: true, alive: true }));

describe('menu de la télé : télécommande (flèches gauche/droite, OK)', () => {
  it('le focus part sur la première carte, avec « OK pour lancer » affiché', () => {
    render(<MenuLobby game={makeGame({ players: trois() })} joinUrl={null} onCloseRoom={() => {}} />);
    expect(document.activeElement).toBe(cards()[0]);
    expect(cards()[0].classList.contains('is-focused')).toBe(true);
    expect(document.querySelectorAll('.game-card-launch')).toHaveLength(1);
  });

  it('ArrowRight et ArrowLeft déplacent le focus, bloqué aux extrémités (sans boucle)', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const press = (key) => fireEvent.keyDown(document.activeElement, { key });
    expect(document.activeElement).toBe(cards()[0]);
    press('ArrowLeft');
    expect(document.activeElement).toBe(cards()[0]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards()[1]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards()[2]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards()[2]);
    press('ArrowLeft');
    expect(document.activeElement).toBe(cards()[1]);
    // L'indication « OK pour lancer » suit le focus.
    expect(within(cards()[1]).getByText(/Lancement impossible|OK pour lancer/)).toBeTruthy();
    expect(document.querySelectorAll('.game-card-launch')).toHaveLength(1);
  });

  it('Entrée sur un jeu jouable envoie menu:select avec son identifiant', () => {
    const onSelectGame = vi.fn().mockResolvedValue({ ok: true });
    render(<MenuLobby game={makeGame({ players: trois() })} joinUrl={null} onCloseRoom={() => {}} onSelectGame={onSelectGame} />);
    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cards()[1]);
    expect(within(cards()[1]).getByText('OK pour lancer')).toBeTruthy();
    fireEvent.keyDown(document.activeElement, { key: 'Enter' });
    expect(onSelectGame).toHaveBeenCalledTimes(1);
    expect(onSelectGame).toHaveBeenCalledWith('imposteur');
  });

  it('un jeu injouable n’est pas lancé : le manque de joueurs est annoncé', () => {
    const onSelectGame = vi.fn();
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} onSelectGame={onSelectGame} />);
    fireEvent.keyDown(document.activeElement, { key: 'Enter' });
    expect(onSelectGame).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Il manque 4 joueurs');
  });

  it('affiche le refus du serveur', async () => {
    const onSelectGame = vi.fn().mockResolvedValue({ ok: false, error: { code: 'WRONG_PHASE', message: 'Revenez au menu.' } });
    render(<MenuLobby game={makeGame({ players: trois() })} joinUrl={null} onCloseRoom={() => {}} onSelectGame={onSelectGame} />);
    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    fireEvent.keyDown(document.activeElement, { key: 'Enter' });
    expect((await screen.findByRole('alert')).textContent).toBe('Revenez au menu.');
  });

  it('un clic (OK natif) lance aussi le jeu sous focus', () => {
    const onSelectGame = vi.fn().mockResolvedValue({ ok: true });
    render(<MenuLobby game={makeGame({ players: trois() })} joinUrl={null} onCloseRoom={() => {}} onSelectGame={onSelectGame} />);
    fireEvent.click(cards()[1]);
    expect(onSelectGame).toHaveBeenCalledWith('imposteur');
  });

  it('la flèche du bas quitte les cartes vers « Fermer la salle »', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const rect = (left, top) => ({ left, top, width: 100, height: 80, right: left + 100, bottom: top + 80 });
    cards().forEach((card, i) => vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(rect(i * 120, 0)));
    const close = screen.getByRole('button', { name: 'Fermer la salle' });
    vi.spyOn(close, 'getBoundingClientRect').mockReturnValue(rect(0, 400));
    handleDpadKey({ key: 'ArrowDown', preventDefault: vi.fn() }, document);
    expect(document.activeElement).toBe(close);
  });

  it('l’indicateur rappelle les flèches et OK', () => {
    render(<MenuLobby game={makeGame()} joinUrl={null} onCloseRoom={() => {}} />);
    const hint = screen.getByRole('note');
    expect(hint.textContent).toContain('◀ ▶');
    expect(hint.textContent).toContain('OK : lancer');
  });

  it('DpadHint affiche toujours les flèches devant le texte fourni', () => {
    render(<DpadHint>Flèche droite : passer</DpadHint>);
    const hint = screen.getByRole('note');
    expect(hint.querySelector('.dpad-keys').textContent).toContain('▶');
    expect(hint.querySelector('.dpad-keys').getAttribute('aria-hidden')).toBe('true');
  });
});

describe('salon d’attente : compte en grand et bouton Lancer (T-89)', () => {
  const joueurs = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}`, isHost: i === 0, connected: true, alive: true }));
  const monter = (n, id) => (
    <MenuLobby game={makeGame({ players: joueurs(n), menuHighlight: id })} joinUrl={null} onCloseRoom={() => {}} onSelectGame={vi.fn(async () => ({ ok: true }))} />
  );
  const lobby = (n, id = 'aventure') => {
    render(monter(n, id));
    return { compte: screen.getByTestId('lobby-count'), lancer: screen.getByRole('button', { name: 'Lancer' }) };
  };

  it('Malbrume à 5 joueurs : 5/6, il manque 1 joueur, Lancer grisé', () => {
    const { compte, lancer } = lobby(5);
    expect(compte.textContent).toBe('5/6 joueurs');
    expect(document.querySelector('.lobby-count-message').textContent).toBe('Il manque 1 joueur');
    expect(lancer.getAttribute('aria-disabled')).toBe('true');
  });

  it('Malbrume à 6 joueurs : 6/6, Lancer actif', () => {
    const { compte, lancer } = lobby(6);
    expect(compte.textContent).toBe('6/6 joueurs');
    expect(document.querySelector('.lobby-count-message')).toBeNull();
    expect(lancer.getAttribute('aria-disabled')).toBeNull();
  });

  it('Malbrume à 7 joueurs : 1 joueur en trop, Lancer grisé', () => {
    const { lancer } = lobby(7);
    expect(document.querySelector('.lobby-count-message').textContent).toBe('1 joueur en trop');
    expect(lancer.getAttribute('aria-disabled')).toBe('true');
  });

  it('autre jeu : dans la plage 3–8 actif, hors plage grisé', () => {
    const dans = lobby(4, 'imposteur');
    expect(dans.compte.textContent).toBe('3–8 joueurs');
    expect(dans.lancer.getAttribute('aria-disabled')).toBeNull();
    cleanup();
    const hors = lobby(2, 'imposteur');
    expect(document.querySelector('.lobby-count-message').textContent).toBe('Il manque 1 joueur');
    expect(hors.lancer.getAttribute('aria-disabled')).toBe('true');
    cleanup();
    lobby(9, 'imposteur');
    expect(document.querySelector('.lobby-count-message').textContent).toBe('1 joueur en trop');
  });

  it('aucun jeu choisi : pas de salon d’attente ni de bouton Lancer', () => {
    render(monter(5, null));
    expect(screen.queryByTestId('lobby-count')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lancer' })).toBeNull();
  });

  it('se met à jour en direct à l’arrivée d’un joueur ; un clic grisé ne lance rien', () => {
    const onSelect = vi.fn(async () => ({ ok: true }));
    const vue = (n) => <MenuLobby game={makeGame({ players: joueurs(n), menuHighlight: 'aventure' })} joinUrl={null} onCloseRoom={() => {}} onSelectGame={onSelect} />;
    const { rerender } = render(vue(5));
    fireEvent.click(screen.getByRole('button', { name: 'Lancer' }));
    expect(onSelect).not.toHaveBeenCalled();
    rerender(vue(6));
    expect(screen.getByTestId('lobby-count').textContent).toBe('6/6 joueurs');
    fireEvent.click(screen.getByRole('button', { name: 'Lancer' }));
    expect(onSelect).toHaveBeenCalledWith('aventure');
    rerender(vue(5));
    expect(screen.getByTestId('lobby-count').textContent).toBe('5/6 joueurs');
  });
});
