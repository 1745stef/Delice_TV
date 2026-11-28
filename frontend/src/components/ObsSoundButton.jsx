import { useState } from 'react';
import { useObs, useObsOnline } from '../hooks/useObs';
import { cssUrl } from '../hooks/useTheme';
import { obsApi } from '../lib/api';

export const OBS_STATE_LABEL = {
  online:  'OBS en ligne',
  partial: 'OBS connecté (son non choisi)',
  offline: 'OBS hors ligne',
};

// Bouton « jouer le son dans OBS » — réutilisable n'importe où sur le site.
//   mode="local"  : directement dans l'OBS de CET ordinateur (test du streamer)
//   mode="remote" : passe par le serveur, qui ordonne au navigateur du streamer de jouer le son (admins)
//   mode="auto"   : local si cet ordinateur est connecté à OBS, sinon remote
//   variant="inline" (défaut) : bouton texte + messages        variant="tile" : grande tuile, avec une IMAGE possible
//   image : adresse d'une image personnalisée affichée sur la tuile   quiet : jamais de message (voyant et infobulle seulement)
// Exemples : <ObsSoundButton mode="remote" label="🔊 Son OBS" />
//            <ObsSoundButton mode="remote" variant="tile" quiet image={url} label="Son OBS" />
export default function ObsSoundButton({ mode = 'auto', label = '🔊 Jouer le son', className = 'btn btn-ghost btn-sm', variant = 'inline', image = null, quiet = false }) {
  const obs = useObs();
  const { state } = useObsOnline();
  const [busy, setBusy]   = useState(false);
  const [msg, setMsg]     = useState(null);     // { ok, text } — variante « inline » seulement
  const [flash, setFlash] = useState(null);     // { kind: 'ok' | 'err', text } — variante « tile »

  const local = mode === 'local' || (mode === 'auto' && obs?.status === 'on');

  const click = async () => {
    setBusy(true);
    setMsg(null);
    setFlash(null);
    try {
      if (local) await obs.playLocal();
      else await obsApi.trigger();
      if (variant === 'tile') { setFlash({ kind: 'ok' }); setTimeout(() => setFlash(null), 1200); }
      else setMsg({ ok: true, text: local ? 'Son lancé dans OBS' : 'Son envoyé au streamer' });
    } catch (e) {
      if (variant === 'tile') { setFlash({ kind: 'err', text: e.message }); setTimeout(() => setFlash(null), 2600); }
      else setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
      if (variant !== 'tile') setTimeout(() => setMsg(null), 4500);
    }
  };

  if (variant === 'tile') {
    return (
      <div className="obs-tile-wrap">
        <button
          className={`obs-tile${flash ? ` ${flash.kind}` : ''}${busy ? ' busy' : ''}${!local && state === 'offline' ? ' dim' : ''}`}
          style={image ? { backgroundImage: cssUrl(image) } : undefined}
          onClick={click} disabled={busy}
          title={flash?.kind === 'err' ? flash.text : `${label} — ${OBS_STATE_LABEL[state]}`}>
          {!image && <span className="obs-tile-icon">🔊</span>}
        </button>
        {label && <span className="obs-tile-label">{label}</span>}
      </div>
    );
  }

  return (
    <span className="obs-btn-wrap">
      <button className={className} onClick={click} disabled={busy}>{busy ? '…' : label}</button>
      {!local && !quiet && (
        <span className={`obs-online ${state}`} title={state === 'online' ? 'Le streamer est connecté à OBS' : "Le son ne sera pas joué tant qu'OBS n'est pas prêt"}>
          ● {OBS_STATE_LABEL[state]}
        </span>
      )}
      {msg && !quiet && <span className={`obs-msg ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</span>}
    </span>
  );
}
