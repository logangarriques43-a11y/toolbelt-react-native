/** Browser twin of `save-picture.ts`: a download, or the system share sheet where it takes files (mostly phones). */

import { downloadBlob } from '@/components/web/download-blob';
import { jpegBase64 } from '@/lib/marketing-ads';

// Decoded here, not with fetch(): the site's security policy blocks fetching data: links,
// and the share sheet must open in the same tap.
function toFile(dataUrl: string, name: string): File {
  const data = jpegBase64(dataUrl);
  if (!data) throw new Error('That picture didn’t load properly. Close it and try again.');
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new File([bytes], `${name}.jpg`, { type: 'image/jpeg' });
}

export function canSharePicture(): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([], 'picture.jpg', { type: 'image/jpeg' })] });
}

export async function savePicture(dataUrl: string, name: string): Promise<boolean> {
  const file = toFile(dataUrl, name);
  downloadBlob(file, file.name);
  return true;
}

export async function sharePicture(dataUrl: string, name: string): Promise<void> {
  try {
    await navigator.share({ files: [toFile(dataUrl, name)] });
  } catch (err) {
    // They closed the share sheet.
    if ((err as DOMException)?.name !== 'AbortError') throw err;
  }
}
