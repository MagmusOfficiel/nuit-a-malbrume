// Génère les images Android (bannière TV 320 × 180, icônes, écrans de démarrage) sans dépendance
// ni service externe. À relancer avec « npm run android:assets -w @malbrume/client-tv ».
// Fichiers de remplacement : si packages/client-tv/branding/ contient banner.png (320 × 180),
// icon.png (carré) ou icon-foreground.png (carré), ils remplacent les images générées.
// Voir branding/README.md.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const res = resolve(here, '..', 'android', 'app', 'src', 'main', 'res');
const branding = resolve(here, '..', 'branding');

/** Lit un PNG de remplacement et vérifie ses dimensions. Renvoie null s'il est absent. */
function brandingPng(name, check) {
  const file = join(branding, name);
  if (!existsSync(file)) return null;
  const data = readFileSync(file);
  if (data.length < 24 || data.subarray(1, 4).toString('ascii') !== 'PNG') {
    console.error(`[assets] ${name} n'est pas un fichier PNG.`);
    process.exit(1);
  }
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const problem = check(width, height);
  if (problem) {
    console.error(`[assets] ${name} mesure ${width} × ${height} : ${problem}`);
    process.exit(1);
  }
  console.info(`[assets] ${name} : fichier de remplacement utilisé.`);
  return data;
}

const square = (width, height) => (width === height && width >= 192 ? null : 'il faut une image carrée d\'au moins 192 pixels.');

const NIGHT = [7, 9, 12];
const EMBER = [242, 163, 58];
const FOG = [232, 236, 239];
const BLOOD = [214, 42, 51];

// Police matricielle 5 × 7, limitée aux lettres du titre.
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I:['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '11001', '10101', '10011', '10011', '10001'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};
// Lettre accentuée : la lettre de base et un accent grave au-dessus.
const ACCENTED = { 'À': 'A' };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Petite surface de dessin RVBA exportable en PNG (transparente sans couleur de fond). */
function canvas(width, height, color = null) {
  const pixels = Buffer.alloc(width * height * 4);
  const rect = (x, y, w, h, [r, g, b]) => {
    for (let j = Math.max(0, y); j < Math.min(height, y + h); j += 1) {
      for (let i = Math.max(0, x); i < Math.min(width, x + w); i += 1) {
        pixels.set([r, g, b, 255], (j * width + i) * 4);
      }
    }
  };
  if (color) rect(0, 0, width, height, color);
  const disc = (cx, cy, radius, c) => {
    for (let y = Math.floor(cy - radius); y <= cy + radius; y += 1) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) rect(x, y, 1, 1, c);
      }
    }
  };
  const text = (value, top, scale, c) => {
    let x = Math.round((width - (value.length * 6 - 1) * scale) / 2);
    for (const char of value) {
      GLYPHS[ACCENTED[char] ?? char].forEach((row, j) => {
        [...row].forEach((bit, i) => {
          if (bit === '1') rect(x + i * scale, top + j * scale, scale, scale, c);
        });
      });
      if (ACCENTED[char]) {
        rect(x + scale, top - 3 * scale, scale, scale, c);
        rect(x + 2 * scale, top - 2 * scale, scale, scale, c);
      }
      x += 6 * scale;
    }
  };
  const png = () => {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8); // 8 bits, RVBA
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y += 1) {
      pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
    }
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', header),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0))
    ]);
  };
  return { rect, disc, text, png };
}

function banner() {
  const c = canvas(320, 180, NIGHT);
  c.text('GAME', 30, 7, FOG);
  c.text('NIGHT', 92, 7, EMBER);
  c.rect(60, 156, 200, 3, BLOOD);
  return c.png();
}

/** Lune de braise voilée de brume. `safe` réduit le dessin pour les icônes adaptatives. */
function icon(size, { background = NIGHT, safe = 1 } = {}) {
  const c = canvas(size, size, background);
  const mid = (size - 1) / 2;
  c.disc(mid, mid, size * 0.3 * safe, EMBER);
  c.disc(mid + size * 0.12 * safe, mid - size * 0.08 * safe, size * 0.24 * safe, NIGHT);
  c.rect(
    Math.round(mid - size * 0.36 * safe),
    Math.round(mid + size * 0.14 * safe),
    Math.round(size * 0.72 * safe),
    Math.max(1, Math.round(size * 0.05 * safe)),
    FOG
  );
  return c.png();
}

function splash(width, height) {
  const c = canvas(width, height, NIGHT);
  const scale = Math.max(1, Math.floor(Math.min(width, height) / 90));
  c.text('GAMENIGHT', Math.round(height / 2 - 3.5 * scale), scale, EMBER);
  return c.png();
}

function write(relative, data) {
  const target = join(res, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}

if (!existsSync(res)) {
  console.error("[assets] Projet Android absent : lancez d'abord « npx cap add android ».");
  process.exit(1);
}

const customBanner = brandingPng('banner.png', (width, height) =>
  width === 320 && height === 180 ? null : 'la bannière Android TV doit mesurer 320 × 180.'
);
const customIcon = brandingPng('icon.png', square);
const customForeground = brandingPng('icon-foreground.png', square) ?? customIcon;

write('drawable-xhdpi/banner.png', customBanner ?? banner());

// Une icône de remplacement est copiée telle quelle dans chaque densité : Android la met à l'échelle.
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, factor] of Object.entries(DENSITIES)) {
  write(`mipmap-${name}/ic_launcher.png`, customIcon ?? icon(48 * factor));
  write(`mipmap-${name}/ic_launcher_round.png`, customIcon ?? icon(48 * factor));
  write(`mipmap-${name}/ic_launcher_foreground.png`, customForeground ?? icon(108 * factor, { safe: 0.65 }));
}
write(
  'values/ic_launcher_background.xml',
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#07090C</color>\n</resources>\n'
);

const splashFolders = ['drawable'];
for (const orientation of ['land', 'port']) {
  for (const density of Object.keys(DENSITIES)) splashFolders.push(`drawable-${orientation}-${density}`);
}
for (const folder of splashFolders) {
  const file = join(res, folder, 'splash.png');
  if (!existsSync(file)) continue;
  // Dimensions lues dans l'en-tête du PNG existant.
  const current = readFileSync(file);
  write(`${folder}/splash.png`, splash(current.readUInt32BE(16), current.readUInt32BE(20)));
}

console.info('[assets] Bannière, icônes et écrans de démarrage générés.');
