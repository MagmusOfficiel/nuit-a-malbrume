// Cas limites du moteur : votes et égalités avec un aléa figé, minuteurs, bornes de la
// Menace, morts en chaîne et choix réservé à un personnage mort.
import { describe, it, expect } from 'vitest';
import { RULES } from '../src/index.js';
import { startedGame, testAdventure, PHASES } from './helpers.js';

const vote = (g, playerId, choiceId) => g.act('VOTE', { playerId, voteId: g.state.vote.voteId, choiceId });
const answer = (g, playerId, text) => g.act('ANSWER', { playerId, puzzleId: g.state.puzzle.puzzleId, answer: text });

function atVote(opts = {}) {
  const g = startedGame(opts);
  g.until(PHASES.VOTE);
  return g;
}

/** Égalité x / y à deux joueurs, tranchée par un aléa qui renvoie toujours `value`. */
function tieWith(value) {
  let frozen = 0;
  const g = atVote({ random: () => frozen });
  frozen = value;
  vote(g, 'p1', 'x');
  vote(g, 'p2', 'y');
  return g.state.voteResult;
}

describe('égalités avec un aléa figé', () => {
  it.each([
    [0, 'x'],
    [0.499999, 'x'],
    [0.5, 'y'],
    [0.999999, 'y'],
    [1, 'y'], // hors contrat : borné au dernier choix
    [-0.2, 'x'],
    [Number.NaN, 'x']
  ])('devrait désigner un des ex æquo quand l’aléa vaut %s', (value, winner) => {
    expect(tieWith(value)).toMatchObject({ method: 'tie', winnerChoiceId: winner, tiebreak: { among: ['x', 'y'] } });
  });

  it('devrait exclure le choix minoritaire du tirage quand deux choix dominent', () => {
    const adv = testAdventure();
    adv.players.max = 4;
    adv.scenes.vote1.choices.push({ id: 'v', label: 'V', next: 'vote_solo' });
    let frozen = 0;
    const g = atVote({ players: 4, adventures: [adv], random: () => frozen });
    frozen = 0.999;
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    vote(g, 'p3', 'y');
    vote(g, 'p4', 'y');
    expect(g.state.voteResult).toMatchObject({ method: 'tie', winnerChoiceId: 'y', tiebreak: { animation: 'coin', among: ['x', 'y'] } });
  });

  it('devrait ne jamais tirer un choix réservé quand personne n’a voté', () => {
    let frozen = 0;
    const g = atVote({ random: () => frozen }); // p1 joue « a », propriétaire de « z »
    frozen = 0.999;
    g.timeout();
    expect(g.state.voteResult).toMatchObject({ method: 'no_vote', winnerChoiceId: 'y' });
    expect(g.state.voteResult.tiebreak.among).toEqual(['x', 'y']);
  });
});

