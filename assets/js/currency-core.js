(function () {
'use strict';

const pointsBankCore = typeof module !== 'undefined' && module.exports
  ? require('./points-bank-core')
  : globalThis.PointsBankCore;
const {
  pointsBankKey, roundPoints, bankWallet, walletBalances,
  settleDueLoans, creditPermanent, addLedger
} = pointsBankCore;

const MAX_CURRENCY_OPERATION = 1_000_000;
const MAX_POINTS_OFFER = 100_000_000;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{12,80}$/;
const safeInt = (value, max = MAX_CURRENCY_OPERATION) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= max ? n : 0;
};
const cleanReason = value => String(value || '').trim().slice(0, 160);
const cleanText = (value, max) => String(value || '').trim().slice(0, max);
const operationKey = (uid, requestId) => `${pointsBankKey(uid)}_${requestId}`;
const currencyWallet = (bank, uid) => {
  bank.currencyWallets ||= {};
  const wallet = bank.currencyWallets[uid] ||= { balance: 0 };
  wallet.balance = Math.max(0, Math.floor(Number(wallet.balance) || 0));
  return wallet;
};
const addCurrencyLedger = (bank, row, now) => {
  bank.currencyLedger ||= {};
  const id = `currency_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  bank.currencyLedger[id] = { id, at: now, ...row };
  return id;
};
const publicOffers = bank => Object.values(bank.currencyOffers || {})
  .filter(x => x && x.enabled === true)
  .sort((a, b) => (a.order || 0) - (b.order || 0))
  .map(({ id, name, description, currencyCost, pointsAmount, order }) => ({ id, name, description, currencyCost, pointsAmount, order }));

function currencyReadModel(bank, { uid, email, isAdmin = false, now = Date.now() }) {
  const normalizedBank = bank || {};
  const points = bankWallet(normalizedBank, email);
  const pointBalances = walletBalances(points, now);
  const currency = currencyWallet(normalizedBank, uid).balance;
  const allLedger = Object.values(normalizedBank.currencyLedger || {}).sort((a, b) => Number(b.at) - Number(a.at));
  const ledger = isAdmin
    ? allLedger.slice(0, 100)
    : allLedger.filter(x => x.uid === uid || x.actorUid === uid).slice(0, 30);
  return {
    currencyBalance: currency,
    permanentPoints: pointBalances.permanent,
    timedPoints: pointBalances.timed,
    offers: isAdmin ? Object.values(normalizedBank.currencyOffers || {}).sort((a, b) => (a.order || 0) - (b.order || 0)) : publicOffers(normalizedBank),
    ledger,
    admin: !!isAdmin
  };
}

function applyCurrencyAction(bank, { action, uid, email, isAdmin = false, payload = {}, now = Date.now() }) {
  bank.currencyWallets ||= {};
  bank.currencyOffers ||= {};
  bank.currencyLedger ||= {};
  bank.currencyOps ||= {};
  if (!uid || !email) return { ok: false, reason: 'unauthenticated' };

  if (action === 'get') return { ok: true, changed: false, ...currencyReadModel(bank, { uid, email, isAdmin, now }) };
  if (action === 'adminHistory') {
    if (!isAdmin) return { ok: false, reason: 'not_admin' };
    return { ok: true, changed: false, ...currencyReadModel(bank, { uid, email, isAdmin, now }) };
  }
  if (action === 'setOffers') {
    if (!isAdmin) return { ok: false, reason: 'not_admin' };
    if (!Array.isArray(payload.offers) || payload.offers.length > 50) return { ok: false, reason: 'invalid_offers' };
    const offers = {};
    for (let i = 0; i < payload.offers.length; i++) {
      const item = payload.offers[i] || {};
      const id = cleanText(item.id, 48);
      const name = cleanText(item.name, 50);
      const description = cleanText(item.description, 180);
      const currencyCost = safeInt(item.currencyCost);
      const pointsAmount = safeInt(item.pointsAmount, MAX_POINTS_OFFER);
      if (!/^[A-Za-z0-9_-]{1,48}$/.test(id) || !name || !currencyCost || !pointsAmount || offers[id]) return { ok: false, reason: 'invalid_offers' };
      offers[id] = { id, name, description, currencyCost, pointsAmount, enabled: item.enabled !== false, order: i + 1, updatedAt: now };
    }
    bank.currencyOffers = offers;
    return { ok: true, changed: true, ...currencyReadModel(bank, { uid, email, isAdmin, now }) };
  }

  const requestId = String(payload.requestId || '');
  if (!REQUEST_ID_RE.test(requestId)) return { ok: false, reason: 'invalid_request_id' };
  const opKey = operationKey(uid, requestId);
  if (bank.currencyOps[opKey]) return { ok: true, changed: false, replayed: true, ...bank.currencyOps[opKey] };

  let result;
  if (action === 'redeem') {
    const amount = safeInt(payload.currencyAmount);
    if (!amount) return { ok: false, reason: 'invalid_amount' };
    settleDueLoans(bank, email, now);
    const pointsWallet = bankWallet(bank, email);
    const pointsCost = amount * 10;
    if (pointsWallet.permanent + 0.0001 < pointsCost) return { ok: false, reason: 'insufficient_permanent_points', balance: pointsWallet.permanent, required: pointsCost };
    pointsWallet.permanent = roundPoints(pointsWallet.permanent - pointsCost);
    const coins = currencyWallet(bank, uid);
    coins.balance += amount;
    const ledgerId = addCurrencyLedger(bank, { type: 'redeem_permanent_points', uid, email, amount, pointsAmount: pointsCost, balanceAfter: coins.balance }, now);
    addLedger(bank, { type: 'currency_redeem', userEmail: email, amount: pointsCost, currencyAmount: amount, currencyLedgerId: ledgerId, pointType: 'permanent' }, now);
    result = { ok: true, changed: true, type: action, amount, currencyBalance: coins.balance, pointsBalance: pointsWallet.permanent, ledgerId };
  } else if (action === 'buyPoints') {
    const offerId = cleanText(payload.offerId, 48);
    const offer = bank.currencyOffers[offerId];
    if (!offer || offer.enabled !== true) return { ok: false, reason: 'offer_unavailable' };
    const coins = currencyWallet(bank, uid);
    if (coins.balance < offer.currencyCost) return { ok: false, reason: 'insufficient_currency', balance: coins.balance, required: offer.currencyCost };
    coins.balance -= offer.currencyCost;
    const pointsWallet = bankWallet(bank, email);
    creditPermanent(pointsWallet, offer.pointsAmount);
    const ledgerId = addCurrencyLedger(bank, { type: 'buy_permanent_points', uid, email, offerId, offerName: offer.name, amount: offer.currencyCost, pointsAmount: offer.pointsAmount, balanceAfter: coins.balance }, now);
    addLedger(bank, { type: 'currency_points_purchase', userEmail: email, amount: offer.pointsAmount, currencyAmount: offer.currencyCost, currencyLedgerId: ledgerId, pointType: 'permanent', offerId }, now);
    result = { ok: true, changed: true, type: action, amount: offer.currencyCost, pointsAmount: offer.pointsAmount, currencyBalance: coins.balance, pointsBalance: pointsWallet.permanent, ledgerId };
  } else if (action === 'adminAdjust') {
    if (!isAdmin) return { ok: false, reason: 'not_admin' };
    const targetUid = cleanText(payload.targetUid, 128);
    const targetEmail = cleanText(payload.targetEmail, 254).toLowerCase();
    const direction = payload.direction === 'issue' || payload.direction === 'deduct' ? payload.direction : '';
    const amount = safeInt(payload.amount);
    const reason = cleanReason(payload.reason);
    if (!targetUid || !targetEmail || !direction || !amount || !reason) return { ok: false, reason: 'invalid_admin_adjustment' };
    const coins = currencyWallet(bank, targetUid);
    if (direction === 'deduct' && coins.balance < amount) return { ok: false, reason: 'insufficient_currency', balance: coins.balance, required: amount };
    coins.balance += direction === 'issue' ? amount : -amount;
    const ledgerId = addCurrencyLedger(bank, { type: direction === 'issue' ? 'admin_issue' : 'admin_deduct', uid: targetUid, email: targetEmail, actorUid: uid, actorEmail: email, amount, balanceAfter: coins.balance, reason }, now);
    result = { ok: true, changed: true, type: 'adminAdjust', direction, amount, currencyBalance: coins.balance, ledgerId };
  } else {
    return { ok: false, reason: 'unknown_action' };
  }

  if (result.ok) {
    bank.currencyOps[opKey] = { ...result, requestId };
    addLedger(bank, { type: 'currency_operation', userEmail: email, actorEmail: email, requestId, currencyLedgerId: result.ledgerId, operation: action }, now);
  }
  return result;
}

const currencyCore = {
  MAX_CURRENCY_OPERATION, MAX_POINTS_OFFER, REQUEST_ID_RE,
  applyCurrencyAction, currencyReadModel, currencyWallet, publicOffers
};
if (typeof module !== 'undefined' && module.exports) module.exports = currencyCore;
if (typeof globalThis !== 'undefined') globalThis.CurrencyCore = currencyCore;

})();
