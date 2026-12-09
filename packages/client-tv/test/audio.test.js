// Moteur audio de la télé, avec un contexte Web Audio et un « fetch » simulés : changement
// d'ambiance, palier de Menace, volume et coupure de l'hôte, fichier absent, son bloqué.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createAudioManager, FADE } from '../src/audio/audioManager.js';
import { connectGameSound } from '../src/audio/gameSound.js';
import { SoundBadge, MuteButton } from '../src/audio/SoundBadge.jsx';

const manifest = JSON.parse(readFileSync(new URL('../../../assets/sounds/sounds.json', import.meta.url), 'utf8'));
const meta = (id) => manifest.sons.find((s) => s.id === id);

class FakeParam {
  value = 1;
  ramps = [];
  cancelScheduledValues() {}
  setValueAtTime(value) {
    this.value = value;
  }
  // La rampe est supposée terminée : on garde la valeur visée et l'instant d'arrivée.
  linearRampToValueAtTime(value, end) {
    this.value = value;
    this.ramps.push({ value, end });
  }
}

const node = () => ({ connect() {}, disconnect() {} });

function fakeAudio({ state = 'running', canResume = true } = {}) {
  const contexts = [];
  class FakeContext {
    state = state;
    currentTime = 0;
    destination = node();
    gains = [];
    sources = [];
    closed = false;
    constructor() {
      contexts.push(this);
    }
    createGain() {
      const gain = { ...node(), gain: new FakeParam() };
      this.gains.push(gain);
      return gain;
    }
    createBufferSource() {
      const source = {
        loop: false,
        startedAt: null,
        stoppedAt: null,
        connect(gain) {
          source.output = gain;
        },
        start(when, offset = 0) {
          source.startedAt = offset;
        },
        stop(when = 0) {
          source.stoppedAt = when;
        }
      };
      this.sources.push(source);
      return source;
    }
    decodeAudioData(data, resolve, reject) {
      if (data.broken) reject(new Error('illisible'));
      else resolve({ name: data.name });
    }
    resume() {
      if (!canResume) return Promise.reject(new Error('geste requis'));
      this.state = 'running';
      this.onstatechange?.();
      return Promise.resolve();
    }
    suspend() {
      this.state = 'suspended';
      this.onstatechange?.();
      return Promise.resolve();
    }
    close() {
      this.closed = true;
      return Promise.resolve();
    }
    allowResume() {
      canResume = true;
    }
  }
  return { FakeContext, contexts };
}

const fakeFetch = ({ missing = [], broken = [], offline = [] } = {}) => {
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    const name = url.split('/').pop().replace(/\.(mp3|json)$/, '');
    if (offline.includes(name)) throw new TypeError('réseau coupé');
    return {
      ok: !missing.includes(name),
      json: async () => manifest,
      arrayBuffer: async () => ({ name, broken: broken.includes(name) })
    };
  };
  return { fetch, urls };
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

let managers = [];
afterEach(() => {
  managers.forEach((m) => m.destroy());
  managers = [];
});

const memoryStorage = (initial = {}) => {
  const data = new Map(Object.entries(initial));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
};

function setup({ audio: audioOptions, files, target, doc, storage = memoryStorage() } = {}) {
  const { FakeContext, contexts } = fakeAudio(audioOptions);
  const { fetch, urls } = fakeFetch(files);
  const audio = createAudioManager({
    AudioContextClass: FakeContext,
    fetch,
    baseUrl: './sounds/',
    storage,
    target: target ?? new EventTarget(),
    doc: doc ?? Object.assign(new EventTarget(), { hidden: false })
  });
  managers.push(audio);
  const context = contexts[0];
  const master = context.gains[0].gain;
  const playing = () => context.sources.filter((s) => s.startedAt !== null && s.stoppedAt === null);
  const names = () => playing().map((s) => s.buffer.name).sort();
  const find = (name) => context.sources.find((s) => s.buffer.name === name && s.stoppedAt === null);
  return { audio, context, master, urls, playing, names, find };
}

