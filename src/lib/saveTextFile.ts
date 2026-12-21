import { Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Hands a text file to the user. On iPhone the share sheet gets the file itself
 * ("Save to Files", mail, WhatsApp). Android's share sheet takes only text, so
 * there the content goes as it is. `mimeType` is for the browser's download.
 */
export async function saveTextFile(name: string, content: string, mimeType: string): Promise<void> {
  if (Platform.OS === 'ios' && FileSystem.cacheDirectory) {
    const uri = FileSystem.cacheDirectory + name;
    await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
    await Share.share({ url: uri, title: name });
    return;
  }
  await Share.share({ message: content, title: name });
}
