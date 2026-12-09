// Moteur pur de Meurtre au manoir (packages/games/manoir/moteur.js) : distribution, déplacements,
// hypothèse, ordre de réfutation, choix de la carte, accusations juste et fausse, joueur éliminé
// qui réfute encore, fin quand tous sont éliminés, et absence de secret dans la vue publique.
import { describe, it, expect } from 'vitest';
import * as moteur from '../manoir/moteur.js';
import manoirModule from '../manoir/index.js';
import { checkGameModule } from '../../server/src/games.js';

const NOMS = { p1: 'Camille', p2: 'Sacha', p3: 'Noé', p4: 'Inès', p5: 'Tom', p6: 'Lou', p7: 'Malo' };
const IDS = ['p1', 'p2', 'p3', 'p4'];
const SOLUTION = { suspect: 'leon', arme: 'piolet', piece: 'cave' };
const MAINS = {
  p1: ['helene', 'tisonnier', 'cuisine', 'serre', 'chapelle'],
  p2: ['bastien', 'digitaline', 'bibliotheque', 'grand-hall', 'trophees'],
  p3: ['margaux', 'secateur', 'observatoire', 'carafe'],
  p4: ['florentin', 'capucine', 'presse-papier', 'salon-musique']
};
const PIONS = { p1: 'helene', p2: 'leon', p3: 'bastien', p4: 'margaux' };

const joueurs = (ids) => ids.map((id) => ({ id, name: NOMS[id], connected: true, away: false, isHost: id === 'p1' }));

/** Aléa qui donne, à chaque lancer, les valeurs de dé demandées (1 à 6), en boucle. */
function des(...valeurs) {
  let i = 0;
  return () => {
    const v = valeurs[i % valeurs.length];
    i += 1;
    return (v - 1) / 6 + 0.01;
  };
}

