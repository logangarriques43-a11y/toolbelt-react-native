/**
 * Research safety controls: site settings, reply follow-ups, the sensitive
 * hold, consent sources, SMS confirmation, and single-patient export and
 * delete. Types for the backend contract and the pure rules the screens use.
 * Backend (health cell): routes/researchSettingsRoutes.js,
 * routes/researchPatientFlagsRoutes.js, routes/researchPatientRecordsRoutes.js,
 * services/research/{researchSettings,outreachService,factsService,
 * consentMapping,patientRecords}.js.
 *
 * No imports at all, so Node's test runner loads it directly
 * (src/lib/__tests__/research-safety.test.mjs).
 *
 * PATIENT DATA: follow-ups, holds, consent sources, confirmations and exports
 * are patient data. Keep them in component memory / PATIENT_DATA_QUERY only.
 */

// MARK: - Dates

/**
 * A server date as a Date: ISO strings, epoch milliseconds, and Firestore
 * timestamps as JSON ({ _seconds } or { seconds }). Null when it isn't one.
 */
export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  let d: Date | null = null;
  if (value instanceof Date) d = value;
  else if (typeof value === 'string' || typeof value === 'number') d = new Date(value);
  else if (typeof value === 'object') {
    const o = value as { _seconds?: unknown; seconds?: unknown };
    const s = typeof o._seconds === 'number' ? o._seconds : typeof o.seconds === 'number' ? o.seconds : null;
    if (s !== null) d = new Date(s * 1000);
  }
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** "Tue 12/15/2026, 2:30 PM" in local time, or '' when it isn't a date. */
export function formatWhen(value: unknown): string {
  const d = toDate(value);
  if (!d) return '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const h = d.getHours() % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${days[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}, ${h}:${mm} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

// MARK: - Site settings

export interface ResearchSettings {
  callsWhenConsentUnknown: boolean;
  updatedAt: unknown;
  /** Firebase uid of whoever saved last, or null when never saved. */
  updatedBy: string | null;
}

export interface ChangedByContext {
  selfUid: string | null;
  /** The business owner's uid when known (a staff member's own record has it). */
  ownerUid?: string | null;
  staff?: { firebaseUid?: string | null; name?: string | null }[];
}

/** "you", a staff member's name, "the owner", or "another user". */
export function changedByLabel(updatedBy: string | null | undefined, ctx: ChangedByContext): string {
  if (!updatedBy) return 'another user';
  if (ctx.selfUid && updatedBy === ctx.selfUid) return 'you';
  if (ctx.ownerUid && updatedBy === ctx.ownerUid) return 'the owner';
  const member = ctx.staff?.find((s) => s.firebaseUid && s.firebaseUid === updatedBy);
  if (member?.name?.trim()) return member.name.trim();
  return 'another user';
}

/** The "who changed it last" line under the settings. */
export function settingsChangedText(s: Pick<ResearchSettings, 'updatedAt' | 'updatedBy'>, ctx: ChangedByContext): string {
  if (!s.updatedBy) return 'Never changed: the cautious default is in place.';
  const when = formatWhen(s.updatedAt);
  return `Last changed${when ? ` ${when}` : ''} by ${changedByLabel(s.updatedBy, ctx)}.`;
}

// MARK: - Follow-ups

export type FollowUpOutcome = 'called' | 'texted' | 'emailed' | 'no_action_needed' | 'unreachable';

export const FOLLOW_UP_OUTCOMES: { value: FollowUpOutcome; label: string }[] = [
  { value: 'called', label: 'Called them' },
  { value: 'texted', label: 'Texted them' },
  { value: 'emailed', label: 'Emailed them' },
  { value: 'no_action_needed', label: 'No action needed' },
  { value: 'unreachable', label: "Couldn't reach them" },
];

export interface FollowUp {
  patientId: string;
  reason: string | null;
  studyId: string | null;
  flaggedAt: unknown;
  dueAt: unknown;
  overdue: boolean;
  callQueueStatus: string | null;
  /** When set, outreach is blocked: handle the reply without contacting them. */
  contactBlockedReason: string | null;
  patient: { firstName: string | null; lastName: string | null } | null;
}

const FOLLOW_UP_REASONS: Record<string, string> = {
  reply_without_study: "Replied, but the reply isn't tied to a study",
  reschedule: 'Asked to reschedule',
  unrecognized_reply: 'Sent a reply that needs a person to read',
  confirmation_unverified: "Replied YES, but not from the number the confirmation went to",
  interested_after_closed: 'Said they are interested after the study was closed for them',
};

export function followUpReasonLabel(reason: string | null | undefined): string {
  if (!reason) return 'Reply needs a person';
  return FOLLOW_UP_REASONS[reason] ?? reason.replace(/_/g, ' ');
}

export function followUpOverdue(f: Pick<FollowUp, 'overdue' | 'dueAt'>, now: Date = new Date()): boolean {
  if (f.overdue) return true;
  const due = toDate(f.dueAt);
  return !!due && due.getTime() < now.getTime();
}

/** Soonest due first; no due date last; ties keep the server's order. */
export function sortFollowUps<T extends Pick<FollowUp, 'dueAt'>>(list: T[]): T[] {
  const ms = (f: T) => toDate(f.dueAt)?.getTime() ?? Infinity;
  return list
    .map((f, i) => ({ f, i }))
    .sort((a, b) => ms(a.f) - ms(b.f) || a.i - b.i)
    .map((x) => x.f);
}

export function followUpCounts(list: Pick<FollowUp, 'overdue' | 'dueAt'>[], now: Date = new Date()): { total: number; overdue: number } {
  return { total: list.length, overdue: list.filter((f) => followUpOverdue(f, now)).length };
}

/** "Overdue: was due Tue 12/15/2026, 2:30 PM" / "Due Tue …" / "No due date". */
export function followUpDueText(f: Pick<FollowUp, 'overdue' | 'dueAt'>, now: Date = new Date()): string {
  const when = formatWhen(f.dueAt);
  if (!when) return 'No due date';
  return followUpOverdue(f, now) ? `Overdue: was due ${when}` : `Due ${when}`;
}

/** The follow-ups row subtitle on the Research home. */
export function followUpsSubtitle(counts: { total: number; overdue: number }): string {
  if (!counts.total) return 'No replies waiting for a person';
  const base = `${counts.total} repl${counts.total === 1 ? 'y needs' : 'ies need'} a person within 2 business days`;
  return counts.overdue ? `${base} · ${counts.overdue} overdue` : base;
}

// MARK: - Sensitive hold

export interface SensitiveHoldEvent {
  event: 'opened' | 'codes_added' | 'reopened' | 'cleared' | string;
  codes?: string[];
  at: unknown;
  by?: string | null;
  note?: string | null;
}

export interface SensitiveHold {
  codes: string[];
  since: unknown;
  clearedAt: unknown;
  clearedBy: string | null;
  clearNote: string | null;
  history: SensitiveHoldEvent[];
}

export const CLEAR_NOTE_MAX = 500;

/** A hold blocks outreach until a coordinator clears it. */
export function holdActive(h: Pick<SensitiveHold, 'clearedAt'> | null | undefined): boolean {
  return !!h && !h.clearedAt;
}

/** "F20.9" stays; "medication:truvada" → "Medication: truvada". */
export function holdCodeLabel(code: string): string {
  const i = code.indexOf(':');
  if (i <= 0) return code;
  const kind = code.slice(0, i);
  const rest = code.slice(i + 1).replace(/_/g, ' ').trim();
  return `${kind.charAt(0).toUpperCase()}${kind.slice(1)}: ${rest || 'unspecified'}`;
}

export function holdBannerText(h: Pick<SensitiveHold, 'codes'>): string {
  const codes = (h.codes ?? []).map(holdCodeLabel).join(', ');
  return `Outreach is paused: this chart contains sensitive health information${codes ? ` (${codes})` : ''}. Review before any contact.`;
}

/** The trimmed note, or a problem to show. */
export function clearNoteCheck(note: string): { note: string | undefined } | { error: string } {
  const t = note.trim();
  if (t.length > CLEAR_NOTE_MAX) return { error: `Keep the note to ${CLEAR_NOTE_MAX} characters (it has ${t.length}).` };
  return { note: t || undefined };
}

const HOLD_EVENT_LABELS: Record<string, string> = {
  opened: 'Hold placed',
  codes_added: 'More sensitive information found',
  reopened: 'Hold placed again (new sensitive information)',
  cleared: 'Cleared by a coordinator',
};

export interface HoldHistoryRow {
  key: string;
  label: string;
  when: string;
  codes: string;
  note: string | null;
}

/** The hold's history, newest first. `nameOf` turns a uid into a name. */
export function holdHistoryRows(h: Pick<SensitiveHold, 'history'>, nameOf: (uid: string) => string = () => ''): HoldHistoryRow[] {
  return (h.history ?? [])
    .map((e, i) => {
      const who = e.by && e.by !== 'system' ? nameOf(e.by) : '';
      const label = HOLD_EVENT_LABELS[e.event] ?? e.event.replace(/_/g, ' ');
      return {
        key: `${i}-${e.event}`,
        label: who ? `${label} (${who})` : label,
        when: formatWhen(e.at),
        codes: (e.codes ?? []).map(holdCodeLabel).join(', '),
        note: e.note?.trim() ? e.note.trim() : null,
        ms: toDate(e.at)?.getTime() ?? 0,
        i,
      };
    })
    .sort((a, b) => b.ms - a.ms || b.i - a.i)
    .map(({ key, label, when, codes, note }) => ({ key, label, when, codes, note }));
}

// MARK: - Age

/** Whole years from a "YYYY-MM-DD" date of birth, or null. */
export function ageFromDob(dob: string | null | undefined, now: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob ?? '');
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)) age -= 1;
  return age >= 0 && age < 150 ? age : null;
}

