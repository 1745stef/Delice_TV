import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { themeApi } from '../lib/api';

// Aspect visuel du site (réglé dans Gestion → Aspect visuel) : nom, icône, logo, arrière-plans, image du bouton OBS.
// La dernière version est gardée dans ce navigateur pour éviter un « flash » au chargement.
const STORE = 'delice_theme';
const SVG_FAVICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔮</text></svg>";
const DEFAULT_FAVICON = `data:image/svg+xml,${encodeURIComponent(SVG_FAVICON)}`;

export const DEFAULT_THEME = {
  name: 'Delice_TV',
  dim: 45,
  images: { favicon: null, logo: null, bg: null, bgLogin: null, obsButton: null },
};

const normalize = (t) => ({ ...DEFAULT_THEME, ...(t || {}), images: { ...DEFAULT_THEME.images, ...(t?.images || {}) } });
const read = () => { try { return normalize(JSON.parse(localStorage.getItem(STORE))); } catch { return DEFAULT_THEME; } };

function setFavicon(url) {
  let link = document.querySelector("link[rel~='icon']");
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
  link.removeAttribute('type');
  link.href = url || DEFAULT_FAVICON;
}

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(read);

  const setTheme = useCallback((t) => {
    const full = normalize(t);
    setThemeState(full);
    try { localStorage.setItem(STORE, JSON.stringify(full)); } catch { /* stockage indisponible */ }
  }, []);

  // Remplace seulement les images (après un envoi / retrait dans Gestion)
  const patchImages = useCallback((images) => {
    setThemeState(prev => {
      const full = normalize({ ...prev, images });
      try { localStorage.setItem(STORE, JSON.stringify(full)); } catch { /* stockage indisponible */ }
      return full;
    });
  }, []);

  useEffect(() => { themeApi.get().then(setTheme).catch(() => { /* on garde la version en mémoire */ }); }, [setTheme]);
  useEffect(() => { document.title = theme.name; setFavicon(theme.images.favicon); }, [theme.name, theme.images.favicon]);

  return <ThemeContext.Provider value={{ theme, setTheme, patchImages }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export const cssUrl = (u) => `url("${String(u).replace(/"/g, '%22')}")`;