describe('moteur audio : boucles et bouton « Couper le son » (T-78)', () => {
  it('seules les ambiances sont en boucle dans le manifeste', () => {
    for (const s of manifest.sons) {
      expect(s.boucle, s.id).toBe(s.type === 'ambiance');
      if (s.id.startsWith('sfx_')) expect(s.type, s.id).toBe('effet');
    }
  });

  it('une musique se joue une seule fois, une ambiance boucle', async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'amb_pluie', music: 'mus_calme' });
    expect(t.find('mus_calme').loop).toBe(false);
    expect(t.find('amb_pluie').loop).toBe(true);
  });

  it('un effet ne boucle jamais, même demandé comme ambiance', async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'sfx_cri' });
    expect(t.playing()).toHaveLength(0);
    await t.audio.playEffect('sfx_cri');
    expect(t.find('sfx_cri').loop).toBe(false);
  });

  it("toute ambiance s'arrête à l'arrêt de la scène, du jeu ou au retour au menu", async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'amb_pluie', music: 'mus_calme' });
    expect(t.playing()).toHaveLength(2);
    await t.audio.setScene({ ambience: 'amb_aucune', music: 'mus_aucune' });
    expect(t.playing()).toHaveLength(0);
    await t.audio.setScene({ ambience: 'amb_vent' });
    t.audio.stopAll();
    expect(t.playing()).toHaveLength(0);
  });

  it("le changement de jeu et le retour au menu coupent l'ambiance des Loups", async () => {
    const t = setup();
    const handlers = {};
    const socket = { on: (e, h) => (handlers[e] = h), off() {} };
    const controller = { getSnapshot: () => ({ screen: 'room' }), subscribe: () => () => {} };
    connectGameSound({ socket, controller, audio: t.audio });
    handlers['game:state']({ gameId: 'loups', view: { phase: 'nuit', step: 'loups', deadline: 1 } });
    await tick();
    expect(t.names().length).toBeGreaterThan(0);
    handlers['game:state']({ gameId: 'manoir', view: { phase: 'jeu' } });
    expect(t.playing()).toHaveLength(0);

    handlers['game:state']({ gameId: 'loups', view: { phase: 'nuit', step: 'loups', deadline: 1 } });
    await tick();
    expect(t.names().length).toBeGreaterThan(0);
    handlers['room:state']({ phase: 'lobby' });
    expect(t.playing()).toHaveLength(0);
  });

  it('couper le son met le volume à 0, est conservé, et survit aux réglages et au reset', async () => {
    const storage = memoryStorage();
    const t = setup({ storage });
    await t.audio.setScene({ ambience: 'amb_pluie' });
    t.audio.setLocalMuted(true);
    expect(t.master.value).toBe(0);
    expect(t.audio.getSnapshot().localMuted).toBe(true);
    expect(storage.getItem('gamenight.son-coupe')).toBe('1');

    t.audio.setSettings({ volume: 90, muted: false }); // l'hôte ne rétablit pas le son
    expect(t.master.value).toBe(0);
    t.audio.reset();
    expect(t.master.value).toBe(0);

    const t2 = setup({ storage }); // rechargement de l'appli
    expect(t2.master.value).toBe(0);
    t2.audio.setLocalMuted(false);
    expect(t2.master.value).toBe(0.8);
    expect(storage.getItem('gamenight.son-coupe')).toBe('0');
  });

  it('le bouton est présent et reflète son état', () => {
    const t = setup();
    const html = () => renderToStaticMarkup(createElement(MuteButton, { audio: t.audio }));
    expect(html()).toContain('Couper le son');
    t.audio.setLocalMuted(true);
    expect(html()).toContain('Rétablir le son');
  });
});

describe('moteur audio : ambiances', () => {
  it('boucle entre les points du manifeste et monte en fondu', async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'amb_chalet', music: 'mus_aucune', menaceTier: 0 });

    expect(t.names()).toEqual(['amb_chalet']);
    const source = t.find('amb_chalet');
    expect(source).toMatchObject({ loop: true, loopStart: 0.5, loopEnd: 55.5, startedAt: 0.5 });
    expect(source.output.gain.ramps).toEqual([{ value: meta('amb_chalet').volume / 100, end: FADE.scene }]);
  });

  it('enchaîne en fondu au changement de scène, et laisse tourner une boucle identique', async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'amb_chalet' });
    const first = t.find('amb_chalet');

    await t.audio.setScene({ ambience: 'amb_chalet' });
    expect(t.context.sources).toHaveLength(1);

    await t.audio.setScene({ ambience: 'amb_cave' });
    expect(first.stoppedAt).toBe(FADE.scene);
    expect(first.output.gain.value).toBe(0);
    expect(t.names()).toEqual(['amb_cave']);
    expect(t.find('amb_cave').output.gain.value).toBe(meta('amb_cave').volume / 100);

    await t.audio.setScene({ ambience: 'amb_aucune' });
    expect(t.playing()).toHaveLength(0);
  });

  it('deux changements rapprochés : seule la dernière demande est jouée', async () => {
    const t = setup();
    await Promise.all([t.audio.setScene({ ambience: 'amb_lac' }), t.audio.setScene({ ambience: 'amb_vent' })]);
    expect(t.names()).toEqual(['amb_vent']);

    // Aller-retour avant la fin du chargement : la boucle en cours n'est pas relancée.
    const wind = t.find('amb_vent');
    await Promise.all([t.audio.setScene({ ambience: 'amb_lac' }), t.audio.setScene({ ambience: 'amb_vent' })]);
    expect(t.names()).toEqual(['amb_vent']);
    expect(t.find('amb_vent')).toBe(wind);
  });
});

