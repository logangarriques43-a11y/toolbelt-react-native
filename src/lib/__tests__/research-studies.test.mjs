// Run with `npm test` (node:test + --experimental-strip-types; no extra deps).
// research-studies.ts has only type-only imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  blankCriterion,
  bulkApprovableIds,
  callbackPresets,
  callOutcomeBody,
  checklistRows,
  criteriaStatus,
  DIAGNOSIS_CODES,
  diagnosisLabel,
  factSummary,
  findQuote,
  formatCallback,
  fromDateTimeLocal,
  fromEditable,
  funnelFileName,
  funnelRows,
  jobProgressText,
  moveItem,
  normalizeCriteria,
  parseNumberInput,
  reasonRows,
  resultStatusMeta,
  reviewBody,
  ruleSummary,
  sameCriteria,
  takesConditionCodes,
  toDateTimeLocal,
  toEditable,
} from '../research-studies.ts';

const row = (over = {}) => ({ ...blankCriterion('inclusion'), text: 'Type 2 diabetes', ...over });

// MARK: - criteria editor normalization

test('a row without a rule is an AI check', () => {
  const r = fromEditable(row({ id: 'c1', quote: 'T2DM ≥ 6 months' }), 0);
  assert.deepEqual(r, {
    criterion: { id: 'c1', type: 'inclusion', text: 'Type 2 diabetes', check: 'ai', rule: null, conditionCodes: [], anyOfGroup: null, quote: 'T2DM ≥ 6 months' },
  });
});

test('age, lab, vital and sex rules become code checks', () => {
  assert.deepEqual(fromEditable(row({ ruleKind: 'age', min: '18', max: ' 65 ' }), 0).criterion.rule, { kind: 'age', min: 18, max: 65 });
  assert.deepEqual(fromEditable(row({ ruleKind: 'lab', name: 'a1c', min: '7', max: '10,5', withinMonths: '6' }), 0).criterion, {
    id: 'c1',
    type: 'inclusion',
    text: 'Type 2 diabetes',
    check: 'code',
    rule: { kind: 'lab', name: 'a1c', min: 7, max: 10.5, withinMonths: 6 },
    conditionCodes: [],
    anyOfGroup: null,
    quote: null,
  });
  assert.deepEqual(fromEditable(row({ ruleKind: 'vital', name: 'bmi', min: '', max: '40' }), 0).criterion.rule, {
    kind: 'vital',
    name: 'bmi',
    min: null,
    max: 40,
    withinMonths: null,
  });
  assert.deepEqual(fromEditable(row({ ruleKind: 'sex', allowed: ['F', 'F', 'M'] }), 0).criterion.rule, { kind: 'sex', allowed: ['F', 'M'] });
});

test('rows that cannot be saved explain why', () => {
  assert.match(fromEditable(row({ text: '  ' }), 0).error, /Write what/);
  assert.match(fromEditable(row({ ruleKind: 'age' }), 0).error, /minimum or a maximum/);
  assert.match(fromEditable(row({ ruleKind: 'age', min: 'eighteen' }), 0).error, /plain numbers/);
  assert.match(fromEditable(row({ ruleKind: 'age', min: '70', max: '18' }), 0).error, /above the maximum/);
  assert.match(fromEditable(row({ ruleKind: 'lab', min: '7' }), 0).error, /which lab/);
  assert.match(fromEditable(row({ ruleKind: 'lab', name: 'potassium', min: '7' }), 0).error, /which lab/);
  assert.match(fromEditable(row({ ruleKind: 'vital', name: 'bmi', min: '30', withinMonths: '0' }), 0).error, /more than 0/);
  assert.match(fromEditable(row({ ruleKind: 'sex', allowed: [] }), 0).error, /at least one sex/);
});

test('normalizeCriteria numbers errors by row and makes ids unique', () => {
  const bad = normalizeCriteria([row({ id: 'a' }), row({ text: '' })]);
  assert.equal(bad.index, 1);
  assert.match(bad.error, /^Criterion 2: /);
  const ok = normalizeCriteria([row({ id: 'a' }), row({ id: 'a' }), row({ id: '' }), row({ id: 'bad id!' })]);
  assert.deepEqual(
    ok.criteria.map((c) => c.id),
    ['a', 'a_2', 'c3', 'badid'],
  );
});

