// PH-02d : réglages d'un jeu, construits d'après la description envoyée par le serveur
// (docs/protocol.md §16) : entier borné (durées, manches), liste de choix, oui / non.
import { useId, useState } from 'react';
import { clampInteger, initialValues, playersLabel, settingUnit, settingsPayload } from '../../../ui-commun/src/menu.js';
import { Footer, Screen } from '../components/ui.jsx';
import { PHONE_SETTINGS } from '../modules/index.js';

function IntegerSetting({ def, value, onChange }) {
  const id = useId();
  const unit = settingUnit(def);
  const atMin = def.min !== null && value <= def.min;
  const atMax = def.max !== null && value >= def.max;
  const bounds = def.min !== null && def.max !== null ? `de ${def.min} à ${def.max}${unit ? ` ${unit}` : ''}` : null;
  return (
    <div className="field setting" role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className="setting-label">
        {def.label}
      </span>
      <div className="stepper">
        <button
          type="button"
          className="btn stepper-btn"
          aria-label={`${def.label} : moins`}
          disabled={atMin}
          onClick={() => onChange(clampInteger(def, value - 1))}
        >
          −
        </button>
        <output className="stepper-value" aria-live="polite" aria-label={def.label}>
          {value}
          {unit ? ` ${unit}` : ''}
        </output>
        <button
          type="button"
          className="btn stepper-btn"
          aria-label={`${def.label} : plus`}
          disabled={atMax}
          onClick={() => onChange(clampInteger(def, value + 1))}
        >
          +
        </button>
      </div>
      {bounds ? <span className="muted small">{bounds}</span> : null}
    </div>
  );
}

function SelectSetting({ def, value, onChange }) {
  const id = useId();
  return (
    <div className="field setting">
      <label htmlFor={id} className="setting-label">
        {def.label}
      </label>
      <select
        id={id}
        className="input"
        value={value === null || value === undefined ? '' : String(value)}
        // Le serveur compare les valeurs strictement : on renvoie la valeur d'origine (nombre compris).
        onChange={(e) => onChange((def.options ?? []).find((o) => String(o.value) === e.target.value)?.value ?? null)}
      >
        {def.optional ? <option value="">Choisir plus tard</option> : null}
        {(def.options ?? []).map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function BooleanSetting({ def, value, onChange }) {
  const id = useId();
  return (
    <div className="field setting setting-switch">
      <label htmlFor={id} className="setting-label">
        {def.label}
      </label>
      <input id={id} type="checkbox" role="switch" className="switch" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

const CONTROLS = { integer: IntegerSetting, select: SelectSetting, boolean: BooleanSetting };

/**
 * @param {object} props
 * @param {object} props.entry entrée du menu (id, name, description, minPlayers, maxPlayers, settings)
 * @param {(settings: object) => Promise<unknown>|void} props.onLaunch
 * @param {() => void} props.onBack
 */
export default function GameSettings({ entry, onLaunch, onBack, playerCount = 0 }) {
  const allDefs = (entry.settings ?? []).filter((d) => CONTROLS[d.type]);
  const [values, setValues] = useState(() => initialValues(allDefs));
  const [busy, setBusy] = useState(false);
  const set = (id, value) => setValues((v) => ({ ...v, [id]: value }));
  // Complément propre au jeu (répartition des Loups…) et réglages masqués quand ils sont sans objet.
  const extra = Object.prototype.hasOwnProperty.call(PHONE_SETTINGS, entry.id) ? PHONE_SETTINGS[entry.id] : null;
  const defs = extra?.isVisible ? allDefs.filter((d) => extra.isVisible(d, values)) : allDefs;
  const Panel = extra?.Panel ?? null;

  const launch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onLaunch(settingsPayload(defs, values));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Screen className="game-settings">
        <p className="ph-kicker">Réglages</p>
        <h1 className="ph-h1">{entry.name}</h1>
        {entry.description ? <p className="muted">{entry.description}</p> : null}
        <span className="pill">👥 {playersLabel(entry)}</span>
        {defs.length === 0 ? <p className="muted">Aucun réglage pour ce jeu.</p> : null}
        {Panel ? <Panel values={values} playerCount={playerCount} /> : null}
        <form className="settings-form" onSubmit={(e) => e.preventDefault()} aria-label={`Réglages de ${entry.name}`}>
          {defs.map((def) => {
            const Control = CONTROLS[def.type];
            return <Control key={def.id} def={def} value={values[def.id]} onChange={(value) => set(def.id, value)} />;
          })}
        </form>
      </Screen>
      <Footer>
        <button type="button" className="btn primary" disabled={busy} onClick={launch}>
          {busy ? 'Lancement…' : `Lancer « ${entry.name} »`}
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Tous les jeux
        </button>
      </Footer>
    </>
  );
}
