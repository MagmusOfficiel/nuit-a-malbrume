// @vitest-environment jsdom
// T-64 : le registre PHONE_SCREENS branche l'écran dédié de chacun des 4 jeux à la place de l'écran
// générique. Les vues viennent des vrais moteurs. Les mots secrets restent hors de la page tant que
// la SecretCard n'est pas révélée, et jamais dans la vue publique (contrôle voisin de
// packages/server/test/secrets-generiques.test.js, qui vérifie les émissions du serveur).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ModuleScreen from '../src/screens/ModuleScreen.jsx';
import { PHONE_SCREENS } from '../src/modules/index.js';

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

const GENERIQUE = 'Suivez la partie sur la télé.';
const PLAYERS = [
  { id: 'a', name: 'Alice', isHost: true, connected: true },
  { id: 'b', name: 'Bruno', isHost: false, connected: true },
  { id: 'c', name: 'Chloé', isHost: false, connected: true }
];

/** État du client téléphone : ce que ModuleScreen lit (voir src/state/reducer.js). */
function clientGame({ gameId, name, playerId, view, privateView }) {
  return {
    playerId,
    room: { code: 'ABCD', players: PLAYERS, game: { id: gameId, name, over: false } },
    gameState: view ? { gameId, view } : null,
    gamePrivate: privateView ? { gameId, view: privateView } : null,
    scores: {},
    clockOffset: 0
  };
}

const actions = () => ({ gameAction: vi.fn().mockResolvedValue({ ok: true }), returnToMenu: vi.fn() });

describe('registre PHONE_SCREENS', () => {
  it('contient les 4 jeux', () => {
    expect(Object.keys(PHONE_SCREENS).sort()).toEqual(['imposteur', 'loups', 'manoir', 'tournee']);
    for (const id of Object.keys(PHONE_SCREENS)) expect(typeof PHONE_SCREENS[id]).toBe('function');
  });
});

describe('écran dédié à la place de l’écran générique', () => {
  it('loups : attente de la distribution des rôles', () => {
    render(<ModuleScreen game={clientGame({ gameId: 'loups', name: 'Les Loups de Malbrume', playerId: 'a' })} actions={actions()} />);
    expect(screen.getByText('Distribution des rôles…')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
  });

  it('manoir : attente de la distribution des cartes', () => {
    render(<ModuleScreen game={clientGame({ gameId: 'manoir', name: 'Meurtre au manoir', playerId: 'a' })} actions={actions()} />);
    expect(screen.getByText('Distribution des cartes…')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
  });

  it('imposteur : le mot est dans une SecretCard, « J’ai vu mon mot » envoie PRET', () => {
    const created = imposteur.createGame({
      players: PLAYERS,
      settings: { imposteurs: 1 },
      now: 0,
      random: () => 0.5,
      pair: { id: 'p1', civil: 'girafe', imposteur: 'zèbre' },
      roles: { a: 'civil', b: 'civil', c: 'imposteur' }
    });
    const view = imposteur.publicView(created.state);
    const privateView = imposteur.privateView(created.state, 'c');
    expect(JSON.stringify(view)).not.toMatch(/girafe|zèbre/);

    const a = actions();
    render(<ModuleScreen game={clientGame({ gameId: 'imposteur', name: "L'Imposteur", playerId: 'c', view, privateView })} actions={a} />);
    expect(screen.getByText('Lisez votre mot en secret')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
    expect(screen.getByRole('region', { name: 'Votre mot' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('zèbre');
    expect(document.body.textContent).not.toContain('girafe');

    fireEvent.click(screen.getByRole('button', { name: 'J’ai vu mon mot' }));
    expect(a.gameAction).toHaveBeenCalledWith('PRET', {});
  });

  it('imposteur : Mr. White ne reçoit aucun mot, et le vote envoie VOTE', () => {
    let state = imposteur.createGame({
      players: PLAYERS,
      settings: { imposteurs: 0, mrWhite: true },
      now: 0,
      random: () => 0.5,
      pair: { id: 'p1', civil: 'girafe', imposteur: 'zèbre' },
      roles: { a: 'civil', b: 'civil', c: 'mrwhite' }
    }).state;
    state = imposteur.passer(state, 'a', 0, () => 0.5, PLAYERS).state; // parole
    state = imposteur.passer(state, 'a', 0, () => 0.5, PLAYERS).state; // vote
    const a = actions();
    render(
      <ModuleScreen
        game={clientGame({ gameId: 'imposteur', name: "L'Imposteur", playerId: 'c', view: imposteur.publicView(state), privateView: imposteur.privateView(state, 'c') })}
        actions={a}
      />
    );
    expect(screen.getByRole('heading', { name: 'Qui éliminez-vous ?' })).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chloé' })).toBeNull(); // on ne vote pas contre soi
    fireEvent.click(screen.getByRole('button', { name: 'Alice' }));
    expect(a.gameAction).toHaveBeenCalledWith('VOTE', { targetId: 'a' });
  });

  const CARTE_VOTE = { id: 'v1', type: 'vote', ambiance: 'soft', texte: 'Qui est le plus drôle ?', alcool: 'Il choisit un gage.', sansAlcool: 'Il choisit un gage.' };

  it('tournee : l’hôte confirme l’âge avant toute carte', () => {
    const { state } = tournee.createGame({ players: PLAYERS, settings: {}, now: 0, random: () => 0.5, cartes: [CARTE_VOTE] });
    const a = actions();
    render(<ModuleScreen game={clientGame({ gameId: 'tournee', name: 'Tournée générale', playerId: 'a', view: tournee.publicView(state), privateView: tournee.privateView(state, 'a') })} actions={a} />);
    expect(screen.getByText('Réservé aux plus de 18 ans')).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
    const lancer = screen.getByRole('button', { name: /lancer|commencer|jouer|confirm/i });
    expect(lancer.disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(lancer);
    expect(a.gameAction).toHaveBeenCalledWith('CONFIRMER', { majeurs: true });
  });

  it('tournee : un joueur qui n’est pas l’hôte attend, puis vote avec REPONSE', () => {
    let { state } = tournee.createGame({ players: PLAYERS, settings: {}, now: 0, random: () => 0.5, cartes: [CARTE_VOTE] });
    const attente = actions();
    render(<ModuleScreen game={clientGame({ gameId: 'tournee', name: 'Tournée générale', playerId: 'b', view: tournee.publicView(state), privateView: tournee.privateView(state, 'b') })} actions={attente} />);
    expect(screen.getByText(/En attente de l’hôte/)).toBeTruthy();
    cleanup();

    state = tournee.confirmer(state, 'a', { majeurs: true }, 0, () => 0.5, PLAYERS).state;
    expect(state.phase).toBe('vote');
    const a = actions();
    render(<ModuleScreen game={clientGame({ gameId: 'tournee', name: 'Tournée générale', playerId: 'b', view: tournee.publicView(state), privateView: tournee.privateView(state, 'b') })} actions={a} />);
    expect(screen.getByRole('heading', { name: 'Qui est le plus drôle ?' })).toBeTruthy();
    expect(screen.queryByText(GENERIQUE)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Chloé' }));
    expect(a.gameAction).toHaveBeenCalledWith('REPONSE', { choix: 'c' });
  });
});
