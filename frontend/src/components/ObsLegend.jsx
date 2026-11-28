import { useState } from 'react';
import { useObsOnline } from '../hooks/useObs';
import { useTheme } from '../hooks/useTheme';
import ObsSoundButton, { OBS_STATE_LABEL } from './ObsSoundButton';

// « Légende » OBS de la vue admin du Bingo (à gauche) :
//   • un voyant d'état de la connexion du streamer, rafraîchissable à la demande — jamais de message d'erreur ;
//   • le bouton qui déclenche le son, avec l'image personnalisée réglée dans Gestion → Aspect visuel.
export default function ObsLegend() {
  const { theme } = useTheme();
  const { state, refresh } = useObsOnline();
  const [spin, setSpin] = useState(false);

  const reload = async () => {
    setSpin(true);
    await refresh();
    setTimeout(() => setSpin(false), 600);
  };

  return (
    <div className="legend-box">
      <div className="legend-title">Légende · OBS</div>
      <div className="legend-row">
        <span className={`legend-dot ${state}`} aria-hidden="true" />
        <span className="legend-label">{OBS_STATE_LABEL[state]}</span>
        <button className={`legend-refresh${spin ? ' spin' : ''}`} onClick={reload}
          title="Rafraîchir l'état de la connexion" aria-label="Rafraîchir l'état de la connexion">↻</button>
      </div>
      <ObsSoundButton mode="remote" variant="tile" quiet image={theme.images.obsButton} label="Son OBS" />
    </div>
  );
}