/** Aléa déterministe (mulberry32). */
function graine(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Partie à 4 avec solution, mains, pions et premier joueur imposés. */
function partie(settings = {}) {
  const r = moteur.createGame({ players: joueurs(IDS), settings, now: 0, random: () => 0, solution: SOLUTION, mains: MAINS, pions: PIONS, premierId: 'p1' });
  if (r.error) throw new Error(r.error.message);
  return r.state;
}

function ok(r) {
  if (r.error) throw new Error(`${r.error.code} : ${r.error.message}`);
  return r.state;
}

/** Place un pion dans une pièce, appelé (il peut y formuler une hypothèse dès le début de son tour). */
function dansPiece(state, joueurId, pieceId) {
  return {
    ...state,
    positions: { ...state.positions, [state.pions[joueurId]]: { piece: pieceId } },
    appeles: { ...state.appeles, [joueurId]: true }
  };
}

const tout = (vue) => JSON.stringify(vue);

describe('Meurtre au manoir : module', () => {
  it('respecte le contrat de module, de 3 à 6 joueurs', () => {
    expect(checkGameModule(manoirModule)).toEqual([]);
    expect(manoirModule).toMatchObject({ id: 'manoir', name: 'Meurtre au manoir', minPlayers: 3, maxPlayers: 6 });
  });

  it('refuse moins de 3 ou plus de 6 joueurs', () => {
    const random = graine(1);
    expect(manoirModule.createState({ players: joueurs(['p1', 'p2']), settings: {}, now: 0, random }).error.code).toBe('PLAYER_COUNT_MISMATCH');
    expect(manoirModule.createState({ players: joueurs(Object.keys(NOMS)), settings: {}, now: 0, random }).error.code).toBe('PLAYER_COUNT_MISMATCH');
  });
});

describe('Meurtre au manoir : distribution', () => {
  for (const n of [3, 4, 5, 6]) {
    it(`${n} joueurs : une solution (suspect, arme, pièce) et le reste distribué sans doublon`, () => {
      const ids = Object.keys(NOMS).slice(0, n);
      const { state } = moteur.createGame({ players: joueurs(ids), now: 0, random: graine(n * 11) });
      const { solution, mains } = state;
      expect(moteur.carte(solution.suspect).type).toBe('suspect');
      expect(moteur.carte(solution.arme).type).toBe('arme');
      expect(moteur.carte(solution.piece).type).toBe('piece');

      const distribuees = ids.flatMap((id) => mains[id]);
      expect(new Set(distribuees).size).toBe(distribuees.length);
      expect(distribuees).toHaveLength(moteur.CARTES.size - 3);
      for (const c of Object.values(solution)) expect(distribuees).not.toContain(c);
      const tailles = ids.map((id) => mains[id].length);
      expect(Math.max(...tailles) - Math.min(...tailles)).toBeLessThanOrEqual(1);

      // Chaque joueur a un pion différent, posé sur sa case de départ.
      expect(new Set(ids.map((id) => state.pions[id])).size).toBe(n);
      expect(state.phase).toBe('tour');
      expect(ids).toContain(state.tour.joueurId);
      expect(state.tour.etape).toBe('debut');
    });
  }

  it("la solution change d'une partie à l'autre", () => {
    const solutions = new Set();
    for (let s = 1; s <= 20; s += 1) {
      const { state } = moteur.createGame({ players: joueurs(IDS), now: 0, random: graine(s) });
      solutions.add(JSON.stringify(state.solution));
    }
    expect(solutions.size).toBeGreaterThan(5);
  });

  it('refuse des mains imposées incohérentes', () => {
    const r = moteur.createGame({ players: joueurs(IDS), now: 0, random: () => 0, solution: SOLUTION, mains: { ...MAINS, p4: ['florentin'] } });
    expect(r.error.code).toBe('BAD_REQUEST');
  });
});

describe('Meurtre au manoir : déplacements', () => {
  const depart = () => partie().positions;

  it('pièces accessibles selon le dé : la cuisine à 3, la bibliothèque à 5', () => {
    const p = depart();
    expect(moteur.destinations(p, 'helene', 2).pieces).toEqual([]);
    expect(moteur.destinations(p, 'helene', 3).pieces).toEqual(['cuisine']);
    expect(moteur.destinations(p, 'helene', 5).pieces).toEqual(['cuisine', 'bibliotheque']);
    // Jusqu'à 2 cases de couloir ((8,1) est déjà la bibliothèque).
    expect(moteur.destinations(p, 'helene', 2).cases).toEqual([
      { x: 7, y: 1 },
      { x: 6, y: 2 },
      { x: 7, y: 2 },
      { x: 6, y: 3 }
    ]);
  });

  it('un pion sur le couloir bloque le passage', () => {
    const p = { ...depart(), leon: { x: 6, y: 2 }, bastien: { x: 7, y: 1 } };
    expect(moteur.destinations(p, 'helene', 6)).toEqual({ cases: [], pieces: [] });
  });

  it("on sort d'une pièce par ses portes, sans pouvoir y revenir dans le même déplacement", () => {
    const p = { ...depart(), helene: { piece: 'cuisine' } };
    const d = moteur.destinations(p, 'helene', 1);
    expect(d.cases).toEqual([{ x: 6, y: 3 }, { x: 3, y: 6 }]);
    expect(d.pieces).toEqual([]);
    expect(moteur.destinations(p, 'helene', 12).pieces).not.toContain('cuisine');
  });

  it('LANCER puis DEPLACER : seules les destinations du dé sont acceptées', () => {
    let s = partie();
    expect(moteur.lancer(s, 'p2', des(3)).error.code).toBe('NOT_ALLOWED');
    expect(moteur.deplacer(s, 'p1', { pieceId: 'cuisine' }).error.code).toBe('WRONG_PHASE');
    s = ok(moteur.lancer(s, 'p1', des(3)));
    expect(s.tour).toMatchObject({ etape: 'deplacement', de: 3 });
    expect(s.tour.destinations.pieces).toEqual(['cuisine']);
    expect(moteur.publicView(s).tour.destinations.pieces).toEqual(['cuisine']);
    expect(moteur.lancer(s, 'p1', des(3)).error.code).toBe('WRONG_PHASE');
    expect(moteur.deplacer(s, 'p1', { pieceId: 'bibliotheque' }).error.code).toBe('BAD_REQUEST');
    expect(moteur.deplacer(s, 'p1', { x: 10, y: 6 }).error.code).toBe('BAD_REQUEST');
    s = ok(moteur.deplacer(s, 'p1', { pieceId: 'cuisine' }));
    expect(s.positions.helene).toEqual({ piece: 'cuisine' });
    expect(s.tour.etape).toBe('hypothese');
    expect(moteur.privateView(s, 'p1').actions).toEqual(['HYPOTHESE', 'FINIR_TOUR', 'ACCUSER']);
  });

  it('deux dés : la valeur est la somme', () => {
    const s = ok(moteur.lancer(partie({ des: 2 }), 'p1', des(4, 6)));
    expect(s.tour.de).toBe(10);
  });

  it("s'arrêter dans un couloir : pas d'hypothèse, le tour se termine", () => {
    let s = ok(moteur.lancer(partie(), 'p1', des(2)));
    s = ok(moteur.deplacer(s, 'p1', { x: 6, y: 3 }));
    expect(s.positions.helene).toEqual({ x: 6, y: 3 });
    expect(s.tour.etape).toBe('apres');
    expect(moteur.hypothese(s, 'p1', { suspectId: 'leon', armeId: 'piolet' }).error.code).toBe('WRONG_PHASE');
    s = ok(moteur.finirTour(s, 'p1', 1000));
    expect(s.tour).toMatchObject({ joueurId: 'p2', etape: 'debut' });
    expect(s.timerDeadline).toBe(1000 + 120_000);
  });

  it('passage secret : de la cave à l\'observatoire, puis hypothèse possible', () => {
    let s = partie();
    expect(moteur.passage(s, 'p1').error.code).toBe('NOT_ALLOWED');
    s = { ...s, positions: { ...s.positions, helene: { piece: 'cave' } } };
    expect(moteur.privateView(s, 'p1').actions).toContain('PASSAGE');
    s = ok(moteur.passage(s, 'p1'));
    expect(s.positions.helene).toEqual({ piece: 'observatoire' });
    expect(s.tour.etape).toBe('hypothese');
    expect(moteur.passageDepuis('cuisine')).toBe('trophees');
    expect(moteur.passageDepuis('bibliotheque')).toBeNull();
  });
});

describe('Meurtre au manoir : hypothèse et réfutation', () => {
  it("le premier joueur, dans l'ordre, qui a une carte doit réfuter (les autres sont sautés)", () => {
    // Cuisine (p1), Margaux (p3), sécateur (p3) : p2 n'a rien, p3 réfute, p4 n'est pas interrogé.
    let s = dansPiece(partie(), 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'secateur' }, 500));
    expect(s.phase).toBe('refutation');
    expect(s.refutation).toMatchObject({ enqueteurId: 'p1', refuteurId: 'p3', statut: 'attente', hypothese: { suspect: 'margaux', arme: 'secateur', piece: 'cuisine' } });
    expect(s.annonce).toBe('Noé doit montrer une carte à Camille.');
    // Le pion du suspect nommé est amené dans la pièce, son joueur est « appelé ».
    expect(s.positions.margaux).toEqual({ piece: 'cuisine' });
    expect(s.appeles.p4).toBe(true);
    expect(s.timerDeadline).toBe(500 + 45_000);
  });

  it("l'ordre de réfutation repart après l'enquêteur et fait le tour de la table", () => {
    const s = partie();
    expect(moteur.ordreRefutation(s, 'p1')).toEqual(['p2', 'p3', 'p4']);
    expect(moteur.ordreRefutation(s, 'p3')).toEqual(['p4', 'p1', 'p2']);
    // p3 enquête au grand hall sur Hélène et le tisonnier : p4 n'a rien, p1 réfute avant p2.
    let t = ok(moteur.finirTour(s, 'p1'));
    t = ok(moteur.finirTour(t, 'p2'));
    t = dansPiece(t, 'p3', 'grand-hall');
    t = ok(moteur.hypothese(t, 'p3', { suspectId: 'helene', armeId: 'tisonnier' }));
    expect(t.refutation.refuteurId).toBe('p1');
    expect(moteur.privateView(t, 'p1').aRefuter.cartesPossibles.map((c) => c.id)).toEqual(['helene', 'tisonnier']);
  });

  it('le réfuteur choisit la carte ; elle ne va qu\'à l\'enquêteur', () => {
    let s = dansPiece(partie(), 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'secateur' }));
    expect(moteur.montrer(s, 'p4', { carteId: 'florentin' }).error.code).toBe('NOT_ALLOWED');
    expect(moteur.montrer(s, 'p3', { carteId: 'observatoire' }).error.code).toBe('BAD_REQUEST');
    expect(moteur.montrer(s, 'p3', { carteId: 'leon' }).error.code).toBe('BAD_REQUEST');
    expect(moteur.finirTour(s, 'p1').error.code).toBe('WRONG_PHASE');
    s = ok(moteur.montrer(s, 'p3', { carteId: 'secateur' }, 2000));

    expect(s.phase).toBe('tour');
    expect(s.tour).toMatchObject({ joueurId: 'p1', etape: 'apres' });
    expect(s.annonce).toBe('Noé a montré une carte à Camille.');
    // Enquêteur : il voit la carte et la garde dans ses notes.
    const enqueteur = moteur.privateView(s, 'p1');
    expect(enqueteur.carteMontree).toEqual({ numero: 1, parId: 'p3', carte: { id: 'secateur', type: 'arme', nom: 'Le sécateur' } });
    expect(enqueteur.notes.map((n) => n.carte.id)).toEqual(['secateur']);
    // Réfuteur : il sait ce qu'il a montré.
    expect(moteur.privateView(s, 'p3').montrees).toEqual([{ numero: 1, aId: 'p1', carte: { id: 'secateur', type: 'arme', nom: 'Le sécateur' } }]);
    // Les autres et la télé : seulement « Noé a montré une carte à Camille ».
    for (const id of ['p2', 'p4']) {
      const v = moteur.privateView(s, id);
      expect(v.carteMontree).toBeNull();
      expect(v.notes).toEqual([]);
      expect(v.montrees).toEqual([]);
    }
    const pub = moteur.publicView(s);
    expect(pub.refutation).toEqual({ numero: 1, enqueteurId: 'p1', hypothese: { suspect: 'margaux', arme: 'secateur', piece: 'cuisine' }, refuteurId: 'p3', statut: 'montree' });
    expect(pub.historique.at(-1)).toEqual({ type: 'hypothese', numero: 1, enqueteurId: 'p1', hypothese: { suspect: 'margaux', arme: 'secateur', piece: 'cuisine' }, refuteurId: 'p3' });
    expect(tout(pub)).not.toMatch(/"carte"|"main"|carteMontree/);
  });

  it("le réfuteur qui ne choisit pas : une de ses cartes est tirée à l'échéance", () => {
    let s = dansPiece(partie(), 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'secateur' }));
    expect(moteur.timeout(s, 'perime', 45_000, () => 0)).toBeNull();
    s = moteur.timeout(s, s.timer.id, 45_000, () => 0.99);
    expect(s.refutation).toMatchObject({ statut: 'montree', refuteurId: 'p3', carte: 'secateur' });
    expect(moteur.privateView(s, 'p1').carteMontree.carte.id).toBe('secateur');
  });

  it("personne n'a pu réfuter", () => {
    // Léon, le piolet, la cave : la solution elle-même.
    let s = dansPiece(partie(), 'p1', 'cave');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'leon', armeId: 'piolet' }));
    expect(s.phase).toBe('tour');
    expect(s.tour.etape).toBe('apres');
    expect(s.refutation).toMatchObject({ refuteurId: null, statut: 'personne' });
    expect(s.annonce).toBe("Personne n'a pu réfuter.");
    expect(moteur.publicView(s).historique.at(-1).refuteurId).toBeNull();
    // Le pion de Léon (p2) est amené à la cave : p2 pourra y formuler une hypothèse sans lancer.
    s = ok(moteur.finirTour(s, 'p1'));
    expect(moteur.privateView(s, 'p2').actions).toEqual(['LANCER', 'PASSAGE', 'HYPOTHESE', 'FINIR_TOUR', 'ACCUSER']);
  });

  it("refuse une hypothèse hors d'une pièce ou avec des éléments inconnus", () => {
    const s = partie();
    expect(moteur.hypothese(s, 'p1', { suspectId: 'leon', armeId: 'piolet' }).error.code).toBe('WRONG_PHASE');
    const t = dansPiece(s, 'p1', 'cuisine');
    expect(moteur.hypothese(t, 'p1', { suspectId: 'aristide', armeId: 'piolet' }).error.code).toBe('BAD_REQUEST');
    expect(moteur.hypothese(t, 'p1', { suspectId: 'leon', armeId: 'cuisine' }).error.code).toBe('BAD_REQUEST');
    expect(moteur.hypothese(t, 'p2', { suspectId: 'leon', armeId: 'piolet' }).error.code).toBe('NOT_ALLOWED');
  });
});

