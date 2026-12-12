// Parties complètes de « Nuit à Malbrume » jouées par le vrai moteur :
// un chemin scripté par fin (les 7 fins), puis des parties au hasard de 2 à 6 joueurs.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { makeGame, scriptedRandom, PHASES } from './helpers.js';

const here = dirname(fileURLToPath(import.meta.url));
// Le JSON du catalogue impose 6 joueurs exacts (un par personnage). Ces tests vérifient le récit
// pour 2 à 6 joueurs : ils lèvent donc volontairement la contrainte de nombre sur une copie.
const ADVENTURE = {
  ...JSON.parse(readFileSync(join(here, '..', '..', '..', 'adventures', 'catalog', 'nuit-a-malbrume.json'), 'utf8')),
  players: { min: 2, max: 6 }
};
const ALL = ['camille', 'malo', 'jade', 'sacha', 'nora', 'theo'];
const TRONC = {
  s03d_retour: 'prendre_au_serieux',
  s07b_photos: 'examiner_portraits',
  s10b_theories: 'homme_du_pays',
  s13b_retour: 'fouiller_chalet',
  s14c_veille: 'promesse_revenir',
  s16b_souffle: 'ecouter_dehors'
};

function setup(characters, random) {
  const g = makeGame({ adventures: [ADVENTURE], random });
  characters.forEach((_, i) => g.ok('PLAYER_JOIN', { playerId: `p${i + 1}`, name: `Joueur${i + 1}` }));
  g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
  g.ok('SELECT_ADVENTURE', { playerId: 'p1', adventureId: ADVENTURE.id });
  characters.forEach((c, i) => g.ok('CHOOSE_CHARACTER', { playerId: `p${i + 1}`, characterId: c }));
  g.ok('START', { playerId: 'p1' });
  return g;
}

const alive = (g, p) => g.state.characters[p.characterId]?.alive;

/** Vérifie qu'aucun personnage mort ne prend la parole. */
function checkSpeaker(g) {
  const speaker = g.state.line?.speaker;
  if (speaker) expect(g.state.characters[speaker].alive, `${g.state.sceneId} : ${speaker} parle mort`).toBe(true);
}

/**
 * Joue une partie : plan.votes[sceneId] = choix voté par tous ; plan.puzzles[sceneId] = 'solve' | 'timeout'.
 * Renvoie la liste des scènes traversées.
 */
function playScripted(g, script) {
  // Les conversations du tronc commun sont sur tous les chemins (s16b_souffle suit les soins).
  const plan = { ...script, votes: { ...TRONC, ...script.votes } };
  const visited = [];
  for (let step = 0; step < 3000; step += 1) {
    const s = g.state;
    if (visited[visited.length - 1] !== s.sceneId) visited.push(s.sceneId);
    if (s.phase === PHASES.ENDING) return visited;
    if (s.phase === PHASES.NARRATION) checkSpeaker(g);
    if (s.phase === PHASES.VOTE) {
      const want = plan.votes[s.vote.sceneId];
      if (!want) throw new Error(`Pas de vote prévu pour ${s.vote.sceneId}`);
      const offered = s.vote.choices.map((c) => c.id);
      if (!offered.includes(want)) throw new Error(`${s.vote.sceneId} : « ${want} » absent de ${offered.join(', ')}`);
      const voteId = s.vote.voteId;
      for (const p of s.players.filter((x) => alive(g, x))) g.act('VOTE', { playerId: p.id, voteId, choiceId: want });
      if (g.state.phase === PHASES.VOTE) g.timeout();
      continue;
    }
    if (s.phase === PHASES.PUZZLE) {
      const mode = plan.puzzles[s.puzzle.sceneId];
      if (!mode) throw new Error(`Pas de plan pour l'énigme ${s.puzzle.sceneId}`);
      if (mode === 'solve') {
        const solver = s.players.find((x) => alive(g, x));
        const answer = ADVENTURE.scenes[s.puzzle.sceneId].puzzle.answers[0];
        g.ok('ANSWER', { playerId: solver.id, puzzleId: s.puzzle.puzzleId, answer });
      } else {
        g.timeout();
      }
      continue;
    }
    g.timeout();
  }
  throw new Error(`Partie non terminée (bloquée en ${g.state.phase}, scène ${g.state.sceneId})`);
}

const survivors = (g) => Object.values(g.state.characters).filter((c) => c.alive).length;

