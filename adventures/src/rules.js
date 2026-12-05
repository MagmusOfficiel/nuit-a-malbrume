// Règles de conception des aventures en version 2 (docs/architecture.md §19).
// Les aventures v1 n'y sont pas soumises. Chaque message porte le champ « rule » :
//   noms     : un personnage cité dans un vote a sa variante ou son masquage ;
//   indices  : les indices et objets d'une énigme sont accessibles sur tous les chemins ;
//   code     : un code se déduit d'indices répartis, sans fragment direct ;
//   risque   : chaque action personnelle annonce son risque ;
//   contexte : chaque vote rappelle la situation ;
//   duree    : premier danger avant 6 min, partie de 45 à 60 min ;
//   fins     : aucune fin n'est impossible à obtenir.
// Ce sont des contrôles statiques : ils lisent les données sans jouer la partie. La preuve que les
// fins sont réellement atteignables reste la simulation (packages/engine/test/endings.test.js).

import { sceneBranches, sceneEffects, reachableScenes } from './graph.js';

export const LIMITS = {
  FIRST_DANGER_MAX_SECONDS: 360,
  GAME_MIN_SECONDS: 45 * 60,
  GAME_MAX_SECONDS: 60 * 60
};

// ---------------------------------------------------------------------------
// (1) Noms des personnages dans les textes de vote
// ---------------------------------------------------------------------------

function mentions(text, name) {
  if (!text) return false;
  const escaped = name.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Mot entier, casse respectée : « Tom » ne correspond ni à « Tomber » ni à « tom ».
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(text.normalize('NFC'));
}

/** Le joueur qui incarne ce personnage peut-il voir ce choix (hors masquage) ? */
function canSee(scene, choice, characterId) {
  if (choice.onlyFor && choice.onlyFor !== characterId) return false;
  const imposed = scene.decidedBy !== undefined && (scene.soloFallback ?? 'group') !== 'group';
  return !(imposed && scene.decidedBy !== characterId);
}

function checkNames(adv, report) {
  for (const [id, scene] of Object.entries(adv.scenes)) {
    if (scene.type !== 'choice') continue;
    const base = `/scenes/${id}`;
    for (const character of adv.characters) {
      const { id: cid, name } = character;
      const variantOf = (choice) => (choice.variants || []).find((v) => v.for === cid);

      scene.choices.forEach((choice, i) => {
        const variant = variantOf(choice);
        if (variant?.label && mentions(variant.label, name)) {
          report.error('noms', `${base}/choices/${i}/variants`, `la variante destinée à « ${name} » cite encore son nom (écrire à la 1re personne)`);
        }
        if (mentions(choice.label, name) && canSee(scene, choice, cid) && !variant) {
          report.error('noms', `${base}/choices/${i}`, `le choix cite « ${name} » sans variante ni masquage pour ce personnage`);
        }
      });

      // Question et rappel du téléphone : ils n'ont pas de variante propre, le personnage cité
      // doit donc avoir une variante ou un masquage sur chacun des choix qu'il peut voir.
      const texts = [
        ['prompt', scene.prompt],
        ['context/phone', scene.context?.phone]
      ];
      for (const [field, text] of texts) {
        if (!mentions(text, name)) continue;
        const bare = scene.choices.filter((c) => canSee(scene, c, cid) && !variantOf(c)).map((c) => c.id);
        if (bare.length) {
          report.error('noms', `${base}/${field}`, `le texte cite « ${name} » : variante ou masquage manquant pour ce personnage sur les choix ${bare.join(', ')}`);
        }
      }

      // Action personnelle : pas de variante, il faut la réserver à un autre personnage.
      (scene.personalActions || []).forEach((action, i) => {
        if (action.for !== undefined && action.for !== cid) return;
        if (mentions(action.label, name) || mentions(action.riskHint, name)) {
          report.error('noms', `${base}/personalActions/${i}`, `l’action cite « ${name} » et peut lui être proposée : reformuler ou la réserver à un autre personnage`);
        }
      });
    }
  }
}

// ---------------------------------------------------------------------------
// (2) Indices et objets accessibles avant chaque énigme
// ---------------------------------------------------------------------------

/** Met à jour l'ensemble des objets sûrement entre les mains d'un joueur (ou montrés). */
function applyItemEffects(items, effects) {
  for (const e of effects || []) {
    if (e.giveItem !== undefined) {
      // « none » laisse l'objet à un personnage sans joueur : il peut rester inaccessible.
      if (e.fallback === 'none') items.delete(e.giveItem);
      else items.add(e.giveItem);
    } else if (e.takeItem !== undefined) items.delete(e.takeItem);
  }
}

