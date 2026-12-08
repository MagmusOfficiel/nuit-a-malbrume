// Moteur pur des Loups de Malbrume (packages/games/loups/moteur.js) : rôles, nuit, jour,
// potions, chasseur, amoureux, spectateurs, trois victoires et timing constant de la nuit.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as moteur from '../loups/moteur.js';
import loupsModule from '../loups/index.js';

const contenu = JSON.parse(readFileSync(new URL('../loups/content/loups.json', import.meta.url), 'utf8'));

const NOMS = { p1: 'Camille', p2: 'Sacha', p3: 'Noé', p4: 'Inès', p5: 'Tom', p6: 'Lou', p7: 'Malo' };
const ALEA = () => 0;

/** Partie pilotée à la main : horloge exacte, aléa fixe, rôles imposés. */
function partie(roles, settings = {}) {
  const ids = Object.keys(roles);
  const players = ids.map((id) => ({ id, name: NOMS[id], connected: true, away: false, isHost: id === 'p1' }));
  const created = moteur.createGame({ players, settings, now: 0, random: ALEA, roles });
  if (created.error) throw new Error(created.error.message);
  const g = {
    state: created.state,
    players,
    now: 0,
    history: [created.state],
    /** Fait échoir le minuteur courant, à son échéance exacte. */
    tick() {
      g.now = g.state.timerDeadline;
      const next = moteur.timeout(g.state, g.state.timer.id, g.now, ALEA);
      if (!next) throw new Error('minuteur refusé');
      g.state = next;
      g.history.push(next);
      return next;
    },
    until(pred, max = 200) {
      for (let i = 0; i < max && !pred(g.state); i += 1) g.tick();
      if (!pred(g.state)) throw new Error(`condition jamais atteinte (phase ${g.state.phase})`);
    },
    toStep(step) {
      g.until((s) => s.phase === 'nuit' && s.step === step);
    },
    toPhase(phase) {
      g.until((s) => s.phase === phase);
    },
    /** Applique une action qui doit réussir. */
    ok(r) {
      if (r.error) throw new Error(`${r.error.code} : ${r.error.message}`);
      g.state = r.state;
      g.history.push(r.state);
      return r.state;
    },
    vote(playerId, targetId) {
      return g.ok(moteur.voteJour(g.state, playerId, { targetId }, g.now, ALEA, g.players));
    },
    voteAll(targets) {
      for (const [pid, target] of Object.entries(targets)) g.vote(pid, target);
    },
    pv(id) {
      return moteur.privateView(g.state, id);
    },
    pub() {
      return moteur.publicView(g.state);
    }
  };
  return g;
}

const CLASSIQUE = { p1: 'loup', p2: 'voyante', p3: 'sorciere', p4: 'villageois', p5: 'villageois' };
const PERSO = { composition: 'personnalisee', loups: 1, voyante: false, sorciere: true, chasseur: true, cupidon: true };
const AVEC_CUPIDON = { p1: 'loup', p2: 'cupidon', p3: 'sorciere', p4: 'chasseur', p5: 'villageois' };

/** Aucun rôle de joueur vivant dans la vue publique tant que la partie n'est pas finie. */
function expectNoLivingRole(state) {
  const view = moteur.publicView(state);
  if (view.over) return;
  expect(view.roles).toBeNull();
  expect(view.lovers).toBeNull();
  for (const p of view.players) if (p.alive) expect(p.role).toBeNull();
  const text = JSON.stringify(view);
  expect(text).not.toContain('ballots');
  expect(text).not.toContain('victimId');
  expect(text).not.toContain('potions');
}

