import { currencyAction, getVal } from '../fb.js';
import { $, icon, toast, busy, confirmDlg, fmtDate, errText } from '../ui.js';
import { esc } from '../md.js';

const pane = () => $('#pane');
const fmt = value => new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 }).format(Math.max(0, Number(value) || 0));
const typeNames = { redeem_permanent_points: '永久積分兌換', buy_permanent_points: '商城購買積分', admin_issue: '管理員發行貨幣', admin_deduct: '管理員扣除貨幣' };
const makeId = () => `pack_${(crypto.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 28)}`;

function offerRow(offer = {}) {
  const id = offer.id || makeId();
  return `<div class="currency-offer-row" data-id="${esc(id)}">
    <label class="field"><span>套裝名稱</span><input class="inp" name="name" maxlength="50" value="${esc(offer.name || '')}" required></label>
    <label class="field"><span>貨幣價格</span><input class="inp" name="currencyCost" type="number" min="1" max="1000000" step="1" value="${esc(offer.currencyCost ?? 1)}" required></label>
    <label class="field"><span>永久積分</span><input class="inp" name="pointsAmount" type="number" min="1" max="100000000" step="1" value="${esc(offer.pointsAmount ?? 10)}" required></label>
    <label class="field"><span>說明</span><input class="inp" name="description" maxlength="180" value="${esc(offer.description || '')}" placeholder="選填"></label>
    <div class="row"><label class="chk"><input type="checkbox" name="enabled" ${offer.enabled === false ? '' : 'checked'}>上架</label><button class="icb del" type="button" data-remove-offer aria-label="移除此套裝">${icon('trash')}</button></div>
  </div>`;
}

function ledgerHtml(rows = []) {
  if (!rows.length) return '<div class="card empty"><p>目前沒有貨幣交易記錄</p></div>';
  return `<div class="tscroll"><table class="tbl"><thead><tr><th>時間</th><th>交易</th><th>帳號</th><th>貨幣</th><th>積分</th><th>管理員／理由</th></tr></thead><tbody>${rows.map(row => `<tr>
    <td style="white-space:nowrap">${fmtDate(row.at)}</td><td><span class="currency-ledger-type">${esc(typeNames[row.type] || row.type || '交易')}</span></td>
    <td>${esc(row.email || row.uid || '—')}</td><td>${row.type === 'admin_deduct' || row.type === 'buy_permanent_points' ? '−' : '+'}${fmt(row.amount)}</td>
    <td>${row.pointsAmount ? `${row.type === 'redeem_permanent_points' ? '−' : '+'}${fmt(row.pointsAmount)}` : '—'}</td>
    <td>${esc(row.actorEmail || '—')}${row.reason ? `<div class="dim">${esc(row.reason)}</div>` : ''}${row.offerName ? `<div class="dim">${esc(row.offerName)}</div>` : ''}</td>
  </tr>`).join('')}</tbody></table></div>`;
}

