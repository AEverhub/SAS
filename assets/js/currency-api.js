import { FIREBASE_CONFIG } from './config.js';

const BANK_PATH = 'system_data/pointsBank';
const requestCacheKey = 'rms_currency_pending_requests_v1';
const endpoint = `${FIREBASE_CONFIG.databaseURL.replace(/\/$/, '')}`;

function requestId() {
  return (globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
}
function readCache() {
  try { return JSON.parse(sessionStorage.getItem(requestCacheKey) || '{}'); } catch { return {}; }
}
function writeCache(cache) {
  try { sessionStorage.setItem(requestCacheKey, JSON.stringify(cache)); } catch {}
}
function errorFor(reason) {
  const messages = {
    not_admin: '只有管理員可以執行此操作。', unauthenticated: '請先登入後再操作錢包。',
    invalid_amount: '請輸入有效數量。', insufficient_permanent_points: '永久積分不足；限時積分不能兌換貨幣。',
    insufficient_currency: '貨幣餘額不足。', offer_unavailable: '此套裝已下架或不存在。',
    invalid_offers: '商品資料無效，請檢查套裝內容與價格。', invalid_admin_adjustment: '管理操作資料不完整。',
    invalid_request_id: '交易識別碼無效，請重新操作。', insufficient: '餘額不足。'
  };
  const error = new Error(messages[reason] || '操作未完成，請稍後再試。');
  error.code = reason;
  error.reason = reason;
  return error;
}
function checkResponse(response) {
  if (response.ok) return;
  const error = new Error(response.status === 401 || response.status === 403 ? '資料庫拒絕此次操作，請確認登入狀態與資料庫規則。' : `錢包資料庫連線失敗（HTTP ${response.status}）。`);
  error.code = `http-${response.status}`;
  throw error;
}
async function readJson(url, token, headers = {}) {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, ...headers } });
  checkResponse(response);
  return { response, value: await response.json() };
}

// RTDB REST 的 ETag + If-Match 提供 compare-and-swap；412 時重新讀取後重算，避免併發覆寫。
async function transactBank(user, update) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const token = await user.getIdToken();
    const url = `${endpoint}/${BANK_PATH}.json?auth=${encodeURIComponent(token)}`;
    const { response: readResponse, value: current } = await readJson(url, token, { 'X-Firebase-ETag': 'true' });
    const etag = readResponse.headers.get('ETag');
    if (!etag) throw new Error('資料庫沒有提供交易版本標記，為避免覆寫資料，本次交易已中止。');
    const next = update(current);
    if (next === undefined) return { committed: false, value: current };
    const writeResponse = await fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'If-Match': etag },
      body: JSON.stringify(next)
    });
    if (writeResponse.status === 412) {
      await new Promise(resolve => setTimeout(resolve, Math.min(250, 15 * (attempt + 1))));
      continue;
    }
    checkResponse(writeResponse);
    return { committed: true, value: await writeResponse.json() };
  }
  throw new Error('錢包交易目前太忙，請稍後再試。');
}

async function authenticatedRole(user) {
  const token = await user.getIdToken();
  if (String(user.email || '').trim().toLowerCase() === 'admin@rms.com') return true;
  const url = `${endpoint}/rmsweb/roles/${encodeURIComponent(user.uid)}.json?auth=${encodeURIComponent(token)}`;
  const { value } = await readJson(url, token);
  return value === 'admin';
}

export function makeCurrencyApi(auth) {
  return async function currencyAction(action, payload = {}) {
    const user = auth.currentUser;
    if (!user) throw errorFor('unauthenticated');
    const isAdmin = await authenticatedRole(user);
    const uid = String(user.uid || '');
    const email = String(user.email || '').trim().toLowerCase();
    const core = globalThis.CurrencyCore;
    if (!core?.applyCurrencyAction || !core?.currencyReadModel) throw new Error('貨幣交易核心尚未載入，請重新整理頁面。');

    if (action === 'adminAdjust') {
      if (!isAdmin) throw errorFor('not_admin');
      const targetUid = String(payload.targetUid || '').trim();
      if (!targetUid) throw errorFor('invalid_admin_adjustment');
      const token = await user.getIdToken();
      const profileUrl = `${endpoint}/rmsweb/users/${encodeURIComponent(targetUid)}.json?auth=${encodeURIComponent(token)}`;
      const { value: profile } = await readJson(profileUrl, token);
      const username = String(profile?.username || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('找不到指定會員帳號。');
      payload = { ...payload, targetEmail: `${username}@rms.com` };
    }

    if (action === 'get' || action === 'adminHistory') {
      if (action === 'adminHistory' && !isAdmin) throw errorFor('not_admin');
      const token = await user.getIdToken();
      const url = `${endpoint}/${BANK_PATH}.json?auth=${encodeURIComponent(token)}`;
      const { value: bank } = await readJson(url, token);
      return { ok: true, ...core.currencyReadModel(bank || {}, { uid, email, isAdmin }) };
    }

    if (!['setOffers', 'redeem', 'buyPoints', 'adminAdjust'].includes(action)) throw new Error('不支援的貨幣操作。');
    if (['setOffers', 'adminAdjust'].includes(action) && !isAdmin) throw errorFor('not_admin');

    const signature = JSON.stringify([action, payload]);
    const retryable = action !== 'setOffers';
    const cache = retryable ? readCache() : {};
    const id = retryable ? (cache[signature] || requestId()) : '';
    if (retryable) { cache[signature] = id; writeCache(cache); }
    const transactionPayload = retryable ? { ...payload, requestId: id } : payload;
    let outcome = { ok: false, reason: 'transaction_not_committed' };
    const now = Date.now();
    const result = await transactBank(user, current => {
      const bank = current && typeof current === 'object' ? JSON.parse(JSON.stringify(current)) : {};
      const before = JSON.stringify(bank);
      outcome = core.applyCurrencyAction(bank, { action, uid, email, isAdmin, payload: transactionPayload, now });
      if (!outcome.ok || !outcome.changed || JSON.stringify(bank) === before) return;
      return bank;
    });
    if (!outcome.ok) throw errorFor(outcome.reason);
    if (retryable) {
      const latest = readCache();
      if (latest[signature] === id) delete latest[signature];
      writeCache(latest);
    }
    return { ...outcome, ...core.currencyReadModel(result.value || {}, { uid, email, isAdmin, now }), committed: result.committed };
  };
}
