/**
 * Saving a picture the server drew (a JPEG data URL). Android's own folder
 * picker does it, so the app needs no photo permission. React Native's share
 * sheet only takes text on Android, so there's no picture sharing here: people
 * save it, then share it from Photos. Browser twin: `save-picture.web.ts`.
 */

import { StorageAccessFramework as Folders } from 'expo-file-system/legacy';

import { jpegBase64 } from '@/lib/marketing-ads';

export const canSharePicture = (): boolean => false;

/** Saves it in the folder they pick. False when they close the picker. */
export async function savePicture(dataUrl: string, name: string): Promise<boolean> {
  const data = jpegBase64(dataUrl);
  if (!data) throw new Error('That picture didn’t load properly. Close it and try again.');
  const folder = await Folders.requestDirectoryPermissionsAsync(Folders.getUriForDirectoryInRoot('Pictures'));
  if (!folder.granted) return false;
  const file = await Folders.createFileAsync(folder.directoryUri, name, 'image/jpeg');
  await Folders.writeAsStringAsync(file, data, { encoding: 'base64' });
  return true;
}

export async function sharePicture(_dataUrl: string, _name: string): Promise<void> {
  throw new Error('Save the picture first, then share it from Photos.');
}
