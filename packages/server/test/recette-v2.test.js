// Recette de bout en bout des nouveautés v2 (T-37) : vrai serveur, vraie aventure, une télé et
// 3 téléphones (clients socket.io), de la création de la salle jusqu'à une fin.
// Seuls les minuteurs du jeu sont simulés. Tout ce que chaque client reçoit est journalisé.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, send, events, setupRoom, expectOk, relaxMalbrume } from './helpers.js';

// 3 téléphones : contrainte « 6 exacts » levée en mémoire (voir e2e-nombre-joueurs).
const catalog = relaxMalbrume(loadServerCatalog({ logger: { info() {}, warn() {}, error() {} } }));
const ADVENTURE = catalog.get('nuit-a-malbrume');
const ASSETS = fileURLToPath(new URL('../../../assets/', import.meta.url));
const SOUNDS = JSON.parse(readFileSync(`${ASSETS}sounds/sounds.json`, 'utf8')).sons.map((s) => s.id);

// Camille (hôte), Sacha et Théo : le chemin « grenier » puis « tenir » les mène à la radio du
// garde, énigme dont les indices sont répartis entre téléphones, objet porté et objet montré.
const CHARACTERS = ['camille', 'sacha', 'theo'];
const VOTES = {
  s03d_retour: 'prendre_au_serieux',
  s07b_photos: 'examiner_portraits',
  s10b_theories: 'homme_du_pays',
  s13b_retour: 'fouiller_chalet',
  s14c_veille: 'promesse_revenir',
  s16b_souffle: 'ecouter_dehors',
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
};

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