describe('moteur audio : Menace', () => {
  it('passe à la musique du palier en montée progressive', async () => {
    const t = setup();
    await t.audio.setScene({ ambience: 'amb_chalet', music: 'mus_calme', menaceTier: 0 });
    const calm = t.find('mus_calme');
    expect(calm.output.gain.value).toBeCloseTo((meta('mus_calme').volume / 100) * 0.7);

    await t.audio.setScene({ music: 'mus_tension', menaceTier: 1 });
    expect(calm.stoppedAt).toBe(FADE.rise);
    expect(t.find('mus_tension').output.gain.ramps).toEqual([
      { value: (meta('mus_tension').volume / 100) * 0.8, end: FADE.rise }
    ]);
    expect(t.names()).toEqual(['amb_chalet', 'mus_tension']); // l'ambiance ne bouge pas
  });

  it('même musique, palier supérieur : le niveau monte sans relancer la boucle', async () => {
    const t = setup();
    await t.audio.setScene({ music: 'mus_tension', menaceTier: 1 });
    const source = t.find('mus_tension');
    await t.audio.setScene({ music: 'mus_tension', menaceTier: 3 });

    expect(t.context.sources).toHaveLength(1);
    expect(source.output.gain.value).toBeCloseTo(meta('mus_tension').volume / 100);
    expect(source.output.gain.ramps[1].end).toBe(FADE.rise);
  });
});

describe('moteur audio : volume et coupure de l’hôte', () => {
  it('applique le volume, coupe puis rétablit sans arrêter les boucles', async () => {
    const t = setup();
    expect(t.master.value).toBe(0.8);
    await t.audio.setScene({ ambience: 'amb_pluie', music: 'mus_calme' });

    t.audio.setSettings({ volume: 30 });
    expect(t.master.value).toBe(0.3);
    t.audio.setSettings({ muted: true });
    expect(t.master.value).toBe(0);
    expect(t.playing()).toHaveLength(2);
    t.audio.setSettings({ muted: false });
    expect(t.master.value).toBe(0.3);
    expect(t.audio.getSnapshot()).toEqual({ volume: 30, muted: false, localMuted: false, blocked: false });
  });
});

describe('moteur audio : fichier absent ou illisible', () => {
  it('reste silencieux sans erreur, et les autres sons continuent', async () => {
    const t = setup({ files: { missing: ['amb_cave', 'sfx_cri'], broken: ['mus_danger'], offline: ['sfx_loup'] } });
    await t.audio.setScene({ ambience: 'amb_chalet', music: 'mus_calme' });
    const chalet = t.find('amb_chalet');

    await expect(t.audio.setScene({ ambience: 'amb_cave', music: 'mus_danger' })).resolves.not.toThrow();
    expect(chalet.stoppedAt).toBe(FADE.scene);
    expect(t.playing()).toHaveLength(0);

    await expect(t.audio.playEffect('sfx_cri')).resolves.toBeUndefined();
    await expect(t.audio.playEffect('sfx_loup')).resolves.toBeUndefined();
    await expect(t.audio.playEffect('../secret')).resolves.toBeUndefined();
    expect(t.playing()).toHaveLength(0);

    await t.audio.setScene({ ambience: 'amb_vent' });
    await t.audio.playEffect('sfx_lame');
    expect(t.names()).toEqual(['amb_vent', 'sfx_lame']);
    expect(t.urls.every((url) => url.startsWith('./sounds/'))).toBe(true);
  });

  it('sans manifeste, joue le fichier du repère en entier', async () => {
    const t = setup({ files: { missing: ['sounds'] } });
    await t.audio.setScene({ ambience: 'amb_lac' });
    expect(t.find('amb_lac')).toMatchObject({ loop: true, startedAt: 0 });
    expect(t.find('amb_lac').loopEnd).toBeUndefined();
  });

  it('sans Web Audio, toutes les commandes sont sans effet', async () => {
    const audio = createAudioManager({ AudioContextClass: null, baseUrl: './sounds/' });
    await audio.setScene({ ambience: 'amb_lac' });
    await audio.playEffect('sfx_cri');
    audio.setSettings({ volume: 10 });
    audio.reset();
    audio.destroy();
    expect(audio.getSnapshot().blocked).toBe(false);
  });
});

