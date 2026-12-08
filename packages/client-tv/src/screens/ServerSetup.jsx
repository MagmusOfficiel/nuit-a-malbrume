import { useState } from 'react';
import { normalizeServerUrl } from '../serverUrl.js';

/** Saisie de secours de l'adresse du serveur (clavier à l'écran de la télé). */
export function ServerSetup({ initialUrl, native, onSubmit, onCancel }) {
  const [value, setValue] = useState(initialUrl ?? '');
  const [error, setError] = useState(false);

  const submit = () => {
    const url = normalizeServerUrl(value, { requireHttps: native });
    if (url) onSubmit(url);
    else setError(true);
  };

  return (
    <main className="screen">
      <p className="brand-mark">GameNight</p>
      <h1>Adresse du serveur</h1>
      <p>Saisissez l'adresse de votre jeu, par exemple mon-jeu.onrender.com</p>
      <input
        data-autofocus
        type="url"
        inputMode="url"
        aria-label="Adresse du serveur"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setError(false);
        }}
      />
      {error && (
        <p className="error" role="alert">
          Adresse non valide. Vérifiez-la (https obligatoire dans l'application).
        </p>
      )}
      <div className="actions">
        <button type="button" className="mb-focusable primary" onClick={submit}>Valider</button>
        <button type="button" className="mb-focusable" onClick={onCancel}>
          {initialUrl ? 'Annuler' : 'Quitter'}
        </button>
      </div>
    </main>
  );
}
