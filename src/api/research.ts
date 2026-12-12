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

export function createImport(sourceKind: SourceKind, fileName: string): Promise<ImportJob> {
  return api.post<ImportJob>('/research/imports', { sourceKind, fileName });
}

/** Upload the CSV text itself (text/csv, up to 10 MB). */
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
