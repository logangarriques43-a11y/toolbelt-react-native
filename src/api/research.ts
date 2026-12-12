/**
 * Research import API (health cell; routes/researchRoutes.js). Every route
 * needs research access; creating, uploading, running and deciding need the
 * coordinate level. Responses are patient data: never persist them.
 */

import { api } from '@/lib/api-client';
import type {
  ColumnMapping,
  FileUploadResult,
  ImportJob,
  MergeReview,
  SourceKind,
} from '@/lib/research-import';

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
