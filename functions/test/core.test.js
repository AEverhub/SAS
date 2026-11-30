'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { POINTS_BANK_DEFAULT, bankWallet, doPointsAction } = require('../points-bank-core');
const { applyCurrencyAction } = require('../currency-core');
const { resolvePurchaseTerms } = require('../pricing-core');

const now = 1_800_000_000_000;
const user = { uid: 'member-1', email: 'member@rms.com', isAdmin: false };
const admin = { uid: 'admin-1', email: 'admin@rms.com', isAdmin: true };
const freshBank = () => JSON.parse(JSON.stringify(POINTS_BANK_DEFAULT));
const request = id => ({ requestId: id || 'request_1234567890' });

 test('10 permanent points redeem for 1 currency; timed points remain untouched', () => {
  const bank = freshBank();
  const wallet = bankWallet(bank, user.email);
  wallet.permanent = 30;
  wallet.timedLots.push({ id: 'timed-1', amount: 50, expiresAt: now + 60_000 });
  const result = applyCurrencyAction(bank, { action: 'redeem', ...user, payload: { ...request(), currencyAmount: 2 }, now });
  assert.equal(result.ok, true);
  assert.equal(result.currencyBalance, 2);
  assert.equal(bankWallet(bank, user.email).permanent, 10);
  assert.equal(bankWallet(bank, user.email).timedLots[0].amount, 50);
});

test('redemption fails when only timed points are sufficient', () => {
  const bank = freshBank();
  bankWallet(bank, user.email).timedLots.push({ id: 'timed-1', amount: 100, expiresAt: now + 60_000 });
  const result = applyCurrencyAction(bank, { action: 'redeem', ...user, payload: { ...request(), currencyAmount: 1 }, now });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'insufficient_permanent_points');
  assert.equal(bank.currencyWallets[user.uid], undefined);
});

test('redemption rejects insufficient permanent balance', () => {
  const bank = freshBank();
  bankWallet(bank, user.email).permanent = 9.99;
  const result = applyCurrencyAction(bank, { action: 'redeem', ...user, payload: { ...request(), currencyAmount: 1 }, now });
  assert.equal(result.reason, 'insufficient_permanent_points');
  assert.equal(bankWallet(bank, user.email).permanent, 9.99);
});

test('non-admin cannot edit offers or issue currency', () => {
  const bank = freshBank();
  assert.equal(applyCurrencyAction(bank, { action: 'setOffers', ...user, payload: { offers: [] }, now }).reason, 'not_admin');
  assert.equal(applyCurrencyAction(bank, { action: 'adminAdjust', ...user, payload: { ...request(), targetUid: 'victim', targetEmail: 'victim@rms.com', direction: 'issue', amount: 10, reason: 'test' }, now }).reason, 'not_admin');
  assert.equal(bank.currencyWallets.victim, undefined);
});

test('admin can issue and deduct currency with a ledger reason', () => {
  const bank = freshBank();
  const issued = applyCurrencyAction(bank, { action: 'adminAdjust', ...admin, payload: { ...request('issue_1234567890'), targetUid: user.uid, targetEmail: user.email, direction: 'issue', amount: 7, reason: '測試發行' }, now });
  assert.equal(issued.ok, true);
  const deducted = applyCurrencyAction(bank, { action: 'adminAdjust', ...admin, payload: { ...request('deduct_1234567890'), targetUid: user.uid, targetEmail: user.email, direction: 'deduct', amount: 2, reason: '測試扣除' }, now });
  assert.equal(deducted.ok, true);
  assert.equal(bank.currencyWallets[user.uid].balance, 5);
  assert.equal(Object.values(bank.currencyLedger).some(row => row.reason === '測試扣除'), true);
});

test('configured offer purchase credits permanent points exactly once', () => {
  const bank = freshBank();
  bank.currencyOffers.pack_a = { id: 'pack_a', name: '基本套裝', currencyCost: 3, pointsAmount: 40, enabled: true };
  bank.currencyWallets ||= {};
  bank.currencyWallets[user.uid] = { balance: 5 };
  const payload = { ...request('purchase_1234567890'), offerId: 'pack_a' };
  const first = applyCurrencyAction(bank, { action: 'buyPoints', ...user, payload, now });
  assert.equal(first.ok, true);
  assert.equal(first.pointsBalance, 40);
  assert.equal(bank.currencyWallets[user.uid].balance, 2);
  const replay = applyCurrencyAction(bank, { action: 'buyPoints', ...user, payload, now: now + 1 });
  assert.equal(replay.ok, true);
  assert.equal(replay.replayed, true);
  assert.equal(bank.currencyWallets[user.uid].balance, 2);
  assert.equal(bankWallet(bank, user.email).permanent, 40);
});

test('request IDs are scoped to the authenticated user', () => {
  const bank = freshBank();
  bank.currencyOffers.pack_a = { id: 'pack_a', name: '基本套裝', currencyCost: 1, pointsAmount: 10, enabled: true };
  bank.currencyWallets = { [user.uid]: { balance: 2 }, 'member-2': { balance: 2 } };
  const sharedPayload = { ...request('same_request_123'), offerId: 'pack_a' };
  applyCurrencyAction(bank, { action: 'buyPoints', ...user, payload: sharedPayload, now });
  const other = { uid: 'member-2', email: 'other@rms.com', isAdmin: false };
  const second = applyCurrencyAction(bank, { action: 'buyPoints', ...other, payload: sharedPayload, now });
  assert.equal(second.ok, true);
  assert.equal(second.replayed, undefined);
  assert.equal(bank.currencyWallets['member-2'].balance, 1);
});

test('server pricing ignores client-supplied amount and uses authoritative configuration', () => {
  const system = {
    publicQuizzes: { math: true },
    quizLimits: { math: { mode: 'global', count: 3, price: 25 } },
    userQuizLimits: { 'member@rms.com': { math: { mode: 'none', count: 1 } } }
  };
  const terms = resolvePurchaseTerms({ kind: 'quiz', code: 'math', basePrice: 0.01, limit: { mode: 'none', count: 999999 } }, user.email, system);
  assert.deepEqual(terms, { ok: true, kind: 'quiz', code: 'math', basePrice: 25, limit: { mode: 'none', count: 1 } });
});

test('unlimited mode does not apply the configured count as a hard cap', () => {
  const bank = freshBank();
  bank.treasuryEmail = admin.email;
  bankWallet(bank, user.email).permanent = 5;
  bankWallet(bank, admin.email);
  const payload = { email: user.email, code: 'math', deviceId: 'device-a', basePrice: 1, limit: { mode: 'none', count: 1 }, expectedCost: 1 };
  assert.equal(doPointsAction(bank, 'buy', payload, now).ok, true);
  assert.equal(doPointsAction(bank, 'buy', payload, now + 1).ok, true);
  assert.equal(bankWallet(bank, user.email).permanent, 3);
});

test('server pricing rejects unpublished quiz and applies the review multiplier input correctly', () => {
  const system = { publicQuizzes: { math: false }, quizLimits: { math: { price: 12 } } };
  assert.equal(resolvePurchaseTerms({ kind: 'quiz', code: 'math' }, user.email, system).reason, 'quiz_unavailable');
  const review = resolvePurchaseTerms({ kind: 'review', code: 'math', basePrice: 1 }, user.email, system);
  assert.deepEqual(review, { ok: true, kind: 'review', code: 'math', basePrice: 12, limit: { mode: 'time', count: 1 } });
});
