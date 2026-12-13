/**
 * Research studies, matching, call queue and funnel: types for the backend
 * contract and the pure rules the screens use (criteria editor
 * normalization, status icons, funnel formatting…). Backend:
 * services/research/{criteria,studyService,factsService,matchService}.js in
 * the ToolBelt repo (health cell).
 *
 * Type-only imports, so Node's test runner loads it directly
 * (src/lib/__tests__/research-studies.test.mjs).
 *
 * PATIENT DATA: matches, facts, source records and call-queue items are
 * patient data. Keep them in component memory / PATIENT_DATA_QUERY only.
 */

import type { SFSymbol } from 'expo-symbols';

import type { ConsentSources, SensitiveHold, SmsConfirmation } from '@/lib/research-safety';

// MARK: - Criteria

export const LAB_NAMES = [
  { value: 'a1c', label: 'A1C', unit: '%' },
  { value: 'ldl', label: 'LDL', unit: 'mg/dL' },
  { value: 'hdl', label: 'HDL', unit: 'mg/dL' },
  { value: 'triglycerides', label: 'Triglycerides', unit: 'mg/dL' },
  { value: 'egfr', label: 'eGFR', unit: 'mL/min/1.73m²' },
  { value: 'creatinine', label: 'Creatinine', unit: 'mg/dL' },
  { value: 'alt', label: 'ALT', unit: 'U/L' },
  { value: 'ast', label: 'AST', unit: 'U/L' },
  { value: 'platelets', label: 'Platelets', unit: '×10³/µL' },
  { value: 'hemoglobin', label: 'Hemoglobin', unit: 'g/dL' },
  { value: 'fev1_percent', label: 'FEV1 % predicted', unit: '%' },
  { value: 'eosinophils', label: 'Eosinophils', unit: 'cells/µL' },
] as const;

