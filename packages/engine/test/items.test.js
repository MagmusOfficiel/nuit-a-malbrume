// Objets (v2) : inventaire, examen, « montrer à la télé », héritage à la mort (ADR-11) et énigmes
// à indices combinés (docs/architecture.md §15 et §16). Joueurs : p1 = Alice (a), p2 = Bruno (b).
import { describe, it, expect } from 'vitest';
import { startedGame, PHASES } from './helpers.js';
import {
  itemsAdventure,
  CARNET_EXAMINE,
  CLE_EXAMINE,
  CLE_DESCRIPTION,
  CLE_TV_CLUE,
  CARNET_PRIVATE_CLUE,
  CLE_PRIVATE_CLUE,
  ANSWER
} from './items-fixture.js';

function game() {
  return startedGame({ adventures: [itemsAdventure()], adventureId: 'test-objets', players: 2 });
}

/** Tout le groupe vote le même choix, puis la partie avance jusqu'à l'énigme. */
function toPuzzle(g, choiceId) {
  const voteId = g.state.vote.voteId;
  g.ok('VOTE', { playerId: 'p1', voteId, choiceId });
  g.ok('VOTE', { playerId: 'p2', voteId, choiceId });
  g.until(PHASES.PUZZLE);
  return g;
}

const toPlayer = (id) => (m) => typeof m.to === 'object' && m.to.playerId === id;
const publicMessages = (messages) => messages.filter((m) => m.to === 'room' || m.to === 'tv');

describe('inventaire', () => {
  it("au lancement, l'objet d'un personnage joué part à son seul joueur ; un repli « tv » est montré d'office", () => {
    const g = game();
    const inv = g.log.filter((m) => m.event === 'inventory:update');
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p1' });
    expect(inv[0].payload.items).toEqual([
      {
        id: 'carnet',
        name: 'Carnet du gardien',
        description: 'Un carnet relié de cuir.',
        image: 'carnet',
        examined: false,
        examineText: null,
        shown: false
      }
    ]);
    expect(g.state.items.carnet.holder).toBe('a');
    // Photo de Chloé (non jouée) : montrée à la salle, à personne.
    expect(g.state.items.photo).toMatchObject({ holder: null, shown: true });
    const shown = g.log.filter((m) => m.event === 'item:shown');
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ to: 'room', payload: { itemId: 'photo', byPlayerId: null, byCharacterId: null } });
    expect(g.sync({ role: 'tv' }).shownItems.map((i) => i.itemId)).toEqual(['photo']);
    expect(g.sync({ role: 'player', playerId: 'p2' }).inventory).toEqual([]);
  });

  it("un objet trouvé par un choix entre dans l'inventaire du personnage qui l'a trouvé, et de lui seul", () => {
    const g = game();
    g.log = [];
    const voteId = g.state.vote.voteId;
    g.ok('VOTE', { playerId: 'p1', voteId, choiceId: 'fouiller' });
    g.ok('VOTE', { playerId: 'p2', voteId, choiceId: 'fouiller' });
    g.until(PHASES.PUZZLE);
    expect(g.state.items.cle.holder).toBe('b');
    const inv = g.log.filter((m) => m.event === 'inventory:update');
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p2' });
    expect(inv[0].payload.message).toBe('Tu ramasses une petite clé.');
    expect(inv[0].payload.items.map((i) => i.id)).toEqual(['cle']);
    expect(inv[0].payload.items[0].image).toBe('cle-cadenas');
    // Ni la salle ni l'autre joueur n'apprennent rien de la clé.
    const elsewhere = JSON.stringify(g.log.filter((m) => !toPlayer('p2')(m)));
    expect(elsewhere).not.toContain(CLE_DESCRIPTION);
    expect(elsewhere).not.toContain(CLE_EXAMINE);
  });

  it("un objet trouvé par une action personnelle va à l'acteur seul", () => {
    const g = game();
    g.log = [];
    const r = g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId: g.state.vote.voteId, actionId: 'chercher' });
    expect(g.state.items.lettre.holder).toBe('a');
    const inv = g.events('inventory:update', r);
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p1' });
    expect(inv[0].payload.items.map((i) => i.id)).toEqual(['carnet', 'lettre']);
    expect(JSON.stringify(publicMessages(r.messages))).not.toContain('lettre');
  });

  it('la session du joueur porte son inventaire ; celle de la télé, jamais', () => {
    const g = game();
    expect(g.sync({ role: 'player', playerId: 'p1' }).inventory.map((i) => i.id)).toEqual(['carnet']);
    const tv = g.sync({ role: 'tv' });
    expect(tv.inventory).toBeNull();
    expect(JSON.stringify(tv)).not.toContain('Carnet du gardien');
  });
});

