import { useEffect, useState } from 'react';
import { Alert, I18nManager, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme, useIsDark } from '@/hooks/useAppTheme';
import { canDownloadImages, canShareImages, downloadImageToLibrary, prepareImage, shareImage } from '@/lib/imageDownload';
import type { DocumentImage } from '@/lib/imageUpload';
import { photoFileName } from '@/lib/photoFileName';
import { textStart } from '@/lib/textStart';
import type { Rotation } from '@/lib/zoom';
import { IconButton } from './IconButton';
import { PhotoStage } from './PhotoStage';
import { ScreenHeader } from './ScreenHeader';

/** What the photo is of, shown under it: at the till the amount and the code matter as much as the photo. */
export interface PhotoCaption {
  title: string;
  detail?: string;
  /** A voucher code, a policy number: large, with a copy button. */
  code?: string;
  /** The name a saved or shared photo gets, e.g. "זיכוי זארה ₪250" (made safe by photoFileName). */
  fileName: string;
}

interface Props {
  images: DocumentImage[];
  /** The photo to open on; null while the viewer is closed. */
  openAt: number | null;
  onClose: () => void;
  caption?: PhotoCaption;
}

const KEEP_AWAKE_TAG = 'photo-viewer';

/**
 * Full-screen photos, as a screen of the app: the usual header, the photo, and
 * under it what it is of. Pinch or double tap to zoom, drag to move, swipe to
 * the next photo, swipe down to close. The screen stays on while it is open, so
 * it does not go dark while the cashier scans.
 */
