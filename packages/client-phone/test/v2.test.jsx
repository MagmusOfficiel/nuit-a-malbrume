// @vitest-environment jsdom
// Écrans v2 du téléphone : contexte, choix adaptés, actions personnelles, inventaire, son de l'hôte.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../src/App.jsx';
import { createController } from '../src/state/controller.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function fakeSocket(reply) {
  const handlers = new Map();
  const socket = {
    connected: false,
    sent: [],
    on: (event, fn) => handlers.set(event, fn),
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

const player = (id, name, extra = {}) => ({ id, name, characterId: null, connected: true, alive: true, isHost: false, ...extra });

const room = (phase) => ({
  code: 'KFTR',
  phase,
  resumePhase: null,
  stepId: 3,
  menace: 20,
  adventureId: 'a',
  players: [player('p1', 'Camille', { isHost: true, characterId: 'ines' }), player('p2', 'Sacha', { characterId: 'tom' })]
});

async function seated(id, sync, reply = () => ({ ok: true })) {
  const socket = fakeSocket(reply);
  let saved = null;
  const storage = { load: () => saved, save: (v) => (saved = v), clear: () => (saved = null) };
  const controller = createController({ socket, storage });
  act(() => controller.connect());
  render(<App controller={controller} />);
  await act(() => controller.join('KFTR', 'x'));
  const current = sync.room ?? room('lobby');
  const me = current.players.find((p) => p.id === id);
  socket.receive('session:sync', { role: 'player', room: current, you: { playerId: id, ...me }, secrets: [], ...sync });
  socket.sent.length = 0;
  return { socket, controller };
}

const press = async (name, role = 'button') => {
  await act(async () => {
    fireEvent.click(screen.getByRole(role, { name }));
  });
};

const vote = (extra = {}) => ({
  voteId: 'v1',
  prompt: 'Que faites-vous ?',
  context: 'On frappe à la porte.',
  durationMs: 120000,
  remainingMs: 84000,
  solo: null,
  voters: ['p1', 'p2'],
  votedPlayerIds: [],
  canVote: true,
  choices: [
    { id: 'a', label: 'Je passe devant avec ma lampe', reserved: false },
    { id: 'b', label: 'Sortir voir', reserved: false }
  ],
  yourChoiceId: null,
  personalActions: [{ id: 'fouiller', label: 'Je fouille le buffet', risk: 'moyen', riskHint: 'Les tiroirs grincent.' }],
  yourActionId: null,
  ...extra
});

const result = (extra = {}) => ({
  resultId: 'r1',
  voteId: 'v1',
  actionId: 'fouiller',
  label: 'Je fouille le buffet',
  text: 'Tu trouves un carnet.',
  announce: 'private',
  ...extra
});

const carnet = (extra = {}) => ({
  id: 'carnet',
  name: 'Carnet du gardien',
  description: 'Un carnet relié de cuir.',
  image: 'carnet',
  examined: false,
  examineText: null,
  shown: false,
  ...extra
});

describe('Contexte et choix adaptés', () => {
  it('affiche la phrase de contexte avant les choix, avec les libellés reçus du serveur', async () => {
    await seated('p2', { room: room('vote'), vote: vote() });
    const context = screen.getByText('On frappe à la porte.');
    const choice = screen.getByRole('button', { name: 'Je passe devant avec ma lampe' });
    expect(context.compareDocumentPosition(choice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('garde le contexte et les actions pour qui ne vote pas pendant une décision solitaire', async () => {
    await seated('p1', {
      room: room('vote'),
      vote: vote({ solo: { playerId: 'p2', characterId: 'tom' }, voters: ['p2'], canVote: false, choices: [] })
    });
    expect(screen.getByText('On frappe à la porte.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Je fouille le buffet/ })).toBeTruthy();
  });
});

describe('Actions personnelles', () => {
  it('se jouent à part sans bloquer le vote, puis montrent un résultat privé', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote() });
    const panel = screen.getByRole('region', { name: 'Pour vous seul, en plus du vote' });
    expect(panel.textContent).toContain('Risque moyen · Les tiroirs grincent.');
    expect(within(panel).queryByRole('button', { name: 'Sortir voir' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    await press(/Je fouille le buffet/);
    socket.receive('action:result', result());
    expect(socket.sent).toEqual([['action:perform', { voteId: 'v1', actionId: 'fouiller' }]]);
    expect(panel.textContent).toContain('Vous seul voyez ceci');
    expect(panel.textContent).toContain('Tu trouves un carnet.');
    expect(screen.queryByRole('button', { name: /Les tiroirs grincent/ })).toBeNull();

    // Le résultat encore ouvert n'empêche pas de voter.
    await press('Sortir voir');
    expect(socket.sent[1]).toEqual(['vote:cast', { voteId: 'v1', choiceId: 'b' }]);

    await press('🗣 J’en parle');
    expect(panel.textContent).toContain('Racontez-le à voix haute');
    await press('C’est dit');
    expect(screen.queryByText('Tu trouves un carnet.')).toBeNull();
    expect(socket.sent).toHaveLength(2);

    // Il reste relisible dans l'inventaire.
    await press(/Inventaire/, 'tab');
    expect(screen.getByText('Tu trouves un carnet.')).toBeTruthy();
  });

  it('laisse le résultat à l’écran quand le vote se clôt, et permet de le garder pour soi', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote({ yourActionId: 'fouiller' }) });
    socket.receive('action:result', result());
    socket.receive('vote:closed', { voteId: 'v1', reason: 'all_voted' });
    socket.receive('room:state', room('narration'));
    expect(screen.getByText('Tu trouves un carnet.')).toBeTruthy();
    await press('🤐 Je le garde');
    expect(screen.queryByText('Tu trouves un carnet.')).toBeNull();
    expect(socket.sent).toEqual([]);
  });

  it('ne propose pas de secret à garder quand la télé annonce le résultat', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote() });
    socket.receive('action:result', result({ announce: 'tv' }));
    expect(screen.getByText('📺 La télé l’annonce à tout le monde')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '🤐 Je le garde' })).toBeNull();
    await press('J’ai compris');
    expect(screen.queryByText('Tu trouves un carnet.')).toBeNull();
  });

  it('retire les actions expirées', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote() });
    socket.receive('vote:closed', { voteId: 'v1', reason: 'timeout' });
    socket.receive('action:expired', { voteId: 'v1', actionIds: ['fouiller'] });
    expect(screen.queryByRole('button', { name: /Je fouille le buffet/ })).toBeNull();
    expect(screen.getByText('Trop tard : le vote est clos.')).toBeTruthy();
  });
});

