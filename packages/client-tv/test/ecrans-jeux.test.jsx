// @vitest-environment jsdom
// T-64 : le registre TV_SCREENS branche l'écran télé dédié de chacun des 4 jeux à la place de
// l'écran générique. Les vues viennent des vrais moteurs : la télé ne reçoit jamais un mot secret.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ModuleScreen } from '../src/game/screens/Menu.jsx';
import { TV_SCREENS } from '../src/modules/index.js';

// Les moteurs lisent leur contenu JSON avec new URL(..., import.meta.url), ce que jsdom refuse :
// on remplace seulement ce chargement de contenu par un petit jeu de données ; les moteurs sont les vrais.
vi.mock('../../games/imposteur/contenu.js', () => ({
  CONTENT: { themes: ['animaux'], paires: [{ id: 'p1', theme: 'animaux', difficulte: 'facile', civil: 'girafe', imposteur: 'zèbre' }] }
}));
vi.mock('../../games/tournee/contenu.js', () => ({
  CONTENT: {
    types: [{ id: 'vote', nom: 'Vote' }],
    ambiances: [{ id: 'soft', nom: 'Soft' }],
    cartes: [],
    accueil: {
      titre: 'Tournée générale',
      confirmationAge: 'Tous les joueurs ont plus de 18 ans',
      boutonConfirmation: 'Lancer la partie',
      rappelModeration: 'Jouez avec modération.',
      explicationSansAlcool: 'Personne n’est obligé de boire.'
    }
  }
}));
import * as imposteur from '../../games/imposteur/moteur.js';
import * as tournee from '../../games/tournee/moteur.js';

afterEach(cleanup);

const GENERIQUE = 'La partie se joue sur vos téléphones.';
const PLAYERS = [
  { id: 'a', name: 'Alice', isHost: true, connected: true },
  { id: 'b', name: 'Bruno', isHost: false, connected: true },
  { id: 'c', name: 'Chloé', isHost: false, connected: true }
];

function tvGame(gameId, name, view) {
  return {
    room: { code: 'ABCD', players: PLAYERS, game: { id: gameId, name, over: false, settings: {} } },
    gameState: view ? { gameId, view } : null,
    scores: {},
    clockOffset: 0
  };
}

describe('registre TV_SCREENS', () => {
  it('contient les 4 jeux', () => {
    expect(Object.keys(TV_SCREENS).sort()).toEqual(['imposteur', 'loups', 'manoir', 'tournee']);
  });
});

describe('écran télé dédié à la place de l’écran générique', () => {
  it('loups', () => {
    render(<ModuleScreen game={tvGame('loups', 'Les Loups de Malbrume', null)} />);
    expect(screen.getByText('La brume se lève sur Malbrume…')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
  });

  it('manoir', () => {
    render(<ModuleScreen game={tvGame('manoir', 'Meurtre au manoir', null)} />);
    expect(screen.getByText('Les enquêteurs entrent dans le manoir…')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
  });

  it('imposteur : ni mot ni rôle des joueurs en jeu à la découverte', () => {
    const { state } = imposteur.createGame({
      players: PLAYERS,
      settings: { imposteurs: 1 },
      now: 0,
      random: () => 0.5,
      pair: { id: 'p1', civil: 'girafe', imposteur: 'zèbre' },
      roles: { a: 'civil', b: 'civil', c: 'imposteur' }
    });
    render(<ModuleScreen game={tvGame('imposteur', "L'Imposteur", imposteur.publicView(state))} />);
    expect(screen.getByText('Regardez votre mot en secret sur votre téléphone.')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
    expect(document.body.textContent).not.toMatch(/girafe|zèbre/);
    expect(document.body.textContent).not.toMatch(/Imposteur\)|Civil\)/);
  });

  it('tournee : accueil 18 ans, puis carte de vote avec pastilles', () => {
    const cartes = [{ id: 'v1', type: 'vote', ambiance: 'soft', texte: 'Qui est le plus drôle ?', alcool: 'Un gage.', sansAlcool: 'Un gage.' }];
    let { state } = tournee.createGame({ players: PLAYERS, settings: {}, now: 0, random: () => 0.5, cartes });
    const { rerender } = render(<ModuleScreen game={tvGame('tournee', 'Tournée générale', tournee.publicView(state))} />);
    expect(screen.getByText(/L’hôte confirme sur son téléphone/)).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();

    state = tournee.confirmer(state, 'a', { majeurs: true }, 0, () => 0.5, PLAYERS).state;
    rerender(<ModuleScreen game={tvGame('tournee', 'Tournée générale', tournee.publicView(state))} />);
    expect(screen.getByText('Qui est le plus drôle ?')).toBeTruthy();
    expect(screen.getByText('0 réponse(s) sur 3')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
  });
});
