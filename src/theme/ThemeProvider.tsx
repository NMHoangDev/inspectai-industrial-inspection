import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DARK_COLORS,
  DESIGN_TOKENS,
  getShadows,
  LIGHT_COLORS,
  type ShadowTokens,
  type ThemeColors,
  type ThemeMode,
} from './tokens';

const THEME_STORAGE_KEY = 'inspectai.theme.mode.v1';

export interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemeColors;
  shadows: ShadowTokens;
  tokens: typeof DESIGN_TOKENS;
  hydrated: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

async function readStoredThemeMode(): Promise<ThemeMode | null> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') {
      return null;
    }
    try {
      const value = window.localStorage?.getItem(THEME_STORAGE_KEY);
      if (value === 'light' || value === 'dark') {
        return value;
      }
    } catch {
      // Fallback to AsyncStorage below
    }
  }

  try {
    const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // Storage unavailable (private mode / SSR)
  }

  return null;
}

async function writeStoredThemeMode(mode: ThemeMode): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota / sandbox restrictions
    }
  }

  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore AsyncStorage write failures
  }
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
}

export function ThemeProvider({
  children,
  initialMode = 'light',
}: ThemeProviderProps): React.JSX.Element {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);
  const [hydrated, setHydrated] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    void readStoredThemeMode().then((saved) => {
      if (!active) return;
      if (saved) {
        setModeState(saved);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep web document root background synchronized to avoid white/dark edge flashes
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return;
    }
    const palette = mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
    document.documentElement.style.backgroundColor = palette.background;
    document.documentElement.style.colorScheme = mode;
    if (mode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [mode]);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    void writeStoredThemeMode(nextMode);
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      void writeStoredThemeMode(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const colors = mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
    const shadows = getShadows(mode);
    return {
      mode,
      isDark: mode === 'dark',
      colors,
      shadows,
      tokens: DESIGN_TOKENS,
      hydrated,
      setMode,
      toggleTheme,
    };
  }, [mode, hydrated, setMode, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * Access the active InspectAI Zinc Light/Dark theme tokens and controls.
 * Falls back safely to Light Mode tokens if called outside a provider during isolated previews.
 */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx) {
    return ctx;
  }
  return {
    mode: 'light',
    isDark: false,
    colors: LIGHT_COLORS,
    shadows: getShadows('light'),
    tokens: DESIGN_TOKENS,
    hydrated: false,
    setMode: () => undefined,
    toggleTheme: () => undefined,
  };
}
