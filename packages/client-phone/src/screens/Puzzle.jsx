import { useEffect, useRef, useState } from 'react';
import { findMe } from '../state/reducer.js';
import { vibrate } from '../hooks.js';
import { Footer, Paper, Screen, Sheet, Timer } from '../components/ui.jsx';
import { SecretsButton } from '../components/Secrets.jsx';
import { WatchTv } from './Vote.jsx';

const COOLDOWN_MS = 2000;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** Cases d'un code, remplies au fil de la saisie. */
function Cells({ value, length, wrong }) {
  const size = length ?? Math.max(1, value.length);
  return (
    <div className={`cells${wrong ? ' wrong' : ''}`} role="group" aria-label={`Code saisi : ${value || 'vide'}`}>
      {Array.from({ length: size }, (_, i) => (
        <div key={i} className={`cell${i === value.length && !wrong ? ' cur' : ''}`}>
          {value[i] ?? ''}
        </div>
      ))}
    </div>
  );
}

function PrivateClues({ clues }) {
  if (clues.length === 0) return <p className="muted small center-text">Cherchez sur la télé et écoutez les autres.</p>;
  return (
    <div className="clues">
      {clues.map((c, i) => (
        <div key={i} className="clue">
          <Paper tag={clues.length > 1 ? `Votre indice ${i + 1}/${clues.length}` : 'Votre indice'} text={c.text} />
          {c.image ? <img src={`/${c.image}`} alt="" onError={(e) => e.currentTarget.remove()} /> : null}
        </div>
      ))}
    </div>
  );
}

