// @vitest-environment jsdom
// Écrans de jeu v2 : décor et portraits avec repli, contexte de vote, objets montrés,
// annonces d'actions personnelles et indices d'énigme.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { GameScreen } from '../src/game/GameScreen.jsx';
import { initialState, ITEM_SHOW_MS, reducer, SERVER_EVENT_NAMES } from '../src/game/reducer.js';
import { assetUrl } from '../src/game/assets.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const room = (phase) => ({
  code: 'KFTR',
  phase,
  resumePhase: null,
  menace: 10,
  players: [{ id: 'p1', name: 'Alix', characterId: 'tom', connected: true, alive: true, isHost: true }]
});
const adventure = { id: 'refuge', characters: [{ id: 'tom', name: 'Tom', color: '#FFB74D', portrait: null }] };
const scene = { sceneId: 'salle', title: 'La salle commune', chapter: null, image: 'images/refuge/scenes/salle.jpg' };

const apply = (state, event, payload, now = Date.now()) => reducer(state, { type: 'server', event, payload, now });

function start(phase = 'narration') {
  return { ...initialState, room: room(phase), adventure, scene };
}

const view = (game) => <GameScreen game={game} joinUrl="" onCloseRoom={() => {}} />;

const vote = {
  voteId: 'v1',
  prompt: 'Que faites-vous ?',
  durationMs: 120000,
  remainingMs: 120000,
  solo: null,
  voters: ['p1'],
  votedPlayerIds: [],
  context: 'Des traces de bottes mènent à la cave. Dehors, quelque chose racle le bardage.'
};

const sources = (container) => [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));

