// Actions personnelles (v2, docs/architecture.md §14) : envoi ciblé, non-blocage du vote,
// conséquences, modes d'annonce, expiration et absence de fuite vers la télé.
import { describe, it, expect } from 'vitest';
import { startedGame, scriptedRandom, PHASES } from './helpers.js';
import { validateAdventure } from '../../../adventures/src/validate.js';

import { actionsAdventure, PRIVATE_TEXT, SECRET_TEXT } from './actions-fixture.js';

function game(random = scriptedRandom()) {
  const g = startedGame({ adventures: [actionsAdventure()], adventureId: 'test-actions' });
  g.random = random;
  return g;
}

const toTv = (m) => m.to === 'tv' || m.to === 'room';
const forPlayer = (m, pid) => typeof m.to === 'object' && m.to?.playerId === pid;

describe('aventure de test', () => {
  it('est valide pour le schéma', () => {
    const r = validateAdventure(actionsAdventure());
    expect(r.errors).toEqual([]);
    expect(r.valid).toBe(true);
  });
});

describe('actions personnelles : offres', () => {
  it("n'envoie une action réservée qu'au joueur de ce personnage", () => {
    const g = game();
    expect(g.state.phase).toBe(PHASES.VOTE);
    const opens = g.log.filter((m) => m.event === 'vote:open');
    const p1 = opens.find((m) => forPlayer(m, 'p1')).payload;
    const p2 = opens.find((m) => forPlayer(m, 'p2')).payload;
    expect(p1.personalActions.map((a) => a.id)).toEqual(['fouiller', 'fenetre']);
    expect(p2.personalActions.map((a) => a.id)).toEqual(['fouiller', 'affronter', 'eclairer']);
    expect(p1.personalActions[0]).toEqual({ id: 'fouiller', label: 'Je fouille le buffet', risk: 'moyen', riskHint: 'Les tiroirs grincent.' });
    expect(p1.yourActionId).toBeNull();
  });

  it("la télé ne reçoit ni la liste ni le nombre d'actions", () => {
    const g = game();
    const tvOpen = g.log.find((m) => m.event === 'vote:open' && m.to === 'tv').payload;
    expect(tvOpen.personalActions).toBeUndefined();
    const tvText = JSON.stringify(g.log.filter(toTv));
    for (const word of ['fouille', 'fenêtre', 'affronte', 'éclaire', 'riskHint']) expect(tvText).not.toContain(word);
  });

  it("un personnage sans joueur ne reçoit rien et ne bloque rien", () => {
    const g = game();
    const all = JSON.stringify(g.log.filter((m) => m.event === 'vote:open'));
    expect(all).not.toContain('sortir');
    g.ok('VOTE', { playerId: 'p1', voteId: g.state.vote.voteId, choiceId: 'rester' });
    g.ok('VOTE', { playerId: 'p2', voteId: g.state.vote.voteId, choiceId: 'rester' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.state.characters.c.alive).toBe(true);
  });

  it('refuse une action non proposée au joueur', () => {
    const g = game();
    const voteId = g.state.vote.voteId;
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'affronter' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'sortir' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'eclairer' }).error.code).toBe('NOT_ALLOWED');
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId: 'v999', actionId: 'fouiller' }).error.code).toBe('STALE');
  });
});

