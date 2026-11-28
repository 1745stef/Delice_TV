import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { ObsClient } from '../lib/obs';
import { watchObsOnline, trackObsBridge, untrackObsBridge, refreshObsPresence } from '../lib/obsPresence';
import { useAuth } from './useAuth';

// Connexion à OBS du streamer.
//  • Elle se fait DEPUIS SON NAVIGATEUR, vers OBS sur son ordinateur (le serveur ne voit jamais le mot de passe d'OBS).
//  • Tant que Delice_TV reste ouvert, elle écoute les ordres « joue le son » envoyés par les admins
//    (table obs_events, temps réel) et lance le son choisi dans SON OBS.
//  • Les réglages (adresse, mot de passe, source du son) restent dans ce navigateur (localStorage).
//  • Réservé aux groupes qui ont le droit « Twitch » : tout se passe dans l'onglet Twitch, sans passer par les paramètres.
const STORE = 'delice_obs';
const DEFAULTS = { host: 'localhost', port: 4455, password: '', input: '', auto: false };
const RETRY_MS = [3000, 6000, 12000, 30000];

const loadConfig = () => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; }
  catch { return { ...DEFAULTS }; }
};

// Chrome demande une autorisation (« accès au réseau local ») la première fois. On ne se reconnecte tout seul
// que si elle est déjà accordée ; sinon, il faut un clic sur « Se connecter ». Navigateur sans cette API : on essaie.
async function mayAutoConnect(host) {
  const name = ['localhost', '127.0.0.1', '[::1]'].includes(host) ? 'loopback-network' : 'local-network';
  try { return (await navigator.permissions.query({ name })).state === 'granted'; }
  catch { return true; }
}

const ObsContext = createContext(null);

