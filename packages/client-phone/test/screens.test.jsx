// @vitest-environment jsdom
// Composants clés du téléphone, pilotés par un socket simulé.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../src/App.jsx';
import { createController } from '../src/state/controller.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Socket simulé : mémorise les émissions, répond aux accusés, rejoue les événements serveur. */
function fakeSocket(reply = () => ({ ok: true })) {
  const handlers = new Map();
  const socket = {
    connected: false,
    sent: [],
    on(event, fn) {
      handlers.set(event, fn);
    },
    receive(event, payload) {
      act(() => handlers.get(event)?.(payload));
    },
    connect() {
      socket.connected = true;
      handlers.get('connect')?.();
    },
    disconnect() {
      socket.connected = false;
    },
    removeAllListeners: () => handlers.clear(),
    timeout: () => ({
      emit(event, payload, ack) {
        socket.sent.push([event, payload]);
        ack(null, reply(event, payload));
      }
    })
  };
  return socket;
}

const noStorage = () => {
  let value = null;
  return { load: () => value, save: (v) => (value = v), clear: () => (value = null) };
};

const player = (id, name, extra = {}) => ({ id, name, characterId: null, connected: true, alive: true, isHost: false, ...extra });

function room(phase, extra = {}) {
  return {
    code: 'KFTR',
    phase,
    resumePhase: null,
    stepId: 3,
    menace: 20,
    adventureId: 'a',
    players: [player('p1', 'Camille', { isHost: true, characterId: 'ines' }), player('p2', 'Sacha', { characterId: 'tom' })],
    ...extra
  };
}

const adventure = {
  id: 'a',
  title: 'Test',
  players: { min: 2, max: 3 },
  assignmentModes: ['random', 'choice'],
  characters: [
    { id: 'ines', name: 'Inès', description: 'Infirmière.', color: '#4FC3F7' },
    { id: 'tom', name: 'Tom', description: 'Bricoleur.', color: '#FFB74D' }
  ]
};

/** Application montée, joueur `id` assis dans la salle. */
async function seated(id, sync, { reply, urlCode = null } = {}) {
  const socket = fakeSocket(reply);
  const controller = createController({ socket, storage: noStorage(), urlCode });
  act(() => controller.connect());
  render(<App controller={controller} />);
  await act(() => controller.join('KFTR', 'x'));
  const me = (sync.room ?? room('lobby')).players.find((p) => p.id === id);
  socket.receive('session:sync', {
    role: 'player',
    room: room('lobby'),
    you: { playerId: id, ...me },
    adventure,
    secrets: [],
    ...sync
  });
  socket.sent.length = 0;
  return { socket, controller };
}

const press = async (name) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('Rejoindre', () => {
  it('pré-remplit le code du QR et n’active le bouton qu’avec un prénom', async () => {
    const socket = fakeSocket(() => ({ ok: true, playerId: 'p1', token: 'jeton' }));
    const controller = createController({ socket, storage: noStorage(), urlCode: 'kftr' });
    act(() => controller.connect());
    render(<App controller={controller} />);

    expect(screen.getByLabelText('Code de la salle (sur la télé)').value).toBe('KFTR');
    const button = screen.getByRole('button', { name: 'Entrer dans la salle' });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Votre prénom'), { target: { value: 'Camille' } });
    expect(button.disabled).toBe(false);
    await press('Entrer dans la salle');
    expect(socket.sent[0]).toEqual(['player:join', { protocol: 1, code: 'KFTR', name: 'Camille' }]);
  });

  it('force les majuscules et ignore les chiffres dans le code', () => {
    const controller = createController({ socket: fakeSocket(), storage: noStorage() });
    render(<App controller={controller} />);
    const field = screen.getByLabelText('Code de la salle (sur la télé)');
    fireEvent.change(field, { target: { value: 'k1f t-rz' } });
    expect(field.value).toBe('KFTR');
  });
});

