import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useCanDelete } from '@/hooks/useCanDelete';
import { confirmDelete, type ItemKind } from '@/lib/itemDialogs';
import { exitScreen, featureRoute } from '@/lib/exitScreen';
import type { DocumentImage } from '@/lib/imageUpload';
import type { Feature } from '@/stores/syncStore';
import { ActionModal } from './ActionModal';
import { DetailAddedFooter } from './DetailAddedFooter';
import { DetailFooter, EndedNote } from './DetailFooter';
import { DetailScreenHeader } from './DetailScreenHeader';
import { ItemPhotos } from './ItemPhotos';
import { MasterDetail, useMasterDetail } from './MasterDetail';
import type { PhotoCaption } from './PhotoViewer';
import { PrimaryButton } from './PrimaryButton';

interface Props {
  feature: Feature;
  kind: ItemKind;
  /** The header, when it differs from the kind's (a club is a kind of subscription). */
  title?: string;
  item: { id: string; userId: string; createdAt: unknown; familyId?: string | null; listId?: string; createdBy?: string; createdByName?: string };
  images?: DocumentImage[];
  /** What the photos are of, shown with them full screen. */
  photoCaption?: PhotoCaption;
  onEdit: () => void;
  /** Set when the item is in the history: says how it ended, and brings it back. */
  ended?: { note: string; onRestore: () => void; restoring?: boolean } | null;
  deletion: { message: string; removeFromStore: () => void; deleteFromServer: () => Promise<void> };
  /** The main action of an active item. */
  footer?: ReactNode;
  /** The hero card and the rows. */
  children: ReactNode;
}

/**
 * The frame of the five detail screens: header, menu, photos, content and footer.
 * On a desktop browser window the feature's list stays beside it (MasterDetail).
 */
export function DetailScreen({ feature, kind, title, item, images, photoCaption, onEdit, ended, deletion, footer, children }: Props) {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const canDelete = useCanDelete(item);
  const [menuOpen, setMenuOpen] = useState(false);
  const fallback = featureRoute[feature];
  const restoreLabel = ended ? t(`${kind}.action.restore`) : '';
  const besideList = useMasterDetail();

  const screen = (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <DetailScreenHeader
        title={title ?? t(`detail.titles.${kind}`)}
        onBack={() => exitScreen(fallback)}
        onMenu={() => setMenuOpen(true)}
      />
      <ScrollView style={styles.safe} contentContainerStyle={[styles.content, besideList && styles.paneContent]}>
        <ItemPhotos images={images} caption={photoCaption} />
        {children}
        <DetailAddedFooter item={item} canDelete={canDelete} />
      </ScrollView>

      {ended ? (
        <DetailFooter>
          <EndedNote text={ended.note} />
          <PrimaryButton label={restoreLabel} icon="refresh-outline" variant="outline" onPress={ended.onRestore} loading={ended.restoring} />
        </DetailFooter>
      ) : footer && <DetailFooter>{footer}</DetailFooter>}

      <ActionModal
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        actions={[
          // An item in the history can still be corrected. Where restoring is the form itself
          // (a new date is needed), one entry is enough.
          !ended || ended.onRestore !== onEdit
            ? { icon: 'create-outline', label: t(`${kind}.action.edit`), color: colors.textPrimary, onPress: onEdit }
            : null,
          ended ? { icon: 'refresh-outline', label: restoreLabel, color: colors.textPrimary, onPress: ended.onRestore } : null,
          canDelete
            ? {
                icon: 'trash-outline',
                label: t(`${kind}.action.delete`),
                color: colors.danger,
                onPress: () => confirmDelete({ kind, fallback, ...deletion }),
              }
            : null,
        ]}
      />
    </SafeAreaView>
  );

  return besideList ? <MasterDetail feature={feature} selectedId={item.id}>{screen}</MasterDetail> : screen;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  // Beside the list: a readable width, not the whole window
  paneContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 24 },
});
