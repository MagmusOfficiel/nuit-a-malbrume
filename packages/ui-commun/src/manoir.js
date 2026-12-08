// Logique d'affichage de « Meurtre au manoir », commune à la télé et au téléphone (sans React).
// Les suspects, armes, pièces et le plan viennent du contenu JSON du jeu
// (packages/games/manoir/content/manoir.json) : rien n'est écrit en dur ici. Ces données ne sont pas
// secrètes : seules la solution et les mains le sont, et elles viennent du serveur.
import CONTENT from '../../games/manoir/content/manoir.json';

export const MANOIR_ID = 'manoir';

export const SUSPECTS = CONTENT.suspects.map((s) => ({ id: s.id, nom: s.nom, couleur: s.couleur.hex, presentation: s.presentation }));
export const ARMES = CONTENT.armes.map((a) => ({ id: a.id, nom: a.nom, presentation: a.presentation }));
export const PIECES = CONTENT.pieces.map((p) => ({ id: p.id, nom: p.nom, code: p.code, presentation: p.presentation }));

export const TITRE = CONTENT.titre;
export const INTRODUCTION = CONTENT.introduction;

const TYPES = { suspect: SUSPECTS, arme: ARMES, piece: PIECES };

/** Toutes les cartes : id -> { id, type, nom }. */
const CARTES = new Map(
  Object.entries(TYPES).flatMap(([type, list]) => list.map((c) => [c.id, { id: c.id, type, nom: c.nom }]))
);

export const TYPE_LABELS = { suspect: 'Suspects', arme: 'Armes', piece: 'Pièces' };
export const TYPE_ORDER = ['suspect', 'arme', 'piece'];

/** Fiche d'une carte : { id, type, nom }, ou null. */
export function carte(id) {
  return CARTES.get(id) ?? null;
}

export function cardName(id) {
  return CARTES.get(id)?.nom ?? id ?? '';
}

/** « Le piolet » -> « le piolet » (dans une phrase). */
export function lower(text) {
  return text ? text.charAt(0).toLowerCase() + text.slice(1) : '';
}

export function suspectColor(id) {
  return SUSPECTS.find((s) => s.id === id)?.couleur ?? '#888888';
}

/** Cartes d'un type, dans l'ordre du contenu. */
export function cardsOfType(type) {
  return (TYPES[type] ?? []).map((c) => carte(c.id));
}

// ---------------------------------------------------------------------------
// Images : noms de fichiers de images/LISTE-IMAGES.md, section 9 (dossier assets/images/manoir/).
// Une image absente est remplacée par l'image de remplacement de FallbackImage.
// ---------------------------------------------------------------------------

const IMAGE_DIR = 'images/manoir';
const IMAGE_SUBDIR = { suspect: 'suspects', arme: 'armes', piece: 'pieces' };

/** Illustration d'une carte (1:1) : images/manoir/<suspects|armes|pieces>/<id>.jpg */
export function cardImagePath(id) {
  const c = CARTES.get(id);
  return c ? `${IMAGE_DIR}/${IMAGE_SUBDIR[c.type]}/${c.id}.jpg` : null;
}

export const SCENES = ['manoir', 'fin-resolue', 'fin-impunie'];

/** Décor de la télé (16:9) : le manoir pendant l'enquête, puis la fin. */
export function sceneImagePath(view) {
  if (!view) return null;
  if (view.over) return `${IMAGE_DIR}/scenes/${view.gagnantId ? 'fin-resolue' : 'fin-impunie'}.jpg`;
  return `${IMAGE_DIR}/scenes/manoir.jpg`;
}

/** Toutes les images du jeu (vérifiées par les tests contre LISTE-IMAGES.md). */
export function allImagePaths() {
  return [...CARTES.keys()].map(cardImagePath).concat(SCENES.map((s) => `${IMAGE_DIR}/scenes/${s}.jpg`));
}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

const PLAN = CONTENT.plan;
const COULOIR = '.';

const estCouloir = (x, y) => y >= 0 && y < PLAN.cases.length && x >= 0 && x < PLAN.cases[y].length && PLAN.cases[y][x] === COULOIR;
const cle = (x, y) => `${x},${y}`;

