/**
 * ThemeContext.jsx
 * Contexto global de tema ('light' | 'dark') para UnefaPlace.
 * Persiste la preferencia en localStorage ('unefaplace-theme'),
 * respeta prefers-color-scheme si no hay preferencia guardada
 * y sincroniza la clase `dark` en document.documentElement y theme-color.
 */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'unefaplace-theme';
const DARK_THEME_COLOR = '#0A0A0A';
const LIGHT_THEME_COLOR = '#ffffff';

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignorar errores de acceso a storage
  }
  return 'light';
}

const ThemeContext = createContext({
  theme: 'light',
  isDark: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark';

    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const metaTheme =
      document.getElementById('theme-color-meta') ||
      document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
    }

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignorar errores de escritura en storage
    }
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    if (nextTheme === 'light' || nextTheme === 'dark') {
      setThemeState(nextTheme);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

/** Hook para leer y alternar el tema global */
export function useTheme() {
  return useContext(ThemeContext);
}
