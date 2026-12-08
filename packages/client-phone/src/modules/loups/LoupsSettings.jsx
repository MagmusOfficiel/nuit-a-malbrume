// Réglages de l'hôte pour les Loups : complément du formulaire générique (GameSettings.jsx).
// Montre la répartition qui sera jouée (proposée selon le nombre de joueurs, ou rôles choisis)
// et masque les cases des rôles tant que l'hôte garde la répartition proposée.
import { CUSTOM_ROLE_SETTINGS, compositionText, previewComposition } from '../../../../ui-commun/src/loups.js';

/** Un réglage des rôles n'est utile qu'avec « Rôles choisis par l'hôte ». */
export function isLoupsSettingVisible(def, values) {
  if (CUSTOM_ROLE_SETTINGS.includes(def.id)) return values.composition === 'personnalisee';
  return true;
}

export function LoupsSettingsPanel({ values, playerCount }) {
  const { composition, error } = previewComposition(values, playerCount);
  const proposed = values.composition !== 'personnalisee';
  return (
    <section className="lg-settings-panel" aria-label="Répartition des rôles">
      <p className="ph-kicker">{proposed ? `Répartition proposée pour ${playerCount} joueurs` : 'Rôles choisis'}</p>
      {composition ? <p className="lg-composition">{compositionText(composition)}</p> : null}
      {error ? (
        <p className="err" role="alert">
          {error}
        </p>
      ) : null}
      <p className="muted small">Les rôles sont distribués au hasard ; chacun découvre le sien en secret.</p>
    </section>
  );
}

export const loupsSettings = { Panel: LoupsSettingsPanel, isVisible: isLoupsSettingVisible };