/** Under 18 by date of birth; the age at import only when there is no DOB. */
export function isUnder18(dob: string | null | undefined, ageAtImport: number | null | undefined, now: Date = new Date()): boolean {
  const age = ageFromDob(dob, now);
  if (age !== null) return age < 18;
  return typeof ageAtImport === 'number' && ageAtImport < 18;
}

// MARK: - Consent sources

export type ConsentChannel = 'futureStudies' | 'sms' | 'email';

export interface ImportConsentSource {
  kind: 'import';
  jobId?: string | null;
  fileName?: string | null;
  column?: string | null;
  rawValue?: string | null;
  importedAt?: unknown;
  wordingOnFile: false;
}

export interface FormConsentSource {
  kind: 'form';
  formId?: string | null;
  formVersion?: number | null;
  submissionId?: string | null;
  consentTextId?: string | null;
  consentTextVersion?: number | null;
  signedAt?: unknown;
  wordingOnFile: true;
}

export type ConsentSource = ImportConsentSource | FormConsentSource;
export type ConsentSources = Partial<Record<ConsentChannel | 'textable', ConsentSource>>;

const CONSENT_CHANNELS: { channel: ConsentChannel; label: string }[] = [
  { channel: 'futureStudies', label: 'Future studies' },
  { channel: 'sms', label: 'Text messages' },
  { channel: 'email', label: 'Email' },
];

