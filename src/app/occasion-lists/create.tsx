import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { FormField } from '@/components/redeemy/FormField';
import { FieldLabel } from '@/components/redeemy/FormStep';
import { ListColorPicker } from '@/components/redeemy/ListColorPicker';
import { PrimaryButton } from '@/components/redeemy/PrimaryButton';
import { ScreenHeader } from '@/components/redeemy/ScreenHeader';
import { SettingsCard, SwitchRow } from '@/components/redeemy/SettingsList';
import { LIST_COLOR_KEYS } from '@/constants/listColors';
import { OCCASION_TYPE_ICONS } from '@/constants/occasionTypeIcons';
import { useAppTheme } from '@/hooks/useAppTheme';
import { exitScreen } from '@/lib/exitScreen';
import { createOccasionList, moveOccasionsToList } from '@/lib/firestoreOccasionLists';
import { formatDate } from '@/lib/formatDate';
import { daysUntilOccasion, getNextOccasionDate } from '@/lib/hebrewDate';
import { blockedOffline } from '@/lib/itemDialogs';
import { getOccasionTitle } from '@/lib/occasionTitle';
import { LIST_NAME_MAX, relativeWordIn } from '@/lib/occasionLists';
import { textStart } from '@/lib/textStart';
import { useAuthStore } from '@/stores/authStore';
import { useFamilyStore } from '@/stores/familyStore';
import { useOccasionListsStore } from '@/stores/occasionListsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { showToast } from '@/stores/toastStore';