export function PhotoViewer({ images, openAt, onClose, caption }: Props) {
  const { t } = useTranslation();
  const colors = useAppTheme();
  const isDark = useIsDark();
  const { width } = useWindowDimensions();
  const isOpen = openAt !== null && images.length > 0;
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState<Rotation>(0);
  const [saving, setSaving] = useState<'share' | 'file' | null>(null);
  const [canShare] = useState(canShareImages);
  const [canDownload] = useState(canDownloadImages);
  const [copied, setCopied] = useState(false);
  const count = images.length;
  const isRTL = I18nManager.isRTL;
  const wide = Platform.OS === 'web' && width > 700;

  useEffect(() => {
    if (!isOpen) return;
    setIndex(Math.min(openAt, count - 1));
    setRotation(0);
    setCopied(false);
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined); // Not every browser can
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [isOpen]);

  function go(target: number) {
    if (target < 0 || target >= count || target === index) return;
    setIndex(target);
    setRotation(0);
  }

  // A keyboard on a computer: arrows between photos, Escape closes
  useEffect(() => {
    if (!isOpen || Platform.OS !== 'web') return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      const step = event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
      // The arrow towards the next photo: left in Hebrew, right in English
      if (step) setIndex((i) => Math.max(0, Math.min(count - 1, i + (isRTL ? step : -step))));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, count, isRTL]);

  // The photo on screen is fetched ahead, so the share sheet opens right after the tap
  const currentUrl = isOpen ? images[index]?.url : undefined;
  useEffect(() => {
    if (currentUrl && canShare) prepareImage(currentUrl);
  }, [currentUrl, canShare]);

  async function save(via: 'share' | 'file') {
    const url = images[index]?.url;
    if (!url || saving) return;
    setSaving(via);
    const filename = photoFileName(caption?.fileName ?? 'Redeemy', {
      number: index + 1,
      total: count,
      label: t('common.photoNumberShort', { number: index + 1 }),
    });
    const onError = () => Alert.alert(t('common.error'), t('image.saveError'));
    if (via === 'share') {
      await shareImage({ url, filename, onError, onTryAgain: () => Alert.alert(t('image.shareReadyTitle'), t('image.shareReady')) });
    } else {
      await downloadImageToLibrary({
        url,
        filename,
        onPermissionDenied: () => Alert.alert(t('common.error'), t('image.permissionDenied')),
        onSuccess: () => Alert.alert(t('image.savedTitle'), t('image.savedMessage')),
        onError,
      });
    }
    setSaving(null);
  }

  async function copyCode() {
    if (!caption?.code) return;
    try {
      await Clipboard.setStringAsync(caption.code);
    } catch {
      return; // The browser refused; the code can still be selected by hand
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const arrow = (target: number, icon: 'chevron-back' | 'chevron-forward', side: 'left' | 'right', label: string) =>
    target >= 0 && target < count && (
      <IconButton
        icon={icon}
        label={label}
        size={26}
        color={colors.textPrimary}
        onPress={() => go(target)}
        style={[styles.arrow, { [side]: 16, backgroundColor: colors.surface, borderColor: colors.separator }]}
      />
    );

  return (
    <Modal visible={isOpen} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <ScreenHeader
          title={count > 1 ? t('common.photoNumber', { number: index + 1, total: count }) : t('common.photo')}
          onBack={onClose}
          actions={
            <>
              <IconButton
                icon="refresh-outline"
                label={t('common.rotatePhoto')}
                size={22}
                color={colors.textSecondary}
                onPress={() => setRotation((turn) => ((turn + 90) % 360) as Rotation)}
              />
              {canShare && (
                <IconButton
                  icon="share-outline"
                  label={t('common.sharePhoto')}
                  size={22}
                  color={colors.textSecondary}
                  onPress={() => save('share')}
                  loading={saving === 'share'}
                />
              )}
              {canDownload && (
                <IconButton
                  icon="arrow-down-circle-outline"
                  label={t(Platform.OS === 'web' ? 'common.downloadPhoto' : 'common.savePhoto')}
                  size={22}
                  color={colors.textSecondary}
                  onPress={() => save('file')}
                  loading={saving === 'file'}
                />
              )}
            </>
          }
        />

        {/* The photo sits on a slightly darker area, so a white receipt has an edge */}
        <View style={[styles.stage, { backgroundColor: isDark ? colors.surface : colors.neutralSurface }]}>
          {isOpen && (
            <PhotoStage images={images} index={index} onIndexChange={go} rotation={rotation} onDismiss={onClose} />
          )}
          {wide && count > 1 && (
            <>
              {arrow(index - 1, isRTL ? 'chevron-forward' : 'chevron-back', isRTL ? 'right' : 'left', t('photoViewer.previous'))}
              {arrow(index + 1, isRTL ? 'chevron-back' : 'chevron-forward', isRTL ? 'left' : 'right', t('photoViewer.next'))}
            </>
          )}
        </View>

        <View style={styles.bottom}>
          {count > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
              {images.map((image, i) => (
                <Pressable
                  key={image.url}
                  onPress={() => go(i)}
                  style={[styles.thumb, { borderColor: i === index ? colors.primary : 'transparent' }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.photoNumber', { number: i + 1, total: count })}
                  aria-current={i === index}
                >
                  <Image
                    source={{ uri: image.thumbnailUrl || image.url }}
                    style={[styles.thumbImage, i !== index && styles.thumbOther]}
                    contentFit="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}
          {caption ? (
            <View style={[styles.caption, { backgroundColor: colors.surface, borderColor: isDark ? colors.separator : 'transparent' }]}>
              <Text style={[styles.captionTitle, { color: colors.textPrimary }]} numberOfLines={1}>{caption.title}</Text>
              {!!caption.detail && <Text style={[styles.captionDetail, { color: colors.textSecondary }]}>{caption.detail}</Text>}
              {!!caption.code && (
                <Pressable
                  onPress={copyCode}
                  style={[styles.code, { backgroundColor: colors.primarySurface }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${caption.code}, ${t('common.copy')}`}
                >
                  <Text style={[styles.codeText, { color: colors.textPrimary }]} numberOfLines={3} selectable>
                    {caption.code}
                  </Text>
                  <View style={styles.copy}>
                    <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color={colors.primary} />
                    <Text style={[styles.copyText, { color: colors.primary }]}>{copied ? t('common.copied') : t('common.copy')}</Text>
                  </View>
                </Pressable>
              )}
            </View>
          ) : (
            <Text style={[styles.hint, { color: colors.textTertiary }]}>{t('photoViewer.hint')}</Text>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stage: { flex: 1, overflow: 'hidden' },
  arrow: { position: 'absolute', top: '50%', marginTop: -22, margin: 0, borderRadius: 22, borderWidth: 1 },
  bottom: { gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  thumbs: { gap: 8, paddingHorizontal: 2, flexGrow: 1, justifyContent: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', borderWidth: 2, padding: 2 },
  thumbImage: { flex: 1, borderRadius: 8 },
  thumbOther: { opacity: 0.55 },
  caption: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 4 },
  captionTitle: { fontSize: 17, fontWeight: '700', ...textStart },
  captionDetail: { fontSize: 15, ...textStart },
  code: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12 },
  codeText: { flex: 1, fontSize: 20, fontWeight: '700', letterSpacing: 0.5, ...textStart },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  copyText: { fontSize: 14, fontWeight: '600' },
  hint: { fontSize: 13, textAlign: 'center' },
});
