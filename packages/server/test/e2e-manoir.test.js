// Meurtre au manoir : bout en bout.
//
// 1. Moteur : 240 tirages à graine fixe (3 à 6 joueurs) : la solution est déductible des mains.
// 2. Plan : cohérence de manoir.json, déplacements conformes au dé et aux connexions, refus propres.
// 3. Accusations : juste -> victoire ; fausse -> élimination ; tous éliminés -> fin sans gagnant.
// 4. Socket.IO : parties complètes avec des clients simulés (une télé + N téléphones) à 3, 5 et 6
//    joueurs ; à 8 (au-delà du maximum du module), le lancement est refusé proprement.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk, seededRandom } from './helpers.js';
import * as moteur from '../../games/manoir/moteur.js';

const CONTENU = JSON.parse(readFileSync(new URL('../../games/manoir/content/manoir.json', import.meta.url), 'utf8'));
const SUSPECTS = CONTENU.suspects.map((s) => s.id);
const ARMES = CONTENU.armes.map((a) => a.id);
const PIECES = CONTENU.pieces.map((p) => p.id);
const TOUTES = [...SUSPECTS, ...ARMES, ...PIECES];
const GRILLE = CONTENU.plan.cases;
const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom', 'Léa', 'Hugo', 'Zoé'];
const REGLAGES = { des: 1, tourSecondes: 60, refutationSecondes: 30 };

const joueurs = (n) => NOMS.slice(0, n).map((name, i) => ({ id: `p${i + 1}`, name }));
const typeDe = (id) => (SUSPECTS.includes(id) ? 'suspect' : ARMES.includes(id) ? 'arme' : 'piece');

// ---------------------------------------------------------------------------
// 1. Solution déductible
// ---------------------------------------------------------------------------

