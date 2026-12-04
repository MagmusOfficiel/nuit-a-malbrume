// Validation des charges utiles reçues des clients (docs/protocol.md).
// Le serveur ne fait confiance à rien : type, longueur et forme sont vérifiés ici,
// les règles de jeu (phase, hôte, vote périmé…) par le moteur.

import { ROOM } from '@malbrume/engine';

export const PROTOCOL_VERSION = 1;

/** Erreur de protocole renvoyée dans l'accusé de réception. */
export class ProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const ERROR_MESSAGES = {
  BAD_REQUEST: 'Requête invalide.',
  ROOM_NOT_FOUND: 'Salle introuvable.',
  BAD_TOKEN: 'Session expirée.',
  NO_SESSION: "Rejoignez d'abord une salle.",
  NOT_ALLOWED: 'Vous ne pouvez pas faire cela.',
  ALREADY_SEATED: 'Vous êtes déjà dans cette salle.',
  SERVER_BUSY: 'Trop de salles ouvertes, réessayez plus tard.'
};

export function bad(message = ERROR_MESSAGES.BAD_REQUEST) {
  return new ProtocolError('BAD_REQUEST', message);
}

const ID_MAX = 64;
const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = new RegExp(`^[A-Z]{${ROOM.CODE_LENGTH}}$`);

// Caractères de contrôle et invisibles retirés des prénoms (contrôles C0/C1, espaces
// de largeur nulle, marques et isolats de direction). Construit à partir des points de code.
const INVISIBLE_RANGES = [
  [0x00, 0x1f],
  [0x7f, 0x9f],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff]
];
const hex = (n) => `\\u${n.toString(16).padStart(4, '0')}`;
const INVISIBLE_RE = new RegExp(`[${INVISIBLE_RANGES.map(([a, b]) => `${hex(a)}-${hex(b)}`).join('')}]`, 'g');

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
}

/** Charge utile : un objet simple (absent = objet vide). */
export function payloadObject(payload) {
  if (payload === undefined || payload === null) return {};
  if (!isPlainObject(payload)) throw bad('La charge utile doit être un objet.');
  return payload;
}

/** `protocol` facultatif ; s'il est présent, il doit valoir 1. */
export function checkProtocol(p) {
  if (p.protocol !== undefined && p.protocol !== PROTOCOL_VERSION) {
    throw bad(`Version de protocole non prise en charge (attendue : ${PROTOCOL_VERSION}).`);
  }
}

/** Code de salle : 4 lettres, accepté en minuscules et avec espaces autour. */
export function roomCode(value) {
  if (typeof value !== 'string') throw bad('Code de salle manquant.');
  const code = value.trim().toUpperCase();
  if (!CODE_RE.test(code)) throw new ProtocolError('ROOM_NOT_FOUND', ERROR_MESSAGES.ROOM_NOT_FOUND);
  return code;
}

/** Jeton opaque (UUID v4 produit par crypto.randomUUID). */
export function token(value) {
  if (typeof value !== 'string' || !TOKEN_RE.test(value)) throw new ProtocolError('BAD_TOKEN', ERROR_MESSAGES.BAD_TOKEN);
  return value.toLowerCase();
}

/** Prénom : chaîne non vide d'au plus 16 caractères (après nettoyage), sans caractère de contrôle. */
export function playerName(value) {
  if (typeof value !== 'string') throw new ProtocolError('NAME_INVALID', 'Prénom manquant.');
  const cleaned = value.replace(INVISIBLE_RE, '').trim().replace(/\s+/g, ' ');
  if (cleaned.length === 0 || cleaned.length > ROOM.NAME_MAX_LENGTH) {
    throw new ProtocolError('NAME_INVALID', `Le prénom doit faire de 1 à ${ROOM.NAME_MAX_LENGTH} caractères.`);
  }
  return cleaned;
}

/** Identifiant (aventure, personnage, choix, vote, énigme). */
export function identifier(value, label = 'identifiant') {
  if (typeof value !== 'string' || value.length === 0 || value.length > ID_MAX) throw bad(`${label} invalide.`);
  return value;
}

export function optionalIdentifier(value, label) {
  if (value === null || value === undefined) return null;
  return identifier(value, label);
}

export function stepId(value) {
  if (value === undefined || value === null) return undefined;
  if (!Number.isInteger(value) || value < 0) throw bad('stepId invalide.');
  return value;
}

export function assignMode(value) {
  if (value !== 'random' && value !== 'choice') throw bad("Mode d'attribution invalide.");
  return value;
}

/** Réglage du son de la télé : volume entier de 0 à 100 et/ou muet, au moins l'un des deux. */
export function audioSettings(p) {
  const settings = {};
  if (p.volume !== undefined) {
    if (!Number.isInteger(p.volume) || p.volume < 0 || p.volume > 100) throw bad('Volume invalide (entier de 0 à 100).');
    settings.volume = p.volume;
  }
  if (p.muted !== undefined) {
    if (typeof p.muted !== 'boolean') throw bad('Valeur « muted » invalide.');
    settings.muted = p.muted;
  }
  if (Object.keys(settings).length === 0) throw bad('Indiquez « volume » ou « muted ».');
  return settings;
}

export function answer(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 64) throw bad('Réponse invalide.');
  return value;
}
