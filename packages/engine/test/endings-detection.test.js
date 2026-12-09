// Compléments de endings.test.js : autres aventures, et preuve que la simulation détecte
// bien une fin devenue inatteignable.
import { describe, it, expect } from 'vitest';
import { explore } from './explore.js';
import { TIMEOUT, catalog, expectAllEndings, ids, malbrume } from './endings-commun.js';

describe('toute autre aventure du catalogue', () => {
  const others = catalog.filter((a) => a !== malbrume);

  it('devrait atteindre chacune de ses fins quand on joue avec le minimum et le maximum de joueurs', async () => {
    for (const adv of others) {
      const wanted = adv.endings.map((e) => e.id);
      for (const n of new Set([adv.players.min, adv.players.max])) {
        await expectAllEndings(adv, ids(adv).slice(0, n), wanted);
      }
    }
  }, TIMEOUT);
});

describe('la simulation détecte une fin devenue inatteignable', () => {
  const pair = ['camille', 'malo'];
  const broken = (mutate) => {
    const adv = structuredClone(malbrume);
    mutate(adv);
    return adv;
  };

  it(
    'devrait signaler « visage-sous-le-masque » quand le choix « parler » disparaît',
    async () => {
      const adv = broken((a) => {
        a.scenes.s30_masque.choices = a.scenes.s30_masque.choices.filter((c) => c.id !== 'parler');
      });
      const result = await explore(adv, pair, { maxStates: 8000 });
      expect(result.missing).toContain('visage-sous-le-masque');
    },
    TIMEOUT
  );

  it(
    'devrait signaler « aube-ensemble » quand sa condition de survivants devient impossible',
    async () => {
      const adv = broken((a) => {
        a.endings.find((e) => e.id === 'aube-ensemble').survivors = { gte: 7 };
      });
      // Limite par défaut : les 6 autres fins doivent toutes être retrouvées (scénario v2 plus long).
      const result = await explore(adv, pair);
      expect(result.missing).toEqual(['aube-ensemble']);
    },
    TIMEOUT
  );

  it(
    'devrait signaler « route-de-brume » quand plus aucun choix ne pose la fuite en voiture',
    async () => {
      const adv = broken((a) => {
        for (const choice of a.scenes.s20_voiture.choices) {
          choice.effects = choice.effects.filter((e) => e.setFlag !== 'fuite_voiture');
        }
      });
      const result = await explore(adv, pair, { maxStates: 8000 });
      expect(result.missing).toContain('route-de-brume');
    },
    TIMEOUT
  );
});