/** Where one choice came from, in plain words. */
export function consentSourceText(src: ConsentSource | null | undefined): string {
  if (!src) return 'No source on file';
  if (src.kind === 'form') {
    const parts = [`Signed form${src.formVersion != null ? ` v${src.formVersion}` : ''}`];
    if (src.consentTextVersion != null) parts.push(`consent wording v${src.consentTextVersion}`);
    const when = formatWhen(src.signedAt);
    if (when) parts.push(when);
    return parts.join(' · ');
  }
  const parts = [`Imported from ${src.fileName ? `"${src.fileName}"` : 'a file'}`];
  if (src.column) parts.push(`column "${src.column}"`);
  parts.push(src.rawValue != null && src.rawValue !== '' ? `value "${src.rawValue}"` : 'no raw value kept');
  parts.push('wording not on file');
  return parts.join(' · ');
}

export interface ConsentRow {
  channel: ConsentChannel;
  label: string;
  value: 'Yes' | 'No' | 'Unknown';
  source: string;
  wordingOnFile: boolean | null;
}

/** One row per channel: the choice and where it came from. */
export function consentRows(summary: Record<string, unknown> | null | undefined, sources: ConsentSources | null | undefined): ConsentRow[] {
  return CONSENT_CHANNELS.map(({ channel, label }) => {
    const v = summary?.[channel];
    const src = sources?.[channel] ?? null;
    return {
      channel,
      label,
      value: v === true ? 'Yes' : v === false ? 'No' : 'Unknown',
      source: consentSourceText(src),
      wordingOnFile: src ? src.wordingOnFile === true : null,
    };
  });
}