test('toEditable round-trips a stored criterion', () => {
  const stored = { id: 'c4', type: 'exclusion', text: 'eGFR below 30', check: 'code', rule: { kind: 'lab', name: 'egfr', min: null, max: 30, withinMonths: 12 }, conditionCodes: [], anyOfGroup: null, quote: 'eGFR < 30' };
  const e = toEditable(stored);
  assert.equal(e.max, '30');
  assert.equal(e.min, '');
  assert.deepEqual(fromEditable(e, 3).criterion, stored);
  assert.notEqual(toEditable(stored).key, e.key);
});

test('conditionCodes survive edit, reorder and save (drafted row → edit text → payload)', () => {
  const drafted = [
    { id: 'c1', type: 'inclusion', text: 'Adults 18-75', check: 'code', rule: { kind: 'age', min: 18, max: 75 }, conditionCodes: [], quote: 'Age 18–75' },
    { id: 'c2', type: 'inclusion', text: 'Type 2 diabetes', check: 'ai', rule: null, conditionCodes: ['t2dm'], quote: 'T2DM' },
    { id: 'c3', type: 'inclusion', text: 'MASH or fatty liver', check: 'ai', rule: null, conditionCodes: ['mash', 'nafld'], quote: 'NASH' },
  ];
  let rows = drafted.map(toEditable);
  rows = rows.map((r) => (r.id === 'c2' ? { ...r, text: 'Type 2 diabetes for at least 6 months' } : r));
  rows = moveItem(rows, 2, 0);
  const out = normalizeCriteria(rows);
  assert.deepEqual(out.criteria.map((c) => [c.id, c.conditionCodes]), [
    ['c3', ['mash', 'nafld']],
    ['c1', []],
    ['c2', ['t2dm']],
  ]);
  assert.equal(out.criteria[2].text, 'Type 2 diabetes for at least 6 months');
});

test('conditionCodes only go out on inclusion AI rows, but the row keeps them', () => {
  const r = toEditable({ id: 'c2', type: 'inclusion', text: 'T2D', check: 'ai', rule: null, conditionCodes: ['t2dm', 't2dm'], quote: null });
  assert.deepEqual(r.conditionCodes, ['t2dm']);
  const asExclusion = { ...r, type: 'exclusion' };
  assert.deepEqual(fromEditable(asExclusion, 0).criterion.conditionCodes, []);
  assert.deepEqual(asExclusion.conditionCodes, ['t2dm']); // still on the row
  assert.deepEqual(fromEditable({ ...asExclusion, type: 'inclusion' }, 0).criterion.conditionCodes, ['t2dm']);
  assert.deepEqual(fromEditable({ ...r, ruleKind: 'age', min: '18' }, 0).criterion.conditionCodes, []);
  assert.deepEqual(toEditable({ id: 'x', type: 'inclusion', text: 'x', check: 'ai', rule: null, quote: null }).conditionCodes, []);
  assert.equal(takesConditionCodes(r), true);
  assert.equal(takesConditionCodes(asExclusion), false);
  assert.equal(takesConditionCodes({ ...r, ruleKind: 'lab' }), false);
  assert.equal(takesConditionCodes({ type: 'inclusion', rule: { kind: 'age', min: 1, max: null } }), false);
});

test('a change in required diagnosis counts as a draft change', () => {
  const a = [{ id: 'c1', type: 'inclusion', text: 'T2D', check: 'ai', rule: null, conditionCodes: ['t2dm'], quote: null }];
  assert.equal(sameCriteria(a, [{ ...a[0], conditionCodes: ['t2dm'] }]), true);
  assert.equal(sameCriteria(a, [{ ...a[0], conditionCodes: ['t2dm', 'prediabetes'] }]), false);
  assert.equal(sameCriteria([{ ...a[0], conditionCodes: undefined }], [{ ...a[0], conditionCodes: [] }]), true);
});

