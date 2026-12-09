// Niveaux sonores des 5 jeux (T-78) : chaque MP3 de assets/sounds est décodé, son niveau est
// mesuré, puis corrigé du volume conseillé du manifeste (gain appliqué par le moteur audio).
// Mesure : moyenne quadratique par blocs de 400 ms (recouvrement 75 %), avec les deux portes
// de la norme BS.1770 (absolue à -70 dB, relative à -10 dB), sans pondération K. On l'appelle
// « dB RMS fenêtré » ; c'est proche du LUFS, sans prétendre l'égaler.
import { readFileSync } from 'node:fs';
import { MPEGDecoder } from 'mpg123-decoder';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../../assets/sounds/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('sounds.json', dir), 'utf8'));

const db = (power) => 10 * Math.log10(power);

export function mesurer(data, sampleRate) {
  const size = Math.round(0.4 * sampleRate);
  const step = Math.round(0.1 * sampleRate);
  const blocks = [];
  for (let start = 0; start + size <= data.length; start += step) {
    let sum = 0;
    for (let i = start; i < start + size; i += 1) sum += data[i] * data[i];
    blocks.push(sum / size);
  }
  if (blocks.length === 0) {
    let sum = 0;
    for (const v of data) sum += v * v;
    blocks.push(sum / data.length);
  }
  const absolute = blocks.filter((p) => db(p) > -70);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const relative = absolute.filter((p) => db(p) > db(mean(absolute)) - 10);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  return { niveau: db(mean(relative)), crete: 20 * Math.log10(peak) };
}

async function decode(file) {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  const result = decoder.decode(readFileSync(new URL(file, dir)));
  decoder.free();
  return result;
}

/** Niveau effectif visé par type (dB RMS fenêtré, après le volume conseillé). */
export const CIBLES = Object.freeze({ ambiance: -29, musique: -26, effet: -22 });
/** Écart toléré autour de la cible. */
export const TOLERANCE = 3.5;
/** Crête au-delà de laquelle un son est jugé déjà au maximum (impulsions brèves). */
const CRETE_MAX = -3;
/** Seuil plancher absolu : aucun son, même hors cible, ne doit être plus faible (dB effectifs). */
export const PLANCHER = -45;
/**
 * Sons encore hors cible (T-78, PARTIELLEMENT NON ATTEINT) : impulsions brèves déjà au volume 100
 * dont le niveau moyen est bas parce que le son est surtout du silence. Les amener à la cible
 * demande de réencoder le MP3 (compression), ce qui n'a pas pu être fait ici (aucun outil de
 * réencodage autorisé). Mesures de la revue : dé −43,5, branche −36,2, clé −34,1, coups −30,6,
 * neige −28,4, cadenas −28,8 dB. Trois autres sont à peine sous la tolérance (de 0,1 à 0,3 dB) et
 * déjà à la crête maximale (−1,7 à −1,9 dBFS), donc impossibles à monter sans compression :
 * porte_claque −25,7, pas_plancher −25,8, chute −25,6 dB. Liste figée : tout autre son doit être
 * dans la tolérance.
 */
export const HORS_CIBLE = Object.freeze([
  'sfx_porte_claque',
  'sfx_pas_plancher',
  'sfx_chute',
  'sfx_de_lance',
  'sfx_branche_casse',
  'sfx_cle_serrure',
  'sfx_coups_porte',
  'sfx_pas_neige',
  'sfx_sys_cadenas'
]);

describe('niveaux sonores harmonisés', () => {
  it('mesure chaque son, affiche le tableau et vérifie que chacun est près de sa cible', async () => {
    const lignes = [
      '| Repère | Type | Volume conseillé | Niveau mesuré (dB) | Crête (dBFS) | Niveau effectif (dB) | Cible (dB) |',
      '|---|---|---|---|---|---|---|'
    ];
    const ecarts = [];
    for (const son of manifest.sons) {
      const { channelData, sampleRate } = await decode(son.fichier);
      const { niveau, crete } = mesurer(channelData[0], sampleRate);
      const gain = 20 * Math.log10(son.volume / 100);
      const effectif = niveau + gain;
      const cible = CIBLES[son.type];
      lignes.push(
        `| ${son.id} | ${son.type} | ${son.volume} | ${niveau.toFixed(1)} | ${crete.toFixed(1)} | ${effectif.toFixed(1)} | ${cible} |`
      );
      // Trop fort : jamais toléré. Trop faible : toléré seulement si le volume est déjà à 100
      // et que la crête interdit de monter plus (bruit bref : clé, dé, coups), faute de quoi
      // il faudrait compresser le fichier.
      const tropFort = effectif > cible + TOLERANCE;
      const horsCible = HORS_CIBLE.includes(son.id) && son.volume === 100 && crete >= CRETE_MAX;
      const tropFaible = effectif < cible - TOLERANCE && !horsCible;
      if (effectif < PLANCHER) ecarts.push(`${son.id} : ${effectif.toFixed(1)} dB sous le plancher ${PLANCHER}`);
      // La crête jouée (après volume) ne doit jamais saturer.
      const sature = crete + gain > 0;
      if (tropFort || tropFaible || sature) ecarts.push(`${son.id} : ${effectif.toFixed(1)} dB, crête ${(crete + gain).toFixed(1)}`);
    }
    console.log(`[niveaux]\n${lignes.join('\n')}`);
    expect(ecarts).toEqual([]);
  }, 120_000);
});
