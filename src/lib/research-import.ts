/**
 * Research import: types for the backend contract and the pure rules the
 * import screens use (file size check, mapping payload, summary wording).
 * Backend: routes/researchRoutes.js + services/research/importService.js in
 * the ToolBelt repo (health cell).
 *
 * No runtime imports, so Node's test runner loads it directly
 * (src/lib/__tests__/research-import.test.mjs).
 *
 * PATIENT DATA: values here (samples, identities) are patient data. Keep
 * them in component memory only; never persist them (AGENTS.md).
 */

export type SourceKind = 'jotform_csv' | 'emr_csv' | 'spreadsheet_csv';

export const SOURCE_KINDS: { value: SourceKind; label: string; detail: string }[] = [
  { value: 'jotform_csv', label: 'Jotform export', detail: 'A CSV of form submissions downloaded from Jotform.' },
  { value: 'emr_csv', label: 'EMR export', detail: 'A patient list exported from your EMR or practice system.' },
  { value: 'spreadsheet_csv', label: 'Spreadsheet', detail: 'Any other sheet saved as CSV (Excel, Google Sheets).' },
];

/** Backend CANONICAL_FIELDS, with the label shown in the column dropdown. */
export const CANONICAL_FIELDS = [
  { value: 'firstName', label: 'First name' },
  { value: 'lastName', label: 'Last name' },
  { value: 'fullName', label: 'Full name' },
  { value: 'middleName', label: 'Middle name or initial' },
  { value: 'dob', label: 'Date of birth' },
  { value: 'sex', label: 'Sex' },
  { value: 'phone', label: 'Phone' },
  { value: 'mobilePhone', label: 'Mobile phone' },
  { value: 'email', label: 'Email' },
  { value: 'zip', label: 'ZIP code' },
  { value: 'conditions', label: 'Medical conditions' },
  { value: 'medications', label: 'Medications' },
  { value: 'notes', label: 'Notes' },
  { value: 'labA1c', label: 'A1C result' },
  { value: 'labA1cDate', label: 'A1C date' },
  { value: 'consentFutureStudies', label: 'Consent: future studies' },
  { value: 'consentSms', label: 'Consent: text messages' },
  { value: 'consentEmail', label: 'Consent: email' },
  { value: 'submittedAt', label: 'Submitted on' },
  { value: 'sourceRowId', label: 'Record ID / MRN' },
] as const;

export type CanonicalField = (typeof CANONICAL_FIELDS)[number]['value'];

/** header → field, or null for "Don't import". */
export type ColumnMapping = Record<string, CanonicalField | null>;

export const DONT_IMPORT_LABEL = "Don't import";

export type ImportStatus = 'awaiting_file' | 'awaiting_mapping' | 'done' | 'failed';

export interface ImportCounts {
  rows: number;
  newRows: number;
  alreadyImported: number;
  failed: number;
  newPatients: number;
  recordsIntoExisting: number;
  recordsMergedTogether: number;
  mergeReviews: number;
  lookAlikes: number;
  patientsTouched: number;
  notTextable: number;
}

export interface ImportJob {
  id: string;
  sourceKind: SourceKind;
  fileName: string | null;
  status: ImportStatus;
  rowCount: number | null;
  headers: string[] | null;
  counts: ImportCounts | null;
  problemCounts: Record<string, number> | null;
}

export interface FileUploadResult {
  job: ImportJob;
  mapping: Record<string, string | null>;
  confidence: Record<string, number>;
  savedMapping: boolean;
  sample: Record<string, string>[];
}

export interface ResearchIdentity {
  firstName?: string | null;
  lastName?: string | null;
  middleInitial?: string | null;
  dob?: string | null;
  sex?: string | null;
  phones?: string[] | null;
  email?: string | null;
  zip?: string | null;
}

export interface ReviewPatient {
  id: string;
  identity?: ResearchIdentity | null;
  status?: string;
  recordCount?: number;
  /** The patient no longer exists (backend fills only the id). */
  missing?: boolean;
}

export interface MergeReview {
  id: string;
  status: 'open' | 'merged' | 'separate';
  reasons: string[];
  patients: ReviewPatient[];
}

// MARK: - File size

/** The backend refuses bodies over 25 MB (express.text limit "25mb"). */
export const MAX_CSV_BYTES = 25 * 1024 * 1024;

/** UTF-8 byte length of `text` (what the upload sends). */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4; // surrogate pair
        i += 1;
      } else bytes += 3;
    } else bytes += 3;
  }
  return bytes;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Why a file of `bytes` can't be uploaded, or null when it can. */
export function fileSizeProblem(bytes: number | null | undefined): string | null {
  if (bytes == null || !Number.isFinite(bytes)) return null; // unknown: checked again after reading
  if (bytes <= 0) return 'This file is empty.';
  if (bytes > MAX_CSV_BYTES) {
    return `This file is ${formatFileSize(bytes)}. Files can be up to 25 MB: split it into smaller files and import each one.`;
  }
  return null;
}

// MARK: - Mapping

const FIELD_SET = new Set<string>(CANONICAL_FIELDS.map((f) => f.value));

export function isCanonicalField(value: unknown): value is CanonicalField {
  return typeof value === 'string' && FIELD_SET.has(value);
}

