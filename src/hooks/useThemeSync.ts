import { useEffect } from 'react';
import { useResolvedTheme } from './useResolvedTheme';

export function useThemeSync(): Exclude<'dark' | 'light', never> {
  const resolvedTheme = useResolvedTheme();

  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedTheme === 'dark';
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  return resolvedTheme;
}