function buildLayout() {
  const byCode = new Map(PIECES.map((p) => [p.code, p]));
  const boxes = new Map();
  const couloirs = [];
  PLAN.cases.forEach((ligne, y) => {
    [...ligne].forEach((c, x) => {
      if (c === COULOIR) {
        couloirs.push({ x, y });
        return;
      }
      const piece = byCode.get(c);
      if (!piece) return;
      const b = boxes.get(piece.id) ?? { x0: x, y0: y, x1: x, y1: y };
      boxes.set(piece.id, { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y) });
    });
  });
  const passages = new Map();
  for (const p of PLAN.passagesSecrets) {
    passages.set(p.de, p.vers);
    passages.set(p.vers, p.de);
  }
  const portes = new Set(PLAN.portes.map((p) => cle(p.couloir.x, p.couloir.y)));
  return {
    largeur: PLAN.largeur,
    hauteur: PLAN.hauteur,
    pieces: PIECES.map((p) => ({ ...p, ...boxes.get(p.id), passageVers: passages.get(p.id) ?? null })),
    couloirs: couloirs.map((c) => ({ ...c, porte: portes.has(cle(c.x, c.y)) })),
    portes: PLAN.portes.map((p) => ({ piece: p.piece, case: { ...p.case }, couloir: { ...p.couloir } }))
  };
}

/** Plan prêt à dessiner : pièces (boîtes englobantes), cases de couloir, portes. */
export const LAYOUT = buildLayout();

/** Pièce de destination d'un passage secret depuis `pieceId`, ou null. */
export function passageDepuis(pieceId) {
  return LAYOUT.pieces.find((p) => p.id === pieceId)?.passageVers ?? null;
}

/** Distances (en cases de couloir, pions ignorés) de chaque case jusqu'à la porte la plus proche de chaque pièce. */
function distancesAuxPieces() {
  const out = new Map();
  for (const piece of PIECES) {
    const dist = new Map();
    const file = [];
    for (const p of PLAN.portes.filter((d) => d.piece === piece.id)) {
      const k = cle(p.couloir.x, p.couloir.y);
      if (!dist.has(k)) {
        dist.set(k, 0);
        file.push(p.couloir);
      }
    }
    while (file.length) {
      const { x, y } = file.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const k = cle(nx, ny);
        if (!estCouloir(nx, ny) || dist.has(k)) continue;
        dist.set(k, dist.get(cle(x, y)) + 1);
        file.push({ x: nx, y: ny });
      }
    }
    out.set(piece.id, dist);
  }
  return out;
}

const DISTANCES = distancesAuxPieces();

/**
 * Déplacements proposés au joueur après le lancer de dé.
 * - `pieces` : pièces où il peut entrer ce tour-ci ;
 * - `approches` : pour chaque autre pièce, la case accessible la plus proche de sa porte, avec le
 *   nombre de pas qu'il restera à faire (jamais la pièce qu'il vient de quitter).
 * @param {{cases:{x:number,y:number}[], pieces:string[]}|null} destinations calculées par le moteur
 * @param {string|null} pieceActuelle pièce où se trouve le pion (null : couloir)
 */
export function moveOptions(destinations, pieceActuelle = null) {
  if (!destinations) return { pieces: [], approches: [] };
  const pieces = destinations.pieces.map((id) => carte(id)).filter(Boolean);
  const approches = [];
  for (const piece of PIECES) {
    if (destinations.pieces.includes(piece.id) || piece.id === pieceActuelle) continue;
    const dist = DISTANCES.get(piece.id);
    let best = null;
    for (const c of destinations.cases) {
      const d = dist.get(cle(c.x, c.y));
      if (d === undefined) continue;
      if (!best || d < best.d) best = { x: c.x, y: c.y, d };
    }
    if (best) approches.push({ pieceId: piece.id, nom: piece.nom, x: best.x, y: best.y, reste: best.d + 1 });
  }
  approches.sort((a, b) => a.reste - b.reste || a.nom.localeCompare(b.nom, 'fr'));
  return { pieces, approches };
}

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------

/** « Léon Vasseur, avec le piolet, dans la cave voûtée » */
export function hypothesisText(h) {
  if (!h) return '';
  return `${cardName(h.suspect)}, avec ${lower(cardName(h.arme))}, dans ${lower(cardName(h.piece))}`;
}