describe('Loups : contenu JSON', () => {
  it('six rôles avec description originale, répartitions équilibrées de 5 à 12 joueurs', () => {
    expect(contenu.roles.map((r) => r.id).sort()).toEqual([...moteur.ROLE_IDS].sort());
    for (const r of contenu.roles) {
      expect(r.nom.length).toBeGreaterThan(2);
      expect(r.description.length).toBeGreaterThan(60);
      expect(['loups', 'villageois']).toContain(r.camp);
    }
    for (let n = 5; n <= 12; n += 1) {
      const rep = contenu.repartitions[String(n)];
      const total = moteur.ROLE_IDS.reduce((s, r) => s + rep[r], 0);
      expect(total).toBe(n);
      expect(rep.loup).toBeGreaterThanOrEqual(1);
      expect(rep.loup * 2).toBeLessThan(n);
      expect(rep.loup * 4).toBeGreaterThanOrEqual(n - 4); // jamais une meute ridicule
    }
    expect(contenu.narration.nuit).toContain('La nuit tombe sur Malbrume');
    for (const step of moteur.FIRST_NIGHT_STEPS) expect(contenu.narration[`etape_${step}`]).toBeTruthy();
    for (const camp of ['villageois', 'loups', 'amoureux', 'personne']) expect(contenu.narration[`victoire_${camp}`]).toBeTruthy();
  });
});

describe('Loups : composition choisie par l\'hôte', () => {
  it('répartition proposée par défaut, ou rôles choisis', () => {
    expect(moteur.buildComposition({}, 5).composition).toEqual(contenu.repartitions['5']);
    expect(moteur.buildComposition(PERSO, 5).composition).toEqual({
      loup: 1, villageois: 1, voyante: 0, sorciere: 1, chasseur: 1, cupidon: 1
    });
    expect(moteur.buildComposition({ ...PERSO, loups: 3 }, 6).error.code).toBe('BAD_REQUEST');
    expect(moteur.buildComposition({ ...PERSO, loups: 4, voyante: true }, 7).error.code).toBe('BAD_REQUEST');
    expect(moteur.buildComposition({}, 4).error.code).toBe('PLAYER_COUNT_MISMATCH');
    expect(moteur.buildComposition({}, 13).error.code).toBe('PLAYER_COUNT_MISMATCH');
  });

  it('distribue les rôles au hasard selon la composition', () => {
    let a = 0.37;
    const random = () => {
      a = (a * 9301 + 49297) % 233280 / 233280;
      return a;
    };
    const players = Array.from({ length: 12 }, (_, i) => ({ id: `j${i}`, name: `J${i}` }));
    const { state } = moteur.createGame({ players, settings: {}, now: 0, random });
    const counts = {};
    for (const r of Object.values(state.roles)) counts[r] = (counts[r] ?? 0) + 1;
    for (const role of moteur.ROLE_IDS) expect(counts[role] ?? 0).toBe(contenu.repartitions['12'][role]);
    expect(state.phase).toBe('prelude');
    expect(loupsModule.createState({ players: players.slice(0, 4), settings: {}, now: 0, random }).error.code).toBe('PLAYER_COUNT_MISMATCH');
  });
});

