import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsWide } from '@/hooks/useLayoutSize';
import { lockVault } from '@/stores/vaultStore';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IoniconsName) {
  return ({ color, size }: { color: string; size: number }) => (
    <Ionicons name={name} size={size} color={color} />
  );
}

export default function TabLayout() {
  const colors = useAppTheme();
  const { t } = useTranslation();
  // A wide browser window has the sidebar (AppFrame) instead
  const isWide = useIsWide();

  return (
    <Tabs
      tabBar={isWide ? () => null : undefined}
      // The vault locks again as soon as another tab is chosen
      screenListeners={({ route }) => ({
        focus: () => {
          if (route.name !== 'vault') lockVault();
        },
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          borderTopColor: colors.separator,
          backgroundColor: colors.surface,
        },
        // Browsers draw the label a little taller; make room for it.
        ...(Platform.OS === 'web' && { tabBarIconStyle: { height: 24 } }),
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="credits" options={{ title: t('tabs.credits'), tabBarIcon: tabIcon('wallet-outline') }} />
      <Tabs.Screen name="subscriptions" options={{ title: t('tabs.subscriptions'), tabBarIcon: tabIcon('repeat-outline') }} />
      <Tabs.Screen name="occasions" options={{ title: t('tabs.occasions'), tabBarIcon: tabIcon('heart-outline') }} />
      <Tabs.Screen name="vault" options={{ title: t('tabs.vault'), tabBarIcon: tabIcon('file-tray-full-outline') }} />
    </Tabs>
  );
}
