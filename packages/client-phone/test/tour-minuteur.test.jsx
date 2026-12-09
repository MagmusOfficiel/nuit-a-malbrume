// @vitest-environment jsdom
// T-75 : sur chaque jeu, le téléphone dit toujours à qui c'est de jouer (« À toi » ou « Au tour de X »)
// et affiche le temps restant ; les boutons se bloquent après un envoi (pas de double clic).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import LoupsPhone from '../src/modules/loups/LoupsPhone.jsx';
import ManoirPhone from '../src/modules/manoir/ManoirPhone.jsx';
import ImposteurPhone from '../src/modules/imposteur/ImposteurPhone.jsx';
import TourneePhone from '../src/modules/tournee/TourneePhone.jsx';
import { Vote } from '../src/screens/Vote.jsx';
import { messageFor } from '../src/messages.js';

afterEach(cleanup);

const inSeconds = (s) => Date.now() + s * 1000;
const PLAYERS = [
  { id: 'a', name: 'Alice', isHost: false },
  { id: 'b', name: 'Bruno', isHost: true }
];

/** Le minuteur affiche un temps restant (m:ss) et l'indication du tour est annoncée. */
function expectTimer() {
  const timer = screen.getByRole('timer');
  expect(timer.getAttribute('aria-label')).toMatch(/\d+:\d{2}/);
}
const turnText = () => screen.getAllByRole('status').find((el) => el.hasAttribute('data-turn'));

