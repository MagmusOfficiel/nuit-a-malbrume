// Télécharge les sources listées dans assets/sounds/sounds.json, fabrique les MP3 mono et CREDITS.md.
//
//   node scripts/preparer-sons.js                 tout reconstruire
//   node scripts/preparer-sons.js amb_pluie       un ou plusieurs repères seulement
//   node scripts/preparer-sons.js --hors-ligne    n'utiliser que les sources déjà en cache
//   node scripts/preparer-sons.js --credits       régénérer CREDITS.md seulement
//
// Les originaux sont mis en cache hors du dépôt (variable SONS_CACHE pour choisir le dossier).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Mp3Encoder } from '@breezystack/lamejs';
import { OggVorbisDecoder } from '@wasm-audio-decoders/ogg-vorbis';
import { MPEGDecoder } from 'mpg123-decoder';

import { fade, makeLoop, mix, normalize, padLoop, resample, toInt16, toMono, trimSilence } from './sons/audio.js';
import { buildCredits } from './sons/credits.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const soundsDir = join(root, 'assets', 'sounds');
const cacheDir = process.env.SONS_CACHE || join(tmpdir(), 'malbrume-sons');
const manifest = JSON.parse(await readFile(join(soundsDir, 'sounds.json'), 'utf8'));

const args = process.argv.slice(2);
const offline = args.includes('--hors-ligne');
const creditsOnly = args.includes('--credits');
const wanted = args.filter((arg) => !arg.startsWith('--'));

const KBPS = 96;

async function original(key) {
  const source = manifest.sources[key];
  const file = join(cacheDir, `${key}.${source.format}`);
  try {
    return await readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (offline) throw new Error(`Source absente du cache : ${file}`);
  const response = await fetch(source.url, { headers: { 'User-Agent': 'malbrume-sons/1.0' } });
  if (!response.ok) throw new Error(`HTTP ${response.status} pour ${source.url}`);
  const data = Buffer.from(await response.arrayBuffer());
  await writeFile(file, data);
  return data;
}

async function decode(key) {
  const data = await original(key);
  const ogg = manifest.sources[key].format === 'ogg';
  const decoder = ogg ? new OggVorbisDecoder() : new MPEGDecoder();
  await decoder.ready;
  const decoded = ogg ? await decoder.decodeFile(data) : decoder.decode(data);
  decoder.free();
  if (!decoded.samplesDecoded) throw new Error(`Fichier illisible : ${key}`);
  return { samples: toMono(decoded.channelData), rate: decoded.sampleRate };
}

function encode(samples, rate) {
  const encoder = new Mp3Encoder(1, rate, KBPS);
  const pcm = toInt16(samples);
  const blocks = [];
  for (let i = 0; i < pcm.length; i += 1152) blocks.push(encoder.encodeBuffer(pcm.subarray(i, i + 1152)));
  blocks.push(encoder.flush());
  return Buffer.concat(blocks.map((block) => Buffer.from(block.buffer, block.byteOffset, block.byteLength)));
}

async function render(sound) {
  const [main, ...extras] = sound.couches;
  const { samples: raw, rate: sourceRate } = await decode(main.source);
  // L'encodeur MP3 n'accepte que les fréquences standard.
  const rate = sourceRate === 48000 ? 48000 : 44100;
  const base = resample(raw, sourceRate, rate);
  const { debut = 0, duree, fondu } = sound.montage;

  if (sound.type === 'effet') {
    const cut = trimSilence(base.subarray(Math.round(debut * rate)));
    const short = cut.subarray(0, Math.round(duree * rate));
    return { samples: normalize(fade(short, rate, 0.005, fondu), { peakDb: -1.5 }), rate };
  }

  const overlap = Math.round(fondu * rate);
  // Source un peu plus courte que prévu : la boucle est raccourcie plutôt que refusée.
  const start = Math.min(Math.round(debut * rate), Math.max(0, base.length - Math.round(duree * rate) - overlap));
  const length = Math.min(Math.round(duree * rate), base.length - start - overlap);
  if (length < 30 * rate) throw new Error(`Boucle de moins de 30 s : ${sound.id}`);
  let loop = makeLoop(base.subarray(start), length, overlap);

  if (extras.length) {
    const layers = [];
    for (const extra of extras) {
      const decoded = await decode(extra.source);
      layers.push({ samples: resample(decoded.samples, decoded.rate, rate), gain: extra.gain, at: extra.instants });
    }
    loop = mix(normalize(loop, { peakDb: -8 }), layers, rate);
  }

  const level = sound.montage.niveau ?? (sound.type === 'musique' ? -18 : -22);
  const margin = Math.round(0.5 * rate);
  return {
    // Plafond plus bas que pour les effets : l'encodage MP3 de la pluie ou du feu dépasse les crêtes.
    samples: padLoop(normalize(loop, { peakDb: -4.5, rmsDb: level }), margin),
    rate,
    loopStart: margin / rate,
    loopEnd: (margin + loop.length) / rate
  };
}

if (!creditsOnly) {
  const unknown = wanted.filter((id) => !manifest.sons.some((sound) => sound.id === id));
  if (unknown.length) throw new Error(`Repères inconnus : ${unknown.join(', ')}`);
  await mkdir(cacheDir, { recursive: true });
  let failures = 0;
  for (const sound of manifest.sons) {
    if (wanted.length && !wanted.includes(sound.id)) continue;
    try {
      const { samples, rate, loopStart, loopEnd } = await render(sound);
      const mp3 = encode(samples, rate);
      const limit = sound.type !== 'effet' ? 1_500_000 : 300_000;
      if (mp3.length > limit) throw new Error(`${mp3.length} octets, limite ${limit}`);
      await writeFile(join(soundsDir, sound.fichier), mp3);
      if (sound.type !== 'effet') {
        sound.debutBoucle = Number(loopStart.toFixed(6));
        sound.finBoucle = Number(loopEnd.toFixed(6));
      }
      console.log(`ok     ${sound.fichier}  ${(samples.length / rate).toFixed(1)} s  ${Math.round(mp3.length / 1000)} Ko`);
    } catch (error) {
      failures += 1;
      console.error(`ÉCHEC  ${sound.id} : ${error.message}`);
    }
  }
  await writeFile(join(soundsDir, 'sounds.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  if (failures) process.exitCode = 1;
}

await writeFile(join(root, 'CREDITS.md'), buildCredits(manifest));
console.log('CREDITS.md à jour');