describe('images et repli', () => {
  it('décor et portrait : une image illisible disparaît, la pastille reste, sans erreur console', () => {
    const errors = vi.spyOn(console, 'error');
    const line = { stepId: 2, index: 0, total: 1, speaker: 'tom', text: "Quelqu'un est passé.", mood: 'tendu' };
    const { container } = render(view(apply(start(), 'narration:line', line)));
    expect(sources(container)).toEqual(['/images/refuge/scenes/salle.jpg', '/images/refuge/portraits/tom.jpg']);

    [...container.querySelectorAll('img')].forEach((img) => fireEvent.error(img));

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.backdrop')).toBeNull();
    expect(screen.getByRole('img', { name: 'Tom' }).textContent).toBe('T');
    expect(screen.getByText("Quelqu'un est passé.")).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("après un échec, l'image de la scène suivante est de nouveau tentée", () => {
    const { container, rerender } = render(view(start()));
    fireEvent.error(container.querySelector('.backdrop img'));
    rerender(view({ ...start(), scene: { ...scene, image: 'images/refuge/scenes/cave.jpg' } }));
    expect(sources(container)).toEqual(['/images/refuge/scenes/cave.jpg']);
  });

  it("avec la liste du build, une image absente n'est jamais demandée", () => {
    vi.stubGlobal('__MB_IMAGES__', ['images/refuge/scenes/salle.jpg']);
    expect(assetUrl('images/refuge/scenes/salle.jpg')).toBe('/images/refuge/scenes/salle.jpg');
    expect(assetUrl('images/refuge/portraits/tom.jpg')).toBeNull();
    expect(assetUrl('https://example.org/x.jpg')).toBe('https://example.org/x.jpg');
    const line = { stepId: 2, index: 0, total: 1, speaker: 'tom', text: 'Ici.', mood: null };
    const { container } = render(view(apply(start(), 'narration:line', line)));
    expect(sources(container)).toEqual(['/images/refuge/scenes/salle.jpg']);
  });

  it('la fin affiche son propre décor', () => {
    const ending = { title: 'La nuit', tone: 'amere', lines: [], characters: [], image: 'images/refuge/scenes/fin-nuit.jpg' };
    const { container } = render(view(apply(start('ending'), 'ending:show', ending)));
    expect(sources(container)).toEqual(['/images/refuge/scenes/fin-nuit.jpg']);
  });
});

describe('contexte et annonces de vote', () => {
  it('affiche le lieu et le contexte, sans aucun bouton ni choix', () => {
    const payload = { ...vote, choices: [{ id: 'cave', label: 'Descendre à la cave' }] };
    const { container } = render(view(apply(start('vote'), 'vote:open', payload)));
    const banner = screen.getByRole('region', { name: 'Situation' });
    expect(banner.textContent).toContain('La salle commune');
    expect(banner.textContent).toContain(vote.context);
    expect(container.querySelector('button')).toBeNull();
    expect(container.textContent).not.toContain('Descendre à la cave');
  });

  it("sans contexte (aventure v1), aucun bandeau", () => {
    render(view(apply(start('vote'), 'vote:open', { ...vote, context: null })));
    expect(screen.queryByRole('region', { name: 'Situation' })).toBeNull();
  });

  it('affiche les annonces du vote, sans doublon, puis les oublie à la scène suivante', () => {
    const announce = { voteId: 'v1', resultId: 'a1', characterId: 'tom', name: 'Tom', text: 'Un tiroir tombe.', sfx: null };
    let game = apply(start('vote'), 'vote:open', vote);
    game = apply(apply(game, 'action:announce', announce), 'action:announce', announce);
    expect(game.announcements).toHaveLength(1);
    const { container, rerender } = render(view(game));
    expect(container.querySelector('.announcement').textContent).toContain('Tom : Un tiroir tombe.');

    rerender(view(apply(game, 'scene:state', scene)));
    expect(container.querySelector('.announcement')).toBeNull();
  });

  it('session:sync rétablit les annonces et les objets montrés', () => {
    const game = apply(initialState, 'session:sync', {
      room: room('vote'),
      vote,
      publicSecrets: [],
      actionAnnouncements: [{ voteId: 'v1', resultId: 'a1', characterId: 'tom', name: 'Tom', text: 'Crac.' }],
      shownItems: [{ itemId: 'plaque', name: 'Plaque', description: 'Gravée.', image: 'plaque' }]
    });
    expect(game.announcements).toHaveLength(1);
    expect(game.items.plaque.name).toBe('Plaque');
    expect(game.itemShows).toEqual([]);
  });
});

const plaque = {
  itemId: 'plaque',
  name: 'Plaque en laiton',
  description: 'Une plaque gravée.',
  image: 'plaque-laiton',
  byPlayerId: 'p1',
  byCharacterId: 'tom'
};

describe('objets montrés', () => {
  it('image, nom, description et auteur ; icône si l’image manque ; puis disparition', () => {
    vi.useFakeTimers();
    const { container } = render(view(apply(start(), 'item:shown', plaque)));
    const card = container.querySelector('.spotlight');
    expect(card.textContent).toContain('Montré par Tom (Alix)');
    expect(card.textContent).toContain('Plaque en laiton');
    expect(card.textContent).toContain('Une plaque gravée.');
    const image = card.querySelector('img');
    expect(image.getAttribute('src')).toBe('/images/refuge/items/plaque-laiton.png');
    fireEvent.error(image);
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('.item-icon')).toBeTruthy();

    act(() => vi.advanceTimersByTime(ITEM_SHOW_MS + 500));
    expect(container.querySelector('.spotlight')).toBeNull();
  });

  it('deux objets se succèdent, un même objet n’est pas empilé', () => {
    vi.useFakeTimers();
    const lampe = { ...plaque, itemId: 'lampe', name: 'Lampe', byPlayerId: null, byCharacterId: null };
    let game = apply(start(), 'item:shown', plaque);
    game = apply(apply(game, 'item:shown', lampe), 'item:shown', plaque);
    expect(game.itemShows).toHaveLength(2);
    const { container } = render(view(game));
    expect(container.querySelector('.spotlight').textContent).toContain('Plaque en laiton');
    act(() => vi.advanceTimersByTime(ITEM_SHOW_MS + 400));
    expect(container.querySelector('.spotlight').textContent).toContain('Lampe');
    expect(container.querySelector('.spotlight').textContent).toContain('Objet découvert');
  });
});

describe("indices d'énigme v2", () => {
  it('ajoute l’indice lié à un objet et montre le personnage visé par « about »', () => {
    expect(SERVER_EVENT_NAMES).toEqual(expect.arrayContaining(['puzzle:clue', 'item:shown', 'action:announce']));
    let game = apply(start('puzzle'), 'puzzle:open', {
      puzzleId: 'z1',
      title: 'Le cadenas',
      prompt: 'Trouvez le code.',
      answerType: 'code',
      answerLength: 4,
      tvClues: [{ text: 'Tom écrivait à l’envers.', image: null, item: null, about: 'tom' }],
      durationMs: 60000,
      remainingMs: 60000,
      errors: 0,
      hintAvailable: false,
      hint: null
    });
    // Objet montré il y a longtemps : seul l'indice reste à l'écran.
    game = apply(game, 'item:shown', plaque, Date.now() - 2 * ITEM_SHOW_MS);
    const clue = { text: "La plaque donne l'année.", image: 'images/refuge/clues/annee.jpg', item: 'plaque', about: null };
    game = apply(apply(game, 'puzzle:clue', { puzzleId: 'z1', clue }), 'puzzle:clue', { puzzleId: 'z1', clue });
    expect(game.puzzle.tvClues).toHaveLength(2);

    const { container } = render(view(game));
    const [about, linked] = container.querySelectorAll('.clues .paper');
    expect(about.querySelector('[role="img"][aria-label="Tom"]')).toBeTruthy();
    expect(linked.textContent).toContain('Plaque en laiton');
    expect(linked.querySelector('.clue-image').getAttribute('src')).toBe('/images/refuge/clues/annee.jpg');
    fireEvent.error(linked.querySelector('.clue-image'));
    expect(linked.querySelector('.clue-image')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
  });
});
