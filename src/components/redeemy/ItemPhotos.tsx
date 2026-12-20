import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { downloadImageToLibrary } from '@/lib/imageDownload';
import type { DocumentImage } from '@/lib/imageUpload';
import { FullscreenImageViewer } from './FullscreenImageViewer';
import { ImageCarousel } from './ImageCarousel';

interface Props {
  images: DocumentImage[] | undefined;
  /** Start of the file name when a photo is saved. */
  filenamePrefix: string;
}

/** The photos of an item: a strip that opens full screen, where a photo can be saved. */
export function ItemPhotos({ images = [], filenamePrefix }: Props) {
  const { t } = useTranslation();
  const [openIndex, setOpenIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  if (images.length === 0) return null;

  async function download() {
    const url = images[openIndex]?.url;
    if (!url) return;
    setDownloading(true);
    await downloadImageToLibrary({
      url,
      filenamePrefix,
      onPermissionDenied: () => Alert.alert(t('common.error'), t('image.permissionDenied')),
      onSuccess: () => Alert.alert(t('image.savedTitle'), t('image.savedMessage')),
      onError: (error) => {
        console.error('Download error:', error);
        Alert.alert(t('common.error'), t('image.saveError'));
      },
    });
    setDownloading(false);
  }

  return (
    <>
      <ImageCarousel images={images} onImagePress={(index) => { setOpenIndex(index); setIsOpen(true); }} />
      <FullscreenImageViewer
        visible={isOpen}
        image={images[openIndex] ?? null}
        downloading={downloading}
        onClose={() => setIsOpen(false)}
        onDownload={download}
      />
    </>
  );
}
