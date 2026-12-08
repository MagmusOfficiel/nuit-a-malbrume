// Moteur de vote réutilisable (src/vote.js) : règles du cahier des charges, aléa injecté.
import { describe, it, expect } from 'vitest';
import { vote } from '../src/index.js';

const CHOICES = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' }
];

describe('moteur de vote réutilisable', () => {
  it('ouvre un vote de 2 minutes par défaut, avec une échéance absolue', () => {
    const v = vote.openVote({ voteId: 'v1', choices: CHOICES, voterIds: ['p1', 'p2'], now: 1000 });
    expect(v).toMatchObject({ durationMs: 120_000, deadline: 121_000, closed: false, ballots: {} });
    expect(vote.openVote({ voteId: 'v2', choices: CHOICES, voterIds: ['p1'], durationMs: 30_000, now: 0 }).deadline).toBe(30_000);
  });

  it('accepte un changement de vote tant que le vote est ouvert, refuse inconnus et vote clos', () => {
    let v = vote.openVote({ voteId: 'v1', choices: CHOICES, voterIds: ['p1', 'p2'], now: 0 });
    v = vote.castVote(v, 'p1', 'a').vote;
    v = vote.castVote(v, 'p1', 'b').vote;
    expect(v.ballots).toEqual({ p1: 'b' });
    expect(vote.castVote(v, 'p9', 'a').error.code).toBe('NOT_ALLOWED');
    expect(vote.castVote(v, 'p1', 'z').error.code).toBe('NOT_ALLOWED');
    const closed = vote.closeVote(v, { random: () => 0 });
    expect(vote.castVote(closed, 'p2', 'a').error.code).toBe('STALE');
  });

  it('est complet quand tous les votants attendus (vivants, présents) ont voté', () => {
    let v = vote.openVote({ voteId: 'v1', choices: CHOICES, voterIds: ['p1', 'p2', 'p3'], now: 0 });
    v = vote.castVote(v, 'p1', 'a').vote;
    v = vote.castVote(v, 'p2', 'a').vote;
    expect(vote.isComplete(v)).toBe(false);
    expect(vote.isComplete(v, ['p1', 'p2'])).toBe(true);
    expect(vote.isComplete(v, [])).toBe(false);
    expect(vote.votedIds(v)).toEqual(['p1', 'p2']);
  });

  it('majorité : le choix le plus voté l’emporte, sans tirage', () => {
    const r = vote.decideVote({ choiceIds: ['a', 'b'], ballots: { p1: 'a', p2: 'a', p3: 'b' }, random: () => 0.99 });
    expect(r).toMatchObject({ winnerChoiceId: 'a', method: 'majority', tiebreak: null });
  });

  it('égalité : tirage au hasard parmi les ex æquo, annoncé par pièce (2) ou roulette (3+)', () => {
    const two = vote.decideVote({ choiceIds: ['a', 'b', 'c'], ballots: { p1: 'a', p2: 'b' }, random: () => 0.99 });
    expect(two).toMatchObject({ winnerChoiceId: 'b', method: 'tie', tiebreak: { animation: 'coin', among: ['a', 'b'] } });
    const three = vote.decideVote({ choiceIds: ['a', 'b', 'c'], ballots: { p1: 'a', p2: 'b', p3: 'c' }, random: () => 0 });
    expect(three).toMatchObject({ winnerChoiceId: 'a', method: 'tie', tiebreak: { animation: 'roulette' } });
  });

  it('personne n’a voté : tirage au hasard parmi tous les choix (ou la réserve donnée)', () => {
    const r = vote.decideVote({ choiceIds: ['a', 'b', 'c'], ballots: {}, random: () => 0.5 });
    expect(r).toMatchObject({ winnerChoiceId: 'b', method: 'no_vote' });
    const pool = vote.decideVote({ choiceIds: ['a', 'b', 'c'], ballots: {}, random: () => 0.99, noVotePool: ['a'] });
    expect(pool.winnerChoiceId).toBe('a');
  });

  it('clôture : répartition révélée (qui a voté pour quoi) et raison de clôture', () => {
    let v = vote.openVote({ voteId: 'v1', choices: CHOICES, voterIds: ['p1', 'p2'], now: 0 });
    v = vote.castVote(v, 'p1', 'c').vote;
    v = vote.castVote(v, 'p2', 'c').vote;
    const closed = vote.closeVote(v, { random: () => 0, reason: 'all_voted' });
    expect(closed.closed).toBe(true);
    expect(closed.result).toMatchObject({ winnerChoiceId: 'c', method: 'majority', reason: 'all_voted' });
    expect(closed.result.tally.find((x) => x.choiceId === 'c')).toEqual({ choiceId: 'c', label: 'C', count: 2, playerIds: ['p1', 'p2'] });
    // Fonctions pures : le vote d'origine n'est pas modifié.
    expect(v.closed).toBe(false);
  });

  it('aléa hors bornes ou absent ramené dans la liste', () => {
    expect(vote.randomIndex(() => 5, 3)).toBe(2);
    expect(vote.randomIndex(() => Number.NaN, 3)).toBe(0);
    expect(vote.randomIndex(undefined, 3)).toBe(0);
  });
});