describe('Meurtre au manoir : accusations', () => {
  it('accusation juste : le joueur gagne, la solution est dévoilée', () => {
    let s = partie();
    // À tout moment : ici pendant le tour de p1, c'est p3 qui accuse.
    s = ok(moteur.accuser(s, 'p3', { suspectId: 'leon', armeId: 'piolet', pieceId: 'cave' }));
    expect(s.over).toBe(true);
    expect(s.gagnantId).toBe('p3');
    expect(s.timer).toBeNull();
    const pub = moteur.publicView(s);
    expect(pub.solution).toEqual(SOLUTION);
    expect(pub.historique.at(-1)).toMatchObject({ type: 'accusation', joueurId: 'p3', juste: true });
    expect(moteur.scores(s)).toEqual({ p1: 0, p2: 0, p3: 3, p4: 0 });
    expect(moteur.lancer(s, 'p1', des(3)).error.code).toBe('WRONG_PHASE');
  });

  it("accusation fausse : éliminé de l'enquête, son tour passe, il ne joue plus", () => {
    let s = partie();
    expect(moteur.accuser(s, 'p1', { suspectId: 'leon', armeId: 'piolet' }).error.code).toBe('BAD_REQUEST');
    s = ok(moteur.accuser(s, 'p1', { suspectId: 'helene', armeId: 'piolet', pieceId: 'cave' }, 3000));
    expect(s.over).toBe(false);
    expect(s.elimines.p1).toBe(true);
    expect(s.tour).toMatchObject({ joueurId: 'p2', etape: 'debut' });
    expect(s.annonce).toBe("Fausse accusation : Camille quitte l'enquête, mais continuera à réfuter.");
    expect(moteur.publicView(s).joueurs[0]).toMatchObject({ id: 'p1', elimine: true });
    expect(moteur.publicView(s).solution).toBeNull();
    expect(moteur.privateView(s, 'p1').solution).toBeUndefined();
    expect(moteur.accuser(s, 'p1', SOLUTION).error.code).toBe('NOT_ALLOWED');
    expect(moteur.privateView(s, 'p1').actions).toEqual([]);
    // Son tour est sauté : après p4, on revient à p2.
    s = ok(moteur.finirTour(s, 'p2'));
    s = ok(moteur.finirTour(s, 'p3'));
    s = ok(moteur.finirTour(s, 'p4'));
    expect(s.tour.joueurId).toBe('p2');
  });

  it('le joueur éliminé réfute encore', () => {
    let s = ok(moteur.accuser(partie(), 'p2', { suspectId: 'helene', armeId: 'piolet', pieceId: 'cave' }));
    expect(s.tour.joueurId).toBe('p1');
    // p1 enquête sur Bastien et la digitaline (cartes de p2, éliminé) : p2 doit réfuter.
    s = dansPiece(s, 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'bastien', armeId: 'digitaline' }));
    expect(s.refutation.refuteurId).toBe('p2');
    expect(moteur.privateView(s, 'p2').actions).toEqual(['MONTRER']);
    s = ok(moteur.montrer(s, 'p2', { carteId: 'digitaline' }));
    expect(moteur.privateView(s, 'p1').carteMontree).toMatchObject({ parId: 'p2', carte: { id: 'digitaline' } });
  });

  it('accusation fausse de l\'enquêteur pendant sa réfutation : la réfutation est abandonnée', () => {
    let s = dansPiece(partie(), 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'secateur' }));
    s = ok(moteur.accuser(s, 'p1', { suspectId: 'margaux', armeId: 'secateur', pieceId: 'cuisine' }));
    expect(s.phase).toBe('tour');
    expect(s.refutation).toBeNull();
    expect(s.tour.joueurId).toBe('p2');
    expect(s.notes.p1).toEqual([]);
  });

  it('tous éliminés : fin de partie sans gagnant', () => {
    let s = partie();
    const faux = { suspectId: 'helene', armeId: 'piolet', pieceId: 'cave' };
    for (const id of ['p1', 'p2', 'p3']) s = ok(moteur.accuser(s, id, faux));
    expect(s.over).toBe(false);
    s = ok(moteur.accuser(s, 'p4', faux));
    expect(s.over).toBe(true);
    expect(s.gagnantId).toBeNull();
    expect(moteur.publicView(s).solution).toEqual(SOLUTION);
    expect(moteur.scores(s)).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });
});

