import { useCallback, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { soilDb } from '@/db/soilDb';
import type { ThemeMode } from '@/types/soil';

function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'dark' ? '#0C0D0C' : '#F8F8F6');
  }
}

export function useTheme() {
  const settings = useLiveQuery(() => soilDb.settings.get('default'), [], undefined);
  const theme: ThemeMode = settings?.theme ?? 'light';

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback(async (nextTheme: ThemeMode) => {
    applyThemeToDocument(nextTheme);
    const current = await soilDb.settings.get('default');
    if (current) {
      await soilDb.settings.update('default', { theme: nextTheme });
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    await setTheme(next);
  }, [theme, setTheme]);

  return { theme, setTheme, toggleTheme };
}
