/**
 * Read a picked file (expo-document-picker asset) as base64, e.g. a protocol
 * PDF. Phones read the file URI; the browser build reads the picked File.
 */

import * as FileSystem from 'expo-file-system/legacy';

export function readPickedBase64File(asset: { uri: string; file?: unknown }): Promise<string> {
  return FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
}
