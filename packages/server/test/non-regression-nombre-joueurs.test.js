// T-94 : non-régression transverse. Pour CHAQUE module du registre (vrai catalogue), le serveur
// accepte ou refuse le lancement exactement comme compteJoueurs (ui-commun) pour min-1, min, max
// et max+1 ; le refus porte { actuel, min, max }. Vérifie aussi qu'aucune trace du bouton
// « couper le son » de la télé, du bruit d'oiseau ni du tutoriel « Comment jouer » ne subsiste.
// La partie télé (cartes et salon d'attente) est dans packages/client-tv/test/nombre-joueurs-tv.test.jsx.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { loadServerCatalog } from '../src/catalog.js';
import { compteJoueurs } from '../../ui-commun/src/jeux.js';
import { startTestServer, setupRoom, send, expectOk } from './helpers.js';

const quiet = { info() {}, warn() {}, error() {} };
const RACINE = fileURLToPath(new URL('../../../', import.meta.url));
const noms = (n) => Array.from({ length: n }, (_, i) => `Joueur${i + 1}`);

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

async function demarrer() {
  t = await startTestServer({ catalog: loadServerCatalog({ logger: quiet }), manager: { random: () => 0 } });
  return t.manager.menuGames();
}

async function salle(n) {
  return setupRoom(t, noms(n));
}

// Liste des jeux lue une fois (sans serveur durable) pour générer les cas dynamiquement.
const probe = await startTestServer({ catalog: loadServerCatalog({ logger: quiet }) });
const JEUX = probe.manager.menuGames().map(({ id, name, minPlayers, maxPlayers }) => ({ id, name, min: minPlayers, max: maxPlayers }));
await probe.close();
const CAPACITE = Math.max(...JEUX.map((j) => j.max));

describe('registre : le serveur suit compteJoueurs pour chaque jeu', () => {
  it('devrait exposer les 5 jeux du registre', () => {
    expect(JEUX.map((j) => j.id).sort()).toEqual(['aventure', 'imposteur', 'loups', 'manoir', 'tournee']);
  });

  for (const jeu of JEUX) {
    const cas = [
      ['min-1', jeu.min - 1],
      ['min', jeu.min],
      ['max', jeu.max],
      ['max+1', jeu.max + 1]
    ].filter(([, n]) => n >= 1);

    for (const [nom, n] of cas) {
      const attendu = compteJoueurs({ actuel: n, min: jeu.min, max: jeu.max });
      it(`devrait ${attendu.peutLancer ? 'accepter' : 'refuser'} ${jeu.id} à ${n} joueurs (${nom}) comme compteJoueurs`, async () => {
        await demarrer();
        if (n > CAPACITE) {
          // Au-delà du plus grand maxPlayers, la salle est complète : le joueur en trop ne peut même pas entrer.
          await expect(salle(n)).rejects.toThrow('ROOM_FULL');
          return;
        }
        const { players } = await salle(n);
        const ack = await send(players[0], 'menu:select', { gameId: jeu.id });
        if (attendu.peutLancer) {
          expectOk(ack);
        } else {
          expect(ack).toMatchObject({
            ok: false,
            error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: n, min: jeu.min, max: jeu.max } }
          });
        }
      });
    }
  }

  it('devrait appliquer la même règle à game:start de l’aventure à min-1, min et max+1', async () => {
    const aventure = JEUX.find((j) => j.id === 'aventure');
    for (const nom of ['min-1', 'min', 'max+1']) {
      await t?.close();
      await demarrer();
      const { players, code } = await salle(aventure.min);
      const hote = players[0];
      expectOk(await send(hote, 'menu:select', { gameId: 'aventure' }));
      expectOk(await send(hote, 'adventure:select', { adventureId: 'nuit-a-malbrume' }));
      let n = aventure.min;
      if (nom === 'min-1') {
        expectOk(await send(players[players.length - 1], 'player:leave', {}));
        n -= 1;
      } else if (nom === 'max+1') {
        const etat = t.room(code).state;
        etat.players.push({ ...etat.players[etat.players.length - 1], id: 'p-extra', isHost: false });
        n += 1;
      }
      const attendu = compteJoueurs({ actuel: n, min: aventure.min, max: aventure.max });
      const ack = await send(hote, 'game:start', {});
      if (attendu.peutLancer) expectOk(ack);
      else {
        expect(ack).toMatchObject({
          ok: false,
          error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: n, min: aventure.min, max: aventure.max } }
        });
      }
    }
  });
});

