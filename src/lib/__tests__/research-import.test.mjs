// Run with `npm test` (node:test + --experimental-strip-types; no extra deps).
// research-import.ts has no runtime imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildMappingPayload,
  CANONICAL_FIELDS,
  fieldLabel,
  fileSizeProblem,
  formatDob,
  identityName,
  importSummaryLines,
  initialMapping,
  isLowConfidence,
  mappingProblem,
  MAX_CSV_BYTES,
  problemLines,
  sampleValues,
  utf8ByteLength,
} from '../research-import.ts';

// MARK: - size

test('the limit is 25 MB', () => {
  assert.equal(MAX_CSV_BYTES, 25 * 1024 * 1024);
});

test('fileSizeProblem refuses empty and > 25 MB files, allows exactly 25 MB', () => {
  assert.equal(fileSizeProblem(MAX_CSV_BYTES), null);
  assert.equal(fileSizeProblem(1234), null);
  assert.match(fileSizeProblem(MAX_CSV_BYTES + 1), /up to 25 MB/);
  assert.match(fileSizeProblem(30 * 1024 * 1024), /30\.0 MB/);
  assert.match(fileSizeProblem(0), /empty/);
});

test('fileSizeProblem lets an unknown size through (checked after reading)', () => {
  assert.equal(fileSizeProblem(null), null);
  assert.equal(fileSizeProblem(undefined), null);
});

test('utf8ByteLength counts what the upload sends', () => {
  assert.equal(utf8ByteLength(''), 0);
  assert.equal(utf8ByteLength('name,dob\n'), 9);
  assert.equal(utf8ByteLength('José'), 5); // é is 2 bytes
  assert.equal(utf8ByteLength('€'), 3);
  assert.equal(utf8ByteLength('😀'), 4); // surrogate pair
  const text = 'Ñandú,😀,€,a\n'.repeat(50);
  assert.equal(utf8ByteLength(text), new TextEncoder().encode(text).length);
});

// MARK: - mapping

const HEADERS = ['Patient Name', 'DOB', 'Cell', 'Favorite color'];

test('initialMapping keeps every header and drops unknown fields', () => {
  assert.deepEqual(initialMapping(HEADERS, { 'Patient Name': 'fullName', DOB: 'dob', Cell: 'teleport', Extra: 'email' }), {
    'Patient Name': 'fullName',
    DOB: 'dob',
    Cell: null,
    'Favorite color': null,
  });
  assert.deepEqual(initialMapping(['A'], null), { A: null });
});

test('buildMappingPayload sends every header, null for "Don\'t import"', () => {
  const payload = buildMappingPayload(HEADERS, { 'Patient Name': 'fullName', DOB: 'dob', Cell: 'mobilePhone', Stray: 'email' });
  assert.deepEqual(payload, {
    mapping: { 'Patient Name': 'fullName', DOB: 'dob', Cell: 'mobilePhone', 'Favorite color': null },
  });
  // Unknown values never reach the server.
  assert.deepEqual(buildMappingPayload(['X'], { X: 'nope' }), { mapping: { X: null } });
});

test('mappingProblem mirrors the server: name, then DOB or phone', () => {
  assert.match(mappingProblem({ A: 'firstName', B: 'dob' }), /last name or full name/);
  assert.match(mappingProblem({ A: 'lastName', B: 'email' }), /date of birth or phone/);
  assert.equal(mappingProblem({ A: 'lastName', B: 'dob' }), null);
  assert.equal(mappingProblem({ A: 'fullName', B: 'phone' }), null);
  assert.equal(mappingProblem({ A: 'fullName', B: 'mobilePhone', C: null }), null);
});

test('isLowConfidence flags only unsure suggestions of a real field', () => {
  const suggested = { A: 'dob', B: 'phone', C: null, D: 'email' };
  const confidence = { A: 0.95, B: 0.4, C: 0.1, D: 0.6 };
  assert.equal(isLowConfidence('A', suggested, confidence), false);
  assert.equal(isLowConfidence('B', suggested, confidence), true);
  assert.equal(isLowConfidence('C', suggested, confidence), false); // "Don't import" isn't a guess
  assert.equal(isLowConfidence('D', suggested, confidence), false); // 0.6 is enough
  assert.equal(isLowConfidence('Z', suggested, confidence), false);
});