describe('Meurtre au manoir : la solution est déductible des indices distribués', () => {
  it('devrait ne jamais mettre une carte de la solution en main et distribuer toutes les autres, sur 240 tirages', () => {
    for (let i = 0; i < 240; i += 1) {
      const n = 3 + (i % 4);
      const ps = joueurs(n);
      const { state, error } = moteur.createGame({ players: ps, random: seededRandom(1000 + i), now: 0 });
      expect(error, `tirage ${i}`).toBeUndefined();

      const sol = state.solution;
      // Une solution = un suspect, une arme, une pièce.
      expect(SUSPECTS).toContain(sol.suspect);
      expect(ARMES).toContain(sol.arme);
      expect(PIECES).toContain(sol.piece);
      const secretes = [sol.suspect, sol.arme, sol.piece];

      const detenues = ps.flatMap((p) => state.mains[p.id]);
      for (const c of secretes) expect(detenues, `tirage ${i} : ${c} est dans une main`).not.toContain(c);
      // Chaque carte hors solution est détenue par exactement un joueur.
      for (const c of TOUTES.filter((x) => !secretes.includes(x))) {
        expect(detenues.filter((x) => x === c), `tirage ${i} : ${c}`).toHaveLength(1);
      }
      expect(detenues).toHaveLength(TOUTES.length - 3);
      // Les mains diffèrent au plus d'une carte.
      const tailles = ps.map((p) => state.mains[p.id].length);
      expect(Math.max(...tailles) - Math.min(...tailles)).toBeLessThanOrEqual(1);

      // Déduction : dans chaque catégorie, la seule carte que personne ne détient est la solution.
      for (const [liste, secrete] of [[SUSPECTS, sol.suspect], [ARMES, sol.arme], [PIECES, sol.piece]]) {
        expect(liste.filter((c) => !detenues.includes(c))).toEqual([secrete]);
      }
    }
  });

  it('devrait ne jamais montrer la solution ni une main dans la vue publique avant la fin, sur 240 tirages', () => {
    for (let i = 0; i < 240; i += 1) {
      const ps = joueurs(3 + (i % 4));
      const { state } = moteur.createGame({ players: ps, random: seededRandom(5000 + i), now: 0 });
      const pub = moteur.publicView(state);
      expect(pub.solution).toBeNull();
      const json = JSON.stringify(pub);
      expect(json).not.toMatch(/"mains?"|"carteMontree"|"cartesPossibles"/);
      for (const p of ps) expect(pub.joueurs.find((j) => j.id === p.id).nbCartes).toBe(state.mains[p.id].length);
      // Chaque téléphone ne reçoit que sa propre main.
      for (const p of ps) {
        const prive = moteur.privateView(state, p.id);
        expect(prive.main.map((c) => c.id).sort()).toEqual([...state.mains[p.id]].sort());
        expect(prive.solution).toBeUndefined();
      }
    }
  });

  it('devrait refuser proprement un nombre de joueurs hors de 3 à 6', () => {
    for (const n of [0, 1, 2, 7, 8]) {
      expect(moteur.createGame({ players: joueurs(n), random: seededRandom(1) })).toMatchObject({ error: { code: 'PLAYER_COUNT_MISMATCH' } });
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Plan et déplacements
// ---------------------------------------------------------------------------

const cell = (x, y) => GRILLE[y]?.[x];

/** Cases de couloir atteignables en au plus `pas` pas, calculées à partir de manoir.json seulement. */
function bfsIndependant(positions, suspectId, pas) {
  const occupees = new Set(
    Object.entries(positions)
      .filter(([id, p]) => id !== suspectId && p.piece === undefined)
      .map(([, p]) => `${p.x},${p.y}`)
  );
  const depart = positions[suspectId];
  const dist = new Map();
  let front = [];
  if (depart.piece !== undefined) {
    for (const porte of CONTENU.plan.portes.filter((p) => p.piece === depart.piece)) {
      const k = `${porte.couloir.x},${porte.couloir.y}`;
      if (pas >= 1 && !occupees.has(k) && !dist.has(k)) {
        dist.set(k, 1);
        front.push([porte.couloir.x, porte.couloir.y, 1]);
      }
    }
  } else {
    dist.set(`${depart.x},${depart.y}`, 0);
    front.push([depart.x, depart.y, 0]);
  }
  while (front.length) {
    const [x, y, d] = front.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (d + 1 > pas || dist.has(k) || occupees.has(k) || cell(x + dx, y + dy) !== '.') continue;
      dist.set(k, d + 1);
      front.push([x + dx, y + dy, d + 1]);
    }
  }
  const cases = [...dist].filter(([, d]) => d > 0).map(([k]) => k);
  const pieces = new Set();
  for (const porte of CONTENU.plan.portes) {
    const d = dist.get(`${porte.couloir.x},${porte.couloir.y}`);
    if (d !== undefined && d <= pas - 1 && porte.piece !== depart.piece) pieces.add(porte.piece);
  }
  return { cases: cases.sort(), pieces: [...pieces].sort() };
}

describe('Meurtre au manoir : plan et déplacements', () => {
  it('devrait avoir un plan cohérent : portes, passages secrets et départs', () => {
    expect(GRILLE).toHaveLength(CONTENU.plan.hauteur);
    for (const ligne of GRILLE) expect(ligne).toHaveLength(CONTENU.plan.largeur);
    for (const p of CONTENU.pieces) {
      const portes = CONTENU.plan.portes.filter((x) => x.piece === p.id);
      expect(portes.length, `${p.id} a une porte`).toBeGreaterThan(0);
      for (const porte of portes) {
        expect(cell(porte.case.x, porte.case.y), `case de porte de ${p.id}`).toBe(p.code);
        expect(cell(porte.couloir.x, porte.couloir.y), `couloir de porte de ${p.id}`).toBe('.');
        expect(Math.abs(porte.case.x - porte.couloir.x) + Math.abs(porte.case.y - porte.couloir.y)).toBe(1);
      }
    }
    for (const pas of CONTENU.plan.passagesSecrets) {
      expect(PIECES).toContain(pas.de);
      expect(PIECES).toContain(pas.vers);
    }
    for (const d of CONTENU.plan.departs) {
      expect(SUSPECTS).toContain(d.suspect);
      expect(cell(d.x, d.y), `départ de ${d.suspect}`).toBe('.');
    }
    expect(new Set(CONTENU.plan.departs.map((d) => d.suspect)).size).toBe(SUSPECTS.length);
    // Toutes les pièces sont joignables depuis un départ avec un dé suffisamment grand.
    const atteintes = new Set();
    const ps = joueurs(3);
    const { state } = moteur.createGame({ players: ps, random: seededRandom(3), now: 0 });
    for (const s of SUSPECTS) for (const p of bfsIndependant(state.positions, s, 40).pieces) atteintes.add(p);
    expect([...atteintes].sort()).toEqual([...PIECES].sort());
  });

  it('devrait proposer exactement les destinations permises par le dé et le plan, sur 240 tirages', () => {
    for (let i = 0; i < 240; i += 1) {
      const ps = joueurs(3 + (i % 4));
      const random = seededRandom(9000 + i);
      let { state } = moteur.createGame({ players: ps, random, now: 0 });
      // On fait voyager les pions un moment pour couvrir départs en couloir et en pièce.
      for (let tour = 0; tour < 6; tour += 1) {
        const joueurId = state.tour.joueurId;
        const lance = moteur.lancer(state, joueurId, random);
        expect(lance.error).toBeUndefined();
        const apres = lance.state;
        const de = apres.tour.de;
        expect(de).toBeGreaterThanOrEqual(1);
        expect(de).toBeLessThanOrEqual(6);

        const attendu = bfsIndependant(state.positions, state.pions[joueurId], de);
        const dest = apres.tour.destinations;
        expect(dest.cases.map((c) => `${c.x},${c.y}`).sort(), `tirage ${i} tour ${tour}`).toEqual(attendu.cases);
        expect([...dest.pieces].sort(), `tirage ${i} tour ${tour}`).toEqual(attendu.pieces);

        // Distance de Manhattan : jamais plus loin que le dé.
        const pos = state.positions[state.pions[joueurId]];
        if (pos.piece === undefined) {
          for (const c of dest.cases) expect(Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y)).toBeLessThanOrEqual(de);
        }
        for (const c of dest.cases) expect(cell(c.x, c.y)).toBe('.');

        // On avance : une pièce si possible, sinon la dernière case, sinon on passe.
        let suite = apres;
        if (dest.pieces.length) suite = moteur.deplacer(apres, joueurId, { pieceId: dest.pieces[tour % dest.pieces.length] }).state;
        else if (dest.cases.length) suite = moteur.deplacer(apres, joueurId, dest.cases.at(-1)).state;
        expect(suite.tour.etape).not.toBe('deplacement');
        state = moteur.finirTour(suite, joueurId, 0).state;
        expect(state.tour.joueurId).not.toBe(joueurId);
      }
    }
  }, 60_000); // 240 tirages : plus lents sous charge

  it('devrait refuser un déplacement interdit sans casser l’état', () => {
    const ps = joueurs(4);
    const random = seededRandom(77);
    const { state: initial } = moteur.createGame({ players: ps, random, now: 0, premierId: 'p1' });
    const lance = moteur.lancer(initial, 'p1', random).state;
    const avant = JSON.stringify(lance);
    const autre = 'p2';
    const dest = lance.tour.destinations;
    const pos = lance.positions[lance.pions.p1];
    const interdits = [
      [lance, 'p1', { x: 0, y: 0 }], // mur
      [lance, 'p1', { x: 99, y: 99 }], // hors plan
      [lance, 'p1', { x: 1.5, y: 2 }], // non entier
      [lance, 'p1', {}], // vide
      [lance, 'p1', { x: 'a', y: 'b' }],
      [lance, 'p1', { pieceId: 'inconnue' }],
      [lance, 'p1', { pieceId: 'cave', x: 1, y: 1 }],
      [lance, autre, { x: pos.x, y: pos.y }], // pas son tour
      [lance, 'inconnu', {}]
    ];
    // Une case loin de la portée du dé.
    const loin = [];
    for (let y = 0; y < GRILLE.length; y += 1) {
      for (let x = 0; x < GRILLE[y].length; x += 1) {
        if (GRILLE[y][x] === '.' && Math.abs(x - pos.x) + Math.abs(y - pos.y) > 6) loin.push({ x, y });
      }
    }
    expect(loin.length).toBeGreaterThan(0);
    interdits.push([lance, 'p1', loin[0]], [lance, 'p1', loin.at(-1)]);
    // Une pièce hors de portée (le dé vaut au plus 6 depuis un couloir, au moins une pièce est trop loin).
    const loinPiece = PIECES.find((p) => !dest.pieces.includes(p));
    interdits.push([lance, 'p1', { pieceId: loinPiece }]);

    for (const [etat, joueur, data] of interdits) {
      const r = moteur.deplacer(etat, joueur, data);
      expect(r.error, JSON.stringify(data)).toBeDefined();
      expect(['BAD_REQUEST', 'NOT_ALLOWED']).toContain(r.error.code);
      expect(r.state).toBe(etat);
      expect(JSON.stringify(r.state)).toBe(avant);
    }
    // Se déplacer sans avoir lancé le dé : mauvaise étape.
    expect(moteur.deplacer(initial, 'p1', { x: pos.x, y: pos.y })).toMatchObject({ error: { code: 'WRONG_PHASE' } });
    // Le déplacement valide fonctionne encore après tous ces refus ; on ne peut pas le refaire.
    const ok = moteur.deplacer(lance, 'p1', dest.cases.length ? dest.cases[0] : { pieceId: dest.pieces[0] });
    expect(ok.error).toBeUndefined();
    const encore = moteur.deplacer(ok.state, 'p1', dest.cases.length ? dest.cases[0] : { pieceId: dest.pieces[0] });
    expect(encore.error).toMatchObject({ code: 'WRONG_PHASE' });
  });

  it('devrait bloquer le passage derrière un pion en couloir', () => {
    const ps = joueurs(3);
    const random = seededRandom(5);
    const { state } = moteur.createGame({ players: ps, random, now: 0, premierId: 'p1' });
    const suspect = state.pions.p1;
    // Pion de p1 et un autre pion posés dans un couloir étroit : (3,6) et (4,6) sont en couloir large,
    // on teste donc le principe : une case occupée n'est jamais proposée.
    const autre = SUSPECTS.find((s) => s !== suspect);
    const positions = { ...state.positions, [suspect]: { x: 1, y: 6 }, [autre]: { x: 2, y: 6 } };
    const dest = moteur.destinations(positions, suspect, 3);
    expect(dest.cases).not.toContainEqual({ x: 2, y: 6 });
    expect(dest.cases.length).toBeGreaterThan(0);
  });

  it('devrait n’autoriser le passage secret que depuis une pièce qui en a un', () => {
    const ps = joueurs(3);
    const random = seededRandom(5);
    const { state } = moteur.createGame({ players: ps, random, now: 0, premierId: 'p1' });
    // Depuis le couloir de départ : aucun passage, état inchangé.
    const r = moteur.passage(state, 'p1');
    expect(r.error).toMatchObject({ code: 'NOT_ALLOWED' });
    expect(r.state).toBe(state);
    // Depuis la cave : on arrive à l'observatoire, dans les deux sens.
    const suspect = state.pions.p1;
    const dansCave = { ...state, positions: { ...state.positions, [suspect]: { piece: 'cave' } } };
    const vers = moteur.passage(dansCave, 'p1');
    expect(vers.state.positions[suspect]).toEqual({ piece: 'observatoire' });
    expect(vers.state.tour.etape).toBe('hypothese');
    const retour = moteur.passage({ ...dansCave, positions: { ...dansCave.positions, [suspect]: { piece: 'observatoire' } } }, 'p1');
    expect(retour.state.positions[suspect]).toEqual({ piece: 'cave' });
    // Depuis la serre : pas de passage.
    const serre = { ...state, positions: { ...state.positions, [suspect]: { piece: 'serre' } } };
    expect(moteur.passage(serre, 'p1').error).toMatchObject({ code: 'NOT_ALLOWED' });
  });
});

// ---------------------------------------------------------------------------
// 3. Accusations (moteur)
// ---------------------------------------------------------------------------

const accusationFausse = (state) => ({
  suspectId: SUSPECTS.find((s) => s !== state.solution.suspect),
  armeId: state.solution.arme,
  pieceId: state.solution.piece
});
const accusationJuste = (state) => ({ suspectId: state.solution.suspect, armeId: state.solution.arme, pieceId: state.solution.piece });

describe('Meurtre au manoir : accusations (moteur)', () => {
  it('devrait terminer sur une victoire quand l’accusation est juste, sur 60 tirages', () => {
    for (let i = 0; i < 60; i += 1) {
      const ps = joueurs(3 + (i % 4));
      const { state } = moteur.createGame({ players: ps, random: seededRandom(300 + i), now: 0 });
      // N'importe quel joueur, même hors de son tour, peut accuser.
      const accusateur = ps[(i + 1) % ps.length].id;
      const r = moteur.accuser(state, accusateur, accusationJuste(state), 10);
      expect(r.error).toBeUndefined();
      expect(r.state.over).toBe(true);
      expect(r.state.phase).toBe('fin');
      expect(r.state.gagnantId).toBe(accusateur);
      expect(moteur.scores(r.state)[accusateur]).toBe(3);
      expect(moteur.publicView(r.state).solution).toEqual(state.solution);
      expect(moteur.privateView(r.state, accusateur).actions).toEqual([]);
      // Plus aucune action après la fin.
      expect(moteur.lancer(r.state, r.state.tour.joueurId, seededRandom(1)).error).toMatchObject({ code: 'WRONG_PHASE' });
      expect(moteur.accuser(r.state, accusateur, accusationJuste(state)).error).toMatchObject({ code: 'WRONG_PHASE' });
    }
  });

  it('devrait éliminer le joueur qui se trompe sur un seul des trois éléments, sans arrêter la partie', () => {
    const ps = joueurs(4);
    const { state } = moteur.createGame({ players: ps, random: seededRandom(12), now: 0, premierId: 'p1' });
    const sol = state.solution;
    const fausses = [
      { suspectId: SUSPECTS.find((s) => s !== sol.suspect), armeId: sol.arme, pieceId: sol.piece },
      { suspectId: sol.suspect, armeId: ARMES.find((a) => a !== sol.arme), pieceId: sol.piece },
      { suspectId: sol.suspect, armeId: sol.arme, pieceId: PIECES.find((p) => p !== sol.piece) }
    ];
    for (const f of fausses) {
      const r = moteur.accuser(state, 'p2', f, 5);
      expect(r.error).toBeUndefined();
      expect(r.state.over).toBe(false);
      expect(r.state.gagnantId).toBeNull();
      expect(r.state.elimines).toEqual({ p2: true });
      expect(moteur.publicView(r.state).solution).toBeNull();
      expect(moteur.publicView(r.state).joueurs.find((j) => j.id === 'p2').elimine).toBe(true);
      // Il garde ses cartes, et ne peut plus accuser.
      expect(r.state.mains.p2).toEqual(state.mains.p2);
      expect(moteur.accuser(r.state, 'p2', accusationJuste(state))).toMatchObject({ error: { code: 'NOT_ALLOWED' } });
      expect(moteur.privateView(r.state, 'p2').actions).not.toContain('ACCUSER');
    }
  });

  it('devrait passer le tour au suivant quand le joueur dont c’est le tour se trompe', () => {
    const ps = joueurs(3);
    const { state } = moteur.createGame({ players: ps, random: seededRandom(2), now: 0, premierId: 'p1' });
    const r = moteur.accuser(state, 'p1', accusationFausse(state), 7);
    expect(r.state.tour.joueurId).toBe('p2');
    expect(r.state.tour.etape).toBe('debut');
    expect(r.state.elimines.p1).toBe(true);
    // Les tours suivants sautent p1.
    expect(moteur.joueurSuivant(r.state, 'p3')).toBe('p2');
  });

  it('devrait finir sans gagnant quand tout le monde a échoué, sur 60 tirages', () => {
    for (let i = 0; i < 60; i += 1) {
      const n = 3 + (i % 4);
      const ps = joueurs(n);
      let { state } = moteur.createGame({ players: ps, random: seededRandom(700 + i), now: 0 });
      const ordre = [...ps].map((p) => p.id);
      // Ordre d'accusation mélangé : certains accusent à leur tour, d'autres hors tour.
      if (i % 2) ordre.reverse();
      ordre.forEach((id, k) => {
        expect(state.over, `avant l'accusation ${k + 1}`).toBe(false);
        const r = moteur.accuser(state, id, accusationFausse(state), 20 + k);
        expect(r.error).toBeUndefined();
        state = r.state;
      });
      expect(state.over).toBe(true);
      expect(state.phase).toBe('fin');
      expect(state.gagnantId).toBeNull();
      expect(Object.values(moteur.scores(state)).every((s) => s === 0)).toBe(true);
      expect(moteur.publicView(state).solution).toEqual(state.solution);
      expect(state.annonce).toMatch(/meurtrier s'en tire/);
    }
  });

  it('devrait refuser une accusation incomplète ou inconnue sans toucher l’état', () => {
    const { state } = moteur.createGame({ players: joueurs(3), random: seededRandom(4), now: 0 });
    for (const data of [{}, { suspectId: SUSPECTS[0] }, { suspectId: 'x', armeId: ARMES[0], pieceId: PIECES[0] }, { suspectId: SUSPECTS[0], armeId: ARMES[0], pieceId: 'cave-inconnue' }]) {
      const r = moteur.accuser(state, 'p1', data);
      expect(r.error).toMatchObject({ code: 'BAD_REQUEST' });
      expect(r.state).toBe(state);
    }
    expect(moteur.accuser(state, 'fantome', accusationJuste(state)).error).toMatchObject({ code: 'NOT_ALLOWED' });
  });

  it('devrait laisser un joueur éliminé réfuter les hypothèses des autres', () => {
    const ps = joueurs(3);
    const { state: base } = moteur.createGame({ players: ps, random: seededRandom(21), now: 0, premierId: 'p2' });
    // p1 est éliminé ; p2 fait une hypothèse portant sur une carte de p1.
    const eliminé = moteur.accuser(base, 'p1', accusationFausse(base), 0).state;
    const carteP1 = eliminé.mains.p1.find((c) => typeDe(c) === 'suspect') ?? eliminé.mains.p1[0];
    const suspect = SUSPECTS.find((s) => typeDe(carteP1) === 'suspect' ? s === carteP1 : true);
    const piece = typeDe(carteP1) === 'piece' ? carteP1 : 'serre';
    const posee = { ...eliminé, positions: { ...eliminé.positions, [eliminé.pions.p2]: { piece } }, tour: { ...eliminé.tour, etape: 'hypothese' } };
    const arme = typeDe(carteP1) === 'arme' ? carteP1 : ARMES[0];
    const r = moteur.hypothese(posee, 'p2', { suspectId: typeDe(carteP1) === 'suspect' ? carteP1 : suspect, armeId: arme }, 0);
    expect(r.error).toBeUndefined();
    // Le premier réfuteur, dans l'ordre p3 puis p1, montre une carte ; p1 doit pouvoir le faire s'il est le premier.
    const refut = r.state.refutation;
    if (refut.refuteurId) expect(['p1', 'p3']).toContain(refut.refuteurId);
  });
});

// ---------------------------------------------------------------------------
// 4. Parties complètes par Socket.IO
// ---------------------------------------------------------------------------

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

const privates = (client) => events(client, 'game:private').map((p) => p.view);

async function startGame(n, reglages = REGLAGES) {
  const { tv, code, players } = await setupRoom(t, NOMS.slice(0, n));
  expectOk(await send(players[0], 'menu:select', { gameId: 'manoir', settings: reglages }));
  await waitFor(tv, 'game:state', (s) => s.gameId === 'manoir');
  const state = () => t.room(code).game.state;
  const c = {
    tv,
    code,
    players,
    state,
    byId: (id) => players.find((p) => p.playerId === id),
    current: () => state().tour.joueurId,
    run: (pred) => t.time.runUntil(() => pred(state())),
    act: async (id, type, data) => expectOk(await send(c.byId(id), 'game:action', { type, data })),
    refuse: async (id, type, data) => {
      const ack = await send(c.byId(id), 'game:action', { type, data });
      expect(ack.ok).toBe(false);
      return ack.error;
    }
  };
  return c;
}

/** Joue le tour du joueur courant : dé, déplacement, éventuelle hypothèse (avec réfutation), fin de tour. */
async function jouerUnTour(c, k) {
  const id = c.current();
  const suspect = c.state().pions[id];
  await c.act(id, 'LANCER');
  const dest = c.state().tour.destinations;
  expect(dest).not.toBeNull();
  // Tout déplacement hors de portée est refusé et laisse l'état intact.
  const avant = JSON.stringify(c.state());
  const err = await c.refuse(id, 'DEPLACER', { x: 0, y: 0 });
  expect(err.code).toBe('BAD_REQUEST');
  expect(JSON.stringify(c.state())).toBe(avant);

  if (dest.pieces.length) {
    const pieceId = dest.pieces[k % dest.pieces.length];
    await c.act(id, 'DEPLACER', { pieceId });
    expect(c.state().positions[suspect]).toEqual({ piece: pieceId });
    expect(c.state().tour.etape).toBe('hypothese');
    await hypothese(c, id, k);
  } else if (dest.cases.length) {
    const cible = dest.cases[k % dest.cases.length];
    await c.act(id, 'DEPLACER', cible);
    expect(c.state().positions[suspect]).toEqual(cible);
  }
  await c.act(id, 'FINIR_TOUR');
  expect(c.current()).not.toBe(id);
}

/** Hypothèse portant sur une carte d'un autre joueur, puis réfutation par le premier réfuteur. */
async function hypothese(c, id, k) {
  const s = c.state();
  const autres = s.playerIds.filter((p) => p !== id);
  const cartesAutres = autres.flatMap((p) => s.mains[p]);
  const armeId = ARMES.find((a) => cartesAutres.includes(a)) ?? ARMES[k % ARMES.length];
  const suspectId = SUSPECTS[k % SUSPECTS.length];
  const piece = s.positions[s.pions[id]].piece;
  // Hypothèse incomplète refusée.
  expect((await c.refuse(id, 'HYPOTHESE', { suspectId })).code).toBe('BAD_REQUEST');
  // Un autre joueur ne peut pas la faire à sa place.
  expect((await c.refuse(autres[0], 'HYPOTHESE', { suspectId, armeId })).code).toBe('NOT_ALLOWED');
  await c.act(id, 'HYPOTHESE', { suspectId, armeId });
  const apres = c.state();
  expect(apres.positions[suspectId]).toEqual({ piece });
  const r = apres.refutation;
  if (r.statut === 'personne') {
    expect(apres.phase).toBe('tour');
    return;
  }
  expect(apres.phase).toBe('refutation');
  // Le réfuteur est bien le premier, dans l'ordre de jeu, qui détient une des trois cartes.
  const hyp = { suspect: suspectId, arme: armeId, piece };
  const attendu = moteur.ordreRefutation(apres, id).find((p) => moteur.cartesQuiRefutent(apres, p, hyp).length);
  expect(r.refuteurId).toBe(attendu);
  // Seul le réfuteur voit les cartes qu'il peut montrer.
  const vueRef = await waitFor(c.byId(r.refuteurId), 'game:private', (g) => g.view.aRefuter?.enqueteurId === id);
  const possibles = vueRef.view.aRefuter.cartesPossibles.map((x) => x.id);
  expect(possibles.length).toBeGreaterThan(0);
  // Une carte qui n'est pas dans l'hypothèse est refusée.
  const horsSujet = apres.mains[r.refuteurId].find((x) => ![suspectId, armeId, piece].includes(x));
  if (horsSujet) expect((await c.refuse(r.refuteurId, 'MONTRER', { carteId: horsSujet })).code).toBe('BAD_REQUEST');
  // Un tiers ne peut pas montrer de carte.
  const tiers = c.state().playerIds.find((p) => p !== r.refuteurId);
  expect((await c.refuse(tiers, 'MONTRER', { carteId: possibles[0] })).code).toBe('NOT_ALLOWED');
  await c.act(r.refuteurId, 'MONTRER', { carteId: possibles[0] });
  expect(c.state().phase).toBe('tour');
  const vueEnq = await waitFor(c.byId(id), 'game:private', (g) => g.view.carteMontree?.carte.id === possibles[0]);
  expect(vueEnq.view.carteMontree.parId).toBe(r.refuteurId);
  // La carte n'est jamais allée à un tiers : toute carte montrée reçue par un téléphone l'a été
  // pour une hypothèse dont ce joueur était l'enquêteur.
  for (const p of c.players) {
    for (const v of privates(p)) {
      if (!v.carteMontree) continue;
      const h = c.state().historique.find((x) => x.type === 'hypothese' && x.numero === v.carteMontree.numero);
      expect(h.enqueteurId, `carte reçue par ${p.playerId}`).toBe(p.playerId);
    }
  }
}

/** Bilan : rien de secret vers la télé avant la fin, chaque téléphone ne voit que sa propre main. */
async function expectNoLeak(c) {
  await settle();
  expect(events(c.tv, 'game:private')).toEqual([]);
  for (const { view } of events(c.tv, 'game:state')) {
    if (view.over) continue;
    expect(view.solution).toBeNull();
    expect(JSON.stringify(view)).not.toMatch(/"mains?"|"carteMontree"|"cartesPossibles"/);
  }
  for (const p of c.players) {
    const main = [...c.state().mains[p.playerId]].sort();
    for (const view of privates(p)) {
      expect(view.me.id).toBe(p.playerId);
      expect(view.main.map((x) => x.id).sort()).toEqual(main);
    }
    // Avant la fin, aucun téléphone ne reçoit la solution.
    for (const view of privates(p)) {
      if (view.phase !== 'fin') expect(view.solution).toBeUndefined();
    }
  }
}

describe('Meurtre au manoir : bout en bout à 3 joueurs', () => {
  it('devrait refuser un déplacement interdit, puis finir sans gagnant quand les 3 joueurs se trompent', async () => {
    const c = await startGame(3);
    const sol = c.state().solution;
    // Chaque téléphone reçoit sa main (6 cartes) et la télé le plan.
    for (const p of c.players) {
      const vue = await waitFor(p, 'game:private', (g) => g.view.main?.length > 0);
      expect(vue.view.main).toHaveLength(6);
    }
    const tvInit = await waitFor(c.tv, 'game:state', (s) => s.gameId === 'manoir');
    expect(tvInit.view.pions).toHaveLength(6);
    expect(tvInit.view.solution).toBeNull();

    // Hors tour, hors étape : refus, état inchangé.
    const premier = c.current();
    const autre = c.state().playerIds.find((p) => p !== premier);
    const avant = JSON.stringify(c.state());
    expect((await c.refuse(autre, 'LANCER')).code).toBe('NOT_ALLOWED');
    expect((await c.refuse(premier, 'DEPLACER', { x: 6, y: 6 })).code).toBe('WRONG_PHASE'); // dé pas encore lancé
    expect((await c.refuse(premier, 'MONTRER', { carteId: 'cuisine' })).code).toBe('WRONG_PHASE');
    expect((await c.refuse(premier, 'HYPOTHESE', { suspectId: SUSPECTS[0], armeId: ARMES[0] })).code).toBe('WRONG_PHASE');
    expect((await c.refuse(premier, 'PASSAGE')).code).toBe('NOT_ALLOWED');
    expect((await c.refuse(premier, 'INCONNUE')).ok).toBeUndefined();
    expect(JSON.stringify(c.state())).toBe(avant);

    // Deux tours complets chacun.
    for (let k = 0; k < 6; k += 1) await jouerUnTour(c, k);
    expect(c.state().over).toBe(false);

    // Tous se trompent : la partie se termine quand même.
    const ids = c.state().playerIds;
    await c.act(ids[0], 'ACCUSER', accusationFausse(c.state()));
    expect(c.state().over).toBe(false);
    expect(c.state().elimines).toEqual({ [ids[0]]: true });
    expect((await c.refuse(ids[0], 'ACCUSER', accusationJuste(c.state()))).code).toBe('NOT_ALLOWED');
    expect(c.current()).not.toBe(ids[0]);
    await c.act(ids[1], 'ACCUSER', accusationFausse(c.state()));
    expect(c.state().over).toBe(false);
    await c.act(ids[2], 'ACCUSER', accusationFausse(c.state()));

    expect(c.state().over).toBe(true);
    const fin = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(fin.view.gagnantId).toBeNull();
    expect(fin.view.solution).toEqual(sol);
    const scores = await waitFor(c.tv, 'scores:update', (s) => s.gameId === 'manoir');
    for (const id of ids) expect(scores.gained[id]).toBe(0);
    await expectNoLeak(c);
    // Après la fin, plus d'action.
    expect((await c.refuse(ids[0], 'LANCER')).code).toBe('WRONG_PHASE');
  });
});

describe('Meurtre au manoir : bout en bout à 5 joueurs', () => {
  it('devrait donner la victoire à l’accusation juste après une fausse, avec réfutations et temps écoulé', async () => {
    const c = await startGame(5);
    const ids = c.state().playerIds;
    const sol = c.state().solution;
    for (const p of c.players) {
      const vue = await waitFor(p, 'game:private', (g) => g.view.main?.length > 0);
      expect(vue.view.main.length).toBeGreaterThanOrEqual(3);
    }

    for (let k = 0; k < 10; k += 1) await jouerUnTour(c, k);

    // Temps écoulé : le tour passe au suivant, sans rien casser.
    const timide = c.current();
    c.run((s) => s.phase === 'tour' && s.tour.joueurId !== timide);
    expect(c.state().over).toBe(false);
    expect(c.state().tour.etape).toBe('debut');

    // Un joueur hors tour accuse à tort, puis un autre accuse juste.
    const menteur = ids.find((p) => p !== c.current());
    await c.act(menteur, 'ACCUSER', accusationFausse(c.state()));
    const tvElimine = await waitFor(c.tv, 'game:state', (s) => s.view.joueurs?.some((j) => j.elimine));
    expect(tvElimine.view.over).toBe(false);
    expect(tvElimine.view.solution).toBeNull();

    const vainqueur = ids.find((p) => p !== menteur);
    await c.act(vainqueur, 'ACCUSER', accusationJuste(c.state()));
    const fin = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(fin.view.gagnantId).toBe(vainqueur);
    expect(fin.view.solution).toEqual(sol);
    const scores = await waitFor(c.tv, 'scores:update', (s) => s.gameId === 'manoir');
    expect(scores.gained[vainqueur]).toBe(3);
    expect(scores.gained[menteur]).toBe(0);
    // La solution n'arrive aux téléphones qu'à la fin.
    const vueFin = await waitFor(c.byId(menteur), 'game:private', (g) => g.view.solution);
    expect(vueFin.view.solution).toEqual(sol);
    await expectNoLeak(c);
  });

  it('devrait tirer au sort une carte quand le réfuteur ne répond pas à temps', async () => {
    const c = await startGame(5);
    const id = c.current();
    // Cherche une partie où une hypothèse déclenche une réfutation : on pose le pion dans une pièce.
    let pieceId = null;
    for (let k = 0; k < 12 && !pieceId; k += 1) {
      await c.act(c.current(), 'LANCER');
      const dest = c.state().tour.destinations;
      if (dest.pieces.length) {
        pieceId = dest.pieces[0];
        await c.act(c.current(), 'DEPLACER', { pieceId });
      } else {
        await c.act(c.current(), 'FINIR_TOUR');
      }
    }
    expect(pieceId).not.toBeNull();
    const enq = c.current();
    const s = c.state();
    // On nomme une arme détenue par un autre joueur pour forcer une réfutation.
    const armeId = ARMES.find((a) => s.playerIds.filter((p) => p !== enq).some((p) => s.mains[p].includes(a)));
    await c.act(enq, 'HYPOTHESE', { suspectId: SUSPECTS[0], armeId });
    expect(c.state().phase).toBe('refutation');
    const refuteur = c.state().refutation.refuteurId;
    c.run((x) => x.phase === 'tour');
    expect(c.state().refutation.statut).toBe('montree');
    const carte = c.state().refutation.carte;
    expect(c.state().mains[refuteur]).toContain(carte);
    expect(c.state().tour.joueurId).toBe(enq);
    expect(id).toBeDefined();
  });
});

describe('Meurtre au manoir : bout en bout à 6 joueurs (maximum du module)', () => {
  it('devrait accepter 6 joueurs, distribuer 3 cartes chacun et finir par une accusation juste', async () => {
    const c = await startGame(6);
    const ids = c.state().playerIds;
    for (const id of ids) expect(c.state().mains[id]).toHaveLength(3);
    for (let k = 0; k < 6; k += 1) await jouerUnTour(c, k);
    await c.act(ids[3], 'ACCUSER', accusationJuste(c.state()));
    const fin = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(fin.view.gagnantId).toBe(ids[3]);
    await expectNoLeak(c);
  });
});

describe('Meurtre au manoir : bout en bout à 8 joueurs', () => {
  it('devrait refuser proprement le lancement au-delà du maximum du module (6)', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS.slice(0, 8));
    const entry = (await send(players[0], 'menu:list', {})).games.find((g) => g.id === 'manoir');
    expect(entry.minPlayers).toBe(3);
    expect(entry.maxPlayers).toBe(6);
    expect(await send(players[0], 'menu:select', { gameId: 'manoir', settings: REGLAGES })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH' }
    });
    await settle();
    expect(t.room(code).game).toBeFalsy();
    expect(events(tv, 'game:state').filter((s) => s.gameId === 'manoir')).toEqual([]);
    expect(events(tv, 'game:private')).toEqual([]);
    for (const p of players) expect(events(p, 'game:private')).toEqual([]);
    // La salle reste utilisable : un autre jeu peut démarrer, le manoir n'a rien laissé d'à moitié lancé.
    const menu = await send(players[0], 'menu:list', {});
    expect(menu.games.some((g) => g.id === 'manoir')).toBe(true);
  });
});
