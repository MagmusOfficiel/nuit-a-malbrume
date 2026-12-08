// Meurtre au manoir par Socket.IO : télé + 4 téléphones. La solution et les mains ne partent
// jamais vers la télé ni vers les autres joueurs ; la carte montrée ne parvient qu'au téléphone
// de l'enquêteur, les autres n'apprennent que « X a montré une carte à Y ».
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';
import manoir from '../../games/manoir/index.js';
import * as moteur from '../../games/manoir/moteur.js';

const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès'];
const SOLUTION = { suspect: 'leon', arme: 'piolet', piece: 'cave' };
const MAINS = [
  ['helene', 'tisonnier', 'cuisine', 'serre', 'chapelle'],
  ['bastien', 'digitaline', 'bibliotheque', 'grand-hall', 'trophees'],
  ['margaux', 'secateur', 'observatoire', 'carafe'],
  ['florentin', 'capucine', 'presse-papier', 'salon-musique']
];

/**
 * Même module, donne imposée : solution, mains, pions, premier joueur (le 1er arrivé), dont le
 * pion vient d'être appelé dans la cuisine (il peut y formuler une hypothèse sans lancer le dé).
 */
const manoirFixe = {
  ...manoir,
  id: 'manoir-fixe',
  createState({ players, settings, now, random }) {
    const ids = players.map((p) => p.id);
    const r = moteur.createGame({
      players,
      settings,
      now,
      random,
      solution: SOLUTION,
      mains: Object.fromEntries(ids.map((id, i) => [id, MAINS[i]])),
      pions: Object.fromEntries(ids.map((id, i) => [id, ['helene', 'leon', 'bastien', 'margaux'][i]])),
      premierId: ids[0]
    });
    if (r.error) return r;
    const state = { ...r.state, positions: { ...r.state.positions, helene: { piece: 'cuisine' } }, appeles: { [ids[0]]: true } };
    return { state };
  }
};

let t;
beforeEach(async () => {
  t = await startTestServer({ games: [manoirFixe] });
});
afterEach(async () => {
  await t.close();
});

const recu = (client) => JSON.stringify(client.log);
const privees = (client) => events(client, 'game:private').map((p) => p.view);