const last = (client, event) => events(client, event).at(-1);
const dump = (client) => JSON.stringify(client.log);
const inJson = (text) => JSON.stringify(text).slice(1, -1);
const firstName = (characterId) => ADVENTURE.characters.find((c) => c.id === characterId).name;
/** Le prénom en mot entier (les lettres accentuées comptent comme des lettres). */
const names = (text, name) => new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])`, 'u').test(text);

/** Joue toute la partie et renvoie les clients et ce qui a été observé en route. */
async function playFullGame() {
  t = await startTestServer({ catalog, manager: { random: () => 0 } });
  t.server.io.on('connection', (socket) => socket.on('test:barrier', (ack) => ack()));
  const { tv, code, created, players: phones } = await setupRoom(t, ['Alix', 'Billie', 'Charlie']);
  const [host] = phones;
  const state = () => t.room(code).state;
  const flush = () => Promise.all([tv, ...phones].map((c) => c.socket.timeout(2000).emitWithAck('test:barrier')));
  const phoneOf = (characterId) => phones[CHARACTERS.indexOf(characterId)];

  expectOk(await send(host, 'host:openAdventures', {}));
  expectOk(await send(host, 'adventure:select', { adventureId: ADVENTURE.id }));
  for (const [i, characterId] of CHARACTERS.entries()) {
    expectOk(await send(phones[i], 'character:choose', { characterId }));
  }
  expectOk(await send(host, 'game:start', {}));
  await flush();

  const seen = { votes: [], actions: [], shown: [], puzzles: [], examined: null };

  for (let step = 0; step < 60; step += 1) {
    t.time.runUntil(() => ['vote', 'puzzle', 'ending'].includes(state().phase));
    await flush();
    const { sceneId, phase } = state();
    if (phase === 'ending') return { tv, phones, phoneOf, created, seen, state: state(), flush };
    const scene = ADVENTURE.scenes[sceneId];

    if (phase === 'vote') {
      const open = last(tv, 'vote:open');
      const views = phones.map((p) => last(p, 'vote:open'));
      const entry = { sceneId, voteId: open.voteId, tv: open, phones: views, actionsPlayed: 0 };
      seen.votes.push(entry);
      const startedAt = t.time.now;

      // Chaque joueur qui a une action personnelle en joue une avant de voter.
      for (const [i, view] of views.entries()) {
        const action = view.personalActions[0];
        if (!action) continue;
        const ack = await send(phones[i], 'action:perform', { voteId: open.voteId, actionId: action.id });
        expectOk(ack);
        entry.actionsPlayed += 1;
        seen.actions.push({ actionId: action.id, resultId: ack.resultId, characterId: CHARACTERS[i] });
      }
      expect(state().phase, `une action a clos le vote de ${sceneId}`).toBe('vote');

      const want = VOTES[sceneId];
      expect(want, `vote non prévu : ${sceneId}`).toBeDefined();
      for (const [i, view] of views.entries()) {
        if (!view.canVote) continue;
        expectOk(await send(phones[i], 'vote:cast', { voteId: open.voteId, choiceId: want }));
      }
      await flush();
      // Clôture au dernier bulletin, à l'horloge d'ouverture : les actions n'ont rien retardé.
      expect(state().phase, sceneId).not.toBe('vote');
      expect(t.time.now).toBe(startedAt);
      expect(last(tv, 'vote:closed')).toEqual({ voteId: open.voteId, reason: 'all_voted' });
      entry.results = phones.map((p) => last(p, 'vote:result'));
      continue;
    }

    // Énigme : on montre à la télé les objets que ses indices réclament, puis on répond.
    const puzzle = scene.puzzle;
    const { puzzleId } = last(tv, 'puzzle:open');
    const record = { sceneId, puzzleId, privateBefore: [], cluesAfterShow: [] };
    seen.puzzles.push(record);
    record.privateBefore = phones.map((p) =>
      events(p, 'puzzle:private')
        .filter((e) => e.puzzleId === puzzleId)
        .flatMap((e) => e.privateClues.map((c) => c.text))
    );
    for (const clue of puzzle.tvClues.filter((c) => c.item)) {
      const holder = state().items[clue.item]?.holder;
      if (!CHARACTERS.includes(holder)) continue;
      const phone = phoneOf(holder);
      expect(dump(tv), 'indice télé visible avant que l’objet soit montré').not.toContain(inJson(clue.text));
      if (!seen.examined) {
        const before = tv.log.length;
        const ack = expectOk(await send(phone, 'item:examine', { itemId: clue.item }));
        await flush();
        seen.examined = { itemId: clue.item, text: ack.examineText, holder, tvEvents: tv.log.slice(before) };
      }
      expectOk(await send(phone, 'item:show', { itemId: clue.item }));
      await flush();
      seen.shown.push(clue.item);
      record.cluesAfterShow.push(...events(tv, 'puzzle:clue').filter((e) => e.puzzleId === puzzleId));
    }
    expectOk(await send(phones.at(-1), 'puzzle:answer', { puzzleId, answer: puzzle.answers[0] }));
    await flush();
    record.closed = last(tv, 'puzzle:closed');
  }
  throw new Error('Partie non terminée');
}

describe('recette v2 : une partie complète avec 1 télé et 3 téléphones', () => {
  it('devrait respecter contexte, variantes, actions, inventaire, indices et médias quand la partie va jusqu’à une fin', async () => {
    const { tv, phones, created, seen, state } = await playFullGame();

    // --- De la salle à une fin ---
    expect(state.endingId).toBeTruthy();
    for (const client of [tv, ...phones]) expect(last(client, 'ending:show').endingId).toBe(state.endingId);

    // --- Contexte à chaque vote ---
    expect(seen.votes.length).toBeGreaterThanOrEqual(8);
    for (const { sceneId, tv: open, phones: views } of seen.votes) {
      const { context } = ADVENTURE.scenes[sceneId];
      expect(open.context, `télé, ${sceneId}`).toBe(context.tv);
      for (const view of views) expect(view.context, `téléphone, ${sceneId}`).toBe(context.phone);
      expect(open).not.toHaveProperty('choices');
      expect(open).not.toHaveProperty('personalActions');
    }

    // --- Aucun joueur ne reçoit un choix qui le vise à la 3e personne ---
    for (const { sceneId, phones: views, results } of seen.votes) {
      views.forEach((view, i) => {
        const me = firstName(CHARACTERS[i]);
        const labels = [
          ...view.choices.map((c) => c.label),
          ...view.personalActions.map((a) => a.label),
          ...results[i].tally.map((r) => r.label)
        ];
        for (const label of labels) {
          expect(names(label, me), `${sceneId} : « ${label} » reçu par ${me}`).toBe(false);
        }
      });
    }
    // Le cas existe bien sur ce chemin : Sacha reçoit sa version à la 1re personne.
    const veillee = seen.votes.find((v) => v.sceneId === 's03b_veillee');
    expect(veillee.phones[1].choices.map((c) => c.label)).toContain('Je raconte la légende du Veilleur');
    expect(veillee.results[1].tally.map((r) => r.label)).toContain('Je raconte la légende du Veilleur');

    // --- Actions personnelles jouées sans retarder les clôtures (vérifié vote par vote) ---
    expect(seen.actions.length).toBeGreaterThanOrEqual(3);
    // Chaque résultat n'arrive qu'à son acteur.
    for (const { actionId, resultId, characterId } of seen.actions) {
      const index = CHARACTERS.indexOf(characterId);
      phones.forEach((phone, i) => {
        const received = events(phone, 'action:result').filter((r) => r.resultId === resultId);
        expect(received.map((r) => r.actionId), `${actionId} chez ${CHARACTERS[i]}`).toEqual(i === index ? [actionId] : []);
      });
    }
    expect(events(tv, 'action:result')).toHaveLength(0);

    // --- Inventaire : jamais à la télé, jamais aux autres ---
    expect(events(tv, 'inventory:update')).toHaveLength(0);
    expect(dump(tv)).not.toContain('"inventory"');
    expect(phones.flatMap((p) => events(p, 'inventory:update')).length).toBeGreaterThan(0);
    const holdings = phones.map((p) => new Set(events(p, 'inventory:update').flatMap((u) => u.items.map((i) => i.id))));
    // Personne ne meurt sur ce chemin : aucun héritage, chaque objet n'a qu'un détenteur.
    for (const [i, mine] of holdings.entries()) {
      for (const [j, other] of holdings.entries()) {
        if (i < j) for (const itemId of mine) expect(other.has(itemId), itemId).toBe(false);
      }
    }
    // Un objet détenu et jamais montré n'apparaît ni à la télé ni chez les autres.
    const hidden = ADVENTURE.items.filter((item) => holdings.some((h) => h.has(item.id)) && !seen.shown.includes(item.id));
    expect(hidden.length).toBeGreaterThan(0);
    for (const item of hidden) {
      const owner = phones[holdings.findIndex((h) => h.has(item.id))];
      for (const client of [tv, ...phones].filter((c) => c !== owner)) {
        expect(dump(client), `objet « ${item.id} » divulgué`).not.toContain(inJson(item.description));
      }
    }
    // Le texte d'examen reste privé, même après que l'objet a été montré.
    expect(seen.examined.text).toBeTruthy();
    expect(seen.examined.tvEvents).toEqual([]);
    const examiner = phones[CHARACTERS.indexOf(seen.examined.holder)];
    for (const client of [tv, ...phones].filter((c) => c !== examiner)) {
      expect(dump(client)).not.toContain(inJson(seen.examined.text));
    }
    // Les objets montrés le sont à toute la salle.
    expect(seen.shown.length).toBeGreaterThan(0);
    for (const client of [tv, ...phones]) {
      expect(events(client, 'item:shown').map((e) => e.itemId)).toEqual(expect.arrayContaining(seen.shown));
    }

    // --- Énigme à indices combinés : indices répartis, objet porté, objet montré ---
    const radio = seen.puzzles.find((p) => p.sceneId === 's10_radio');
    expect(radio.closed).toMatchObject({ puzzleId: radio.puzzleId, outcome: 'solved' });
    expect(radio.privateBefore.filter((clues) => clues.length > 0).length).toBeGreaterThanOrEqual(2);
    expect(radio.cluesAfterShow.map((e) => e.clue.item)).toContain('carnet_anselme');
    const privateTexts = radio.privateBefore.flat();
    expect(new Set(privateTexts).size).toBe(ADVENTURE.scenes.s10_radio.puzzle.privateClues.length);
    for (const text of privateTexts) expect(dump(tv)).not.toContain(inJson(text));
    for (const [i, clues] of radio.privateBefore.entries()) {
      for (const text of clues) {
        phones.forEach((phone, j) => {
          if (j !== i) expect(dump(phone)).not.toContain(inJson(text));
        });
      }
    }
    expect(events(tv, 'puzzle:private')).toHaveLength(0);

    // --- Repères audio et images reçus par la télé ---
    const scenes = events(tv, 'scene:state');
    for (const scene of scenes) {
      expect(SOUNDS.concat('amb_aucune')).toContain(scene.sound.ambience);
      expect(SOUNDS.concat('mus_aucune')).toContain(scene.sound.music);
      if (scene.sound.sfx) expect(SOUNDS).toContain(scene.sound.sfx);
      expect(Number.isInteger(scene.sound.menaceTier)).toBe(true);
      expect(scene.imageKey).toBeTruthy();
      expect(scene.image).toBe(`images/${ADVENTURE.id}/scenes/${scene.imageKey}.jpg`);
    }
    expect(scenes.some((s) => s.sound.sfx)).toBe(true);
    const effects = events(tv, 'narration:line').map((l) => l.sfx).filter(Boolean);
    expect(effects.length).toBeGreaterThan(0);
    for (const sfx of effects) expect(SOUNDS).toContain(sfx);
    const ending = last(tv, 'ending:show');
    expect(SOUNDS).toContain(ending.sound.music);
    expect(ending.image).toBe(`images/${ADVENTURE.id}/scenes/${ending.imageKey}.jpg`);
    for (const shown of events(tv, 'item:shown')) expect(shown.image).toBeTruthy();
    // Chaque repère reçu a son fichier son sur le disque.
    const cues = new Set([...scenes.flatMap((s) => [s.sound.ambience, s.sound.music, s.sound.sfx]), ...effects, ending.sound.music]);
    for (const cue of [...cues].filter((c) => c && !c.endsWith('_aucune'))) {
      expect(existsSync(`${ASSETS}sounds/${cue}.mp3`), cue).toBe(true);
    }

    // --- Anti-triche sur l'ensemble de la partie ---
    for (const client of [tv, ...phones]) {
      const text = dump(client);
      for (const key of ['answers', 'onSuccess', 'onTimeout', 'outcomes', 'variants', 'holderClues', 'hiddenClues', 'tvToken']) {
        expect(text, `clé interne « ${key} »`).not.toContain(`"${key}":`);
      }
      expect(text).not.toContain(created.tvToken);
      for (const phone of phones) expect(text).not.toContain(phone.token);
    }
  }, 30_000);
});