/** Objets dont une condition vraie garantit la possession. */
function itemsImpliedBy(cond) {
  if (!cond) return [];
  if (cond.hasItem !== undefined) return [cond.hasItem];
  if (cond.itemShown !== undefined) return [cond.itemShown];
  if (cond.all) return cond.all.flatMap(itemsImpliedBy);
  return [];
}

/** Une action personnelle est facultative : elle peut faire perdre un objet, jamais le garantir. */
function lostByActions(scene) {
  return (scene.personalActions || [])
    .flatMap((a) => a.outcomes.flatMap((o) => o.effects || []))
    .flatMap((e) => (e.takeItem !== undefined ? [e.takeItem] : e.giveItem !== undefined && e.fallback === 'none' ? [e.giveItem] : []));
}

/**
 * Pour chaque scène accessible, les objets possédés quel que soit le chemin suivi (intersection
 * sur tous les chemins), après les effets d'entrée.
 */
function guaranteedItems(adv) {
  // Un palier de Menace peut tomber n'importe quand : l'objet qu'il retire n'est jamais garanti.
  const volatile = new Set(
    (adv.menace?.thresholds || []).flatMap((t) => t.effects || []).flatMap((e) => (e.takeItem !== undefined ? [e.takeItem] : []))
  );
  const initial = new Set((adv.items || []).filter((i) => i.holder && i.fallback !== 'none').map((i) => i.id));
  const incoming = new Map([[adv.start, initial]]);
  const atScene = new Map();
  const queue = adv.scenes[adv.start] ? [adv.start] : [];
  while (queue.length) {
    const id = queue.shift();
    const scene = adv.scenes[id];
    const entered = new Set(incoming.get(id));
    applyItemEffects(entered, scene.onEnter);
    volatile.forEach((item) => entered.delete(item));
    atScene.set(id, entered);

    for (const { rule, effects, condition } of sceneBranches(scene)) {
      if (rule.scene === undefined || !adv.scenes[rule.scene]) continue;
      const out = new Set(entered);
      itemsImpliedBy(condition).forEach((item) => out.add(item));
      lostByActions(scene).forEach((item) => out.delete(item));
      applyItemEffects(out, effects);
      itemsImpliedBy(rule.when).forEach((item) => out.add(item));
      volatile.forEach((item) => out.delete(item));

      const known = incoming.get(rule.scene);
      const merged = known ? new Set([...known].filter((item) => out.has(item))) : out;
      if (!known || merged.size !== known.size) {
        incoming.set(rule.scene, merged);
        queue.push(rule.scene);
      }
    }
  }
  return atScene;
}

function checkPuzzleAccess(adv, report) {
  const available = guaranteedItems(adv);
  for (const [id, scene] of Object.entries(adv.scenes)) {
    if (scene.type !== 'puzzle' || !available.has(id)) continue;
    const base = `/scenes/${id}/puzzle`;
    const have = available.get(id);
    const need = (path, itemId) => {
      if (!have.has(itemId)) {
        report.error('indices', path, `objet « ${itemId} » non garanti avant l’énigme : au moins un chemin y mène sans lui`);
      }
    };
    (scene.puzzle.tvClues || []).forEach((c, i) => {
      if (c.item !== undefined) need(`${base}/tvClues/${i}`, c.item);
    });
    (scene.puzzle.privateClues || []).forEach((c, i) => {
      if (c.holderOf !== undefined) need(`${base}/privateClues/${i}`, c.holderOf);
      if (c.fallback === 'none') {
        report.error('indices', `${base}/privateClues/${i}/fallback`, 'indice perdu si son destinataire n’est pas joué ou est mort : utiliser randomPlayer ou tv');
      }
    });
  }
}

// ---------------------------------------------------------------------------
// (3) Codes : indices répartis, raisonnement, aucun fragment direct
// ---------------------------------------------------------------------------

/**
 * Fragment direct du code dans un texte, ou null :
 *  - motif à trous (« 20** », « 20.. », « ..04 », « 2 0 _ _ ») ;
 *  - au moins 2 chiffres consécutifs de la réponse (« 48 » ou « 4-8 » pour 4826).
 */