// MARK: - SMS confirmation

export interface SmsConfirmation {
  phone?: string | null;
  status: 'pending' | 'confirmed' | 'revoked' | string;
  requestedAt?: unknown;
  confirmedAt?: unknown;
  expiresAt?: unknown;
}

/** The confirmation state in a sentence. `formatPhone` formats the number. */
export function smsConfirmationText(c: SmsConfirmation | null | undefined, formatPhone: (p: string) => string = (p) => p): string {
  if (!c) return "Not confirmed: no research texts can go out until the patient replies YES to a confirmation text.";
  const phone = c.phone ? formatPhone(c.phone) : 'their number';
  if (c.status === 'confirmed') {
    const when = formatWhen(c.confirmedAt);
    return `Confirmed: ${phone} replied YES${when ? ` on ${when}` : ''}. Texts to this number are allowed.`;
  }
  if (c.status === 'pending') {
    const when = formatWhen(c.requestedAt);
    return `Waiting for YES from ${phone}${when ? ` (confirmation sent ${when})` : ''}.`;
  }
  if (c.status === 'revoked') return `Revoked for ${phone}: the patient opted out. A new confirmation is needed before any text.`;
  return `Status: ${c.status}`;
}

export interface ConfirmationTemplate {
  id: string;
  version: number;
  name: string;
  channel: string;
  studyId: string | null;
  status: string;
}

