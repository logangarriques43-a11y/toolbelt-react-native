/**
 * Hand a generated text file (e.g. a counts-only funnel CSV) to the user.
 * Phones open the share sheet; the browser build downloads the file.
 * Never use this for patient data.
 */

import { Share } from 'react-native';

export async function saveTextFile(fileName: string, content: string, _mimeType = 'text/csv'): Promise<void> {
  await Share.share({ title: fileName, message: content });
}