describe('Salle et hôte', () => {
  it('désactive « Choisir l’aventure » quand l’hôte est seul', async () => {
    await seated('p1', { room: room('lobby', { players: [player('p1', 'Camille', { isHost: true })] }) });
    expect(screen.getByRole('button', { name: 'Choisir l’aventure →' }).disabled).toBe(true);
  });

  it('grise « Passer » pendant un vote et laisse « Pause » actif', async () => {
    const { socket } = await seated('p1', { room: room('vote') });
    expect(screen.getByRole('button', { name: '⏭ Passer' }).disabled).toBe(true);
    await press('⏸ Pause');
    expect(socket.sent[0][0]).toBe('game:pause');
  });

  it('affiche la barre de l’hôte quand le rôle lui est transmis', async () => {
    const { socket } = await seated('p2', { room: room('narration') });
    expect(screen.queryByRole('navigation')).toBeNull();
    socket.receive('player:state', { playerId: 'p2', name: 'Sacha', characterId: 'tom', alive: true, isHost: true });
    expect(screen.getByRole('navigation')).toBeTruthy();
    expect(screen.getByText(/Vous êtes maintenant l’hôte/)).toBeTruthy();
  });
});

const vote = (extra = {}) => ({
  voteId: 'v1',
  prompt: 'Que faites-vous ?',
  durationMs: 120000,
  remainingMs: 84000,
  solo: null,
  voters: ['p1', 'p2'],
  votedPlayerIds: [],
  canVote: true,
  choices: [
    { id: 'a', label: 'Barricader la porte', reserved: false },
    { id: 'b', label: 'Sortir voir', reserved: false }
  ],
  yourChoiceId: null,
  ...extra
});

describe('Vote', () => {
  it('vote d’un toucher, permet de changer, puis bloque à la clôture', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote() });
    expect(screen.getByRole('timer').textContent).toBe('1:24');
    await press('Barricader la porte');
    await press('Sortir voir');
    expect(socket.sent).toEqual([
      ['vote:cast', { voteId: 'v1', choiceId: 'a' }],
      ['vote:cast', { voteId: 'v1', choiceId: 'b' }]
    ]);
    expect(screen.getByRole('button', { name: 'Sortir voir' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Vote enregistré/)).toBeTruthy();

    socket.receive('vote:closed', { voteId: 'v1', reason: 'all_voted' });
    expect(screen.getByText('Vote clos, regardez la télé')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sortir voir' }).disabled).toBe(true);
  });

  it('ne montre aucun choix aux autres pendant une décision solitaire', async () => {
    await seated('p1', {
      room: room('vote'),
      vote: vote({ solo: { playerId: 'p2', characterId: 'tom' }, voters: ['p2'], canVote: false, choices: [] })
    });
    expect(screen.getByRole('heading', { name: 'Tom décide seul(e)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sortir voir' })).toBeNull();
  });

  it('dévoile le gagnant seulement après le suspense de la télé', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote() });
    vi.useFakeTimers();
    socket.receive('room:state', room('reveal'));
    socket.receive('vote:result', {
      stepId: 4,
      voteId: 'v1',
      tally: [{ choiceId: 'a', label: 'Barricader la porte', count: 1, playerIds: ['p2'] }],
      winnerChoiceId: 'a',
      method: 'majority',
      tiebreak: null,
      durationMs: 9000
    });
    expect(screen.queryByText('Barricader la porte')).toBeNull();
    act(() => vi.advanceTimersByTime(6100));
    expect(screen.getByText('Barricader la porte')).toBeTruthy();
    expect(screen.getByText('Vous avez voté avec la majorité')).toBeTruthy();
  });
});

const puzzle = (extra = {}) => ({
  puzzleId: 'z1',
  title: 'Le cadenas',
  prompt: 'Trouvez le code.',
  answerType: 'code',
  answerLength: 4,
  tvClues: [],
  durationMs: 180000,
  remainingMs: 180000,
  errors: 0,
  hintAvailable: false,
  hintCost: 15,
  hint: null,
  privateClues: [{ text: 'Au dos de la photo : « 19.. ».', image: null }],
  ...extra
});