/** PH-09 et PH-09b : saisie de la réponse, indices privés, achat d'indice. */
export function Puzzle({ game, actions, frozenMs = null }) {
  const puzzle = game.puzzle;
  const me = findMe(game);
  const [value, setValue] = useState('');
  const [lockedUntil, setLockedUntil] = useState(0);
  const [, setTick] = useState(0);
  const [confirmHint, setConfirmHint] = useState(false);
  const [showWrong, setShowWrong] = useState(false);
  // Ma dernière réponse était fausse : cases rouges jusqu'au prochain appui.
  const [judged, setJudged] = useState(false);
  const sending = useRef(false);
  const puzzleId = puzzle?.puzzleId;
  const wrongAt = game.wrong?.at ?? null;

  useEffect(() => {
    setValue('');
    setLockedUntil(0);
    setJudged(false);
    setConfirmHint(false);
    if (puzzleId) vibrate(80);
  }, [puzzleId]);

  useEffect(() => {
    // Une erreur ancienne (retour de pause, relecture d'un secret) n'est pas rejouée.
    if (wrongAt === null || Date.now() - wrongAt > 4000) {
      setShowWrong(false);
      return undefined;
    }
    setShowWrong(true);
    vibrate([60, 40, 60]);
    const id = setTimeout(() => setShowWrong(false), 4000);
    return () => clearTimeout(id);
  }, [wrongAt]);

  const wait = Math.max(0, lockedUntil - Date.now());
  useEffect(() => {
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setTick((n) => n + 1), Math.min(wait, 250));
    return () => clearTimeout(id);
  });

  if (!puzzle) return <WatchTv game={game} />;
  if (me && !me.alive) {
    return <WatchTv game={game} title="Les vivants cherchent" text="Vous ne pouvez plus répondre aux énigmes, mais vous pouvez aider à voix haute." />;
  }

  const isCode = puzzle.answerType === 'code';
  const length = puzzle.answerLength;
  const complete = isCode && length ? value.length === length : value.trim().length > 0;
  const ready = complete && wait <= 0 && !judged;

  const press = (digit) => {
    const base = judged ? '' : value;
    setJudged(false);
    if (base.length < (length ?? 12)) setValue(base + digit);
  };
  const erase = () => {
    setValue(judged ? '' : value.slice(0, -1));
    setJudged(false);
  };
  const submit = async (e) => {
    e?.preventDefault();
    if (!ready || sending.current) return;
    sending.current = true;
    setLockedUntil(Date.now() + COOLDOWN_MS);
    const ack = await actions.answer(puzzle.puzzleId, value.trim());
    // Une réponse refusée (hors ligne, trop rapide) n'a pas été jugée : on la garde.
    if (!ack.ok) setLockedUntil(ack.error?.code === 'RATE_LIMITED' ? Date.now() + COOLDOWN_MS : 0);
    else if (ack.correct === false) setJudged(true);
    sending.current = false;
  };
  const submitLabel = wait > 0 ? `${Math.ceil(wait / 1000)}…` : 'Valider';

  return (
    <>
      {showWrong ? (
        <div className="banner bad" role="alert">
          ✕ {game.wrong.answer} : faux.{game.wrong.delta ? ` La Menace monte (+${game.wrong.delta}).` : ''}
        </div>
      ) : null}
      <Screen className="puzzle">
        <Timer deadline={puzzle.localDeadline} durationMs={puzzle.durationMs} frozenMs={frozenMs} />
        <p className="ph-kicker">{puzzle.title}</p>
        <p className="prompt">{puzzle.prompt}</p>
        <PrivateClues clues={puzzle.privateClues ?? []} />
        {puzzle.hint ? (
          <p className="hint-note" role="status">
            💡 Indice affiché sur la télé : {puzzle.hint}
          </p>
        ) : null}
        {puzzle.hintAvailable ? (
          <div className="hint-box">
            <b>💡 {puzzle.errors} erreurs : un indice est disponible</b>
            <span className="muted small">
              Il s’affichera sur la télé pour tout le monde. Prix : la Menace monte de {puzzle.hintCost}.
            </span>
            <button type="button" className="btn" onClick={() => setConfirmHint(true)}>
              Acheter l’indice (+{puzzle.hintCost} Menace)
            </button>
          </div>
        ) : null}
        <SecretsButton secrets={game.secrets} />
      </Screen>

      {isCode ? (
        <div className="ph-foot keypad-zone">
          <Cells value={value} length={length} wrong={judged} />
          <div className="keypad">
            {KEYS.map((k) => (
              <button type="button" key={k} onClick={() => press(k)}>
                {k}
              </button>
            ))}
            <button type="button" className="fn" onClick={erase}>
              ⌫ Effacer
            </button>
            <button type="button" onClick={() => press('0')}>
              0
            </button>
            <button type="button" className="fn go" disabled={!ready} onClick={submit}>
              {submitLabel}
            </button>
          </div>
        </div>
      ) : (
        <form className="ph-foot" onSubmit={submit}>
          <label className="small" htmlFor="answer">
            {puzzle.answerType === 'word'
              ? `Votre mot${length ? ` (${length} lettres)` : ''}`
              : 'Votre combinaison, dans l’ordre'}
          </label>
          <input
            id="answer"
            className={`input answer${judged ? ' error' : ''}`}
            value={value}
            maxLength={puzzle.answerType === 'word' && length ? length : 64}
            onChange={(e) => {
              setJudged(false);
              setValue(e.target.value.toUpperCase());
            }}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck="false"
            enterKeyHint="send"
          />
          <button type="submit" className="btn primary" disabled={!ready}>
            {submitLabel}
          </button>
        </form>
      )}

      {confirmHint && puzzle.hintAvailable ? (
        <Sheet title="Acheter l’indice ?" onClose={() => setConfirmHint(false)}>
          <p className="muted">
            La Menace passera de {game.room.menace} à {Math.min(100, game.room.menace + puzzle.hintCost)}.
          </p>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              setConfirmHint(false);
              actions.requestHint(puzzle.puzzleId);
            }}
          >
            Acheter
          </button>
          <button type="button" className="btn ghost" onClick={() => setConfirmHint(false)}>
            Annuler
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

/** Verdict affiché brièvement par-dessus la suite de l'histoire. */
export function PuzzleOutcome({ game, onClose }) {
  const { puzzleOutcome: outcome } = game;
  useEffect(() => {
    const id = setTimeout(onClose, 3000);
    return () => clearTimeout(id);
  }, [outcome.at, onClose]);
  const solved = outcome.outcome === 'solved';
  const solver = game.room.players.find((p) => p.id === outcome.solverPlayerId);
  return (
    <div className={`outcome ${solved ? 'solved' : 'timeout'}`} role="status" onClick={onClose}>
      <h1 className="ph-h1">{solved ? 'Bien joué !' : 'Trop tard…'}</h1>
      <p>{solved ? `${solver?.id === game.playerId ? 'Vous avez' : `${solver?.name ?? 'Quelqu’un'} a`} trouvé.` : 'Le temps est écoulé.'}</p>
    </div>
  );
}
