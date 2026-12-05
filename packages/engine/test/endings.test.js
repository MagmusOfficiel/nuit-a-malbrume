// Preuve automatique d'atteignabilité des fins (voir explore.js) : aucun chemin n'est écrit
// à la main. Les parties scriptées lisibles restent dans malbrume.test.js.
import { describe, it, expect } from 'vitest';
import { listAdventureFiles, loadAdventureFile, catalogDir } from '../../../adventures/src/index.js';
import { explore, combinations } from './explore.js';

const catalog = listAdventureFiles(catalogDir).map(loadAdventureFile);
const malbrume = catalog.find((a) => a.id === 'nuit-a-malbrume');
const ids = (adv) => adv.characters.map((c) => c.id);

// Liste figée ici : retirer ou renommer une fin dans le JSON doit aussi faire échouer le test.
const SEPT_FINS = [
  'aube-ensemble',
  'aube-grise',
  'dernier-temoin',
  'massacre',
  'route-de-brume',
  'veilleur-pris',
  'visage-sous-le-masque'
];

const TIMEOUT = 120_000;
// Rend la main entre deux explorations : le calcul est synchrone et Vitest doit pouvoir répondre.
const breathe = () => new Promise((resolve) => setImmediate(resolve));

async function expectAllEndings(adventure, characters, wanted) {
  await breathe();
  const result = explore(adventure, characters, { wanted });
  const why = result.complete
    ? 'tout l’espace de jeu a été parcouru'
    : `recherche interrompue après ${result.states} états (augmenter maxStates si le scénario a grossi)`;
  expect(result.missing, `${adventure.id} avec ${characters.join(', ')} : fins inatteignables (${why})`).toEqual([]);
  expect([...result.violations]).toEqual([]);
}

describe('Nuit à Malbrume : les 7 fins sont atteignables', () => {
  it('devrait déclarer exactement les 7 fins prévues quand on lit l’aventure', () => {
    expect(malbrume.endings.map((e) => e.id).sort()).toEqual(SEPT_FINS);
  });

  // L'attribution des personnages peut être aléatoire : chaque duo doit pouvoir tout voir.
  it.each(combinations(ids(malbrume), 2).map((pair) => [pair.join(' + '), pair]))(
    'devrait atteindre les 7 fins quand 2 joueurs incarnent %s',
    (_, pair) => expectAllEndings(malbrume, pair, SEPT_FINS),
    TIMEOUT
  );

  it(
    'devrait atteindre les 7 fins quand 6 joueurs incarnent les 6 personnages',
    () => expectAllEndings(malbrume, ids(malbrume), SEPT_FINS),
    TIMEOUT
  );
});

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
    () => {
      const adv = broken((a) => {
        a.scenes.s30_masque.choices = a.scenes.s30_masque.choices.filter((c) => c.id !== 'parler');
      });
      const result = explore(adv, pair, { maxStates: 8000 });
      expect(result.missing).toContain('visage-sous-le-masque');
    },
    TIMEOUT
  );

  it(
    'devrait signaler « aube-ensemble » quand sa condition de survivants devient impossible',
    () => {
      const adv = broken((a) => {
        a.endings.find((e) => e.id === 'aube-ensemble').survivors = { gte: 7 };
      });
      // Limite par défaut : les 6 autres fins doivent toutes être retrouvées (scénario v2 plus long).
      const result = explore(adv, pair);
      expect(result.missing).toEqual(['aube-ensemble']);
    },
    TIMEOUT
  );

  it(
    'devrait signaler « route-de-brume » quand plus aucun choix ne pose la fuite en voiture',
    () => {
      const adv = broken((a) => {
        for (const choice of a.scenes.s20_voiture.choices) {
          choice.effects = choice.effects.filter((e) => e.setFlag !== 'fuite_voiture');
        }
      });
      const result = explore(adv, pair, { maxStates: 8000 });
      expect(result.missing).toContain('route-de-brume');
    },
    TIMEOUT
  );
});
