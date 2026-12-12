// Contrôles de structure propres à l'aventure « Nuit à Malbrume » (catalogue).
// Les parties jouées de bout en bout (les 7 fins) sont dans packages/engine/test/malbrume.test.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateAdventure, catalogDir, normalizeNext } from '../src/index.js';
import { estimateSceneSeconds } from '../src/duration.js';
import { LIMITS, pathDurations } from '../src/rules.js';

const adv = JSON.parse(readFileSync(join(catalogDir, 'nuit-a-malbrume.json'), 'utf8'));
const scenes = Object.entries(adv.scenes);

/** Toutes les suites d'une scène (narration, choix, issues d'énigme). */
function exits(scene) {
  if (scene.type === 'narration') return normalizeNext(scene.next);
  if (scene.type === 'choice') return scene.choices.flatMap((c) => normalizeNext(c.next));
  return [...normalizeNext(scene.puzzle.onSuccess.next), ...normalizeNext(scene.puzzle.onTimeout.next)];
}

describe('Nuit à Malbrume : structure', () => {
  it('est valide, sans erreur ni avertissement', () => {
    const result = validateAdventure(adv);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('exige exactement 6 joueurs (un par personnage), 6 personnages, 45 à 60 minutes, en format v2', () => {
    expect(adv.schemaVersion).toBe(2);
    expect(adv.players).toEqual({ min: 6, max: 6 });
    expect(adv.players.min).toBe(adv.characters.length);
    expect(adv.characters).toHaveLength(6);
    expect(adv.durationMinutes).toEqual({ min: 45, max: 60 });
  });

  it('déclare sur chaque scène la durée que donne la mesure commune (src/duration.js)', () => {
    const declared = Object.fromEntries(scenes.map(([id, s]) => [id, s.estimatedSeconds]));
    const measured = Object.fromEntries(scenes.map(([id, s]) => [id, estimateSceneSeconds(adv, s)]));
    expect(declared).toEqual(measured);
  });

  it('garde ses chemins entre 45 et 60 minutes', () => {
    const { shortestNonTragic, longest } = pathDurations(adv);
    console.info(`[durée] validateur : plus court non tragique ${shortestNonTragic} s, plus long ${longest} s`);
    expect(shortestNonTragic).toBeGreaterThanOrEqual(LIMITS.GAME_MIN_SECONDS);
    expect(longest).toBeLessThanOrEqual(LIMITS.GAME_MAX_SECONDS);
  });

  it('a des scènes d’exploration (garage, grenier, remise à bateaux, abords de la forêt) qui donnent un objet ou font avancer l’histoire', () => {
    for (const id of ['s12_garage', 's09_grenier', 's11a_remise', 's11c_lisiere']) {
      expect(adv.scenes[id], id).toBeDefined();
      const effects = adv.scenes[id].onEnter || [];
      expect(effects.some((e) => e.giveItem || e.counter || e.setFlag), id).toBe(true);
    }
    for (const item of adv.items) {
      expect(item.description, item.id).toBeTruthy();
      expect(item.image, item.id).toBe(item.id);
    }
  });

  it('a au moins 5 énigmes, chacune combinant des indices de 2 personnages différents avec un raisonnement déclaré', () => {
    const puzzles = scenes.filter(([, s]) => s.type === 'puzzle');
    expect(puzzles.length).toBeGreaterThanOrEqual(5);
    for (const [id, { puzzle }] of puzzles) {
      const holders = new Set(puzzle.privateClues.map((c) => c.for ?? `objet:${c.holderOf}`));
      expect(holders.size, id).toBeGreaterThanOrEqual(2);
      expect(puzzle.reasoning?.length, id).toBeGreaterThanOrEqual(2);
      expect(puzzle.hint.afterErrors, id).toBe(3);
      expect(puzzle.onTimeout.effects?.length ?? 0, id).toBeGreaterThan(0);
    }
  });

  it('a exactement 7 fins, dont une fin par défaut en dernier', () => {
    expect(adv.endings).toHaveLength(7);
    const last = adv.endings[adv.endings.length - 1];
    expect(last.condition).toBeUndefined();
    expect(last.survivors).toBeUndefined();
  });

  it("chaque scène mène à une fin (aucune scène sans issue)", () => {
    const canEnd = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const [id, scene] of scenes) {
        if (canEnd.has(id)) continue;
        const ok = exits(scene).some((r) => r.ending || r.autoEnding || canEnd.has(r.scene));
        if (ok) {
          canEnd.add(id);
          changed = true;
        }
      }
    }
    expect(scenes.map(([id]) => id).filter((id) => !canEnd.has(id))).toEqual([]);
  });

  it('chaque vote garde au moins un choix ouvert à tous, sans condition', () => {
    for (const [id, scene] of scenes.filter(([, s]) => s.type === 'choice')) {
      const open = scene.choices.filter((c) => !c.condition && !c.onlyFor);
      expect(open.length, id).toBeGreaterThan(0);
    }
  });

  it("propose des scènes d'urgence en 30 s et des durées de vote variées", () => {
    const timers = scenes.filter(([, s]) => s.type === 'choice').map(([, s]) => s.timerSeconds ?? 120);
    expect(timers.filter((t) => t === 30).length).toBeGreaterThanOrEqual(4);
    expect(new Set(timers).size).toBeGreaterThanOrEqual(3);
  });

  it('a converti les choix réservés en actions personnelles (au moins 5 personnages), et a une décision solitaire', () => {
    // Aucun choix de vote réservé : ce qui ne concerne qu'un personnage est une action personnelle.
    const onlyFor = scenes.flatMap(([id, s]) => (s.type === 'choice' ? s.choices.filter((c) => c.onlyFor).map((c) => `${id}/${c.id}`) : []));
    expect(onlyFor).toEqual([]);
    // Action réservée par « for », ou par l'objet requis (son détenteur au départ).
    const holderOf = (itemId) => adv.items.find((i) => i.id === itemId)?.holder;
    const reserved = new Set(
      scenes.flatMap(([, s]) => (s.personalActions || []).map((a) => a.for ?? holderOf(a.requiresItem)).filter(Boolean))
    );
    expect(reserved.size).toBeGreaterThanOrEqual(5);
    expect(scenes.some(([, s]) => s.decidedBy)).toBe(true);
  });

  it('a des conversations dont les réponses sont relues plus tard', () => {
    // Variables posées par un choix de conversation, puis lues par une condition dans une autre scène ou une fin.
    const conversations = { s06_noir: ['confiance', 'sacha_soupconne'], s22_siege: ['confiance', 'oncle_evoque'], s20b_route: ['temoignage', 'pacte_silence'] };
    const read = (node, name, out = []) => {
      if (Array.isArray(node)) node.forEach((n) => read(n, name, out));
      else if (node && typeof node === 'object') {
        if ((node.flag === name || node.counter === name) && (node.add === undefined && node.set === undefined)) out.push(node);
        Object.values(node).forEach((v) => read(v, name, out));
      }
      return out;
    };
    for (const [sceneId, names] of Object.entries(conversations)) {
      expect(adv.scenes[sceneId].type, sceneId).toBe('choice');
      for (const name of names) {
        const others = [...scenes.filter(([id]) => id !== sceneId).map(([, s]) => s), ...adv.endings];
        expect(read(others, name).length, `${sceneId} : ${name} jamais relu`).toBeGreaterThan(0);
      }
    }
  });

  it('pose une image et une ambiance sur chaque scène, un portrait par personnage, une image et une musique par fin', () => {
    for (const [id, scene] of scenes) {
      expect(scene.image, id).toMatch(/^[a-z0-9][a-z0-9_-]*$/);
      expect(scene.sound?.ambience, id).toBeDefined();
    }
    for (const c of adv.characters) expect(c.portrait).toBe(`images/nuit-a-malbrume/portraits/${c.id}.jpg`);
    for (const e of adv.endings) {
      expect(e.image, e.id).toBe(`fin-${e.id}`);
      expect(e.music, e.id).toBeDefined();
    }
  });

  it('contient au moins 3 énigmes avec indices privés, indice payant et conséquence au temps écoulé', () => {
    const puzzles = scenes.filter(([, s]) => s.type === 'puzzle').map(([, s]) => s.puzzle);
    expect(puzzles.length).toBeGreaterThanOrEqual(3);
    for (const p of puzzles) {
      expect(p.privateClues.length).toBeGreaterThanOrEqual(2);
      expect(p.hint).toBeDefined();
      expect(p.onTimeout.next).toBeDefined();
    }
  });

  it('a des paliers de Menace, dont un palier mortel à 100', () => {
    const at = adv.menace.thresholds.map((t) => t.at);
    expect(at).toContain(100);
    const deadly = adv.menace.thresholds.find((t) => t.at === 100);
    expect(deadly.effects.some((e) => e.kill)).toBe(true);
  });

  it('les secrets et indices privés à partager sont lisibles par un autre joueur (repli)', () => {
    const texts = [];
    const collect = (effects) => (effects || []).forEach((e) => e.secret && texts.push(e.secret));
    for (const [, s] of scenes) {
      collect(s.onEnter);
      if (s.type === 'choice') s.choices.forEach((c) => collect(c.effects));
      if (s.type === 'puzzle') s.puzzle.privateClues.forEach((c) => texts.push(c));
    }
    for (const t of texts.filter((x) => (x.fallback ?? 'randomPlayer') === 'randomPlayer')) {
      expect(t.text.startsWith('À lire à voix haute'), t.text).toBe(true);
    }
  });
});
