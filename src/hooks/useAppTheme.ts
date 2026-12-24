import { useSettingsStore } from '@/stores/settingsStore';
import { lightColors, darkColors, type AppColors } from '@/constants/colors';
import { useSystemScheme } from './useSystemScheme';

export function useIsDark(): boolean {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const systemScheme = useSystemScheme();
  return (themeMode === 'system' ? systemScheme : themeMode) === 'dark';
}

export function useAppTheme(): AppColors {
  return useIsDark() ? darkColors : lightColors;
}
