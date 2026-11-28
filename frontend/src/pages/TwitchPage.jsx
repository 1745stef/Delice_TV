import ObsPanel from './ObsPanel';

// Onglet Twitch (droit « Twitch ») : connexion à OBS pour le son déclenché par les admins.
// Aucun passage par les paramètres. La liaison du compte Twitch viendra ici.
export default function TwitchPage() {
  return (
    <div className="panel wide">
      <h2 className="panel-title">📺 Twitch</h2>
      <ObsPanel />
      <div className="obs-panel">
        <h3 className="obs-title">🟣 Compte Twitch</h3>
        <p className="muted small">Bientôt : lier ton compte Twitch.</p>
      </div>
    </div>
  );
}