export function fieldLabel(field: CanonicalField | null): string {
  if (!field) return DONT_IMPORT_LABEL;
  return CANONICAL_FIELDS.find((f) => f.value === field)?.label ?? field;
}

/** The server's suggestion, made safe: every header present, unknown fields dropped. */
export function initialMapping(headers: string[], suggested: Record<string, string | null> | null | undefined): ColumnMapping {
  const mapping: ColumnMapping = {};
  for (const header of headers) {
    const field = suggested?.[header];
    mapping[header] = isCanonicalField(field) ? field : null;
  }
  return mapping;
}

/** Body for POST /research/imports/:id/run. Every header is sent; missing = null. */
export function buildMappingPayload(headers: string[], mapping: ColumnMapping): { mapping: ColumnMapping } {
  const out: ColumnMapping = {};
  for (const header of headers) {
    const field = mapping[header];
    out[header] = isCanonicalField(field) ? field : null;
  }
  return { mapping: out };
}

/**
 * What the mapping still needs before it can run, mirroring the backend's
 * check (a last name or full name; a date of birth or a phone). The server
 * still decides: its 400 message is shown too.
 */
export function mappingProblem(mapping: ColumnMapping): string | null {
  const mapped = new Set(Object.values(mapping).filter(Boolean));
  if (!mapped.has('lastName') && !mapped.has('fullName')) {
    return "Choose the column with the patient's last name or full name.";
  }
  if (!mapped.has('dob') && !mapped.has('phone') && !mapped.has('mobilePhone')) {
    return 'Choose the column with date of birth or phone.';
  }
  return null;
}

export const LOW_CONFIDENCE = 0.6;

/** True when the server suggested a field for `header` but wasn't sure. */
export function isLowConfidence(
  header: string,
  suggested: Record<string, string | null>,
  confidence: Record<string, number>,
): boolean {
  if (!isCanonicalField(suggested[header])) return false;
  const c = confidence[header];
  return typeof c === 'number' && c < LOW_CONFIDENCE;
}

/** The sample rows' values for one column (blanks kept, so rows line up). */
export function sampleValues(sample: Record<string, string>[], header: string): string[] {
  return sample.map((row) => (row?.[header] ?? '').toString().trim());
}

// MARK: - Summary wording

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

export interface SummaryLine {
  key: keyof ImportCounts;
  text: string;
  /** Worth the coordinator's attention (duplicates to review, skipped rows). */
  attention?: boolean;
}

/** The run's counts in plain language. Zero lines are left out, except new patients. */
export function importSummaryLines(c: ImportCounts): SummaryLine[] {
  const lines: SummaryLine[] = [];
  const add = (key: keyof ImportCounts, show: boolean, text: string, attention?: boolean) => {
    if (show) lines.push({ key, text, attention });
  };
  add('rows', true, `${plural(c.rows, 'row', 'rows')} in the file`);
  add('newPatients', true, plural(c.newPatients, 'new patient', 'new patients'));
  add('recordsIntoExisting', c.recordsIntoExisting > 0, `${plural(c.recordsIntoExisting, 'row', 'rows')} matched patients you already had`);
  add(
    'recordsMergedTogether',
    c.recordsMergedTogether > 0,
    `${plural(c.recordsMergedTogether, 'row was', 'rows were')} the same person as another row and combined`,
  );
  add('alreadyImported', c.alreadyImported > 0, `${plural(c.alreadyImported, 'row was', 'rows were')} already imported before`);
  add('mergeReviews', c.mergeReviews > 0, `${plural(c.mergeReviews, 'possible duplicate', 'possible duplicates')} to review`, true);
  add('lookAlikes', c.lookAlikes > 0, `${plural(c.lookAlikes, 'pair shares', 'pairs share')} a phone but look like different people (kept separate)`);
  add('notTextable', c.notTextable > 0, `${plural(c.notTextable, "patient can't", "patients can't")} be texted (no text consent)`);
  add('failed', c.failed > 0, `${plural(c.failed, 'row', 'rows')} skipped: missing a last name, or both date of birth and phone`, true);
  return lines;
}

/** Problem counts, most frequent first: "12 rows: date of birth unreadable". */
export function problemLines(problemCounts: Record<string, number> | null | undefined): string[] {
  if (!problemCounts) return [];
  return Object.entries(problemCounts)
    .filter(([, n]) => typeof n === 'number' && n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([problem, n]) => `${plural(n, 'row', 'rows')}: ${problem}`);
}

// MARK: - Identity display

/** "Last, First M." for a review card; "Unnamed patient" when nothing is known. */
export function identityName(identity: ResearchIdentity | null | undefined): string {
  const first = identity?.firstName?.trim() ?? '';
  const last = identity?.lastName?.trim() ?? '';
  const middle = identity?.middleInitial?.trim() ?? '';
  const given = [first, middle ? `${middle.replace(/\.$/, '')}.` : ''].filter(Boolean).join(' ');
  if (last && given) return `${last}, ${given}`;
  return last || given || 'Unnamed patient';
}

/** "YYYY-MM-DD" → "MM/DD/YYYY" without time-zone shifts; other text as is. */
export function formatDob(dob: string | null | undefined): string {
  if (!dob) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : dob;
}
