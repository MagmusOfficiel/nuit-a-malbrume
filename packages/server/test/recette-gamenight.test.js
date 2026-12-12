// Recette GameNight de bout en bout (T-57) : vrai serveur, vrai catalogue, une télé et 5
// téléphones (clients socket.io) qui enchaînent dans LA MÊME salle, sans la quitter :
// menu → aventure → menu → L'Imposteur → Loups → Tournée générale → Manoir.
// À chaque jeu : reprise d'un téléphone par jeton en cours de partie, audit des charges utiles
// reçues par la télé et par les autres joueurs, scores cumulés d'un jeu à l'autre.
// Seuls les minuteurs sont simulés. Tout ce que reçoit chaque client est journalisé.
import { describe, it, expect, afterEach } from 'vitest';
import { loadServerCatalog } from '../src/catalog.js';
import { PRIVATE_EVENTS } from '../src/rooms.js';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk, relaxMalbrume } from './helpers.js';
import { normaliser } from '../../games/imposteur/moteur.js';

// 5 téléphones : contrainte « 6 exacts » levée en mémoire (voir e2e-nombre-joueurs).
const catalog = relaxMalbrume(loadServerCatalog({ logger: { info() {}, warn() {}, error() {} } }));
const NOMS = ['Alix', 'Billie', 'Charlie', 'Dana', 'Eden'];

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

