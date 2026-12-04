// Traitements audio purs, sur des échantillons mono (Float32Array, valeurs entre -1 et 1).
// Aucune dépendance : testables sans fichier ni réseau.

const SILENCE = 10 ** (-45 / 20);

export function toMono(channels) {
  const [first] = channels;
  const mono = new Float32Array(first.length);
  for (const channel of channels) {
    for (let i = 0; i < mono.length; i += 1) mono[i] += channel[i] / channels.length;
  }
  return mono;
}

export function resample(samples, from, to) {
  if (from === to) return samples;
  const out = new Float32Array(Math.floor((samples.length * to) / from));
  for (let i = 0; i < out.length; i += 1) {
    const position = (i * from) / to;
    const left = Math.floor(position);
    const right = Math.min(left + 1, samples.length - 1);
    out[i] = samples[left] + (samples[right] - samples[left]) * (position - left);
  }
  return out;
}

export function peak(samples) {
  let max = 0;
  for (const value of samples) max = Math.max(max, Math.abs(value));
  return max;
}

function rms(samples) {
  let sum = 0;
  for (const value of samples) sum += value * value;
  return Math.sqrt(sum / (samples.length || 1));
}

function scale(samples, factor) {
  return samples.map((value) => value * factor);
}

/** Retire le silence au début et à la fin (seuil relatif à la crête). */
export function trimSilence(samples) {
  const threshold = peak(samples) * SILENCE;
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) <= threshold) start += 1;
  while (end > start && Math.abs(samples[end - 1]) <= threshold) end -= 1;
  return samples.subarray(start, end);
}

export function fade(samples, rate, fadeIn, fadeOut) {
  const out = Float32Array.from(samples);
  const head = Math.min(Math.round(fadeIn * rate), out.length);
  const tail = Math.min(Math.round(fadeOut * rate), out.length);
  for (let i = 0; i < head; i += 1) out[i] *= i / head;
  for (let i = 0; i < tail; i += 1) out[out.length - 1 - i] *= i / tail;
  return out;
}

/**
 * Boucle sans raccord : les « overlap » échantillons qui suivent la boucle sont fondus sur son début
 * (fondu à puissance constante). La fin de la sortie s'enchaîne alors avec son début.
 */
export function makeLoop(samples, length, overlap) {
  if (samples.length < length + overlap) {
    throw new Error(`Source trop courte pour la boucle : ${samples.length} < ${length + overlap} échantillons`);
  }
  const out = Float32Array.from(samples.subarray(0, length));
  for (let i = 0; i < overlap; i += 1) {
    const angle = ((i / overlap) * Math.PI) / 2;
    out[i] = samples[i] * Math.sin(angle) + samples[length + i] * Math.cos(angle);
  }
  return out;
}

/**
 * Ajoute de part et d'autre une marge prise à l'autre bout de la boucle. Le décalage ajouté par
 * l'encodeur et le décodeur MP3 reste dans la marge : en bouclant de « margin » à « margin + durée »,
 * la lecture n'a ni blanc ni clic.
 */
export function padLoop(loop, margin) {
  const out = new Float32Array(loop.length + 2 * margin);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = loop[(((i - margin) % loop.length) + loop.length) % loop.length];
  }
  return out;
}

/** Écrête en douceur : rien ne change sous la moitié du plafond, rien ne le dépasse. */
function softLimit(samples, ceiling) {
  const knee = ceiling / 2;
  return samples.map((value) => {
    const size = Math.abs(value);
    if (size <= knee) return value;
    return Math.sign(value) * (knee + knee * Math.tanh((size - knee) / knee));
  });
}

/**
 * Normalise en crête, ou en niveau moyen (rmsDb). Dans ce cas les crêtes isolées (gouttes,
 * crépitements) sont limitées en douceur au lieu de maintenir tout le fichier trop bas.
 */
export function normalize(samples, { peakDb, rmsDb }) {
  const max = peak(samples);
  if (max === 0) throw new Error('Signal vide : rien à normaliser');
  const ceiling = 10 ** (peakDb / 20);
  if (rmsDb === undefined) return scale(samples, ceiling / max);
  return softLimit(scale(samples, 10 ** (rmsDb / 20) / rms(samples)), ceiling);
}

/** Superpose les couches sur la première, qui fixe la durée. « at » : instants de départ en secondes. */
export function mix(base, layers, rate) {
  const out = Float32Array.from(base);
  for (const { samples, gain, at } of layers) {
    const source = scale(samples, gain / (peak(samples) || 1));
    for (const time of at) {
      const offset = Math.round(time * rate);
      for (let i = 0; i < source.length && offset + i < out.length; i += 1) out[offset + i] += source[i];
    }
  }
  return out;
}

export function toInt16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    out[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  }
  return out;
}
