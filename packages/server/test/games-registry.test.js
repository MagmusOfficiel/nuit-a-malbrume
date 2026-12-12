// Registre des modules de jeu et contrat de module (src/games.js).
import { describe, it, expect } from 'vitest';
import { checkGameModule, createRegistry, loadGameModules, resolveSettings, menuEntry, defaultGameModules } from '../src/games.js';
import aventure from '../../games/aventure/index.js';
import sondage from './fixtures/sondage.js';
import { miniCatalog } from './helpers.js';

describe('registre des jeux', () => {
  it('charge les modules de packages/games/*, dont le module « aventure »', async () => {
    const modules = await loadGameModules();
    expect(modules.map((m) => m.id)).toContain('aventure');
    const registry = createRegistry(defaultGameModules);
    expect(registry.get('aventure')).toBe(aventure);
  });

  it('chaque module chargé respecte le contrat', () => {
    for (const mod of [...defaultGameModules, sondage]) expect(checkGameModule(mod)).toEqual([]);
  });

  it('refuse un module incomplet ou un identifiant en double', () => {
    expect(checkGameModule({ id: 'X!', name: '' })).toEqual(expect.arrayContaining(['id invalide ([a-z0-9-], 1 à 32 caractères)', 'name manquant']));
    expect(() => createRegistry([{ ...sondage, publicView: undefined }])).toThrow(/invalide/);
    expect(() => createRegistry([sondage, { ...sondage }])).toThrow(/double/);
    expect(() => createRegistry([{ ...sondage, id: 'autre', base: true }])).toThrow();
  });

  it('valide les réglages de l’hôte : types, bornes, valeurs par défaut, clés inconnues', () => {
    expect(resolveSettings(sondage, {})).toEqual({ settings: { rounds: 1, durationSeconds: 30 } });
    expect(resolveSettings(sondage, { rounds: 3 }).settings.rounds).toBe(3);
    expect(resolveSettings(sondage, { rounds: 0 }).error).toBeDefined();
    expect(resolveSettings(sondage, { rounds: '2' }).error).toBeDefined();
    expect(resolveSettings(sondage, { triche: true }).error).toMatch(/inconnu/);
    const catalog = miniCatalog();
    expect(resolveSettings(aventure, { adventureId: 'mini-cabane' }, { catalog }).settings).toEqual({ adventureId: 'mini-cabane' });
    expect(resolveSettings(aventure, { adventureId: 'nulle-part' }, { catalog }).error).toBeDefined();
  });

  it('l’entrée du menu ne contient aucune fonction', () => {
    const entry = menuEntry(aventure, { catalog: miniCatalog() });
    expect(entry).toMatchObject({ id: 'aventure', minPlayers: 2, maxPlayers: 3 });
    expect(entry.settings[0].options).toEqual([{ value: 'mini-cabane', label: expect.any(String) }]);
    expect(JSON.parse(JSON.stringify(entry))).toEqual(entry);
  });
});
