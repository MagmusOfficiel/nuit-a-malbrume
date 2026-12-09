// Téléphone des « Loups de Malbrume » (docs/protocol.md §17). Tout vient de la vue privée du
// moteur (game:private), propre à ce joueur : son rôle, son action de nuit, son vote.
// - rôle et secrets (meute, amoureux, visions, potions) : toujours dans une SecretCard ;
// - nuit : action du rôle appelé, sinon écran neutre strictement identique pour tous ;
// - jour : suivi de la télé, vote d'élimination, tir du chasseur ;
// - mort : mode spectateur, tous les rôles visibles ; fin : tous les rôles et le vainqueur.
import { useState } from 'react';
import { SecretCard } from '../../../../ui-commun/src/SecretCard.jsx';
import { FallbackImage } from '../../../../ui-commun/src/FallbackImage.jsx';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import { campName, phaseTitle, roleImagePath, roleName } from '../../../../ui-commun/src/loups.js';
import { Footer, Screen, Turn } from '../../components/ui.jsx';

/** Adresse d'une image du dossier assets/ (servi à la racine par le serveur). */
const imageUrl = (path) => (path ? `${import.meta.env?.BASE_URL ?? '/'}${path}` : null);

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

// ---------------------------------------------------------------------------
// Rôle (secret)
// ---------------------------------------------------------------------------

/** Contenu secret du rôle : fiche, meute, amoureux, visions, potions. */
export function RoleSecret({ pv }) {
  const role = pv.me.role;
  return (
    <div className="lg-role-secret">
      <FallbackImage src={imageUrl(roleImagePath(pv.me.roleId))} alt={role?.nom ?? ''} className="lg-portrait" />
      <p className="lg-role-title">
        Vous êtes : <b>{role?.nom ?? roleName(pv.me.roleId)}</b>
      </p>
      {role?.description ? <p>{role.description}</p> : null}
      {role?.but ? <p className="lg-goal">But : {role.but}</p> : null}
      {pv.meute ? (
        <p>
          La meute :{' '}
          {pv.meute.map((w) => `${w.name}${w.id === pv.me.id ? ' (vous)' : ''}${w.alive ? '' : ' (mort)'}`).join(', ')}
        </p>
      ) : null}
      {pv.amoureux ? <p>❤ Vous êtes amoureux ou amoureuse de {pv.amoureux.name}. Si l'un meurt, l'autre aussi.</p> : null}
      {pv.visions?.length ? (
        <ul aria-label="Vos visions">
          {pv.visions.map((v) => (
            <li key={`${v.night}-${v.id}`}>
              Nuit {v.night} : {v.name} est {roleName(v.role)}
            </li>
          ))}
        </ul>
      ) : null}
      {pv.potions ? (
        <p>
          Potions : vie {pv.potions.vie ? 'disponible' : 'utilisée'}, mort {pv.potions.mort ? 'disponible' : 'utilisée'}.
        </p>
      ) : null}
    </div>
  );
}

function RoleCard({ pv }) {
  return (
    <SecretCard title="Votre rôle">
      <RoleSecret pv={pv} />
    </SecretCard>
  );
}

// ---------------------------------------------------------------------------
// Listes de cibles
// ---------------------------------------------------------------------------

