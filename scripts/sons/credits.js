// Construit CREDITS.md à partir de assets/sounds/sounds.json (seule source des attributions).

const TYPES = { ambiance: 'Ambiances (boucles)', musique: 'Musiques (lecture unique)', effet: 'Effets' };

const seconds = (value) => `${String(value).replace('.', ',')} s`;

export function modifications(sound) {
  const { montage } = sound;
  const steps = ['mono', 'MP3 96 kbit/s'];
  // Ambiances et musiques sont montées en boucle ; seule l'ambiance est jouée en boucle.
  if (sound.type !== 'effet') {
    steps.push(
      `extrait de ${seconds(montage.duree)} à partir de ${seconds(montage.debut)}`,
      `boucle par fondu enchaîné de ${seconds(montage.fondu)}`,
      'marge de boucle ajoutée aux deux bouts',
      'niveau moyen normalisé'
    );
  } else {
    steps.push(
      'silences de début et de fin coupés',
      `coupe à ${seconds(montage.duree)} au plus`,
      'fondu de sortie',
      'crête normalisée'
    );
  }
  if (sound.couches.length > 1) steps.push('mélange de plusieurs sources');
  return steps.join(', ');
}

export function buildCredits(manifest) {
  const out = [
    '# Crédits',
    '',
    '<!-- Fichier généré par « node scripts/preparer-sons.js » à partir de assets/sounds/sounds.json : ne pas le modifier à la main. -->',
    '',
    '## Sons et musiques',
    '',
    'Les fichiers sont dans `assets/sounds/`.',
    '',
    '### Attributions obligatoires (CC BY 4.0)',
    ''
  ];
  const used = new Set(manifest.sons.flatMap((sound) => sound.couches.map((layer) => layer.source)));
  for (const key of used) {
    const source = manifest.sources[key];
    if (source.licence !== 'CC-BY-4.0') continue;
    const licence = manifest.licences[source.licence];
    out.push(`- « ${source.titre} », ${source.auteur} (incompetech.com). Licensed under [${licence.nom}](${licence.url}). Modifié.`);
  }

  for (const [type, heading] of Object.entries(TYPES)) {
    out.push('', `### ${heading}`, '', '| Fichier | Titre d’origine | Auteur | Source | Licence | Modifications |', '|---|---|---|---|---|---|');
    for (const sound of manifest.sons.filter((entry) => entry.type === type)) {
      sound.couches.forEach((layer, index) => {
        const source = manifest.sources[layer.source];
        const licence = manifest.licences[source.licence];
        out.push(
          `| \`${sound.fichier}\`${index ? ' (couche ajoutée)' : ''} | ${source.titre} | ${source.auteur} | [page](${source.page}) | [${licence.nom}](${licence.url}) | ${modifications(sound)} |`
        );
      });
    }
  }

  out.push(
    '',
    '## Notes sur les licences',
    '',
    '- **CC0 1.0** (BigSoundBank, par Joseph Sardin et ses contributeurs) : aucune attribution exigée, les auteurs sont cités par courtoisie.',
    '- **CC BY 4.0** (Kevin MacLeod) : l’attribution ci-dessus doit accompagner toute diffusion du jeu.',
    '- **Domaine public** : le hurlement de loup est une œuvre d’un agent du U.S. Fish and Wildlife Service, publiée sur Wikimedia Commons.',
    '- Aucune source sous licence NC ou ND, aucune source payante.',
    ''
  );
  return out.join('\n');
}