export function codeLeak(text, answer) {
  const code = String(answer).replace(/\s/g, '');
  const flat = String(text)
    .replace(/…/g, '..')
    // « 20 * * » devient « 20** ».
    .replace(/(?<=[0-9*_•])[   ]+(?=[*_•])/g, '')
    .replace(/(?<=[*_•])[   ]+(?=[0-9])/g, '');

  for (const [token] of flat.matchAll(/(?<![\p{L}\p{N}])[0-9*_•?#.xX×]{2,}(?![\p{L}\p{N}])/gu)) {
    const groups = token.match(/[0-9]+/g);
    if (!groups) continue;
    if (/[*_•]/.test(token)) return token;
    // Points, « ?? » ou « xx » : un trou seulement si les chiffres visibles sont ceux du code
    // (sinon « Il reste 3... » serait refusé à tort).
    if (/\.{2,}|\?{2,}|#{2,}|[xX×]{2,}/.test(token) && groups.every((g) => code.includes(g))) return token;
  }

  // Chiffres isolés épelés (« 4 8 2 6 », « 4-8 », « 4 - 8 ») : recollés avant la recherche.
  const joined = flat.replace(
    /(?<![0-9])[0-9](?:(?:[   ]*[.·-][   ]*|[   ]+)[0-9](?![0-9]))+/g,
    (m) => m.replace(/[^0-9]/g, '')
  );
  const size = Math.min(2, code.length);
  for (let i = 0; i + size <= code.length; i += 1) {
    const part = code.slice(i, i + size);
    if (joined.includes(part)) return part;
  }
  return null;
}

/** Détenteur d'un objet s'il ne peut y en avoir qu'un ; sinon l'objet lui-même. */
function holderKey(adv, itemId, allEffects) {
  const holders = new Set();
  const declared = (adv.items || []).find((i) => i.id === itemId)?.holder;
  if (declared) holders.add(declared);
  for (const e of allEffects) if (e.giveItem === itemId) holders.add(e.to);
  const [only] = holders;
  return holders.size === 1 && !only.startsWith('@') ? only : `objet:${itemId}`;
}

/** Textes qu'un joueur peut lire pour résoudre l'énigme : [chemin, texte]. */
function clueTexts(adv, id, pz) {
  const base = `/scenes/${id}/puzzle`;
  const texts = [
    [`${base}/title`, pz.title],
    [`${base}/prompt`, pz.prompt]
  ];
  (pz.tvClues || []).forEach((c, i) => texts.push([`${base}/tvClues/${i}`, c.text]));
  (pz.privateClues || []).forEach((c, i) => texts.push([`${base}/privateClues/${i}`, c.text]));
  if (pz.hint) texts.push([`${base}/hint`, pz.hint.text]);
  const linked = new Set([...(pz.tvClues || []).map((c) => c.item), ...(pz.privateClues || []).map((c) => c.holderOf)]);
  (adv.items || []).forEach((item, i) => {
    if (!linked.has(item.id)) return;
    for (const field of ['name', 'description', 'examineText']) {
      if (item[field]) texts.push([`/items/${i}/${field}`, item[field]]);
    }
  });
  return texts;
}

function checkPuzzles(adv, report) {
  const allEffects = [
    ...Object.values(adv.scenes).flatMap(sceneEffects),
    ...(adv.menace?.thresholds || []).flatMap((t) => t.effects || [])
  ];
  for (const [id, scene] of Object.entries(adv.scenes)) {
    if (scene.type !== 'puzzle') continue;
    const pz = scene.puzzle;
    const base = `/scenes/${id}/puzzle`;
    const clues = [...(pz.tvClues || []), ...(pz.privateClues || [])];
    const linked = clues.some((c) => c.item !== undefined || c.about !== undefined || c.holderOf !== undefined || c.for !== undefined);
    if (!linked) report.warn('indices', base, 'aucun indice lié à un objet ou à un personnage');

    if (pz.answerType !== 'code') {
      if (!pz.reasoning) report.warn('code', `${base}/reasoning`, 'étapes de raisonnement non déclarées');
      continue;
    }

    const holders = new Set(
      (pz.privateClues || []).map((c) => (c.for !== undefined ? c.for : holderKey(adv, c.holderOf, allEffects)))
    );
    if (holders.size < 2) {
      report.error('code', `${base}/privateClues`, 'un code doit combiner au moins 2 indices détenus par des personnages différents');
    }
    if (!pz.reasoning?.some((step) => step.trim())) {
      report.error('code', `${base}/reasoning`, 'au moins une étape de raisonnement doit être déclarée');
    }
    for (const [path, text] of clueTexts(adv, id, pz)) {
      for (const answer of pz.answers) {
        const leak = codeLeak(text, answer);
        if (leak) {
          report.error('code', path, `fragment direct du code « ${leak} » dans un texte visible par les joueurs`);
          break;
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// (4) et (5) Risques annoncés et contextes de vote
// ---------------------------------------------------------------------------

/** Nombre de phrases terminées par . ! ? ou … (le texte final sans ponctuation compte aussi). */
function sentenceCount(text) {
  return text.split(/[.!?…]+(?=\s|[»"”]|$)/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
}

function checkVotes(adv, report) {
  for (const [id, scene] of Object.entries(adv.scenes)) {
    if (scene.type !== 'choice') continue;
    const base = `/scenes/${id}`;

    if (!scene.context?.tv.trim() || !scene.context?.phone.trim()) {
      report.error('contexte', `${base}/context`, 'chaque vote doit avoir un contexte non vide pour la télé et le téléphone');
    } else {
      if (sentenceCount(scene.context.tv) > 3) report.warn('contexte', `${base}/context/tv`, 'plus de 3 phrases');
      if (sentenceCount(scene.context.phone) > 1) report.warn('contexte', `${base}/context/phone`, 'plus d’une phrase');
    }

    (scene.personalActions || []).forEach((action, i) => {
      const p = `${base}/personalActions/${i}`;
      const effects = action.outcomes.flatMap((o) => o.effects || []);
      const harmful = effects.some((e) => e.kill !== undefined || e.wound !== undefined);
      const risky = action.risk !== 'faible' || harmful || effects.some((e) => e.menace > 0 || e.setMenace !== undefined);
      const hint = action.riskHint.trim();
      if (risky && (!hint || hint === action.label.trim())) {
        report.error('risque', `${p}/riskHint`, 'action risquée sans indice de risque (texte vide ou simple copie du libellé)');
      }
      if (harmful && action.risk === 'faible') {
        report.warn('risque', `${p}/risk`, 'une action qui peut blesser ou tuer est annoncée à risque faible');
      }
    });
  }
}

// ---------------------------------------------------------------------------
// (6) Durées estimées
// ---------------------------------------------------------------------------

function isDanger(scene) {
  return scene.danger === true || sceneEffects(scene).some((e) => e.kill !== undefined || e.wound !== undefined);
}

/**
 * Plus long chemin depuis start, restreint aux scènes de « allowed ». Les boucles sont regroupées
 * (composantes fortement connexes, algorithme de Tarjan) : chaque scène n'est comptée qu'une fois.
 */
function longestPath(adv, allowed) {
  if (!allowed(adv.start)) return 0;
  const index = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const best = new Map(); // scène -> durée maximale restante, elle comprise
  const next = (id) =>
    sceneBranches(adv.scenes[id])
      .map(({ rule }) => rule.scene)
      .filter((to) => to !== undefined && adv.scenes[to] && allowed(to));

  const visit = (id) => {
    index.set(id, index.size);
    low.set(id, index.get(id));
    stack.push(id);
    onStack.add(id);
    for (const to of next(id)) {
      if (!index.has(to)) {
        visit(to);
        low.set(id, Math.min(low.get(id), low.get(to)));
      } else if (onStack.has(to)) low.set(id, Math.min(low.get(id), index.get(to)));
    }
    if (low.get(id) !== index.get(id)) return;
    const component = stack.splice(stack.indexOf(id));
    component.forEach((s) => onStack.delete(s));
    const own = component.reduce((sum, s) => sum + adv.scenes[s].estimatedSeconds, 0);
    const after = Math.max(0, ...component.flatMap(next).filter((to) => !component.includes(to)).map((to) => best.get(to)));
    component.forEach((s) => best.set(s, own + after));
  };
  visit(adv.start);
  return best.get(adv.start);
}

/** Durée du plus court chemin menant à une fin qui n'est pas tragique (Infinity s'il n'y en a pas). */
function shortestNonTragicPath(adv) {
  const nonTragic = new Set(adv.endings.filter((e) => e.tone !== 'tragique').map((e) => e.id));
  const total = new Map([[adv.start, adv.scenes[adv.start].estimatedSeconds]]);
  const queue = [adv.start];
  let shortest = Infinity;
  while (queue.length) {
    const id = queue.shift();
    for (const { rule } of sceneBranches(adv.scenes[id])) {
      if ((rule.ending !== undefined && nonTragic.has(rule.ending)) || (rule.autoEnding && nonTragic.size)) {
        shortest = Math.min(shortest, total.get(id));
      }
      const to = rule.scene;
      if (to === undefined || !adv.scenes[to]) continue;
      const candidate = total.get(id) + adv.scenes[to].estimatedSeconds;
      if (candidate < (total.get(to) ?? Infinity)) {
        total.set(to, candidate);
        queue.push(to);
      }
    }
  }
  return shortest;
}

/** Bornes (en secondes) que contrôle la règle « duree », d'après les estimatedSeconds. */
export function pathDurations(adv) {
  return { longest: longestPath(adv, () => true), shortestNonTragic: shortestNonTragicPath(adv) };
}

function checkDurations(adv, report) {
  if (!adv.scenes[adv.start]) return;
  const minutes = (s) => `${Math.round(s / 6) / 10} min`;
  const calm = (id) => !isDanger(adv.scenes[id]);

  const beforeDanger = longestPath(adv, calm);
  if (beforeDanger > LIMITS.FIRST_DANGER_MAX_SECONDS) {
    report.error('duree', '/start', `un chemin attend ${minutes(beforeDanger)} avant le premier danger (6 min au plus)`);
  }
  // Aucune sortie vers une fin ne doit rester sur un chemin entièrement sans danger.
  const seen = new Set();
  const queue = calm(adv.start) ? [adv.start] : [];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const { rule } of sceneBranches(adv.scenes[id])) {
      if (rule.scene === undefined) {
        report.error('duree', `/scenes/${id}`, 'une fin peut être atteinte sans avoir rencontré aucun danger');
        break;
      }
      if (adv.scenes[rule.scene] && calm(rule.scene)) queue.push(rule.scene);
    }
  }

  const longest = longestPath(adv, () => true);
  if (longest < LIMITS.GAME_MIN_SECONDS || longest > LIMITS.GAME_MAX_SECONDS) {
    report.error('duree', '/scenes', `le chemin le plus long dure ${minutes(longest)} (attendu : de 45 à 60 min)`);
  }
  const shortest = shortestNonTragicPath(adv);
  if (shortest < LIMITS.GAME_MIN_SECONDS) {
    report.warn('duree', '/scenes', `une fin non tragique est atteignable en ${minutes(shortest)} (45 min attendues)`);
  }
}

// ---------------------------------------------------------------------------
// (7) Fins impossibles à obtenir
// ---------------------------------------------------------------------------

/** Drapeaux qu'une condition exige à vrai. */
function requiredFlags(cond) {
  if (!cond) return [];
  if (cond.flag !== undefined) return cond.is === false ? [] : [cond.flag];
  if (cond.all) return cond.all.flatMap(requiredFlags);
  return [];
}

function checkEndings(adv, report) {
  const reachable = [...reachableScenes(adv)].map((id) => adv.scenes[id]);
  const rules = reachable.flatMap((s) => sceneBranches(s).map((b) => b.rule));
  const cited = new Set(rules.map((r) => r.ending).filter((e) => e !== undefined));
  const auto = rules.some((r) => r.autoEnding);
  const effects = [...reachable.flatMap(sceneEffects), ...(adv.menace?.thresholds || []).flatMap((t) => t.effects || [])];
  const settable = new Set(effects.map((e) => e.setFlag).filter(Boolean));
  for (const [id, flag] of Object.entries(adv.flags || {})) if (flag.default) settable.add(id);
  const shadow = adv.endings.findIndex((e) => !e.condition && !e.survivors);

  adv.endings.forEach((ending, i) => {
    if (cited.has(ending.id)) return;
    const fail = (why) => report.error('fins', `/endings/${i}`, `fin « ${ending.id} » impossible à obtenir : ${why}`);
    if (!auto) return fail('aucune suite ne la cite');
    if (shadow !== -1 && shadow < i) return fail(`« ${adv.endings[shadow].id} », sans condition, passe toujours avant elle`);
    const { gte = 0, lte = adv.characters.length } = ending.survivors || {};
    if (gte > adv.characters.length || lte < 0 || gte > lte) return fail('nombre de survivants impossible');
    const missing = requiredFlags(ending.condition).find((f) => !settable.has(f));
    if (missing) return fail(`le drapeau « ${missing} » n’est jamais posé`);
    return undefined;
  });
}

/**
 * Applique les règles v2 à une aventure déjà conforme au schéma.
 * @param {object} adv
 * @param {{ error: (rule,path,message) => void, warn: (rule,path,message) => void }} report
 */
export function checkDesignRules(adv, report) {
  checkNames(adv, report);
  checkPuzzleAccess(adv, report);
  checkPuzzles(adv, report);
  checkVotes(adv, report);
  checkDurations(adv, report);
  checkEndings(adv, report);
}
