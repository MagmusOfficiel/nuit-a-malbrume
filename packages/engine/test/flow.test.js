import { describe, it, expect } from 'vitest';
import { applyAction, PACING, lineDurationMs } from '../src/index.js';
import { makeGame, startedGame, scriptedRandom, testAdventure, PHASES } from './helpers.js';

function everyoneVotes(g, choiceId) {
  for (const p of g.state.players) {
    if (g.state.phase !== PHASES.VOTE) break;
    const r = g.act('VOTE', { playerId: p.id, voteId: g.state.vote.voteId, choiceId });
    if (r.error && r.error.code !== 'NOT_ALLOWED') throw new Error(r.error.code);
  }
}

describe('avancement des scènes et drapeaux', () => {
  it('déroule la narration ligne par ligne, en sautant les lignes dont la condition est fausse', () => {
    const g = startedGame();
    expect(g.state.phase).toBe(PHASES.NARRATION);
    expect(g.state.scene).toMatchObject({ sceneId: 'intro', type: 'narration', title: 'Intro' });
    expect(g.state.line).toMatchObject({ index: 0, total: 2, text: 'Ligne 1', durationMs: lineDurationMs('Ligne 1') });
    expect(g.state.timer.durationMs).toBe(lineDurationMs('Ligne 1'));
    g.timeout();
    expect(g.state.line).toMatchObject({ index: 1, total: 2, text: 'Ligne 2', speaker: 'a' });
    g.timeout();
    expect(g.state.phase).toBe(PHASES.VOTE);
    expect(g.state.sceneId).toBe('vote1');
  });

  it('les effets du choix gagnant posent les drapeaux et compteurs', () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    expect(g.state.flags).toEqual({ f1: false, proche: false, porte: false });
    expect(g.state.counters).toEqual({ n: 0 });
    everyoneVotes(g, 'x');
    expect(g.state.flags.f1).toBe(false); // effets appliqués après la révélation
    g.timeout();
    expect(g.state.flags.f1).toBe(true);
    expect(g.state.sceneId).toBe('vote_solo');
  });

  it('un minuteur périmé est refusé', () => {
    const g = startedGame();
    const old = g.state.timer.id;
    g.timeout();
    expect(g.act('TIMEOUT', { timerId: old }).error.code).toBe('STALE');
  });
});

describe('secrets', () => {
  it('un secret ne part que sur le téléphone de son destinataire', () => {
    const g = startedGame({ players: 3 }); // c est joué par p3
    const reveal = g.log.filter((m) => m.event === 'secret:reveal');
    expect(reveal).toHaveLength(1);
    expect(reveal[0].to).toEqual({ playerId: 'p3' });
    expect(reveal[0].payload).toEqual({ secretId: 's1', text: 'Secret pour C' });
    const broadcast = g.log.filter((m) => m.to === 'room' || m.to === 'tv');
    expect(JSON.stringify(broadcast)).not.toContain('Secret pour C');
    expect(g.sync({ role: 'player', playerId: 'p3' }).secrets).toEqual([{ secretId: 's1', text: 'Secret pour C' }]);
    expect(JSON.stringify(g.sync({ role: 'player', playerId: 'p1' }))).not.toContain('Secret pour C');
    expect(JSON.stringify(g.sync({ role: 'tv' }))).not.toContain('Secret pour C');
  });

  it('destinataire non joué : repli sur la télé', () => {
    const g = startedGame({ players: 2 });
    expect(g.log.filter((m) => m.event === 'secret:reveal')).toHaveLength(0);
    const pub = g.log.find((m) => m.event === 'secret:public');
    expect(pub.to).toBe('tv');
    expect(g.sync({ role: 'tv' }).publicSecrets).toEqual([{ secretId: 's1', text: 'Secret pour C' }]);
    expect(g.sync({ role: 'player', playerId: 'p1' }).publicSecrets).toBeNull();
  });
});