export const VITAL_NAMES = [
  { value: 'bmi', label: 'BMI', unit: 'kg/m²' },
  { value: 'weight_kg', label: 'Weight', unit: 'kg' },
  { value: 'height_cm', label: 'Height', unit: 'cm' },
  { value: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg' },
  { value: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg' },
] as const;

export type LabName = (typeof LAB_NAMES)[number]['value'];
export type VitalName = (typeof VITAL_NAMES)[number]['value'];
export type Sex = 'M' | 'F' | 'X';
export const SEXES: { value: Sex; label: string }[] = [
  { value: 'F', label: 'Female' },
  { value: 'M', label: 'Male' },
  { value: 'X', label: 'Other / X' },
];

export type CriterionRule =
  | { kind: 'age'; min: number | null; max: number | null }
  | { kind: 'sex'; allowed: Sex[] }
  | { kind: 'lab'; name: LabName; min: number | null; max: number | null; withinMonths: number | null }
  | { kind: 'vital'; name: VitalName; min: number | null; max: number | null; withinMonths: number | null };

export type RuleKind = CriterionRule['kind'];
export const RULE_KINDS: { value: RuleKind | ''; label: string }[] = [
  { value: '', label: 'No rule (AI checks it)' },
  { value: 'age', label: 'Age' },
  { value: 'sex', label: 'Sex' },
  { value: 'lab', label: 'Lab value' },
  { value: 'vital', label: 'Vital sign' },
];

/**
 * Diagnosis codes a chart fact can carry (backend criteria.js DIAGNOSIS_CODES:
 * extraction.js CONDITION_CODES minus "other"), with plain labels.
 */
export const DIAGNOSIS_CODES: { value: string; label: string }[] = [
  { value: 't2dm', label: 'Type 2 diabetes' },
  { value: 't1dm', label: 'Type 1 diabetes' },
  { value: 'gdm', label: 'Gestational diabetes' },
  { value: 'prediabetes', label: 'Prediabetes' },
  { value: 'htn', label: 'High blood pressure' },
  { value: 'hld', label: 'High cholesterol' },
  { value: 'obesity', label: 'Obesity' },
  { value: 'mash', label: 'MASH/NASH' },
  { value: 'nafld', label: 'Fatty liver (NAFLD)' },
  { value: 'copd', label: 'COPD' },
  { value: 'asthma', label: 'Asthma' },
  { value: 'gerd', label: 'GERD/reflux' },
  { value: 'oa', label: 'Osteoarthritis' },
  { value: 'ra', label: 'Rheumatoid arthritis' },
  { value: 'psoriasis', label: 'Psoriasis' },
  { value: 'migraine', label: 'Migraine' },
  { value: 'mdd', label: 'Depression' },
  { value: 'anxiety', label: 'Anxiety' },
  { value: 'afib', label: 'Atrial fibrillation' },
  { value: 'cad', label: 'Coronary artery disease' },
  { value: 'hf', label: 'Heart failure' },
  { value: 'stroke', label: 'Stroke' },
  { value: 'dvt', label: 'DVT/blood clot' },
  { value: 'ckd3', label: 'Kidney disease stage 3' },
  { value: 'ckd4', label: 'Kidney disease stage 4' },
  { value: 'alzheimers', label: "Alzheimer's" },
  { value: 'osteoporosis', label: 'Osteoporosis' },
  { value: 'hypothyroidism', label: 'Underactive thyroid' },
  { value: 'breast_cancer', label: 'Breast cancer' },
  { value: 'prostate_cancer', label: 'Prostate cancer' },
  { value: 'colon_cancer', label: 'Colon cancer' },
  { value: 'lung_cancer', label: 'Lung cancer' },
];

export function diagnosisLabel(code: string): string {
  return DIAGNOSIS_CODES.find((d) => d.value === code)?.label ?? code.replace(/_/g, ' ');
}

export interface Criterion {
  id: string;
  type: 'inclusion' | 'exclusion';
  text: string;
  check: 'code' | 'ai';
  rule: CriterionRule | null;
  /**
   * Inclusion AI criteria only: the diagnosis codes the patient must have.
   * Matching skips the AI (→ Unlikely) for charts that never mention any of
   * them, so dropping this on save makes matching much more expensive. The
   * server empties it for exclusions and code rules.
   */
  conditionCodes?: string[];
  /**
   * Inclusion only: criteria sharing a label are alternatives ("meets ONE of
   * the following"); matching counts the group as met when any member is.
   * Dropping it on save would make every alternative required.
   */
  anyOfGroup?: string | null;
  quote: string | null;
}

/** A group label as the server stores it ("risk_group"), or null. Mirrors criteria.js groupLabel. */
export function cleanGroup(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const clean = v.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  return clean || null;
}

/** "risk_group" → "risk group". */
export function groupLabelText(group: string): string {
  return group.replace(/[_-]+/g, ' ');
}

/** Codes kept as-is (the server filters to the codes it knows), de-duplicated. */
function cleanCodes(codes: unknown): string[] {
  if (!Array.isArray(codes)) return [];
  return [...new Set(codes.filter((c): c is string => typeof c === 'string' && /^[a-z0-9_]{1,40}$/.test(c)))];
}

/** Whether a row can carry required diagnosis codes. */
export function takesConditionCodes(c: { type: 'inclusion' | 'exclusion'; ruleKind?: RuleKind | ''; rule?: CriterionRule | null }): boolean {
  return c.type === 'inclusion' && !(c.ruleKind ?? c.rule?.kind);
}

/** One editor row. Numbers stay as typed text until saved. */
export interface EditableCriterion {
  /** Stable React key for the row (not sent). */
  key: string;
  id: string;
  type: 'inclusion' | 'exclusion';
  text: string;
  quote: string | null;
  ruleKind: RuleKind | '';
  name: string;
  min: string;
  max: string;
  withinMonths: string;
  allowed: Sex[];
  /** Kept on the row even while it's hidden (exclusion / rule), sent only when it applies. */
  conditionCodes: string[];
  /** "Any one of" group label as typed ("" = none); inclusion only. */
  anyOfGroup: string;
}

const LAB_SET = new Set<string>(LAB_NAMES.map((l) => l.value));
const VITAL_SET = new Set<string>(VITAL_NAMES.map((v) => v.value));

const numText = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '');

let keySeq = 0;
export function newRowKey(): string {
  keySeq += 1;
  return `row-${Date.now().toString(36)}-${keySeq}`;
}

export function toEditable(c: Criterion): EditableCriterion {
  const r = c.rule;
  return {
    key: newRowKey(),
    id: c.id,
    type: c.type,
    text: c.text,
    quote: c.quote,
    ruleKind: r?.kind ?? '',
    name: r && (r.kind === 'lab' || r.kind === 'vital') ? r.name : '',
    min: r && r.kind !== 'sex' ? numText(r.min) : '',
    max: r && r.kind !== 'sex' ? numText(r.max) : '',
    withinMonths: r && (r.kind === 'lab' || r.kind === 'vital') ? numText(r.withinMonths) : '',
    allowed: r?.kind === 'sex' ? [...r.allowed] : [],
    conditionCodes: cleanCodes(c.conditionCodes),
    anyOfGroup: c.anyOfGroup ?? '',
  };
}

export function blankCriterion(type: 'inclusion' | 'exclusion' = 'inclusion'): EditableCriterion {
  return { key: newRowKey(), id: '', type, text: '', quote: null, ruleKind: '', name: '', min: '', max: '', withinMonths: '', allowed: [], conditionCodes: [], anyOfGroup: '' };
}

/** "" → null; a number → it; anything else → NaN (an error). */
export function parseNumberInput(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
}

/**
 * One editor row → the stored criterion shape, mirroring the backend's
 * normalizeCriterion (check is "code" exactly when there is a usable rule).
 * Returns an error in plain words for the row instead when it can't be saved.
 */
export function fromEditable(e: EditableCriterion, index: number): { criterion: Criterion } | { error: string } {
  const text = e.text.trim().slice(0, 500);
  if (!text) return { error: 'Write what the criterion checks.' };
  let rule: CriterionRule | null = null;
  if (e.ruleKind) {
    const min = parseNumberInput(e.min);
    const max = parseNumberInput(e.max);
    const within = parseNumberInput(e.withinMonths);
    if ([min, max, within].some((n) => Number.isNaN(n))) return { error: 'Numbers must be plain numbers, like 18 or 7.5.' };
    if (min !== null && max !== null && min > max) return { error: 'The minimum is above the maximum.' };
    if (within !== null && within <= 0) return { error: '"Within months" must be more than 0.' };
    if (e.ruleKind === 'sex') {
      const allowed = e.allowed.filter((s): s is Sex => s === 'M' || s === 'F' || s === 'X');
      if (!allowed.length) return { error: 'Choose at least one sex, or remove the rule.' };
      rule = { kind: 'sex', allowed: [...new Set(allowed)] };
    } else {
      if (min === null && max === null) return { error: 'Give a minimum or a maximum, or remove the rule.' };
      if (e.ruleKind === 'age') rule = { kind: 'age', min, max };
      else if (e.ruleKind === 'lab') {
        if (!LAB_SET.has(e.name)) return { error: 'Choose which lab.' };
        rule = { kind: 'lab', name: e.name as LabName, min, max, withinMonths: within };
      } else {
        if (!VITAL_SET.has(e.name)) return { error: 'Choose which vital sign.' };
        rule = { kind: 'vital', name: e.name as VitalName, min, max, withinMonths: within };
      }
    }
  }
  const id = e.id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || `c${index + 1}`;
  // Mirrors the server: only an inclusion with no code rule keeps its codes.
  const conditionCodes = !rule && e.type === 'inclusion' ? cleanCodes(e.conditionCodes) : [];
  const anyOfGroup = e.type === 'inclusion' ? cleanGroup(e.anyOfGroup) : null;
  return { criterion: { id, type: e.type, text, check: rule ? 'code' : 'ai', rule, conditionCodes, anyOfGroup, quote: e.quote } };
}

/** The whole editor → criteria to PUT (ids made unique), or the first row's error. */
export function normalizeCriteria(rows: EditableCriterion[]): { criteria: Criterion[] } | { error: string; index: number } {
  const out: Criterion[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const r = fromEditable(rows[i], i);
    if ('error' in r) return { error: `Criterion ${i + 1}: ${r.error}`, index: i };
    let id = r.criterion.id;
    let n = 2;
    while (seen.has(id)) id = `${r.criterion.id}_${n++}`;
    seen.add(id);
    out.push({ ...r.criterion, id });
  }
  return { criteria: out };
}

/** Move a row up or down; out-of-range moves return the list unchanged. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** Same checklist (order, type, text, rule)? Quotes don't count. */
export function sameCriteria(a: Criterion[] | null | undefined, b: Criterion[] | null | undefined): boolean {
  const strip = (list: Criterion[] | null | undefined) =>
    JSON.stringify(
      (list ?? []).map((c) => ({
        type: c.type,
        text: c.text.trim(),
        rule: c.rule,
        codes: [...cleanCodes(c.conditionCodes)].sort(),
        group: c.type === 'inclusion' ? cleanGroup(c.anyOfGroup) : null,
      })),
    );
  return strip(a) === strip(b);
}

function range(min: number | null, max: number | null, unit = ''): string {
  const u = unit ? ` ${unit}` : '';
  if (min !== null && max !== null) return `${min}–${max}${u}`;
  if (min !== null) return `at least ${min}${u}`;
  if (max !== null) return `at most ${max}${u}`;
  return '';
}

/** "Age 18–65", "A1C 7–10.5 % within 6 months", "Sex: Female or Male". */
export function ruleSummary(rule: CriterionRule | null): string | null {
  if (!rule) return null;
  if (rule.kind === 'age') return `Age ${range(rule.min, rule.max)}`;
  if (rule.kind === 'sex') {
    return `Sex: ${rule.allowed.map((s) => SEXES.find((x) => x.value === s)?.label ?? s).join(' or ')}`;
  }
  const meta = rule.kind === 'lab' ? LAB_NAMES.find((l) => l.value === rule.name) : VITAL_NAMES.find((v) => v.value === rule.name);
  const within = rule.withinMonths ? ` within ${rule.withinMonths} month${rule.withinMonths === 1 ? '' : 's'}` : '';
  return `${meta?.label ?? rule.name} ${range(rule.min, rule.max, meta?.unit)}${within}`;
}

// MARK: - Studies

export interface StudyDraftInfo {
  model?: string;
  promptVersion?: string;
  skipped?: boolean;
  at?: string;
  suggestedTitle?: string | null;
}

export interface Study {
  id: string;
  name: string;
  sponsor: string | null;
  status: 'draft' | 'active';
  protocolUploaded: boolean;
  draftCriteria: Criterion[];
  draft: StudyDraftInfo | null;
  approvedVersion: number | null;
  radiusMiles: number | null;
  createdAt?: string | null;
  approvedCriteria?: Criterion[];
}

/** "Not approved yet" · "Approved v2" · "Approved v2 · draft has changes". */
export function criteriaStatus(study: Pick<Study, 'approvedVersion' | 'draftCriteria' | 'approvedCriteria'>): string {
  if (!study.approvedVersion) return study.draftCriteria?.length ? 'Draft · not approved yet' : 'No criteria yet';
  const changed = study.approvedCriteria ? !sameCriteria(study.draftCriteria, study.approvedCriteria) : false;
  return `Approved v${study.approvedVersion}${changed ? ' · draft has changes' : ''}`;
}

// MARK: - Jobs

export interface ResearchJob {
  id: string;
  kind: 'extraction' | 'matching' | string;
  status: 'running' | 'done' | 'failed' | string;
  counts: Record<string, number> | null;
}

export const JOB_POLL_MS = 3000;

export function jobRunning(job: Pick<ResearchJob, 'status'> | null | undefined): boolean {
  return job?.status === 'running';
}

/** "120 of 400 patients" while running; a short result line when done. */
export function jobProgressText(job: ResearchJob): string {
  const c = job.counts ?? {};
  const total = c.total ?? 0;
  const handled = (c.done ?? c.matched ?? 0) + (c.skipped ?? 0) + (c.failed ?? 0);
  if (job.status === 'running') return total ? `${Math.min(handled, total)} of ${total} patients` : 'Starting…';
  if (job.status === 'failed') return 'Stopped with an error. You can start it again; finished patients are kept.';
  if (job.kind === 'matching') {
    return `Done: ${c.likely ?? 0} likely, ${c.possible ?? 0} possible, ${c.unlikely ?? 0} unlikely, ${c.excluded ?? 0} excluded.`;
  }
  const extra = c.needsReview ? `, ${c.needsReview} need review` : '';
  return `Done: ${c.facts ?? 0} facts from ${c.done ?? 0} patients${extra}.`;
}

// MARK: - Facts and source records

export type FactStatus = 'present' | 'denied' | 'past' | 'family' | 'uncertain';
export const FACT_STATUSES: { value: FactStatus; label: string }[] = [
  { value: 'present', label: 'Has it' },
  { value: 'past', label: 'Had it (past)' },
  { value: 'denied', label: 'Does not have it' },
  { value: 'family', label: 'Family history' },
  { value: 'uncertain', label: 'Uncertain' },
];
export const FACT_KINDS = ['condition', 'medication', 'lab', 'vital'] as const;
export type FactKind = (typeof FACT_KINDS)[number];

export interface Fact {
  id: string;
  kind: FactKind | string;
  code: string | null;
  name: string;
  value: number | string | null;
  unit: string | null;
  observedAt: string | null;
  status: FactStatus;
  quote: string | null;
  sourceRecordId: string | null;
  field: string | null;
  confidence: number | null;
  flags: string[];
  /** HIV/STI, mental health, substance use, genetic or reproductive health. */
  sensitive?: boolean;
  source: 'ai' | 'staff';
  verifiedBy: string | null;
}

export interface PatientProfile {
  id: string;
  identity: {
    firstName?: string | null;
    lastName?: string | null;
    middleInitial?: string | null;
    dob?: string | null;
    sex?: string | null;
    phones?: string[] | null;
    email?: string | null;
    zip?: string | null;
  } | null;
  status: string;
  consentSummary: Record<string, unknown> | null;
  /** Where each consent choice came from (import file/column, or a signed form). */
  consentSources?: ConsentSources | null;
  smsConfirmation?: SmsConfirmation | null;
  ageAtImport?: number | null;
  /** Outreach is blocked while a hold has no clearedAt. */
  sensitiveHold?: SensitiveHold | null;
  /** May need a legally authorized representative. */
  cannotConsent?: boolean;
  extraction: {
    status: string;
    promptVersion?: string;
    model?: string;
    at?: string;
    factCount?: number;
    droppedQuotes?: number;
    flagged?: number;
  } | null;
  sourceRecordIds: string[];
  facts: Fact[];
}

export interface SourceRecord {
  id: string;
  kind: string;
  importJobId: string | null;
  rowNumber: number | null;
  patientId: string | null;
  clinicalText: { conditions?: string; medications?: string; notes?: string; labs?: string } | null;
  text: string | null;
  submittedAt: string | null;
}

export function factStatusLabel(s: string): string {
  return FACT_STATUSES.find((x) => x.value === s)?.label ?? s;
}

/** "A1C 8.2 % · 03/14/2026" / "Metformin". */
export function factSummary(f: Pick<Fact, 'name' | 'value' | 'unit' | 'observedAt'>): string {
  const value = f.value === null || f.value === undefined || f.value === '' ? '' : ` ${f.value}${f.unit ? ` ${f.unit}` : ''}`;
  const when = f.observedAt ? ` · ${formatDate(f.observedAt)}` : '';
  return `${f.name}${value}${when}`;
}

/** "YYYY-MM-DD…" → "MM/DD/YYYY" without time-zone shifts. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso;
}

export interface QuoteSplit {
  before: string;
  match: string;
  after: string;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Find `quote` in `text` to highlight it: exact first, then ignoring case
 * and runs of whitespace. null when it isn't there.
 */
export function findQuote(text: string | null | undefined, quote: string | null | undefined): QuoteSplit | null {
  if (!text || !quote || !quote.trim()) return null;
  const q = quote.trim();
  let start = text.indexOf(q);
  let length = q.length;
  if (start < 0) {
    const words = q.split(/\s+/).map(escapeRegExp);
    const m = new RegExp(words.join('\\s+'), 'i').exec(text);
    if (!m) return null;
    start = m.index;
    length = m[0].length;
  }
  return { before: text.slice(0, start), match: text.slice(start, start + length), after: text.slice(start + length) };
}

// MARK: - Matches

export type Tier = 'likely' | 'possible' | 'unlikely' | 'excluded';
export const TIERS: { value: Tier; label: string }[] = [
  { value: 'likely', label: 'Likely' },
  { value: 'possible', label: 'Possible' },
  { value: 'unlikely', label: 'Unlikely' },
  { value: 'excluded', label: 'Excluded' },
];

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'needs_info';
export type CriterionResultStatus = 'met' | 'not_met' | 'unknown' | 'not_mentioned';

export interface CriterionResult {
  criterionId: string;
  status: CriterionResultStatus;
  factIds: string[];
  quote: string | null;
  check: 'code' | 'ai';
  reason: string | null;
}

export interface Match {
  id: string;
  studyId: string;
  patientId: string;
  tier: Tier;
  unknownCount: number;
  consentUnknown: boolean;
  reviewStatus: ReviewStatus;
  reviewReason: string | null;
  stage: string;
  criteriaVersion: number;
  criteriaResults: CriterionResult[];
  patient: { firstName: string | null; lastName: string | null; age: number | null; zip: string | null; textable: boolean } | null;
}

export interface MatchCounts {
  tiers: Record<Tier, number>;
  review: Record<ReviewStatus, number>;
  stages: Record<string, number>;
}

export type StatusTone = 'good' | 'bad' | 'unknown' | 'muted';

export const RESULT_STATUS: Record<CriterionResultStatus, { icon: SFSymbol; label: string; tone: StatusTone }> = {
  met: { icon: 'checkmark.circle.fill', label: 'Met', tone: 'good' },
  not_met: { icon: 'xmark.circle.fill', label: 'Not met', tone: 'bad' },
  unknown: { icon: 'questionmark.circle.fill', label: 'Unknown', tone: 'unknown' },
  not_mentioned: { icon: 'minus.circle', label: 'Not mentioned', tone: 'muted' },
};

/** Icon and words for a result status; anything unexpected reads as unknown. */
export function resultStatusMeta(status: string): { icon: SFSymbol; label: string; tone: StatusTone } {
  return RESULT_STATUS[status as CriterionResultStatus] ?? RESULT_STATUS.unknown;
}

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  pending: 'Needs review',
  approved: 'Approved',
  rejected: 'Rejected',
  needs_info: 'Needs info',
};

