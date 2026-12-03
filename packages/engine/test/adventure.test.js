import { describe, it, expect } from 'vitest';
import { loadAdventure, createCatalog, checkPlayable, getAdventure, summarizeAdventure, voteDurationMs } from '../src/index.js';
import { validateAdventure } from '../../../adventures/src/validate.js';
import { readMini, testAdventure } from './helpers.js';

describe('chargement et validation des aventures', () => {
  it("valide l'aventure de test et la mini-aventure contre le schéma", () => {
    expect(validateAdventure(testAdventure()).errors).toEqual([]);
    expect(() => loadAdventure(readMini(), { validate: validateAdventure })).not.toThrow();
  });

  it('accepte un texte JSON et renvoie une copie indépendante', () => {
    const src = testAdventure();
    const fromText = loadAdventure(JSON.stringify(src), { validate: validateAdventure });
    expect(fromText.id).toBe('test-chalet');
    const copy = loadAdventure(src);
    copy.title = 'modifié';
    expect(src.title).toBe('Chalet de test');
  });

  it('refuse un JSON illisible', () => {
    expect(() => loadAdventure('{ pas du json')).toThrow(/illisible/);
  });

  it('refuse une aventure non conforme au schéma (validateur injecté)', () => {
    const adv = testAdventure();
    adv.scenes.intro.boutons = ['A'];
    expect(() => loadAdventure(adv, { validate: validateAdventure })).toThrow(/boutons/);
  });

  it('refuse une aventure injouable même sans validateur', () => {
    const adv = testAdventure();
    adv.start = 'absente';
    expect(checkPlayable(adv)).toContainEqual(expect.objectContaining({ path: '/start' }));
    expect(() => loadAdventure(adv)).toThrow(/injouable/);
    const adv2 = testAdventure();
    adv2.scenes.vote1.choices[0].next = 'nulle-part';
    expect(() => loadAdventure(adv2)).toThrow(/nulle-part/);
  });

  it('construit un catalogue et refuse les identifiants en double', () => {
    const catalog = createCatalog([testAdventure(), readMini()], { validate: validateAdventure });
    expect(getAdventure(catalog, 'mini-cabane').title).toBe('La Cabane du garde');
    expect(getAdventure({ x: { id: 'x' } }, 'x')).toEqual({ id: 'x' });
    expect(() => createCatalog([testAdventure(), testAdventure()])).toThrow(/double/);
  });

  it('résume une aventure sans divulguer les scènes', () => {
    const s = summarizeAdventure(testAdventure());
    expect(s).not.toHaveProperty('scenes');
    expect(s.assignmentModes).toEqual(['random', 'choice']);
    expect(s.characters).toHaveLength(4);
  });

  it('calcule la durée de vote : scène, puis réglage, puis 120 s', () => {
    const adv = testAdventure();
    expect(voteDurationMs(adv, adv.scenes.vote1)).toBe(120_000);
    expect(voteDurationMs(adv, adv.scenes.vote_solo)).toBe(30_000);
    adv.settings = { voteSeconds: 90 };
    expect(voteDurationMs(adv, adv.scenes.vote1)).toBe(90_000);
  });
});
