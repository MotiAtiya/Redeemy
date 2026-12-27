import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useLayoutSize } from '@/hooks/useLayoutSize';
import type { Feature } from '@/stores/syncStore';
import { ListPaneContext, type ListPane } from './ListPane';
import { CreditsList } from './lists/CreditsList';
import { OccasionsList } from './lists/OccasionsList';
import { SubscriptionsList } from './lists/SubscriptionsList';
import { DocumentsList } from './vault/DocumentsList';
import { WarrantiesList } from './vault/WarrantiesList';

const ICONS = {
  credits: 'wallet-outline',
  subscriptions: 'repeat-outline',
  occasions: 'heart-outline',
  warranties: 'shield-checkmark-outline',
  documents: 'document-text-outline',
} as const;

/** The list and the open item side by side: only on a desktop browser window. */
export function useMasterDetail(): boolean {
  return useLayoutSize() === 'desktop';
}

function FeatureList({ feature }: { feature: Feature }) {
  const { t } = useTranslation();
  switch (feature) {
    case 'credits': return <CreditsList />;
    case 'subscriptions': return <SubscriptionsList />;
    case 'occasions': return <OccasionsList />;
    case 'warranties': return <WarrantiesList title={t('tabs.warranties')} />;
    case 'documents': return <DocumentsList title={t('tabs.documents')} />;
  }
}

interface Props {
  feature: Feature;
  /** The item open beside the list; none on the tab itself. */
  selectedId?: string | null;
  /** The item's screen. Without it the pane asks to pick one. */
  children?: ReactNode;
}

/**
 * A feature's list with the open item beside it. The tab draws it with nothing
 * open, and each item's screen draws it around itself (DetailScreen), so an item
 * still has its own address, its own back, and opens the same from home or a
 * reminder. Another item from the list takes the open one's place in the history.
 */
export function MasterDetail({ feature, selectedId = null, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();

  const pane = useMemo<ListPane>(() => ({
    pane: true,
    selectedId,
    open: (href: Href) => {
      if (selectedId && String(href).endsWith(`/${selectedId}`)) return;
      if (selectedId) router.replace(href);
      else router.push(href);
    },
  }), [selectedId]);

  return (
    <View style={[styles.row, { backgroundColor: colors.background }]}>
      <View style={[styles.list, { borderEndColor: colors.separator }]}>
        <ListPaneContext.Provider value={pane}>
          <FeatureList feature={feature} />
        </ListPaneContext.Provider>
      </View>
      <View style={styles.detail}>
        {children ?? (
          <View style={styles.nothing}>
            <View style={[styles.nothingIcon, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name={ICONS[feature]} size={30} color={colors.primary} />
            </View>
            <Text style={[styles.nothingTitle, { color: colors.textPrimary }]}>{t(`masterDetail.pick.${feature}`)}</Text>
            <Text style={[styles.nothingBody, { color: colors.textSecondary }]}>{t('masterDetail.pickBody')}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  list: { width: 420, borderEndWidth: 1 },
  detail: { flex: 1, minWidth: 0 },
  nothing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  nothingIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  nothingTitle: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  nothingBody: { fontSize: 14, textAlign: 'center' },
});