/** Approved text templates with no study: the only ones a confirmation may use. Highest version per template. */
export function confirmationTemplates<T extends ConfirmationTemplate>(list: T[]): T[] {
  const best = new Map<string, T>();
  for (const t of list) {
    if (t.channel !== 'sms' || t.status !== 'active' || t.studyId) continue;
    const cur = best.get(t.id);
    if (!cur || t.version > cur.version) best.set(t.id, t);
  }
  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export interface ConfirmationBody {
  templateId: string;
  templateVersion: number;
  phone?: string;
  status: 'sent';
}

export function confirmationBody(t: Pick<ConfirmationTemplate, 'id' | 'version'> | null | undefined, phone?: string | null): { body: ConfirmationBody } | { error: string } {
  if (!t) return { error: 'Choose the approved confirmation text you sent.' };
  const body: ConfirmationBody = { templateId: t.id, templateVersion: t.version, status: 'sent' };
  if (phone) body.phone = phone;
  return { body };
}

/** A 409 from the confirmation route: the reason, plus when it may go out. */
export function confirmationRefusalText(message: string, body: unknown): string {
  const next = formatWhen((body as { nextAllowedAt?: unknown } | null)?.nextAllowedAt);
  return next ? `${message} It can go out from ${next}.` : message;
}

// MARK: - Export and delete

export type DeleteReason = 'patient_request' | 'entered_in_error' | 'duplicate' | 'other';

export const DELETE_REASONS: { value: DeleteReason; label: string }[] = [
  { value: 'patient_request', label: 'The patient asked us to delete their records' },
  { value: 'entered_in_error', label: 'Entered in error' },
  { value: 'duplicate', label: 'Duplicate record' },
  { value: 'other', label: 'Other' },
];

export interface PatientDeleteResult {
  deleted: boolean;
  patientId: string;
  patientIds: string[];
  counts: Record<string, number>;
  receiptFiles?: number;
  receiptFilesQueued?: number;
  mergePointersCleared?: number;
  retainedImportFiles?: number;
}

function normalizeName(value: string | null | undefined): string {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Mirrors patientRecords.confirmNameMatches: the last name in any case, else the patient id. */
export function confirmNameMatches(typed: string, lastName: string | null | undefined, patientId: string): boolean {
  const t = normalizeName(typed);
  if (!t) return false;
  const last = normalizeName(lastName);
  return last ? t === last : t === normalizeName(patientId);
}

/** What the person must type to confirm. */
export function confirmNamePrompt(lastName: string | null | undefined): string {
  return lastName?.trim() ? `Type the patient's last name (${lastName.trim()}) to confirm.` : "This patient has no last name on file. Type the patient's record id to confirm.";
}

export function deleteBody(
  reason: DeleteReason | null,
  typed: string,
  lastName: string | null | undefined,
  patientId: string,
): { body: { reason: DeleteReason; confirmName: string } } | { error: string } {
  if (!reason) return { error: 'Choose why this patient is being deleted.' };
  if (!confirmNameMatches(typed, lastName, patientId)) return { error: "That doesn't match. " + confirmNamePrompt(lastName) };
  return { body: { reason, confirmName: typed.trim() } };
}

/** A refusal from DELETE /research/patients/:id, in plain words. */
export function deleteErrorText(code: string | undefined, message: string, body?: unknown): string {
  switch (code) {
    case 'confirm_name_mismatch':
      return "The name you typed doesn't match the patient's last name.";
    case 'invalid_reason':
      return 'Choose a reason from the list.';
    case 'patient_merged':
      return (body as { mergedInto?: string } | null)?.mergedInto
        ? 'This record was merged into another patient. Open that patient and delete from there.'
        : 'This record was merged into another patient.';
    case 'research_job_running':
      return 'A research job (reading charts or matching) is running for this site. Try again when it finishes.';
    case 'cluster_too_large':
      return 'This patient has too many merged records to delete here. Contact support.';
    default:
      return message;
  }
}

const COUNT_LABELS: Record<string, string> = {
  patients: 'Patient records',
  sourceRecords: 'Imported records',
  facts: 'Chart facts',
  matches: 'Study matches',
  callQueueItems: 'Call queue entries',
  outreachMessages: 'Outreach records',
  consents: 'Consent records',
  prescreens: 'Prescreens',
  formLinks: 'Form links',
  formSubmissions: 'Form submissions',
  formReceipts: 'Form receipts',
  mergeReviews: 'Duplicate reviews',
};

/** What was deleted, with readable labels; empty kinds left out. */
export function deletedCountRows(counts: Record<string, number> | null | undefined): { label: string; count: number }[] {
  return Object.entries(counts ?? {})
    .filter(([, n]) => typeof n === 'number' && n > 0)
    .map(([k, n]) => ({ label: COUNT_LABELS[k] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase(), count: n }));
}

/** "patient-export-<id>-2026-12-12.json": no name in the file name. */
export function exportFileName(patientId: string, now: Date = new Date()): string {
  const id = patientId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'patient';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `patient-export-${id}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}
