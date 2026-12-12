// Run with `npm test` (node:test + --experimental-strip-types; no extra deps).
// cell-routing.ts only has type-only imports, so Node can load it directly.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  baseUrlFor,
  cellAllows,
  CELL_FEATURES,
  CellRoutingError,
  parseCellRoute,
  permissionFeature,
  validateCellBaseUrl,
  withCellFollow,
  wrongCellRoute,
} from '../cell-routing.ts';

const HEALTH = 'https://health-api.toolbelt.tools/api/v1';
const BUILT_IN = 'https://toolbelt-backend.example/api/v1';

// MARK: - validateCellBaseUrl

test('accepts the health API address and normalizes it', () => {
  assert.equal(validateCellBaseUrl(HEALTH), HEALTH);
  assert.equal(validateCellBaseUrl('https://Health-API.toolbelt.tools/api/v1/'), HEALTH);
  assert.equal(validateCellBaseUrl('  https://health-api.toolbelt.tools  '), 'https://health-api.toolbelt.tools');
});

test('rejects addresses that are not https', () => {
  assert.throws(() => validateCellBaseUrl('http://health-api.toolbelt.tools/api/v1'), CellRoutingError);
  assert.throws(() => validateCellBaseUrl('ftp://health-api.toolbelt.tools'), CellRoutingError);
  assert.throws(() => validateCellBaseUrl('//health-api.toolbelt.tools'), CellRoutingError);
});

test('rejects hosts outside .toolbelt.tools', () => {
  for (const url of [
    'https://toolbelt.tools/api/v1',
    'https://health-api.toolbelt.tools.evil.com/api/v1',
    'https://eviltoolbelt.tools/api/v1',
    'https://health-api.toolbelt-tools.com/api/v1',
    'https://toolbelt-backend-dtvy.onrender.com/api/v1',
    'https://.toolbelt.tools/api/v1',
    'https://a..toolbelt.tools/api/v1',
  ]) {
    assert.throws(() => validateCellBaseUrl(url), CellRoutingError, url);
  }
});

test('rejects the proxied standard API host', () => {
  assert.throws(() => validateCellBaseUrl('https://api.toolbelt.tools/api/v1'), CellRoutingError);
  assert.throws(() => validateCellBaseUrl('https://API.toolbelt.tools/api/v1'), CellRoutingError);
});

test('rejects credentials, ports, queries and fragments', () => {
  for (const url of [
    'https://user:pass@health-api.toolbelt.tools/api/v1',
    'https://user@health-api.toolbelt.tools/api/v1',
    'https://evil.com@health-api.toolbelt.tools/api/v1',
    'https://health-api.toolbelt.tools:8443/api/v1',
    'https://health-api.toolbelt.tools/api/v1?x=1',
    'https://health-api.toolbelt.tools/api/v1#frag',
    'https://health-api.toolbelt.tools/api/../v1',
    'https://health-api.toolbelt.tools/api v1',
    'https://health-api.toolbelt.tools\\@evil.com/api/v1',
  ]) {
    assert.throws(() => validateCellBaseUrl(url), CellRoutingError, url);
  }
});

test('rejects non-strings', () => {
  for (const v of [null, undefined, 42, {}, []]) {
    assert.throws(() => validateCellBaseUrl(v), CellRoutingError);
  }
});

// MARK: - parseCellRoute / baseUrlFor

test('standard cell with a null address keeps the built-in URL', () => {
  const route = parseCellRoute({ cell: 'standard', apiBaseUrl: null, features: [...CELL_FEATURES] });
  assert.deepEqual(route, { cell: 'standard', apiBaseUrl: null, features: [...CELL_FEATURES] });
  assert.equal(baseUrlFor(route, BUILT_IN), BUILT_IN);
  assert.equal(baseUrlFor(undefined, BUILT_IN), BUILT_IN);
});

test('health cell routes to its address', () => {
  const route = parseCellRoute({ cell: 'health', apiBaseUrl: `${HEALTH}/`, features: ['core', 'research'] });
  assert.equal(route.apiBaseUrl, HEALTH);
  assert.equal(baseUrlFor(route, BUILT_IN), HEALTH);
});