describe('actions personnelles : non-blocage du vote', () => {
  it("une action ne compte pas comme un vote et ne clôt pas le vote", () => {
    const g = game(scriptedRandom([0.1]));
    const voteId = g.state.vote.voteId;
    g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' });
    g.ok('PERSONAL_ACTION', { playerId: 'p2', voteId, actionId: 'eclairer' });
    expect(g.state.phase).toBe(PHASES.VOTE);
    expect(g.state.vote.ballots).toEqual({});
    expect(g.events('vote:progress')).toEqual([]);
  });

  it("le vote est validé dès que tous les vivants ont voté, sans attendre les actions", () => {
    const g = game();
    const voteId = g.state.vote.voteId;
    g.ok('VOTE', { playerId: 'p1', voteId, choiceId: 'fuir' });
    expect(g.state.phase).toBe(PHASES.VOTE);
    const r = g.ok('VOTE', { playerId: 'p2', voteId, choiceId: 'fuir' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.events('vote:closed', r)[0].payload.reason).toBe('all_voted');
  });

  it('une seule action par joueur et par vote', () => {
    const g = game(scriptedRandom([0.1, 0.1]));
    const voteId = g.state.vote.voteId;
    g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fenetre' });
    const r = g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' });
    expect(r.error.code).toBe('ALREADY_DONE');
    expect(g.state.vote.actions).toEqual({ p1: 'fenetre' });
  });

  it('refuse une action pendant la pause', () => {
    const g = game();
    const voteId = g.state.vote.voteId;
    g.ok('PAUSE', { playerId: 'p1' });
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' }).error.code).toBe('WRONG_PHASE');
    g.ok('RESUME', { playerId: 'p1' });
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' }).error).toBeNull();
  });
});

describe('actions personnelles : expiration', () => {
  it('les offres non jouées expirent à la clôture par votes, puis sont refusées', () => {
    const g = game(scriptedRandom([0.1]));
    const voteId = g.state.vote.voteId;
    g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' });
    g.ok('VOTE', { playerId: 'p1', voteId, choiceId: 'rester' });
    const r = g.ok('VOTE', { playerId: 'p2', voteId, choiceId: 'rester' });
    const expired = g.events('action:expired', r);
    expect(expired).toHaveLength(1);
    expect(expired[0].to).toEqual({ playerId: 'p2' });
    expect(expired[0].payload).toEqual({ voteId, actionIds: ['fouiller', 'affronter', 'eclairer'] });
    expect(g.act('PERSONAL_ACTION', { playerId: 'p2', voteId, actionId: 'eclairer' }).error.code).toBe('STALE');
    // Plus aucune offre dans la vue du joueur après la clôture.
    expect(g.sync({ role: 'player', playerId: 'p2' }).vote).toBeNull();
  });

  it('les offres expirent aussi à la fin du minuteur, sans conséquence', () => {
    const g = game();
    const voteId = g.state.vote.voteId;
    const menace = g.state.menace;
    const r = g.timeout();
    expect(g.events('vote:closed', r)[0].payload.reason).toBe('timeout');
    expect(g.events('action:expired', r).map((m) => m.to.playerId).sort()).toEqual(['p1', 'p2']);
    expect(g.state.menace).toBe(menace);
    g.until(PHASES.ENDING);
    expect(g.act('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' }).error).not.toBeNull();
  });
});

describe('actions personnelles : annonce privée', () => {
  it("le résultat part au seul acteur, avec objet et indice ; rien vers la télé", () => {
    const g = game(scriptedRandom([0.1]));
    const voteId = g.state.vote.voteId;
    const r = g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' });
    expect(r.ack).toEqual({ resultId: 'a1', announce: 'private' });

    const result = g.events('action:result', r);
    expect(result).toHaveLength(1);
    expect(result[0].to).toEqual({ playerId: 'p1' });
    expect(result[0].payload).toMatchObject({ voteId, actionId: 'fouiller', text: PRIVATE_TEXT, announce: 'private' });
    expect(g.events('action:announce', r)).toEqual([]);

    // Objet : uniquement à l'acteur, avec le message privé.
    const inv = g.events('inventory:update', r);
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p1' });
    expect(inv[0].payload.items.map((i) => i.id)).toEqual(['cle']);
    expect(inv[0].payload.message).toBe('Tu glisses la clé dans ta poche.');
    expect(g.state.items.cle.holder).toBe('a');

    // Indice : secret privé de l'acteur.
    const secret = g.events('secret:reveal', r);
    expect(secret).toHaveLength(1);
    expect(secret[0].to).toEqual({ playerId: 'p1' });
    expect(secret[0].payload.text).toBe(SECRET_TEXT);
    expect(g.state.flags.trouve).toBe(true);

    // Aucune fuite : ni la télé, ni la salle, ni l'autre joueur.
    for (const m of r.messages) {
      expect(forPlayer(m, 'p1')).toBe(true);
    }
    const tvSync = JSON.stringify(g.sync({ role: 'tv' }));
    expect(tvSync).not.toContain(PRIVATE_TEXT);
    expect(tvSync).not.toContain(SECRET_TEXT);
    expect(tvSync).not.toContain('Petite clé');
    const otherSync = JSON.stringify(g.sync({ role: 'player', playerId: 'p2' }));
    expect(otherSync).not.toContain(PRIVATE_TEXT);
    expect(otherSync).not.toContain('Petite clé');
  });

  it("le résultat reste dans session:sync de l'acteur (reconnexion)", () => {
    const g = game(scriptedRandom([0.1]));
    g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId: g.state.vote.voteId, actionId: 'fouiller' });
    const sync = g.sync({ role: 'player', playerId: 'p1' });
    expect(sync.actionResults).toHaveLength(1);
    expect(sync.actionResults[0].text).toBe(PRIVATE_TEXT);
    expect(sync.inventory.map((i) => i.id)).toEqual(['cle']);
    expect(sync.vote.yourActionId).toBe('fouiller');
    expect(sync.secrets.map((s) => s.text)).toEqual([SECRET_TEXT]);
    const tv = g.sync({ role: 'tv' });
    expect(tv.actionResults).toBeNull();
    expect(tv.inventory).toBeNull();
    expect(tv.actionAnnouncements).toEqual([]);
  });
});

