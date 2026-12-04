// Validation d'une aventure en deux temps :
//  1. structure : JSON Schema (adventures/schema.json, draft 2020-12, via Ajv) ;
//  2. cohérence : références croisées que JSON Schema ne sait pas exprimer
//     (scènes, fins, personnages, choix, drapeaux et compteurs existants, bornes min <= max,
//     absence d'impasses…).
// Les erreurs bloquent le chargement de l'aventure ; les avertissements signalent
// un défaut probable (scène inatteignable, règle de suite sans cas par défaut…).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';

const here = dirname(fileURLToPath(import.meta.url));
export const schemaPath = join(here, '..', 'schema.json');
export const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));

const DYNAMIC_TARGETS = new Set(['@random', '@randomPlayed', '@decider', '@solver', '@actor', '@all']);

let compiled = null;
function getSchemaValidator() {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    compiled = ajv.compile(schema);
  }
  return compiled;
}

function formatAjvError(err) {
  const path = err.instancePath || '/';
  let message = err.message || 'invalide';
  if (err.keyword === 'additionalProperties' || err.keyword === 'unevaluatedProperties') {
    const prop = err.params.additionalProperty || err.params.unevaluatedProperty;
    message = `propriété inconnue « ${prop} »`;
  } else if (err.keyword === 'required') {
    message = `propriété obligatoire manquante « ${err.params.missingProperty} »`;
  } else if (err.keyword === 'enum') {
    message = `valeur attendue parmi : ${err.params.allowedValues.join(', ')}`;
  } else if (err.keyword === 'const') {
    message = `valeur attendue : ${JSON.stringify(err.params.allowedValue)}`;
  }
  return { path, message };
}

/** Normalise le champ « next » en liste de règles { when?, scene? | ending? | autoEnding? }. */
export function normalizeNext(next) {
  if (next === undefined || next === null) return [];
  if (typeof next === 'string') return [{ scene: next }];
  if (Array.isArray(next)) return next;
  return [next];
}

/** Parcourt une condition et appelle visit(cond) pour chaque nœud. */
function walkCondition(cond, visit) {
  if (!cond || typeof cond !== 'object') return;
  visit(cond);
  if (Array.isArray(cond.all)) cond.all.forEach((c) => walkCondition(c, visit));
  if (Array.isArray(cond.any)) cond.any.forEach((c) => walkCondition(c, visit));
  if (cond.not) walkCondition(cond.not, visit);
}

/** Suites que le moteur peut réellement suivre : rien après la première règle sans « when ». */
function liveRules(next) {
  const rules = normalizeNext(next);
  const fallback = rules.findIndex((r) => !r.when);
  // Aucune règle par défaut : le moteur retombe sur la sélection automatique d'une fin.
  return fallback === -1 ? [...rules, { autoEnding: true }] : rules.slice(0, fallback + 1);
}

/** Suites d'une scène ; openOnly : seulement les choix ouverts à tous et sans condition. */
function sceneExits(scene, openOnly) {
  if (scene.type === 'narration') return liveRules(scene.next);
  if (scene.type === 'puzzle') return [...liveRules(scene.puzzle.onSuccess.next), ...liveRules(scene.puzzle.onTimeout.next)];
  const open = openOnly ? scene.choices.filter((c) => !c.condition && !c.onlyFor) : [];
  return (open.length ? open : scene.choices).flatMap((c) => liveRules(c.next));
}

/** Scènes d'où une fin reste accessible (calcul par point fixe, en partant des fins). */
function scenesLeadingToEnding(adv, openOnly) {
  const done = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, scene] of Object.entries(adv.scenes)) {
      if (done.has(id)) continue;
      if (sceneExits(scene, openOnly).some((r) => r.ending !== undefined || r.autoEnding || done.has(r.scene))) {
        done.add(id);
        changed = true;
      }
    }
  }
  return done;
}

