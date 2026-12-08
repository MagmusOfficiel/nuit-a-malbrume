// @vitest-environment jsdom
// T-59 : menu et réglages du téléphone. Le formulaire est construit d'après la description du
// serveur (durées, manches, options) ; seul l'hôte choisit et règle, les autres attendent.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import GameSettings from '../src/screens/GameSettings.jsx';
import { MenuScreen } from '../src/screens/Menu.jsx';

afterEach(cleanup);

/** Description d'un jeu telle que le serveur l'envoie dans la liste du menu (protocole §16). */
const IMPOSTEUR = {
  id: 'imposteur',
  name: "L'Imposteur",
  description: 'Trouvez l’intrus.',
  minPlayers: 3,
  maxPlayers: 8,
  settings: [
    { id: 'roundSeconds', type: 'integer', label: 'Durée d’un tour', min: 30, max: 32, default: 31 },
    { id: 'rounds', type: 'integer', label: 'Manches', min: 1, max: 10, default: 3 },
    {
      id: 'theme',
      type: 'select',
      label: 'Thème',
      optional: true,
      default: null,
      options: [
        { value: 'cuisine', label: 'Cuisine' },
        { value: 'animaux', label: 'Animaux' }
      ]
    },
    {
      id: 'difficulty',
      type: 'select',
      label: 'Difficulté',
      default: 2,
      options: [
        { value: 1, label: 'Facile' },
        { value: 2, label: 'Normale' }
      ]
    },
    { id: 'mrWhite', type: 'boolean', label: 'Mister White', default: false },
    { id: 'inconnu', type: 'couleur', label: 'Réglage non géré' }
  ]
};

const AVENTURE = { id: 'aventure', name: 'Nuit à Malbrume', description: null, minPlayers: 2, maxPlayers: 6, settings: [] };

