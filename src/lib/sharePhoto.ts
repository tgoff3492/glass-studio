import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import { photoUri } from './photoUri';

// iPhone, iPad and Android: opens the share sheet with the photo, so she can text it to
// family, post it or save it. The web preview uses sharePhoto.web.ts.

export const canSharePhotos = true;

export async function sharePhoto(ref: string, message: string): Promise<void> {
  const url = photoUri(ref);
  // iOS's own sheet takes the words with the picture; Android's needs expo-sharing for a file.
  if (Platform.OS === 'ios') await Share.share({ url, message });
  else await Sharing.shareAsync(url, { mimeType: 'image/jpeg', dialogTitle: message });
}
