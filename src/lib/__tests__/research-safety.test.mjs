// Run with `npm test` (node:test + --experimental-strip-types; no extra deps).
// research-safety.ts has no imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ageFromDob,
  changedByLabel,
  clearNoteCheck,
  confirmationBody,
  confirmationRefusalText,
  confirmationTemplates,
  confirmNameMatches,
  consentRows,
  consentSourceText,
  deleteBody,
  deletedCountRows,
  deleteErrorText,
  exportFileName,
  followUpCounts,
  followUpDueText,
  followUpOverdue,
  followUpReasonLabel,
  followUpsSubtitle,
  holdActive,
  holdBannerText,
  holdCodeLabel,
  holdHistoryRows,
  isUnder18,
  settingsChangedText,
  smsConfirmationText,
  sortFollowUps,
  toDate,
} from '../research-safety.ts';

test('toDate reads ISO strings, epoch ms and Firestore timestamps', () => {
  assert.equal(toDate('2026-12-12T10:00:00.000Z').toISOString(), '2026-12-12T10:00:00.000Z');
  assert.equal(toDate(1765533600000).getTime(), 1765533600000);
  assert.equal(toDate({ _seconds: 1765533600, _nanoseconds: 0 }).getTime(), 1765533600000);
  assert.equal(toDate({ seconds: 1765533600, nanoseconds: 0 }).getTime(), 1765533600000);
  assert.equal(toDate(null), null);
  assert.equal(toDate('not a date'), null);
  assert.equal(toDate({}), null);
});

test('changedByLabel names you, the owner, a staff member, else another user', () => {
  const ctx = { selfUid: 'u1', ownerUid: 'own', staff: [{ firebaseUid: 's1', name: ' Ana ' }] };
  assert.equal(changedByLabel('u1', ctx), 'you');
  assert.equal(changedByLabel('own', ctx), 'the owner');
  assert.equal(changedByLabel('s1', ctx), 'Ana');
  assert.equal(changedByLabel('zz', ctx), 'another user');
  assert.equal(settingsChangedText({ updatedAt: null, updatedBy: null }, ctx), 'Never changed: the cautious default is in place.');
  assert.match(settingsChangedText({ updatedAt: '2026-12-12T15:30:00', updatedBy: 'u1' }, ctx), /^Last changed .*12\/12\/2026.* by you\.$/);
});

test('follow-ups sort soonest due first, undated last, and count overdue', () => {
  const now = new Date('2026-12-12T12:00:00Z');
  const list = [
    { patientId: 'c', dueAt: null, overdue: false },
    { patientId: 'b', dueAt: '2026-12-14T12:00:00Z', overdue: false },
    { patientId: 'a', dueAt: { _seconds: Date.parse('2026-12-10T12:00:00Z') / 1000 }, overdue: false },
  ];
  assert.deepEqual(sortFollowUps(list).map((f) => f.patientId), ['a', 'b', 'c']);
  assert.equal(followUpOverdue(list[2], now), true, 'past due counts even if the server said not yet');
  assert.equal(followUpOverdue({ dueAt: null, overdue: true }, now), true);
  assert.deepEqual(followUpCounts(list, now), { total: 3, overdue: 1 });
  assert.match(followUpDueText(list[2], now), /^Overdue: was due /);
  assert.match(followUpDueText(list[1], now), /^Due /);
  assert.equal(followUpDueText(list[0], now), 'No due date');
  assert.equal(followUpsSubtitle({ total: 0, overdue: 0 }), 'No replies waiting for a person');
  assert.equal(followUpsSubtitle({ total: 1, overdue: 0 }), '1 reply needs a person within 2 business days');
  assert.equal(followUpsSubtitle({ total: 3, overdue: 1 }), '3 replies need a person within 2 business days · 1 overdue');
});

test('follow-up reasons read as words', () => {
  assert.equal(followUpReasonLabel('reschedule'), 'Asked to reschedule');
  assert.equal(followUpReasonLabel('some_new_reason'), 'some new reason');
  assert.equal(followUpReasonLabel(null), 'Reply needs a person');
});

test('sensitive hold: active until cleared, banner lists codes, history newest first', () => {
  const hold = {
    codes: ['F20.9', 'medication:pre_exposure_prophylaxis'],
    since: '2026-12-01T10:00:00Z',
    clearedAt: null,
    clearedBy: null,
    clearNote: null,
    history: [
      { event: 'opened', codes: ['F20.9'], at: '2026-12-01T10:00:00Z', by: 'system' },
      { event: 'codes_added', codes: ['medication:pre_exposure_prophylaxis'], at: '2026-12-03T10:00:00Z', by: 'u1' },
    ],
  };
  assert.equal(holdActive(hold), true);
  assert.equal(holdActive({ ...hold, clearedAt: { _seconds: 1 } }), false);
  assert.equal(holdActive(null), false);
  assert.equal(holdCodeLabel('medication:pre_exposure_prophylaxis'), 'Medication: pre exposure prophylaxis');
  assert.equal(holdCodeLabel('F20.9'), 'F20.9');
  assert.equal(
    holdBannerText(hold),
    'Outreach is paused: this chart contains sensitive health information (F20.9, Medication: pre exposure prophylaxis). Review before any contact.',
  );
  const rows = holdHistoryRows(hold, (uid) => (uid === 'u1' ? 'you' : ''));
  assert.deepEqual(rows.map((r) => r.label), ['More sensitive information found (you)', 'Hold placed']);
});