describe('minuteurs et messages tardifs', () => {
  it('devrait refuser un vote quand le minuteur vient de clore la question', () => {
    const g = atVote();
    const voteId = g.state.vote.voteId;
    g.timeout();
    expect(g.act('VOTE', { playerId: 'p1', voteId, choiceId: 'x' }).error.code).toBe('WRONG_PHASE');
  });

  it('devrait refuser le minuteur du vote quand tous ont déjà voté', () => {
    const g = atVote();
    const timerId = g.state.timer.id;
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    expect(g.act('TIMEOUT', { timerId }).error.code).toBe('STALE');
    expect(g.state.phase).toBe(PHASES.REVEAL);
  });

  it('devrait compter le dernier vote modifié quand le temps expire', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'y');
    vote(g, 'p1', 'y');
    g.timeout();
    expect(g.state.voteResult).toMatchObject({ method: 'majority', winnerChoiceId: 'y' });
  });

  it('devrait refuser le minuteur de l’énigme quand elle est déjà résolue', () => {
    const g = atVote();
    vote(g, 'p1', 'y');
    vote(g, 'p2', 'y');
    g.until(PHASES.PUZZLE);
    const timerId = g.state.timer.id;
    answer(g, 'p1', '1987');
    expect(g.act('TIMEOUT', { timerId }).error.code).toBe('STALE');
  });

  it('devrait garder un temps restant nul quand la pause arrive après l’échéance', () => {
    const g = atVote();
    g.tick(500_000);
    g.ok('PAUSE', { playerId: 'p1' });
    expect(g.state.pause.remainingMs).toBe(0);
    g.ok('RESUME', { playerId: 'p1' });
    g.timeout();
    expect(g.state.phase).toBe(PHASES.REVEAL);
  });

  it('devrait clore le vote à la reprise quand le dernier attendu est parti pendant la pause', () => {
    const g = atVote({ players: 3 });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    g.ok('PLAYER_CONNECTION', { playerId: 'p3', connected: false });
    g.ok('PAUSE', { playerId: 'p1' });
    g.ok('PLAYER_AWAY', { playerId: 'p3' });
    expect(g.state.phase).toBe(PHASES.PAUSED);
    const r = g.ok('RESUME', { playerId: 'p1' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.events('vote:closed', r)[0].payload.reason).toBe('all_voted');
    expect(r.messages.map((m) => m.event).indexOf('game:resumed')).toBeLessThan(
      r.messages.map((m) => m.event).indexOf('vote:closed')
    );
  });

  it('devrait attendre le minuteur quand plus aucun votant n’est présent', () => {
    const g = atVote();
    for (const playerId of ['p1', 'p2']) {
      g.ok('PLAYER_CONNECTION', { playerId, connected: false });
      g.ok('PLAYER_AWAY', { playerId });
    }
    expect(g.state.phase).toBe(PHASES.VOTE);
    g.timeout();
    expect(g.state.voteResult.method).toBe('no_vote');
  });
});

describe('Menace bornée de 0 à 100', () => {
  /** Applique des effets au choix « x » et renvoie la partie juste après. */
  function afterEffects(initial, effects) {
    const adv = testAdventure();
    adv.menace.initial = initial;
    adv.menace.thresholds = [];
    adv.scenes.vote1.choices[0].effects = effects;
    const g = atVote({ adventures: [adv] });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    g.timeout();
    return g;
  }

  it.each([
    ['monte de 100 depuis 100', 100, [{ menace: 100 }], 100],
    ['baisse de 100 depuis 0', 0, [{ menace: -100 }], 0],
    ['sature puis redescend', 90, [{ menace: 50 }, { menace: -30 }], 70],
    ['touche le plancher puis remonte', 10, [{ menace: -80 }, { menace: 15 }], 15]
  ])('devrait rester dans les bornes quand la jauge %s', (_, initial, effects, expected) => {
    const g = afterEffects(initial, effects);
    expect(g.state.menace).toBe(expected);
    for (const m of g.log.filter((x) => x.event === 'menace:update')) {
      expect(m.payload.menace).toBeGreaterThanOrEqual(RULES.MENACE_MIN);
      expect(m.payload.menace).toBeLessThanOrEqual(RULES.MENACE_MAX);
    }
  });

  it('devrait rester à 100 quand l’indice est acheté jauge pleine', () => {
    const adv = testAdventure();
    adv.menace.initial = 100;
    adv.menace.thresholds = [];
    adv.scenes.enigme.puzzle.hint.afterErrors = 1;
    adv.scenes.vote1.choices[0].next = 'enigme';
    const g = atVote({ adventures: [adv] });
    vote(g, 'p1', 'x');
    vote(g, 'p2', 'x');
    g.until(PHASES.PUZZLE);
    answer(g, 'p1', '0000');
    g.ok('HINT', { playerId: 'p2', puzzleId: g.state.puzzle.puzzleId });
    expect(g.state.menace).toBe(100);
  });
});