export interface ChecklistRow {
  criterionId: string;
  type: 'inclusion' | 'exclusion' | null;
  text: string;
  status: CriterionResultStatus;
  quote: string | null;
  reason: string | null;
  factIds: string[];
}

/**
 * The match's results in the approved checklist's order, with each
 * criterion's text. Results for criteria not in the list come last.
 */
export function checklistRows(criteria: Criterion[] | null | undefined, results: CriterionResult[]): ChecklistRow[] {
  const byId = new Map((criteria ?? []).map((c) => [c.id, c]));
  const order = new Map((criteria ?? []).map((c, i) => [c.id, i]));
  return [...results]
    .sort((a, b) => (order.get(a.criterionId) ?? 1e9) - (order.get(b.criterionId) ?? 1e9))
    .map((r) => {
      const c = byId.get(r.criterionId);
      return {
        criterionId: r.criterionId,
        type: c?.type ?? null,
        text: c?.text ?? `Criterion ${r.criterionId}`,
        status: r.status,
        quote: r.quote ?? null,
        reason: r.reason ?? null,
        factIds: r.factIds ?? [],
      };
    });
}

export function patientName(p: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  const name = [p?.firstName?.trim(), p?.lastName?.trim()].filter(Boolean).join(' ');
  return name || 'Unnamed patient';
}