describe('Loups : nuit, jour et victoires', () => {
  it('victoire des villageois : la voyante découvre un rôle, la sorcière sauve, le village élimine le loup', () => {
    const g = partie(CLASSIQUE);
    expect(g.pv('p1').screen).toBe('role');
    expect(g.pv('p1').me.role.nom).toBe('Loup de Malbrume');

    g.toStep('cupidon');
    expect(g.state.narration).toContain('La nuit tombe sur Malbrume');
    g.toStep('voyante');
    expect(moteur.voyante(g.state, 'p4', { targetId: 'p1' }).error.code).toBe('NOT_ALLOWED');
    g.ok(moteur.voyante(g.state, 'p2', { targetId: 'p1' }));
    expect(g.pv('p2').action.result).toEqual({ id: 'p1', name: 'Camille', role: 'loup' });
    expect(g.pv('p2').visions).toEqual([{ night: 1, id: 'p1', name: 'Camille', role: 'loup' }]);
    expect(moteur.voyante(g.state, 'p2', { targetId: 'p3' }).error.code).toBe('NOT_ALLOWED');

    g.toStep('loups');
    expect(moteur.loups(g.state, 'p1', { targetId: 'p1' }).error.code).toBe('NOT_ALLOWED');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p4' }));

    g.toStep('sorciere');
    expect(g.pv('p3').action.victim).toEqual({ id: 'p4', name: 'Inès' });
    g.ok(moteur.potionVie(g.state, 'p3'));

    g.toPhase('aube');
    expect(g.state.announcement.deaths).toEqual([]);
    expect(g.state.narration).toContain("personne n'est mort");
    g.tick();
    expect(g.state.phase).toBe('debat');
    expect(moteur.passerDebat(g.state, 'p2', g.now, g.players).error.code).toBe('NOT_HOST');
    g.ok(moteur.passerDebat(g.state, 'p1', g.now, g.players));
    expect(g.state.phase).toBe('vote');
    expect(g.state.timerDeadline).toBe(g.now + 120_000);

    g.voteAll({ p2: 'p1', p3: 'p1', p4: 'p1', p5: 'p2' });
    expect(g.state.phase).toBe('vote');
    expect(g.pub().vote.voted).toEqual(['p2', 'p3', 'p4', 'p5']);
    g.vote('p1', 'p2');
    // Tous les vivants ont voté : clôture immédiate.
    expect(g.state.phase).toBe('verdict');
    expect(g.state.announcement).toMatchObject({ kind: 'verdict', eliminatedId: 'p1' });
    expect(g.state.announcement.result).toMatchObject({ winnerChoiceId: 'p1', method: 'majority', reason: 'all_voted' });
    expect(g.pub().players.find((p) => p.id === 'p1').role).toBe('loup');
    expect(g.state.narration).toContain('Loup de Malbrume');

    g.tick();
    expect(g.state.over).toBe(true);
    expect(g.state.winner.camp).toBe('villageois');
    expect(g.pub().roles).toEqual(CLASSIQUE);
    expect(moteur.scores(g.state)).toEqual({ p1: 0, p2: 3, p3: 3, p4: 3, p5: 3 });
    for (const s of g.history) expectNoLivingRole(s);
  });

  it('victoire des loups : autant de loups que de villageois', () => {
    const g = partie(CLASSIQUE);
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p4' }));
    g.toPhase('aube');
    expect(g.state.announcement.deaths).toEqual([{ id: 'p4', name: 'Inès', role: 'villageois', cause: 'nuit' }]);
    g.toPhase('vote');
    g.voteAll({ p1: 'p5', p2: 'p5', p3: 'p5', p5: 'p1' });
    expect(g.state.phase).toBe('verdict');
    g.tick();
    expect(g.state.phase).toBe('nuit');
    expect(g.state.night).toBe(2);
    expect(g.state.step).toBe('voyante'); // pas de Cupidon après la première nuit
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p2' }));
    g.toPhase('fin');
    expect(g.state.winner).toEqual({ camp: 'loups', playerIds: ['p1'] });
    expect(g.state.narration).toContain('Les loups ont gagné');
    expect(moteur.scores(g.state)).toEqual({ p1: 3, p2: 0, p3: 0, p4: 0, p5: 0 });
    for (const s of g.history) expectNoLivingRole(s);
  });

  it('victoire des amoureux : seuls survivants, même d\'un loup et d\'un villageois', () => {
    const g = partie(AVEC_CUPIDON, PERSO);
    g.toStep('cupidon');
    expect(moteur.cupidon(g.state, 'p2', { premierId: 'p1', secondId: 'p1' }).error.code).toBe('BAD_REQUEST');
    g.ok(moteur.cupidon(g.state, 'p2', { premierId: 'p1', secondId: 'p5' }));
    expect(moteur.cupidon(g.state, 'p2', { premierId: 'p3', secondId: 'p4' }).error.code).toBe('NOT_ALLOWED');
    expect(g.pv('p1').amoureux).toEqual({ id: 'p5', name: 'Tom' });
    expect(g.pv('p5').amoureux).toEqual({ id: 'p1', name: 'Camille' });
    expect(g.pv('p3').amoureux).toBeUndefined();

    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p2' }));
    g.toPhase('vote');
    g.voteAll({ p1: 'p3', p3: 'p1', p4: 'p3', p5: 'p3' });
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p4' }));
    g.toPhase('chasseur');
    // Le chasseur ne tire pas : le minuteur passe.
    g.tick();
    expect(g.state.over).toBe(true);
    expect(g.state.winner).toEqual({ camp: 'amoureux', playerIds: ['p1', 'p5'] });
    expect(g.pub().lovers).toEqual(['p1', 'p5']);
    expect(moteur.scores(g.state)).toEqual({ p1: 3, p2: 0, p3: 0, p4: 0, p5: 3 });
    for (const s of g.history) expectNoLivingRole(s);
  });

  it('les amoureux meurent ensemble (chagrin), et le chasseur emporte quelqu\'un', () => {
    const g = partie(AVEC_CUPIDON, PERSO);
    g.toStep('cupidon');
    g.ok(moteur.cupidon(g.state, 'p2', { premierId: 'p4', secondId: 'p5' }));
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p2' }));
    g.toPhase('vote');
    // Le village élimine le chasseur p4 : son amoureux p5 meurt de chagrin.
    g.voteAll({ p1: 'p4', p3: 'p4', p4: 'p1', p5: 'p4' });
    expect(g.state.announcement.deaths).toEqual([
      { id: 'p4', name: 'Inès', role: 'chasseur', cause: 'vote' },
      { id: 'p5', name: 'Tom', role: 'villageois', cause: 'chagrin' }
    ]);
    expect(g.state.narration).toContain('chagrin');
    g.tick();
    expect(g.state.phase).toBe('chasseur');
    expect(g.pub().hunterId).toBe('p4');
    // Mort mais en attente de son tir : il ne voit pas les rôles.
    const hunterView = g.pv('p4');
    expect(hunterView.screen).toBe('action');
    expect(hunterView.roles).toBeUndefined();
    expect(hunterView.action.targets.map((t) => t.id)).toEqual(['p1', 'p3']);
    expect(moteur.chasseur(g.state, 'p1', { targetId: 'p3' }, g.now).error.code).toBe('NOT_ALLOWED');
    expect(moteur.chasseur(g.state, 'p4', { targetId: 'p5' }, g.now).error.code).toBe('BAD_REQUEST');
    g.ok(moteur.chasseur(g.state, 'p4', { targetId: 'p1' }, g.now));
    expect(g.state.phase).toBe('tir');
    expect(g.state.announcement.deaths).toEqual([{ id: 'p1', name: 'Camille', role: 'loup', cause: 'chasseur' }]);
    expect(g.pv('p4').screen).toBe('spectateur');
    g.tick();
    expect(g.state.winner.camp).toBe('villageois');
  });

  it('chasseur tué la nuit : il tire à l\'aube, avant le débat', () => {
    const g = partie(AVEC_CUPIDON, PERSO);
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p4' }));
    g.toPhase('aube');
    expect(g.pv('p4').screen).toBe('jour'); // pas encore spectateur
    expect(g.pv('p4').roles).toBeUndefined();
    g.tick();
    expect(g.state.phase).toBe('chasseur');
    g.ok(moteur.chasseur(g.state, 'p4', { targetId: 'p3' }, g.now));
    g.tick();
    expect(g.state.phase).toBe('debat');
    expect(g.state.alive).toMatchObject({ p3: false, p4: false });
  });
});