export async function renderCurrencyAdmin() {
  pane().innerHTML = `<div class="ph"><div><h2>${icon('sparkles')}貨幣商城管理</h2><p class="muted">管理會員貨幣、設定積分套裝並檢視全站錢包流水。</p></div></div><div class="skel"></div>`;
  try {
    const [model, usersRaw] = await Promise.all([currencyAction('adminHistory'), getVal('users')]);
    const users = Object.entries(usersRaw || {}).map(([uid, user]) => ({ uid, ...user })).filter(user => user.username);
    pane().innerHTML = `<div class="currency-admin-grid">
      <section class="card"><div class="ph"><div><h2>${icon('box')}積分套裝</h2><p class="muted">會員使用貨幣購買後，獲得的積分一律為永久積分。</p></div><button class="btn ghost sm" type="button" id="currencyAddOffer">${icon('plus')}新增套裝</button></div>
        <form id="currencyOfferForm"><div class="currency-offer-editor" id="currencyOfferRows">${(model.offers || []).map(offerRow).join('')}</div><div class="row" style="margin-top:16px"><button class="btn pri" type="submit">${icon('save')}儲存商城套裝</button></div></form></section>
      <section class="card"><div class="ph"><div><h2>${icon('users')}管理員調整貨幣</h2><p class="muted">發行或扣除會寫入不可省略的交易流水。</p></div></div>
        <form id="currencyAdjustForm"><label class="field"><span>會員帳號</span><select class="inp" name="uid" required><option value="">選擇帳號</option>${users.map(user => `<option value="${esc(user.uid)}">${esc(user.name || user.username)}（${esc(user.username)}）</option>`).join('')}</select></label>
          <label class="field"><span>操作</span><select class="inp" name="direction"><option value="issue">發行貨幣</option><option value="deduct">扣除貨幣</option></select></label>
          <label class="field"><span>數量（整數）</span><input class="inp" name="amount" type="number" min="1" max="1000000" step="1" inputmode="numeric" required></label>
          <label class="field"><span>操作理由（必填）</span><input class="inp" name="reason" maxlength="160" required></label>
          <button class="btn pri" type="submit">執行貨幣調整</button></form></section>
    </div>
    <section class="currency-ledger"><div class="ph"><div><h2>${icon('file')}最近交易流水</h2><p class="muted">顯示最新 100 筆全站交易。</p></div><button class="btn ghost sm" type="button" id="currencyLedgerRefresh">${icon('refresh')}更新</button></div>${ledgerHtml(model.ledger || [])}</section>`;

    const offerForm = $('#currencyOfferForm');
    $('#currencyAddOffer').onclick = () => { $('#currencyOfferRows').insertAdjacentHTML('beforeend', offerRow({ id: makeId(), enabled: true })); };
    $('#currencyOfferRows').onclick = event => {
      if (!event.target.closest('[data-remove-offer]')) return;
      event.target.closest('.currency-offer-row').remove();
    };
    offerForm.onsubmit = async event => {
      event.preventDefault();
      const offers = [...$('#currencyOfferRows').querySelectorAll('.currency-offer-row')].map(row => ({
        id: row.dataset.id, name: row.querySelector('[name=name]').value.trim(), description: row.querySelector('[name=description]').value.trim(),
        currencyCost: Number(row.querySelector('[name=currencyCost]').value), pointsAmount: Number(row.querySelector('[name=pointsAmount]').value), enabled: row.querySelector('[name=enabled]').checked
      }));
      if (offers.some(item => !item.name || !Number.isSafeInteger(item.currencyCost) || item.currencyCost <= 0 || !Number.isSafeInteger(item.pointsAmount) || item.pointsAmount <= 0)) return toast('請確認名稱、整數貨幣價格與永久積分數量。', 'bad');
      const button = offerForm.querySelector('button[type="submit"]'); busy(button, true);
      try { await currencyAction('setOffers', { offers }); toast('商城套裝已更新'); renderCurrencyAdmin(); }
      catch (error) { toast(error.message || errText(error), 'bad', 4500); busy(button, false); }
    };
    $('#currencyAdjustForm').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget, uid = form.elements.uid.value, direction = form.elements.direction.value;
      const amount = Number(form.elements.amount.value), reason = form.elements.reason.value.trim();
      if (!uid || !Number.isSafeInteger(amount) || amount <= 0 || !reason) return toast('請完整填寫帳號、整數貨幣數量及理由。', 'bad');
      const directionText = direction === 'issue' ? '發行' : '扣除';
      if (!await confirmDlg(`確認${directionText}貨幣`, `即將對所選會員${directionText} ${fmt(amount)} 貨幣。此操作會留下管理流水。`, `確認${directionText}`)) return;
      const button = form.querySelector('button[type="submit"]'); busy(button, true);
      try { await currencyAction('adminAdjust', { targetUid: uid, direction, amount, reason }); toast(`已${directionText}貨幣`); renderCurrencyAdmin(); }
      catch (error) { toast(error.message || errText(error), 'bad', 4500); busy(button, false); }
    };
    $('#currencyLedgerRefresh').onclick = () => renderCurrencyAdmin();
  } catch (error) {
    pane().innerHTML = `<div class="notice">${icon('alert')}<div>${esc(error.message || errText(error))}</div></div>`;
  }
}