/** Body for POST /research/matches/:id/review, or a plain error. */
export function reviewBody(
  decision: 'approved' | 'rejected' | 'needs_info',
  reason?: string,
): { body: { decision: string; reason?: string } } | { error: string } {
  const r = (reason ?? '').trim();
  if (decision === 'rejected' && !r) return { error: 'Give a reason for rejecting.' };
  return { body: r ? { decision, reason: r } : { decision } };
}

/** Likely matches still waiting for review: what bulk approve sends. */
export function bulkApprovableIds(matches: Pick<Match, 'id' | 'tier' | 'reviewStatus'>[]): string[] {
  return matches.filter((m) => m.tier === 'likely' && m.reviewStatus === 'pending').map((m) => m.id);
}

// MARK: - Call queue

export type CallOutcome =
  | 'no_answer'
  | 'left_voicemail'
  | 'wrong_number'
  | 'not_interested'
  | 'interested'
  | 'callback'
  | 'do_not_contact';

export const CALL_OUTCOMES: { value: CallOutcome; label: string }[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'not_interested', label: 'Not interested' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'left_voicemail', label: 'Left voicemail' },
  { value: 'callback', label: 'Call back later' },
  { value: 'wrong_number', label: 'Wrong number' },
  { value: 'do_not_contact', label: 'Do not contact' },
];