function checkReferences(adv) {
  const errors = [];
  const warnings = [];
  const err = (path, message) => errors.push({ path, message });
  const warn = (path, message) => warnings.push({ path, message });

  const characterIds = new Set();
  adv.characters.forEach((c, i) => {
    if (characterIds.has(c.id)) err(`/characters/${i}/id`, `personnage en double « ${c.id} »`);
    characterIds.add(c.id);
  });

  const endingIds = new Set();
  adv.endings.forEach((e, i) => {
    if (endingIds.has(e.id)) err(`/endings/${i}/id`, `fin en double « ${e.id} »`);
    endingIds.add(e.id);
  });

  const sceneIds = new Set(Object.keys(adv.scenes));
  const flagIds = new Set(Object.keys(adv.flags || {}));
  const counterIds = new Set(Object.keys(adv.counters || {}));

  if (adv.durationMinutes.min > adv.durationMinutes.max) {
    err('/durationMinutes', 'min doit être inférieur ou égal à max');
  }
  if (adv.players.min > adv.players.max) {
    err('/players', 'min doit être inférieur ou égal à max');
  }
  if (adv.characters.length < adv.players.max) {
    err('/characters', `il faut au moins ${adv.players.max} personnages (un par joueur possible)`);
  }

  const checkCharacter = (path, id) => {
    if (!characterIds.has(id)) err(path, `personnage inconnu « ${id} »`);
  };
  const checkTarget = (path, target) => {
    if (!DYNAMIC_TARGETS.has(target)) checkCharacter(path, target);
  };
  const checkRange = (path, range) => {
    if (range && range.gte !== undefined && range.lte !== undefined && range.gte > range.lte) {
      err(path, 'gte doit être inférieur ou égal à lte');
    }
  };
  const checkCondition = (path, cond) => {
    walkCondition(cond, (c) => {
      if (c.flag !== undefined && !flagIds.has(c.flag)) err(path, `drapeau non déclaré « ${c.flag} »`);
      if (c.counter !== undefined && !counterIds.has(c.counter)) err(path, `compteur non déclaré « ${c.counter} »`);
      if (c.alive !== undefined) checkCharacter(path, c.alive);
      if (c.dead !== undefined) checkCharacter(path, c.dead);
      if (c.played !== undefined) checkCharacter(path, c.played);
      if (c.menace) checkRange(path, c.menace);
      if (c.survivors) checkRange(path, c.survivors);
    });
  };
  const checkLines = (path, lines) => {
    (lines || []).forEach((l, i) => {
      if (l.speaker !== undefined) checkCharacter(`${path}/${i}/speaker`, l.speaker);
      if (l.condition) checkCondition(`${path}/${i}/condition`, l.condition);
    });
  };
  const checkEffects = (path, effects) => {
    (effects || []).forEach((e, i) => {
      const p = `${path}/${i}`;
      if (e.setFlag !== undefined && !flagIds.has(e.setFlag)) err(p, `drapeau non déclaré « ${e.setFlag} »`);
      if (e.clearFlag !== undefined && !flagIds.has(e.clearFlag)) err(p, `drapeau non déclaré « ${e.clearFlag} »`);
      if (e.counter !== undefined && !counterIds.has(e.counter)) err(p, `compteur non déclaré « ${e.counter} »`);
      if (e.kill !== undefined) checkTarget(`${p}/kill`, e.kill);
      if (e.secret) checkTarget(`${p}/secret/to`, e.secret.to);
    });
  };

  // Destinations atteintes (pour l'analyse d'accessibilité).
  const edges = new Map(); // sceneId -> Set(sceneId)
  const reachedEndings = new Set();
  let usesAutoEnding = false;

  const checkNext = (path, next, fromScene) => {
    const rules = normalizeNext(next);
    rules.forEach((rule, i) => {
      const p = Array.isArray(next) ? `${path}/${i}` : path;
      if (rule.when) checkCondition(`${p}/when`, rule.when);
      if (rule.scene !== undefined) {
        if (!sceneIds.has(rule.scene)) err(p, `scène inconnue « ${rule.scene} »`);
        else if (fromScene) edges.get(fromScene).add(rule.scene);
      }
      if (rule.ending !== undefined) {
        if (!endingIds.has(rule.ending)) err(p, `fin inconnue « ${rule.ending} »`);
        else reachedEndings.add(rule.ending);
      }
      if (rule.autoEnding) usesAutoEnding = true;
    });
    if (Array.isArray(next) && next.length > 0 && next[next.length - 1].when) {
      warn(path, 'la dernière règle a une condition : prévoir un cas par défaut sans « when »');
    }
  };

  if (!sceneIds.has(adv.start)) err('/start', `scène de départ inconnue « ${adv.start} »`);

  (adv.menace?.thresholds || []).forEach((t, i) => {
    checkLines(`/menace/thresholds/${i}/lines`, t.lines);
    checkEffects(`/menace/thresholds/${i}/effects`, t.effects);
  });

  for (const [sceneId, scene] of Object.entries(adv.scenes)) {
    const base = `/scenes/${sceneId}`;
    edges.set(sceneId, new Set());
    checkLines(`${base}/lines`, scene.lines);
    checkEffects(`${base}/onEnter`, scene.onEnter);

    if (scene.type === 'narration') {
      checkNext(`${base}/next`, scene.next, sceneId);
    } else if (scene.type === 'choice') {
      const choiceIds = new Set();
      scene.choices.forEach((choice, i) => {
        const p = `${base}/choices/${i}`;
        if (choiceIds.has(choice.id)) err(`${p}/id`, `choix en double « ${choice.id} »`);
        choiceIds.add(choice.id);
        if (choice.onlyFor !== undefined) checkCharacter(`${p}/onlyFor`, choice.onlyFor);
        if (choice.condition) checkCondition(`${p}/condition`, choice.condition);
        checkLines(`${p}/lines`, choice.lines);
        checkEffects(`${p}/effects`, choice.effects);
        checkNext(`${p}/next`, choice.next, sceneId);
      });
      if (scene.decidedBy !== undefined) checkCharacter(`${base}/decidedBy`, scene.decidedBy);
      if (
        scene.soloFallback !== undefined &&
        scene.soloFallback !== 'group' &&
        scene.soloFallback !== 'random' &&
        !choiceIds.has(scene.soloFallback)
      ) {
        err(`${base}/soloFallback`, `choix inconnu « ${scene.soloFallback} »`);
      }
      if (scene.soloFallback !== undefined && scene.decidedBy === undefined) {
        warn(`${base}/soloFallback`, 'soloFallback sans decidedBy est ignoré');
      }
      const unconditional = scene.choices.filter((c) => !c.condition && !c.onlyFor);
      if (unconditional.length === 0) {
        warn(`${base}/choices`, 'aucun choix ouvert à tous sans condition : le vote pourrait être vide');
      }
    } else if (scene.type === 'puzzle') {
      const pz = scene.puzzle;
      (pz.privateClues || []).forEach((c, i) => {
        // v2 : un indice privé peut viser le détenteur d'un objet (holderOf) au lieu d'un personnage.
        if (c.for !== undefined) checkCharacter(`${base}/puzzle/privateClues/${i}/for`, c.for);
      });
      for (const key of ['onSuccess', 'onTimeout']) {
        checkLines(`${base}/puzzle/${key}/lines`, pz[key].lines);
        checkEffects(`${base}/puzzle/${key}/effects`, pz[key].effects);
        checkNext(`${base}/puzzle/${key}/next`, pz[key].next, sceneId);
      }
      if (pz.answerType === 'code') {
        pz.answers.forEach((a, i) => {
          if (!/^[0-9]+$/.test(a)) err(`${base}/puzzle/answers/${i}`, 'une réponse de type code ne contient que des chiffres');
        });
      }
      if (pz.answerLength !== undefined) {
        pz.answers.forEach((a, i) => {
          if (a.replace(/\s/g, '').length !== pz.answerLength) {
            warn(`${base}/puzzle/answers/${i}`, `longueur différente de answerLength (${pz.answerLength})`);
          }
        });
      }
    }
  }

  adv.endings.forEach((e, i) => {
    checkLines(`/endings/${i}/lines`, e.lines);
    if (e.condition) checkCondition(`/endings/${i}/condition`, e.condition);
    if (e.survivors) checkRange(`/endings/${i}/survivors`, e.survivors);
  });

  // Accessibilité depuis la scène de départ.
  if (sceneIds.has(adv.start)) {
    const seen = new Set([adv.start]);
    const queue = [adv.start];
    while (queue.length) {
      const id = queue.shift();
      for (const to of edges.get(id) || []) {
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    for (const id of sceneIds) {
      if (!seen.has(id)) warn(`/scenes/${id}`, 'scène inatteignable depuis la scène de départ');
    }
  }

  if (usesAutoEnding) {
    const hasFallback = adv.endings.some((e) => !e.condition && !e.survivors);
    if (!hasFallback) {
      warn('/endings', 'autoEnding utilisé sans fin par défaut (sans condition ni survivants)');
    }
  }
  // Une fin est atteignable si une suite la cite, ou si autoEnding peut la sélectionner.
  if (!usesAutoEnding) {
    adv.endings.forEach((e, i) => {
      if (!reachedEndings.has(e.id)) warn(`/endings/${i}`, `fin « ${e.id} » jamais atteinte`);
    });
  }

  // Impasses : une scène sans aucun chemin vers une fin enfermerait les joueurs.
  const canEnd = scenesLeadingToEnding(adv, false);
  const alwaysCanEnd = scenesLeadingToEnding(adv, true);
  for (const id of sceneIds) {
    if (!canEnd.has(id)) err(`/scenes/${id}`, 'impasse : aucun chemin ne mène à une fin');
    else if (!alwaysCanEnd.has(id)) {
      warn(`/scenes/${id}`, 'impasse possible : la fin dépend d’un choix conditionnel ou réservé');
    }
  }

  return { errors, warnings };
}

/**
 * Valide une aventure (objet JS déjà parsé).
 * @returns {{ valid: boolean, errors: {path:string,message:string}[], warnings: {path:string,message:string}[] }}
 */
export function validateAdventure(adventure) {
  const validate = getSchemaValidator();
  if (!validate(adventure)) {
    return { valid: false, errors: (validate.errors || []).map(formatAjvError), warnings: [] };
  }
  const { errors, warnings } = checkReferences(adventure);
  return { valid: errors.length === 0, errors, warnings };
}

/** Comme validateAdventure, mais lève une erreur lisible si l'aventure est invalide. */
export function assertValidAdventure(adventure, label = adventure?.id ?? 'aventure') {
  const result = validateAdventure(adventure);
  if (!result.valid) {
    const details = result.errors.map((e) => `  - ${e.path} : ${e.message}`).join('\n');
    throw new Error(`Aventure « ${label} » invalide :\n${details}`);
  }
  return result;
}
