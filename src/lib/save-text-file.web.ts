/**
 * Browser version of `save-text-file.ts`: download the text as a file.
 * Never use this for patient data, except through save-patient-export.web.ts
 * (an explicit single-patient export the user asked for).
 */

export async function saveTextFile(fileName: string, content: string, mimeType = 'text/csv'): Promise<void> {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }));
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    // Give the browser a moment to start the download before freeing it.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