export interface CallQueueItem {
  id: string;
  patientId: string;
  status: 'open' | 'callback';
  attempts: number;
  lastOutcome: CallOutcome | null;
  callbackAt: string | null;
  needsFollowUp: boolean;
  followUpReason: string | null;
  studies: { studyId: string; tier: Tier; unknownCount: number }[];
  patient: { firstName: string | null; lastName: string | null; phones: string[]; age: number | null } | null;
}

export function outcomeLabel(o: string | null | undefined): string {
  return CALL_OUTCOMES.find((x) => x.value === o)?.label ?? (o || '');
}

/** Body for POST /research/call-queue/:patientId/outcome, or a plain error. */
export function callOutcomeBody(
  outcome: CallOutcome,
  callbackAt?: Date | null,
  studyIds?: string[],
): { body: { outcome: CallOutcome; callbackAt?: string; studyIds?: string[] } } | { error: string } {
  const body: { outcome: CallOutcome; callbackAt?: string; studyIds?: string[] } = { outcome };
  if (outcome === 'callback') {
    if (!callbackAt || Number.isNaN(callbackAt.getTime())) return { error: 'Choose when to call back.' };
    body.callbackAt = callbackAt.toISOString();
  }
  if (studyIds?.length) body.studyIds = studyIds;
  return { body };
}

