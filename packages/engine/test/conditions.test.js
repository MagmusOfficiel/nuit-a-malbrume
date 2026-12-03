import { describe, it, expect } from 'vitest';
import { evalCondition, countSurvivors, selectAutoEnding, endingMatches } from '../src/index.js';
import { testAdventure } from './helpers.js';

function makeState(overrides = {}) {
  return {
    players: [{ id: 'p1', characterId: 'a' }],
    characters: { a: { alive: true }, b: { alive: false }, c: { alive: true }, d: { alive: true } },
    flags: { f1: true, porte: false },
    counters: { n: 3 },
    menace: 40,
    ...overrides
  };
}

describe('conditions', () => {
  const s = makeState();

  it('une condition absente est vraie ; une condition inconnue est fausse', () => {
    expect(evalCondition(undefined, s)).toBe(true);
    expect(evalCondition(null, s)).toBe(true);
    expect(evalCondition({}, s)).toBe(false);
  });

  it('drapeaux', () => {
    expect(evalCondition({ flag: 'f1' }, s)).toBe(true);
    expect(evalCondition({ flag: 'f1', is: false }, s)).toBe(false);
    expect(evalCondition({ flag: 'porte' }, s)).toBe(false);
    expect(evalCondition({ flag: 'porte', is: false }, s)).toBe(true);
    expect(evalCondition({ flag: 'absent' }, s)).toBe(false);
  });

  it('compteurs', () => {
    expect(evalCondition({ counter: 'n', eq: 3 }, s)).toBe(true);
    expect(evalCondition({ counter: 'n', eq: 2 }, s)).toBe(false);
    expect(evalCondition({ counter: 'n', gte: 4 }, s)).toBe(false);
    expect(evalCondition({ counter: 'n', gte: 1, lte: 3 }, s)).toBe(true);
    expect(evalCondition({ counter: 'inconnu', lte: 0 }, s)).toBe(true);
  });

  it('Menace et survivants', () => {
    expect(evalCondition({ menace: { gte: 40 } }, s)).toBe(true);
    expect(evalCondition({ menace: { lte: 39 } }, s)).toBe(false);
    expect(countSurvivors(s)).toBe(3);
    expect(evalCondition({ survivors: { gte: 3, lte: 3 } }, s)).toBe(true);
    expect(evalCondition({ survivors: { gte: 4 } }, s)).toBe(false);
  });

  it('vivant, mort, joué', () => {
    expect(evalCondition({ alive: 'a' }, s)).toBe(true);
    expect(evalCondition({ alive: 'b' }, s)).toBe(false);
    expect(evalCondition({ dead: 'b' }, s)).toBe(true);
    expect(evalCondition({ dead: 'a' }, s)).toBe(false);
    expect(evalCondition({ dead: 'inconnu' }, s)).toBe(false);
    expect(evalCondition({ played: 'a' }, s)).toBe(true);
    expect(evalCondition({ played: 'c' }, s)).toBe(false);
  });

  it('combinaisons all / any / not', () => {
    expect(evalCondition({ all: [{ flag: 'f1' }, { alive: 'a' }] }, s)).toBe(true);
    expect(evalCondition({ all: [{ flag: 'f1' }, { alive: 'b' }] }, s)).toBe(false);
    expect(evalCondition({ any: [{ flag: 'porte' }, { dead: 'b' }] }, s)).toBe(true);
    expect(evalCondition({ any: [{ flag: 'porte' }, { alive: 'b' }] }, s)).toBe(false);
    expect(evalCondition({ not: { flag: 'porte' } }, s)).toBe(true);
    expect(evalCondition({ not: { any: [{ flag: 'f1' }] } }, s)).toBe(false);
  });
});

describe('calcul de la fin', () => {
  const adv = testAdventure(); // massacre (0 survivant), victoire (porte + 2 survivants), défaut

  it('aucun survivant : massacre', () => {
    const state = makeState({ characters: { a: { alive: false }, b: { alive: false }, c: { alive: false }, d: { alive: false } } });
    expect(selectAutoEnding(adv, state).id).toBe('massacre');
  });

  it('porte ouverte et au moins 2 survivants : victoire', () => {
    const state = makeState({ flags: { porte: true } });
    expect(endingMatches(adv.endings[1], state)).toBe(true);
    expect(selectAutoEnding(adv, state).id).toBe('victoire');
  });

  it('porte ouverte mais un seul survivant : fin par défaut', () => {
    const state = makeState({
      flags: { porte: true },
      characters: { a: { alive: true }, b: { alive: false }, c: { alive: false }, d: { alive: false } }
    });
    expect(endingMatches(adv.endings[1], state)).toBe(false);
    expect(selectAutoEnding(adv, state).id).toBe('defaut');
  });

  it('première fin éligible dans l’ordre du tableau, sinon la dernière', () => {
    const custom = {
      endings: [
        { id: 'e1', condition: { flag: 'f1' } },
        { id: 'e2' },
        { id: 'e3', condition: { flag: 'porte' } }
      ]
    };
    expect(selectAutoEnding(custom, makeState()).id).toBe('e1');
    expect(selectAutoEnding(custom, makeState({ flags: { f1: false } })).id).toBe('e2');
    const none = { endings: [{ id: 'e1', condition: { flag: 'porte' } }, { id: 'e2', survivors: { gte: 9 } }] };
    expect(selectAutoEnding(none, makeState()).id).toBe('e2');
  });
});