test('diagnosis codes match the backend list and read plainly', () => {
  assert.equal(DIAGNOSIS_CODES.length, 32);
  assert.ok(!DIAGNOSIS_CODES.some((d) => d.value === 'other'));
  assert.equal(diagnosisLabel('nafld'), 'Fatty liver (NAFLD)');
  assert.equal(diagnosisLabel('new_code'), 'new code');
});

test('parseNumberInput', () => {
  assert.equal(parseNumberInput(''), null);
  assert.equal(parseNumberInput(' 7.5 '), 7.5);
  assert.equal(parseNumberInput('7,5'), 7.5);
  assert.equal(parseNumberInput('-2'), -2);
  assert.ok(Number.isNaN(parseNumberInput('7.5.1')));
  assert.ok(Number.isNaN(parseNumberInput('≥7')));
});

test('moveItem reorders and ignores impossible moves', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 1), ['a', 'c', 'b']);
  const list = ['a', 'b'];
  assert.equal(moveItem(list, 0, -1), list);
  assert.equal(moveItem(list, 1, 2), list);
});

test('sameCriteria and criteriaStatus show when the draft moved on', () => {
  const a = [{ id: 'c1', type: 'inclusion', text: 'Adult', check: 'code', rule: { kind: 'age', min: 18, max: null }, quote: 'x' }];
  const b = [{ ...a[0], quote: 'different quote', id: 'other' }];
  assert.equal(sameCriteria(a, b), true);
  assert.equal(sameCriteria(a, [{ ...a[0], text: 'Adults' }]), false);
  assert.equal(criteriaStatus({ approvedVersion: null, draftCriteria: [] }), 'No criteria yet');
  assert.equal(criteriaStatus({ approvedVersion: null, draftCriteria: a }), 'Draft · not approved yet');
  assert.equal(criteriaStatus({ approvedVersion: 2, draftCriteria: a, approvedCriteria: a }), 'Approved v2');
  assert.equal(
    criteriaStatus({ approvedVersion: 2, draftCriteria: [{ ...a[0], text: 'Adults' }], approvedCriteria: a }),
    'Approved v2 · draft has changes',
  );
});

test('ruleSummary reads naturally', () => {
  assert.equal(ruleSummary(null), null);
  assert.equal(ruleSummary({ kind: 'age', min: 18, max: 65 }), 'Age 18–65');
  assert.equal(ruleSummary({ kind: 'age', min: 18, max: null }), 'Age at least 18');
  assert.equal(ruleSummary({ kind: 'lab', name: 'a1c', min: 7, max: 10.5, withinMonths: 6 }), 'A1C 7–10.5 % within 6 months');
  assert.equal(ruleSummary({ kind: 'vital', name: 'bmi', min: null, max: 40, withinMonths: null }), 'BMI at most 40 kg/m²');
  assert.equal(ruleSummary({ kind: 'sex', allowed: ['F', 'M'] }), 'Sex: Female or Male');
});

// MARK: - status icons and checklist

test('each result status has its own icon and words', () => {
  assert.deepEqual(resultStatusMeta('met'), { icon: 'checkmark.circle.fill', label: 'Met', tone: 'good' });
  assert.deepEqual(resultStatusMeta('not_met'), { icon: 'xmark.circle.fill', label: 'Not met', tone: 'bad' });
  assert.deepEqual(resultStatusMeta('unknown'), { icon: 'questionmark.circle.fill', label: 'Unknown', tone: 'unknown' });
  assert.deepEqual(resultStatusMeta('not_mentioned'), { icon: 'minus.circle', label: 'Not mentioned', tone: 'muted' });
  assert.equal(resultStatusMeta('something_new').label, 'Unknown');
});

