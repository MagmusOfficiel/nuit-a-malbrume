// TV-07 Vote, TV-07b Décision solitaire, TV-08 Révélation, TV-09 Pièce, TV-10 Roulette.
// Aucun bouton, et aucun choix avant la clôture : la télé ne les reçoit même pas.
import { characterById, Pip, playerById, Timer, useNow } from '../ui.jsx';
import { Announcements } from '../overlays.jsx';

/** Rappel de la situation : le lieu (titre de la scène) et le texte « context.tv ». */
function Context({ game }) {
  const { vote, scene } = game;
  if (!vote.context) return null;
  return (
    <section key={vote.voteId} className="context" aria-label="Situation">
      {scene?.title && <p className="context-place">{scene.title}</p>}
      <p className="context-text">{vote.context}</p>
    </section>
  );
}

export function Vote({ game, paused }) {
  const { vote, room } = game;
  const solo = vote.solo ? characterById(game, vote.solo.characterId) : null;
  const voted = new Set(vote.votedPlayerIds);
  const done = vote.voters.filter((id) => voted.has(id)).length;

  const statusOf = (p) => {
    if (!p.alive) return { label: 'mort' };
    if (voted.has(p.id)) return { label: 'a voté', className: 'has-voted' };
    if (!p.connected) return { label: 'hors ligne' };
    return vote.voters.includes(p.id) ? { label: 'réfléchit' } : { label: 'attend' };
  };

  return (
    <main className={`screen in-game vote${vote.context ? ' has-context' : ''}`}>
      <Timer block={vote} paused={paused} frozenMs={game.pause?.remainingMs} />
      <p className="question">{vote.prompt}</p>
      <Context game={game} />
      {solo ? (
        <p className="solo" style={{ '--c': solo.color }}>
          Décision de <strong>{solo.name}</strong>
        </p>
      ) : (
        <p>
          Votez sur votre téléphone · {done} vote{done > 1 ? 's' : ''} sur {vote.voters.length}
        </p>
      )}
      <div className="pips">
        {room.players
          .filter((p) => !solo || p.id === vote.solo.playerId)
          .map((p) => (
            <Pip key={p.id} game={game} player={p} status={statusOf(p)} />
          ))}
      </div>
      <Announcements game={game} limit={2} />
    </main>
  );
}

const TITLES = {
  majority: 'La majorité a parlé',
  tie: 'Égalité ! Le sort décide',
  no_vote: "Personne n'a voté : l'hésitation coûte cher",
  reserved: 'Une décision personnelle',
  story: "L'histoire a tranché"
};

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function Tiebreak({ result, labelOf, spinning }) {
  const { animation, among } = result.tiebreak;
  const index = Math.max(0, among.indexOf(result.winnerChoiceId));
  const legend = (
    <ol className="legend">
      {among.map((id, i) => (
        <li key={id}>
          <strong>{LETTERS[i]}</strong> {labelOf(id)}
        </li>
      ))}
    </ol>
  );
  if (animation === 'coin') {
    return (
      <div className="tiebreak" data-animation="coin">
        <div className={`coin${spinning ? ' is-flipping' : ''}`} style={{ '--mb-coin-end': index === 0 ? '0deg' : '180deg' }}>
          <span className="face heads">A</span>
          <span className="face tails">B</span>
        </div>
        {legend}
      </div>
    );
  }
  const step = 360 / among.length;
  const sectors = among.map((_, i) => `var(--mb-night-${i % 2 ? 500 : 700}) ${i * step}deg ${(i + 1) * step}deg`);
  return (
    <div className="tiebreak" data-animation="roulette">
      <div className="roulette">
        <span className="needle">▼</span>
        <div
          className={`wheel${spinning ? ' is-spinning' : ''}`}
          style={{
            background: `conic-gradient(${sectors.join(', ')})`,
            '--mb-roulette-end': `${1800 + 360 - (index + 0.5) * step}deg`
          }}
        >
          {among.map((id, i) => (
            <span key={id} className="sector" style={{ transform: `rotate(${(i + 0.5) * step}deg)` }}>
              {i + 1 <= LETTERS.length ? LETTERS[i] : i + 1}
            </span>
          ))}
        </div>
      </div>
      {legend}
    </div>
  );
}

export function Reveal({ game, paused }) {
  const result = game.voteResult;
  const now = useNow(!paused);
  // Proportions de la chorégraphie : 1/6 barres, 1/2 tirage, puis gagnant (docs/design.md §4).
  const elapsed = paused ? result.durationMs : now - result.receivedAt;
  const drawing = Boolean(result.tiebreak) && elapsed >= result.durationMs / 6 && elapsed < (result.durationMs * 2) / 3;
  const decided = elapsed >= (result.durationMs * 2) / 3;
  const labelOf = (id) => result.tally.find((t) => t.choiceId === id)?.label ?? id;
  const total = Math.max(1, ...result.tally.map((t) => t.count));

  return (
    <main className="screen in-game">
      <h2>{TITLES[result.method] ?? 'Résultat du vote'}</h2>
      {drawing && <Tiebreak result={result} labelOf={labelOf} spinning />}
      <ul className="tally">
        {result.tally.map((t) => {
          const winner = decided && t.choiceId === result.winnerChoiceId;
          return (
            <li key={t.choiceId} className={winner ? 'is-winner' : decided ? 'is-loser' : ''}>
              <span className="label">
                {winner ? '✔ ' : ''}
                {t.label}
              </span>
              <span className="bar-track">
                <span className="bar" style={{ '--mb-bar-to': `${(t.count / total) * 100}%` }} />
              </span>
              <span className="count">{t.count}</span>
              <span className="mini">
                {t.playerIds.map((id) => {
                  const p = playerById(game, id);
                  const c = p && characterById(game, p.characterId);
                  return p ? (
                    <span key={id} style={{ '--c': c?.color ?? 'var(--mb-fog-300)' }}>
                      {p.name}
                    </span>
                  ) : null;
                })}
              </span>
            </li>
          );
        })}
      </ul>
      <Announcements game={game} limit={1} />
    </main>
  );
}