describe('Inventaire', () => {
  const examineReply = (event) => (event === 'item:examine' ? { ok: true, itemId: 'carnet', examineText: 'Lire à l’envers.' } : { ok: true });

  it('examine un objet, remplace une image manquante, puis le montre à la télé', async () => {
    const { socket } = await seated('p2', { room: room('vote'), vote: vote(), inventory: [carnet()] }, examineReply);
    await press(/Inventaire \(1\)/, 'tab');
    await press(/Carnet du gardien/);
    expect(screen.getByText('Un carnet relié de cuir.')).toBeTruthy();

    const image = screen.getByRole('img', { name: 'Carnet du gardien' });
    expect(image.getAttribute('src')).toBe('/images/a/items/carnet.png');
    fireEvent.error(image);
    expect(screen.getByRole('img', { name: 'Carnet du gardien (image indisponible)' })).toBeTruthy();

    await press('🔍 Examiner');
    expect(screen.getByText('Lire à l’envers.')).toBeTruthy();
    await press('📺 Montrer à la TV');
    expect(socket.sent).toEqual([
      ['item:examine', { itemId: 'carnet' }],
      ['item:show', { itemId: 'carnet' }]
    ]);
    expect(screen.getByText('✓ Affiché sur la télé')).toBeTruthy();
  });

  it('signale un objet reçu, puis le vote qui attend dans l’autre onglet', async () => {
    const { socket } = await seated('p2', { room: room('narration') });
    socket.receive('inventory:update', { items: [carnet()], message: 'Tu glisses le carnet dans ta poche.' });
    expect(screen.getByRole('tab', { name: /Inventaire \(1\).*nouveau/ })).toBeTruthy();
    await press(/Inventaire/, 'tab');
    expect(screen.getByText(/Tu glisses le carnet/)).toBeTruthy();
    expect(screen.queryByText('nouveau')).toBeNull();
    socket.receive('room:state', room('vote'));
    socket.receive('vote:open', vote());
    expect(screen.getByRole('tab', { name: /Partie.*vote en cours/ })).toBeTruthy();
    await press(/Partie/, 'tab');
    expect(screen.getByRole('button', { name: 'Sortir voir' })).toBeTruthy();
  });

  it('conserve la saisie d’une énigme pendant un détour par l’inventaire', async () => {
    const puzzle = {
      puzzleId: 'z1',
      title: 'Le cadenas',
      prompt: 'Trouvez le code.',
      answerType: 'code',
      answerLength: 4,
      durationMs: 180000,
      remainingMs: 180000,
      errors: 0,
      hintAvailable: false,
      privateClues: []
    };
    await seated('p2', { room: room('puzzle'), puzzle });
    await press('1');
    await press(/Inventaire/, 'tab');
    await press(/Partie/, 'tab');
    expect(screen.getByRole('group', { name: 'Code saisi : 1' })).toBeTruthy();
  });

  it('empêche d’examiner ou de montrer pendant la pause', async () => {
    await seated('p2', { room: { ...room('paused'), resumePhase: 'vote' }, inventory: [carnet()] });
    await press(/Inventaire/, 'tab');
    await press(/Carnet du gardien/);
    expect(screen.getByRole('button', { name: '📺 Montrer à la TV' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: '🔍 Examiner' }).disabled).toBe(true);
  });
});