describe('examiner', () => {
  it("renvoie description, image et texte d'examen au seul détenteur, et le garde dans son inventaire", () => {
    const g = game();
    const r = g.ok('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' });
    expect(r.ack).toEqual({
      itemId: 'carnet',
      name: 'Carnet du gardien',
      description: 'Un carnet relié de cuir.',
      image: 'carnet',
      examineText: CARNET_EXAMINE
    });
    expect(r.messages.every(toPlayer('p1'))).toBe(true);
    expect(g.events('inventory:update', r)[0].payload.items[0]).toMatchObject({ examined: true, examineText: CARNET_EXAMINE });
    expect(g.sync({ role: 'player', playerId: 'p1' }).inventory[0].examineText).toBe(CARNET_EXAMINE);
    // Un second examen ne renvoie que l'accusé.
    const again = g.ok('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' });
    expect(again.messages).toEqual([]);
    expect(again.ack.examineText).toBe(CARNET_EXAMINE);
  });

  it("refuse un objet qu'on ne détient pas, inconnu, ou hors des phases de jeu", () => {
    const g = game();
    expect(g.act('ITEM_EXAMINE', { playerId: 'p2', itemId: 'carnet' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('ITEM_EXAMINE', { playerId: 'p2', itemId: 'inconnu' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('ITEM_EXAMINE', { playerId: 'p1', itemId: 'photo' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('ITEM_EXAMINE', { playerId: 'p1' }).error.code).toBe('NOT_ALLOWED');
    g.ok('PAUSE', { playerId: 'p1' });
    expect(g.act('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' }).error.code).toBe('WRONG_PHASE');
    g.ok('RESUME', { playerId: 'p1' });
    expect(g.act('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' }).error).toBeNull();
  });
});

describe('montrer à la télé', () => {
  it("affiche l'objet à toute la salle, sans le texte d'examen, et le garde dans la session télé", () => {
    const g = game();
    g.ok('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' });
    const r = g.ok('ITEM_SHOW', { playerId: 'p1', itemId: 'carnet' });
    expect(r.ack).toEqual({ itemId: 'carnet' });
    const shown = g.events('item:shown', r);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toEqual({
      to: 'room',
      event: 'item:shown',
      payload: {
        itemId: 'carnet',
        name: 'Carnet du gardien',
        description: 'Un carnet relié de cuir.',
        image: 'carnet',
        byPlayerId: 'p1',
        byCharacterId: 'a'
      }
    });
    expect(JSON.stringify(publicMessages(r.messages))).not.toContain(CARNET_EXAMINE);
    expect(g.state.items.carnet.shown).toBe(true);
    // Le détenteur voit l'objet marqué « montré » ; il le garde.
    const inv = g.events('inventory:update', r);
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p1' });
    expect(inv[0].payload.items[0]).toMatchObject({ id: 'carnet', shown: true });
    expect(g.state.items.carnet.holder).toBe('a');
    const tv = g.sync({ role: 'tv' });
    expect(tv.shownItems.map((i) => i.itemId)).toEqual(['carnet', 'photo']);
    expect(JSON.stringify(tv)).not.toContain(CARNET_EXAMINE);
  });

  it("refuse de montrer l'objet d'un autre", () => {
    const g = game();
    expect(g.act('ITEM_SHOW', { playerId: 'p2', itemId: 'carnet' }).error.code).toBe('NOT_ALLOWED');
    expect(g.state.items.carnet.shown).toBe(false);
  });
});

describe('mort du détenteur (ADR-11)', () => {
  it("ses objets passent à un personnage vivant joué, prévenu en privé ; le mort ne peut plus s'en servir", () => {
    const g = game();
    g.log = [];
    const voteId = g.state.vote.voteId;
    g.ok('VOTE', { playerId: 'p1', voteId, choiceId: 'sacrifier' });
    g.ok('VOTE', { playerId: 'p2', voteId, choiceId: 'sacrifier' });
    g.until(PHASES.DEATH);
    expect(g.state.characters.a.alive).toBe(false);
    expect(g.state.items.carnet.holder).toBe('b');
    const inv = g.log.filter((m) => m.event === 'inventory:update');
    expect(inv.map((m) => m.to)).toEqual([{ playerId: 'p1' }, { playerId: 'p2' }]);
    expect(inv[0].payload.items).toEqual([]);
    expect(inv[1].payload.items.map((i) => i.id)).toEqual(['carnet']);
    expect(inv[1].payload.message).toBe("Tu récupères « Carnet du gardien », qu'avait Alice.");
    expect(g.act('ITEM_EXAMINE', { playerId: 'p1', itemId: 'carnet' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('ITEM_SHOW', { playerId: 'p2', itemId: 'carnet' }).error).toBeNull();
  });
});

describe('énigme à indices combinés', () => {
  it("à l'ouverture : indice lié à un objet non montré absent, indice « about » et objet déjà montré présents, indices privés aux détenteurs", () => {
    const g = toPuzzle(game(), 'fouiller');
    const open = g.log.filter((m) => m.event === 'puzzle:open').at(-1);
    expect(open.to).toBe('room');
    expect(open.payload.tvClues).toEqual([
      { text: 'Un cadenas à quatre chiffres.', image: null, item: null, about: null },
      { text: 'Alice a connu le gardien.', image: null, item: null, about: 'a' },
      { text: 'La photo date de l’hiver où tout a commencé.', image: null, item: 'photo', about: null }
    ]);
    expect(JSON.stringify(publicMessages(g.log))).not.toContain(CLE_TV_CLUE);
    const priv = g.log.filter((m) => m.event === 'puzzle:private');
    expect(priv).toEqual([
      { to: { playerId: 'p1' }, event: 'puzzle:private', payload: { puzzleId: g.state.puzzle.puzzleId, privateClues: [{ text: CARNET_PRIVATE_CLUE, image: null }] } },
      { to: { playerId: 'p2' }, event: 'puzzle:private', payload: { puzzleId: g.state.puzzle.puzzleId, privateClues: [{ text: CLE_PRIVATE_CLUE, image: null }] } }
    ]);
  });

  it("montrer l'objet fait apparaître son indice télé (puzzle:clue), conservé pour la reconnexion", () => {
    const g = toPuzzle(game(), 'fouiller');
    const r = g.ok('ITEM_SHOW', { playerId: 'p2', itemId: 'cle' });
    const clue = g.events('puzzle:clue', r);
    expect(clue).toEqual([
      { to: 'room', event: 'puzzle:clue', payload: { puzzleId: g.state.puzzle.puzzleId, clue: { text: CLE_TV_CLUE, image: null, item: 'cle', about: null } } }
    ]);
    // item:shown avant puzzle:clue.
    expect(r.messages.map((m) => m.event).slice(0, 2)).toEqual(['item:shown', 'puzzle:clue']);
    expect(g.sync({ role: 'tv' }).puzzle.tvClues.map((c) => c.text)).toContain(CLE_TV_CLUE);
    expect(g.sync({ role: 'player', playerId: 'p1' }).puzzle.tvClues.map((c) => c.text)).toContain(CLE_TV_CLUE);
    // Montrer une seconde fois réaffiche l'objet sans redonner l'indice.
    const again = g.ok('ITEM_SHOW', { playerId: 'p2', itemId: 'cle' });
    expect(g.events('item:shown', again)).toHaveLength(1);
    expect(g.events('puzzle:clue', again)).toHaveLength(0);
    expect(g.events('inventory:update', again)).toHaveLength(0);
  });

  it("n'importe quel téléphone répond ; la Menace monte à chaque erreur ; l'indice payant après 3 erreurs ; la première bonne réponse valide", () => {
    const g = toPuzzle(game(), 'fouiller');
    const z = g.state.puzzle.puzzleId;
    const menace0 = g.state.menace;
    for (let i = 1; i <= 3; i += 1) {
      const r = g.ok('ANSWER', { playerId: 'p1', puzzleId: z, answer: '7891' });
      expect(r.ack).toEqual({ correct: false });
      expect(g.events('puzzle:wrong', r)[0].payload).toMatchObject({ playerId: 'p1', errors: i });
      expect(g.events('menace:update', r)[0].payload).toMatchObject({ menace: menace0 + 10 * i, delta: 10, reason: 'wrong_answer' });
      expect(g.events('puzzle:hintAvailable', r)).toHaveLength(i === 3 ? 1 : 0);
      g.tick(2000);
    }
    expect(g.state.puzzle.hintAvailable).toBe(true);
    const hint = g.ok('HINT', { playerId: 'p2', puzzleId: z });
    expect(g.events('puzzle:hint', hint)[0].payload).toMatchObject({ text: 'Retournez le nombre de la clé.', menaceCost: 20, requestedBy: 'p2' });
    expect(g.state.menace).toBe(menace0 + 50);

    const ok = g.ok('ANSWER', { playerId: 'p2', puzzleId: z, answer: ANSWER });
    expect(ok.ack).toEqual({ correct: true });
    expect(g.events('puzzle:closed', ok)[0].payload).toEqual({ puzzleId: z, outcome: 'solved', solverPlayerId: 'p2' });
    // Une réponse arrivée après coup est périmée.
    g.tick(2000);
    expect(g.act('ANSWER', { playerId: 'p1', puzzleId: z, answer: ANSWER }).error.code).toBe('WRONG_PHASE');
    g.until(PHASES.ENDING);
    expect(g.state.flags.ouvert).toBe(true);
    expect(g.state.endingId).toBe('sauves');
  });

  it("sans détenteur joué, l'indice privé suit son repli (none) et l'indice télé de l'objet reste caché", () => {
    const g = toPuzzle(game(), 'attendre');
    expect(g.state.items.cle.holder).toBeNull();
    const priv = g.log.filter((m) => m.event === 'puzzle:private');
    expect(priv).toHaveLength(1);
    expect(priv[0].to).toEqual({ playerId: 'p1' });
    expect(JSON.stringify(g.log)).not.toContain(CLE_PRIVATE_CLUE);
    expect(JSON.stringify(g.log)).not.toContain(CLE_TV_CLUE);
  });

  it("l'indice « holderOf » suit l'objet hérité : le carnet d'Alice morte informe Bruno", () => {
    const g = toPuzzle(game(), 'sacrifier');
    const priv = g.log.filter((m) => m.event === 'puzzle:private');
    expect(priv).toHaveLength(1);
    expect(priv[0].to).toEqual({ playerId: 'p2' });
    expect(priv[0].payload.privateClues).toEqual([{ text: CARNET_PRIVATE_CLUE, image: null }]);
    expect(g.sync({ role: 'player', playerId: 'p2' }).puzzle.privateClues.map((c) => c.text)).toEqual([CARNET_PRIVATE_CLUE]);
    expect(g.sync({ role: 'player', playerId: 'p1' }).puzzle.privateClues).toEqual([]);
  });
});
