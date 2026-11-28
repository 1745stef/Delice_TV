import { useAuth } from '../hooks/useAuth';
import { useTheme, cssUrl } from '../hooks/useTheme';

// Image d'arrière-plan du site (derrière toutes les pages), assombrie selon le réglage.
// Écran de connexion : son propre arrière-plan s'il existe, sinon celui du site.
export default function SiteBackground() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const url = user ? theme.images.bg : (theme.images.bgLogin || theme.images.bg);
  if (!url) return null;
  return (
    <div className="site-bg" style={{ backgroundImage: cssUrl(url) }} aria-hidden="true">
      <div className="site-bg-dim" style={{ opacity: theme.dim / 100 }} />
    </div>
  );
}
