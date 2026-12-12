/**
 * Hand a single-patient export (a HIPAA access request) to the user.
 *
 * Phones: not offered. A share sheet would pass the patient's whole record to
 * whatever app is picked; exports are made from the web console instead.
 * The browser build downloads the file (`save-patient-export.web.ts`).
 */

export const PATIENT_EXPORT_SUPPORTED = false;

export async function savePatientExport(_fileName: string, _data: unknown): Promise<void> {
  throw new Error('Export patient records from the ToolBelt web console on a computer.');
}