/** Ligne du journal public (hypothèse réfutée ou non, accusation). */
export function historyLine(entry, names = {}) {
  const n = (id) => names[id] ?? id;
  if (entry.type === 'accusation') {
    return entry.juste
      ? `${n(entry.joueurId)} accuse ${hypothesisText(entry.accusation)} : c'est juste !`
      : `${n(entry.joueurId)} accuse ${hypothesisText(entry.accusation)} : c'est faux, ${n(entry.joueurId)} quitte l'enquête.`;
  }
  return entry.refuteurId
    ? `${n(entry.refuteurId)} a montré une carte à ${n(entry.enqueteurId)}.`
    : `Personne n'a pu réfuter ${n(entry.enqueteurId)}.`;
}

const ETAPES = {
  debut: 'lance le dé',
  deplacement: 'se déplace',
  hypothese: 'peut formuler une hypothèse',
  refutation: 'attend une réfutation',
  apres: 'termine son tour'
};

export function etapeText(etape) {
  return ETAPES[etape] ?? '';
}

/** Noms des joueurs : id -> prénom (vue publique). */
export function namesOf(view) {
  return Object.fromEntries((view?.joueurs ?? []).map((j) => [j.id, j.name]));
}

/** Nom du joueur, ou « vous » si c'est moi. */
export function who(id, names, meId) {
  return id === meId ? 'vous' : names[id] ?? id;
}

// ---------------------------------------------------------------------------
// Carnet d'enquête
// ---------------------------------------------------------------------------

/** Marques manuelles, dans l'ordre du cycle : rien, écarté (✗), soupçon (?). */
export const MARKS = ['', 'x', '?'];
export const MARK_LABELS = { '': 'non coché', x: 'écarté', '?': 'soupçon' };

export function nextMark(mark) {
  const i = MARKS.indexOf(mark ?? '');
  return MARKS[(i + 1) % MARKS.length];
}

/**
 * Cases cochées automatiquement : mes cartes et les cartes que l'on m'a montrées.
 * @returns {Record<string, {source:'main'}|{source:'vue', parIds:string[]}>}
 */
export function autoMarks(pv) {
  const out = {};
  for (const n of pv?.notes ?? []) {
    const id = n.carte?.id;
    if (!id) continue;
    const prev = out[id];
    const parIds = prev?.parIds ?? [];
    out[id] = { source: 'vue', parIds: parIds.includes(n.parId) ? parIds : [...parIds, n.parId] };
  }
  // La carte en cours de présentation (avant même que les notes soient relues).
  if (pv?.carteMontree?.carte?.id) {
    const id = pv.carteMontree.carte.id;
    const parIds = out[id]?.parIds ?? [];
    if (!parIds.includes(pv.carteMontree.parId)) out[id] = { source: 'vue', parIds: [...parIds, pv.carteMontree.parId] };
  }
  for (const c of pv?.main ?? []) out[c.id] = { source: 'main' };
  return out;
}

/** Empreinte d'une distribution : identifie la partie, pour ne pas reprendre le carnet d'une autre. */
export function handFingerprint(main) {
  return (main ?? [])
    .map((c) => c.id)
    .sort()
    .join('|');
}

export const NOTEBOOK_PREFIX = 'gamenight.manoir.carnet';

export function notebookKey(roomCode, playerId) {
  return `${NOTEBOOK_PREFIX}.${roomCode ?? 'salle'}.${playerId ?? 'joueur'}`;
}

/** Lit les marques manuelles enregistrées ; {} si absentes, illisibles ou d'une autre partie. */
export function loadNotebook(storage, key, fingerprint) {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (data?.fingerprint !== fingerprint || typeof data.marks !== 'object' || data.marks === null) return {};
    return Object.fromEntries(Object.entries(data.marks).filter(([id, m]) => CARTES.has(id) && MARKS.includes(m) && m !== ''));
  } catch {
    return {};
  }
}

export function saveNotebook(storage, key, fingerprint, marks) {
  try {
    storage?.setItem(key, JSON.stringify({ fingerprint, marks }));
  } catch {
    // écriture refusée (navigation privée) : le carnet reste valable tant que la page est ouverte
  }
}
