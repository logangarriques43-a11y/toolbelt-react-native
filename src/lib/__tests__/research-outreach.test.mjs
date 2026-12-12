// Run with `npm test` (node:test + --experimental-strip-types; no extra deps).
// research-outreach.ts has only type-only imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addOption,
  blockedSummary,
  conditionOrderProblems,
  consentBodyProblems,
  consentBodyToSend,
  draftProblems,
  formBaseUrlFrom,
  formPublicUrl,
  groupConsentTexts,
  groupTemplates,
  insertPlaceholder,
  isValidFormSlug,
  manualStatuses,
  matchIdFor,
  moveField,
  nextWindowText,
  optionInUse,
  optionValueFrom,
  removeField,
  removeOption,
  restoreField,
  slugFromTitle,
  templateContentProblems,
  templateStatusText,
  turnOffProblem,
  updateField,
  updateStep,
  worstCaseLength,
} from '../research-outreach.ts';

// A small schema shaped like the backend templates.
function schema() {
  return {
    kind: 'prescreen',
    title: 'Prescreen',
    steps: [
      {
        id: 'about',
        title: 'About you',
        fields: [
          { id: 'firstName', type: 'shortText', label: 'First name', required: true, mapTo: 'identity.firstName' },
          { id: 'lastName', type: 'shortText', label: 'Last name', required: true, mapTo: 'identity.lastName' },
          {
            id: 'diabetes',
            type: 'singleChoice',
            label: 'Do you have diabetes?',
            options: [
              { value: 'type1', label: 'Type 1' },
              { value: 'type2', label: 'Type 2' },
              { value: 'none', label: 'No' },
            ],
            passIf: { in: ['type2'] },
          },
          { id: 'years', type: 'number', label: 'For how many years?', showIf: { field: 'diabetes', equals: 'type2' } },
          { id: 'notes', type: 'longText', label: 'Anything else?', help: 'Optional' },
        ],
      },
      {
        id: 'consentStep',
        title: 'Consent',
        fields: [
          { id: 'consent', type: 'consentBlock', consentTextId: null },
          { id: 'signature', type: 'signature', label: 'Sign' },
        ],
      },
    ],
  };
}

// MARK: - schema editor transforms

test('updateField patches one question and drops blank help text', () => {
  const s = schema();
  const next = updateField(s, 0, 4, { label: 'Notes', help: '  ' });
  assert.equal(next.steps[0].fields[4].label, 'Notes');
  assert.equal('help' in next.steps[0].fields[4], false);
  assert.equal(s.steps[0].fields[4].label, 'Anything else?'); // not mutated
  assert.equal(updateField(s, 0, 99, { label: 'x' }), s);
});

test('updateStep edits titles and drops a blank description', () => {
  const next = updateStep(schema(), 0, { title: 'You', description: 'A few questions' });
  assert.equal(next.steps[0].title, 'You');
  assert.equal(next.steps[0].description, 'A few questions');
  assert.equal('description' in updateStep(next, 0, { description: ' ' }).steps[0], false);
});

test('moveField reorders but never puts a question above one it depends on', () => {
  const s = schema();
  const ok = moveField(s, 0, 0, 1);
  assert.deepEqual(ok.schema.steps[0].fields.map((f) => f.id), ['lastName', 'firstName', 'diabetes', 'years', 'notes']);
  const bad = moveField(s, 0, 3, 2); // "years" above "diabetes", which it depends on
  assert.match(bad.error, /must come before/);
  const bad2 = moveField(s, 0, 2, 4); // "diabetes" below "years"
  assert.match(bad2.error, /must come before/);
  assert.equal(moveField(s, 0, 0, 0).schema, s);
  assert.match(moveField(s, 1, 1, 0).error, /signature must come after/);
});

test('turning questions off respects dependencies and the consent pair', () => {
  const s = schema();
  assert.match(turnOffProblem(s, 'diabetes'), /depends on this question/);
  assert.match(turnOffProblem(s, 'consent'), /stay on/);
  assert.match(turnOffProblem(s, 'signature'), /stay on/);
  assert.equal(turnOffProblem(s, 'notes'), null);
  const r = removeField(s, 'notes');
  assert.deepEqual(r.schema.steps[0].fields.map((f) => f.id), ['firstName', 'lastName', 'diabetes', 'years']);
  assert.deepEqual(r.removed, { stepId: 'about', index: 4, field: s.steps[0].fields[4] });
  const back = restoreField(r.schema, r.removed);
  assert.deepEqual(back.steps[0].fields.map((f) => f.id), s.steps[0].fields.map((f) => f.id));
  assert.equal(restoreField(back, r.removed), back); // already there
  assert.match(removeField(s, 'missing').error, /not found/);
});

test('a section keeps at least one question', () => {
  const s = { kind: 'custom', title: 'T', steps: [{ id: 'a', title: 'A', fields: [{ id: 'q', type: 'shortText', label: 'Q' }] }] };
  assert.match(turnOffProblem(s, 'q'), /at least one/);
});