describe('morts et personnages sans joueur', () => {
  it('un personnage sans joueur peut mourir ; le tuer deux fois est sans effet', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: 'd', text: 'Dan disparaît.' }, { kill: 'd' }];
    const g = startedGame({ adventures: [adv] });
    expect(g.state.phase).toBe(PHASES.DEATH);
    expect(g.state.death).toMatchObject({
      characterId: 'd',
      playerId: null,
      name: 'Dan',
      text: 'Dan disparaît.',
      survivors: 3,
      durationMs: PACING.DEATH_MS
    });
    expect(g.state.characters.d.alive).toBe(false);
    expect(g.state.deaths).toEqual([{ characterId: 'd', playerId: null, sceneId: 'intro' }]);
    g.until(PHASES.VOTE);
    expect(g.log.filter((m) => m.event === 'death:announce')).toHaveLength(1);
    expect(g.sync({ role: 'tv' }).room.players.every((p) => p.alive)).toBe(true);
  });

  it('la mort d’un personnage joué fait du joueur un spectateur', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: 'b', text: 'Bruno tombe.' }];
    const g = startedGame({ adventures: [adv] });
    expect(g.state.death).toMatchObject({ characterId: 'b', playerId: 'p2' });
    const toP2 = g.events('player:state').filter((m) => m.to.playerId === 'p2');
    expect(toP2[toP2.length - 1].payload.alive).toBe(false);
    expect(g.sync({ role: 'tv' }).room.players.find((p) => p.id === 'p2').alive).toBe(false);
    g.until(PHASES.VOTE);
    expect(g.sync({ role: 'tv' }).vote.voters).toEqual(['p1']);
    expect(g.act('VOTE', { playerId: 'p2', voteId: g.state.vote.voteId, choiceId: 'x' }).error.code).toBe('NOT_ALLOWED');
    g.ok('VOTE', { playerId: 'p1', voteId: g.state.vote.voteId, choiceId: 'x' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
  });

  it('plus aucun joueur vivant : la partie va à la fin, même si des personnages de l’histoire survivent', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: 'a' }, { kill: 'b' }];
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.ENDING);
    expect(g.log.filter((m) => m.event === 'death:announce')).toHaveLength(2);
    expect(g.log.filter((m) => m.event === 'vote:open')).toHaveLength(0);
    // 2 survivants (c et d, sans joueur) : ni « massacre » ni « victoire » (pas de drapeau porte).
    expect(g.state.endingId).toBe('defaut');
    expect(g.state.ending.characters).toEqual([
      { characterId: 'a', playerId: 'p1', alive: false },
      { characterId: 'b', playerId: 'p2', alive: false },
      { characterId: 'c', playerId: null, alive: true },
      { characterId: 'd', playerId: null, alive: true }
    ]);
  });
});

describe('fins', () => {
  it('une suite peut désigner une fin explicite', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[0].next = { ending: 'victoire' };
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'x');
    const r = g.timeout();
    expect(g.state.phase).toBe(PHASES.ENDING);
    expect(g.state.endingId).toBe('victoire');
    expect(g.state.timer).toBeNull();
    const show = g.events('ending:show', r)[0];
    expect(show.to).toBe('room');
    expect(show.payload).toMatchObject({
      endingId: 'victoire',
      title: 'Victoire',
      lines: [{ speaker: null, text: 'Bravo.', mood: null }]
    });
    expect(g.sync({ role: 'tv' }).ending.endingId).toBe('victoire');
  });

  it('les lignes de fin conditionnelles sont filtrées', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[0].next = { ending: 'defaut' };
    adv.endings[2].lines.push({ text: 'Avec f1.', condition: { flag: 'f1' } }, { text: 'Sans porte.', condition: { flag: 'porte', is: false } });
    adv.endings[2].lines.push({ text: 'Avec porte.', condition: { flag: 'porte' } });
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'x');
    g.timeout();
    expect(g.state.ending.lines.map((l) => l.text)).toEqual(['Fin.', 'Avec f1.', 'Sans porte.']);
  });

  it('une fin automatique tient compte des survivants', () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'y');
    g.until(PHASES.PUZZLE);
    g.ok('ANSWER', { playerId: 'p1', puzzleId: g.state.puzzle.puzzleId, answer: '1987' });
    g.until(PHASES.ENDING);
    expect(g.state.flags.porte).toBe(true);
    expect(g.state.endingId).toBe('victoire');
  });

  it("l'hôte relance une partie : même salle, mêmes joueurs, tout est remis à zéro", () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[0].next = { ending: 'victoire' };
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.VOTE);
    everyoneVotes(g, 'x');
    g.timeout();
    expect(g.act('RESTART', { playerId: 'p2' }).error.code).toBe('NOT_HOST');
    g.ok('RESTART', { playerId: 'p1' });
    expect(g.state.phase).toBe(PHASES.LOBBY);
    expect(g.state.players.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(g.state.players.every((p) => p.characterId === null)).toBe(true);
    expect(g.state).toMatchObject({ adventureId: null, endingId: null, menace: 0, flags: {}, vote: null });
    g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
  });
});

