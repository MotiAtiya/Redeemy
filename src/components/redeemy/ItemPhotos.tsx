import { useState } from 'react';
import type { DocumentImage } from '@/lib/imageUpload';
import { ImageCarousel } from './ImageCarousel';
import { PhotoViewer, type PhotoCaption } from './PhotoViewer';

interface Props {
  images: DocumentImage[] | undefined;
  /** Shown under the photo when it is open full screen. */
  caption?: PhotoCaption;
}

/** The photos of an item: a strip that opens full screen. */
export function ItemPhotos({ images = [], caption }: Props) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  if (images.length === 0) return null;
  return (
    <>
      <ImageCarousel images={images} onImagePress={setOpenAt} />
      <PhotoViewer images={images} openAt={openAt} onClose={() => setOpenAt(null)} caption={caption} />
    </>
  );
}
