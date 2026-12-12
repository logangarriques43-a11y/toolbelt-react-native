/**
 * Research API (health cell; routes/researchRoutes.js): imports, duplicates,
 * studies and criteria, facts, matching, call queue and funnel. Every route
 * needs research access; writes need the coordinate level. Responses are
 * patient data (except studies and the funnel): never persist them.
 */

import { api } from '@/lib/api-client';
import type {
  ColumnMapping,
  FileUploadResult,
  ImportJob,
  MergeReview,
  SourceKind,
} from '@/lib/research-import';
import type {
  CallOutcome,
  CallQueueItem,
  Criterion,
  Fact,
  Funnel,
  Match,
  MatchCounts,
  PatientProfile,
  ResearchJob,
  ReviewStatus,
  SourceRecord,
  Study,
  Tier,
} from '@/lib/research-studies';
import type {
  ConsentBody,
  ConsentText,
  FormKind,
  FormSchema,
  MessageTemplate,
  OutreachPlan,
  ResearchForm,
  TemplateChannel,
} from '@/lib/research-outreach';
import type {
  ConfirmationBody,
  DeleteReason,
  FollowUp,
  FollowUpOutcome,
  PatientDeleteResult,
  ResearchSettings,
  SensitiveHold,
  SmsConfirmation,
} from '@/lib/research-safety';

export function createImport(sourceKind: SourceKind, fileName: string): Promise<ImportJob> {
  return api.post<ImportJob>('/research/imports', { sourceKind, fileName });
}

/** Upload the CSV text itself (text/csv, up to 25 MB). */
export function uploadImportFile(jobId: string, csvText: string): Promise<FileUploadResult> {
  return api.putText<FileUploadResult>(`/research/imports/${encodeURIComponent(jobId)}/file`, csvText, 'text/csv');
}

/** Run the import with the chosen mapping. A 400 means the mapping needs fixing; the job stays runnable. */
export function runImport(jobId: string, body: { mapping: ColumnMapping }): Promise<ImportJob> {
  return api.post<ImportJob>(`/research/imports/${encodeURIComponent(jobId)}/run`, body);
}

export function getImport(jobId: string): Promise<ImportJob> {
  return api.get<ImportJob>(`/research/imports/${encodeURIComponent(jobId)}`);
}

export async function listMergeReviews(status: 'open' | 'merged' | 'separate' = 'open'): Promise<MergeReview[]> {
  const d = await api.get<{ reviews?: MergeReview[] }>('/research/merge-reviews', { status });
  return d.reviews ?? [];
}

/** 409 when the review was already decided (or a patient is gone / merged). */
export function decideMergeReview(
  reviewId: string,
  decision: 'merge' | 'separate',
): Promise<{ id: string; status: string }> {
  return api.post<{ id: string; status: string }>(
    `/research/merge-reviews/${encodeURIComponent(reviewId)}/decision`,
    { decision },
  );
}

// MARK: - Studies and criteria

export async function listStudies(): Promise<Study[]> {
  const d = await api.get<{ studies?: Study[] }>('/research/studies');
  return d.studies ?? [];
}

export function createStudy(body: { name: string; sponsor?: string; radiusMiles?: number }): Promise<Study> {
  return api.post<Study>('/research/studies', body);
}

export function getStudy(studyId: string): Promise<Study> {
  return api.get<Study>(`/research/studies/${encodeURIComponent(studyId)}`);
}

/**
 * Claude drafts criteria from the protocol: can take ~5 minutes (the client
 * sets no timeout). 422 = couldn't draft; 503 = AI not configured.
 */
export function uploadProtocol(
  studyId: string,
  protocol: { pdfBase64: string } | { text: string },
): Promise<{ study: Study; skipped: boolean }> {
  return api.post<{ study: Study; skipped: boolean }>(`/research/studies/${encodeURIComponent(studyId)}/protocol`, protocol);
}

export function saveDraftCriteria(studyId: string, criteria: Criterion[]): Promise<Study> {
  return api.put<Study>(`/research/studies/${encodeURIComponent(studyId)}/criteria`, { criteria });
}

export function approveCriteria(studyId: string): Promise<{ id: string; approvedVersion: number; criteria: Criterion[] }> {
  return api.post(`/research/studies/${encodeURIComponent(studyId)}/criteria/approve`);
}

// MARK: - Jobs, facts, patients

export function startExtraction(body: { patientIds?: string[]; force?: boolean } = {}): Promise<ResearchJob> {
  return api.post<ResearchJob>('/research/extraction', body);
}

export function getResearchJob(jobId: string): Promise<ResearchJob> {
  return api.get<ResearchJob>(`/research/jobs/${encodeURIComponent(jobId)}`);
}

export function getPatientProfile(patientId: string): Promise<PatientProfile> {
  return api.get<PatientProfile>(`/research/patients/${encodeURIComponent(patientId)}`);
}

export function getSourceRecord(recordId: string): Promise<SourceRecord> {
  return api.get<SourceRecord>(`/research/source-records/${encodeURIComponent(recordId)}`);
}