describe('pause et narration passée', () => {
  it('la pause gèle le minuteur du vote et refuse les votes', () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    const oldTimer = g.state.timer.id;
    g.tick(20_000);
    expect(g.act('PAUSE', { playerId: 'p2' }).error.code).toBe('NOT_HOST');
    const r = g.ok('PAUSE', { playerId: 'p1' });
    expect(g.events('game:paused', r)[0].payload).toEqual({ resumePhase: 'vote', remainingMs: 100_000, byPlayerId: 'p1' });
    expect(g.state.phase).toBe(PHASES.PAUSED);
    expect(g.state.timer).toBeNull();
    expect(g.act('VOTE', { playerId: 'p1', voteId: g.state.vote.voteId, choiceId: 'x' }).error.code).toBe('WRONG_PHASE');
    expect(g.act('PAUSE', { playerId: 'p1' }).error.code).toBe('WRONG_PHASE');
    const sync = g.sync({ role: 'tv' });
    expect(sync.pause).toEqual({ resumePhase: 'vote', remainingMs: 100_000, byPlayerId: 'p1' });
    expect(sync.vote.remainingMs).toBe(100_000);

    g.tick(600_000);
    const resumed = g.ok('RESUME', { playerId: 'p1' });
    expect(g.events('game:resumed', resumed)[0].payload).toEqual({ phase: 'vote', remainingMs: 100_000 });
    expect(g.state.phase).toBe(PHASES.VOTE);
    expect(g.state.timerDeadline).toBe(g.now + 100_000);
    expect(g.act('TIMEOUT', { timerId: oldTimer }).error.code).toBe('STALE');
    g.timeout();
    expect(g.state.phase).toBe(PHASES.REVEAL);
  });

  it('reprise d’une narration : la ligne interrompue est réémise', () => {
    const g = startedGame();
    g.ok('PAUSE', { playerId: 'p1' });
    expect(g.state.pause.remainingMs).toBeNull();
    const r = g.ok('RESUME', { playerId: 'p1' });
    expect(g.events('narration:line', r)[0].payload.text).toBe('Ligne 1');
    expect(g.state.timer.durationMs).toBe(lineDurationMs('Ligne 1'));
  });

  it("seul l'hôte passe une narration, et seulement l'étape en cours", () => {
    const g = startedGame();
    expect(g.act('SKIP', { playerId: 'p2' }).error.code).toBe('NOT_HOST');
    expect(g.act('SKIP', { playerId: 'p1', stepId: 9999 }).error.code).toBe('STALE');
    g.ok('SKIP', { playerId: 'p1', stepId: g.state.stepId });
    expect(g.state.phase).toBe(PHASES.VOTE);
    expect(g.act('SKIP', { playerId: 'p1' }).error.code).toBe('WRONG_PHASE');
    everyoneVotes(g, 'x');
    expect(g.state.phase).toBe(PHASES.REVEAL);
    g.ok('SKIP', { playerId: 'p1' });
    expect(g.state.sceneId).toBe('vote_solo');
  });
});

describe('vues filtrées et reconnexion', () => {
  it('l’instantané d’un joueur contient tout ce qu’il lui faut, et rien de plus', () => {
    const g = startedGame({ players: 3 });
    g.until(PHASES.VOTE);
    const p1 = g.sync({ role: 'player', playerId: 'p1' });
    expect(p1.role).toBe('player');
    expect(p1.you).toMatchObject({ playerId: 'p1', characterId: 'a', alive: true, isHost: true });
    expect(p1.room.code).toBe('KFTR');
    expect(p1.scene.sceneId).toBe('vote1');
    expect(p1.vote.choices.map((c) => c.id)).toEqual(['x', 'y', 'z']);
    expect(p1.adventure).not.toHaveProperty('scenes');
    const p2 = g.sync({ role: 'player', playerId: 'p2' });
    expect(JSON.stringify(p2)).not.toContain('Z réservé');
    const tv = g.sync({ role: 'tv' });
    expect(tv.you).toBeNull();
    expect(tv.secrets).toBeNull();
    expect(tv.vote).not.toHaveProperty('choices');
    expect(JSON.stringify(tv)).not.toContain('Secret pour C');
  });
});

describe('pureté du moteur', () => {
  it("applyAction ne modifie jamais l'état reçu", () => {
    const g = startedGame();
    g.until(PHASES.VOTE);
    const before = structuredClone(g.state);
    const r = applyAction(g.state, { type: 'VOTE', now: g.now, playerId: 'p1', voteId: g.state.vote.voteId, choiceId: 'x' }, g.env());
    expect(r.error).toBeNull();
    expect(g.state).toEqual(before);
    expect(r.state).not.toBe(g.state);
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
  });

  it('même aléa, même partie (aléa injecté)', () => {
    function draw() {
      const g = makeGame({ random: scriptedRandom([0.1, 0.7, 0.3, 0.9, 0.5]) });
      for (let i = 1; i <= 3; i += 1) g.ok('PLAYER_JOIN', { playerId: `p${i}`, name: `J${i}` });
      g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
      g.ok('SELECT_ADVENTURE', { playerId: 'p1', adventureId: 'test-chalet' });
      g.ok('SET_ASSIGN_MODE', { playerId: 'p1', mode: 'random' });
      g.ok('START', { playerId: 'p1' });
      return g.state.players.map((p) => p.characterId);
    }
    expect(draw()).toEqual(draw());
  });
});
