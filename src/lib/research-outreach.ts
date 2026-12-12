/**
 * Research forms, consent wording, message templates and outreach planning:
 * types for the backend contract and the pure rules the screens use. Backend
 * (health cell): services/research/forms/{formService,schema,linkTokenStore}.js,
 * services/research/{templateService,outreachService,outreachPolicy}.js.
 *
 * The server is always the authority; the checks here mirror it so the
 * coordinator sees problems while typing.
 *
 * Type-only imports, so Node's test runner loads it directly
 * (src/lib/__tests__/research-outreach.test.mjs).
 */

import type { CellRoute } from '@/lib/cell-routing';

// MARK: - Consent texts

export const CONSENT_PARTS = [
  { key: 'consent', label: 'Consent', help: 'The consent itself, exactly as your lawyer wrote it.', max: 20000, required: true, multiline: true },
  { key: 'futureStudies', label: 'Checkbox: future studies', help: 'Agreeing to be contacted about future studies.', max: 2000, required: true, multiline: true },
  { key: 'email', label: 'Checkbox: email', help: 'Agreeing to email.', max: 2000, required: true, multiline: true },
  {
    key: 'sms',
    label: 'Checkbox: text messages',
    help: 'Must state the message frequency, "Msg & data rates may apply" and "Reply STOP to opt out".',
    max: 2000,
    required: true,
    multiline: true,
  },
  { key: 'esignDisclosure', label: 'E-signature disclosure', help: 'Shown before signing.', max: 10000, required: true, multiline: true },
  { key: 'esignAccept', label: 'Checkbox: agree to sign electronically', help: '', max: 500, required: true, multiline: false },
  { key: 'signatureNameLabel', label: 'Signature name label (optional)', help: 'e.g. "Type your full legal name".', max: 200, required: false, multiline: false },
  { key: 'signatureDateLabel', label: 'Signature date label (optional)', help: 'e.g. "Today\'s date".', max: 200, required: false, multiline: false },
] as const;

export type ConsentPartKey = (typeof CONSENT_PARTS)[number]['key'];
export type ConsentBody = Partial<Record<ConsentPartKey, string>>;

export interface ConsentText {
  id: string;
  key: string;
  title: string;
  version: number;
  previousId: string | null;
  status: 'draft' | 'approved';
  body: ConsentBody;
  bodySha256: string | null;
  approvedBy: string | null;
  approvedAt: unknown;
  createdAt: unknown;
}

/**
 * Mirrors formService.consentBodyErrors. `forApproval` adds the text-message
 * wording checks. Blank optional parts are left out of the body to send.
 */
export function consentBodyProblems(body: ConsentBody, { forApproval = false } = {}): string[] {
  const errors: string[] = [];
  for (const part of CONSENT_PARTS) {
    const value = body[part.key];
    if ((value === undefined || !value.trim()) && !part.required) continue;
    if (typeof value !== 'string' || !value.trim()) errors.push(`${part.label} is required`);
    else if (value.length > part.max) errors.push(`${part.label} is longer than ${part.max.toLocaleString('en-US')} characters`);
  }
  if (forApproval && typeof body.sms === 'string') {
    if (!/msg\s*(&|and)\s*data\s+rates\s+may\s+apply/i.test(body.sms)) errors.push('Text messages checkbox must say "Msg & data rates may apply"');
    if (!/reply\s+stop/i.test(body.sms)) errors.push('Text messages checkbox must say "Reply STOP to opt out"');
    if (!/frequen|per\s+(day|week|month)|\/\s*(day|week|month)|up\s+to\s+\d+/i.test(body.sms)) {
      errors.push('Text messages checkbox must state how often messages are sent');
    }
  }
  return errors;
}

/** The body to send: known parts only, blank optional parts dropped. */
export function consentBodyToSend(body: ConsentBody): ConsentBody {
  const out: ConsentBody = {};
  for (const part of CONSENT_PARTS) {
    const v = body[part.key];
    if (typeof v !== 'string') continue;
    if (!part.required && !v.trim()) continue;
    out[part.key] = v;
  }
  return out;
}