describe('Énigme', () => {
  it('saisit un code au clavier intégré, puis repart de zéro après une erreur', async () => {
    const reply = (event) => (event === 'puzzle:answer' ? { ok: true, correct: false } : { ok: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { socket } = await seated('p2', { room: room('puzzle'), puzzle: puzzle() }, { reply });
    expect(screen.getByText('Au dos de la photo : « 19.. ».')).toBeTruthy();
    const submit = () => screen.getByRole('button', { name: /^(Valider|\d…)$/ });
    expect(submit().disabled).toBe(true);
    for (const digit of ['1', '9', '7', '8']) await press(digit);
    await press('Valider');
    expect(socket.sent[0]).toEqual(['puzzle:answer', { puzzleId: 'z1', answer: '1978' }]);
    socket.receive('puzzle:wrong', { puzzleId: 'z1', playerId: 'p2', answer: '1978', errors: 1 });
    socket.receive('menace:update', { menace: 30, delta: 10, reason: 'wrong_answer' });
    expect(screen.getByRole('alert').textContent).toContain('1978 : faux. La Menace monte (+10).');
    act(() => vi.advanceTimersByTime(5000));
    await press('2');
    expect(screen.getByRole('group', { name: 'Code saisi : 2' })).toBeTruthy();
  });

  it('demande confirmation avant d’acheter l’indice', async () => {
    const { socket } = await seated('p2', { room: room('puzzle'), puzzle: puzzle({ errors: 3, hintAvailable: true }) });
    await press('Acheter l’indice (+15 Menace)');
    expect(screen.getByRole('dialog').textContent).toContain('de 20 à 35');
    expect(socket.sent).toEqual([]);
    await press('Acheter');
    expect(socket.sent).toEqual([['puzzle:requestHint', { puzzleId: 'z1' }]]);
  });

  it('propose un champ texte pour un mot', async () => {
    const { socket } = await seated('p2', { room: room('puzzle'), puzzle: puzzle({ answerType: 'word', answerLength: 5 }) });
    fireEvent.change(screen.getByLabelText('Votre mot (5 lettres)'), { target: { value: 'brume' } });
    await press('Valider');
    expect(socket.sent[0]).toEqual(['puzzle:answer', { puzzleId: 'z1', answer: 'BRUME' }]);
  });

  it('retire la saisie à un joueur mort', async () => {
    const dead = room('puzzle');
    dead.players[1].alive = false;
    await seated('p2', { room: dead, puzzle: puzzle({ privateClues: [] }) });
    expect(screen.queryByRole('button', { name: 'Valider' })).toBeNull();
    expect(screen.getByText('👻 Spectateur')).toBeTruthy();
  });
});

describe('Secrets et réseau', () => {
  it('présente un nouveau secret puis le garde dans « Mes secrets »', async () => {
    const { socket } = await seated('p2', { room: room('narration') });
    socket.receive('secret:reveal', { secretId: 's1', text: 'À lire à voix haute : il y a quelqu’un.' });
    expect(screen.getByText('🔊 À lire à voix haute')).toBeTruthy();
    await press('J’ai compris');
    await press('📜 Mes secrets (1)');
    expect(screen.getByRole('dialog').textContent).toContain('il y a quelqu’un');
  });

  it('affiche le bandeau de reconnexion et refuse d’émettre hors ligne', async () => {
    const { socket, controller } = await seated('p2', { room: room('vote'), vote: vote() });
    socket.connected = false;
    socket.receive('disconnect', 'transport close');
    expect(screen.getByText(/Connexion perdue/)).toBeTruthy();
    await act(() => controller.vote('v1', 'a'));
    expect(socket.sent).toEqual([]);
  });
});
