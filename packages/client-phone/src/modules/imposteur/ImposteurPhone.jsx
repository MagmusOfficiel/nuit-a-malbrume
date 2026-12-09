// Téléphone de « L'Imposteur » (docs/protocol.md §19). Le mot du joueur vient de sa vue privée
// (game:private) et reste toujours dans une SecretCard : masqué tant qu'on n'appuie pas longtemps.
// Seul Mr. White voit « Vous n'avez pas de mot » ; un civil et un imposteur voient un simple mot.
import { useState } from 'react';
import { SecretCard } from '../../../../ui-commun/src/SecretCard.jsx';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import { imposteurRole, imposteurTitre, nomDe } from '../../../../ui-commun/src/jeux.js';
import { Footer, Screen, Turn } from '../../components/ui.jsx';

/** Envoie une action et garde le bouton occupé jusqu'à l'accusé du serveur. */
function useAct(act) {
  const [busy, setBusy] = useState(false);
  const send = async (type, data = {}) => {
    if (busy) return null;
    setBusy(true);
    try {
      return await act(type, data);
    } finally {
      setBusy(false);
    }
  };
  return [send, busy];
}

function WordCard({ pv }) {
  return (
    <SecretCard title="Votre mot">
      {pv.secret.type === 'mrwhite' ? (
        <p>
          Vous n’avez <b>pas de mot</b> : vous êtes Mr. White. Écoutez les autres et faites semblant.
        </p>
      ) : (
        <p className="ij-word">{pv.secret.mot}</p>
      )}
    </SecretCard>
  );
}

function RevealCard({ pv }) {
  const r = pv.reveal;
  return (
    <SecretCard title="Révélation">
      <p>
        Vous étiez : <b>{imposteurRole(r.role)}</b>
      </p>
      <p>
        Mot des civils : <b>{r.civil}</b>
      </p>
      <p>
        Mot des imposteurs : <b>{r.imposteur}</b>
      </p>
    </SecretCard>
  );
}

