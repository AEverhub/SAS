'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const {
  POINTS_BANK_DEFAULT, cleanPointsBank, pointsBankKey, doPointsAction
} = require('./points-bank-core');
const { resolvePurchaseTerms } = require('./pricing-core');
const { applyCurrencyAction, currencyReadModel } = require('./currency-core');

initializeApp({ databaseURL: 'https://rms-quiz-system-dbserver-default-rtdb.asia-southeast1.firebasedatabase.app' });
const db = getDatabase();
const authAdmin = getAuth();
const REGION = 'asia-southeast1';
const bankRef = db.ref('system_data/pointsBank');
const uidKey = value => String(value || '').trim();
const lowerEmail = value => String(value || '').trim().toLowerCase();

async function isAdmin(uid, email) {
  if (lowerEmail(email) === 'admin@rms.com') return true;
  const snap = await db.ref(`rmsweb/roles/${uid}`).get();
  return snap.val() === 'admin';
}

function requireUser(request) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', '請先登入。');
  const email = lowerEmail(request.auth.token.email);
  if (!email) throw new HttpsError('failed-precondition', '目前帳號未提供可識別的信箱。');
  return { uid: uidKey(request.auth.uid), email };
}

function safeFailure(reason) {
  const map = {
    not_admin: ['permission-denied', '只有管理員可以執行此操作。'],
    missing_user: ['not-found', '找不到指定帳號。'],
    missing_code: ['invalid-argument', '題庫資料不完整。'],
    quiz_unavailable: ['failed-precondition', '此題庫目前未公開，無法兌換。'],
    invalid_recipient: ['invalid-argument', '收款帳號無效。'],
    invalid_amount: ['invalid-argument', '請輸入有效數量。'],
    invalid_reason: ['invalid-argument', '請填寫操作理由。'],
    invalid_grant: ['invalid-argument', '發放資料或到期時間無效。'],
    insufficient: ['failed-precondition', '餘額不足。'],
    insufficient_permanent_points: ['failed-precondition', '永久積分不足；限時積分不能兌換貨幣。'],
    insufficient_currency: ['failed-precondition', '貨幣餘額不足。'],
    offer_unavailable: ['failed-precondition', '此套裝已下架或不存在。'],
    invalid_offers: ['invalid-argument', '商品資料無效，請檢查套裝內容與價格。'],
    invalid_admin_adjustment: ['invalid-argument', '管理操作資料不完整。'],
    invalid_request_id: ['invalid-argument', '交易識別碼無效，請重新操作。'],
    treasury_not_configured: ['failed-precondition', '積分銀行尚未設定管理帳戶。'],
    account_global_limit: ['failed-precondition', '此帳號已達永久兌換次數上限。'],
    device_global_limit: ['failed-precondition', '此裝置已達永久兌換次數上限。'],
    overdue: ['failed-precondition', '請先處理逾期積分貸款。'],
    limit: ['failed-precondition', '借款金額超過上限。'],
    loan_limit: ['failed-precondition', '借款金額超過可用上限。'],
    admin_loan_not_needed: ['failed-precondition', '管理員不需要申請積分貸款。'],
    price_changed: ['failed-precondition', '價格已變動，請重新確認。'],
    loan_amount_changed: ['failed-precondition', '餘額已變動，請重新確認借款金額。'],
    invalid_treasury_adjustment: ['invalid-argument', '銀行調整資料無效。']
  };
  const [code, message] = map[reason] || ['failed-precondition', '操作未完成，請稍後再試。'];
  return new HttpsError(code, message, { reason });
}

function userState(bank, { uid, email, admin, deviceId = '' }) {
  const clean = cleanPointsBank(bank);
  if (admin) return clean;
  const emailKey = pointsBankKey(email);
  const deviceKey = String(deviceId || '').slice(0, 128);
  const deviceStats = deviceKey ? { [deviceKey]: clean.purchaseCounts.devices[deviceKey] || {} } : {};
  return {
    ...POINTS_BANK_DEFAULT,
    treasuryEmail: clean.treasuryEmail,
    wallets: { [emailKey]: clean.wallets[emailKey] || { permanent: 0, timedLots: [] } },
    purchaseCounts: {
      accounts: { [emailKey]: clean.purchaseCounts.accounts[emailKey] || {} },
      devices: deviceStats
    },
    loanLimits: { [emailKey]: clean.loanLimits[emailKey] || 0 },
    loans: Object.fromEntries(Object.entries(clean.loans).filter(([, loan]) => pointsBankKey(loan.userEmail) === emailKey)),
    ledger: Object.fromEntries(Object.entries(clean.ledger).filter(([, row]) => pointsBankKey(row.userEmail) === emailKey || pointsBankKey(row.fromEmail) === emailKey || pointsBankKey(row.toEmail) === emailKey))
  };
}