describe('Loups : potions de la sorcière', () => {
  it('la sorcière connaît la victime ; vie et mort servent une fois chacune', () => {
    const g = partie(CLASSIQUE);
    g.toStep('sorciere');
    expect(moteur.potionVie(g.state, 'p4').error.code).toBe('NOT_ALLOWED');
    // Personne n'a voté chez les loups : victime tirée au hasard, connue de la sorcière seule.
    const victim = g.state.victimId;
    expect(victim).toBeTruthy();
    expect(g.pv('p3').action.victim.id).toBe(victim);
    expect(JSON.stringify(g.pv('p4'))).not.toContain('victim');
    g.ok(moteur.potionVie(g.state, 'p3'));
    expect(moteur.potionVie(g.state, 'p3').error.code).toBe('NOT_ALLOWED');
    g.ok(moteur.potionMort(g.state, 'p3', { targetId: 'p5' }));
    expect(moteur.potionMort(g.state, 'p3', { targetId: 'p4' }).error.code).toBe('NOT_ALLOWED');
    g.toPhase('aube');
    expect(g.state.announcement.deaths.map((d) => d.id)).toEqual(['p5']);
    expect(g.state.announcement.deaths[0].cause).toBe('nuit'); // la sorcière n'est pas trahie
    expect(g.pv('p3').potions).toEqual({ vie: false, mort: false });

    g.toPhase('vote');
    g.voteAll({ p1: 'p4', p2: 'p4', p3: 'p4', p4: 'p1' });
    g.toStep('sorciere');
    expect(moteur.potionVie(g.state, 'p3').error.code).toBe('NOT_ALLOWED');
    expect(moteur.potionMort(g.state, 'p3', { targetId: 'p1' }).error.code).toBe('NOT_ALLOWED');
  });

  it('les loups votent ensemble et voient les votes des autres loups', () => {
    const roles = { p1: 'loup', p2: 'loup', p3: 'sorciere', p4: 'villageois', p5: 'villageois', p6: 'villageois', p7: 'villageois' };
    const g = partie(roles, { composition: 'personnalisee', loups: 2, voyante: false, sorciere: true, chasseur: false, cupidon: false });
    expect(g.pv('p1').meute.map((w) => w.id)).toEqual(['p1', 'p2']);
    expect(g.pv('p3').meute).toBeUndefined();
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p4' }));
    const seen = g.pv('p2').action;
    expect(seen.ballots).toEqual([
      { wolfId: 'p1', name: 'Camille', targetId: 'p4' },
      { wolfId: 'p2', name: 'Sacha', targetId: null }
    ]);
    expect(g.pv('p4').screen).toBe('nuit');
    expect(g.pv('p4').action).toBeUndefined();
    g.ok(moteur.loups(g.state, 'p2', { targetId: 'p5' }));
    g.ok(moteur.loups(g.state, 'p2', { targetId: 'p4' })); // il change d'avis
    // Même unanimes, les loups ne raccourcissent pas la nuit.
    expect(g.state.step).toBe('loups');
    g.tick();
    expect(g.state.victimId).toBe('p4');
    expect(g.state.wolfVote.result.method).toBe('majority');
  });
});

