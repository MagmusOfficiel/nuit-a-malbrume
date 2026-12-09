import { useEffect, useState } from 'react';
import { findMe } from '../state/reducer.js';
import { characterById, playerBadge } from '../characters.js';
import { vibrate } from '../hooks.js';
import { Footer, Screen, Timer, Turn, TvIcon } from '../components/ui.jsx';
import { SecretsButton } from '../components/Secrets.jsx';
import PersonalActions from './PersonalActions.jsx';

/** PH-06, PH-07, PH-07b et PH-11b : le vote, vu par ce joueur. */
export function Vote({ game, actions, frozenMs = null }) {
  const vote = game.vote;
  const me = findMe(game);
  const [pending, setPending] = useState(null);
  const voteId = vote?.voteId;

  useEffect(() => {
    setPending(null);
    if (voteId) vibrate(80);
  }, [voteId]);

  if (!vote) return <WatchTv game={game} />;

  const solo = vote.solo;
  const decider = solo ? game.room.players.find((p) => p.id === solo.playerId) : null;
  const iDecide = solo?.playerId === game.playerId;
  const mine = me ? playerBadge(game, me) : null;
  const alive = me?.alive ?? true;
  const done = vote.votedPlayerIds.filter((id) => vote.voters.includes(id)).length;
  const context = vote.context ? <p className="context">{vote.context}</p> : null;
  const personal = alive ? <PersonalActions game={game} actions={actions} /> : null;
  const progress = `${done} vote${done > 1 ? 's' : ''} sur ${vote.voters.length}`;

  if (vote.choices.length === 0) {
    const badge = decider ? playerBadge(game, decider) : null;
    const character = solo ? characterById(game.adventure, solo.characterId) : null;
    const name = character?.name ?? decider?.name;
    return (
      <Screen center>
        {solo && !iDecide ? <Turn who={name}>il décide seul(e)</Turn> : null}
        {iDecide ? <Turn>décide seul(e)</Turn> : null}
        {solo ? (
          <>
            <div className="portrait" style={{ '--c': badge?.color }} aria-hidden="true">
              {badge?.initial}
            </div>
            <h1 className="ph-h1">{name} décide seul(e)</h1>
            <p className="muted">
              {alive ? 'Vous ne pouvez pas voter ici. Donnez vos conseils à voix haute !' : 'Suivez la décision sur la télé.'}
            </p>
          </>
        ) : (
          <>
            <TvIcon />
            <h1 className="ph-h1">{alive ? 'Rien à voter pour vous' : 'Les vivants votent'}</h1>
            <p className="muted">
              {alive
                ? 'Suivez la décision sur la télé.'
                : 'Vous ne pouvez plus voter ni répondre aux énigmes. Vos secrets restent lisibles : partagez-les s’ils peuvent sauver quelqu’un.'}
            </p>
          </>
        )}
        {context}
        <div className="full">
          <Timer deadline={vote.localDeadline} durationMs={vote.durationMs} frozenMs={frozenMs} />
        </div>
        {personal}
        <SecretsButton secrets={game.secrets} />
      </Screen>
    );
  }

  const cast = async (choiceId) => {
    setPending(choiceId);
    await actions.vote(vote.voteId, choiceId);
    setPending((current) => (current === choiceId ? null : current));
  };
  const selected = pending ?? vote.yourChoiceId;

  return (
    <>
      <Screen className="vote">
        {!vote.closed ? <Turn>{iDecide ? 'décidez seul(e)' : 'votez pour la suite de l’histoire'}</Turn> : null}
        {iDecide ? (
          <div className="pill solo" style={{ '--c': mine?.color }}>
            🔒 Vous décidez seul(e)
          </div>
        ) : null}
        {vote.closed ? (
          <p className="ph-kicker" role="status">
            Vote clos, regardez la télé
          </p>
        ) : (
          <Timer deadline={vote.localDeadline} durationMs={vote.durationMs} frozenMs={frozenMs} />
        )}
        <h1 className="ph-h2">{vote.prompt}</h1>
        {context}
        <div className="choices">
          {vote.choices.map((c) => (
            <button
              type="button"
              key={c.id}
              className={`choice${selected === c.id ? ' selected' : ''}${c.reserved ? ' reserved' : ''}${vote.closed ? ' closed' : ''}`}
              style={c.reserved ? { '--c': mine?.color } : undefined}
              disabled={vote.closed || pending !== null}
              aria-pressed={selected === c.id}
              onClick={() => cast(c.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span>
                {c.reserved ? <span className="tag">🔒 Seulement pour vous · {mine?.label}</span> : null}
                {c.label}
              </span>
            </button>
          ))}
        </div>
        {personal}
        <SecretsButton secrets={game.secrets} />
      </Screen>
      <div role="status" aria-live="polite">
        {vote.yourChoiceId && !vote.closed ? (
          <div className="banner ok">✓ Vote enregistré. Vous pouvez encore changer d’avis.</div>
        ) : null}
      </div>
      <Footer>
        <span className="muted small center-text">
          {iDecide
            ? 'Écoutez les conseils des autres… mais c’est vous qui tranchez.'
            : `${progress} · personne ne voit votre choix avant la fin`}
        </span>
      </Footer>
    </>
  );
}

/** PH-05 : l'histoire se déroule sur la télé. */
export function WatchTv({ game, title = 'Regardez la télé', text }) {
  const dead = findMe(game)?.alive === false;
  return (
    <Screen center>
      <TvIcon />
      {game.scene?.chapter ? <p className="ph-kicker">{game.scene.chapter}</p> : null}
      <h1 className="ph-h1">{title}</h1>
      <p className="muted">
        {text ??
          (dead
            ? 'Vous suivez la suite en spectateur. Vous pouvez toujours aider à voix haute.'
            : 'L’histoire continue. Votre téléphone vibrera quand il faudra décider.')}
      </p>
      <SecretsButton secrets={game.secrets} />
    </Screen>
  );
}

/** PH-08 : on ne dévoile le gagnant qu'après le suspense joué sur la télé. */
export function Reveal({ game }) {
  const result = game.voteResult;
  const revealAt = result ? result.receivedAt + (result.durationMs * 2) / 3 : 0;
  const [shown, setShown] = useState(() => Date.now() >= revealAt);

  useEffect(() => {
    const wait = revealAt - Date.now();
    setShown(wait <= 0);
    if (wait <= 0) return undefined;
    const id = setTimeout(() => setShown(true), wait);
    return () => clearTimeout(id);
  }, [revealAt]);

  if (!result || !shown) return <WatchTv game={game} title="Regardez la télé…" text="Les votes sont dépouillés." />;

  const winner = result.tally.find((t) => t.choiceId === result.winnerChoiceId);
  const voted = result.tally.some((t) => t.playerIds.includes(game.playerId));
  const followed = winner?.playerIds.includes(game.playerId);
  const dead = findMe(game)?.alive === false;
  return (
    <Screen center>
      <TvIcon />
      <p className="ph-kicker">{result.method === 'story' ? 'L’histoire a tranché' : 'Le groupe a choisi'}</p>
      <h1 className="ph-h2 big">{winner?.label}</h1>
      {dead || result.method === 'story' ? null : (
        <div className={`pill${followed ? ' ok' : ''}`}>
          {followed
            ? result.method === 'majority'
              ? 'Vous avez voté avec la majorité'
              : 'Votre choix l’emporte'
            : voted
              ? 'Votre choix n’a pas été retenu'
              : 'Vous n’avez pas voté'}
        </div>
      )}
      {game.expiredVoteId && game.expiredVoteId === result.voteId ? (
        <p className="muted small">Action personnelle non jouée : le vote est clos.</p>
      ) : null}
      <SecretsButton secrets={game.secrets} />
    </Screen>
  );
}