test('health cell with no or a bad address throws instead of falling back', () => {
  for (const apiBaseUrl of [null, undefined, '', 'https://api.toolbelt.tools/api/v1', 'http://health-api.toolbelt.tools']) {
    assert.throws(
      () => parseCellRoute({ cell: 'health', apiBaseUrl, features: ['core'] }),
      (e) => e instanceof CellRoutingError && e.cell === 'health',
      String(apiBaseUrl),
    );
  }
  // A health route without an address (blocked) never yields the built-in URL.
  assert.throws(() => baseUrlFor({ cell: 'health', apiBaseUrl: null, features: ['core'] }, BUILT_IN), CellRoutingError);
});

test('a standard cell with a bad address throws too', () => {
  assert.throws(() => parseCellRoute({ cell: 'standard', apiBaseUrl: 'https://evil.com/api/v1', features: [] }), CellRoutingError);
});

test('unknown cells and malformed answers throw', () => {
  assert.throws(() => parseCellRoute({ cell: 'other', apiBaseUrl: null, features: [] }), CellRoutingError);
  assert.throws(() => parseCellRoute(null), CellRoutingError);
  assert.throws(() => parseCellRoute('health'), CellRoutingError);
  assert.throws(() => parseCellRoute({ cell: 'health', apiBaseUrl: HEALTH }), CellRoutingError);
});

test('feature lists drop unknown names; standard without a list runs everything', () => {
  const route = parseCellRoute({ cell: 'health', apiBaseUrl: HEALTH, features: ['core', 'research', 'teleport', 7] });
  assert.deepEqual(route.features, ['core', 'research']);
  assert.deepEqual(parseCellRoute({ cell: 'standard', apiBaseUrl: null }).features, [...CELL_FEATURES]);
});

test('cellAllows: unknown cell allows everything; known cell only its features', () => {
  assert.equal(cellAllows(undefined, 'payments'), true);
  const health = { cell: 'health', apiBaseUrl: HEALTH, features: ['core', 'research'] };
  assert.equal(cellAllows(health, 'research'), true);
  assert.equal(cellAllows(health, 'payments'), false);
  assert.equal(cellAllows(health, 'aiSms'), false);
});

test('permissionFeature maps tool permissions to their cell feature', () => {
  assert.equal(permissionFeature('viewInvoices'), 'payments');
  assert.equal(permissionFeature('viewReports'), 'plaid');
  assert.equal(permissionFeature('manageInventory'), 'inventory');
  assert.equal(permissionFeature('viewMarketing'), 'emailCampaigns');
  assert.equal(permissionFeature('viewVendors'), 'marketplace');
  assert.equal(permissionFeature('sendMessages'), 'aiSms');
  assert.equal(permissionFeature('manageOnlineBooking'), 'publicBooking');
  assert.equal(permissionFeature('viewClients'), 'core');
  assert.equal(permissionFeature('manageSettings'), 'core');
});

// MARK: - wrongCellRoute

const wrongCellBody = (over = {}) => ({
  error: 'This account moved. Please update the app and sign in again.',
  code: 'wrong_cell',
  cell: 'health',
  apiBaseUrl: HEALTH,
  features: ['core', 'research'],
  ...over,
});

test('wrongCellRoute reads only 409 wrong_cell answers', () => {
  assert.deepEqual(wrongCellRoute(409, wrongCellBody()), {
    cell: 'health',
    apiBaseUrl: HEALTH,
    features: ['core', 'research'],
  });
  assert.equal(wrongCellRoute(409, { error: 'conflict', code: 'slot_taken' }), null);
  assert.equal(wrongCellRoute(409, null), null);
  assert.equal(wrongCellRoute(409, 'text body'), null);
  assert.equal(wrongCellRoute(400, wrongCellBody()), null);
  assert.equal(wrongCellRoute(200, wrongCellBody()), null);
});