test('options: values from labels, add, and remove unless a rule uses them', () => {
  assert.equal(optionValueFrom('Type 2 diabetes!', []), 'type_2_diabetes');
  assert.equal(optionValueFrom('Type 2', ['type_2']), 'type_2_2');
  assert.equal(optionValueFrom('***', []), 'option');
  assert.equal(optionValueFrom('Ñandú', []), 'nandu');
  const s = schema();
  const added = addOption(s, 0, 2, 'Prediabetes');
  assert.deepEqual(added.steps[0].fields[2].options.at(-1), { value: 'prediabetes', label: 'Prediabetes' });
  assert.equal(addOption(s, 0, 2, '  '), s);
  assert.equal(optionInUse(s, 'diabetes', 'type2'), true); // showIf + passIf
  assert.equal(optionInUse(s, 'diabetes', 'type1'), false);
  assert.match(removeOption(s, 0, 2, 'type2').error, /uses this option/);
  assert.deepEqual(removeOption(s, 0, 2, 'type1').schema.steps[0].fields[2].options.map((o) => o.value), ['type2', 'none']);
});

test('conditionOrderProblems and draftProblems', () => {
  assert.deepEqual(conditionOrderProblems(schema()), []);
  const s = schema();
  s.steps[0].fields[0].label = ' ';
  s.steps[1].title = '';
  const problems = draftProblems(s);
  assert.ok(problems.some((p) => /needs a label/.test(p)));
  assert.ok(problems.some((p) => /Section 2 needs a title/.test(p)));
  const nested = schema();
  nested.steps[0].showIf = { any: [{ field: 'years', min: 1 }] };
  assert.match(conditionOrderProblems(nested)[0], /Section "About you" depends/);
});

// MARK: - URLs and slugs

test('formBaseUrlFrom strips /api/v1 for the health cell only', () => {
  assert.equal(formBaseUrlFrom({ cell: 'health', apiBaseUrl: 'https://health-api.toolbelt.tools/api/v1' }), 'https://health-api.toolbelt.tools');
  assert.equal(formBaseUrlFrom({ cell: 'health', apiBaseUrl: 'https://health-api.toolbelt.tools/api/' }), 'https://health-api.toolbelt.tools');
  assert.equal(formBaseUrlFrom({ cell: 'standard', apiBaseUrl: null }), null);
  assert.equal(formBaseUrlFrom({ cell: 'health', apiBaseUrl: null }), null);
  assert.equal(formBaseUrlFrom(undefined), null);
  assert.equal(formBaseUrlFrom({ cell: 'health', apiBaseUrl: 'https://health-api.toolbelt.tools/other/path' }), null);
});

test('formPublicUrl adds the token and source', () => {
  const base = 'https://health-api.toolbelt.tools';
  assert.equal(formPublicUrl(base, 'diabetes-registry'), `${base}/f/diabetes-registry`);
  assert.equal(formPublicUrl(base, 'diabetes-registry', { src: 'qr' }), `${base}/f/diabetes-registry?src=qr`);
  assert.equal(formPublicUrl(base, 'pre', { t: 'a+b/c', src: 'sms' }), `${base}/f/pre?t=a%2Bb%2Fc&src=sms`);
});

test('slugs', () => {
  assert.equal(slugFromTitle('Diabetes Registry — Miami!'), 'diabetes-registry-miami');
  assert.equal(isValidFormSlug('diabetes-registry'), true);
  assert.equal(isValidFormSlug('ab'), false);
  assert.equal(isValidFormSlug('-abc'), false);
  assert.equal(isValidFormSlug('Abc'), false);
  assert.equal(matchIdFor('study1', 'pat9'), 'study1_pat9');
});

// MARK: - consent texts

const goodBody = {
  consent: 'I agree to join the registry.',
  futureStudies: 'Contact me about future studies.',
  email: 'You may email me.',
  sms: 'Up to 4 msgs per month. Msg & data rates may apply. Reply STOP to opt out.',
  esignDisclosure: 'You can sign on paper instead.',
  esignAccept: 'I agree to sign electronically.',
};

test('consentBodyProblems mirrors the server', () => {
  assert.deepEqual(consentBodyProblems(goodBody), []);
  assert.deepEqual(consentBodyProblems(goodBody, { forApproval: true }), []);
  assert.ok(consentBodyProblems({ ...goodBody, consent: ' ' }).some((p) => /Consent is required/.test(p)));
  const sms = consentBodyProblems({ ...goodBody, sms: 'Texts about studies.' }, { forApproval: true });
  assert.equal(sms.length, 3);
  assert.deepEqual(consentBodyProblems({ ...goodBody, signatureNameLabel: '' }), []); // optional, blank is fine
  assert.ok(consentBodyProblems({ ...goodBody, esignAccept: 'x'.repeat(501) }).some((p) => /longer than 500/.test(p)));
});

test('consentBodyToSend drops blank optional parts and unknown keys', () => {
  assert.deepEqual(consentBodyToSend({ ...goodBody, signatureNameLabel: ' ', signatureDateLabel: 'Date', extra: 'x' }), {
    ...goodBody,
    signatureDateLabel: 'Date',
  });
});

