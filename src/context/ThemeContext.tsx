import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Appearance, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { AppTheme, DarkTheme, LightTheme } from '../components/Theme';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: AppTheme;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  setThemePreference: (preference: ThemePreference) => Promise<void>;
}

const THEME_STORAGE_KEY = '@theme_preference_v1';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] =
    useState<ThemePreference>('system');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!mounted) return;
        if (stored === 'system' || stored === 'light' || stored === 'dark') {
          setThemePreferenceState(stored);
          if (typeof Appearance.setColorScheme === 'function') {
            Appearance.setColorScheme(stored === 'system' ? 'unspecified' : stored);
          }
        }
      })
      .catch((error) => {
        console.error('Failed to load theme preference:', error);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setThemePreference = useCallback(async (preference: ThemePreference) => {
    setThemePreferenceState(preference);
    if (typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
    }
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch (error) {
      console.error('Failed to save theme preference:', error);
    }
  }, []);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (themePreference === 'system') {
      return systemColorScheme === 'light' ? 'light' : 'dark';
    }
    return themePreference;
  }, [themePreference, systemColorScheme]);

  const isDark = resolvedTheme === 'dark';
  const theme = isDark ? DarkTheme : LightTheme;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {
      /* Ignore on unsupported platforms */
    });
  }, [theme.colors.background]);

  const value = useMemo(
    () => ({
      theme,
      themePreference,
      resolvedTheme,
      isDark,
      setThemePreference,
    }),
    [theme, themePreference, resolvedTheme, isDark, setThemePreference],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
