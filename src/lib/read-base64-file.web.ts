/**
 * Browser version of `read-base64-file.ts`: read the picked File through a
 * FileReader data URL and keep the base64 part.
 */

export function readPickedBase64File(asset: { uri: string; file?: unknown }): Promise<string> {
  const file = asset.file;
  if (!(file instanceof Blob)) return Promise.reject(new Error('Could not read the file.'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.onload = () => {
      const url = String(reader.result ?? '');
      const comma = url.indexOf(',');
      if (comma < 0) reject(new Error('Could not read the file.'));
      else resolve(url.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}