describe('Les Loups de Malbrume', () => {
  const me = { id: 'a', name: 'Alice', alive: true, roleId: 'villageois' };

  it('vote du jour : « À toi » et minuteur', () => {
    const pv = { screen: 'vote', phase: 'vote', deadline: inSeconds(60), me, vote: { choices: [{ id: 'b', label: 'Bruno' }], myChoiceId: null } };
    render(<LoupsPhone view={null} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expect(screen.getByText('Qui le village élimine-t-il ?')).toBeTruthy();
    expectTimer();
  });

  it('débat : « Au tour de tout le village » et minuteur', () => {
    const pv = { screen: 'jour', phase: 'debat', deadline: inSeconds(90), me };
    render(<LoupsPhone view={{ phase: 'debat', day: 1 }} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^Au tour de tout le village/);
    expectTimer();
  });

  it('action de nuit : « À toi » et minuteur', () => {
    const pv = {
      screen: 'action',
      phase: 'nuit',
      deadline: inSeconds(30),
      me,
      action: { type: 'voyante', targets: [{ id: 'b', name: 'Bruno' }], result: null }
    };
    render(<LoupsPhone view={null} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expectTimer();
  });

  it('un seul envoi malgré deux clics', async () => {
    let finish;
    const act = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const pv = { screen: 'vote', phase: 'vote', deadline: inSeconds(60), me, vote: { choices: [{ id: 'b', label: 'Bruno' }], myChoiceId: null } };
    render(<LoupsPhone view={null} privateView={pv} isHost={false} act={act} />);
    const bouton = screen.getByRole('button', { name: /Bruno/ });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    expect(act).toHaveBeenCalledTimes(1);
    expect(bouton.disabled).toBe(true);
    finish({ ok: true });
  });
});

describe('Meurtre au manoir', () => {
  const base = {
    me: { id: 'a', name: 'Alice', pion: { nom: 'Rose', couleur: '#c33' } },
    main: [],
    montrees: [],
    notes: [],
    actions: [],
    phase: 'enquete',
    deadline: inSeconds(120)
  };
  const view = { phase: 'tour', joueurs: PLAYERS, tour: { joueurId: 'b', etape: 'de' } };

  it('mon tour : « À toi » et minuteur', () => {
    render(<ManoirPhone view={view} privateView={{ ...base, monTour: true }} isHost={false} act={vi.fn()} roomCode="ABCD" notebookStorage={null} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expectTimer();
  });

  it('tour d’un autre : « Au tour de Bruno » et minuteur', () => {
    render(<ManoirPhone view={view} privateView={{ ...base, monTour: false }} isHost={false} act={vi.fn()} roomCode="ABCD" notebookStorage={null} />);
    expect(screen.getByText(/Au tour de Bruno/)).toBeTruthy();
    expectTimer();
  });
});

describe('L’Imposteur', () => {
  const me = { id: 'a', name: 'Alice', alive: true };
  const secret = { type: 'mot', mot: 'girafe' };

  it('vote : « À toi » et minuteur', () => {
    const pv = { phase: 'vote', me, secret, deadline: inSeconds(60), vote: { choices: [{ id: 'b', label: 'Bruno' }], myChoiceId: null } };
    render(<ImposteurPhone view={{ players: PLAYERS }} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expectTimer();
  });

  it('parole : « À toi » avec la position dans l’ordre, et minuteur', () => {
    const pv = { phase: 'parole', me, secret, deadline: inSeconds(60) };
    render(<ImposteurPhone view={{ players: PLAYERS, ordre: ['b', 'a'] }} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi.*position 2 sur 2/);
    expectTimer();
  });

  it('Mr. White devine : les autres voient « Au tour de Mr. White »', () => {
    const pv = { phase: 'mrwhite', canGuess: false, me, secret, deadline: inSeconds(30) };
    render(<ImposteurPhone view={{ players: PLAYERS }} privateView={pv} isHost={false} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^Au tour de Mr\. White/);
    expectTimer();
  });

  it('un seul envoi malgré deux clics sur le vote', () => {
    const act = vi.fn(() => new Promise(() => {}));
    const pv = { phase: 'vote', me, secret, deadline: inSeconds(60), vote: { choices: [{ id: 'b', label: 'Bruno' }], myChoiceId: null } };
    render(<ImposteurPhone view={{ players: PLAYERS }} privateView={pv} isHost={false} act={act} />);
    const bouton = screen.getByRole('button', { name: /Bruno/ });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    expect(act).toHaveBeenCalledTimes(1);
  });
});

describe('Tournée générale', () => {
  const vote = {
    phase: 'vote',
    numero: 3,
    total: 12,
    carte: { type: 'jamais', texte: 'Je n’ai jamais menti à mon patron' },
    deadline: inSeconds(45),
    durationMs: 60000,
    vote: { choices: [{ id: 'oui', label: 'Moi si' }, { id: 'non', label: 'Pas moi' }] }
  };

  it('vote : « À toi », contexte clair et minuteur', () => {
    render(<TourneePhone view={vote} privateView={{ vote: { myChoice: null } }} isHost={false} players={PLAYERS} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expect(screen.getByText(/Répondez à la carte ci-dessus/)).toBeTruthy();
    expectTimer();
  });

  it('carte affichée : l’hôte voit « À toi », les autres « Au tour de Bruno »', () => {
    const carte = { phase: 'carte', numero: 3, total: 12, carte: { type: 'defi', texte: 'Chantez !' }, deadline: inSeconds(20), durationMs: 30000 };
    const { unmount } = render(<TourneePhone view={carte} privateView={null} isHost={true} players={PLAYERS} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expectTimer();
    unmount();
    render(<TourneePhone view={carte} privateView={null} isHost={false} players={PLAYERS} act={vi.fn()} />);
    expect(turnText().textContent).toMatch(/^Au tour de Bruno/);
    expectTimer();
  });

  it('un seul envoi malgré deux clics', () => {
    const act = vi.fn(() => new Promise(() => {}));
    render(<TourneePhone view={vote} privateView={{ vote: { myChoice: null } }} isHost={false} players={PLAYERS} act={act} />);
    const bouton = screen.getByRole('button', { name: /Moi si/ });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    expect(act).toHaveBeenCalledTimes(1);
  });
});

describe('Aventure (Nuit à Malbrume)', () => {
  const game = {
    playerId: 'a',
    room: { players: [{ id: 'a', name: 'Alice', alive: true }] },
    secrets: [],
    adventure: null,
    scene: null,
    expiredVoteId: null,
    actionResults: [],
    vote: {
      voteId: 'v1',
      prompt: 'Que faites-vous ?',
      context: 'Un bruit vient de la cave.',
      choices: [{ id: 'c1', label: 'Descendre à la cave' }],
      voters: ['a'],
      votedPlayerIds: [],
      yourChoiceId: null,
      closed: false,
      localDeadline: Date.now() + 90000,
      durationMs: 120000
    }
  };

  it('vote : « À toi », contexte, minuteur, bouton bloqué après un envoi', () => {
    const vote = vi.fn(() => new Promise(() => {}));
    render(<Vote game={game} actions={{ vote, performAction: vi.fn() }} />);
    expect(turnText().textContent).toMatch(/^À toi/);
    expect(screen.getByText('Un bruit vient de la cave.')).toBeTruthy();
    expectTimer();
    const bouton = screen.getByRole('button', { name: /Descendre à la cave/ });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    expect(vote).toHaveBeenCalledTimes(1);
    expect(bouton.disabled).toBe(true);
  });
});

describe('messages d’erreur', () => {
  it.each(['BAD_REQUEST', 'INTERNAL', 'TIMEOUT', 'OFFLINE', 'CODE_INCONNU'])('%s : texte en français', (code) => {
    const text = messageFor(code);
    expect(text.length).toBeGreaterThan(10);
    expect(text).toMatch(/[éèàêîô’']| (le|la|les|pas|vous|un|une|de|du)[ .]/i);
    expect(text).not.toContain(code);
  });
});
