// Règles de conception v2 (adventures/src/rules.js). Chaque règle a au moins une aventure valide
// et une invalide, obtenues à partir de la fixture de référence fixtures/v2-complet.json.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAdventure, catalogDir } from '../src/index.js';
import { codeLeak } from '../src/rules.js';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, 'fixtures', 'v2-complet.json'), 'utf8');

/** Copie de la fixture de référence, éventuellement modifiée. */
function adventure(mutate) {
  const adv = JSON.parse(source);
  mutate?.(adv);
  return adv;
}
const only = (list, rule) => list.filter((e) => e.rule === rule).map((e) => `${e.path} : ${e.message}`);
const errorsOf = (rule, mutate) => only(validateAdventure(adventure(mutate)).errors, rule);
const warningsOf = (rule, mutate) => only(validateAdventure(adventure(mutate)).warnings, rule);
const allErrors = (mutate) => validateAdventure(adventure(mutate)).errors.map((e) => `${e.path} : ${e.message}`);

describe('aventure de référence', () => {
  it('devrait n’avoir ni erreur ni avertissement quand on valide la fixture v2', () => {
    expect(validateAdventure(adventure())).toEqual({ valid: true, errors: [], warnings: [] });
  });

  it('devrait ignorer les règles de conception quand l’aventure est en version 1', () => {
    const result = validateAdventure(
      adventure((a) => {
        a.schemaVersion = 1;
        a.scenes.salle.choices[0].label = 'Suivre Léa';
        delete a.scenes.coffre.puzzle.reasoning;
      })
    );
    expect(result.errors).toEqual([]);
  });
});

