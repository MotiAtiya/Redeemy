import * as ImagePicker from 'expo-image-picker';
import type { PickedImage } from './photoPicker';

export type { PickedImage };

/**
 * Longest side kept after picking. Uploads are 1024px wide, so this loses
 * nothing, while iPhone Safari fails to draw full 48MP photos on a canvas.
 */
const MAX_SIDE = 2048;

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The browser cannot read this image'));
    image.src = uri;
  });
}

/** Re-encodes the photo as an upright JPEG (drawing applies the EXIF rotation). */
async function prepare(uri: string): Promise<PickedImage> {
  try {
    const image = await loadImage(uri);
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    // JPEG has no transparency; without this, transparent PNGs turn black.
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
    if (!blob) throw new Error('Could not encode the image');
    return { localUri: URL.createObjectURL(blob), width, height };
  } finally {
    URL.revokeObjectURL(uri);
  }
}

// Browsers ask for camera / photo access themselves. Do not await anything
// before launching: the file dialog opens only directly from a tap.

export async function openCamera(): Promise<PickedImage | null> {
  const result = await ImagePicker.launchCameraAsync({
    ...OPTIONS,
    cameraType: ImagePicker.CameraType.back,
  });
  return result.canceled ? null : prepare(result.assets[0].uri);
}

export async function openGallery(): Promise<PickedImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync(OPTIONS);
  return result.canceled ? null : prepare(result.assets[0].uri);
}

/** A photo dragged onto the form or pasted, prepared like a picked one. */
export function imageFromFile(file: File): Promise<PickedImage> {
  return prepare(URL.createObjectURL(file));
}