describe('Son de la télé', () => {
  const noAudio = () => {
    expect(screen.queryByRole('button', { name: 'Son de la télé' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Couper le son/ })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
  };

  it.each(['lobby', 'narration', 'vote', 'paused', 'ending'])('n’offre aucun contrôle à un non-hôte (%s)', async (phase) => {
    await seated('p2', { room: room(phase), vote: phase === 'vote' ? vote() : null });
    noAudio();
    expect(screen.queryByRole('button', { name: /Plus de commandes/ })).toBeNull();
  });

  it('laisse l’hôte régler le volume (une seule valeur envoyée) et couper le son', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { socket } = await seated('p1', { room: room('narration'), audio: { volume: 80, muted: false } });
    await press(/Plus de commandes/);
    const slider = screen.getByRole('slider', { name: /Volume : 80 %/ });
    fireEvent.change(slider, { target: { value: '55' } });
    fireEvent.change(slider, { target: { value: '30' } });
    expect(socket.sent).toEqual([]);
    await act(async () => vi.advanceTimersByTime(300));
    expect(socket.sent).toEqual([['audio:set', { volume: 30 }]]);
    socket.receive('audio:set', { volume: 30, muted: false });
    expect(slider.value).toBe('30');

    await press('🔇 Couper le son');
    expect(socket.sent[1]).toEqual(['audio:set', { muted: true }]);
    socket.receive('audio:set', { volume: 30, muted: true });
    expect(screen.getByRole('button', { name: '🔊 Remettre le son' })).toBeTruthy();
  });

  it('propose le son à l’hôte dans le salon et envoie le dernier réglage à la fermeture', async () => {
    const { socket } = await seated('p1', { room: room('lobby') });
    await press('Son de la télé');
    await press('Baisser le volume');
    await press('Fermer');
    expect(socket.sent).toEqual([['audio:set', { volume: 70 }]]);
  });

  it('retire les contrôles quand le rôle d’hôte change de mains', async () => {
    const { socket } = await seated('p1', { room: room('lobby') });
    socket.receive('player:state', { playerId: 'p2', name: 'Sacha', characterId: 'tom', alive: true, isHost: true });
    noAudio();
  });
});