export type FactEdit =
  | { action: 'confirm' }
  | { action: 'delete' }
  | {
      action: 'correct';
      correction: Partial<Pick<Fact, 'kind' | 'code' | 'name' | 'value' | 'unit' | 'observedAt' | 'status'>>;
    };

export function editFact(factId: string, edit: FactEdit): Promise<unknown> {
  return api.post(`/research/facts/${encodeURIComponent(factId)}`, edit);
}

export async function listPatientMatches(patientId: string): Promise<Match[]> {
  const d = await api.get<{ matches?: Match[] }>(`/research/patients/${encodeURIComponent(patientId)}/matches`);
  return d.matches ?? [];
}

// MARK: - Matching and review

/** 409 when the study's criteria aren't approved yet. */
export function startMatching(studyId: string, force = false): Promise<ResearchJob> {
  return api.post<ResearchJob>(`/research/studies/${encodeURIComponent(studyId)}/match`, { force });
}

export function getMatchCounts(studyId: string): Promise<MatchCounts> {
  return api.get<MatchCounts>(`/research/studies/${encodeURIComponent(studyId)}/match-counts`);
}

export async function listMatches(
  studyId: string,
  filter: { tier?: Tier; reviewStatus?: ReviewStatus; limit?: number } = {},
): Promise<Match[]> {
  const d = await api.get<{ matches?: Match[] }>(`/research/studies/${encodeURIComponent(studyId)}/matches`, filter);
  return d.matches ?? [];
}

/** 409 messages (e.g. the patient asked not to be contacted) are meant to be shown as-is. */
export function reviewMatch(
  matchId: string,
  body: { decision: string; reason?: string },
): Promise<{ id: string; reviewStatus: ReviewStatus; stage: string }> {
  return api.post(`/research/matches/${encodeURIComponent(matchId)}/review`, body);
}

export function bulkApproveMatches(studyId: string, matchIds: string[]): Promise<{ approved: number; skipped: number }> {
  return api.post(`/research/studies/${encodeURIComponent(studyId)}/matches/bulk-approve`, { matchIds });
}

// MARK: - Call queue and funnel

export async function listCallQueue(): Promise<CallQueueItem[]> {
  const d = await api.get<{ items?: CallQueueItem[] }>('/research/call-queue');
  return d.items ?? [];
}

export function recordCallOutcome(
  patientId: string,
  body: { outcome: CallOutcome; callbackAt?: string; studyIds?: string[] },
): Promise<{ patientId: string; status: string; attempts: number }> {
  return api.post(`/research/call-queue/${encodeURIComponent(patientId)}/outcome`, body);
}

export function getFunnel(studyId: string): Promise<Funnel> {
  return api.get<Funnel>(`/research/studies/${encodeURIComponent(studyId)}/funnel`);
}

/** Counts-only CSV for sponsors (no patient data). */
export function getFunnelCsv(studyId: string): Promise<string> {
  return api.getText(`/research/studies/${encodeURIComponent(studyId)}/funnel`, { format: 'csv' });
}

// MARK: - Forms, consent texts, links

export async function listForms(): Promise<ResearchForm[]> {
  const d = await api.get<{ forms?: ResearchForm[] }>('/research/forms');
  return d.forms ?? [];
}

export function createForm(body: { template: FormKind; title?: string }): Promise<ResearchForm> {
  return api.post<ResearchForm>('/research/forms', body);
}

export function getForm(formId: string): Promise<ResearchForm> {
  return api.get<ResearchForm>(`/research/forms/${encodeURIComponent(formId)}`);
}

/** Saves the draft schema; 400 "Form is not valid: …" lists what to fix. */
export function saveFormDraft(formId: string, schema: FormSchema): Promise<ResearchForm> {
  return api.put<ResearchForm>(`/research/forms/${encodeURIComponent(formId)}`, { schema });
}

/** 409 when another site has that address. */
export function claimFormSlug(formId: string, slug: string): Promise<{ id: string; slug: string }> {
  return api.post(`/research/forms/${encodeURIComponent(formId)}/slug`, { slug });
}

export function publishForm(formId: string): Promise<{ id: string; version: number; slug: string }> {
  return api.post(`/research/forms/${encodeURIComponent(formId)}/publish`);
}

export function unpublishForm(formId: string): Promise<{ id: string; status: string }> {
  return api.post(`/research/forms/${encodeURIComponent(formId)}/unpublish`);
}

/** A one-time personal link token: returned once, never stored anywhere. */
export function createFormLink(
  formId: string,
  body: { matchId?: string; patientId?: string; firstName?: string },
): Promise<{ token: string; slug: string | null; expiresInMs: number }> {
  return api.post(`/research/forms/${encodeURIComponent(formId)}/links`, body);
}

export async function listConsentTexts(): Promise<ConsentText[]> {
  const d = await api.get<{ consentTexts?: ConsentText[] }>('/research/consent-texts');
  return d.consentTexts ?? [];
}

export function createConsentText(body: { title: string; body: ConsentBody; previousId?: string }): Promise<ConsentText> {
  return api.post<ConsentText>('/research/consent-texts', body);
}