describe('Nuit à Malbrume : les 7 fins sont atteignables', () => {
  it('« L\'aube, tous ensemble » (6 joueurs, personne ne meurt, secours appelés)', () => {
    const g = setup(ALL, scriptedRandom());
    const path = playScripted(g, {
      votes: {
        s02_soiree: 'aller_cabanon',
        s03b_veillee: 'legende',
        s05_porte: 'barricader',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'grenier',
        s11_dehors: 'remise',
        s14_guet: 'tours_de_garde',
        s16_blessure: 'recoudre',
        s17_plan: 'tenir',
        s22_siege: 'souvenirs',
        s22b_heures: 'eteindre',
        s23_escalier: 'retenir'
      },
      puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11b_barques: 'solve' }
    });
    expect(g.state.endingId).toBe('aube-ensemble');
    expect(survivors(g)).toBe(6);
    expect(path).toContain('s22_siege');
    expect(path).toContain('s11a_remise');
  });

  it('« Le visage sous le masque » (3 joueurs, piège réussi, on parle au Veilleur)', () => {
    const g = setup(['camille', 'malo', 'jade'], scriptedRandom());
    const path = playScripted(g, {
      votes: {
        s02_soiree: 'aller_cabanon',
        s03b_veillee: 'legende',
        s05_porte: 'barricader',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'grenier',
        s11_dehors: 'lisiere',
        s14_guet: 'tours_de_garde',
        s16_blessure: 'recoudre',
        s17_plan: 'piege',
        s27_appat: 'lumiere',
        s29_cave: 'refermer',
        s30_masque: 'parler'
      },
      puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11d_cache: 'solve', s26_trappe: 'solve' }
    });
    expect(g.state.endingId).toBe('visage-sous-le-masque');
    expect(path).toContain('s11c_lisiere');
  });

  it('« Le Veilleur pris au piège » (4 joueurs, deux morts, la cave éclairée)', () => {
    const g = setup(['jade', 'sacha', 'nora', 'theo'], scriptedRandom());
    playScripted(g, {
      votes: {
        s02_soiree: 'rester_au_chaud',
        s03b_veillee: 'musique',
        s05_porte: 'ouvrir',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'garage',
        s11_dehors: 'remise',
        s14_guet: 'tours_de_garde',
        s17_plan: 'piege',
        s27_appat: 'lumiere',
        s29_cave: 'refermer',
        s30_masque: 'garder'
      },
      puzzles: { s07_compteur: 'solve', s13_cles: 'solve', s11b_barques: 'solve', s26_trappe: 'solve' }
    });
    expect(g.state.endingId).toBe('veilleur-pris');
    expect(survivors(g)).toBe(4);
  });

  it('« La route de brume » (2 joueurs, fuite en 4x4)', () => {
    const g = setup(['nora', 'theo'], scriptedRandom());
    const path = playScripted(g, {
      votes: {
        s02_soiree: 'rester_au_chaud',
        s03b_veillee: 'musique',
        s05_porte: 'se_taire',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'garage',
        s11_dehors: 'lisiere',
        s14_guet: 'dormir',
        s16_blessure: 'garrot',
        s17_plan: 'voiture',
        s20_voiture: 'foncer',
        s20b_route: 'tout_raconter',
        s20d_barriere: 'defoncer'
      },
      puzzles: { s07_compteur: 'solve', s13_cles: 'solve', s11d_cache: 'solve' }
    });
    expect(g.state.endingId).toBe('route-de-brume');
    expect(path).toContain('s20e_village');
  });

  it("« L'aube grise » (5 joueurs, fuite à pied sans secours)", () => {
    const g = setup(['camille', 'malo', 'jade', 'sacha', 'nora'], scriptedRandom());
    playScripted(g, {
      votes: {
        s02_soiree: 'aller_cabanon',
        s03b_veillee: 'legende',
        s05_porte: 'se_taire',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'grenier',
        s11_dehors: 'remise',
        s14_guet: 'tours_de_garde',
        s16_blessure: 'recoudre',
        s17_plan: 'foret',
        s18c_sentier: 'balise',
        s19_ravin: 'sentier'
      },
      puzzles: { s07_compteur: 'solve', s10_radio: 'timeout', s11b_barques: 'solve' }
    });
    expect(g.state.endingId).toBe('aube-grise');
  });

  it('« Le dernier témoin » (6 joueurs, cinq morts)', () => {
    const g = setup(ALL, scriptedRandom());
    playScripted(g, {
      votes: {
        s02_soiree: 'aller_cabanon',
        s03b_veillee: 'legende',
        s05_porte: 'ouvrir',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'garage',
        s11_dehors: 'lisiere',
        s14_guet: 'tours_de_garde',
        s17_plan: 'foret',
        s18c_sentier: 'balise',
        s19_ravin: 'sentier'
      },
      puzzles: { s07_compteur: 'timeout', s13_cles: 'timeout', s11d_cache: 'timeout' }
    });
    expect(g.state.endingId).toBe('dernier-temoin');
    expect(survivors(g)).toBe(1);
  });

  it('« Personne ne reverra l\'aube » (2 joueurs, tous deux tués)', () => {
    const g = setup(['jade', 'theo'], scriptedRandom());
    playScripted(g, {
      votes: {
        s02_soiree: 'aller_cabanon',
        s03b_veillee: 'legende',
        s05_porte: 'barricader',
        s06_noir: 'serrer_les_rangs',
        s08_choix_piste: 'grenier',
        s11_dehors: 'remise',
        s14_guet: 'tours_de_garde',
        s16_blessure: 'garrot',
        s17_plan: 'piege',
        s27_appat: 'casseroles',
        s29_cave: 'pelle',
        s28_corps_a_corps: 'etage',
        s22_siege: 'souvenirs',
        s22b_heures: 'garder_lampe',
        s23_escalier: 'fenetre'
      },
      puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11b_barques: 'solve', s26_trappe: 'solve' }
    });
    expect(g.state.endingId).toBe('massacre');
    expect(g.state.players.every((p) => !alive(g, p))).toBe(true);
  });
});

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playRandom(n, seed) {
  const rnd = seeded(seed);
  const chars = [...ALL].sort(() => rnd() - 0.5).slice(0, n);
  const g = setup(chars, seeded(seed * 7 + 1));
  for (let step = 0; step < 4000; step += 1) {
    const s = g.state;
    if (s.phase === PHASES.ENDING) return g;
    if (s.phase === PHASES.NARRATION) checkSpeaker(g);
    if (s.phase === PHASES.VOTE) {
      const voteId = s.vote.voteId;
      for (const p of s.players.filter((x) => alive(g, x))) {
        const mine = s.vote.choices.filter((c) => !c.onlyFor || c.onlyFor === p.characterId);
        if (rnd() < 0.9 && mine.length) g.act('VOTE', { playerId: p.id, voteId, choiceId: mine[Math.floor(rnd() * mine.length)].id });
      }
      if (g.state.phase === PHASES.VOTE) g.timeout();
      continue;
    }
    if (s.phase === PHASES.PUZZLE) {
      const puzzleId = s.puzzle.puzzleId;
      const solver = s.players.find((x) => alive(g, x));
      const errors = Math.floor(rnd() * 5);
      for (let i = 0; i < errors && g.state.phase === PHASES.PUZZLE; i += 1) {
        g.tick(2500);
        g.act('ANSWER', { playerId: solver.id, puzzleId, answer: 'ZZZZ' });
      }
      if (g.state.phase === PHASES.PUZZLE && g.state.puzzle.hintAvailable && rnd() < 0.5) {
        g.act('HINT', { playerId: solver.id, puzzleId });
      }
      if (g.state.phase !== PHASES.PUZZLE) continue;
      if (rnd() < 0.6) {
        g.tick(2500);
        g.ok('ANSWER', { playerId: solver.id, puzzleId, answer: ADVENTURE.scenes[s.puzzle.sceneId].puzzle.answers[0] });
      } else {
        g.timeout();
      }
      continue;
    }
    g.timeout();
  }
  throw new Error(`Partie ${n} joueurs / graine ${seed} non terminée (phase ${g.state.phase}, scène ${g.state.sceneId})`);
}

describe('Nuit à Malbrume : parties au hasard de 2 à 6 joueurs', () => {
  it('chaque partie se termine sur une des 7 fins, sans scène bloquante', async () => {
    const endingIds = new Set(ADVENTURE.endings.map((e) => e.id));
    const reached = new Set();
    for (let n = 2; n <= 6; n += 1) {
      for (let seed = 1; seed <= 60; seed += 1) {
        // Rend la main entre deux parties : un bloc synchrone de plus de 60 s empêche le worker
        // Vitest de lire les réponses du processus principal (« Timeout calling onTaskUpdate »).
        await new Promise((resolve) => setImmediate(resolve));
        const g = playRandom(n, seed * 100 + n);
        expect(endingIds.has(g.state.endingId)).toBe(true);
        reached.add(g.state.endingId);
      }
    }
    expect(reached.size).toBeGreaterThanOrEqual(4);
  }, 180_000); // 300 parties (≈ 50 s seul), plus lentes en parallèle des simulations endings*.test.js
});