// MARK: - Funnel

export interface Funnel {
  studyId: string;
  studyName: string;
  stages: { stage: string; count: number; fromPrevious: number | null }[];
  closedReasons: Record<string, number>;
  rejectReasons: Record<string, number>;
  prescreenFailed: number;
  generatedAt: string;
}

const STAGE_LABELS: Record<string, string> = {
  matched: 'Matched',
  approved: 'Approved',
  contacted: 'Contacted',
  responded: 'Responded',
  prescreen_passed: 'Passed prescreen',
  booked: 'Visit booked',
  attended: 'Attended',
  enrolled: 'Enrolled',
};

const CLOSED_REASON_LABELS: Record<string, string> = {
  not_interested: 'Not interested',
  do_not_contact: 'Asked not to be contacted',
  unspecified: 'No reason given',
};

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage.replace(/_/g, ' ');
}

export interface FunnelRow {
  stage: string;
  label: string;
  count: number;
  /** "64% of previous", or '' for the first stage / nothing before. */
  ofPrevious: string;
  /** 0..1 of the first stage, for a bar. */
  share: number;
}

export function funnelRows(funnel: Pick<Funnel, 'stages'>): FunnelRow[] {
  const top = funnel.stages[0]?.count ?? 0;
  return funnel.stages.map((s, i) => ({
    stage: s.stage,
    label: stageLabel(s.stage),
    count: s.count,
    ofPrevious: i === 0 || s.fromPrevious === null || s.fromPrevious === undefined ? '' : `${s.fromPrevious}% of previous`,
    share: top > 0 ? Math.min(1, s.count / top) : 0,
  }));
}

