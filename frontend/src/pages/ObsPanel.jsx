import { useState } from 'react';
import { useObs } from '../hooks/useObs';
import ObsSoundButton from '../components/ObsSoundButton';

const STATUS = {
  on:         { cls: 'on',  text: '🟢 Connecté à OBS' },
  connecting: { cls: 'mid', text: '🟡 Connexion en cours…' },
  error:      { cls: 'bad', text: '🔴 Non connecté' },
  off:        { cls: 'off', text: '⚪ Non connecté' },
};

// Réglages OBS du streamer (onglet Twitch) : connexion, choix du son, boutons de test.
export default function ObsPanel() {
  const obs = useObs();
  const { config, status, error, inputs, lastEvent } = obs;
  const [host, setHost]         = useState(config.host);
  const [port, setPort]         = useState(String(config.port));
  const [password, setPassword] = useState(config.password);
  const [showPw, setShowPw]     = useState(false);

  const connected = status === 'on';
  const st = STATUS[status] || STATUS.off;

  const connect = () => {
    obs.saveConfig({ host: host.trim() || 'localhost', port: Number(port) || 4455, password });
    obs.connect();
  };
  const known = inputs.includes(config.input);

  return (
    <div className="obs-panel">
      <h3 className="obs-title">🎛️ Connexion à OBS</h3>
      <p className="muted small">
        Tes admins pourront déclencher un son dans TON OBS. Le son se choisit dans OBS : ici, tu indiques seulement laquelle
        de tes sources le joue.
      </p>

      <div className={`obs-status ${st.cls}`}>
        <strong>{st.text}</strong>
        {error && status !== 'on' && <span className="obs-status-detail">{error}</span>}
      </div>

      <div className="obs-form">
        <div className="field">
          <label>Adresse d'OBS</label>
          <input className="input" value={host} onChange={e => setHost(e.target.value)} disabled={connected} placeholder="localhost" />
        </div>
        <div className="field">
          <label>Port</label>
          <input className="input input-num" inputMode="numeric" value={port} onChange={e => setPort(e.target.value.replace(/\D/g, ''))} disabled={connected} />
        </div>
        <div className="field obs-pw">
          <label>Mot de passe d'OBS</label>
          <div className="row">
            <input className="input" type={showPw ? 'text' : 'password'} value={password} autoComplete="off"
              onChange={e => setPassword(e.target.value)} disabled={connected} />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPw(v => !v)}>{showPw ? 'Cacher' : 'Voir'}</button>
          </div>
        </div>
      </div>

      <div className="row wrap">
        {connected
          ? <button className="btn btn-ghost" onClick={obs.disconnect}>Se déconnecter</button>
          : <button className="btn btn-primary" onClick={connect} disabled={status === 'connecting'}>{status === 'connecting' ? '…' : 'Se connecter à OBS'}</button>}
      </div>
      <p className="hint">Le mot de passe reste dans ce navigateur : il n'est jamais envoyé au site ni au serveur. Ton navigateur peut te demander l'autorisation d'« accéder au réseau local » : accepte.</p>

      {connected && (
        <div className="obs-sound">
          <div className="field">
            <label>Source du son dans OBS</label>
            <div className="row">
              <select className="input" value={config.input} onChange={e => obs.saveConfig({ input: e.target.value })}>
                <option value="">— Choisir une source —</option>
                {!known && config.input && <option value={config.input}>{config.input} (introuvable dans OBS)</option>}
                {inputs.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <button type="button" className="btn btn-ghost btn-sm" onClick={obs.refreshInputs}>↻</button>
            </div>
            {inputs.length === 0 && (
              <span className="hint">Aucune « Source Média » trouvée dans OBS. Ajoute-en une avec ton fichier son (Sources → + → Source Média), puis clique ↻.</span>
            )}
          </div>

          <div className="obs-tests">
            <ObsSoundButton mode="local" label="🔊 Tester le son (dans mon OBS)" className="btn btn-primary btn-sm" />
            <ObsSoundButton mode="remote" label="📡 Tester le trajet complet (via le site)" />
          </div>
          <p className="hint">Le premier bouton parle directement à OBS. Le second fait comme un admin : il passe par le site, qui te renvoie l'ordre — si le son part, tout fonctionne.</p>
          {lastEvent && (
            <div className={`notice${lastEvent.error ? ' bad' : ''}`}>
              Dernier ordre reçu à {lastEvent.at.toLocaleTimeString()}{lastEvent.by ? ` (déclenché par ${lastEvent.by})` : ''} —{' '}
              {lastEvent.error ? `échec : ${lastEvent.error}` : 'son lancé ✓'}
            </div>
          )}
        </div>
      )}

      <div className="notice">
        <strong>Garde Delice_TV ouvert pendant ton live</strong> (n'importe quelle page du site, dans cet ordinateur) : c'est ton navigateur qui transmet les sons à OBS.
      </div>

      <details className="obs-help">
        <summary>Comment préparer OBS (une seule fois)</summary>
        <ol>
          <li>Dans OBS : <strong>Outils → Paramètres du serveur WebSocket</strong>.</li>
          <li>Coche <strong>Activer le serveur WebSocket</strong>, note le port (4455 par défaut) et définis un mot de passe.</li>
          <li>Ajoute ton son : <strong>Sources → + → Source Média</strong>, puis choisis ton fichier son. Place-la dans la scène que tu utilises en live.</li>
          <li>Ici : renseigne le mot de passe, clique <strong>Se connecter à OBS</strong>, choisis la source dans la liste, puis teste.</li>
        </ol>
        <p className="hint">Recommandé : Chrome ou Edge sur l'ordinateur qui fait tourner OBS. OBS 28 ou plus récent.</p>
      </details>
    </div>
  );
}