function Vote({ pv, act, clockOffset }) {
  const [send, busy] = useAct(act);
  return (
    <Screen className="vote">
      <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps de vote" />
      <Turn>votez pour éliminer un joueur</Turn>
      <h1 className="ph-h2">Qui éliminez-vous ?</h1>
      <p className="muted">Choisissez la personne que vous soupçonnez d’être l’imposteur.</p>
      <ul className="lg-targets" aria-label="Joueurs à éliminer">
        {pv.vote.choices.map((c) => {
          const selected = pv.vote.myChoiceId === c.id;
          return (
            <li key={c.id}>
              <button type="button" className={`choice${selected ? ' selected' : ''}`} aria-pressed={selected} disabled={busy} onClick={() => send('VOTE', { targetId: c.id })}>
                <span className="radio" aria-hidden="true" />
                <span>{c.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div role="status" aria-live="polite">
        {pv.vote.myChoiceId ? <p className="banner ok">✓ Vote enregistré. Vous pouvez encore changer d’avis.</p> : null}
      </div>
      <WordCard pv={pv} />
    </Screen>
  );
}

function Guess({ pv, act, clockOffset }) {
  const [send, busy] = useAct(act);
  const [mot, setMot] = useState('');
  return (
    <Screen>
      <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps pour deviner" />
      <Turn>devinez le mot des civils</Turn>
      <h1 className="ph-h2">Dernière chance !</h1>
      <p className="muted">Vous êtes éliminé. Si vous trouvez le mot des civils, vous gagnez la partie.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mot.trim()) send('DEVINER', { mot: mot.trim() });
        }}
      >
        <label className="ph-kicker" htmlFor="ij-guess">
          Le mot des civils
        </label>
        <input id="ij-guess" className="input" type="text" maxLength={40} autoComplete="off" value={mot} onChange={(e) => setMot(e.target.value)} />
        <button type="submit" className="btn primary" disabled={busy || !mot.trim()}>
          Proposer ce mot
        </button>
      </form>
    </Screen>
  );
}

function Waiting({ pv, view, isHost, act, clockOffset }) {
  const [send, busy] = useAct(act);
  const phase = pv.phase;
  const canSkip = isHost && ['parole', 'revelation'].includes(phase);
  return (
    <>
      <Screen center>
        <p className="ph-kicker">{imposteurTitre(phase)}</p>
        {!pv.me.alive ? <p className="lg-danger">Vous êtes éliminé : regardez la suite sur la télé.</p> : null}
        {phase === 'decouverte' ? <Turn>lisez votre mot en secret</Turn> : null}
        {phase === 'parole' ? (
          <Turn>
            {view?.ordre?.includes(pv.me.id) ? `donnez un indice, vous parlez en position ${view.ordre.indexOf(pv.me.id) + 1} sur ${view.ordre.length}` : 'écoutez les indices'}
          </Turn>
        ) : null}
        {phase === 'mrwhite' ? <Turn who="Mr. White">il tente de deviner le mot</Turn> : null}
        {phase === 'decouverte' ? (
          <>
            <h1 className="ph-h1">Lisez votre mot en secret</h1>
            <p className="muted">Ne le montrez à personne. Appuyez ensuite sur « J’ai vu mon mot ».</p>
          </>
        ) : null}
        {phase === 'parole' ? (
          <>
            <h1 className="ph-h1">Chacun son tour de parole</h1>
            <p className="muted">Donnez un indice sans dire le mot, dans l’ordre ci-dessous.</p>
            {view?.ordre?.length ? (
              <ol className="ij-order" aria-label="Ordre de parole">
                {view.ordre.map((id) => (
                  <li key={id}>{id === pv.me.id ? 'Vous' : nomDe(view.players, id)}</li>
                ))}
              </ol>
            ) : null}
          </>
        ) : null}
        {phase === 'mrwhite' ? <h1 className="ph-h1">Mr. White tente de deviner le mot</h1> : null}
        {phase === 'revelation' ? <h1 className="ph-h1">Regardez la télé</h1> : null}
        {phase === 'bilan' || phase === 'fin' ? <h1 className="ph-h1">Partie terminée</h1> : null}
        <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps restant" />
        {pv.reveal ? <RevealCard pv={pv} /> : <WordCard pv={pv} />}
        {phase === 'decouverte' && !pv.ready ? (
          <button type="button" className="btn primary" disabled={busy} onClick={() => send('PRET')}>
            J’ai vu mon mot
          </button>
        ) : null}
        {phase === 'decouverte' && pv.ready ? <p role="status">✓ En attente des autres joueurs…</p> : null}
      </Screen>
      {canSkip || (isHost && ['decouverte', 'bilan'].includes(phase)) ? (
        <Footer>
          <button type="button" className="btn" disabled={busy} onClick={() => send('PASSER', { phase })}>
            Passer l’étape
          </button>
        </Footer>
      ) : null}
    </>
  );
}

function Ending({ pv, view, isHost, returnToMenu }) {
  const winners = new Set(view?.winner?.playerIds ?? []);
  return (
    <>
      <Screen>
        <p className="ph-kicker">Fin du jeu</p>
        <h1 className="ph-h1">{winners.has(pv.me.id) ? 'Vous avez gagné la dernière partie !' : 'Merci d’avoir joué'}</h1>
        {pv.reveal ? <RevealCard pv={pv} /> : null}
        <p className="muted">Vos points : {view?.points?.[pv.me.id] ?? 0}</p>
      </Screen>
      {isHost ? (
        <Footer>
          <button type="button" className="btn primary" onClick={returnToMenu}>
            Revenir au menu
          </button>
        </Footer>
      ) : null}
    </>
  );
}

/**
 * @param {object} props propriétés de ModuleSlot (src/screens/ModuleScreen.jsx)
 */
export default function ImposteurPhone({ view, privateView: pv, isHost, act, returnToMenu, clockOffset = 0 }) {
  if (!pv) {
    return (
      <Screen center>
        <p role="status">Distribution des mots…</p>
      </Screen>
    );
  }
  if (pv.phase === 'vote' && pv.vote) return <Vote pv={pv} act={act} clockOffset={clockOffset} />;
  if (pv.phase === 'mrwhite' && pv.canGuess) return <Guess pv={pv} act={act} clockOffset={clockOffset} />;
  if (pv.phase === 'fin') return <Ending pv={pv} view={view} isHost={isHost} returnToMenu={returnToMenu} />;
  return <Waiting pv={pv} view={view} isHost={isHost} act={act} clockOffset={clockOffset} />;
}