describe('Meurtre au manoir : minuteurs, départs et secrets', () => {
  it('tour écoulé : le joueur suivant prend la main', () => {
    let s = partie();
    s = moteur.timeout(s, s.timer.id, 120_000, () => 0);
    expect(s.tour).toMatchObject({ joueurId: 'p2', etape: 'debut' });
    expect(s.timerDeadline).toBe(240_000);
  });

  it('un joueur parti : son tour passe, sa carte est montrée pour lui', () => {
    let s = dansPiece(partie(), 'p1', 'cuisine');
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'secateur' }));
    s = moteur.playersChanged(s, 100, () => 0, joueurs(['p1', 'p2', 'p4']));
    expect(s.refutation).toMatchObject({ statut: 'montree', refuteurId: 'p3', carte: 'margaux' });
    s = ok(moteur.finirTour(s, 'p1'));
    s = ok(moteur.finirTour(s, 'p2'));
    expect(s.tour.joueurId).toBe('p4');
    expect(moteur.playersChanged(s, 100, () => 0, joueurs(['p1', 'p2', 'p4']))).toBeNull();
  });

  it('un joueur coupé au-delà du délai de grâce (away) : son tour passe tout de suite ; il reprend sa place à son retour', () => {
    let s = partie();
    expect(s.tour.joueurId).toBe('p1');
    const coupe = joueurs(['p1', 'p2', 'p3', 'p4']).map((p) => (p.id === 'p1' ? { ...p, connected: false, away: true } : p));
    // Coupé mais encore dans le délai de grâce : rien ne change.
    const enGrace = joueurs(['p1', 'p2', 'p3', 'p4']).map((p) => (p.id === 'p1' ? { ...p, connected: false } : p));
    expect(moteur.playersChanged(s, 100, () => 0, enGrace)).toBeNull();
    s = moteur.playersChanged(s, 100, () => 0, coupe);
    expect(s.partis).toEqual({ p1: true });
    expect(s.tour.joueurId).toBe('p2');
    // De retour : il n'est plus sauté.
    s = moteur.playersChanged(s, 200, () => 0, joueurs(['p1', 'p2', 'p3', 'p4']));
    expect(s.partis).toEqual({});
    s = ok(moteur.finirTour(s, 'p2'));
    s = ok(moteur.finirTour(s, 'p3'));
    s = ok(moteur.finirTour(s, 'p4'));
    expect(s.tour.joueurId).toBe('p1');
  });

  it("la vue publique ne contient jamais la solution ni les mains avant la fin ; chaque vue privée ne contient que la main de son joueur", () => {
    let s = dansPiece(partie(), 'p1', 'cuisine');
    const etats = [s];
    s = ok(moteur.hypothese(s, 'p1', { suspectId: 'margaux', armeId: 'carafe' }));
    etats.push(s);
    s = ok(moteur.montrer(s, 'p3', { carteId: 'carafe' }));
    etats.push(s);
    for (const e of etats) {
      const pub = tout(moteur.publicView(e));
      expect(pub).not.toMatch(/"solution":\{|"main"|"mains"|"carte"|"notes"|"montrees"/);
      expect(moteur.publicView(e).solution).toBeNull();
      for (const id of IDS) {
        const v = moteur.privateView(e, id);
        // Chaque joueur ne voit que sa propre main, jamais la solution.
        expect(v.main.map((c) => c.id)).toEqual(MAINS[id]);
        expect(v.solution).toBeUndefined();
        expect(tout(v)).not.toContain('"solution"');
      }
    }
    // La télé ne connaît que le nombre de cartes de chacun.
    expect(moteur.publicView(s).joueurs.map((j) => j.nbCartes)).toEqual([5, 5, 4, 4]);
  });
});