function fichiers(dossier, extensions, acc = []) {
  for (const nom of readdirSync(dossier)) {
    if (nom === 'node_modules' || nom === 'dist' || nom === 'build') continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) fichiers(chemin, extensions, acc);
    else if (extensions.some((e) => nom.endsWith(e))) acc.push(chemin);
  }
  return acc;
}

const sourcesTv = fichiers(join(RACINE, 'packages/client-tv/src'), ['.js', '.jsx', '.css']);
const sourcesCommunes = fichiers(join(RACINE, 'packages/ui-commun/src'), ['.js', '.jsx', '.css']);

function occurrences(liste, motif) {
  return liste.filter((f) => motif.test(readFileSync(f, 'utf8'))).map((f) => f.replace(RACINE, ''));
}

describe('aucune trace des éléments supprimés', () => {
  it('devrait ne laisser aucun bouton « couper le son » dans le code de la télé', () => {
    expect(occurrences([...sourcesTv, ...sourcesCommunes], /MuteButton|setLocalMuted|Couper le son|Remettre le son/i)).toEqual([]);
  });

  it('devrait ne laisser aucun tutoriel « Comment jouer » dans le code de la télé ni ui-commun', () => {
    const toutes = [...sourcesTv, ...sourcesCommunes];
    expect(occurrences(toutes, /COMMENT_JOUER|commentJouer|useHowToPlay|^\s*import .*HowToPlay|\.howto\b|className=["']howto/)).toEqual([]);
  });

  it('devrait ne garder aucun composant HowToPlay (fichier absent ou module vide)', () => {
    const f = join(RACINE, 'packages/client-tv/src/game/HowToPlay.jsx');
    if (existsSync(f)) {
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n').trim();
      expect(code).toBe('export {};');
    }
  });

  it('devrait ne référencer aucun son d’oiseau (amb_foret_nuit) dans les aventures, le manifeste et les crédits', () => {
    expect(existsSync(join(RACINE, 'assets/sounds/amb_foret_nuit.mp3'))).toBe(false);
    const cibles = [
      ...fichiers(join(RACINE, 'adventures'), ['.json', '.md', '.js']),
      ...fichiers(join(RACINE, 'assets/sounds'), ['.json', '.md']),
      ...fichiers(join(RACINE, 'docs'), ['.md']).filter((f) => !f.endsWith('historique-demandes.md'))
    ];
    expect(occurrences(cibles, /amb_foret_nuit/)).toEqual([]);
    const manifeste = JSON.parse(readFileSync(join(RACINE, 'assets/sounds/sounds.json'), 'utf8'));
    expect(JSON.stringify(manifeste)).not.toMatch(/oiseau|rossignol|chouette|hibou|foret_nuit/i);
  });

  it('devrait garder une ambiance valide sur chaque repère de Malbrume (aucun son inconnu)', () => {
    const aventure = readFileSync(join(RACINE, 'adventures/catalog/nuit-a-malbrume.json'), 'utf8');
    const manifeste = readFileSync(join(RACINE, 'assets/sounds/sounds.json'), 'utf8');
    const utilises = new Set(aventure.match(/\b(?:amb|mus|sfx)_[a-z_]+\b/g) ?? []);
    for (const id of utilises) expect(manifeste, id).toContain(id);
  });
});
