import { describe, it, expect } from 'vitest';
import { RULES } from '../src/index.js';
import { startedGame, testAdventure, PHASES } from './helpers.js';

/** Partie arrivée à l'énigme (vote « y » : Menace +60, puis l'énigme). */
function atPuzzle(opts = {}) {
  const g = startedGame(opts);
  g.until(PHASES.VOTE);
  for (const p of g.state.players) g.ok('VOTE', { playerId: p.id, voteId: g.state.vote.voteId, choiceId: 'y' });
  g.until(PHASES.PUZZLE);
  return g;
}

function answer(g, playerId, text) {
  const r = g.act('ANSWER', { playerId, puzzleId: g.state.puzzle.puzzleId, answer: text });
  g.tick(RULES.ANSWER_COOLDOWN_MS);
  return r;
}

describe('énigmes', () => {
  it("ouvre l'énigme sans jamais transmettre la réponse", () => {
    const g = atPuzzle();
    const all = JSON.stringify(g.log);
    expect(all).not.toContain('1987');
    expect(JSON.stringify(g.state.puzzle)).not.toContain('1987');
    const open = g.log.find((m) => m.event === 'puzzle:open');
    expect(open.to).toBe('room');
    expect(open.payload).toMatchObject({ title: 'Cadenas', answerType: 'code', answerLength: 4, durationMs: 60_000, hint: null });
  });

  it('les indices privés ne vont qu’au téléphone concerné ; repli sur la télé', () => {
    const g = atPuzzle({ players: 2 }); // a et b joués ; d non joué (repli tv)
    const priv = g.log.filter((m) => m.event === 'puzzle:private');
    expect(priv).toHaveLength(1);
    expect(priv[0].to).toEqual({ playerId: 'p1' });
    expect(priv[0].payload.privateClues).toEqual([{ text: 'Privé A : 19..', image: null }]);
    expect(g.sync({ role: 'tv' }).puzzle.tvClues.map((c) => c.text)).toEqual(['Indice télé', 'Privé D : ..87']);
    expect(JSON.stringify(g.sync({ role: 'tv' }))).not.toContain('Privé A');
    expect(JSON.stringify(g.sync({ role: 'player', playerId: 'p2' }))).not.toContain('Privé A');
    expect(g.sync({ role: 'player', playerId: 'p1' }).puzzle.privateClues).toHaveLength(1);
  });

  it('repli « randomPlayer » : indice confié à un joueur vivant', () => {
    const g = atPuzzle({ players: 2, characters: ['b', 'c'] });
    const priv = g.log.filter((m) => m.event === 'puzzle:private');
    expect(priv).toHaveLength(1);
    expect(['p1', 'p2']).toContain(priv[0].to.playerId);
    expect(priv[0].payload.privateClues[0].text).toBe('Privé A : 19..');
  });

  it('chaque mauvaise réponse augmente la Menace et le compteur d’erreurs', () => {
    const g = atPuzzle();
    const before = g.state.menace;
    const r = answer(g, 'p2', '0000');
    expect(r.ack).toEqual({ correct: false });
    expect(r.messages.map((m) => m.event)).toEqual(['puzzle:wrong', 'menace:update']);
    expect(g.state.puzzle.errors).toBe(1);
    expect(g.state.menace).toBe(before + 10);
    expect(g.events('menace:update', r)[0].payload).toEqual({ menace: before + 10, delta: 10, reason: 'wrong_answer' });
  });

  it('la première bonne réponse valide, depuis n’importe quel téléphone', () => {
    const g = atPuzzle();
    const r = answer(g, 'p2', ' 1 9 8 7 ');
    expect(r.ack).toEqual({ correct: true });
    expect(g.events('puzzle:closed', r)[0].payload).toEqual({ puzzleId: 'z1', outcome: 'solved', solverPlayerId: 'p2' });
    expect(g.state.phase).toBe(PHASES.NARRATION);
    expect(g.act('ANSWER', { playerId: 'p1', puzzleId: 'z1', answer: '1987' }).error.code).toBe('WRONG_PHASE');
    g.until(PHASES.ENDING);
    expect(g.state.endingId).toBe('victoire');
  });

  it('propose un indice après 3 erreurs, contre une hausse de Menace', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[1].effects = [{ menace: 0 }];
    adv.scenes.vote1.choices[1].next = 'enigme';
    const g = atPuzzle({ adventures: [adv] });
    const puzzleId = g.state.puzzle.puzzleId;
    expect(g.act('HINT', { playerId: 'p1', puzzleId }).error.code).toBe('HINT_UNAVAILABLE');
    answer(g, 'p1', '1111');
    answer(g, 'p2', '2222');
    expect(g.state.puzzle.hintAvailable).toBe(false);
    const third = answer(g, 'p1', '3333');
    expect(g.events('puzzle:hintAvailable', third)[0].payload).toEqual({ puzzleId, menaceCost: 20 });
    expect(g.state.menace).toBe(30);
    const r = g.ok('HINT', { playerId: 'p2', puzzleId });
    expect(g.events('puzzle:hint', r)[0].payload).toEqual({ puzzleId, text: "Assemblez l'année.", menaceCost: 20, requestedBy: 'p2' });
    expect(g.state.menace).toBe(50);
    expect(g.events('menace:update', r)[0].payload.reason).toBe('hint');
    expect(g.sync({ role: 'tv' }).puzzle.hint).toBe("Assemblez l'année.");
    expect(g.act('HINT', { playerId: 'p1', puzzleId }).error.code).toBe('HINT_UNAVAILABLE');
  });

  it("l'indice n'est jamais divulgué avant d'être pris", () => {
    const g = atPuzzle();
    expect(JSON.stringify(g.log)).not.toContain('Assemblez');
    expect(JSON.stringify(g.sync({ role: 'tv' }))).not.toContain('Assemblez');
  });

  it('limite chaque joueur à une réponse toutes les 2 secondes', () => {
    const g = atPuzzle();
    const puzzleId = g.state.puzzle.puzzleId;
    g.ok('ANSWER', { playerId: 'p1', puzzleId, answer: '1111' });
    expect(g.act('ANSWER', { playerId: 'p1', puzzleId, answer: '1987' }).error.code).toBe('RATE_LIMITED');
    expect(g.act('ANSWER', { playerId: 'p2', puzzleId, answer: '2222' }).error).toBeNull();
  });

  it('refuse une réponse vide ou une énigme périmée', () => {
    const g = atPuzzle();
    expect(g.act('ANSWER', { playerId: 'p1', puzzleId: g.state.puzzle.puzzleId, answer: '  ' }).error.code).toBe('BAD_REQUEST');
    expect(g.act('ANSWER', { playerId: 'p1', puzzleId: 'z0', answer: '1987' }).error.code).toBe('STALE');
  });

  it('délai écoulé : la conséquence prévue s’applique (le tueur frappe)', () => {
    const g = atPuzzle({ players: 2 });
    const r = g.timeout();
    expect(g.events('puzzle:closed', r)[0].payload).toMatchObject({ outcome: 'timeout', solverPlayerId: null });
    expect(g.state.phase).toBe(PHASES.DEATH);
    g.until(PHASES.ENDING);
    expect(g.log.filter((m) => m.event === 'death:announce')).toHaveLength(4);
    expect(g.state.endingId).toBe('massacre');
  });

  it('un joueur mort peut encore taper la réponse', () => {
    const adv = testAdventure();
    adv.scenes.enigme.onEnter = [{ kill: 'b' }];
    const g = atPuzzle({ adventures: [adv] });
    expect(g.act('ANSWER', { playerId: 'p2', puzzleId: g.state.puzzle.puzzleId, answer: '1987' }).ack).toEqual({ correct: true });
  });
});
