import { describe, it, expect } from 'vitest';
import { RULES, PACING } from '../src/index.js';
import { startedGame, scriptedRandom, testAdventure, PHASES } from './helpers.js';

/** Partie arrivée au premier vote (vote1 : x, y, z réservé à « a »). */
function atVote(opts = {}) {
  const g = startedGame(opts);
  g.until(PHASES.VOTE);
  return g;
}

function vote(g, playerId, choiceId) {
  return g.act('VOTE', { playerId, voteId: g.state.vote.voteId, choiceId });
}

describe('votes', () => {
  it('ouvre le vote avec 2 minutes par défaut et une échéance côté serveur', () => {
    const g = atVote();
    expect(g.state.vote.durationMs).toBe(RULES.VOTE_SECONDS * 1000);
    expect(g.state.timer.durationMs).toBe(120_000);
    g.tick(36_000);
    expect(g.sync({ role: 'tv' }).vote.remainingMs).toBe(84_000);
  });

  it('utilise le minuteur propre à la scène (30 s)', () => {
    const g = atVote();
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    g.until(PHASES.VOTE);
    expect(g.state.vote.prompt).toBe('Bruno décide');
    expect(g.state.timer.durationMs).toBe(30_000);
  });

  it('la télé ne reçoit jamais les choix ; chaque téléphone reçoit les siens', () => {
    const g = startedGame({ players: 3 });
    g.until(PHASES.VOTE);
    const opens = g.log.filter((m) => m.event === 'vote:open');
    const tv = opens.find((m) => m.to === 'tv');
    expect(tv.payload).not.toHaveProperty('choices');
    expect(JSON.stringify(tv.payload)).not.toContain('Z réservé');
    const p1 = opens.find((m) => m.to.playerId === 'p1').payload;
    const p2 = opens.find((m) => m.to.playerId === 'p2').payload;
    expect(p1.choices.map((c) => c.id)).toEqual(['x', 'y', 'z']);
    expect(p1.choices.find((c) => c.id === 'z').reserved).toBe(true);
    expect(p2.choices.map((c) => c.id)).toEqual(['x', 'y']);
    // Le choix conditionnel « w » (drapeau f1 faux) n'est proposé à personne.
    expect(JSON.stringify(opens)).not.toContain('W conditionnel');
  });

  it('permet de changer son vote tant que le vote est ouvert', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p2', 'x');
    vote(g, 'p2', 'y');
    expect(g.state.vote.ballots.p2).toBe('y');
    expect(g.state.phase).toBe(PHASES.VOTE);
  });

  it('la progression dit qui a voté, jamais pour quoi', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p2', 'x');
    const progress = g.events('vote:progress')[0];
    expect(progress.to).toBe('room');
    expect(progress.payload).toEqual({ voteId: g.state.vote.voteId, voters: ['p1', 'p2', 'p3'], votedPlayerIds: ['p2'] });
    expect(g.sync({ role: 'tv' }).vote).not.toHaveProperty('yourChoiceId');
    expect(g.sync({ role: 'player', playerId: 'p2' }).vote.yourChoiceId).toBe('x');
    expect(g.sync({ role: 'player', playerId: 'p3' }).vote.yourChoiceId).toBeNull();
  });

  it('clôt immédiatement quand tous les vivants ont voté, et la majorité l’emporte', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p1', 'y');
    vote(g, 'p2', 'x');
    expect(g.state.phase).toBe(PHASES.VOTE);
    const r = vote(g, 'p3', 'x');
    expect(g.events('vote:closed', r)[0].payload.reason).toBe('all_voted');
    expect(g.state.phase).toBe(PHASES.REVEAL);
    const result = g.events('vote:result', r)[0].payload;
    expect(result).toMatchObject({ winnerChoiceId: 'x', method: 'majority', tiebreak: null, durationMs: PACING.REVEAL_MS });
    expect(result.tally).toEqual([
      { choiceId: 'x', label: 'X', count: 2, playerIds: ['p2', 'p3'] },
      { choiceId: 'y', label: 'Y', count: 1, playerIds: ['p1'] }
    ]);
    // Ordre : vote:closed, room:state, vote:result.
    expect(r.messages.map((m) => m.event).slice(1, 4)).toEqual(['vote:closed', 'room:state', 'vote:result']);
  });

  it('à la fin du minuteur, le plus voté l’emporte même si tous n’ont pas voté', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    const r = g.timeout();
    expect(g.events('vote:closed', r)[0].payload.reason).toBe('timeout');
    expect(g.state.voteResult.winnerChoiceId).toBe('x');
  });

  it('égalité : tirage au hasard parmi les seuls ex æquo (pièce à 2)', () => {
    const random = scriptedRandom();
    const g = atVote({ players: 2, random });
    random.push(0.99);
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'y');
    expect(g.state.voteResult).toMatchObject({
      method: 'tie',
      winnerChoiceId: 'y',
      tiebreak: { animation: 'coin', among: ['x', 'y'] },
      durationMs: PACING.REVEAL_TIEBREAK_MS
    });
  });

  it('égalité à trois : roulette', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices.push({ id: 'v', label: 'V', next: 'vote_solo' });
    const random = scriptedRandom();
    const g = atVote({ players: 3, characters: ['b', 'c', 'd'], adventures: [adv], random });
    random.push(0.5);
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'y');
    vote(g, 'p3', 'v');
    expect(g.state.voteResult.method).toBe('tie');
    expect(g.state.voteResult.tiebreak).toEqual({ animation: 'roulette', among: ['x', 'y', 'v'] });
    expect(g.state.voteResult.winnerChoiceId).toBe('y');
  });

  it('personne n’a voté : tirage parmi tous les choix ouverts', () => {
    const random = scriptedRandom();
    const g = atVote({ players: 2, characters: ['b', 'c'], random });
    random.push(0.75);
    g.timeout();
    expect(g.state.voteResult.method).toBe('no_vote');
    expect(g.state.voteResult.tiebreak.among).toEqual(['x', 'y']);
    expect(g.state.voteResult.winnerChoiceId).toBe('y');
  });

  it('choix réservé : seul son joueur peut le prendre, et il décide seul', () => {
    const g = atVote({ players: 3 });
    expect(vote(g, 'p2', 'z').error.code).toBe('NOT_ALLOWED');
    vote(g, 'p2', 'x');
    vote(g, 'p3', 'x');
    vote(g, 'p1', 'z');
    expect(g.state.voteResult).toMatchObject({ method: 'reserved', winnerChoiceId: 'z' });
    expect(g.state.voteResult.tally.find((t) => t.choiceId === 'z').playerIds).toEqual(['p1']);
    g.until(PHASES.VOTE);
    expect(g.state.counters.n).toBe(1);
  });

  it('un choix réservé non choisi ne figure pas au dépouillement', () => {
    const g = atVote({ players: 2 });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    expect(g.state.voteResult.tally.map((t) => t.choiceId)).toEqual(['x', 'y']);
  });

  it('un choix réservé à un personnage non joué n’est pas proposé', () => {
    const g = atVote({ players: 2, characters: ['b', 'c'] });
    expect(g.state.vote.choices.map((c) => c.id)).toEqual(['x', 'y']);
  });

  it('refuse un vote périmé ou un choix inconnu', () => {
    const g = atVote();
    expect(g.act('VOTE', { playerId: 'p1', voteId: 'v999', choiceId: 'x' }).error.code).toBe('STALE');
    expect(vote(g, 'p1', 'inconnu').error.code).toBe('NOT_ALLOWED');
  });

  it("un joueur absent depuis le délai de grâce n'est plus attendu", () => {
    const g = atVote({ players: 3 });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    g.ok('PLAYER_CONNECTION', { playerId: 'p3', connected: false });
    expect(g.state.phase).toBe(PHASES.VOTE);
    g.ok('PLAYER_AWAY', { playerId: 'p3' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.events('vote:closed')[0].payload.reason).toBe('all_voted');
  });

  it('les votes d’un joueur déconnecté restent comptés', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p3', 'y');
    g.ok('PLAYER_CONNECTION', { playerId: 'p3', connected: false });
    g.ok('PLAYER_AWAY', { playerId: 'p3' });
    vote(g, 'p1', 'y');
    vote(g, 'p2', 'x');
    expect(g.state.voteResult).toMatchObject({ method: 'majority', winnerChoiceId: 'y' });
  });

  describe('décision solitaire', () => {
    function atSolo(opts) {
      const g = atVote(opts);
      vote(g, 'p1', 'x');
      vote(g, 'p2', 'x');
      g.until(PHASES.VOTE);
      return g;
    }

    it('seul le joueur concerné reçoit les choix et décide', () => {
      const g = atSolo({ players: 2 });
      expect(g.state.vote.solo).toEqual({ playerId: 'p2', characterId: 'b' });
      const p1 = g.sync({ role: 'player', playerId: 'p1' }).vote;
      expect(p1.canVote).toBe(false);
      expect(p1.choices).toEqual([]);
      expect(vote(g, 'p1', 's2').error.code).toBe('NOT_ALLOWED');
      vote(g, 'p2', 's1');
      expect(g.state.voteResult).toMatchObject({ winnerChoiceId: 's1', method: 'majority' });
      // « @decider » : Bruno meurt.
      g.until(PHASES.DEATH);
      expect(g.state.death).toMatchObject({ characterId: 'b', playerId: 'p2', text: 'Bruno tombe.' });
    });

    it('personnage décideur non joué : repli « random » sans vote', () => {
      const random = scriptedRandom();
      const g = atVote({ players: 2, characters: ['a', 'c'], random });
      vote(g, 'p1', 'x');
      random.push(0.9);
      vote(g, 'p2', 'x');
      const r = g.timeout(); // fin de la révélation de vote1 : vote_solo est traversé sans vote
      expect(g.state.phase).toBe(PHASES.REVEAL);
      expect(g.events('vote:closed', r)[0].payload.reason).toBe('story');
      expect(g.state.voteResult).toMatchObject({ method: 'story', winnerChoiceId: 's2', tiebreak: { animation: 'roulette' } });
    });

    it('repli « group » : tout le monde vote ; repli imposé : choix fixé', () => {
      const adv = testAdventure();
      adv.scenes.vote_solo.soloFallback = 'group';
      const g = atVote({ players: 2, characters: ['a', 'c'], adventures: [adv] });
      vote(g, 'p1', 'x');
      vote(g, 'p2', 'x');
      g.until(PHASES.VOTE);
      expect(g.state.vote.solo).toBeNull();
      expect(g.sync({ role: 'player', playerId: 'p1' }).vote.canVote).toBe(true);

      const adv2 = testAdventure();
      adv2.scenes.vote_solo.soloFallback = 's2';
      const g2 = atVote({ players: 2, characters: ['a', 'c'], adventures: [adv2] });
      vote(g2, 'p1', 'x');
      vote(g2, 'p2', 'x');
      g2.timeout();
      expect(g2.state.voteResult).toMatchObject({ method: 'story', winnerChoiceId: 's2', tiebreak: null });
    });
  });

  it('un joueur mort ne vote plus et n’est plus attendu', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: 'c' }];
    const g = startedGame({ players: 3, adventures: [adv] });
    g.until(PHASES.VOTE);
    expect(g.state.vote.choices.length).toBeGreaterThan(0);
    expect(vote(g, 'p3', 'x').error.code).toBe('NOT_ALLOWED');
    expect(g.sync({ role: 'player', playerId: 'p3' }).vote.canVote).toBe(false);
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    expect(g.state.phase).toBe(PHASES.REVEAL);
  });
});