describe('morts', () => {
  it('devrait annoncer les morts une par une quand un effet tue tout le monde', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: '@all', text: 'Tous.' }];
    const g = startedGame({ adventures: [adv] });
    const order = [];
    while (g.state.phase === PHASES.DEATH) {
      order.push(g.state.death.characterId);
      g.timeout();
    }
    expect(order).toEqual(['a', 'b', 'c', 'd']);
    g.until(PHASES.ENDING); // les lignes de la scène passent encore avant la fin
    expect(g.log.some((m) => m.event === 'vote:open')).toBe(false);
    expect(g.state.endingId).toBe('massacre');
  });

  it('devrait ne tuer que des personnages joués quand la cible est « @randomPlayed »', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: '@randomPlayed' }];
    const g = startedGame({ adventures: [adv], characters: ['b', 'd'], random: () => 0.999 });
    expect(g.state.death.characterId).toBe('d');
  });

  it('devrait ne tuer personne de plus quand « @random » ne trouve plus de vivant', () => {
    const adv = testAdventure();
    adv.scenes.intro.onEnter = [{ kill: '@all' }, { kill: '@random' }, { kill: '@randomPlayed' }, { kill: '@decider' }];
    const g = startedGame({ adventures: [adv] });
    g.until(PHASES.ENDING);
    expect(g.state.deaths).toHaveLength(4);
  });
});

describe('choix réservé et décision d’un personnage mort', () => {
  function withDead(characterId, opts = {}) {
    const adv = opts.adventure ?? testAdventure();
    adv.scenes.intro.onEnter = [{ kill: characterId }];
    return atVote({ players: 3, adventures: [adv] });
  }

  it('devrait retirer le choix réservé quand son joueur est mort', () => {
    const g = withDead('a'); // « z » est réservé à « a »
    expect(g.state.vote.choices.map((c) => c.id)).toEqual(['x', 'y']);
    for (const playerId of ['p1', 'p2', 'p3']) {
      expect(g.sync({ role: 'player', playerId }).vote.choices.map((c) => c.id)).not.toContain('z');
      expect(vote(g, playerId, 'z').error.code).toBe('NOT_ALLOWED');
    }
    vote(g, 'p2', 'x');
    vote(g, 'p3', 'x');
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.state.voteResult.tally.map((t) => t.choiceId)).toEqual(['x', 'y']);
  });

  it('devrait retirer le choix réservé quand son personnage n’est ni joué ni vivant', () => {
    const adv = testAdventure();
    adv.scenes.vote1.choices[2].onlyFor = 'd';
    const g = withDead('d', { adventure: adv });
    expect(g.state.vote.choices.map((c) => c.id)).toEqual(['x', 'y']);
  });

  function atDeadDecider(soloFallback) {
    const adv = testAdventure();
    adv.scenes.vote_solo.soloFallback = soloFallback;
    const g = withDead('b', { adventure: adv }); // « b » devait décider
    vote(g, 'p1', 'x');
    vote(g, 'p3', 'x');
    g.timeout();
    return g;
  }

  it('devrait faire voter les survivants quand le décideur est mort (repli « group »)', () => {
    const g = atDeadDecider('group');
    expect(g.state.phase).toBe(PHASES.VOTE);
    expect(g.state.vote.solo).toBeNull();
    expect(g.sync({ role: 'tv' }).vote.voters).toEqual(['p1', 'p3']);
  });

  it('devrait imposer le choix prévu quand le décideur est mort (repli imposé)', () => {
    const g = atDeadDecider('s2');
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.state.voteResult).toMatchObject({ method: 'story', winnerChoiceId: 's2' });
  });

  it('devrait trancher sans vote quand le décideur est mort (repli « random »)', () => {
    const g = atDeadDecider('random');
    expect(g.state.voteResult.method).toBe('story');
    expect(['s1', 's2']).toContain(g.state.voteResult.winnerChoiceId);
  });
});
