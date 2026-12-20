import type { DocumentImage } from '@/lib/imageUpload';
import type { Rotation } from '@/lib/zoom';

/** The photos themselves, with every gesture of the viewer. One version per platform. */
export interface PhotoStageProps {
  images: DocumentImage[];
  index: number;
  onIndexChange: (index: number) => void;
  /** How the current photo is turned. Turning resets the zoom. */
  rotation: Rotation;
  /** A single tap. */
  onTap?: () => void;
  /** A swipe down on a photo that is not zoomed. */
  onDismiss: () => void;
  /** Tells whether the current photo is zoomed in (the strip of thumbnails steps aside). */
  onZoomChange?: (zoomed: boolean) => void;
}