describe('Meurtre au manoir par Socket.IO', () => {
  it('menu et lancement : chaque téléphone ne reçoit que sa main, la télé aucune', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    const entree = (await send(host, 'menu:list', {})).games.find((g) => g.id === 'manoir');
    expect(entree).toMatchObject({ name: 'Meurtre au manoir', minPlayers: 3, maxPlayers: 6 });

    expectOk(await send(host, 'menu:select', { gameId: 'manoir' }));
    await waitFor(tv, 'game:state', (s) => s.gameId === 'manoir' && s.view.phase === 'tour');
    const etat = t.room(code).game.state;
    for (const p of players) {
      const { view } = await waitFor(p, 'game:private', (g) => g.gameId === 'manoir');
      expect(view.me.id).toBe(p.playerId);
      expect(view.main.map((c) => c.id)).toEqual(etat.mains[p.playerId]);
    }
    await settle();
    expect(events(tv, 'game:private')).toEqual([]);
    const tvState = events(tv, 'game:state').at(-1).view;
    expect(tvState.solution).toBeNull();
    expect(tvState.joueurs.map((j) => j.nbCartes).reduce((a, b) => a + b, 0)).toBe(18);
    expect(recu(tv)).not.toMatch(/"main"|"mains"|"solution":\{/);
    // Les cartes d'un joueur n'arrivent sur aucun autre téléphone.
    for (const p of players) {
      for (const autre of players.filter((x) => x !== p)) {
        for (const v of privees(autre)) expect(v.main.map((c) => c.id)).not.toEqual(etat.mains[p.playerId]);
      }
    }
  });

  it('la carte montrée ne parvient qu’au téléphone de l’enquêteur', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [camille, sacha, noe, ines] = players;
    expectOk(await send(camille, 'menu:select', { gameId: 'manoir-fixe' }));
    await waitFor(tv, 'game:state', (s) => s.gameId === 'manoir-fixe' && s.view.phase === 'tour');

    // Sacha ne peut pas jouer à la place de Camille.
    expect(await send(sacha, 'game:action', { type: 'HYPOTHESE', data: { suspectId: 'margaux', armeId: 'secateur' } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_ALLOWED' }
    });

    // Camille, dans la cuisine : Margaux avec le sécateur. Sacha n'a rien, Noé doit réfuter.
    expectOk(await send(camille, 'game:action', { type: 'HYPOTHESE', data: { suspectId: 'margaux', armeId: 'secateur' } }));
    const attente = await waitFor(tv, 'game:state', (s) => s.view.phase === 'refutation');
    expect(attente.view.refutation).toMatchObject({ enqueteurId: camille.playerId, refuteurId: noe.playerId, statut: 'attente' });
    expect(attente.view.annonce).toBe('Noé doit montrer une carte à Camille.');
    expect(attente.view.deadline).toBe(t.room(code).game.state.timerDeadline);
    const aRefuter = await waitFor(noe, 'game:private', (g) => g.view.aRefuter);
    expect(aRefuter.view.aRefuter.cartesPossibles.map((c) => c.id)).toEqual(['margaux', 'secateur']);

    // Reprise par jeton pendant la réfutation : Noé retrouve son choix à faire.
    const noe2 = await t.connect();
    expectOk(await send(noe2, 'player:resume', { protocol: 1, code, token: noe.token }));
    const sync = await waitFor(noe2, 'session:sync');
    expect(sync.gamePrivate.aRefuter.cartesPossibles.map((c) => c.id)).toEqual(['margaux', 'secateur']);
    expect(sync.gameState.refutation.statut).toBe('attente');

    // Inès ne peut pas montrer à sa place ; Noé ne peut montrer qu'une carte citée qu'il possède.
    expect(await send(ines, 'game:action', { type: 'MONTRER', data: { carteId: 'florentin' } })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
    expect(await send(noe2, 'game:action', { type: 'MONTRER', data: { carteId: 'carafe' } })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expectOk(await send(noe2, 'game:action', { type: 'MONTRER', data: { carteId: 'secateur' } }));

    // Camille, et elle seule, voit le sécateur.
    const vu = await waitFor(camille, 'game:private', (g) => g.view.carteMontree);
    expect(vu.view.carteMontree).toEqual({ numero: 1, parId: noe.playerId, carte: { id: 'secateur', type: 'arme', nom: 'Le sécateur' } });
    const montre = await waitFor(tv, 'game:state', (s) => s.view.refutation?.statut === 'montree');
    expect(montre.view.annonce).toBe('Noé a montré une carte à Camille.');
    await settle();

    // La télé, Sacha et Inès : aucune carte montrée, aucune main d'autrui, pas de solution.
    for (const c of [tv, sacha, ines]) {
      const tout = recu(c);
      expect(tout).not.toMatch(/"carte":|"carteMontree":\{|"cartesPossibles"|"solution":\{/);
      expect(tout).not.toContain('carafe'); // seulement dans la main de Noé
    }
    expect(events(tv, 'game:private')).toEqual([]);
    for (const c of [sacha, ines]) for (const v of privees(c)) expect(v.me.id).toBe(c.playerId);
    expect(recu(tv)).not.toContain('presse-papier'); // seulement dans la main d'Inès
    expect(recu(sacha)).not.toContain('presse-papier');
    // L'ancien socket de Noé ne reçoit plus rien après la reprise.
    expect(recu(noe)).not.toContain('"montrees":[{');

    // Tour suivant : Sacha lance le dé et se déplace vers une destination proposée.
    expectOk(await send(camille, 'game:action', { type: 'FINIR_TOUR', data: {} }));
    expectOk(await send(sacha, 'game:action', { type: 'LANCER', data: {} }));
    const lance = await waitFor(tv, 'game:state', (s) => s.view.tour?.etape === 'deplacement');
    const { cases, pieces } = lance.view.tour.destinations;
    const cible = pieces.length ? { pieceId: pieces[0] } : { x: cases[0].x, y: cases[0].y };
    expectOk(await send(sacha, 'game:action', { type: 'DEPLACER', data: cible }));

    // Inès accuse à tort hors de son tour : éliminée, mais la partie continue.
    expectOk(await send(ines, 'game:action', { type: 'ACCUSER', data: { suspectId: 'helene', armeId: 'piolet', pieceId: 'cave' } }));
    const elim = await waitFor(tv, 'game:state', (s) => s.view.joueurs.find((j) => j.id === ines.playerId).elimine);
    expect(elim.view.over).toBe(false);
    expect(elim.view.solution).toBeNull();

    // Sacha accuse juste : fin, solution dévoilée, 3 points.
    expectOk(await send(sacha, 'game:action', { type: 'ACCUSER', data: { suspectId: 'leon', armeId: 'piolet', pieceId: 'cave' } }));
    const fin = await waitFor(tv, 'game:state', (s) => s.view.over === true);
    expect(fin.view.gagnantId).toBe(sacha.playerId);
    expect(fin.view.solution).toEqual(SOLUTION);
    const scores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'manoir-fixe');
    expect(scores.gained[sacha.playerId]).toBe(3);
    expect(scores.gained[camille.playerId]).toBe(0);
  });
});
