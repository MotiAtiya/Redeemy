import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type NativeSyntheticEvent, type PressableStateCallbackType, type TextInputKeyPressEventData,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { searchEverything, type SearchHit } from '@/lib/globalSearch';
import { textStart } from '@/lib/textStart';
import { useCreditsStore } from '@/stores/creditsStore';
import { useDocumentsStore } from '@/stores/documentsStore';
import { useOccasionsStore } from '@/stores/occasionsStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionsStore } from '@/stores/subscriptionsStore';
import { useVaultOpen } from '@/stores/vaultStore';
import { useWarrantiesStore } from '@/stores/warrantiesStore';
import { SheetPanel } from './SheetPanel';

type IconName = ComponentProps<typeof Ionicons>['name'];
type PressState = PressableStateCallbackType & { hovered?: boolean };

export const FEATURE_ICONS: Record<SearchHit['feature'], IconName> = {
  credits: 'wallet-outline',
  subscriptions: 'repeat-outline',
  occasions: 'heart-outline',
  warranties: 'shield-checkmark-outline',
  documents: 'document-text-outline',
};

/** "⌘K" on a Mac, "Ctrl K" elsewhere. */
export function searchShortcutLabel(): string {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  return mac ? '⌘K' : 'Ctrl K';
}

/** Opens the search on ⌘K / Ctrl+K, anywhere in the app. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        open();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** One search over all five lists, on a wide browser window (⌘K). Arrows move, Enter opens. */
export function SearchDialog({ visible, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible && <SearchPanel onClose={onClose} />}
    </Modal>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const colors = useAppTheme();
  const { t, i18n: { language } } = useTranslation();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const input = useRef<TextInput>(null);

  const credits = useCreditsStore((s) => s.credits);
  const subscriptions = useSubscriptionsStore((s) => s.subscriptions);
  const warranties = useWarrantiesStore((s) => s.warranties);
  const documents = useDocumentsStore((s) => s.documents);
  const occasions = useOccasionsStore((s) => s.occasions);
  // A locked vault keeps its warranties and documents out of the search too
  const vaultLocked = useSettingsStore((s) => s.vaultLock) && !useVaultOpen((s) => s.open);
  const hits = useMemo(
    () => searchEverything(
      { credits, subscriptions, occasions, warranties: vaultLocked ? [] : warranties, documents: vaultLocked ? [] : documents },
      query, t, language,
    ),
    [credits, subscriptions, warranties, documents, occasions, vaultLocked, query, t, language],
  );

  useEffect(() => setHighlight(0), [query]);
  useEffect(() => {
    // The Modal mounts its content a moment after it opens.
    const timer = setTimeout(() => input.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, []);

  function openHit(hit: SearchHit | undefined) {
    if (!hit) return;
    onClose();
    router.push(hit.href as Href);
  }

  function onKeyPress(event: NativeSyntheticEvent<TextInputKeyPressEventData>) {
    const { key } = event.nativeEvent;
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return;
    event.preventDefault();
    if (hits.length === 0) return;
    setHighlight((h) => (h + (key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
  }

  return (
    <SheetPanel onClose={onClose} style={styles.panel}>
      <View style={[styles.field, { borderBottomColor: colors.separator }]}>
        <Ionicons name="search" size={20} color={colors.textSecondary} />
        <TextInput
          ref={input}
          value={query}
          onChangeText={setQuery}
          onKeyPress={onKeyPress}
          onSubmitEditing={() => openHit(hits[highlight])}
          placeholder={t('search.placeholder')}
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, { color: colors.textPrimary }]}
          accessibilityLabel={t('search.title')}
          autoCorrect={false}
          returnKeyType="go"
        />
        <Text style={[styles.esc, { color: colors.textTertiary, borderColor: colors.separator }]}>Esc</Text>
      </View>

      {hits.length > 0 ? (
        <ScrollView style={styles.results} keyboardShouldPersistTaps="handled">
          {hits.map((hit, index) => (
            <Pressable
              key={`${hit.feature}:${hit.id}`}
              onPress={() => openHit(hit)}
              onHoverIn={() => setHighlight(index)}
              role="option"
              aria-selected={index === highlight}
              style={({ pressed }: PressState) => [
                styles.row,
                (index === highlight || pressed) && { backgroundColor: colors.primarySurface },
              ]}
            >
              <View style={[styles.icon, { backgroundColor: colors.neutralSurface }]}>
                <Ionicons name={FEATURE_ICONS[hit.feature]} size={18} color={colors.primary} />
              </View>
              <View style={styles.text}>
                <Text style={[styles.title, { color: colors.textPrimary }, hit.past && { color: colors.textSecondary }]} numberOfLines={1}>
                  {hit.title}
                </Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                  {[t(`tabs.${hit.feature}`), hit.subtitle, hit.past ? t('search.past') : ''].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {index === highlight && <Ionicons name="return-down-back" size={16} color={colors.textTertiary} />}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Text style={[styles.message, { color: colors.textSecondary }]}>
          {query.trim() ? t('search.none', { query: query.trim() }) : t('search.hint')}
        </Text>
      )}
      {vaultLocked && (
        <View style={styles.locked}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.textSecondary} />
          <Text style={[styles.lockedText, { color: colors.textSecondary }]}>{t('search.vaultLocked')}</Text>
        </View>
      )}
    </SheetPanel>
  );
}

const styles = StyleSheet.create({
  panel: { paddingBottom: 8, overflow: 'hidden' },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, height: 60, borderBottomWidth: 1 },
  input: { flex: 1, fontSize: 17, height: '100%', ...textStart, outlineStyle: 'none' } as object,
  esc: { fontSize: 11, borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  results: { maxHeight: 420, paddingHorizontal: 8, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', ...textStart },
  subtitle: { fontSize: 13, marginTop: 1, ...textStart },
  locked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 8, paddingHorizontal: 20 },
  lockedText: { fontSize: 12 },
  message: { fontSize: 14, textAlign: 'center', paddingVertical: 28, paddingHorizontal: 20 },
});