/** Toutes les chaînes d'une valeur JSON, normalisées (sans accents ni casse). */
function chaines(value, out = []) {
  if (typeof value === 'string') out.push(normaliser(value));
  else if (Array.isArray(value)) value.forEach((v) => chaines(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => chaines(v, out));
  return out;
}
const fuites = (value, mots) => {
  const toutes = chaines(value);
  return mots.flatMap((m) => toutes.filter((s) => s.includes(normaliser(m))).map((s) => `${m} : ${s}`));
};

describe('Recette GameNight : 5 jeux enchaînés dans la même salle', () => {
  it('menu, aventure, menu, Imposteur, Loups, Tournée, Manoir : reprises, secrets, scores cumulés', async () => {
    t = await startTestServer({ catalog });
    // Journal serveur : chaque émission avec son salon ; contrôle des événements privés.
    const sent = [];
    const violations = [];
    const original = t.manager.send;
    t.manager.send = (channel, event, payload) => {
      sent.push({ channel, event, payload });
      if (PRIVATE_EVENTS.has(event) && !channel.startsWith('player:')) violations.push(`${event} sur ${channel}`);
      original(channel, event, payload);
    };

    const { tv, code, players } = await setupRoom(t, NOMS);
    const ids = players.map((p) => p.playerId);
    /** Socket courant de chaque joueur (remplacé à chaque reprise). */
    const phone = Object.fromEntries(players.map((p) => [p.playerId, p]));
    const room = () => t.room(code);
    const game = () => room().game.state;
    const host = () => phone[ids[0]];

    /** Reprise par jeton sur un nouveau socket : renvoie session:sync. */
    async function reprise(playerId) {
      const old = phone[playerId];
      const fresh = await t.connect();
      fresh.playerId = playerId;
      fresh.token = old.token;
      expectOk(await send(fresh, 'player:resume', { protocol: 1, code, token: old.token }));
      const sync = await waitFor(fresh, 'session:sync');
      await waitFor(old, 'session:replaced');
      phone[playerId] = fresh;
      return sync;
    }

    // Scores attendus, cumulés à chaque scores:update.
    const attendus = Object.fromEntries(ids.map((id) => [id, 0]));
    async function verifierScores(gameId) {
      const maj = await waitFor(tv, 'scores:update', (s) => s.gameId === gameId);
      for (const id of ids) attendus[id] += maj.gained[id];
      expect(maj.totals).toEqual(attendus);
      expect(room().scores).toEqual(attendus);
      return maj;
    }
    async function retourMenu() {
      const avant = events(tv, 'menu:opened').length;
      expectOk(await send(host(), 'menu:return', {}));
      await settle();
      expect(events(tv, 'menu:opened').length).toBe(avant + 1);
      expect(room().game).toBeNull();
      expect(room().code).toBe(code);
      const rs = events(tv, 'room:state').at(-1);
      expect(rs).toMatchObject({ phase: 'lobby', menu: true });
      expect(rs.scores).toEqual(attendus);
      expect(rs.players.map((p) => p.id)).toEqual(ids);
    }

    // ---------------------------------------------------------------- 1. Menu
    const menu = await send(host(), 'menu:list', {});
    expect(menu.games.map((g) => g.id).sort()).toEqual(['aventure', 'imposteur', 'loups', 'manoir', 'tournee']);
    expect(room().state.phase).toBe('lobby');

    // ---------------------------------------------------------------- 2. Aventure
    expectOk(await send(host(), 'menu:select', { gameId: 'aventure', settings: { adventureId: 'nuit-a-malbrume', assignMode: 'random' } }));
    expectOk(await send(host(), 'game:start', {}));
    t.time.runUntil(() => room().state.phase === 'vote', 2000);
    // Reprise d'un téléphone en pleine aventure : il retrouve la scène et son personnage.
    const syncAventure = await reprise(ids[1]);
    expect(syncAventure.room.code).toBe(code);
    expect(syncAventure.you.id ?? syncAventure.you.playerId).toBe(ids[1]);
    expect(syncAventure.scene).not.toBeNull();
    expect(syncAventure.vote).not.toBeNull();
    t.time.runUntil(() => room().state.phase === 'ending', 20000);
    await settle(150);
    // Secrets de l'aventure : chaque texte ne parvient qu'au téléphone de son joueur.
    const secrets = sent.filter((m) => m.event === 'secret:reveal');
    for (const { channel, payload } of secrets) {
      const ownerId = ids.find((id) => channel === `player:${code}:${id}`);
      expect(ownerId).toBeDefined();
      expect(JSON.stringify(tv.log)).not.toContain(JSON.stringify(payload.text).slice(1, -1));
      for (const id of ids.filter((x) => x !== ownerId)) {
        expect(JSON.stringify(phone[id].log)).not.toContain(JSON.stringify(payload.text).slice(1, -1));
      }
    }
    await verifierScores('aventure');

    // ---------------------------------------------------------------- 3. Retour au menu
    await retourMenu();

    // ---------------------------------------------------------------- 4. L'Imposteur
    let debut = tv.log.length;
    expectOk(await send(host(), 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 1, parties: 1, voteSecondes: 30 } }));
    const { roles: rolesImp, pair } = game();
    const imp = ids.find((id) => rolesImp[id] === 'imposteur');
    const civils = ids.filter((id) => id !== imp);
    // Reprise pendant la découverte : le mot revient sur le seul téléphone du joueur.
    const syncImp = await reprise(civils[0]);
    expect(syncImp.gamePrivate.secret).toEqual({ type: 'mot', mot: pair.civil });
    for (const id of ids) expectOk(await send(phone[id], 'game:action', { type: 'PRET' }));
    expectOk(await send(host(), 'game:action', { type: 'PASSER' }));
    expect(game().phase).toBe('vote');
    for (const id of civils) expectOk(await send(phone[id], 'game:action', { type: 'VOTE', data: { targetId: imp } }));
    expectOk(await send(phone[imp], 'game:action', { type: 'VOTE', data: { targetId: civils[0] } }));
    t.time.runUntil(() => game().over);
    await settle();
    // Aucun mot vers la télé ; le mot des civils n'atteint pas l'imposteur avant la révélation.
    expect(fuites(tv.log.slice(debut), [pair.civil, pair.imposteur])).toEqual([]);
    const avantRevelation = (id) => events(phone[id], 'game:private').filter((g) => g.gameId === 'imposteur' && !g.view.reveal);
    expect(fuites(avantRevelation(imp), [pair.civil])).toEqual([]);
    for (const id of civils) expect(fuites(avantRevelation(id), [pair.imposteur])).toEqual([]);
    await verifierScores('imposteur');
    await retourMenu();

    // ---------------------------------------------------------------- 5. Loups
    debut = tv.log.length;
    const debutSent = sent.length;
    expectOk(await send(host(), 'menu:select', { gameId: 'loups', settings: { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 30 } }));
    const rolesLoups = { ...game().roles };
    const loups = ids.filter((id) => rolesLoups[id] === 'loup');
    const cible = ids.find((id) => rolesLoups[id] === 'villageois');
    t.time.runUntil(() => game().phase === 'nuit' && game().step === 'loups');
    // Reprise du loup en pleine nuit : vue privée complète.
    const syncLoup = await reprise(loups[0]);
    expect(syncLoup.gamePrivate.me.roleId).toBe('loup');
    expect(syncLoup.gamePrivate.action.type).toBe('loups');
    // Timing de nuit : une action nocturne ne doit produire aucune émission publique.
    await settle();
    const publiquesAvant = sent.filter((m) => m.channel === `room:${code}`).length;
    for (const id of loups) expectOk(await send(phone[id], 'game:action', { type: 'LOUPS', data: { targetId: cible } }));
    await settle();
    const publiquesApres = sent.filter((m) => m.channel === `room:${code}`).length;
    expect(publiquesApres - publiquesAvant, 'émission publique déclenchée par une action de nuit').toBe(0);
    t.time.runUntil(() => game().phase === 'vote');
    const vivants = ids.filter((id) => game().alive[id]);
    for (const id of vivants) {
      const contre = rolesLoups[id] === 'loup' ? vivants.find((x) => rolesLoups[x] !== 'loup') : loups[0];
      expectOk(await send(phone[id], 'game:action', { type: 'VOTE', data: { targetId: contre } }));
    }
    t.time.runUntil(() => game().over);
    await settle();
    // Télé : aucun rôle de vivant, aucune vue privée avant la fin.
    for (const { view } of events({ log: tv.log.slice(debut) }, 'game:state')) {
      if (view.over) continue;
      expect(view.roles).toBeNull();
      for (const p of view.players) if (p.alive) expect(p.role).toBeNull();
    }
    expect(tv.log.slice(debut).some((e) => e.event === 'game:private')).toBe(false);
    // Joueurs vivants hors loups : jamais la liste des rôles ni la meute.
    for (const id of ids.filter((x) => rolesLoups[x] !== 'loup')) {
      for (const g of events(phone[id], 'game:private').filter((x) => x.gameId === 'loups')) {
        if (g.view.screen === 'fin' || g.view.screen === 'spectateur') continue;
        expect(g.view.roles).toBeUndefined();
        expect(g.view.meute).toBeUndefined();
      }
    }
    // Chaque étape de nuit a une échéance commune, à pas fixe.
    const nuit = sent.slice(debutSent).filter((m) => m.event === 'game:private' && m.payload.view?.phase === 'nuit' && m.payload.view.night === 1);
    const echeances = [...new Set(nuit.map((m) => `${m.payload.view.step}:${m.payload.view.deadline}`))];
    expect(new Set(echeances.map((e) => e.split(':')[0])).size).toBe(echeances.length);
    await verifierScores('loups');
    await retourMenu();

    // ---------------------------------------------------------------- 6. Tournée générale
    expectOk(await send(host(), 'menu:select', { gameId: 'tournee', settings: { cartes: 12, voteSecondes: 20 } }));
    expectOk(await send(host(), 'game:action', { type: 'CONFIRMER', data: { majeurs: true } }));
    let reprisTournee = false;
    for (let i = 0; i < 200 && !game().over; i += 1) {
      const s = game();
      if (s.phase === 'vote') {
        if (!reprisTournee) {
          const sync = await reprise(ids[2]);
          expect(sync.gameState.phase).toBe('vote');
          expect(sync.gamePrivate.vote).toMatchObject({ myChoice: null });
          reprisTournee = true;
        }
        for (const [k, id] of ids.entries()) {
          if (game().phase !== 'vote') break;
          const choix = s.carte.type === 'vote' ? ids[(k + 1) % ids.length] : k === 0 ? 'deja' : 'jamais';
          expectOk(await send(phone[id], 'game:action', { type: 'REPONSE', data: { choix } }));
        }
      } else {
        expectOk(await send(tv, 'tv:action', { type: 'SUIVANTE' }));
      }
    }
    expect(game().over).toBe(true);
    expect(reprisTournee).toBe(true);
    await settle();
    await verifierScores('tournee');
    await retourMenu();

    // ---------------------------------------------------------------- 7. Meurtre au manoir
    debut = tv.log.length;
    expectOk(await send(host(), 'menu:select', { gameId: 'manoir' }));
    const { solution, mains } = game();
    // Reprise : la main revient sur le seul téléphone du joueur.
    const syncManoir = await reprise(ids[3]);
    expect(syncManoir.gamePrivate.main.map((c) => c.id)).toEqual(mains[ids[3]]);
    // Un joueur accuse à tort (éliminé, la partie continue), un autre accuse juste.
    const autreSuspect = ['helene', 'leon', 'bastien', 'margaux', 'florentin', 'capucine'].find((s) => s !== solution.suspect);
    expectOk(await send(phone[ids[3]], 'game:action', { type: 'ACCUSER', data: { suspectId: autreSuspect, armeId: solution.arme, pieceId: solution.piece } }));
    expect(game().over).toBe(false);
    expectOk(await send(phone[ids[4]], 'game:action', { type: 'ACCUSER', data: { suspectId: solution.suspect, armeId: solution.arme, pieceId: solution.piece } }));
    await waitFor(tv, 'game:state', (s) => s.gameId === 'manoir' && s.view.over === true);
    await settle();
    // Télé : solution nulle avant la fin, aucune main, aucune vue privée.
    for (const e of tv.log.slice(debut)) {
      if (e.event === 'game:private') throw new Error('vue privée reçue par la télé');
      if (e.event === 'game:state' && !e.payload.view.over) expect(e.payload.view.solution).toBeNull();
    }
    expect(JSON.stringify(tv.log.slice(debut))).not.toMatch(/"main"|"mains"/);
    // Chaque téléphone ne voit que sa propre main.
    for (const id of ids) {
      for (const g of events(phone[id], 'game:private').filter((x) => x.gameId === 'manoir')) {
        expect(g.view.me.id).toBe(id);
        expect(g.view.main.map((c) => c.id)).toEqual(mains[id]);
      }
    }
    const scoresManoir = await verifierScores('manoir');
    expect(scoresManoir.gained[ids[4]]).toBeGreaterThan(0);
    await retourMenu();

    // ---------------------------------------------------------------- Bilan
    expect(room().history.map((h) => h.gameId)).toEqual(['aventure', 'imposteur', 'loups', 'tournee', 'manoir']);
    const somme = Object.fromEntries(ids.map((id) => [id, room().history.reduce((a, h) => a + h.gained[id], 0)]));
    expect(room().scores).toEqual(somme);
    expect(violations).toEqual([]);
    expect(events(tv, 'game:private')).toEqual([]);
    // Jamais de déconnexion forcée : même salle de bout en bout, même liste de joueurs.
    expect(room().state.players.map((p) => p.id)).toEqual(ids);
    expect(events(tv, 'room:closed')).toEqual([]);
  }, 120_000);
});