async function transactPointsAction(request, user, admin) {
  const input = request.data || {};
  const action = String(input.action || '');
  const payload = { ...(input.payload || {}) };
  const adminOnly = new Set(['setTreasury', 'adminGrant', 'adminDeduct', 'adminTreasuryDisburse', 'adminTreasuryAdjust', 'setLoanLimit']);
  if (adminOnly.has(action) && !admin) throw new HttpsError('permission-denied', '只有管理員可以執行此管理操作。');

  if (action === 'buy' && !admin) {
    const systemSnapshot = await db.ref('system_data').get();
    const systemData = systemSnapshot.val() || {};
    const terms = resolvePurchaseTerms(payload, user.email, systemData);
    if (!terms.ok) throw safeFailure(terms.reason);
    payload.basePrice = terms.basePrice;
    payload.limit = terms.limit;
  }

  if (action === 'adminGrant') {
    const recipients = Array.isArray(payload.recipients) ? payload.recipients : [];
    if (recipients.length > 500) throw new HttpsError('invalid-argument', '單次發放人數不可超過 500。');
    for (const email of recipients) {
      try { await authAdmin.getUserByEmail(lowerEmail(email)); }
      catch { throw new HttpsError('not-found', '發放對象中有不存在的帳號。'); }
    }
  }
  for (const key of ['targetEmail', 'toEmail']) {
    if (payload[key]) {
      try { payload[key] = (await authAdmin.getUserByEmail(lowerEmail(payload[key]))).email; }
      catch { throw new HttpsError('not-found', '找不到指定帳號。'); }
    }
  }
  payload.email = user.email;
  payload.actorRole = admin ? 'admin' : 'user';
  payload.actorEmail = admin ? user.email : '';

  let outcome = { ok: false, reason: 'transaction_not_committed' };
  const now = Date.now();
  const result = await bankRef.transaction(current => {
    const bank = cleanPointsBank(current);
    const before = JSON.stringify(bank);
    outcome = doPointsAction(bank, action, payload, now);
    const stateChanged = JSON.stringify(bank) !== before;
    if (!outcome.ok && !stateChanged) return;
    if (!outcome.changed && action !== 'refresh' && !stateChanged) return;
    return bank;
  }, undefined, false);
  const bank = cleanPointsBank(result.snapshot.val());
  if (!outcome.ok) throw safeFailure(outcome.reason);
  return { ...outcome, committed: result.committed, state: userState(bank, { ...user, admin, deviceId: payload.deviceId }) };
}

async function transactCurrency(request, user, admin) {
  const input = request.data || {};
  const action = String(input.action || '');
  const payload = { ...(input.payload || {}) };
  if (action === 'adminAdjust') {
    if (!admin) throw new HttpsError('permission-denied', '只有管理員可以發行或扣除貨幣。');
    const targetUid = uidKey(payload.targetUid);
    if (!targetUid) throw new HttpsError('invalid-argument', '請選擇帳號。');
    let target;
    try { target = await authAdmin.getUser(targetUid); }
    catch { throw new HttpsError('not-found', '找不到指定帳號。'); }
    payload.targetEmail = lowerEmail(target.email);
  }
  if (action === 'setOffers' && !admin) throw new HttpsError('permission-denied', '只有管理員可以管理商城套裝。');
  if (!['get', 'adminHistory', 'setOffers', 'redeem', 'buyPoints', 'adminAdjust'].includes(action)) {
    throw new HttpsError('invalid-argument', '不支援的貨幣操作。');
  }
  if (action === 'get' || action === 'adminHistory') {
    if (action === 'adminHistory' && !admin) throw new HttpsError('permission-denied', '只有管理員可以查看貨幣流水。');
    const snap = await bankRef.get();
    return { ok: true, ...currencyReadModel(snap.val() || {}, { ...user, isAdmin: admin }) };
  }

  let outcome = { ok: false, reason: 'transaction_not_committed' };
  const now = Date.now();
  const result = await bankRef.transaction(current => {
    const bank = cleanPointsBank(current);
    const before = JSON.stringify(bank);
    outcome = applyCurrencyAction(bank, { action, uid: user.uid, email: user.email, isAdmin: admin, payload, now });
    const stateChanged = JSON.stringify(bank) !== before;
    if (!outcome.ok && !stateChanged) return;
    if (!outcome.changed && !stateChanged) return;
    return bank;
  }, undefined, false);
  if (!outcome.ok) throw safeFailure(outcome.reason);
  const state = cleanPointsBank(result.snapshot.val());
  const model = currencyReadModel(state, { ...user, isAdmin: admin, now });
  return { ...outcome, ...model, committed: result.committed };
}

exports.pointsBankApi = onCall({ region: REGION }, async request => {
  const user = requireUser(request);
  const admin = await isAdmin(user.uid, user.email);
  return transactPointsAction(request, user, admin);
});

exports.currencyApi = onCall({ region: REGION }, async request => {
  const user = requireUser(request);
  const admin = await isAdmin(user.uid, user.email);
  return transactCurrency(request, user, admin);
});