test('groupConsentTexts groups versions newest first', () => {
  const groups = groupConsentTexts([
    { id: 'a1', key: 'k', title: 'Registry', version: 1, status: 'approved' },
    { id: 'a2', key: 'k', title: 'Registry', version: 2, status: 'draft' },
    { id: 'b1', key: 'j', title: 'Annual', version: 1, status: 'draft' },
  ]);
  assert.deepEqual(groups.map((g) => [g.title, g.versions.map((v) => v.id)]), [
    ['Annual', ['b1']],
    ['Registry', ['a2', 'a1']],
  ]);
});

// MARK: - templates

test('templateContentProblems mirrors outreachPolicy.validateTemplateContent', () => {
  assert.deepEqual(templateContentProblems({ channel: 'sms', body: 'Hi {patientFirstName}, {siteName} here. {link} {optOutText}' }), []);
  assert.ok(templateContentProblems({ channel: 'sms', body: 'Hi there' }).includes('Text templates must include {optOutText}'));
  assert.ok(templateContentProblems({ channel: 'sms', body: 'Hi {name} {optOutText}' }).some((p) => /not allowed: \{name\}/.test(p)));
  assert.ok(templateContentProblems({ channel: 'sms', body: 'Hi } {optOutText}' }).some((p) => /isn't part of a placeholder/.test(p)));
  const long = `${'x'.repeat(260)} {link} {optOutText}`;
  assert.ok(templateContentProblems({ channel: 'sms', body: long }).some((p) => /run past 320/.test(p)));
  assert.ok(templateContentProblems({ channel: 'email', body: 'Hello' }).includes('Email templates need a subject'));
  assert.deepEqual(templateContentProblems({ channel: 'email', subject: 'News from {siteName}', body: 'Hello' }), []);
  assert.ok(templateContentProblems({ channel: 'call', subject: 'x', body: 'Script' }).includes('Only email templates have a subject'));
  assert.ok(templateContentProblems({ channel: 'call', body: ' ' }).includes('Body is required'));
});

test('worstCaseLength fills placeholders at their longest', () => {
  assert.equal(worstCaseLength('{siteName}'), 40);
  assert.equal(worstCaseLength('Hi {patientFirstName}!'), 4 + 20);
  assert.equal(worstCaseLength('{unknown}'), 0);
});

test('insertPlaceholder at the cursor, with a space when needed', () => {
  assert.deepEqual(insertPlaceholder('Hi', 'patientFirstName'), { text: 'Hi {patientFirstName}', cursor: 21 });
  assert.deepEqual(insertPlaceholder('Hi ', 'link'), { text: 'Hi {link}', cursor: 9 });
  assert.deepEqual(insertPlaceholder('Hello world', 'siteName', { start: 5, end: 5 }), { text: 'Hello {siteName} world', cursor: 16 });
  assert.deepEqual(insertPlaceholder('', 'link'), { text: '{link}', cursor: 6 });
});

test('groupTemplates and status text', () => {
  const t = (over) => ({ id: 'a', version: 1, name: 'Intro', channel: 'sms', subject: null, body: 'b', studyId: null, status: 'draft', ...over });
  const [g] = groupTemplates([t({ version: 1, status: 'active' }), t({ version: 2, status: 'draft' })]);
  assert.equal(g.latest.version, 2);
  assert.equal(g.active.version, 1);
  assert.equal(templateStatusText(g), 'Draft v2 · v1 active');
  assert.equal(templateStatusText(groupTemplates([t({ status: 'active', version: 3 })])[0]), 'Active v3');
  assert.equal(templateStatusText(groupTemplates([t({})])[0]), 'Draft v1');
});

// MARK: - outreach plan

test('manualStatuses per channel', () => {
  assert.deepEqual(manualStatuses('sms').map((s) => s.status), ['sent']);
  assert.deepEqual(manualStatuses('email').map((s) => s.status), ['sent']);
  assert.deepEqual(manualStatuses('call').map((s) => s.status), ['connected', 'no_answer', 'voicemail']);
});

test('nextWindowText only when the window is in the future', () => {
  const now = new Date('2026-12-12T03:00:00Z');
  const text = nextWindowText({ nextWindowStart: '2026-12-12T13:00:00.000Z', timeZone: 'America/New_York' }, now);
  assert.match(text, /^Texts and calls can go out from Sat, 12\/12, 8:00\s?AM \(America\/New_York\)\.$/);
  assert.equal(nextWindowText({ nextWindowStart: now.toISOString(), timeZone: 'America/New_York' }, now), null);
  assert.equal(nextWindowText({ nextWindowStart: null, timeZone: 'America/New_York' }, now), null);
});

test('blockedSummary counts reasons', () => {
  assert.deepEqual(
    blockedSummary([
      { matchId: 'a', reason: 'No text consent on file' },
      { matchId: 'b', reason: 'Patient is marked do not contact' },
      { matchId: 'c', reason: 'No text consent on file' },
    ]),
    [
      { reason: 'No text consent on file', count: 2 },
      { reason: 'Patient is marked do not contact', count: 1 },
    ],
  );
});