describe('actions personnelles : annonce télé', () => {
  it('la télé reçoit le résultat et le son ; la hausse de Menace est publique', () => {
    const g = game(scriptedRandom([0.9]));
    const voteId = g.state.vote.voteId;
    const menace = g.state.menace;
    const r = g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId, actionId: 'fouiller' });
    expect(r.ack.announce).toBe('tv');
    const announce = g.events('action:announce', r);
    expect(announce).toHaveLength(1);
    expect(announce[0].to).toBe('tv');
    expect(announce[0].payload).toMatchObject({
      voteId,
      characterId: 'a',
      name: 'Alice',
      text: 'Un tiroir tombe avec fracas.',
      sfx: 'sfx_chute'
    });
    const result = g.events('action:result', r);
    expect(result[0].to).toEqual({ playerId: 'p1' });
    expect(result[0].payload.announce).toBe('tv');
    const m = g.events('menace:update', r)[0];
    expect(m.to).toBe('room');
    expect(m.payload).toMatchObject({ menace: menace + 15, delta: 15, reason: 'action' });
    expect(g.state.items.cle.holder).toBeNull();
    // L'annonce figure dans l'instantané télé pendant le vote.
    expect(g.sync({ role: 'tv' }).actionAnnouncements.map((a) => a.text)).toEqual(['Un tiroir tombe avec fracas.']);
  });

  it('une blessure est appliquée et rendue publique', () => {
    const g = game();
    const r = g.ok('PERSONAL_ACTION', { playerId: 'p1', voteId: g.state.vote.voteId, actionId: 'fenetre' });
    expect(g.state.characters.a.wounded).toBe(true);
    expect(g.state.characters.a.alive).toBe(true);
    const room = g.events('room:state', r).at(-1).payload;
    expect(room.players.find((p) => p.id === 'p1').wounded).toBe(true);
    expect(room.players.find((p) => p.id === 'p2').wounded).toBe(false);
    const ps = g.events('player:state', r);
    expect(ps.map((m) => m.to)).toEqual([{ playerId: 'p1' }]);
    expect(ps[0].payload.wounded).toBe(true);
    expect(g.events('action:announce', r)[0].payload.text).toBe('Une main traverse la vitre.');
  });

  it("une mort attend la clôture du vote : l'acteur garde son vote, puis meurt avant la narration", () => {
    const g = game();
    const voteId = g.state.vote.voteId;
    const r = g.ok('PERSONAL_ACTION', { playerId: 'p2', voteId, actionId: 'affronter' });
    expect(g.events('death:announce', r)).toEqual([]);
    expect(g.state.characters.b.alive).toBe(true);
    expect(g.state.vote.pendingKills).toHaveLength(1);
    // Le joueur reste votant ; le vote se clôt dès que les deux ont voté.
    g.ok('VOTE', { playerId: 'p2', voteId, choiceId: 'fuir' });
    expect(g.state.phase).toBe(PHASES.VOTE);
    g.ok('VOTE', { playerId: 'p1', voteId, choiceId: 'rester' });
    expect(g.state.phase).toBe(PHASES.REVEAL);
    expect(g.state.characters.b.alive).toBe(true);

    // Après la révélation : la mort, avant la narration du choix gagnant.
    const after = g.timeout();
    expect(g.state.phase).toBe(PHASES.DEATH);
    const death = g.events('death:announce', after)[0].payload;
    expect(death).toMatchObject({ characterId: 'b', playerId: 'p2', text: 'Bruno ne revient pas.' });
    expect(g.state.characters.b.alive).toBe(false);
    // Les objets du mort passent à un vivant joué (ADR-11), en privé.
    expect(g.state.items.lampe.holder).toBe('a');
    const inv = g.events('inventory:update', after);
    expect(inv.map((m) => m.to)).toEqual([{ playerId: 'p2' }, { playerId: 'p1' }]);
    expect(inv[1].payload.items.map((i) => i.id)).toEqual(['lampe']);
    g.timeout();
    expect(g.state.phase).toBe(PHASES.NARRATION);
    expect(g.state.line.text).toBe('La nuit continue.');
  });
});

describe('objets : remise initiale', () => {
  it("l'objet d'un personnage joué part au seul téléphone de son joueur", () => {
    const g = game();
    const inv = g.log.filter((m) => m.event === 'inventory:update');
    expect(inv).toHaveLength(1);
    expect(inv[0].to).toEqual({ playerId: 'p2' });
    expect(inv[0].payload.items[0]).toMatchObject({ id: 'lampe', name: 'Lampe', examined: false, examineText: null });
  });
});