describe('Loups : spectateurs', () => {
  it('les morts voient tous les rôles mais n\'agissent plus', () => {
    const g = partie(CLASSIQUE);
    g.toStep('loups');
    g.ok(moteur.loups(g.state, 'p1', { targetId: 'p2' }));
    g.toPhase('debat');
    const view = g.pv('p2');
    expect(view.screen).toBe('spectateur');
    expect(view.roles.map((r) => [r.id, r.roleId])).toEqual(Object.entries(CLASSIQUE));
    g.ok(moteur.passerDebat(g.state, 'p1', g.now, g.players));
    expect(g.pv('p2').screen).toBe('spectateur');
    expect(moteur.voteJour(g.state, 'p2', { targetId: 'p1' }, g.now, ALEA, g.players).error.code).toBe('NOT_ALLOWED');
    expect(g.pub().vote.choices.map((c) => c.id)).toEqual(['p1', 'p3', 'p4', 'p5']);
    // La voyante morte n'agit plus la nuit, mais l'étape a lieu quand même.
    g.voteAll({ p1: 'p4', p3: 'p4', p4: 'p1', p5: 'p4' });
    g.toStep('voyante');
    expect(moteur.voyante(g.state, 'p2', { targetId: 'p1' }).error.code).toBe('NOT_ALLOWED');
    expect(g.pv('p2').screen).toBe('spectateur');
  });

  it('un absent ne bloque pas le vote du jour', () => {
    const g = partie(CLASSIQUE);
    g.toStep('sorciere');
    g.ok(moteur.potionVie(g.state, 'p3')); // personne ne meurt cette nuit
    g.toPhase('vote');
    g.voteAll({ p1: 'p2', p2: 'p1', p3: 'p1', p4: 'p1' });
    const players = g.players.map((p) => (p.id === 'p5' ? { ...p, connected: false, away: true } : p));
    const next = moteur.playersChanged(g.state, g.now, ALEA, players);
    expect(next.phase).toBe('verdict');
    expect(next.announcement.eliminatedId).toBe('p1');
  });
});

