// Télé des « Loups de Malbrume » : le narrateur. Elle met en scène la vue publique du moteur
// (docs/protocol.md §17) : phases de nuit et de jour, annonce des morts, minuteurs, répartition
// des votes à la clôture, écran de fin avec tous les rôles.
// Avant la fin, elle n'affiche jamais le rôle d'un joueur vivant : la vue publique ne le contient
// pas, et seuls les rôles des morts (révélés par le moteur à leur mort) sont montrés.
// Voix off et sons : src/audio/loupsSound.js (branché dans src/audio/gameSound.js).
import { FallbackImage } from '../../../../ui-commun/src/FallbackImage.jsx';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import {
  campName,
  compositionText,
  phaseDurationMs,
  phaseTitle,
  roleImagePath,
  roleName,
  sceneImagePath,
  tallyRows
} from '../../../../ui-commun/src/loups.js';
import { assetUrl } from '../../game/assets.js';

const CAUSES = {
  nuit: 'emporté par la nuit',
  loups: 'dévoré par la meute',
  sorciere: 'empoisonné',
  vote: 'éliminé par le village',
  chasseur: 'abattu par le chasseur',
  chagrin: 'mort de chagrin'
};

function namesOf(view) {
  return Object.fromEntries((view.players ?? []).map((p) => [p.id, p.name]));
}