describe('règle 1 : noms des personnages dans les votes', () => {
  it('devrait accepter un choix qui cite un personnage quand il a une variante à la 1re personne', () => {
    expect(
      errorsOf('noms', (a) => {
        a.scenes.salle.choices[0].label = 'Tom descend à la cave';
      })
    ).toEqual([]);
  });

  it('devrait refuser un choix qui cite un personnage quand il n’a ni variante ni masquage pour lui', () => {
    const errors = errorsOf('noms', (a) => {
      a.scenes.salle.choices[0].label = 'Suivre Léa à la cave';
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('/scenes/salle/choices/0');
    expect(errors[0]).toContain('Léa');
  });

  it('devrait accepter un choix réservé à un autre personnage quand le nom cité ne lui est jamais montré', () => {
    expect(
      errorsOf('noms', (a) => {
        a.scenes.salle.choices[0].label = 'Soigner Léa';
        a.scenes.salle.choices[0].variants = [];
        a.scenes.salle.choices[0].onlyFor = 'ines';
        a.scenes.salle.choices.push({ id: 'attendre', label: 'Attendre', next: 'coffre' });
      })
    ).toEqual([]);
  });

  it('devrait refuser une variante quand elle cite encore le nom de son destinataire', () => {
    const errors = errorsOf('noms', (a) => {
      a.scenes.salle.choices[0].variants[0].label = 'Tom passe devant';
    });
    expect(errors[0]).toContain('1re personne');
  });

  it.each(['prompt', 'phone'])('devrait refuser un texte de vote (%s) qui cite un personnage sans variante sur ses choix', (field) => {
    const errors = errorsOf('noms', (a) => {
      if (field === 'prompt') a.scenes.attente.prompt = 'Faut-il réveiller Inès ?';
      else a.scenes.attente.context.phone = 'Inès tremble de froid.';
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('veiller, dormir');
  });

  it('devrait accepter un texte de vote qui cite un personnage quand tous ses choix ont une variante ou un masquage', () => {
    expect(
      errorsOf('noms', (a) => {
        a.scenes.attente.prompt = 'Faut-il réveiller Inès ?';
        a.scenes.attente.choices[0].variants = [{ for: 'ines', label: 'Je reste éveillée' }];
        a.scenes.attente.choices[1].variants = [{ for: 'ines', hidden: true }];
      })
    ).toEqual([]);
  });

  it('devrait refuser une action personnelle quand elle cite un personnage à qui elle peut être proposée', () => {
    const label = 'Je fouille le sac de Tom';
    expect(errorsOf('noms', (a) => (a.scenes.salle.personalActions[0].label = label))).toHaveLength(1);
    expect(
      errorsOf('noms', (a) => {
        a.scenes.salle.personalActions[0].label = label;
        a.scenes.salle.personalActions[0].for = 'ines';
      })
    ).toEqual([]);
  });

  it('devrait ignorer un mot qui contient seulement le nom quand on cherche les mentions', () => {
    expect(errorsOf('noms', (a) => (a.scenes.salle.choices[0].label = 'Tomber dans la Léandre'))).toEqual([]);
  });
});

describe('règle 2 : indices et objets accessibles avant chaque énigme', () => {
  it('devrait accepter une énigme quand ses objets sont donnés sur tous les chemins', () => {
    expect(errorsOf('indices')).toEqual([]);
  });

  it('devrait refuser une énigme quand l’objet ne s’obtient que par une action personnelle facultative', () => {
    const errors = errorsOf('indices', (a) => delete a.scenes.coffre.onEnter);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('carnet');
  });

  const giveOnChoice = (choices) => (a) => {
    delete a.scenes.coffre.onEnter;
    for (const i of choices) (a.scenes.salle.choices[i].effects ||= []).push({ giveItem: 'carnet', to: 'tom' });
  };

  it('devrait refuser une énigme quand un seul des chemins donne l’objet', () => {
    expect(errorsOf('indices', giveOnChoice([0]))).toHaveLength(1);
  });

  it('devrait accepter une énigme quand chacun des chemins donne l’objet', () => {
    expect(errorsOf('indices', giveOnChoice([0, 1]))).toEqual([]);
  });

  it('devrait refuser une énigme quand l’objet est retiré avant elle', () => {
    const errors = errorsOf('indices', (a) => a.scenes.salle.choices[1].effects.push({ takeItem: 'plaque' }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('plaque');
  });

  it('devrait accepter une énigme quand la suite n’y mène que si le groupe détient l’objet', () => {
    expect(
      errorsOf('indices', (a) => {
        delete a.scenes.coffre.onEnter;
        for (const choice of a.scenes.salle.choices) {
          choice.next = [{ when: { hasItem: 'carnet' }, scene: 'coffre' }, { scene: 'attente' }];
        }
      })
    ).toEqual([]);
  });

  it('devrait refuser un objet qui peut rester à un personnage non joué', () => {
    expect(errorsOf('indices', (a) => (a.scenes.coffre.onEnter[0].fallback = 'none'))).toHaveLength(1);
  });

  it('devrait refuser un indice privé quand il peut être perdu', () => {
    const errors = errorsOf('indices', (a) => (a.scenes.coffre.puzzle.privateClues[1].fallback = 'none'));
    expect(errors[0]).toContain('privateClues/1/fallback');
  });
});

describe('règle 3 : codes déduits d’indices répartis', () => {
  const clues = (a) => a.scenes.coffre.puzzle.privateClues;

  it('devrait accepter un code quand deux détenteurs différents et un raisonnement sont déclarés', () => {
    expect(errorsOf('code')).toEqual([]);
  });

  it('devrait refuser un code quand tous ses indices privés vont au même personnage', () => {
    const errors = errorsOf('code', (a) => (a.scenes.coffre.puzzle.privateClues = [
      { for: 'ines', text: 'Le cadenas a quatre molettes.' },
      { for: 'ines', text: 'Les molettes sont rouillées.' }
    ]));
    expect(errors[0]).toContain('personnages différents');
  });

  it('devrait refuser un code quand l’objet indice n’a qu’un détenteur possible, déjà servi', () => {
    const errors = errorsOf('code', (a) => {
      a.scenes.salle.personalActions[0].outcomes[0].effects = [];
      a.scenes.coffre.onEnter[0].to = 'ines';
    });
    expect(errors[0]).toContain('personnages différents');
  });

  it('devrait refuser un code quand aucune étape de raisonnement n’est déclarée', () => {
    expect(errorsOf('code', (a) => delete a.scenes.coffre.puzzle.reasoning)[0]).toContain('raisonnement');
    expect(errorsOf('code', (a) => (a.scenes.coffre.puzzle.reasoning = ['  ']))[0]).toContain('raisonnement');
  });

  it.each([
    ['un indice télé', (a) => (a.scenes.coffre.puzzle.tvClues[0].text = 'Le début : 78.')],
    ['un indice privé', (a) => (clues(a)[1].text = 'La fin s’écrit ..91 sur la craie.')],
    ['l’indice payant', (a) => (a.scenes.coffre.puzzle.hint.text = 'Commencez par 7-8.')],
    ['l’énoncé', (a) => (a.scenes.coffre.puzzle.prompt = 'Trouvez le code 78**.')],
    ['le texte d’examen d’un objet lié', (a) => (a.items[1].examineText = 'Une rature : 7 8 9.')]
  ])('devrait refuser un fragment direct quand il figure dans %s', (_, mutate) => {
    const errors = errorsOf('code', mutate);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('fragment direct');
  });

  it.each([
    ['Code changé, hiver 20**', '2004'],
    ['Code changé, hiver 20.. La fin est effacée.', '2004'],
    ['De la date, il reste « ..04 ».', '2004'],
    ['L’année 20…', '2004'],
    ['Il reste 2 0 _ _ sur la plaque.', '9999'],
    ['Les deux derniers : **87', '1111'],
    ['On lit 20xx', '2004'],
    ['Sur le montant de gauche : 48.', '4826'],
    ['Épelé : 4 - 8', '4826'],
    ['Le code est 4826.', '4826'],
    ['Canal 42', '42']
  ])('devrait détecter un fragment quand le texte est « %s » (code %s)', (text, answer) => {
    expect(codeLeak(text, answer)).not.toBeNull();
  });

  it.each([
    ['Le cadenas a quatre molettes, de 0 à 9.', '7891'],
    ['Une plaque gravée : « Refuge du col, 1987 ».', '7891'],
    ['Il y en a 7. Pas plus.', '4826'],
    ['Il reste 3... puis plus rien.', '4826'],
    ['Multipliez par x2.', '4826'],
    ['Combien de marches ?', '4826']
  ])('devrait accepter le texte « %s » quand il ne livre rien du code %s', (text, answer) => {
    expect(codeLeak(text, answer)).toBeNull();
  });

  it('devrait seulement avertir quand une énigme à mot n’a pas de raisonnement', () => {
    const mutate = (a) => {
      Object.assign(a.scenes.coffre.puzzle, { answerType: 'word', answers: ['BRUME'], answerLength: 5 });
      delete a.scenes.coffre.puzzle.reasoning;
    };
    expect(errorsOf('code', mutate)).toEqual([]);
    expect(warningsOf('code', mutate)).toHaveLength(1);
  });
});

describe('règle 4 : indice de risque des actions personnelles', () => {
  const action = (a) => a.scenes.salle.personalActions[1];

  it('devrait accepter les actions quand chacune annonce son risque', () => {
    expect(errorsOf('risque')).toEqual([]);
  });

  it('devrait refuser une action risquée quand l’indice de risque est absent (schéma)', () => {
    expect(allErrors((a) => delete action(a).riskHint).join('\n')).toContain('riskHint');
  });

  it.each([
    ['est vide', () => '   '],
    ['recopie le libellé', (a) => action(a).label]
  ])('devrait refuser une action risquée quand l’indice %s', (_, hint) => {
    expect(errorsOf('risque', (a) => (action(a).riskHint = hint(a)))).toHaveLength(1);
  });

  it('devrait avertir quand une action qui blesse est annoncée à risque faible', () => {
    expect(warningsOf('risque', (a) => (action(a).risk = 'faible'))).toHaveLength(1);
  });
});

describe('règle 5 : contexte de chaque vote', () => {
  it('devrait accepter les votes quand chacun a son contexte', () => {
    expect(errorsOf('contexte')).toEqual([]);
  });

  it('devrait refuser un vote quand le contexte est absent (schéma)', () => {
    expect(allErrors((a) => delete a.scenes.attente.context).join('\n')).toContain('context');
  });

  it.each(['tv', 'phone'])('devrait refuser un vote quand le contexte %s ne contient que des espaces', (field) => {
    expect(errorsOf('contexte', (a) => (a.scenes.attente.context[field] = '  '))).toHaveLength(1);
  });

  it('devrait avertir quand le contexte dépasse la longueur prévue', () => {
    expect(
      warningsOf('contexte', (a) => {
        a.scenes.attente.context = { tv: 'Un. Deux. Trois. Quatre.', phone: 'Un. Deux.' };
      })
    ).toHaveLength(2);
  });
});

describe('règle 6 : durées estimées', () => {
  const seconds = (values) => (a) => {
    for (const [id, s] of Object.entries(values)) a.scenes[id].estimatedSeconds = s;
  };

  it('devrait accepter la partie quand le danger arrive à 6 min et que le total vaut 45 min', () => {
    expect(errorsOf('duree', seconds({ arrivee: 360, salle: 540 }))).toHaveLength(0);
  });

  it('devrait refuser la partie quand le premier danger arrive après 6 min', () => {
    const errors = errorsOf('duree', seconds({ arrivee: 361 }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('premier danger');
  });

  it('devrait refuser la partie quand un seul des chemins retarde le danger', () => {
    const errors = errorsOf('duree', (a) => {
      a.scenes.arrivee.next = [{ when: { menace: { gte: 50 } }, scene: 'detour' }, { scene: 'salle' }];
      a.scenes.detour = { type: 'narration', estimatedSeconds: 90, lines: [{ text: 'Détour.' }], next: 'salle' };
    });
    expect(errors.join('\n')).toContain('premier danger');
  });

  it('devrait refuser la partie quand une fin s’atteint sans aucun danger', () => {
    const errors = errorsOf('duree', (a) => {
      a.scenes.arrivee.next = [{ when: { menace: { gte: 50 } }, ending: 'nuit' }, { scene: 'salle' }];
    });
    expect(errors.join('\n')).toContain('sans avoir rencontré');
  });

  it('devrait considérer comme un danger une scène qui tue ou blesse quand « danger » est absent', () => {
    expect(errorsOf('duree', (a) => delete a.scenes.salle.danger)).toEqual([]);
  });

  it.each([
    ['moins de 45 min', { attente: 500 }],
    ['plus de 60 min', { salle: 900, coffre: 900, attente: 900, bonus: 900 }]
  ])('devrait refuser la partie quand le chemin le plus long dure %s', (_, values) => {
    const errors = errorsOf('duree', (a) => {
      if (values.bonus) {
        for (const c of a.scenes.attente.choices) c.next = 'bonus';
        a.scenes.bonus = { type: 'narration', lines: [{ text: 'Encore.' }], next: { autoEnding: true } };
      }
      seconds(values)(a);
    });
    expect(errors.join('\n')).toContain('chemin le plus long');
  });

  it('devrait avertir quand une fin non tragique s’atteint en moins de 45 min', () => {
    const shortcut = (a) => (a.scenes.salle.choices[1].next = { autoEnding: true });
    expect(errorsOf('duree', shortcut)).toEqual([]);
    expect(warningsOf('duree', shortcut)).toHaveLength(1);
  });

  it('devrait ne compter une scène qu’une fois quand le graphe boucle', () => {
    const loop = (a) => {
      a.scenes.attente.choices[1].next = 'coffre';
    };
    expect(errorsOf('duree', loop)).toEqual([]);
  });
});

describe('règle 7 : aucune fin impossible', () => {
  it('devrait accepter les fins quand chacune peut être sélectionnée', () => {
    expect(errorsOf('fins')).toEqual([]);
  });

  it.each([
    ['exige trop de survivants', (a) => (a.endings[0].survivors = { gte: 4 })],
    ['exige un drapeau jamais posé', (a) => {
      a.flags.jamais = {};
      a.endings[0].condition = { flag: 'jamais' };
    }],
    ['passe après la fin par défaut', (a) => a.endings.reverse()]
  ])('devrait refuser une fin quand elle %s', (_, mutate) => {
    const errors = errorsOf('fins', mutate);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('radio');
  });

  it('devrait refuser une fin quand aucune suite ne la cite et qu’il n’y a pas de sélection automatique', () => {
    const errors = errorsOf('fins', (a) => {
      for (const c of a.scenes.attente.choices) c.next = { ending: 'nuit' };
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('radio');
  });
});

describe('références et cohérence v2', () => {
  it.each([
    ['le détenteur d’un objet', (a) => (a.items[0].holder = 'zoe')],
    ['une variante', (a) => (a.scenes.salle.choices[0].variants[0].for = 'zoe')],
    ['une action réservée', (a) => (a.scenes.salle.personalActions[1].for = 'zoe')],
    ['un objet requis', (a) => (a.scenes.salle.personalActions[0].requiresItem = 'zoe')],
    ['un don d’objet', (a) => (a.scenes.arrivee.onEnter[0].giveItem = 'zoe')],
    ['un retrait d’objet', (a) => (a.scenes.coffre.puzzle.onTimeout.effects[1].takeItem = 'zoe')],
    ['une condition hasItem', (a) => (a.endings[0].condition = { hasItem: 'zoe' })],
    ['une condition itemShown', (a) => (a.endings[0].condition = { itemShown: 'zoe' })],
    ['un indice holderOf', (a) => (a.scenes.coffre.puzzle.privateClues[0].holderOf = 'zoe')],
    ['un indice télé lié à un objet', (a) => (a.scenes.coffre.puzzle.tvClues[1].item = 'zoe')],
    ['un indice lié à un personnage', (a) => (a.scenes.coffre.puzzle.tvClues[2].about = 'zoe')],
    ['une blessure', (a) => (a.scenes.salle.choices[1].effects[0].wound = 'zoe')],
    ['un soin', (a) => a.scenes.arrivee.onEnter.push({ heal: 'zoe' })],
    ['un effet d’action personnelle', (a) => (a.scenes.salle.personalActions[0].outcomes[0].effects[1].setFlag = 'zoe')]
  ])('devrait refuser une référence inconnue quand elle vient d’%s', (_, mutate) => {
    expect(allErrors(mutate).join('\n')).toContain('« zoe »');
  });

  it.each([
    ['deux variantes visent le même personnage', (a) => a.scenes.salle.choices[0].variants.push({ for: 'tom', hidden: true }), 'deux variantes'],
    ['deux actions ont le même id', (a) => (a.scenes.salle.personalActions[1].id = 'fouiller-buffet'), 'action personnelle en double'],
    ['deux objets ont le même id', (a) => a.items.push({ ...a.items[0] }), 'objet en double'],
    ['un choix est masqué à tous', (a) => (a.scenes.attente.choices[0].variants = ['ines', 'tom', 'lea'].map((id) => ({ for: id, hidden: true }))), 'masqué pour tous']
  ])('devrait refuser l’aventure quand %s', (_, mutate, message) => {
    expect(allErrors(mutate).join('\n')).toContain(message);
  });

  it.each([
    ['la dernière issue est aléatoire', (a) => (a.scenes.salle.personalActions[0].outcomes[1].chance = 50), 'dernière issue'],
    ['une blessure est annoncée en privé', (a) => (a.scenes.salle.personalActions[1].outcomes[0].announce = 'private'), 'annoncer cette issue']
  ])('devrait avertir sans refuser quand %s', (_, mutate, message) => {
    const result = validateAdventure(adventure(mutate));
    expect(result.valid).toBe(true);
    expect(result.warnings.map((w) => w.message).join('\n')).toContain(message);
  });
});

// Catalogue : « Nuit à Malbrume » est encore en version 1. Retirer les « .skip » avec sa réécriture.
// La règle 7 (les 7 fins jouées avec le moteur) reste active dans packages/engine/test/endings.test.js.
describe('catalogue : règles de conception v2', () => {
  const read = () => JSON.parse(readFileSync(join(catalogDir, 'nuit-a-malbrume.json'), 'utf8'));

  it.skip("devrait être en version 2 quand on lit le catalogue (activé par la réécriture de l'aventure)", () => {
    expect(read().schemaVersion).toBe(2);
    expect(validateAdventure(read()).errors).toEqual([]);
  });

  it.skip.each([
    ['noms', 'une variante ou un masquage pour chaque personnage cité'],
    ['indices', 'des indices et objets accessibles avant chaque énigme'],
    ['code', 'des codes répartis, raisonnés et sans fragment direct'],
    ['risque', 'un indice de risque sur chaque action risquée'],
    ['contexte', 'un contexte sur chaque vote'],
    ['duree', 'un premier danger avant 6 min et 45 à 60 min de jeu'],
    ['fins', 'aucune fin impossible']
  ])("devrait respecter la règle « %s » : %s (activé par la réécriture de l'aventure)", (rule) => {
    const adv = read();
    // Sans la version 2, les règles ne s'appliquent pas : le contrôle serait vide.
    expect(adv.schemaVersion).toBe(2);
    const result = validateAdventure(adv);
    // Les règles ne tournent que si le schéma et les références sont sains.
    expect(result.errors.filter((e) => !e.rule)).toEqual([]);
    expect(only(result.errors, rule)).toEqual([]);
    expect(only(result.warnings, rule)).toEqual([]);
  });
});
