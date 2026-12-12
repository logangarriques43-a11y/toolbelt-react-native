/**
 * Browser version of `save-patient-export.ts`: download the export as a JSON
 * file (a Blob URL, freed right after). Nothing is kept in the app or in
 * browser storage; the file goes where the user saves it.
 */

import { saveTextFile } from '@/lib/save-text-file';

export const PATIENT_EXPORT_SUPPORTED = true;

export async function savePatientExport(fileName: string, data: unknown): Promise<void> {
  await saveTextFile(fileName, JSON.stringify(data, null, 2), 'application/json');
}