test('sampleValues lines up the first rows for one column', () => {
  const sample = [{ DOB: '1/2/1960 ' }, { DOB: '' }, {}];
  assert.deepEqual(sampleValues(sample, 'DOB'), ['1/2/1960', '', '']);
});

test('every canonical field has a friendly label', () => {
  assert.equal(CANONICAL_FIELDS.length, 20);
  for (const f of CANONICAL_FIELDS) assert.notEqual(f.label, f.value);
  assert.equal(fieldLabel(null), "Don't import");
  assert.equal(fieldLabel('dob'), 'Date of birth');
});

// MARK: - summary

const COUNTS = {
  rows: 500,
  newRows: 497,
  alreadyImported: 3,
  failed: 3,
  newPatients: 312,
  recordsIntoExisting: 41,
  recordsMergedTogether: 12,
  mergeReviews: 9,
  lookAlikes: 2,
  patientsTouched: 353,
  notTextable: 180,
};

test('importSummaryLines speaks plainly', () => {
  const text = importSummaryLines(COUNTS).map((l) => l.text);
  assert.ok(text.includes('312 new patients'));
  assert.ok(text.includes('41 rows matched patients you already had'));
  assert.ok(text.includes('9 possible duplicates to review'));
  assert.ok(text.includes("180 patients can't be texted (no text consent)"));
  assert.ok(text.some((t) => t.startsWith('3 rows skipped: missing a last name')));
  assert.ok(text.includes('500 rows in the file'));
});

test('importSummaryLines uses singulars and leaves out zeros (but always says new patients)', () => {
  const lines = importSummaryLines({
    ...COUNTS,
    newPatients: 0,
    recordsIntoExisting: 1,
    recordsMergedTogether: 0,
    alreadyImported: 0,
    mergeReviews: 1,
    lookAlikes: 0,
    notTextable: 1,
    failed: 0,
  });
  const text = lines.map((l) => l.text);
  assert.ok(text.includes('0 new patients'));
  assert.ok(text.includes('1 row matched patients you already had'));
  assert.ok(text.includes('1 possible duplicate to review'));
  assert.ok(text.includes("1 patient can't be texted (no text consent)"));
  assert.ok(!lines.some((l) => l.key === 'failed' || l.key === 'lookAlikes' || l.key === 'alreadyImported'));
  assert.equal(lines.find((l) => l.key === 'mergeReviews').attention, true);
});

test('large counts get thousands separators', () => {
  const text = importSummaryLines({ ...COUNTS, newPatients: 12345 }).map((l) => l.text);
  assert.ok(text.includes('12,345 new patients'));
});

test('problemLines lists problems most frequent first', () => {
  assert.deepEqual(problemLines({ 'phone number unreadable': 2, 'date of birth missing': 7, 'zip code unreadable': 2, ignored: 0 }), [
    '7 rows: date of birth missing',
    '2 rows: phone number unreadable',
    '2 rows: zip code unreadable',
  ]);
  assert.deepEqual(problemLines({ 'email unreadable': 1 }), ['1 row: email unreadable']);
  assert.deepEqual(problemLines(null), []);
});

// MARK: - identity display

test('identityName and formatDob', () => {
  assert.equal(identityName({ firstName: 'Ana', lastName: 'Lopez', middleInitial: 'M' }), 'Lopez, Ana M.');
  assert.equal(identityName({ lastName: 'Lopez' }), 'Lopez');
  assert.equal(identityName({ firstName: 'Ana' }), 'Ana');
  assert.equal(identityName(null), 'Unnamed patient');
  assert.equal(formatDob('1960-01-02'), '01/02/1960');
  assert.equal(formatDob(null), '—');
  assert.equal(formatDob('unknown'), 'unknown');
});
