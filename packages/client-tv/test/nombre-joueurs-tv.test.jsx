// @vitest-environment node
// T-94 : les cartes de la télé et le salon d'attente affichent, pour chaque jeu du vrai registre
// serveur, les mêmes valeurs que la fonction partagée compteJoueurs / plageJoueurs, à min-1, min,
// max et max+1 joueurs. Le pendant serveur est packages/server/test/non-regression-nombre-joueurs.test.js.
// Environnement Node (rendu statique) : les modules de jeu du serveur lisent leur contenu avec
// new URL('file:…'), ce que jsdom ne permet pas.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MenuLobby } from '../src/game/screens/Menu.jsx';
import { compteJoueurs, plageJoueurs } from '../../ui-commun/src/jeux.js';
import { loadServerCatalog } from '../../server/src/catalog.js';
import { defaultGameModules, createRegistry, menuEntry } from '../../server/src/games.js';

const quiet = { info() {}, warn() {}, error() {} };
const catalog = loadServerCatalog({ logger: quiet });
// Mêmes entrées que celles envoyées par le serveur dans tv:create et menu:list.
const GAMES = [...createRegistry(defaultGameModules).values()].map((mod) => menuEntry(mod, { catalog }));

const joueurs = (n) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `Joueur${i + 1}`, isHost: i === 0, connected: true, alive: true }));

function rendre(n, menuHighlight = null) {
  const game = { games: GAMES, scores: {}, lastScores: null, room: { code: 'ABCD', phase: 'lobby', menuHighlight, players: joueurs(n) } };
  return renderToStaticMarkup(<MenuLobby game={game} joinUrl={null} onCloseRoom={() => {}} />);
}

const texte = (html) => html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
const unique = (html, motif) => [...html.matchAll(motif)].map((m) => texte(m[1]));

/** Les cartes (`<li>` de .game-cards), dans l'ordre du registre. */
const cartes = (html) => [...html.matchAll(/<button[^>]*class="game-card([^"]*)"[^>]*>(.*?)<\/button>/gs)].map((m) => ({ classes: m[1], html: m[2] }));

describe('télé : cartes et salon d’attente alignés sur compteJoueurs', () => {
  it('devrait recevoir les 5 jeux du registre avec leurs bornes', () => {
    expect(GAMES.map((g) => g.id).sort()).toEqual(['aventure', 'imposteur', 'loups', 'manoir', 'tournee']);
    for (const g of GAMES) expect(g.maxPlayers).toBeGreaterThanOrEqual(g.minPlayers);
  });

  for (const jeu of GAMES) {
    const min = jeu.minPlayers;
    const max = jeu.maxPlayers;
    const cas = [
      ['min-1', min - 1],
      ['min', min],
      ['max', max],
      ['max+1', max + 1]
    ].filter(([, n]) => n >= 1);

    for (const [nom, n] of cas) {
      const attendu = compteJoueurs({ actuel: n, min, max });

      it(`devrait afficher pour ${jeu.id} à ${n} joueurs (${nom}) la plage, le message et le bouton de compteJoueurs`, () => {
        const html = rendre(n, jeu.id);
        const carte = cartes(html)[GAMES.findIndex((g) => g.id === jeu.id)];

        // Carte : plage identique à plageJoueurs, avertissement identique au message partagé.
        expect(unique(carte.html, /<span class="game-card-players">(.*?)<\/span>/g)[0]).toContain(plageJoueurs({ min, max }));
        const avertissements = unique(carte.html, /<span class="game-card-warning">(.*?)<\/span>/g);
        expect(avertissements).toEqual(attendu.message ? [attendu.message] : []);
        expect(carte.classes.includes('is-disabled')).toBe(!attendu.peutLancer);

        // Salon d'attente : libellé, message et bouton Lancer.
        expect(unique(html, /data-testid="lobby-count"[^>]*>(.*?)<\/p>/g)).toEqual([attendu.libelle]);
        expect(unique(html, /<p class="lobby-count-message">(.*?)<\/p>/g)).toEqual(attendu.message ? [attendu.message] : []);
        const lancer = html.match(/<button[^>]*class="[^"]*lobby-launch[^"]*"[^>]*>/)[0];
        expect(/aria-disabled="true"/.test(lancer)).toBe(!attendu.peutLancer);
      });
    }
  }

  it('devrait afficher « n/6 joueurs » pour l’aventure (nombre exact) et une plage pour les autres', () => {
    const html = rendre(4, 'aventure');
    expect(unique(html, /data-testid="lobby-count"[^>]*>(.*?)<\/p>/g)).toEqual(['4/6 joueurs']);
    const plages = unique(html, /<span class="game-card-players">(.*?)<\/span>/g);
    GAMES.forEach((g, i) => expect(plages[i]).toContain(plageJoueurs({ min: g.minPlayers, max: g.maxPlayers })));
  });

  it('devrait ne montrer ni bouton « couper le son » ni tutoriel sur le menu de la télé', () => {
    const html = rendre(6, 'aventure');
    expect(html).not.toMatch(/couper le son|remettre le son/i);
    expect(html).not.toMatch(/role="dialog"|class="howto|comment jouer/i);
  });
});