describe('réglages construits depuis la description du serveur', () => {
  it('génère un champ par réglage connu : durée, manches, listes et option oui / non', () => {
    render(<GameSettings entry={IMPOSTEUR} onLaunch={() => {}} onBack={() => {}} />);
    const form = screen.getByRole('form', { name: "Réglages de L'Imposteur" });
    expect(screen.getByRole('heading', { name: "L'Imposteur" })).toBeTruthy();
    expect(screen.getByText('👥 3 à 8 joueurs')).toBeTruthy();

    // Durée : unité devinée d'après l'identifiant, bornes affichées.
    const duree = within(form).getByRole('group', { name: 'Durée d’un tour' });
    expect(within(duree).getByRole('status').textContent).toBe('31 s');
    expect(within(duree).getByText('de 30 à 32 s')).toBeTruthy();
    // Manches.
    const manches = within(form).getByRole('group', { name: 'Manches' });
    expect(within(manches).getByRole('status').textContent).toBe('3');
    // Options.
    expect(within(form).getByLabelText('Thème').value).toBe('');
    expect(within(form).getByRole('option', { name: 'Choisir plus tard' })).toBeTruthy();
    expect(within(form).getByLabelText('Difficulté').value).toBe('2');
    const sw = within(form).getByRole('switch', { name: 'Mister White' });
    expect(sw.checked).toBe(false);
    // Un type inconnu n'est pas affiché.
    expect(screen.queryByText('Réglage non géré')).toBeNull();
  });

  it('l’hôte modifie les réglages, bornés par le serveur, puis lance avec ces valeurs', async () => {
    const onLaunch = vi.fn();
    render(<GameSettings entry={IMPOSTEUR} onLaunch={onLaunch} onBack={() => {}} />);
    const plus = screen.getByRole('button', { name: 'Durée d’un tour : plus' });
    const moins = screen.getByRole('button', { name: 'Durée d’un tour : moins' });

    fireEvent.click(plus);
    expect(screen.getByRole('group', { name: 'Durée d’un tour' }).querySelector('output').textContent).toBe('32 s');
    expect(plus.disabled).toBe(true);
    fireEvent.click(moins);
    fireEvent.click(moins);
    expect(moins.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Manches : plus' }));
    fireEvent.change(screen.getByLabelText('Thème'), { target: { value: 'animaux' } });
    fireEvent.change(screen.getByLabelText('Difficulté'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Mister White' }));

    fireEvent.click(screen.getByRole('button', { name: "Lancer « L'Imposteur »" }));
    expect(onLaunch).toHaveBeenCalledTimes(1);
    // La difficulté reste un nombre : le serveur compare les valeurs strictement.
    expect(onLaunch).toHaveBeenCalledWith({ roundSeconds: 30, rounds: 4, theme: 'animaux', difficulty: 1, mrWhite: true });
    await screen.findByRole('button', { name: "Lancer « L'Imposteur »" });
  });

  it('un réglage facultatif laissé vide n’est pas envoyé', () => {
    const onLaunch = vi.fn();
    render(<GameSettings entry={IMPOSTEUR} onLaunch={onLaunch} onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: "Lancer « L'Imposteur »" }));
    expect(onLaunch.mock.calls[0][0]).toEqual({ roundSeconds: 31, rounds: 3, difficulty: 2, mrWhite: false });
  });

  it('un jeu sans réglage le dit, et « Tous les jeux » revient en arrière', () => {
    const onBack = vi.fn();
    render(<GameSettings entry={AVENTURE} onLaunch={() => {}} onBack={onBack} />);
    expect(screen.getByText('Aucun réglage pour ce jeu.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '← Tous les jeux' }));
    expect(onBack).toHaveBeenCalled();
  });
});

function makeGame(playerId, { menuHighlight = null, scores = {} } = {}) {
  return {
    playerId,
    games: [AVENTURE, IMPOSTEUR],
    scores,
    adventure: null,
    room: {
      code: 'ABCD',
      phase: 'lobby',
      menuHighlight,
      players: [
        { id: 'p1', name: 'Alice', isHost: true, connected: true },
        { id: 'p2', name: 'Bruno', isHost: false, connected: true }
      ]
    }
  };
}

const makeActions = () => ({ highlightGame: vi.fn(), selectGame: vi.fn(), leave: vi.fn() });

describe('menu du téléphone : hôte et autres joueurs', () => {
  it('l’hôte voit la liste, un jeu injouable est désactivé', () => {
    render(<MenuScreen game={makeGame('p1')} actions={makeActions()} />);
    expect(screen.getByText('♛ Vous êtes l’hôte')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Jeux' });
    const [aventure, imposteur] = within(list).getAllByRole('button');
    expect(aventure.disabled).toBe(false);
    expect(imposteur.disabled).toBe(true);
    expect(within(imposteur).getByText('Il manque 1 joueur.')).toBeTruthy();
  });

  it('l’hôte choisit un jeu : la télé est prévenue, les réglages s’ouvrent, le lancement part', () => {
    const actions = makeActions();
    render(<MenuScreen game={makeGame('p1')} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: /Nuit à Malbrume/ }));
    expect(actions.highlightGame).toHaveBeenCalledWith('aventure');
    expect(screen.getByRole('heading', { name: 'Nuit à Malbrume' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lancer « Nuit à Malbrume »' }));
    expect(actions.selectGame).toHaveBeenCalledWith('aventure', {});
    fireEvent.click(screen.getByRole('button', { name: '← Tous les jeux' }));
    expect(actions.highlightGame).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('list', { name: 'Jeux' })).toBeTruthy();
  });

  it('un autre joueur voit l’écran d’attente, sans liste ni réglage', () => {
    render(<MenuScreen game={makeGame('p2')} actions={makeActions()} />);
    expect(screen.getByRole('heading', { name: 'Alice choisit le jeu…' })).toBeTruthy();
    expect(screen.getByText('Le menu des jeux est affiché sur la télé.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Jeux' })).toBeNull();
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByText(/Lancer/)).toBeNull();
    expect(screen.getByText('Bruno (vous)')).toBeTruthy();
  });

  it('l’écran d’attente suit le jeu regardé par l’hôte et affiche les scores', () => {
    render(<MenuScreen game={makeGame('p2', { menuHighlight: 'aventure', scores: { p2: 5 } })} actions={makeActions()} />);
    expect(screen.getByText('Il ou elle regarde « Nuit à Malbrume ».')).toBeTruthy();
    const scores = screen.getByRole('region', { name: 'Scores de la salle' });
    expect(within(scores).getAllByRole('listitem')[0].textContent).toBe('Bruno (vous)5');
  });

  it('« Quitter la salle » reste possible en attendant', () => {
    const actions = makeActions();
    render(<MenuScreen game={makeGame('p2')} actions={actions} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quitter la salle' }));
    expect(actions.leave).toHaveBeenCalled();
  });
});
