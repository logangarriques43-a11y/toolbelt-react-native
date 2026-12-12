/**
 * Research queries. Keys include the uid so one account never reads another's
 * cache. Everything here is patient data, so it uses PATIENT_DATA_QUERY: held
 * in memory only while a screen shows it (gcTime 0), refetched on open, and
 * never persisted (the app has no query persister; keep it that way for these).
 */

import { useQuery } from '@tanstack/react-query';

import {
  getForm,
  getFunnel,
  getResearchSettings,
  getMatchCounts,
  getPatientProfile,
  getResearchJob,
  getSourceRecord,
  getStudy,
  listCallQueue,
  listConsentTexts,
  listFollowUps,
  listForms,
  listTemplates,
  listMatches,
  listMergeReviews,
  listPatientMatches,
  listStudies,
} from '@/api/research';
import { useSession } from '@/context/session';
import { JOB_POLL_MS, jobRunning, type Tier } from '@/lib/research-studies';

export const PATIENT_DATA_QUERY = {
  staleTime: 0,
  gcTime: 0,
  refetchOnMount: 'always',
  retry: false,
} as const;

export const researchDataKeys = {
  mergeReviews: (uid: string | null, status: 'open' | 'merged' | 'separate') =>
    ['research', uid, 'merge-reviews', status] as const,
  studies: (uid: string | null) => ['research', uid, 'studies'] as const,
  study: (uid: string | null, id: string) => ['research', uid, 'study', id] as const,
  matchCounts: (uid: string | null, studyId: string) => ['research', uid, 'match-counts', studyId] as const,
  matches: (uid: string | null, studyId: string, tier: Tier) => ['research', uid, 'matches', studyId, tier] as const,
  patient: (uid: string | null, id: string) => ['research', uid, 'patient', id] as const,
  patientMatches: (uid: string | null, id: string) => ['research', uid, 'patient-matches', id] as const,
  sourceRecord: (uid: string | null, id: string) => ['research', uid, 'source-record', id] as const,
  job: (uid: string | null, id: string) => ['research', uid, 'job', id] as const,
  callQueue: (uid: string | null) => ['research', uid, 'call-queue'] as const,
  funnel: (uid: string | null, studyId: string) => ['research', uid, 'funnel', studyId] as const,
  forms: (uid: string | null) => ['research', uid, 'forms'] as const,
  form: (uid: string | null, id: string) => ['research', uid, 'form', id] as const,
  consentTexts: (uid: string | null) => ['research', uid, 'consent-texts'] as const,
  templates: (uid: string | null) => ['research', uid, 'templates'] as const,
  approvedMatches: (uid: string | null, studyId: string) => ['research', uid, 'matches', studyId, 'approved'] as const,
  settings: (uid: string | null) => ['research', uid, 'settings'] as const,
  followUps: (uid: string | null) => ['research', uid, 'follow-ups'] as const,
};

/** Open merge reviews (possible duplicates). `enabled` = the user has research access. */
export function useOpenMergeReviews(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.mergeReviews(uid, 'open'),
    queryFn: () => listMergeReviews('open'),
    enabled: enabled && !!uid,
    ...PATIENT_DATA_QUERY,
  });
}

export function useStudies(enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.studies(uid), queryFn: listStudies, enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

export function useStudy(studyId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.study(uid, studyId),
    queryFn: () => getStudy(studyId),
    enabled: !!uid && !!studyId,
    ...PATIENT_DATA_QUERY,
  });
}

export function useMatchCounts(studyId: string, enabled = true) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.matchCounts(uid, studyId),
    queryFn: () => getMatchCounts(studyId),
    enabled: enabled && !!uid && !!studyId,
    ...PATIENT_DATA_QUERY,
  });
}

export function useMatches(studyId: string, tier: Tier, enabled = true) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.matches(uid, studyId, tier),
    queryFn: () => listMatches(studyId, { tier, limit: 200 }),
    enabled: enabled && !!uid && !!studyId,
    ...PATIENT_DATA_QUERY,
  });
}

export function usePatientProfile(patientId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.patient(uid, patientId),
    queryFn: () => getPatientProfile(patientId),
    enabled: !!uid && !!patientId,
    ...PATIENT_DATA_QUERY,
  });
}

export function usePatientMatches(patientId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.patientMatches(uid, patientId),
    queryFn: () => listPatientMatches(patientId),
    enabled: !!uid && !!patientId,
    ...PATIENT_DATA_QUERY,
  });
}

export function useSourceRecord(recordId: string | null) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.sourceRecord(uid, recordId ?? ''),
    queryFn: () => getSourceRecord(recordId ?? ''),
    enabled: !!uid && !!recordId,
    ...PATIENT_DATA_QUERY,
  });
}

/** A background research job, polled every few seconds while it runs. */
export function useResearchJob(jobId: string | null) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.job(uid, jobId ?? ''),
    queryFn: () => getResearchJob(jobId ?? ''),
    enabled: !!uid && !!jobId,
    ...PATIENT_DATA_QUERY,
    refetchInterval: (q) => (q.state.error || (q.state.data && !jobRunning(q.state.data)) ? false : JOB_POLL_MS),
  });
}

export function useCallQueue(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.callQueue(uid), queryFn: listCallQueue, enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

export function useFunnel(studyId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.funnel(uid, studyId),
    queryFn: () => getFunnel(studyId),
    enabled: !!uid && !!studyId,
    ...PATIENT_DATA_QUERY,
  });
}

export function useForms(enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.forms(uid), queryFn: listForms, enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

export function useForm(formId: string) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.form(uid, formId),
    queryFn: () => getForm(formId),
    enabled: !!uid && !!formId,
    ...PATIENT_DATA_QUERY,
  });
}

export function useConsentTexts(enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.consentTexts(uid), queryFn: listConsentTexts, enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

export function useTemplates(enabled = true) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.templates(uid), queryFn: () => listTemplates(), enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

/** Approved matches of a study (who outreach can be planned for). */
export function useApprovedMatches(studyId: string, enabled: boolean) {
  const { uid } = useSession();
  return useQuery({
    queryKey: researchDataKeys.approvedMatches(uid, studyId),
    queryFn: () => listMatches(studyId, { reviewStatus: 'approved', limit: 500 }),
    enabled: enabled && !!uid && !!studyId,
    ...PATIENT_DATA_QUERY,
  });
}

/** The site's research settings (who may change them is the server's call). */
export function useResearchSettings(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.settings(uid), queryFn: getResearchSettings, enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}

/** Replies waiting for a person, soonest due first (patient data). */
export function useFollowUps(enabled: boolean) {
  const { uid } = useSession();
  return useQuery({ queryKey: researchDataKeys.followUps(uid), queryFn: () => listFollowUps(500), enabled: enabled && !!uid, ...PATIENT_DATA_QUERY });
}
