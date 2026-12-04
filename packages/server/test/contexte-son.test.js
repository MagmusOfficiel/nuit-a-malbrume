// T-28 : contexte des votes, choix adaptés par joueur, repères de son et d'image, audio:set.
// Vrai serveur Express + Socket.IO, aventure de test autonome.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createCatalog } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { startTestServer, send, waitFor, settle, events, setupRoom, expectOk } from './helpers.js';

const COMMON = 'Écouter Sacha raconter la légende du Veilleur';
const VARIANT = 'Je raconte la légende du Veilleur';
const MUSIC = 'Mettre la musique à fond';
const ABANDON = 'Laisser Camille surveiller seule la porte';
const CONTEXT_TV = 'Le feu baisse. La brume colle aux vitres. Personne ne veut dormir.';
const CONTEXT_PHONE = 'La brume monte : comment passer la soirée ?';

function adventure() {
  return {
    schemaVersion: 1,
    id: 'veillee-test',
    title: 'La veillée',
    summary: 'Aventure de test : variantes, contexte, son et image.',
    durationMinutes: { min: 1, max: 5 },
    players: { min: 2, max: 3 },
    characters: [
      { id: 'camille', name: 'Camille', description: 'Étudiante en médecine.' },
      { id: 'sacha', name: 'Sacha', description: 'Hôte du week-end.' },
      { id: 'nora', name: 'Nora', description: 'Prudente.' }
    ],
    start: 'veillee',
    scenes: {
      veillee: {
        type: 'choice',
        image: 'salon-veillee',
        sound: { ambience: 'amb_cheminee', sfx: 'sfx_porte_grince' },
        context: { tv: CONTEXT_TV, phone: CONTEXT_PHONE },
        prompt: 'Comment passez-vous la soirée ?',
        choices: [
          { id: 'legende', label: COMMON, variants: [{ for: 'sacha', label: VARIANT }], next: 'dehors' },
          { id: 'musique', label: MUSIC, next: 'dehors' },
          { id: 'abandon', label: ABANDON, variants: [{ for: 'camille', hidden: true }], next: 'dehors' }
        ]
      },
      dehors: {
        type: 'narration',
        onEnter: [{ menace: 45 }],
        lines: [{ text: 'Une branche casse dehors.', sfx: 'sfx_branche_casse' }],
        next: { autoEnding: true }
      }
    },
    endings: [{ id: 'aube', title: "L'aube", tone: 'amere', lines: [{ text: 'Le jour se lève.' }] }]
  };
}

let t;
beforeEach(async () => {
  t = await startTestServer({ catalog: createCatalog([adventure()], { validate: validateAdventure }) });
});
afterEach(async () => {
  await t.close();
});

/** p1 = Camille (hôte), p2 = Sacha, p3 = Nora ; la partie s'ouvre directement sur le vote. */
async function startGame() {
  const room = await setupRoom(t, ['Camille', 'Sacha', 'Nora']);
  const [camille, sacha, nora] = room.players;
  expectOk(await send(camille, 'host:openAdventures', {}));
  expectOk(await send(camille, 'adventure:select', { adventureId: 'veillee-test' }));
  expectOk(await send(camille, 'character:choose', { characterId: 'camille' }));
  expectOk(await send(sacha, 'character:choose', { characterId: 'sacha' }));
  expectOk(await send(nora, 'character:choose', { characterId: 'nora' }));
  expectOk(await send(camille, 'game:start', {}));
  for (const client of [room.tv, camille, sacha, nora]) await waitFor(client, 'vote:open');
  return { ...room, camille, sacha, nora };
}

const labels = (vote) => vote.choices.map((c) => c.label);
const tallyLabels = (result) => result.tally.map((r) => r.label);
const open = (client) => events(client, 'vote:open')[0];

async function resume(code, client) {
  const back = await t.connect();
  expectOk(await send(back, 'player:resume', { code, token: client.token }));
  return { back, sync: await waitFor(back, 'session:sync') };
}

