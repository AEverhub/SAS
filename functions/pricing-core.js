'use strict';

function validMode(value) {
  return ['time', 'global', 'none'].includes(value) ? value : 'time';
}

function validCount(value) {
  const count = Number.parseInt(value, 10);
  return Number.isSafeInteger(count) && count > 0 && count <= 1_000_000 ? count : 10;
}

function resolvePurchaseTerms(payload = {}, email, systemData = {}) {
  const kind = payload.kind === 'review' ? 'review' : 'quiz';
  const code = String(payload.code || '').trim().slice(0, 120);
  if (kind === 'quiz') {
    if (!code) return { ok: false, reason: 'missing_code' };
    if (systemData.publicQuizzes?.[code] !== true) return { ok: false, reason: 'quiz_unavailable' };
  }

  const global = systemData.quizLimits?.[code] || {};
  const emailKey = String(email || '').trim().toLowerCase();
  const personal = systemData.userQuizLimits?.[emailKey]?.[code] || {};
  const configuredPrice = Number(global.price);
  const basePrice = Number.isFinite(configuredPrice) && configuredPrice > 0 && configuredPrice <= 1_000_000
    ? configuredPrice
    : 10;
  const limit = kind === 'review'
    ? { mode: 'time', count: 1 }
    : {
      mode: validMode(personal.mode || global.mode),
      count: validCount(personal.count || global.count)
    };
  return { ok: true, kind, code, basePrice, limit };
}

module.exports = { resolvePurchaseTerms, validMode, validCount };