describe('moteur audio : lecture automatique', () => {
  const badge = (audio) => renderToStaticMarkup(createElement(SoundBadge, { audio }));

  it('signale le son bloqué puis le débloque au premier geste', async () => {
    const target = new EventTarget();
    const t = setup({ audio: { state: 'suspended', canResume: false }, target });
    await tick();
    expect(t.audio.getSnapshot().blocked).toBe(true);
    expect(badge(t.audio)).toContain('Son bloqué');

    await t.audio.playEffect('sfx_cri'); // perdu, et non rejoué en retard
    expect(t.playing()).toHaveLength(0);

    t.context.allowResume();
    target.dispatchEvent(new Event('keydown'));
    await tick();
    expect(t.audio.getSnapshot().blocked).toBe(false);
    expect(badge(t.audio)).toBe('');
  });

  it('se tait à l’arrière-plan et reprend au retour', async () => {
    const doc = Object.assign(new EventTarget(), { hidden: false });
    const t = setup({ doc });
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.context.state).toBe('suspended');
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.context.state).toBe('running');
  });

  it('libère le contexte à la destruction', () => {
    const t = setup();
    t.audio.destroy();
    expect(t.context.closed).toBe(true);
  });
});

describe('repères reçus du serveur', () => {
  function wire() {
    const handlers = new Map();
    const socket = {
      on: (event, fn) => handlers.set(event, fn),
      off: (event) => handlers.delete(event)
    };
    let screen = 'room';
    let notify = () => {};
    const controller = {
      getSnapshot: () => ({ screen }),
      subscribe(listener) {
        notify = listener;
        return () => {};
      }
    };
    const calls = [];
    const record =
      (name) =>
      (...args) =>
        calls.push([name, ...args]);
    const audio = Object.fromEntries(
      ['setScene', 'playEffect', 'setSettings', 'stopAll', 'reset'].map((n) => [n, record(n)])
    );
    const disconnect = connectGameSound({ socket, controller, audio });
    const emit = (event, payload) => handlers.get(event)?.(payload);
    const leave = () => {
      screen = 'home';
      notify();
    };
    const take = () => calls.splice(0);
    return { emit, leave, take, disconnect, handlers };
  }

  it('boucles, effets d’histoire, effets système et réglage de l’hôte', () => {
    const t = wire();
    const sound = { ambience: 'amb_chalet', music: 'mus_calme', sfx: 'sfx_porte_grince', menaceTier: 0 };
    t.emit('scene:state', { sound });
    expect(t.take()).toEqual([
      ['setScene', { ambience: 'amb_chalet', music: 'mus_calme', menaceTier: 0 }],
      ['playEffect', 'sfx_porte_grince']
    ]);
    t.emit('sound:music', { music: 'mus_tension', menaceTier: 1, menace: 45 });
    expect(t.take()).toEqual([['setScene', { music: 'mus_tension', menaceTier: 1 }]]);
    t.emit('audio:set', { volume: 30, muted: true });
    expect(t.take()).toEqual([['setSettings', { volume: 30, muted: true }]]);

    t.emit('narration:line', { sfx: 'sfx_cri' });
    t.emit('action:announce', { sfx: 'sfx_verre_brise' });
    t.emit('vote:result', {});
    t.emit('puzzle:closed', { outcome: 'timeout' });
    t.emit('puzzle:closed', { outcome: 'solved' });
    t.emit('death:announce', { sfx: 'sfx_chute' });
    expect(t.take().map(([, cue]) => cue)).toEqual([
      'sfx_cri',
      'sfx_verre_brise',
      'sfx_sys_revelation_vote',
      'sfx_sys_cadenas',
      'sfx_sys_mort',
      'sfx_chute'
    ]);
  });

  it('reprise sans effet rejoué ; silence au salon et à la sortie de la salle', () => {
    const t = wire();
    const settings = { volume: 50, muted: false };
    t.emit('session:sync', { audio: settings, sound: { ambience: 'amb_cave', music: 'mus_danger', menaceTier: 2 } });
    expect(t.take()).toEqual([
      ['setSettings', settings],
      ['setScene', { ambience: 'amb_cave', music: 'mus_danger', menaceTier: 2 }]
    ]);
    t.emit('session:sync', { audio: settings, sound: null });
    t.emit('room:state', { phase: 'vote' });
    t.emit('room:state', { phase: 'lobby' });
    expect(t.take()).toEqual([['setSettings', settings], ['stopAll'], ['stopAll']]);

    t.leave();
    t.emit('narration:line', { sfx: 'sfx_cri' });
    expect(t.take()).toEqual([['reset']]);
    t.disconnect();
    expect(t.handlers.size).toBe(0);
  });
});
