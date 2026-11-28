// « OBS en ligne ? » — un seul canal de présence partagé par toute la page.
// Le navigateur du streamer s'y déclare quand il est connecté à OBS (et si un son est choisi) ; les admins
// le regardent pour savoir si un son déclenché sera réellement joué. (Un même canal = un seul objet.)
//   offline : personne n'est connecté à OBS
//   partial : OBS est connecté mais aucune source de son n'est choisie
//   online  : OBS connecté et prêt à jouer le son
import { supabase } from './supabase';

let channel = null;
let ready = null;
let state = 'offline';
let trackedMeta = null;
const listeners = new Set();

function compute(ch) {
  const metas = Object.values(ch.presenceState()).flat();
  if (!metas.length) return 'offline';
  return metas.some(m => m.ready) ? 'online' : 'partial';
}

function ensure() {
  if (channel) return channel;
  const ch = supabase.channel('obs:bridge', { config: { presence: { key: Math.random().toString(36).slice(2) } } });
  channel = ch;
  ready = new Promise((resolve) => {
    ch.on('presence', { event: 'sync' }, () => {
      state = compute(ch);
      listeners.forEach(fn => fn(state));
    }).subscribe((status) => { if (status === 'SUBSCRIBED') resolve(); });
  });
  return ch;
}

export function watchObsOnline(cb) {
  ensure();
  listeners.add(cb);
  cb(state);
  return () => listeners.delete(cb);
}

export async function trackObsBridge(meta) { trackedMeta = meta; const ch = ensure(); await ready; await ch.track(meta); }
export async function untrackObsBridge() { trackedMeta = null; if (!channel) return; await ready; await channel.untrack(); }

// Rafraîchir = rejoindre le canal pour relire l'état réel. Silencieux : aucune erreur n'est jamais remontée.
export async function refreshObsPresence() {
  try {
    const old = channel;
    channel = null;
    ready = null;
    if (old) await supabase.removeChannel(old);
    const ch = ensure();
    await ready;
    if (trackedMeta) await ch.track(trackedMeta);   // si CE navigateur est le streamer, il se redéclare
  } catch { /* silencieux */ }
}