test('clear note: trimmed, optional, at most 500 characters', () => {
  assert.deepEqual(clearNoteCheck('  reviewed  '), { note: 'reviewed' });
  assert.deepEqual(clearNoteCheck('   '), { note: undefined });
  assert.ok('error' in clearNoteCheck('x'.repeat(501)));
  assert.deepEqual(clearNoteCheck('x'.repeat(500)), { note: 'x'.repeat(500) });
});

test('age from DOB and the under-18 rule', () => {
  const now = new Date(2026, 11, 12);
  assert.equal(ageFromDob('2008-12-12', now), 18);
  assert.equal(ageFromDob('2008-12-13', now), 17);
  assert.equal(ageFromDob('bad', now), null);
  assert.equal(isUnder18('2008-12-13', null, now), true);
  assert.equal(isUnder18('2008-12-12', 16, now), false, 'DOB wins over age at import');
  assert.equal(isUnder18(null, 16, now), true);
  assert.equal(isUnder18(null, null, now), false);
});

test('consent rows say where each choice came from', () => {
  const rows = consentRows(
    { futureStudies: true, sms: false, email: null, textable: false },
    {
      futureStudies: { kind: 'import', fileName: 'legacy.csv', column: 'OK to contact', rawValue: 'Y', wordingOnFile: false },
      sms: { kind: 'form', formVersion: 3, consentTextVersion: 2, signedAt: null, wordingOnFile: true },
    },
  );
  assert.deepEqual(rows.map((r) => [r.label, r.value]), [['Future studies', 'Yes'], ['Text messages', 'No'], ['Email', 'Unknown']]);
  assert.equal(rows[0].source, 'Imported from "legacy.csv" · column "OK to contact" · value "Y" · wording not on file');
  assert.equal(rows[0].wordingOnFile, false);
  assert.equal(rows[1].source, 'Signed form v3 · consent wording v2');
  assert.equal(rows[2].source, 'No source on file');
  assert.equal(rows[2].wordingOnFile, null);
  assert.equal(consentSourceText({ kind: 'import', wordingOnFile: false }), 'Imported from a file · no raw value kept · wording not on file');
});

test('SMS confirmation text and templates', () => {
  assert.match(smsConfirmationText(null), /^Not confirmed/);
  assert.match(smsConfirmationText({ status: 'pending', phone: '+15551234567', requestedAt: null }, (p) => `(${p})`), /^Waiting for YES from \(\+15551234567\)\.$/);
  assert.match(smsConfirmationText({ status: 'confirmed', phone: '+1555' }), /^Confirmed: \+1555 replied YES/);
  assert.match(smsConfirmationText({ status: 'revoked' }), /^Revoked/);
  const list = [
    { id: 'a', version: 1, name: 'Confirm', channel: 'sms', studyId: null, status: 'active' },
    { id: 'a', version: 2, name: 'Confirm', channel: 'sms', studyId: null, status: 'active' },
    { id: 'b', version: 1, name: 'Study text', channel: 'sms', studyId: 's1', status: 'active' },
    { id: 'c', version: 1, name: 'Draft', channel: 'sms', studyId: null, status: 'draft' },
    { id: 'd', version: 1, name: 'Email', channel: 'email', studyId: null, status: 'active' },
  ];
  assert.deepEqual(confirmationTemplates(list).map((t) => `${t.id}@${t.version}`), ['a@2']);
  assert.ok('error' in confirmationBody(null));
  assert.deepEqual(confirmationBody({ id: 'a', version: 2 }, '+15551234567'), {
    body: { templateId: 'a', templateVersion: 2, phone: '+15551234567', status: 'sent' },
  });
  assert.deepEqual(confirmationBody({ id: 'a', version: 2 }), { body: { templateId: 'a', templateVersion: 2, status: 'sent' } });
  assert.equal(confirmationRefusalText('Quiet hours', {}), 'Quiet hours');
  assert.match(confirmationRefusalText('Quiet hours', { nextAllowedAt: '2026-12-13T13:00:00Z' }), /^Quiet hours It can go out from /);
});

test('delete: reason required, last name in any case (else the id), errors in words', () => {
  assert.equal(confirmNameMatches('  smith ', 'Smith', 'p1'), true);
  assert.equal(confirmNameMatches('Smyth', 'Smith', 'p1'), false);
  assert.equal(confirmNameMatches('p1', null, 'p1'), true);
  assert.equal(confirmNameMatches('', 'Smith', 'p1'), false);
  assert.ok('error' in deleteBody(null, 'Smith', 'Smith', 'p1'));
  assert.ok('error' in deleteBody('duplicate', 'Jones', 'Smith', 'p1'));
  assert.deepEqual(deleteBody('duplicate', ' smith ', 'Smith', 'p1'), { body: { reason: 'duplicate', confirmName: 'smith' } });
  assert.match(deleteErrorText('patient_merged', 'x', { mergedInto: 'p2' }), /merged into another patient/);
  assert.match(deleteErrorText('research_job_running', 'x'), /running/);
  assert.equal(deleteErrorText(undefined, 'Server said no'), 'Server said no');
  assert.deepEqual(deletedCountRows({ patients: 2, facts: 10, matches: 0, newThing: 1 }), [
    { label: 'Patient records', count: 2 },
    { label: 'Chart facts', count: 10 },
    { label: 'new thing', count: 1 },
  ]);
});

test('export file name has the id and date, no name', () => {
  assert.equal(exportFileName('abc/../1', new Date(2026, 11, 2)), 'patient-export-abc1-2026-12-02.json');
});