function TargetList({ label, targets, selectedIds = [], onPick, disabled = false, extra }) {
  return (
    <ul className="lg-targets" aria-label={label}>
      {targets.map((t) => {
        const selected = selectedIds.includes(t.id);
        return (
          <li key={t.id}>
            <button
              type="button"
              className={`choice${selected ? ' selected' : ''}`}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onPick(t.id)}
            >
              <span className="radio" aria-hidden="true" />
              <span className="lg-target-name">{t.name}</span>
              {extra ? extra(t) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Actions de nuit et tir du chasseur
// ---------------------------------------------------------------------------

function WolvesAction({ action, act, meId }) {
  const [send, busy] = useAct(act);
  const votersFor = (targetId) => action.ballots.filter((b) => b.targetId === targetId);
  return (
    <>
      <h1 className="ph-h2">Choisissez votre proie avec la meute</h1>
      <p className="muted">Vous voyez le choix de chaque loup. Vous pouvez changer d'avis jusqu'à la fin de l'étape.</p>
      <TargetList
        label="Proies possibles"
        targets={action.targets}
        selectedIds={action.myTargetId ? [action.myTargetId] : []}
        disabled={busy}
        onPick={(id) => send('LOUPS', { targetId: id })}
        extra={(t) => {
          const wolves = votersFor(t.id);
          return wolves.length ? (
            <span className="lg-wolf-votes">🐺 {wolves.map((w) => (w.wolfId === meId ? 'vous' : w.name)).join(', ')}</span>
          ) : null;
        }}
      />
      <ul className="lg-pack" aria-label="Votes de la meute">
        {action.ballots.map((b) => (
          <li key={b.wolfId}>
            {b.wolfId === meId ? 'Vous' : b.name} : {b.targetId ? action.targets.find((t) => t.id === b.targetId)?.name : 'pas encore choisi'}
          </li>
        ))}
      </ul>
    </>
  );
}

function SeerAction({ action, act }) {
  const [send, busy] = useAct(act);
  if (action.result) {
    return (
      <>
        <h1 className="ph-h2">Votre lanterne a parlé</h1>
        <SecretCard title="Vision">
          <p className="lg-vision">
            {action.result.name} est : <b>{roleName(action.result.role)}</b>
          </p>
        </SecretCard>
      </>
    );
  }
  return (
    <>
      <h1 className="ph-h2">Qui voulez-vous sonder ?</h1>
      <p className="muted">Vous découvrirez son vrai rôle.</p>
      <TargetList label="Habitants à sonder" targets={action.targets} disabled={busy} onPick={(id) => send('VOYANTE', { targetId: id })} />
    </>
  );
}

function WitchAction({ action, act }) {
  const [send, busy] = useAct(act);
  const [killId, setKillId] = useState(null);
  const canSave = action.potions.vie && action.victim && !action.saved;
  const canKill = action.potions.mort && !action.killId;
  const killed = action.killId ? action.targets.find((t) => t.id === action.killId) : null;
  return (
    <>
      <h1 className="ph-h2">Vos fioles</h1>
      <p role="status">{action.victim ? `La meute a attaqué ${action.victim.name}.` : "La meute n'a attaqué personne."}</p>
      {action.saved ? <p className="lg-ok">Potion de vie versée : {action.victim?.name} sera sauvé.</p> : null}
      {canSave ? (
        <button type="button" className="btn primary" disabled={busy} onClick={() => send('POTION_VIE')}>
          Sauver {action.victim.name} (potion de vie)
        </button>
      ) : null}
      {!action.potions.vie && !action.saved ? <p className="muted">Potion de vie déjà utilisée.</p> : null}
      {killed ? <p className="lg-danger">Potion de mort versée sur {killed.name}.</p> : null}
      {canKill ? (
        <>
          <h2 className="ph-kicker">Potion de mort (facultatif)</h2>
          <TargetList
            label="Habitants à empoisonner"
            targets={action.targets}
            selectedIds={killId ? [killId] : []}
            disabled={busy}
            onPick={setKillId}
          />
          <button
            type="button"
            className="btn danger"
            disabled={busy || !killId}
            onClick={() => send('POTION_MORT', { targetId: killId })}
          >
            Empoisonner {killId ? action.targets.find((t) => t.id === killId)?.name : '…'}
          </button>
        </>
      ) : null}
      {!action.potions.mort && !action.killId ? <p className="muted">Potion de mort déjà utilisée.</p> : null}
      <p className="muted small">Vous pouvez aussi ne rien faire.</p>
    </>
  );
}

function CupidAction({ action, act }) {
  const [send, busy] = useAct(act);
  const [picked, setPicked] = useState([]);
  if (action.done) {
    const names = (action.lovers ?? []).map((id) => action.targets.find((t) => t.id === id)?.name ?? id);
    return (
      <>
        <h1 className="ph-h2">Les destins sont liés</h1>
        <SecretCard title="Amoureux">
          <p>{names.join(' et ')}</p>
        </SecretCard>
      </>
    );
  }
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  return (
    <>
      <h1 className="ph-h2">Liez deux habitants</h1>
      <p className="muted">Vous pouvez vous choisir. Si l'un meurt, l'autre meurt de chagrin.</p>
      <TargetList label="Habitants à lier" targets={action.targets} selectedIds={picked} disabled={busy} onPick={toggle} />
      <button
        type="button"
        className="btn primary"
        disabled={busy || picked.length !== 2}
        onClick={() => send('CUPIDON', { premierId: picked[0], secondId: picked[1] })}
      >
        Lier ces deux destins
      </button>
    </>
  );
}

function HunterAction({ action, act }) {
  const [send, busy] = useAct(act);
  return (
    <>
      <h1 className="ph-h2">Votre dernier tir</h1>
      <p className="muted">Vous êtes touché. Choisissez l'habitant sur qui tirer.</p>
      <TargetList label="Cibles du chasseur" targets={action.targets} disabled={busy} onPick={(id) => send('CHASSEUR', { targetId: id })} />
    </>
  );
}

const ACTIONS = { loups: WolvesAction, voyante: SeerAction, sorciere: WitchAction, cupidon: CupidAction, chasseur: HunterAction };

// ---------------------------------------------------------------------------
// Écrans
// ---------------------------------------------------------------------------

/**
 * Nuit, pour qui n'est pas appelé : même contenu pour tous, quels que soient le rôle et l'étape.
 * Ni rôle, ni étape, ni carte secrète : un voisin ne peut rien en déduire.
 */
export function NeutralNight({ deadline, clockOffset }) {
  return (
    <Screen center className="lg-neutral">
      <p className="lg-moon" aria-hidden="true">
        ☾
      </p>
      <h1 className="ph-h1">La nuit est tombée</h1>
      <p className="muted">Fermez les yeux et gardez le silence.</p>
      <Countdown deadline={deadline} clockOffset={clockOffset} label="Fin de l'étape" />
    </Screen>
  );
}

function AllRoles({ pv }) {
  const lovers = new Set(pv.lovers ?? []);
  return (
    <ul className="lg-all-roles" aria-label="Tous les rôles">
      {pv.roles.map((r) => (
        <li key={r.id} className={r.alive ? '' : 'is-dead'}>
          <span>
            {r.name}
            {r.id === pv.me.id ? ' (vous)' : ''}
            {lovers.has(r.id) ? ' ❤' : ''}
          </span>
          <b>{roleName(r.roleId)}</b>
          <span className="small muted">{r.alive ? 'vivant' : 'mort'}</span>
        </li>
      ))}
    </ul>
  );
}

function DayVote({ pv, act, clockOffset }) {
  const [send, busy] = useAct(act);
  const vote = pv.vote;
  return (
    <Screen className="vote">
      <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps de vote" />
      <Turn>votez pour éliminer un habitant</Turn>
      <h1 className="ph-h2">Qui le village élimine-t-il ?</h1>
      <p className="muted">Choisissez l’habitant que vous soupçonnez d’être un loup.</p>
      <TargetList
        label="Habitants"
        targets={vote.choices.map((c) => ({ id: c.id, name: c.id === pv.me.id ? `${c.label} (vous)` : c.label }))}
        selectedIds={vote.myChoiceId ? [vote.myChoiceId] : []}
        disabled={busy}
        onPick={(id) => send('VOTE', { targetId: id })}
      />
      <div role="status" aria-live="polite">
        {vote.myChoiceId ? <p className="banner ok">✓ Vote enregistré. Vous pouvez encore changer d'avis.</p> : null}
      </div>
      <RoleCard pv={pv} />
    </Screen>
  );
}

function Day({ pv, view, isHost, act, clockOffset }) {
  const [send, busy] = useAct(act);
  const phaseView = view ?? pv;
  return (
    <>
      <Screen center>
        {pv.me.alive && pv.phase === 'debat' ? <Turn who="tout le village">discutez à voix haute</Turn> : null}
        <p className="ph-kicker">{phaseTitle(phaseView)}</p>
        <h1 className="ph-h1">{pv.phase === 'prelude' ? 'Découvrez votre rôle en secret' : 'Regardez la télé'}</h1>
        {view?.narration ? <p className="muted">{view.narration}</p> : null}
        {!pv.me.alive ? <p className="lg-danger">Vous êtes touché… préparez votre dernier tir.</p> : null}
        <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps restant" />
        <RoleCard pv={pv} />
      </Screen>
      {isHost && pv.phase === 'debat' ? (
        <Footer>
          <button type="button" className="btn primary" disabled={busy} onClick={() => send('PASSER_DEBAT')}>
            Ouvrir le vote maintenant
          </button>
        </Footer>
      ) : null}
    </>
  );
}

function Spectator({ pv, view, clockOffset }) {
  return (
    <Screen>
      <p className="ph-kicker">Mode spectateur</p>
      <h1 className="ph-h1">Vous êtes mort</h1>
      <p className="muted">Vous voyez tous les rôles. Ne dites rien : vous ne pouvez plus agir ni voter.</p>
      <p>{phaseTitle(view ?? pv)}</p>
      <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Temps restant" />
      <AllRoles pv={pv} />
    </Screen>
  );
}

function Ending({ pv, view, isHost, returnToMenu }) {
  const winners = new Set(view?.winner?.playerIds ?? []);
  return (
    <>
      <Screen>
        <p className="ph-kicker">Fin de la partie</p>
        <h1 className="ph-h1">Victoire : {campName(view?.winner?.camp)}</h1>
        <p role="status">{winners.has(pv.me.id) ? 'Vous avez gagné !' : 'Vous avez perdu.'}</p>
        <AllRoles pv={pv} />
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
export default function LoupsPhone({ view, privateView: pv, isHost, act, returnToMenu, clockOffset = 0 }) {
  if (!pv) {
    return (
      <Screen center>
        <p role="status">Distribution des rôles…</p>
      </Screen>
    );
  }
  switch (pv.screen) {
    case 'nuit':
      return <NeutralNight deadline={pv.deadline} clockOffset={clockOffset} />;
    case 'action': {
      const Action = ACTIONS[pv.action?.type];
      if (!Action) return <NeutralNight deadline={pv.deadline} clockOffset={clockOffset} />;
      return (
        <Screen className="lg-action">
          <Turn>c’est votre étape de la nuit, agissez en silence</Turn>
          <Countdown deadline={pv.deadline} clockOffset={clockOffset} label="Fin de l'étape" />
          <Action action={pv.action} act={act} meId={pv.me.id} />
          <RoleCard pv={pv} />
        </Screen>
      );
    }
    case 'vote':
      return <DayVote pv={pv} act={act} clockOffset={clockOffset} />;
    case 'spectateur':
      return <Spectator pv={pv} view={view} clockOffset={clockOffset} />;
    case 'fin':
      return <Ending pv={pv} view={view} isHost={isHost} returnToMenu={returnToMenu} />;
    default:
      return <Day pv={pv} view={view} isHost={isHost} act={act} clockOffset={clockOffset} />;
  }
}
