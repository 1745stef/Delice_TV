import ObsPanel from './ObsPanel';

// Onglet Twitch (droit « Twitch ») : connexion à OBS pour le son déclenché par les admins.
// Aucun passage par les paramètres.
export default function TwitchPage() {
  return (
    <div className="panel wide">
      <h2 className="panel-title">📺 Twitch</h2>
      <ObsPanel />
    </div>
  );
}