/** Reason counts, most frequent first, with readable labels. */
export function reasonRows(reasons: Record<string, number> | null | undefined): { label: string; count: number }[] {
  return Object.entries(reasons ?? {})
    .filter(([, n]) => typeof n === 'number' && n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, n]) => ({ label: CLOSED_REASON_LABELS[k] ?? k, count: n }));
}

/** "funnel-<study name>-2026-12-12.csv", safe for any file system. */
export function funnelFileName(studyName: string, now: Date = new Date()): string {
  const slug = studyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'study';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `funnel-${slug}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}

/** Quick callback times for the phone picker, in local time, all in the future. */
export function callbackPresets(now: Date): { label: string; at: Date }[] {
  const at = (daysAhead: number, hour: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, hour, 0, 0, 0);
    return d;
  };
  const out: { label: string; at: Date }[] = [{ label: 'In 1 hour', at: new Date(now.getTime() + 60 * 60 * 1000) }];
  if (now.getHours() < 15) out.push({ label: 'Today at 4 PM', at: at(0, 16) });
  out.push(
    { label: 'Tomorrow at 9 AM', at: at(1, 9) },
    { label: 'Tomorrow at 1 PM', at: at(1, 13) },
    { label: 'Tomorrow at 5 PM', at: at(1, 17) },
    { label: 'In 2 days at 10 AM', at: at(2, 10) },
  );
  return out;
}

/** Local Date → "YYYY-MM-DDTHH:MM" for <input type="datetime-local">. */
export function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:MM" (local) → Date, or null when it isn't one. */
export function fromDateTimeLocal(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Tue 12/15, 2:30 PM" for a callback time. */
export function formatCallback(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const h = d.getHours() % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${days[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}, ${h}:${mm} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}