/** Drafts only: 409 once approved (create a new version with previousId instead). */
export function updateConsentText(id: string, body: { title?: string; body: ConsentBody }): Promise<ConsentText> {
  return api.put<ConsentText>(`/research/consent-texts/${encodeURIComponent(id)}`, body);
}

export function approveConsentText(id: string, approvedBy: string): Promise<ConsentText> {
  return api.post<ConsentText>(`/research/consent-texts/${encodeURIComponent(id)}/approve`, { approvedBy });
}

// MARK: - Message templates and outreach

export async function listTemplates(filter: { channel?: TemplateChannel; studyId?: string } = {}): Promise<MessageTemplate[]> {
  const d = await api.get<{ templates?: MessageTemplate[] }>('/research/templates', filter);
  return d.templates ?? [];
}

export function createTemplate(body: {
  name: string;
  channel: TemplateChannel;
  subject?: string;
  body: string;
  studyId?: string;
}): Promise<MessageTemplate> {
  return api.post<MessageTemplate>('/research/templates', body);
}

/** A draft is edited in place; an active version gets a new draft version. */
export function reviseTemplate(templateId: string, body: { name?: string; subject?: string; body?: string }): Promise<MessageTemplate> {
  return api.put<MessageTemplate>(`/research/templates/${encodeURIComponent(templateId)}`, body);
}

export function activateTemplate(templateId: string, irbApprovalRef: string): Promise<MessageTemplate> {
  return api.post<MessageTemplate>(`/research/templates/${encodeURIComponent(templateId)}/activate`, { irbApprovalRef });
}

export function planOutreach(body: { studyId: string; channel: TemplateChannel; templateId: string; matchIds: string[] }): Promise<OutreachPlan> {
  return api.post<OutreachPlan>('/research/outreach/plan', body);
}

/** Log a send made by hand ("sent" moves the match to contacted). Stores ids and status only. */
export function recordOutreach(body: {
  matchId: string;
  patientId: string;
  studyId: string;
  channel: TemplateChannel;
  templateId: string;
  templateVersion: number;
  status: string;
}): Promise<{ id: string; status: string }> {
  return api.post('/research/outreach/record', body);
}

// MARK: - Site settings (routes/researchSettingsRoutes.js)

export function getResearchSettings(): Promise<ResearchSettings> {
  return api.get<ResearchSettings>('/research/settings');
}

/** Owner only: staff get a 403. */
export function updateResearchSettings(body: { callsWhenConsentUnknown: boolean }): Promise<ResearchSettings> {
  return api.put<ResearchSettings>('/research/settings', body);
}

// MARK: - Follow-ups (replies a person must handle within 2 business days)

export async function listFollowUps(limit?: number): Promise<FollowUp[]> {
  const d = await api.get<{ followUps?: FollowUp[] }>('/research/follow-ups', { limit });
  return d.followUps ?? [];
}

/** 409 when the patient no longer has an open follow-up. */
export function resolveFollowUp(
  patientId: string,
  outcome: FollowUpOutcome,
): Promise<{ patientId: string; outcome: FollowUpOutcome; resolvedAt: unknown; overdue: boolean }> {
  return api.post(`/research/follow-ups/${encodeURIComponent(patientId)}/resolve`, { outcome });
}

// MARK: - SMS confirmation and patient flags

/**
 * Record that the reply-YES confirmation text was sent. 409 `{ error,
 * nextAllowedAt? }` when the plan check refuses it (the message is shown as-is).
 */
export function recordSmsConfirmation(
  patientId: string,
  body: ConfirmationBody,
): Promise<{ id: string; smsConfirmation: SmsConfirmation }> {
  return api.post(`/research/patients/${encodeURIComponent(patientId)}/sms-confirmation`, body);
}

/** 409 when there is no hold or it is already cleared. */
export function clearSensitiveHold(patientId: string, note?: string): Promise<{ id: string; sensitiveHold: SensitiveHold }> {
  return api.post(`/research/patients/${encodeURIComponent(patientId)}/sensitive-hold/clear`, note ? { note } : {});
}

export function setPatientFlags(patientId: string, body: { cannotConsent: boolean }): Promise<{ id: string; cannotConsent: boolean }> {
  return api.post(`/research/patients/${encodeURIComponent(patientId)}/flags`, body);
}

// MARK: - Single-patient export and delete (routes/researchPatientRecordsRoutes.js)

/** Everything held about the patient (HIPAA access request). Hand it to the user; never keep it. */
export function exportPatient(patientId: string): Promise<unknown> {
  return api.get<unknown>(`/research/patients/${encodeURIComponent(patientId)}/export`);
}

/**
 * Owner only, irreversible. Refusals carry a code: confirm_name_mismatch,
 * invalid_reason, patient_merged (+ mergedInto), research_job_running.
 */
export function deletePatient(patientId: string, body: { reason: DeleteReason; confirmName: string }): Promise<PatientDeleteResult> {
  return api.del<PatientDeleteResult>(`/research/patients/${encodeURIComponent(patientId)}`, body);
}
