import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListDot } from '@/components/redeemy/ListColorPicker';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { RowSeparator, SettingsCard, SettingsRow } from '@/components/redeemy/SettingsList';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { textStart } from '@/lib/textStart';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';

/** The shared occasion lists the user is in, and a way to start one. */
export default function OccasionListsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const lists = useOccasionListsStore((s) => s.lists);
  const occasions = useOccasionsStore((s) => s.occasions);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader title={t('occasionLists.title')} onBack={() => exitScreen('/(tabs)/occasions')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          {lists.length > 0 ? t('occasionLists.subtitle') : t('occasionLists.empty')}
        </Text>
        <SettingsCard>
          {lists.map((list, index) => (
            <View key={list.id}>
              {index > 0 && <RowSeparator />}
              <SettingsRow
                icon={<ListDot color={list.color} size={14} />}
                label={list.name}
                subtitle={[
                  t('occasionLists.eventCount', { count: occasions.filter((o) => o.listId === list.id).length }),
                  t('occasionLists.memberCount', { count: list.memberIds.length }),
                ].join(' · ')}
                onPress={() => router.push(`/occasion-lists/${list.id}`)}
              />
            </View>
          ))}
          {lists.length > 0 && <RowSeparator />}
          <SettingsRow
            icon="add-circle-outline"
            label={t('occasionLists.createRow')}
            onPress={() => router.push('/occasion-lists/create')}
          />
        </SettingsCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  intro: { fontSize: 15, lineHeight: 22, ...textStart },
});
