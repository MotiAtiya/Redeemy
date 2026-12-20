import {
  View,
  ScrollView,
  StyleSheet,
  Modal,
  useWindowDimensions,
  StatusBar,
} from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';
import type { DocumentImage } from '@/lib/imageUpload';

interface Props {
  visible: boolean;
  image: DocumentImage | null;
  downloading?: boolean;
  onClose: () => void;
  onDownload: () => void;
}

const styles = StyleSheet.create({
  modal: { flex: 1, backgroundColor: '#000000', direction: 'ltr' },
  closeBtn: {
    position: 'absolute',
    top: 56,
    right: 16,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 22,
    margin: 0,
  },
  downloadBtn: {
    position: 'absolute',
    top: 56,
    left: 16,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 22,
    margin: 0,
  },
  scrollContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export function FullscreenImageViewer({
  visible,
  image,
  downloading = false,
  onClose,
  onDownload,
}: Props) {
  const { width, height } = useWindowDimensions();
  const { t } = useTranslation();

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      aria-label={t('common.photo')}
    >
      <View style={styles.modal}>
        <StatusBar hidden />
        <ScrollView
          style={{ width, height }}
          contentContainerStyle={styles.scrollContent}
          maximumZoomScale={5}
          minimumZoomScale={1}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          centerContent
          bouncesZoom
        >
          {image && (
            <Image
              source={{ uri: image.url }}
              style={{ width, height }}
              contentFit="contain"
              transition={200}
              accessibilityLabel={t('common.photo')}
            />
          )}
        </ScrollView>
        <IconButton icon="close" label={t('common.close')} size={22} color="#FFFFFF" onPress={onClose} style={styles.closeBtn} />
        <IconButton
          icon="download-outline"
          label={t('common.savePhoto')}
          size={22}
          color="#FFFFFF"
          onPress={onDownload}
          loading={downloading}
          style={styles.downloadBtn}
        />
      </View>
    </Modal>
  );
}