/** Versions of one consent wording (same key), newest first. */
export function groupConsentTexts(list: ConsentText[]): { key: string; title: string; versions: ConsentText[] }[] {
  const byKey = new Map<string, ConsentText[]>();
  for (const t of list) byKey.set(t.key, [...(byKey.get(t.key) ?? []), t]);
  return [...byKey.entries()]
    .map(([key, versions]) => {
      const sorted = [...versions].sort((a, b) => b.version - a.version);
      return { key, title: sorted[0].title, versions: sorted };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

// MARK: - Forms

export type FormKind = 'registryIntake' | 'prescreen' | 'contactPreferences' | 'custom';

export const FORM_TEMPLATES: { value: Exclude<FormKind, 'custom'>; label: string; detail: string }[] = [
  { value: 'registryIntake', label: 'Registry sign-up', detail: 'People join your research registry: contact details, health background, consent.' },
  { value: 'prescreen', label: 'Prescreen', detail: 'Short eligibility questions for one study, sent as a personal link.' },
  { value: 'contactPreferences', label: 'Contact preferences', detail: 'Patients update how they want to be contacted.' },
];

export const FORM_KIND_LABELS: Record<FormKind, string> = {
  registryIntake: 'Registry sign-up',
  prescreen: 'Prescreen',
  contactPreferences: 'Contact preferences',
  custom: 'Custom',
};

export const FIELD_TYPE_LABELS: Record<string, string> = {
  shortText: 'Short answer',
  longText: 'Long answer',
  email: 'Email',
  phone: 'Phone',
  dob: 'Date of birth',
  number: 'Number',
  singleChoice: 'One choice',
  multiChoice: 'Several choices',
  dropdown: 'Dropdown',
  yesNo: 'Yes / no',
  zip: 'ZIP code',
  conditionChecklist: 'Conditions checklist',
  medicationList: 'Medication list',
  consentBlock: 'Consent',
  signature: 'Signature',
};

/** Field types that have options to edit. */
export const OPTION_TYPES = new Set(['singleChoice', 'multiChoice', 'dropdown', 'conditionChecklist']);

export interface FormOption {
  value: string;
  label: string;
}

export interface FormCondition {
  field?: string;
  all?: FormCondition[];
  any?: FormCondition[];
  [op: string]: unknown;
}

export interface FormField {
  id: string;
  type: string;
  label?: string;
  help?: string;
  required?: boolean;
  showIf?: FormCondition;
  requireIf?: FormCondition;
  passIf?: FormCondition;
  mapTo?: string;
  options?: FormOption[];
  consentTextId?: string | null;
  [key: string]: unknown;
}

export interface FormStep {
  id: string;
  title: string;
  description?: string;
  showIf?: FormCondition;
  fields: FormField[];
}

export interface FormSchema {
  kind: FormKind;
  title: string;
  intro?: string;
  siteName?: string;
  thankYou?: string;
  steps: FormStep[];
}

export interface ResearchForm {
  id: string;
  title: string;
  kind: FormKind;
  status: 'draft' | 'published' | 'unpublished';
  slug: string | null;
  publishedVersion: number | null;
  draftSchema: FormSchema;
}

/** Field ids a condition points at (all/any included). */
export function conditionFields(cond: FormCondition | undefined | null): string[] {
  if (!cond || typeof cond !== 'object') return [];
  const out: string[] = [];
  if (typeof cond.field === 'string') out.push(cond.field);
  for (const list of [cond.all, cond.any]) if (Array.isArray(list)) for (const c of list) out.push(...conditionFields(c));
  return out;
}

/**
 * Conditions must point at a question that comes earlier (the backend
 * rejects anything else). Returns plain problems, empty when the order works.
 */
export function conditionOrderProblems(schema: FormSchema): string[] {
  const problems: string[] = [];
  const earlier = new Set<string>();
  const labelOf = (f: FormField) => f.label || FIELD_TYPE_LABELS[f.type] || f.id;
  for (const step of schema.steps) {
    for (const ref of conditionFields(step.showIf)) {
      if (!earlier.has(ref)) problems.push(`Section "${step.title}" depends on a question that must come before it`);
    }
    for (const field of step.fields) {
      for (const ref of [...conditionFields(field.showIf), ...conditionFields(field.requireIf)]) {
        if (!earlier.has(ref)) problems.push(`"${labelOf(field)}" depends on a question that must come before it`);
      }
      if (field.type !== 'consentBlock' && field.type !== 'signature') earlier.add(field.id);
    }
  }
  return [...new Set(problems)];
}

function cloneSchema(schema: FormSchema): FormSchema {
  return JSON.parse(JSON.stringify(schema)) as FormSchema;
}

/** Replace parts of one field. */
export function updateField(schema: FormSchema, stepIndex: number, fieldIndex: number, patch: Partial<FormField>): FormSchema {
  const next = cloneSchema(schema);
  const field = next.steps[stepIndex]?.fields[fieldIndex];
  if (!field) return schema;
  for (const [k, v] of Object.entries(patch)) {
    // Blank optional text is removed rather than sent empty (the server
    // rejects empty strings).
    if (v === undefined || (typeof v === 'string' && !v.trim() && (k === 'help' || (k === 'label' && field.type === 'consentBlock')))) {
      delete field[k];
    } else {
      field[k] = v;
    }
  }
  return next;
}

export function updateStep(schema: FormSchema, stepIndex: number, patch: { title?: string; description?: string }): FormSchema {
  const next = cloneSchema(schema);
  const step = next.steps[stepIndex];
  if (!step) return schema;
  if (patch.title !== undefined) step.title = patch.title;
  if (patch.description !== undefined) {
    if (patch.description.trim()) step.description = patch.description;
    else delete step.description;
  }
  return next;
}

/** Move a question within its section; refused when it would break a condition. */
export function moveField(schema: FormSchema, stepIndex: number, from: number, to: number): { schema: FormSchema } | { error: string } {
  const fields = schema.steps[stepIndex]?.fields;
  if (!fields || from < 0 || to < 0 || from >= fields.length || to >= fields.length || from === to) return { schema };
  const next = cloneSchema(schema);
  const list = next.steps[stepIndex].fields;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
  const before = new Set(conditionOrderProblems(schema));
  const problems = conditionOrderProblems(next).filter((p) => !before.has(p));
  if (problems.length) return { error: `Can't move it there: ${problems[0]}.` };
  const pair = consentOrderProblem(next);
  if (pair && !consentOrderProblem(schema)) return { error: pair };
  return { schema: next };
}

function consentOrderProblem(schema: FormSchema): string | null {
  let consentSeen = false;
  for (const step of schema.steps) {
    for (const f of step.fields) {
      if (f.type === 'consentBlock') consentSeen = true;
      if (f.type === 'signature' && !consentSeen) return 'The signature must come after the consent.';
    }
  }
  return null;
}

/** Why this question can't be turned off, or null. */
export function turnOffProblem(schema: FormSchema, fieldId: string): string | null {
  let field: FormField | undefined;
  let fieldCount = 0;
  let stepOfField: FormStep | undefined;
  for (const step of schema.steps) {
    for (const f of step.fields) {
      if (f.id === fieldId) {
        field = f;
        stepOfField = step;
      }
    }
  }
  if (!field || !stepOfField) return 'Question not found.';
  fieldCount = stepOfField.fields.length;
  if (field.type === 'consentBlock' || field.type === 'signature') return 'Consent and signature go together and stay on.';
  if (fieldCount <= 1) return 'A section needs at least one question.';
  for (const step of schema.steps) {
    if (conditionFields(step.showIf).includes(fieldId)) return `Section "${step.title}" depends on this question.`;
    for (const f of step.fields) {
      if (f.id !== fieldId && [...conditionFields(f.showIf), ...conditionFields(f.requireIf)].includes(fieldId)) {
        return `"${f.label || f.id}" depends on this question.`;
      }
    }
  }
  return null;
}

/** Turn a question off (removed from the draft when saved). */
export function removeField(schema: FormSchema, fieldId: string): { schema: FormSchema; removed: { stepId: string; index: number; field: FormField } } | { error: string } {
  const problem = turnOffProblem(schema, fieldId);
  if (problem) return { error: problem };
  const next = cloneSchema(schema);
  for (const step of next.steps) {
    const index = step.fields.findIndex((f) => f.id === fieldId);
    if (index >= 0) {
      const [field] = step.fields.splice(index, 1);
      return { schema: next, removed: { stepId: step.id, index, field } };
    }
  }
  return { error: 'Question not found.' };
}

/** Turn a question back on, where it was (or at the end of its section). */
export function restoreField(schema: FormSchema, removed: { stepId: string; index: number; field: FormField }): FormSchema {
  const next = cloneSchema(schema);
  const step = next.steps.find((s) => s.id === removed.stepId) ?? next.steps[next.steps.length - 1];
  if (!step || step.fields.some((f) => f.id === removed.field.id)) return schema;
  step.fields.splice(Math.min(removed.index, step.fields.length), 0, JSON.parse(JSON.stringify(removed.field)) as FormField);
  return next;
}

/** An option value from its label: lowercase letters/digits/_, unique in the list. */
export function optionValueFrom(label: string, existing: string[]): string {
  const base =
    label
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || 'option';
  let value = base;
  let n = 2;
  while (existing.includes(value)) value = `${base}_${n++}`;
  return value;
}

function conditionMentionsValue(cond: FormCondition | undefined, fieldId: string | null, value: string): boolean {
  if (!cond || typeof cond !== 'object') return false;
  if (Array.isArray(cond.all) && cond.all.some((c) => conditionMentionsValue(c, fieldId, value))) return true;
  if (Array.isArray(cond.any) && cond.any.some((c) => conditionMentionsValue(c, fieldId, value))) return true;
  if (fieldId !== null && cond.field !== fieldId) return false;
  for (const op of ['equals', 'notEquals', 'includes', 'excludes']) if (cond[op] === value) return true;
  return Array.isArray(cond.in) && cond.in.includes(value);
}

/** True when a condition (or the field's own pass rule) tests this option. */
export function optionInUse(schema: FormSchema, fieldId: string, value: string): boolean {
  for (const step of schema.steps) {
    if (conditionMentionsValue(step.showIf, fieldId, value)) return true;
    for (const f of step.fields) {
      if (conditionMentionsValue(f.showIf, fieldId, value) || conditionMentionsValue(f.requireIf, fieldId, value)) return true;
      if (f.id === fieldId && conditionMentionsValue(f.passIf, null, value)) return true;
    }
  }
  return false;
}

export function addOption(schema: FormSchema, stepIndex: number, fieldIndex: number, label: string): FormSchema {
  const field = schema.steps[stepIndex]?.fields[fieldIndex];
  if (!field || !label.trim()) return schema;
  const options = field.options ?? [];
  const value = optionValueFrom(label, options.map((o) => o.value));
  return updateField(schema, stepIndex, fieldIndex, { options: [...options, { value, label: label.trim() }] });
}

export function removeOption(schema: FormSchema, stepIndex: number, fieldIndex: number, value: string): { schema: FormSchema } | { error: string } {
  const field = schema.steps[stepIndex]?.fields[fieldIndex];
  if (!field?.options) return { schema };
  if (optionInUse(schema, field.id, value)) return { error: 'Another question or the pass rule uses this option, so it stays.' };
  if (field.options.length <= 1) return { error: 'A choice question needs at least one option.' };
  return { schema: updateField(schema, stepIndex, fieldIndex, { options: field.options.filter((o) => o.value !== value) }) };
}

/** Plain problems to fix before saving (the server checks everything else). */
export function draftProblems(schema: FormSchema): string[] {
  const problems: string[] = [];
  if (!schema.title?.trim()) problems.push('The form needs a title.');
  schema.steps.forEach((step, si) => {
    if (!step.title?.trim()) problems.push(`Section ${si + 1} needs a title.`);
    step.fields.forEach((f) => {
      if (f.type !== 'consentBlock' && !f.label?.trim()) problems.push(`A question in "${step.title || `section ${si + 1}`}" needs a label.`);
      if (OPTION_TYPES.has(f.type) && f.options?.some((o) => !o.label.trim())) problems.push(`"${f.label || f.id}" has an option without words.`);
    });
  });
  return [...problems, ...conditionOrderProblems(schema)];
}

/** The consent question's consentTextId (null when the form has no consent). */
export function consentFieldOf(schema: FormSchema): { stepIndex: number; fieldIndex: number; field: FormField } | null {
  for (let si = 0; si < schema.steps.length; si++) {
    const fi = schema.steps[si].fields.findIndex((f) => f.type === 'consentBlock');
    if (fi >= 0) return { stepIndex: si, fieldIndex: fi, field: schema.steps[si].fields[fi] };
  }
  return null;
}

// MARK: - Web addresses

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;

export function isValidFormSlug(slug: string): boolean {
  return SLUG_RE.test(slug);
}

/** A suggested web address from a title: "Diabetes Registry!" → "diabetes-registry". */
export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
}

/**
 * Origin the public form pages are served from: the health cell's API base
 * URL without `/api/v1` (or `/api`). null outside the health cell (forms
 * exist only there) or when the address is unknown.
 */
export function formBaseUrlFrom(route: Pick<CellRoute, 'cell' | 'apiBaseUrl'> | null | undefined): string | null {
  if (!route || route.cell !== 'health' || !route.apiBaseUrl) return null;
  const base = route.apiBaseUrl.replace(/\/+$/, '').replace(/\/api(\/v\d+)?$/, '');
  return /^https:\/\/[^/?#]+$/.test(base) ? base : null;
}

/** `${base}/f/<slug>` plus optional `t` (personal link token) and `src`. */
export function formPublicUrl(base: string, slug: string, params: { t?: string; src?: 'qr' | 'sms' | 'email' | 'website' | 'kiosk' } = {}): string {
  const qs = [
    params.t ? `t=${encodeURIComponent(params.t)}` : null,
    params.src ? `src=${encodeURIComponent(params.src)}` : null,
  ].filter(Boolean);
  return `${base}/f/${encodeURIComponent(slug)}${qs.length ? `?${qs.join('&')}` : ''}`;
}

/** Backend match ids are `${studyId}_${patientId}` (matchService.matchId). */
export function matchIdFor(studyId: string, patientId: string): string {
  return `${studyId}_${patientId}`;
}

// MARK: - Message templates

export type TemplateChannel = 'email' | 'sms' | 'call';
export const TEMPLATE_CHANNELS: { value: TemplateChannel; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'Text message' },
  { value: 'call', label: 'Call script' },
];

export const PLACEHOLDERS: { name: string; label: string; maxLength: number }[] = [
  { name: 'patientFirstName', label: 'Patient first name', maxLength: 20 },
  { name: 'siteName', label: 'Site name', maxLength: 40 },
  { name: 'sitePhone', label: 'Site phone', maxLength: 14 },
  { name: 'link', label: 'Link', maxLength: 40 },
  { name: 'optOutText', label: 'Opt-out line', maxLength: 30 },
];
const ALLOWED = new Set(PLACEHOLDERS.map((p) => p.name));
const MAX_LEN = Object.fromEntries(PLACEHOLDERS.map((p) => [p.name, p.maxLength])) as Record<string, number>;

export const SMS_MAX_LENGTH = 320;
export const EMAIL_SUBJECT_MAX_LENGTH = 150;
export const BODY_MAX_LENGTH: Record<TemplateChannel, number> = { email: 10000, call: 5000, sms: SMS_MAX_LENGTH };

const PLACEHOLDER_RE = /\{([^{}]*)\}/g;

export function placeholdersIn(text: string): string[] {
  return [...String(text || '').matchAll(PLACEHOLDER_RE)].map((m) => m[1]);
}

function placeholderProblems(text: string, label: string): string[] {
  const errors: string[] = [];
  for (const name of new Set(placeholdersIn(text))) {
    if (!ALLOWED.has(name)) errors.push(`${label} uses a placeholder that is not allowed: {${name.slice(0, 30)}}`);
  }
  if (/[{}]/.test(String(text || '').replace(PLACEHOLDER_RE, ''))) errors.push(`${label} has a { or } that isn't part of a placeholder`);
  return errors;
}

/** Length with every placeholder at its longest. */
export function worstCaseLength(text: string): number {
  return String(text || '').replace(PLACEHOLDER_RE, (_m, name: string) => 'x'.repeat(MAX_LEN[name] ?? 0)).length;
}

/** Mirrors outreachPolicy.validateTemplateContent. */
export function templateContentProblems({ channel, subject, body }: { channel: TemplateChannel; subject?: string | null; body: string }): string[] {
  const errors: string[] = [];
  const text = typeof body === 'string' ? body : '';
  if (!text.trim()) errors.push('Body is required');
  else {
    errors.push(...placeholderProblems(text, 'Body'));
    if (text.length > BODY_MAX_LENGTH[channel]) errors.push(`Body is longer than ${BODY_MAX_LENGTH[channel].toLocaleString('en-US')} characters`);
  }
  const subj = typeof subject === 'string' ? subject : '';
  if (channel === 'email') {
    if (!subj.trim()) errors.push('Email templates need a subject');
    else {
      errors.push(...placeholderProblems(subj, 'Subject'));
      if (subj.length > EMAIL_SUBJECT_MAX_LENGTH) errors.push(`Subject is longer than ${EMAIL_SUBJECT_MAX_LENGTH} characters`);
    }
  } else if (subj.trim()) {
    errors.push('Only email templates have a subject');
  }
  if (channel === 'sms' && text.trim()) {
    if (!placeholdersIn(text).includes('optOutText')) errors.push('Text templates must include {optOutText}');
    if (worstCaseLength(text) > SMS_MAX_LENGTH) errors.push(`Text could run past ${SMS_MAX_LENGTH} characters once placeholders are filled in`);
  }
  return errors;
}

/** Insert `{name}` at the cursor (or the end), with a space before it when needed. */
export function insertPlaceholder(text: string, name: string, at?: { start: number; end: number }): { text: string; cursor: number } {
  const start = at ? Math.max(0, Math.min(at.start, text.length)) : text.length;
  const end = at ? Math.max(start, Math.min(at.end, text.length)) : text.length;
  const before = text.slice(0, start);
  const token = `${before && !/\s$/.test(before) ? ' ' : ''}{${name}}`;
  return { text: before + token + text.slice(end), cursor: before.length + token.length };
}

export interface MessageTemplate {
  id: string;
  version: number;
  name: string;
  channel: TemplateChannel;
  subject: string | null;
  body: string;
  studyId: string | null;
  status: 'draft' | 'active' | 'retired';
  irbApprovalRef: string | null;
  approvedBy: string | null;
  approvedAt: unknown;
}

export interface TemplateGroup {
  id: string;
  channel: TemplateChannel;
  latest: MessageTemplate;
  active: MessageTemplate | null;
  versions: MessageTemplate[];
}

/** One entry per template: its latest version and the active one. */
export function groupTemplates(list: MessageTemplate[]): TemplateGroup[] {
  const byId = new Map<string, MessageTemplate[]>();
  for (const t of list) byId.set(t.id, [...(byId.get(t.id) ?? []), t]);
  return [...byId.entries()]
    .map(([id, versions]) => {
      const sorted = [...versions].sort((a, b) => b.version - a.version);
      return { id, channel: sorted[0].channel, latest: sorted[0], active: sorted.find((v) => v.status === 'active') ?? null, versions: sorted };
    })
    .sort((a, b) => a.latest.name.localeCompare(b.latest.name));
}

/** "Active v2", "Draft v3 · v2 active", "Draft v1". */
export function templateStatusText(g: TemplateGroup): string {
  if (g.latest.status === 'active') return `Active v${g.latest.version}`;
  if (g.latest.status === 'draft') return g.active ? `Draft v${g.latest.version} · v${g.active.version} active` : `Draft v${g.latest.version}`;
  return `Retired v${g.latest.version}`;
}

// MARK: - Outreach planning

export interface OutreachPlan {
  /** SMS entries carry the number the text must go to (the confirmed one). */
  ready: { matchId: string; patientId: string; phone?: string | null }[];
  blocked: { matchId: string; reason: string; nextAllowedAt?: string }[];
  nextWindowStart: string | null;
  template: { id: string; version: number };
  timeZone: string;
}

/** Statuses a coordinator records by hand per channel ("sent" moves the match to contacted). */
export function manualStatuses(channel: TemplateChannel): { status: string; label: string }[] {
  if (channel === 'call') {
    return [
      { status: 'connected', label: 'Reached them' },
      { status: 'no_answer', label: 'No answer' },
      { status: 'voicemail', label: 'Left voicemail' },
    ];
  }
  return [{ status: 'sent', label: 'Mark as sent' }];
}

/** "Texts and calls can go out from Mon 12/14, 8:00 AM (America/New_York)." or null when now is fine. */
export function nextWindowText(plan: Pick<OutreachPlan, 'nextWindowStart' | 'timeZone'>, now: Date = new Date()): string | null {
  if (!plan.nextWindowStart) return null;
  const at = new Date(plan.nextWindowStart);
  if (Number.isNaN(at.getTime()) || at.getTime() <= now.getTime() + 60_000) return null;
  let when: string;
  try {
    when = new Intl.DateTimeFormat('en-US', {
      timeZone: plan.timeZone,
      weekday: 'short',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(at);
  } catch {
    // An unknown zone name: show the device's clock instead.
    when = at.toLocaleString();
  }
  return `Texts and calls can go out from ${when} (${plan.timeZone}).`;
}

/** Blocked reasons counted, most common first, for a summary line. */
export function blockedSummary(blocked: OutreachPlan['blocked']): { reason: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const b of blocked) counts.set(b.reason, (counts.get(b.reason) ?? 0) + 1);
  return [...counts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}