describe('contexte et choix adaptés par joueur', () => {
  it('la télé reçoit le contexte TV sans les choix, chaque téléphone la phrase courte', async () => {
    const { tv, camille, sacha, nora } = await startGame();
    expect(open(tv).context).toBe(CONTEXT_TV);
    expect(open(tv)).not.toHaveProperty('choices');
    for (const phone of [camille, sacha, nora]) expect(open(phone).context).toBe(CONTEXT_PHONE);
  });

  it('Sacha reçoit sa variante, les autres la version normale ; le choix masqué disparaît', async () => {
    const { tv, camille, sacha, nora } = await startGame();
    expect(labels(open(sacha))).toEqual([VARIANT, MUSIC, ABANDON]);
    expect(labels(open(nora))).toEqual([COMMON, MUSIC, ABANDON]);
    expect(labels(open(camille))).toEqual([COMMON, MUSIC]);
    expect(JSON.stringify(tv.log)).not.toContain(VARIANT);
    expect(JSON.stringify(camille.log)).not.toContain(VARIANT);
    expect(JSON.stringify(camille.log)).not.toContain(ABANDON);

    const refused = await send(camille, 'vote:cast', { voteId: open(camille).voteId, choiceId: 'abandon' });
    expect(refused.error.code).toBe('NOT_ALLOWED');
  });

  it('la variante compte pour le même choix, et Sacha ne reçoit jamais le libellé commun', async () => {
    const { tv, code, camille, sacha, nora } = await startGame();
    const { voteId } = open(tv);
    expectOk(await send(sacha, 'vote:cast', { voteId, choiceId: 'legende' }));
    expectOk(await send(nora, 'vote:cast', { voteId, choiceId: 'legende' }));
    expectOk(await send(camille, 'vote:cast', { voteId, choiceId: 'musique' }));

    const onTv = await waitFor(tv, 'vote:result');
    expect(onTv).toMatchObject({ winnerChoiceId: 'legende', method: 'majority' });
    // Le choix masqué à Camille, sans voix, n'apparaît pas dans la répartition.
    expect(tallyLabels(onTv)).toEqual([COMMON, MUSIC]);
    expect(onTv.tally[0].count).toBe(2);

    const onSacha = await waitFor(sacha, 'vote:result');
    expect(tallyLabels(onSacha)).toEqual([VARIANT, MUSIC]);
    expect(onSacha.tally[0].count).toBe(2);
    expect(tallyLabels(await waitFor(nora, 'vote:result'))).toEqual([COMMON, MUSIC]);
    expect(tallyLabels(await waitFor(camille, 'vote:result'))).toEqual([COMMON, MUSIC]);
    await settle();
    expect(events(sacha, 'vote:result')).toHaveLength(1);

    const { back, sync } = await resume(code, sacha);
    expect(tallyLabels(sync.voteResult)).toEqual([VARIANT, MUSIC]);
    expect(JSON.stringify([sacha.log, back.log])).not.toContain(COMMON);
  });

  it('à la reconnexion pendant le vote, contexte et variante sont renvoyés', async () => {
    const { code, sacha } = await startGame();
    const { back, sync } = await resume(code, sacha);
    expect(sync.vote.context).toBe(CONTEXT_PHONE);
    expect(labels(sync.vote)).toEqual([VARIANT, MUSIC, ABANDON]);
    expect(sync.sound).toBeNull();
    expect(JSON.stringify(back.log)).not.toContain(COMMON);
  });
});