/** Starts a shared list: its name and colour, which of one's own occasions go in, and the household. */
export default function CreateOccasionListScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useAppTheme();
  const user = useAuthStore((s) => s.currentUser);
  const family = useFamilyStore((s) => s.family);
  const dateFormat = useSettingsStore((s) => s.dateFormat);
  const occasions = useOccasionsStore((s) => s.occasions);

  // Only one's own occasions can be moved (the rules let only the owner move them)
  const eligible = useMemo(
    () => occasions
      .filter((o) => !o.listId && o.userId === user?.uid && !o.id.startsWith('temp-'))
      .sort((a, b) => daysUntilOccasion(a) - daysUntilOccasion(b)),
    [occasions, user?.uid],
  );
  const othersCount = occasions.filter((o) => !o.listId && o.userId !== user?.uid).length;
  const household = useMemo(
    () => (family?.memberList ?? []).filter((m) => m.userId !== user?.uid),
    [family, user?.uid],
  );

  const [name, setName] = useState('');
  // The first colour no list of the user's has yet
  const [color, setColor] = useState<string>(() => {
    const used = useOccasionListsStore.getState().lists.map((list) => list.color);
    return LIST_COLOR_KEYS.find((key) => !used.includes(key)) ?? LIST_COLOR_KEYS[0];
  });
  // All are in unless taken out, also those that arrive after the screen opened
  const [left, setLeft] = useState<Set<string>>(() => new Set());
  const selected = useMemo(() => eligible.filter((o) => !left.has(o.id)).map((o) => o.id), [eligible, left]);
  const [withHousehold, setWithHousehold] = useState(true);
  const [saving, setSaving] = useState(false);

  const allSelected = left.size === 0 || selected.length === eligible.length;
  const canSave = name.trim().length > 0 && !saving;

  function toggle(id: string) {
    setLeft((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCreate() {
    if (!user || !canSave || blockedOffline()) return;
    setSaving(true);
    let listId: string;
    try {
      listId = await createOccasionList({
        name: name.trim(),
        color,
        user,
        household: withHousehold
          ? household.map((m) => ({ userId: m.userId, displayName: m.displayName, photoURL: m.photoURL }))
          : [],
      });
    } catch (error) {
      console.error('Creating the list failed:', error);
      setSaving(false);
      Alert.alert(t('common.error'), t('occasionLists.create.failed'));
      return;
    }
    try {
      await moveOccasionsToList(selected, listId, user);
    } catch (error) {
      console.error('Moving occasions to the list failed:', error);
      Alert.alert(t('common.error'), t('occasionLists.create.moveFailed'));
    }
    showToast(t('toasts.listCreated'));
    router.replace(`/occasion-lists/${listId}`);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <ScreenHeader title={t('occasionLists.create.title')} onBack={() => exitScreen('/(tabs)/occasions')} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <FieldLabel first>{t('occasionLists.create.nameLabel')}</FieldLabel>
          <FormField
            value={name}
            onChangeText={setName}
            label={t('occasionLists.create.nameLabel')}
            placeholder={t('occasionLists.create.namePlaceholder')}
            maxLength={LIST_NAME_MAX}
            autoCapitalize="words"
            returnKeyType="done"
          />
          <Text style={[styles.note, { color: colors.textSecondary }]}>{t('occasionLists.create.nameNote')}</Text>
        </View>

        <View style={styles.section}>
          <FieldLabel first>{t('occasionLists.create.color')}</FieldLabel>
          <ListColorPicker value={color} onChange={setColor} />
        </View>

        <View style={styles.section}>
          <FieldLabel first>{t('occasionLists.create.events')}</FieldLabel>
          <Text style={[styles.note, { color: colors.textSecondary }]}>{t('occasionLists.create.eventsNote')}</Text>
          {eligible.length === 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>{t('occasionLists.create.noEvents')}</Text>
          ) : (
            <>
              <View style={styles.countRow}>
                <Text style={[styles.count, { color: colors.textPrimary }]}>
                  {t('occasionLists.create.selected', { count: selected.length })}
                </Text>
                <TouchableOpacity
                  style={styles.allButton}
                  onPress={() => setLeft(new Set(allSelected ? eligible.map((o) => o.id) : []))}
                  accessibilityRole="button"
                >
                  <Text style={[styles.allText, { color: colors.primary }]}>
                    {t(allSelected ? 'occasionLists.create.clearAll' : 'occasionLists.create.selectAll')}
                  </Text>
                </TouchableOpacity>
              </View>
              <SettingsCard style={styles.events}>
                {eligible.map((o, index) => {
                  const on = !left.has(o.id);
                  const relative = on && !!relativeWordIn(o.name);
                  const title = getOccasionTitle(o, t);
                  const date = formatDate(getNextOccasionDate(o), dateFormat);
                  return (
                    <TouchableOpacity
                      key={o.id}
                      style={[styles.event, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}
                      onPress={() => toggle(o.id)}
                      accessibilityRole="checkbox"
                      aria-checked={on}
                      accessibilityLabel={[title, date].join(', ')}
                    >
                      <Ionicons name={OCCASION_TYPE_ICONS[o.type]} size={20} color={colors.primary} />
                      <View style={styles.eventTexts}>
                        <Text style={[styles.eventTitle, { color: colors.textPrimary }]} numberOfLines={2}>{title}</Text>
                        <Text style={[styles.eventSub, { color: relative ? colors.urgencyAmber : colors.textSecondary }, relative && styles.bold]}>
                          {relative ? `${date} · ${t('occasionLists.create.relativeName')}` : date}
                        </Text>
                      </View>
                      <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.primary : colors.border} />
                    </TouchableOpacity>
                  );
                })}
              </SettingsCard>
            </>
          )}
          {othersCount > 0 && (
            <Text style={[styles.note, { color: colors.textSecondary }]}>{t('occasionLists.create.othersNote')}</Text>
          )}
        </View>

        {household.length > 0 && (
          <SettingsCard>
            <SwitchRow
              icon="home-outline"
              label={t('occasionLists.create.household', { names: household.map((m) => m.displayName).join(', ') })}
              subtitle={t('occasionLists.create.householdNote')}
              value={withHousehold}
              onValueChange={setWithHousehold}
            />
          </SettingsCard>
        )}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: colors.separator }]}>
        <PrimaryButton
          label={selected.length > 0
            ? t('occasionLists.create.buttonCount', { count: selected.length })
            : t('occasionLists.create.button')}
          onPress={handleCreate}
          disabled={!name.trim()}
          loading={saving}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 22, paddingBottom: 24 },
  section: { gap: 8 },
  note: { fontSize: 13, lineHeight: 19, ...textStart },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontSize: 15, fontWeight: '700' },
  allButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  allText: { fontSize: 14, fontWeight: '700' },
  events: { marginBottom: 0 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56 },
  eventTexts: { flex: 1, gap: 2, alignItems: 'flex-start' },
  eventTitle: { fontSize: 15, fontWeight: '500', ...textStart },
  eventSub: { fontSize: 13 },
  bold: { fontWeight: '700' },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1 },
});
