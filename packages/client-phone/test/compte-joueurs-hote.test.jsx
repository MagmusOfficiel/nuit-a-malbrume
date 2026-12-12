// @vitest-environment jsdom
// T-90 : téléphone de l'hôte et des autres joueurs. Même libellé et même message que la télé
// (compteJoueurs de ui-commun), bouton « Lancer » grisé hors nombre, refus serveur affiché sur place.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import GameSettings from '../src/screens/GameSettings.jsx';
import { MenuScreen } from '../src/screens/Menu.jsx';

afterEach(cleanup);

// Nuit à Malbrume : nombre exact (6 personnages, un joueur par personnage).
const AVENTURE_EXACTE = { id: 'aventure', name: 'Nuit à Malbrume', description: null, minPlayers: 6, maxPlayers: 6, settings: [] };
// L'Imposteur : plage 3 à 8 joueurs.
const IMPOSTEUR_PLAGE = { id: 'imposteur', name: "L'Imposteur", description: null, minPlayers: 3, maxPlayers: 8, settings: [] };

const lancer = (entry) => screen.getByRole('button', { name: `Lancer « ${entry.name} »` });

describe('écran de réglages de l’hôte : nombre exact (aventure)', () => {
  it('4 joueurs sur 6 : libellé « 4/6 joueurs », Lancer grisé, message « Il manque 2 joueurs »', () => {
    const onLaunch = vi.fn();
    render(<GameSettings entry={AVENTURE_EXACTE} playerCount={4} onLaunch={onLaunch} onBack={() => {}} />);
    expect(screen.getByText('👥 4/6 joueurs')).toBeTruthy();
    expect(screen.getByText('Il manque 2 joueurs')).toBeTruthy();
    expect(lancer(AVENTURE_EXACTE).disabled).toBe(true);
    fireEvent.click(lancer(AVENTURE_EXACTE));
    expect(onLaunch).not.toHaveBeenCalled();
  });

  it('7 joueurs sur 6 : « 1 joueur en trop », Lancer grisé', () => {
    render(<GameSettings entry={AVENTURE_EXACTE} playerCount={7} onLaunch={() => {}} onBack={() => {}} />);
    expect(screen.getByText('👥 7/6 joueurs')).toBeTruthy();
    expect(screen.getByText('1 joueur en trop')).toBeTruthy();
    expect(lancer(AVENTURE_EXACTE).disabled).toBe(true);
  });

  it('6 joueurs : pas de message, Lancer actif et lance la partie', () => {
    const onLaunch = vi.fn();
    render(<GameSettings entry={AVENTURE_EXACTE} playerCount={6} onLaunch={onLaunch} onBack={() => {}} />);
    expect(screen.getByText('👥 6/6 joueurs')).toBeTruthy();
    expect(screen.queryByText(/Il manque|en trop/)).toBeNull();
    expect(lancer(AVENTURE_EXACTE).disabled).toBe(false);
    fireEvent.click(lancer(AVENTURE_EXACTE));
    expect(onLaunch).toHaveBeenCalledTimes(1);
  });
});

describe('écran de réglages de l’hôte : plage (autres jeux)', () => {
  it('2 joueurs sur 3 à 8 : « Il manque 1 joueur », Lancer grisé', () => {
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={2} onLaunch={() => {}} onBack={() => {}} />);
    expect(screen.getByText('👥 3–8 joueurs')).toBeTruthy();
    expect(screen.getByText('Il manque 1 joueur')).toBeTruthy();
    expect(lancer(IMPOSTEUR_PLAGE).disabled).toBe(true);
  });

  it('5 joueurs dans la plage : Lancer actif, sans message', () => {
    const onLaunch = vi.fn();
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={5} onLaunch={onLaunch} onBack={() => {}} />);
    expect(screen.queryByText(/Il manque|en trop/)).toBeNull();
    fireEvent.click(lancer(IMPOSTEUR_PLAGE));
    expect(onLaunch).toHaveBeenCalledTimes(1);
  });
});

describe('refus du serveur PLAYER_COUNT_MISMATCH', () => {
  it('le message du serveur s’affiche sur l’écran, sans relancer la partie', async () => {
    const onLaunch = vi.fn(async () => ({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', message: '« L’Imposteur » se joue à 3 à 8 joueurs.' }
    }));
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={5} onLaunch={onLaunch} onBack={() => {}} />);
    fireEvent.click(lancer(IMPOSTEUR_PLAGE));
    expect(await screen.findByText('« L’Imposteur » se joue à 3 à 8 joueurs.')).toBeTruthy();
    await waitFor(() => expect(lancer(IMPOSTEUR_PLAGE).disabled).toBe(false));
  });

  it('sans message du serveur, le texte commun est affiché', async () => {
    const onLaunch = vi.fn(async () => ({ ok: false, error: { code: 'PLAYER_COUNT_MISMATCH' } }));
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={5} onLaunch={onLaunch} onBack={() => {}} />);
    fireEvent.click(lancer(IMPOSTEUR_PLAGE));
    expect(await screen.findByText("Ce jeu n'est pas prévu pour ce nombre de joueurs.")).toBeTruthy();
  });
});

describe('menu : hôte et autres joueurs', () => {
  const makeGame = (playerId, count, menuHighlight = null) => ({
    playerId,
    games: [AVENTURE_EXACTE, IMPOSTEUR_PLAGE],
    scores: {},
    adventure: null,
    room: {
      code: 'ABCD',
      phase: 'lobby',
      menuHighlight,
      players: Array.from({ length: count }, (_, i) => ({
        id: `p${i + 1}`,
        name: `Joueur${i + 1}`,
        isHost: i === 0,
        connected: true
      }))
    }
  });
  const actions = () => ({ highlightGame: vi.fn(), selectGame: vi.fn(), leave: vi.fn() });

  it('l’hôte garde les réglages ouverts quand le nombre change : Lancer grisé avec le message', () => {
    const { rerender } = render(<MenuScreen game={makeGame('p1', 6)} actions={actions()} />);
    fireEvent.click(screen.getByRole('button', { name: /Nuit à Malbrume/ }));
    expect(lancer(AVENTURE_EXACTE).disabled).toBe(false);

    // Un joueur quitte la salle : 5 sur 6.
    rerender(<MenuScreen game={makeGame('p1', 5)} actions={actions()} />);
    expect(screen.getByText('👥 5/6 joueurs')).toBeTruthy();
    expect(screen.getByText('Il manque 1 joueur')).toBeTruthy();
    expect(lancer(AVENTURE_EXACTE).disabled).toBe(true);
  });

  it('un autre joueur voit le libellé « x/6 joueurs » et le message du compte, sans bouton Lancer', () => {
    render(<MenuScreen game={makeGame('p2', 4, 'aventure')} actions={actions()} />);
    expect(screen.getByText('👥 4/6 joueurs · Il manque 2 joueurs')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Lancer/ })).toBeNull();
  });

  it('un autre joueur voit le compte du jeu regardé, mais pas de bouton Lancer', () => {
    render(<MenuScreen game={makeGame('p2', 4, 'imposteur')} actions={actions()} />);
    expect(screen.getByText("Il ou elle regarde « L'Imposteur »." )).toBeTruthy();
    expect(screen.getByText('👥 3–8 joueurs')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Lancer/ })).toBeNull();
  });
});