describe('repères de son et image', () => {
  it('la télé reçoit ambiance, effets, palier de Menace et identifiant d’image', async () => {
    const { tv, code, sacha } = await startGame();
    expect(await waitFor(tv, 'scene:state')).toMatchObject({
      sceneId: 'veillee',
      imageKey: 'salon-veillee',
      image: 'images/veillee-test/scenes/salon-veillee.jpg',
      sound: { ambience: 'amb_cheminee', music: 'mus_calme', sfx: 'sfx_porte_grince', menaceTier: 0 }
    });

    t.time.runUntil(() => t.room(code).state.phase === 'reveal');
    t.time.runUntil(() => t.room(code).state.phase === 'narration');

    // Sans repère propre, la scène suivante garde l'ambiance précédente.
    expect(await waitFor(tv, 'scene:state', (s) => s.sceneId === 'dehors')).toMatchObject({
      imageKey: 'dehors',
      image: 'images/veillee-test/scenes/dehors.jpg',
      sound: { ambience: 'amb_cheminee', music: 'mus_calme', sfx: null, menaceTier: 0 }
    });
    // La Menace franchit un palier à l'entrée : la musique change.
    expect(await waitFor(tv, 'sound:music')).toEqual({ music: 'mus_tension', menaceTier: 1, menace: 45 });
    expect(await waitFor(tv, 'narration:line')).toMatchObject({ sfx: 'sfx_branche_casse' });
    await settle();
    expect(events(sacha, 'sound:music')).toHaveLength(0);

    t.time.runUntil(() => t.room(code).state.phase === 'ending');
    expect(await waitFor(tv, 'ending:show')).toMatchObject({
      imageKey: 'fin-aube',
      image: 'images/veillee-test/scenes/fin-aube.jpg',
      sound: { ambience: 'amb_cheminee', music: 'mus_fin_amere', sfx: null, menaceTier: 1 }
    });
  });
});

describe('audio:set', () => {
  it('un non-hôte et la télé sont refusés, rien n’est relayé', async () => {
    const { tv, code, sacha } = await startGame();
    expect((await send(sacha, 'audio:set', { volume: 10 })).error.code).toBe('NOT_HOST');
    expect((await send(tv, 'audio:set', { muted: true })).error.code).toBe('NOT_ALLOWED');
    await settle();
    expect(events(tv, 'audio:set')).toHaveLength(0);
    expect(t.room(code).state.audio).toEqual({ volume: 80, muted: false });
  });

  it('valide le volume (entier de 0 à 100) et le muet', async () => {
    const { code, camille } = await startGame();
    for (const payload of [{}, { volume: -1 }, { volume: 101 }, { volume: 50.5 }, { volume: '50' }, { volume: null }, { muted: 'oui' }]) {
      expect((await send(camille, 'audio:set', payload)).error.code, JSON.stringify(payload)).toBe('BAD_REQUEST');
    }
    expect(t.room(code).state.audio).toEqual({ volume: 80, muted: false });
    expectOk(await send(camille, 'audio:set', { volume: 0 }));
    expectOk(await send(camille, 'audio:set', { volume: 100 }));
  });

  it('le réglage de l’hôte est relayé à la télé, même en pause, et survit à sa reprise', async () => {
    const { tv, code, created, camille } = await startGame();
    expect(await send(camille, 'audio:set', { volume: 30 })).toEqual({ ok: true, volume: 30, muted: false });
    expect(await waitFor(tv, 'audio:set')).toEqual({ volume: 30, muted: false });

    expectOk(await send(camille, 'game:pause', {}));
    expectOk(await send(camille, 'audio:set', { muted: true }));
    expect(await waitFor(tv, 'audio:set', (a) => a.muted)).toEqual({ volume: 30, muted: true });

    const back = await t.connect();
    expectOk(await send(back, 'tv:resume', { code, tvToken: created.tvToken }));
    const sync = await waitFor(back, 'session:sync');
    expect(sync.audio).toEqual({ volume: 30, muted: true });
    expect(sync.sound).toEqual({ ambience: 'amb_cheminee', music: 'mus_calme', menaceTier: 0 });
    expect(sync.scene.imageKey).toBe('salon-veillee');
    expect(sync.vote.context).toBe(CONTEXT_TV);
  });
});