test('checklistRows joins results to the approved criteria, in checklist order', () => {
  const criteria = [
    { id: 'c1', type: 'inclusion', text: 'Adult', check: 'code', rule: null, quote: null },
    { id: 'c2', type: 'exclusion', text: 'Pregnant', check: 'ai', rule: null, quote: null },
  ];
  const results = [
    { criterionId: 'zz', status: 'unknown', factIds: [], quote: null, check: 'ai', reason: null },
    { criterionId: 'c2', status: 'not_met', factIds: ['f1'], quote: 'denies pregnancy', check: 'ai', reason: 'chart says no' },
    { criterionId: 'c1', status: 'met', factIds: [], quote: null, check: 'code', reason: null },
  ];
  const rows = checklistRows(criteria, results);
  assert.deepEqual(rows.map((r) => r.criterionId), ['c1', 'c2', 'zz']);
  assert.equal(rows[1].text, 'Pregnant');
  assert.equal(rows[1].type, 'exclusion');
  assert.equal(rows[1].quote, 'denies pregnancy');
  assert.equal(rows[2].text, 'Criterion zz');
  assert.equal(checklistRows(null, results).length, 3);
});

test('reviewBody needs a reason to reject', () => {
  assert.match(reviewBody('rejected', '  ').error, /reason/);
  assert.deepEqual(reviewBody('rejected', ' lives too far '), { body: { decision: 'rejected', reason: 'lives too far' } });
  assert.deepEqual(reviewBody('approved'), { body: { decision: 'approved' } });
  assert.deepEqual(reviewBody('needs_info', ''), { body: { decision: 'needs_info' } });
});

test('bulkApprovableIds takes only pending Likely matches', () => {
  const ids = bulkApprovableIds([
    { id: 'a', tier: 'likely', reviewStatus: 'pending' },
    { id: 'b', tier: 'likely', reviewStatus: 'approved' },
    { id: 'c', tier: 'possible', reviewStatus: 'pending' },
    { id: 'd', tier: 'likely', reviewStatus: 'pending' },
  ]);
  assert.deepEqual(ids, ['a', 'd']);
});

// MARK: - quotes and facts

test('findQuote finds exact, then case- and space-insensitive', () => {
  assert.deepEqual(findQuote('Hx: T2DM since 2019. On metformin.', 'T2DM since 2019'), {
    before: 'Hx: ',
    match: 'T2DM since 2019',
    after: '. On metformin.',
  });
  const loose = findQuote('Patient   takes\nMetformin 500mg daily', 'takes metformin 500mg');
  assert.equal(loose.match, 'takes\nMetformin 500mg');
  assert.equal(findQuote('nothing here', 'metformin'), null);
  assert.equal(findQuote('text', ''), null);
  assert.equal(findQuote(null, 'x'), null);
  // Regex characters in the quote are literal.
  assert.equal(findQuote('A1C (7.5%) on 3/1', 'A1C (7.5%)').match, 'A1C (7.5%)');
});

test('factSummary', () => {
  assert.equal(factSummary({ name: 'A1C', value: 8.2, unit: '%', observedAt: '2026-03-14' }), 'A1C 8.2 % · 03/14/2026');
  assert.equal(factSummary({ name: 'Metformin', value: null, unit: null, observedAt: null }), 'Metformin');
});

// MARK: - jobs

test('jobProgressText', () => {
  assert.equal(jobProgressText({ id: 'j', kind: 'extraction', status: 'running', counts: { total: 400, done: 100, skipped: 20, failed: 0 } }), '120 of 400 patients');
  assert.equal(jobProgressText({ id: 'j', kind: 'extraction', status: 'running', counts: null }), 'Starting…');
  assert.equal(
    jobProgressText({ id: 'j', kind: 'extraction', status: 'done', counts: { total: 3, done: 3, facts: 41, needsReview: 2 } }),
    'Done: 41 facts from 3 patients, 2 need review.',
  );
  assert.equal(
    jobProgressText({ id: 'j', kind: 'matching', status: 'done', counts: { likely: 5, possible: 7, unlikely: 1, excluded: 20 } }),
    'Done: 5 likely, 7 possible, 1 unlikely, 20 excluded.',
  );
  assert.match(jobProgressText({ id: 'j', kind: 'matching', status: 'failed', counts: {} }), /error/);
});

// MARK: - call queue

test('callOutcomeBody requires a callback time only for callbacks', () => {
  assert.deepEqual(callOutcomeBody('no_answer'), { body: { outcome: 'no_answer' } });
  assert.match(callOutcomeBody('callback').error, /when to call back/);
  const at = new Date('2026-12-15T15:30:00Z');
  assert.deepEqual(callOutcomeBody('callback', at, ['s1']), {
    body: { outcome: 'callback', callbackAt: '2026-12-15T15:30:00.000Z', studyIds: ['s1'] },
  });
});