describe('Loups : timing constant de la nuit', () => {
  /** Échéances de chaque étape de la nuit `n`, relatives au début de la nuit. */
  function nightSchedule(g, n) {
    g.until((s) => s.phase === 'nuit' && s.night === n);
    const start = g.now;
    const out = [];
    while (g.state.phase === 'nuit' && g.state.night === n) {
      out.push([g.state.step, g.state.timerDeadline - start]);
      g.tick();
    }
    out.push(['fin', g.now - start]);
    return out;
  }

  it('la durée des étapes ne dépend ni des rôles présents ni des actions faites', () => {
    const settings = { nuitSecondes: 20 };
    const perso = { ...PERSO, nuitSecondes: 20 };

    // A : composition classique, personne n'agit.
    const a = partie(CLASSIQUE, settings);
    const passive = nightSchedule(a, 1);

    // B : composition classique, tout le monde agit tôt.
    const b = partie(CLASSIQUE, settings);
    b.until((s) => s.phase === 'nuit');
    const actions = {
      voyante: () => b.ok(moteur.voyante(b.state, 'p2', { targetId: 'p1' })),
      loups: () => b.ok(moteur.loups(b.state, 'p1', { targetId: 'p4' })),
      sorciere: () => b.ok(moteur.potionVie(b.state, 'p3'))
    };
    const active = [];
    const start = b.now;
    while (b.state.phase === 'nuit') {
      const deadlineBefore = b.state.timerDeadline;
      actions[b.state.step]?.();
      expect(b.state.timerDeadline).toBe(deadlineBefore); // une action ne déplace pas l'échéance
      active.push([b.state.step, b.state.timerDeadline - start]);
      b.tick();
    }
    active.push(['fin', b.now - start]);

    // C : avec Cupidon, chasseur, sans voyante.
    const c = partie(AVEC_CUPIDON, perso);
    c.until((s) => s.phase === 'nuit');
    c.ok(moteur.cupidon(c.state, 'p2', { premierId: 'p4', secondId: 'p5' }));
    c.toStep('voyante');
    const withCupidon = nightSchedule(c, 1);

    expect(active).toEqual(passive);
    expect(passive).toEqual([
      ['cupidon', 20_000],
      ['voyante', 40_000],
      ['loups', 60_000],
      ['sorciere', 80_000],
      ['fin', 80_000]
    ]);
    // C a été relevé à partir de l'étape voyante : mêmes échéances relatives.
    expect(withCupidon.map(([, t]) => t)).toEqual([20_000, 40_000, 60_000, 60_000]);

    // Nuits suivantes : voyante morte ou vivante, même durée.
    const d = partie(CLASSIQUE, settings);
    d.toStep('loups');
    d.ok(moteur.loups(d.state, 'p1', { targetId: 'p2' })); // la voyante meurt
    d.toPhase('vote');
    d.voteAll({ p1: 'p4', p3: 'p4', p4: 'p1', p5: 'p4' });
    const e = partie(CLASSIQUE, settings);
    e.toStep('loups');
    e.ok(moteur.loups(e.state, 'p1', { targetId: 'p5' }));
    e.toPhase('vote');
    e.voteAll({ p1: 'p4', p2: 'p4', p3: 'p4', p4: 'p1' });
    expect(nightSchedule(d, 2)).toEqual(nightSchedule(e, 2));
  });

  it('les téléphones inactifs reçoivent un écran neutre identique, avec la même échéance', () => {
    const g = partie(CLASSIQUE);
    g.until((s) => s.phase === 'nuit');
    while (g.state.phase === 'nuit') {
      const views = g.state.playerIds.map((id) => g.pv(id));
      for (const v of views) expect(v.deadline).toBe(g.state.timerDeadline);
      const neutral = views.filter((v) => v.screen === 'nuit').map(({ me, meute, visions, potions, ...rest }) => rest);
      expect(neutral.length).toBeGreaterThanOrEqual(3);
      for (const v of neutral) expect(v).toEqual(neutral[0]);
      expect(Object.keys(neutral[0]).sort()).toEqual(['day', 'deadline', 'night', 'phase', 'screen', 'step']);
      expectNoLivingRole(g.state);
      g.tick();
    }
  });
});
