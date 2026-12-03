import { describe, it, expect } from 'vitest';
import { RULES } from '../src/index.js';
import { startedGame, testAdventure, PHASES } from './helpers.js';

/** Fait voter tous les joueurs vivants pour le même choix. */
function everyoneVotes(g, choiceId) {
  for (const p of g.state.players) {
    if (g.state.phase !== PHASES.VOTE) break;
    g.ok('VOTE', { playerId: p.id, voteId: g.state.vote.voteId, choiceId });
  }
}

function answer(g, playerId, text) {
  const r = g.act('ANSWER', { playerId, puzzleId: g.state.puzzle.puzzleId, answer: text });
  g.tick(RULES.ANSWER_COOLDOWN_MS);
  return r;
}

describe('jauge de Menace', () => {
  it('démarre à la valeur initiale de l’aventure (0 par défaut)', () => {
    const g = startedGame();
    expect(g.state.menace).toBe(0);
    expect(g.sync({ role: 'tv' }).room.menace).toBe(0);
  });

  it('un effet fait monter la Menace et la télé en est informée', () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    const r = g.timeout(); // fin de la révélation : effets du choix « y » (+60)
    expect(g.state.menace).toBe(60);
    const update = g.events('menace:update', r)[0];
    expect(update.to).toBe('room');
    expect(update.payload).toEqual({ menace: 60, delta: 60, reason: 'effect' });
  });

  it('un palier franchi joue une seule fois, au changement de scène suivant', () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    expect(g.state.flags.proche).toBe(false);
    everyoneVotes(g, 'y');
    g.timeout();
    // Entrée dans « enigme » : effets du palier, puis ses lignes en tête de la narration.
    expect(g.state.sceneId).toBe('enigme');
    expect(g.state.flags.proche).toBe(true);
    expect(g.state.line.text).toBe('Palier 50 franchi.');
    expect(g.state.firedThresholds).toEqual([0]);
    expect(g.state.pendingThresholds).toEqual([]);
    g.until(PHASES.PUZZLE);
    answer(g, 'p1', '0000');
    expect(g.state.menace).toBe(70);
    // Toujours au-dessus du palier : il n'est pas reprogrammé.
    expect(g.state.pendingThresholds).toEqual([]);
    expect(g.state.firedThresholds).toEqual([0]);
  });

  it('une Menace initiale au-dessus d’un palier le joue dès la première scène', () => {
    const adv = testAdventure();
    adv.menace.initial = 70;
    const g = startedGame({ adventures: [adv] });
    expect(g.state.menace).toBe(70);
    expect(g.state.flags.proche).toBe(true);
    expect(g.state.line.text).toBe('Palier 50 franchi.');
    g.timeout();
    expect(g.state.line.text).toBe('Ligne 1');
  });

  it('est plafonnée à 100', () => {
    const adv = testAdventure();
    adv.menace.initial = 70;
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    const r = g.timeout();
    expect(g.state.menace).toBe(RULES.MENACE_MAX);
    expect(g.events('menace:update', r)[0].payload).toEqual({ menace: 100, delta: 30, reason: 'effect' });
  });

  it('ne descend jamais sous 0', () => {
    const adv = testAdventure();
    adv.menace.initial = 20;
    adv.scenes.vote1.choices[0].effects = [{ setFlag: 'f1' }, { menace: -50 }];
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'x');
    const r = g.timeout();
    expect(g.state.menace).toBe(RULES.MENACE_MIN);
    expect(g.events('menace:update', r)[0].payload).toEqual({ menace: 0, delta: -20, reason: 'effect' });
    expect(g.state.flags.f1).toBe(true);
  });

  it('setMenace fixe la valeur ; sous le palier, rien ne se déclenche', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[0].effects = [{ setMenace: 45 }];
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'x');
    g.timeout();
    expect(g.state.menace).toBe(45);
    expect(g.state.pendingThresholds).toEqual([]);
    expect(g.state.firedThresholds).toEqual([]);
    expect(g.state.flags.proche).toBe(false);
  });

  it('la suite d’un choix peut dépendre de la Menace (évaluée après les effets)', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[1].effects = [{ menace: 10 }];
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    g.timeout();
    expect(g.state.menace).toBe(10);
    expect(g.state.sceneId).toBe('vote_solo');
  });

  it('les mauvaises réponses suivent la valeur de l’énigme et restent plafonnées', () => {
    const adv = testAdventure();
    adv.scenes.enigme.puzzle.wrongAnswerMenace = 25;
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    g.until(PHASES.PUZZLE);
    expect(g.state.menace).toBe(60);
    answer(g, 'p1', '1111');
    expect(g.state.menace).toBe(85);
    const r = answer(g, 'p2', '2222');
    expect(g.state.menace).toBe(100);
    expect(g.events('menace:update', r)[0].payload).toEqual({ menace: 100, delta: 15, reason: 'wrong_answer' });
    const r2 = answer(g, 'p1', '3333');
    expect(g.state.menace).toBe(100);
    expect(g.events('menace:update', r2)[0].payload.delta).toBe(0);
  });

  it('le prix de l’indice propre à l’énigme l’emporte sur celui de l’aventure', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[1].effects = [{ menace: 0 }];
    adv.scenes.vote1.choices[1].next = 'enigme';
    adv.scenes.enigme.puzzle.hint.menaceCost = 5;
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    g.until(PHASES.PUZZLE);
    answer(g, 'p1', '1111');
    answer(g, 'p2', '2222');
    answer(g, 'p1', '3333');
    expect(g.state.menace).toBe(30);
    g.ok('HINT', { playerId: 'p1', puzzleId: g.state.puzzle.puzzleId });
    expect(g.state.menace).toBe(35);
  });
});