export function ObsProvider({ children }) {
  const { user, can } = useAuth();
  const eligible = !!user && can('twitch');   // seuls les groupes avec le droit « Twitch »

  const [config, setConfig]       = useState(loadConfig);
  const [status, setStatus]       = useState('off');      // off | connecting | on | error
  const [error, setError]         = useState(null);
  const [inputs, setInputs]       = useState([]);
  const [lastEvent, setLastEvent] = useState(null);       // dernier ordre reçu : { by, at, error? }

  const cfgRef    = useRef(config);
  const clientRef = useRef(null);
  const wantRef   = useRef(false);                          // le streamer veut être connecté
  const retryRef  = useRef({ timer: null, n: 0 });
  const connectRef = useRef(null);
  cfgRef.current = config;

  const saveConfig = useCallback((patch) => {
    const next = { ...cfgRef.current, ...patch };
    cfgRef.current = next;
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* stockage indisponible */ }
    setConfig(next);
  }, []);

  const stopRetry = useCallback(() => {
    clearTimeout(retryRef.current.timer);
    retryRef.current = { timer: null, n: 0 };
  }, []);

  const scheduleRetry = useCallback(() => {
    const n = retryRef.current.n;
    clearTimeout(retryRef.current.timer);
    retryRef.current = { n: n + 1, timer: setTimeout(() => connectRef.current?.(), RETRY_MS[Math.min(n, RETRY_MS.length - 1)]) };
  }, []);

  const doConnect = useCallback(async () => {
    const old = clientRef.current;
    clientRef.current = null;      // détachée avant d'être fermée : sa fermeture ne doit rien déclencher
    old?.close();
    const client = new ObsClient();
    setStatus('connecting');
    setError(null);
    client.onClose = () => {
      if (clientRef.current !== client) return;
      clientRef.current = null;
      setInputs([]);
      if (wantRef.current) { setStatus('error'); setError('Connexion à OBS perdue — nouvelle tentative…'); scheduleRetry(); }
      else setStatus('off');
    };
    try {
      await client.connect(cfgRef.current);
      clientRef.current = client;
      stopRetry();
      setStatus('on');
      setInputs(await client.listSoundInputs().catch(() => []));
    } catch (e) {
      if (!wantRef.current) return;
      setStatus('error');
      setError(e.message);
      // mot de passe / version : réessayer ne servirait à rien
      if (/mot de passe|invalide|compatible/i.test(e.message)) wantRef.current = false;
      else scheduleRetry();
    }
  }, [scheduleRetry, stopRetry]);
  connectRef.current = doConnect;

  // Clic « Se connecter » (c'est ce clic qui permet au navigateur de demander l'autorisation)
  const connect = useCallback(async () => {
    wantRef.current = true;
    saveConfig({ auto: true });
    stopRetry();
    await doConnect();
  }, [doConnect, saveConfig, stopRetry]);

  const disconnect = useCallback(() => {
    wantRef.current = false;
    saveConfig({ auto: false });
    stopRetry();
    const c = clientRef.current;
    clientRef.current = null;
    c?.close();
    setInputs([]);
    setStatus('off');
    setError(null);
  }, [saveConfig, stopRetry]);

  const refreshInputs = useCallback(async () => {
    const c = clientRef.current;
    if (!c?.connected) return;
    try { setInputs(await c.listSoundInputs()); setError(null); }
    catch (e) { setError(e.message); }
  }, []);

  // Lance le son choisi, directement dans l'OBS de cet ordinateur
  const playLocal = useCallback(async () => {
    const c = clientRef.current;
    if (!c?.connected) throw new Error('OBS non connecté');
    if (!cfgRef.current.input) throw new Error("Choisis d'abord la source du son");
    await c.playInput(cfgRef.current.input);
  }, []);

  // Reconnexion automatique à l'ouverture du site (si l'autorisation du navigateur est déjà accordée)
  useEffect(() => {
    if (!eligible || !cfgRef.current.auto) return undefined;
    let alive = true;
    (async () => {
      if (!(await mayAutoConnect(cfgRef.current.host))) {
        if (alive) setError('Clique sur « Se connecter » : ton navigateur doit d\'abord t\'autoriser à parler à OBS.');
        return;
      }
      if (!alive) return;
      wantRef.current = true;
      doConnect();
    })();
    return () => { alive = false; };
  }, [eligible, doConnect]);

  // Plus de droit (déconnexion du compte, groupe retiré) ou fermeture de la page : on coupe la connexion à OBS
  useEffect(() => () => {
    wantRef.current = false;
    stopRetry();
    const c = clientRef.current;
    clientRef.current = null;
    c?.close();
    setStatus('off');
  }, [eligible, stopRetry]);

  // Connecté : on écoute les ordres des admins et on se déclare « en ligne »
  useEffect(() => {
    if (status !== 'on' || !eligible) return undefined;
    const seen = new Set();
    const events = supabase.channel('obs:events')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'obs_events' }, (payload) => {
        const id = payload.new?.id;
        if (id !== undefined) { if (seen.has(id)) return; seen.add(id); }
        playLocal()
          .then(() => setLastEvent({ by: payload.new?.created_by, at: new Date() }))
          .catch((e) => setLastEvent({ by: payload.new?.created_by, at: new Date(), error: e.message }));
      })
      .subscribe();
    return () => { supabase.removeChannel(events); };
  }, [status, eligible, playLocal]);

  // Présence : « OBS connecté », et « prêt » seulement si une source de son est choisie
  useEffect(() => {
    if (status !== 'on' || !eligible) return undefined;
    return () => { untrackObsBridge().catch(() => {}); };
  }, [status, eligible]);
  useEffect(() => {
    if (status !== 'on' || !eligible) return;
    trackObsBridge({ username: user.username, ready: !!config.input, at: Date.now() }).catch(() => {});
  }, [status, eligible, user?.username, config.input]);

  const value = { eligible, config, saveConfig, status, error, inputs, lastEvent, connect, disconnect, refreshInputs, playLocal };
  return <ObsContext.Provider value={value}>{children}</ObsContext.Provider>;
}

export const useObs = () => useContext(ObsContext);

// Le navigateur d'un streamer est-il connecté à OBS en ce moment ? (pour les admins)
// state : 'offline' | 'partial' (connecté, son non choisi) | 'online' ; refresh() relit l'état, sans jamais afficher d'erreur
export function useObsOnline() {
  const [state, setState] = useState('offline');
  useEffect(() => watchObsOnline(setState), []);
  const refresh = useCallback(() => Promise.race([refreshObsPresence(), new Promise(r => setTimeout(r, 4000))]), []);
  return { state, online: state === 'online', refresh };
}
