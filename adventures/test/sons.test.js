// Bibliothèque sonore : manifeste complet, licences libres, crédits à jour et fichiers conformes.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { MPEGDecoder } from 'mpg123-decoder';
import { describe, expect, it } from 'vitest';

import { makeLoop, padLoop } from '../../scripts/sons/audio.js';
import { buildCredits } from '../../scripts/sons/credits.js';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const dir = fileURLToPath(new URL('assets/sounds/', root));

const manifest = JSON.parse(read('assets/sounds/sounds.json'));
const schema = JSON.parse(read('adventures/schema.json'));

const SYSTEM = ['sfx_sys_cadenas', 'sfx_sys_mort', 'sfx_sys_revelation_vote'];
const cues = ['ambienceCue', 'musicCue', 'sfxCue']
  .flatMap((name) => schema.$defs[name].enum)
  .filter((cue) => !cue.endsWith('_aucune'));

const TYPE_OF = { amb: 'ambiance', mus: 'musique', sfx: 'effet' };

async function decode(file) {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  const result = decoder.decode(readFileSync(dir + file));
  decoder.free();
  return result;
}

describe('manifeste des sons', () => {
  it('couvre exactement la liste fermée du schéma et les effets système', () => {
    expect(manifest.sons.map((sound) => sound.id).sort()).toEqual([...cues, ...SYSTEM].sort());
  });

  it('nomme les fichiers d’après le repère et ne laisse aucun MP3 orphelin', () => {
    for (const sound of manifest.sons) {
      expect(sound.fichier).toBe(`${sound.id}.mp3`);
      expect(sound.type).toBe(TYPE_OF[sound.id.slice(0, 3)]);
      // Seules les ambiances sont jouées en boucle (T-78).
      expect(sound.boucle).toBe(sound.type === 'ambiance');
      expect(sound.volume).toBeGreaterThan(0);
      expect(sound.volume).toBeLessThanOrEqual(100);
      expect(existsSync(dir + sound.fichier), sound.fichier).toBe(true);
    }
    const files = readdirSync(dir).filter((name) => name.endsWith('.mp3'));
    expect(files.sort()).toEqual(manifest.sons.map((sound) => sound.fichier).sort());
  });

  it('n’emploie que des licences libres sans clause NC ni ND, avec des sources complètes', () => {
    for (const [key, source] of Object.entries(manifest.sources)) {
      expect(['CC0-1.0', 'CC-BY-4.0', 'PD-USGov-FWS'], key).toContain(source.licence);
      expect(source.titre && source.auteur, key).toBeTruthy();
      expect(source.page, key).toMatch(/^https:\/\//);
      expect(source.url, key).toMatch(/^https:\/\//);
    }
    for (const sound of manifest.sons) {
      for (const layer of sound.couches) expect(manifest.sources[layer.source], sound.id).toBeDefined();
    }
  });

  it('a un CREDITS.md à jour qui cite chaque fichier', () => {
    const credits = read('CREDITS.md').replace(/\r\n/g, '\n');
    expect(credits).toBe(buildCredits(manifest));
    for (const sound of manifest.sons) expect(credits).toContain(sound.fichier);
  });
});

describe('fichiers audio', () => {
  it('sont des MP3 mono, assez légers pour l’APK', async () => {
    let total = 0;
    for (const sound of manifest.sons) {
      const bytes = readFileSync(dir + sound.fichier);
      total += bytes.length;
      expect(bytes.length, sound.fichier).toBeLessThan(sound.type !== 'effet' ? 1_500_000 : 300_000);
      // En-tête de la première trame : synchronisation, puis mode de canal 3 = mono.
      expect(bytes[0], sound.fichier).toBe(0xff);
      expect(bytes[3] >> 6, sound.fichier).toBe(3);
      const { channelData, sampleRate, samplesDecoded } = await decode(sound.fichier);
      expect(samplesDecoded / sampleRate, sound.fichier).toBeGreaterThan(sound.type !== 'effet' ? 30 : 0.2);
      expect(channelData[0].some((value) => Math.abs(value) > 0.02), sound.fichier).toBe(true);
    }
    expect(total).toBeLessThan(16_000_000);
  }, 60_000);

  it('donnent des points de bouclage compris dans le fichier, avec une marge périodique', async () => {
    for (const sound of manifest.sons.filter((entry) => entry.type !== 'effet')) {
      const { channelData, sampleRate, samplesDecoded } = await decode(sound.fichier);
      const start = Math.round(sound.debutBoucle * sampleRate);
      const end = Math.round(sound.finBoucle * sampleRate);
      expect(end - start, sound.id).toBeGreaterThanOrEqual(30 * sampleRate);
      expect(end, sound.id).toBeLessThan(samplesDecoded);
      // Un quart de seconde après le début et après la fin de boucle : le même signal, aux pertes MP3 près.
      const data = channelData[0];
      let dot = 0;
      let a = 0;
      let b = 0;
      for (let i = 0; i < sampleRate / 4; i += 1) {
        dot += data[start + i] * data[end + i];
        a += data[start + i] ** 2;
        b += data[end + i] ** 2;
      }
      expect(dot / Math.sqrt(a * b), sound.id).toBeGreaterThan(0.85);
    }
  }, 60_000);
});

describe('traitement des boucles', () => {
  it('enchaîne la fin de la boucle avec son début', () => {
    const ramp = Float32Array.from({ length: 12 }, (_, i) => i / 100);
    const loop = makeLoop(ramp, 8, 4);
    expect(loop).toHaveLength(8);
    // Le premier échantillon est la suite directe du dernier de la boucle.
    expect(loop[0]).toBeCloseTo(ramp[8]);
    expect(loop[7]).toBeCloseTo(ramp[7]);
    expect(() => makeLoop(ramp, 10, 4)).toThrow(/trop courte/);
  });

  it('prend les marges à l’autre bout de la boucle', () => {
    expect([...padLoop(Float32Array.from([1, 2, 3]), 2)]).toEqual([2, 3, 1, 2, 3, 1, 2]);
  });
});