/** Morts annoncés (aube, verdict, tir) : nom, cause et rôle révélé par le moteur. */
function Deaths({ deaths }) {
  if (!deaths?.length) return <p className="lg-calm">Personne n'est mort.</p>;
  return (
    <ul className="lg-deaths" aria-label="Morts annoncés">
      {deaths.map((d) => (
        <li key={d.id} className="lg-death">
          <FallbackImage src={assetUrl(roleImagePath(d.role))} alt={roleName(d.role)} className="lg-portrait" />
          <span className="lg-death-name">{d.name}</span>
          <span className="lg-death-cause">{CAUSES[d.cause] ?? ''}</span>
          <span className="lg-death-role">C'était : {roleName(d.role)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pastilles des vivants pendant le vote : qui a voté, jamais pour qui. */
function VoteProgress({ view }) {
  const voted = new Set(view.vote?.voted ?? []);
  const alive = view.players.filter((p) => p.alive);
  return (
    <>
      <p className="lg-big">
        {voted.size} vote{voted.size > 1 ? 's' : ''} sur {alive.length}
      </p>
      <ul className="lg-chips" aria-label="Votes reçus">
        {alive.map((p) => (
          <li key={p.id} className={`lg-chip${voted.has(p.id) ? ' has-voted' : ''}`}>
            {p.name}
            <span className="lg-sr">{voted.has(p.id) ? ' : a voté' : ' : n’a pas encore voté'}</span>
            <span aria-hidden="true">{voted.has(p.id) ? ' ✓' : ''}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Révélation de la répartition des voix, à la clôture du vote du jour. */
function VoteReveal({ view }) {
  const announcement = view.announcement;
  const result = announcement?.result;
  const rows = tallyRows(result, namesOf(view));
  return (
    <div className="lg-reveal">
      <h3>Répartition des votes</h3>
      {rows.length === 0 ? <p>Personne n'a voté : le sort a désigné l'accusé.</p> : null}
      <ol className="lg-tally" aria-label="Répartition des votes">
        {rows.map((row) => (
          <li key={row.choiceId} className={row.choiceId === announcement.eliminatedId ? 'is-winner' : ''}>
            <span className="lg-tally-name">{row.label}</span>
            <span className="lg-tally-count">
              {row.count} voix
            </span>
            <span className="lg-tally-voters">{row.voters.join(', ')}</span>
          </li>
        ))}
      </ol>
      {result?.method === 'tie' ? (
        <p className="lg-tiebreak" role="status">
          🪙 Égalité : le sort a tranché.
        </p>
      ) : null}
      <Deaths deaths={announcement.deaths} />
    </div>
  );
}

/** Écran de fin : vainqueurs et tous les rôles dévoilés. */
function Ending({ view }) {
  const winners = new Set(view.winner?.playerIds ?? []);
  const lovers = new Set(view.lovers ?? []);
  return (
    <div className="lg-ending">
      <h3 className="lg-winner">Victoire : {campName(view.winner?.camp)}</h3>
      <ul className="lg-roles" aria-label="Tous les rôles">
        {view.players.map((p) => {
          const roleId = view.roles?.[p.id] ?? p.role;
          return (
            <li key={p.id} className={`lg-role-row${winners.has(p.id) ? ' is-winner' : ''}${p.alive ? '' : ' is-dead'}`}>
              <FallbackImage src={assetUrl(roleImagePath(roleId))} alt={roleName(roleId)} className="lg-portrait" />
              <span className="lg-role-player">
                {p.name}
                {lovers.has(p.id) ? ' ❤' : ''}
              </span>
              <span className="lg-role-name">{roleName(roleId)}</span>
              <span className="lg-role-state">{p.alive ? 'Vivant' : 'Mort'}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted">L'hôte peut revenir au menu depuis son téléphone.</p>
    </div>
  );
}

function PhaseBody({ view, clockOffset, settings }) {
  switch (view.phase) {
    case 'prelude':
      return (
        <div className="lg-center">
          <p className="lg-big">Regardez votre rôle en secret sur votre téléphone.</p>
          <p className="muted">Dans le village cette nuit : {compositionText(view.composition)}.</p>
        </div>
      );
    case 'nuit':
      return (
        <div className="lg-center lg-night-body">
          <p className="lg-moon" aria-hidden="true">
            ☾
          </p>
          <p className="lg-big">Tout le monde ferme les yeux.</p>
          <p className="muted">Les rôles appelés agissent sur leur téléphone, en silence.</p>
        </div>
      );
    case 'aube':
      return <Deaths deaths={view.announcement?.deaths} />;
    case 'debat':
      return (
        <div className="lg-center">
          <p className="lg-big">Qui ment ? Débattez à voix haute.</p>
          <Countdown
            deadline={view.deadline}
            durationMs={phaseDurationMs(view, settings)}
            clockOffset={clockOffset}
            label="Temps de débat"
            className="lg-timer-xl"
          />
          <p className="muted">L'hôte peut ouvrir le vote plus tôt depuis son téléphone.</p>
        </div>
      );
    case 'vote':
      return <VoteProgress view={view} />;
    case 'verdict':
      return <VoteReveal view={view} />;
    case 'chasseur': {
      const hunter = view.players.find((p) => p.id === view.hunterId);
      return (
        <div className="lg-center">
          <p className="lg-big">{hunter?.name ?? 'Le chasseur'} choisit sa cible…</p>
        </div>
      );
    }
    case 'tir':
      return <Deaths deaths={view.announcement?.deaths} />;
    case 'fin':
      return <Ending view={view} />;
    default:
      return null;
  }
}

/** Bandeau du village : vivants et morts. Le rôle n'apparaît que pour les morts. */
function Village({ view }) {
  return (
    <ul className="lg-village" aria-label="Habitants de Malbrume">
      {view.players.map((p) => (
        <li key={p.id} className={`lg-villager${p.alive ? '' : ' is-dead'}`}>
          <span>{p.name}</span>
          {!p.alive && p.role ? <span className="lg-villager-role">{roleName(p.role)}</span> : null}
          <span className="lg-sr">{p.alive ? ' (en vie)' : ' (mort)'}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * @param {object} props
 * @param {object|null} props.view vue publique du moteur (game:state)
 * @param {object} props.room état de la salle (réglages du jeu dans room.game.settings)
 * @param {number} [props.clockOffset] heure du serveur moins heure locale
 */
export default function LoupsTv({ view, room, clockOffset = 0 }) {
  if (!view) {
    return (
      <main className="screen">
        <p role="status">La brume se lève sur Malbrume…</p>
      </main>
    );
  }
  const settings = room?.game?.settings ?? {};
  const night = view.phase === 'nuit';
  const showTimer = !['debat', 'fin'].includes(view.phase) && !view.over;
  return (
    <main className={`screen lg-tv${night ? ' is-night' : ' is-day'}${view.over ? ' is-over' : ''}`} data-phase={view.phase}>
      <div className="lg-backdrop" aria-hidden="true">
        <FallbackImage src={assetUrl(sceneImagePath(view))} alt="" placeholder={<span className="lg-backdrop-empty" />} />
      </div>
      <header className="lg-head">
        <p className="lg-kicker">Les Loups de Malbrume</p>
        <h1 className="lg-title">{phaseTitle(view)}</h1>
        {showTimer ? (
          <Countdown deadline={view.deadline} durationMs={phaseDurationMs(view, settings)} clockOffset={clockOffset} />
        ) : null}
      </header>
      {view.narration ? (
        <p className="lg-narration" aria-live="polite">
          {view.narration}
        </p>
      ) : null}
      <section className="lg-body" aria-label={phaseTitle(view)}>
        <PhaseBody view={view} clockOffset={clockOffset} settings={settings} />
      </section>
      {view.over ? null : <Village view={view} />}
    </main>
  );
}
