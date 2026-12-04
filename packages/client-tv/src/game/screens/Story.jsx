// TV-06 Narration, TV-11 Énigme, TV-13 Mort, TV-14 Fin.
import { characterById, hostName, Paper, playerById, Timer } from '../ui.jsx';
import { AssetImage, ItemImage, Portrait } from '../media.jsx';

const MOODS = ['calme', 'tendu', 'peur', 'cri', 'colere', 'chuchote'];

export function Narration({ game }) {
  const { line } = game;
  const speaker = line?.speaker ? characterById(game, line.speaker) : null;
  const mood = MOODS.includes(line?.mood) ? line.mood : 'calme';
  return (
    <main className={`screen in-game mood-${mood}`}>
      {line ? (
        <div key={line.stepId} className={`line${speaker ? ' has-portrait' : ''}`}>
          {speaker && <Portrait game={game} characterId={line.speaker} size="l" />}
          <div>
            {line.speaker && (
              <p className="speaker" style={{ '--c': speaker?.color ?? 'var(--mb-fog-300)' }}>
                {speaker?.name ?? line.speaker}
              </p>
            )}
            <p className="text">{line.text}</p>
            <p className="progress" aria-label={`Ligne ${line.index + 1} sur ${line.total}`}>
              {Array.from({ length: line.total }, (_, i) => (i <= line.index ? '●' : '○')).join(' ')}
            </p>
          </div>
        </div>
      ) : (
        <p className="question">{game.scene?.title}</p>
      )}
      <p className="hint-bar">♛ {hostName(game)} peut passer ou mettre en pause</p>
    </main>
  );
}

/** Indice commun. v2 : « item » (apparu quand l'objet est montré) et « about » (un personnage). */
function Clue({ game, clue }) {
  const item = clue.item ? game.items[clue.item] : null;
  const about = clue.about ? characterById(game, clue.about) : null;
  return (
    <Paper text={clue.text}>
      <AssetImage className="clue-image" path={clue.image} />
      {item && (
        <span className="clue-source">
          <ItemImage game={game} imageKey={item.image} />
          {item.name}
        </span>
      )}
      {about && (
        <span className="clue-source">
          <Portrait game={game} characterId={clue.about} size="s" />
          {about.name}
        </span>
      )}
    </Paper>
  );
}

export function Puzzle({ game, paused }) {
  const { puzzle, wrongAnswers } = game;
  const length = puzzle.answerType === 'code' ? (puzzle.answerLength ?? 0) : 0;
  return (
    <main className="screen in-game puzzle">
      <Timer block={puzzle} paused={paused} frozenMs={game.pause?.remainingMs} />
      <h2>{puzzle.title}</h2>
      <p>{puzzle.prompt}</p>
      <div className="clues">
        {puzzle.tvClues.map((clue, i) => (
          <Clue key={i} game={game} clue={clue} />
        ))}
      </div>
      {length > 0 && (
        <div className="cells" aria-hidden="true">
          {Array.from({ length }, (_, i) => (
            <span key={i} className="cell" />
          ))}
        </div>
      )}
      <p className="small">Certains téléphones ont un indice : lisez-le à voix haute. Répondez sur n'importe quel téléphone.</p>
      {wrongAnswers.length > 0 && (
        <p key={wrongAnswers.length} className="wrong">
          Faux : {wrongAnswers.slice(-4).map((w) => `${w.answer} (${playerById(game, w.playerId)?.name ?? '?'})`).join(' · ')}
        </p>
      )}
      <p className="small">Erreurs : {puzzle.errors}</p>
      {puzzle.hint ? (
        <Paper title="Indice : " text={puzzle.hint} />
      ) : (
        puzzle.hintAvailable && <p className="warning">Indice disponible sur les téléphones : +{puzzle.hintCost} Menace</p>
      )}
    </main>
  );
}

export function Death({ game }) {
  const { death } = game;
  const character = characterById(game, death.characterId);
  const player = death.playerId ? playerById(game, death.playerId) : null;
  return (
    <main className="screen in-game death">
      <div className="blood-flash" />
      <p className="dead-name">{death.name ?? character?.name}</p>
      <p className="muted">{player ? `Joué par ${player.name}` : "Personnage de l'histoire"}</p>
      {death.text && <p className="question">{death.text}</p>}
      <p>
        {death.survivors} survivant{death.survivors > 1 ? 's' : ''}
      </p>
      {player && <p className="muted">{player.name} devient spectateur.</p>}
    </main>
  );
}

const TONES = { victoire: 'Victoire', amere: 'Fin amère', mystere: 'Mystère', tragique: 'Tragédie' };

export function Ending({ game }) {
  const { ending } = game;
  const tone = TONES[ending.tone] ? ending.tone : 'amere';
  return (
    <main className={`screen ending tone-${tone}`}>
      <p className="badge">
        {TONES[tone]}
        {ending.number ? ` · Fin ${ending.number} sur ${ending.total}` : ''}
      </p>
      <h1>{ending.title}</h1>
      <div className="ending-lines">
        {ending.lines.map((l, i) => (
          <p key={i}>
            {l.speaker && <strong>{characterById(game, l.speaker)?.name ?? l.speaker} : </strong>}
            {l.text}
          </p>
        ))}
      </div>
      <div className="cards">
        {ending.characters.map((c) => {
          const character = characterById(game, c.characterId);
          return (
            <article
              key={c.characterId}
              className={`card character is-taken${c.alive ? '' : ' is-dead'}`}
              style={{ '--c': character?.color }}
            >
              <h3>{character?.name ?? c.characterId}</h3>
              <p className="small">{c.alive ? 'Survit' : 'Mort'}</p>
              <p className="small">{c.playerId ? (playerById(game, c.playerId)?.name ?? 'Joueur parti') : 'Histoire'}</p>
            </article>
          );
        })}
      </div>
      <p className="muted">{hostName(game)} peut relancer depuis son téléphone.</p>
    </main>
  );
}