test('wrongCellRoute throws on a move to an invalid address', () => {
  assert.throws(() => wrongCellRoute(409, wrongCellBody({ apiBaseUrl: 'https://api.toolbelt.tools/api/v1' })), CellRoutingError);
  assert.throws(() => wrongCellRoute(409, wrongCellBody({ apiBaseUrl: null })), CellRoutingError);
});

// MARK: - withCellFollow (409 follow-once)

/** A fake server: answers in order; `attempt` reads the current base each call. */
function fakeClient(answers) {
  const state = { base: BUILT_IN, calls: [], moves: [] };
  const attempt = async () => {
    state.calls.push(state.base);
    const next = answers.shift();
    if (!next) throw new Error('no more answers');
    return typeof next === 'function' ? next(state.base) : next;
  };
  const recordMove = (route) => {
    state.moves.push(route);
    state.base = baseUrlFor(route, BUILT_IN);
  };
  return { state, attempt, recordMove };
}

test('a normal answer is returned without a retry', async () => {
  const { state, attempt, recordMove } = fakeClient([{ status: 200, body: { status: 'success', data: [] } }]);
  const res = await withCellFollow(attempt, recordMove);
  assert.equal(res.status, 200);
  assert.deepEqual(state.calls, [BUILT_IN]);
  assert.equal(state.moves.length, 0);
});

test('a wrong_cell 409 records the move and retries once at the new cell', async () => {
  const { state, attempt, recordMove } = fakeClient([
    { status: 409, body: wrongCellBody() },
    (base) => ({ status: base === HEALTH ? 200 : 500, body: { status: 'success', data: { ok: true } } }),
  ]);
  const res = await withCellFollow(attempt, recordMove);
  assert.equal(res.status, 200);
  assert.deepEqual(state.calls, [BUILT_IN, HEALTH]);
  assert.equal(state.moves.length, 1);
  assert.equal(state.moves[0].cell, 'health');
});

test('a second wrong_cell 409 is returned, never followed again', async () => {
  const { state, attempt, recordMove } = fakeClient([
    { status: 409, body: wrongCellBody() },
    { status: 409, body: wrongCellBody({ cell: 'standard', apiBaseUrl: null, features: [...CELL_FEATURES] }) },
    { status: 200, body: {} },
  ]);
  const res = await withCellFollow(attempt, recordMove);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'wrong_cell');
  assert.equal(state.calls.length, 2);
  assert.equal(state.moves.length, 1);
});

test('a move back to the standard cell retries at the built-in URL', async () => {
  const { state, attempt, recordMove } = fakeClient([
    { status: 409, body: wrongCellBody({ cell: 'standard', apiBaseUrl: null, features: [...CELL_FEATURES] }) },
    { status: 200, body: {} },
  ]);
  state.base = HEALTH;
  await withCellFollow(attempt, recordMove);
  assert.deepEqual(state.calls, [HEALTH, BUILT_IN]);
});

test('other 409s are returned as-is', async () => {
  const { state, attempt, recordMove } = fakeClient([{ status: 409, body: { error: 'Slot taken', code: 'conflict' } }]);
  const res = await withCellFollow(attempt, recordMove);
  assert.equal(res.status, 409);
  assert.equal(state.calls.length, 1);
  assert.equal(state.moves.length, 0);
});

test('a move to an invalid address throws without a retry or a record', async () => {
  const { state, attempt, recordMove } = fakeClient([
    { status: 409, body: wrongCellBody({ apiBaseUrl: 'https://evil.example/api/v1' }) },
    { status: 200, body: {} },
  ]);
  await assert.rejects(withCellFollow(attempt, recordMove), CellRoutingError);
  assert.equal(state.calls.length, 1);
  assert.equal(state.moves.length, 0);
});

test('a failing recordMove stops the retry', async () => {
  const { state, attempt } = fakeClient([{ status: 409, body: wrongCellBody() }, { status: 200, body: {} }]);
  await assert.rejects(
    withCellFollow(attempt, () => {
      throw new CellRoutingError('no account');
    }),
    CellRoutingError,
  );
  assert.equal(state.calls.length, 1);
});
