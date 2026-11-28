import { useTheme } from '../hooks/useTheme';

// Le logo du site (image réglée dans Gestion → Aspect visuel), ou le 🔮 par défaut.
export default function Logo({ size = 28 }) {
  const { theme } = useTheme();
  return theme.images.logo
    ? <img className="brand-logo" src={theme.images.logo} alt="" style={{ height: size }} />
    : <span className="brand-gem" style={{ fontSize: size }}>🔮</span>;
}
