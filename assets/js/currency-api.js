const endpoint = 'https://asia-southeast1-rms-quiz-system-dbserver.cloudfunctions.net/currencyApi';
const requestCacheKey = 'rms_currency_pending_requests_v1';

function requestId() {
  return (globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
}
function readCache() {
  try { return JSON.parse(sessionStorage.getItem(requestCacheKey) || '{}'); } catch { return {}; }
}
function writeCache(cache) {
  try { sessionStorage.setItem(requestCacheKey, JSON.stringify(cache)); } catch {}
}

export function makeCurrencyApi(auth) {
  return async function currencyAction(action, payload = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error('請先登入後再操作錢包。');
    const signature = JSON.stringify([action, payload]);
    const retryable = !['get', 'adminHistory', 'setOffers'].includes(action);
    const cache = retryable ? readCache() : {};
    const id = retryable ? (cache[signature] || requestId()) : '';
    if (retryable) { cache[signature] = id; writeCache(cache); }

    const token = await user.getIdToken();
    const body = { action, payload: retryable ? { ...payload, requestId: id } : payload };
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ data: body })
    });
    let envelope;
    try { envelope = await response.json(); } catch { throw new Error('錢包服務目前無法連線，請稍後再試。'); }
    if (!response.ok || envelope.error) {
      const error = envelope.error || {};
      const failure = new Error(error.message || '操作未完成，請稍後再試。');
      failure.code = error.status || `http-${response.status}`;
      failure.details = error.details;
      throw failure;
    }
    const result = envelope.result ?? envelope.data;
    if (retryable) {
      const latest = readCache();
      if (latest[signature] === id) delete latest[signature];
      writeCache(latest);
    }
    return result;
  };
}
