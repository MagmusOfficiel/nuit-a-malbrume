import { useState } from 'react';
import { Footer, Screen } from '../components/ui.jsx';

/** PH-01 : code de salle (pré-rempli par le QR) et prénom. */
export default function Join({ initialCode, error, joining, online, onJoin }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState('');
  const ready = code.length === 4 && name.trim().length > 0 && online && !joining;

  const submit = (e) => {
    e.preventDefault();
    if (ready) onJoin(code, name);
  };

  return (
    <form className="ph-form" onSubmit={submit} noValidate>
      <Screen className="join">
        <div className="brand">
          <h1 className="logo">GameNight</h1>
          <p className="muted small">La salle de jeux entre amis : la télé affiche le jeu, votre téléphone est votre manette.</p>
        </div>
        <div className="field">
          <label htmlFor="code">Code de la salle (sur la télé)</label>
          <input
            id="code"
            className={`input code${error?.field === 'code' ? ' error' : ''}`}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 4))}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck="false"
            enterKeyHint="next"
            aria-invalid={error?.field === 'code'}
            aria-describedby={error?.field === 'code' ? 'join-error' : undefined}
          />
          {error?.field === 'code' ? (
            <span id="join-error" className="err" role="alert">
              {error.text}
            </span>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="name">Votre prénom</label>
          <input
            id="name"
            className={`input${error?.field === 'name' ? ' error' : ''}`}
            value={name}
            maxLength={16}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            autoCapitalize="words"
            enterKeyHint="go"
            aria-invalid={error?.field === 'name'}
            aria-describedby={error?.field === 'name' ? 'join-error' : undefined}
          />
          {error?.field === 'name' ? (
            <span id="join-error" className="err" role="alert">
              {error.text}
            </span>
          ) : null}
        </div>
        <p className="muted small">16 caractères maximum. Rien à installer : gardez juste cette page ouverte.</p>
        {!online ? (
          <p className="muted small" role="status">
            Connexion au serveur… S’il dormait, son réveil peut prendre une minute.
          </p>
        ) : null}
      </Screen>
      <Footer>
        <button type="submit" className="btn primary" disabled={!ready}>
          {joining ? 'Entrée…' : 'Entrer dans la salle'}
        </button>
      </Footer>
    </form>
  );
}