test('callbackPresets are all in the future', () => {
  const now = new Date(2026, 11, 12, 16, 30);
  const presets = callbackPresets(now);
  assert.ok(presets.every((p) => p.at.getTime() > now.getTime()));
  assert.ok(!presets.some((p) => p.label.startsWith('Today'))); // after 3 PM
  assert.ok(callbackPresets(new Date(2026, 11, 12, 9, 0)).some((p) => p.label === 'Today at 4 PM'));
  const tomorrow9 = presets.find((p) => p.label === 'Tomorrow at 9 AM').at;
  assert.equal(tomorrow9.getDate(), 13);
  assert.equal(tomorrow9.getHours(), 9);
});

test('datetime-local round trip and callback formatting', () => {
  const d = new Date(2026, 0, 5, 14, 7);
  assert.equal(toDateTimeLocal(d), '2026-01-05T14:07');
  assert.equal(fromDateTimeLocal('2026-01-05T14:07').getTime(), d.getTime());
  assert.equal(fromDateTimeLocal('soon'), null);
  assert.equal(formatCallback(d.toISOString()), 'Mon 1/5, 2:07 PM');
  assert.equal(formatCallback(null), '');
});

// MARK: - funnel

test('funnelRows formats counts and % of previous', () => {
  const rows = funnelRows({
    stages: [
      { stage: 'matched', count: 200, fromPrevious: null },
      { stage: 'approved', count: 120, fromPrevious: 60 },
      { stage: 'contacted', count: 0, fromPrevious: 0 },
      { stage: 'responded', count: 0, fromPrevious: null },
      { stage: 'prescreen_passed', count: 0, fromPrevious: null },
    ],
  });
  assert.deepEqual(
    rows.map((r) => [r.label, r.count, r.ofPrevious, r.share]),
    [
      ['Matched', 200, '', 1],
      ['Approved', 120, '60% of previous', 0.6],
      ['Contacted', 0, '0% of previous', 0],
      ['Responded', 0, '', 0],
      ['Passed prescreen', 0, '', 0],
    ],
  );
  assert.deepEqual(funnelRows({ stages: [{ stage: 'matched', count: 0, fromPrevious: null }] })[0].share, 0);
});

test('reasonRows sorts and labels', () => {
  assert.deepEqual(reasonRows({ not_interested: 3, do_not_contact: 5, unspecified: 0, 'Lives too far': 3 }), [
    { label: 'Asked not to be contacted', count: 5 },
    { label: 'Lives too far', count: 3 },
    { label: 'Not interested', count: 3 },
  ]);
  assert.deepEqual(reasonRows(null), []);
});

test('funnelFileName is file-system safe', () => {
  assert.equal(funnelFileName('ACME-301: T2D / Obesity (Phase 3)', new Date(2026, 11, 12)), 'funnel-acme-301-t2d-obesity-phase-3-2026-12-12.csv');
  assert.equal(funnelFileName('***', new Date(2026, 0, 2)), 'funnel-study-2026-01-02.csv');
});

test('anyOfGroup survives the editor and only applies to inclusions', () => {
  const stored = { id: 'c1', type: 'inclusion', text: 'COPD', check: 'ai', rule: null, conditionCodes: ['copd'], anyOfGroup: 'risk_group', quote: null };
  const e = toEditable(stored);
  assert.equal(e.anyOfGroup, 'risk_group');
  assert.deepEqual(fromEditable(e, 0).criterion, stored);
  assert.equal(fromEditable({ ...e, anyOfGroup: ' Risk Group! ' }, 0).criterion.anyOfGroup, 'risk_group');
  assert.equal(fromEditable({ ...e, type: 'exclusion' }, 0).criterion.anyOfGroup, null);
  assert.equal(fromEditable({ ...e, anyOfGroup: '' }, 0).criterion.anyOfGroup, null);
  assert.equal(sameCriteria([stored], [{ ...stored, anyOfGroup: null }]), false);
});
