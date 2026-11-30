import { esc } from './md.js';
import { currencyAction } from './fb.js';
import { $, icon, toast, busy, confirmDlg, fmtDate, errText } from './ui.js';

const pane = () => $('#pane');
const fmt = value => new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 }).format(Math.max(0, Number(value) || 0));
const labels = {
  redeem_permanent_points: '永久積分兌換貨幣', buy_permanent_points: '兌換永久積分',
  admin_issue: '管理員發行', admin_deduct: '管理員扣除'
};

function ledgerHtml(rows = []) {
  if (!rows.length) return '<div class="card empty"><p>目前沒有錢包交易紀錄</p></div>';
  return `<div class="tscroll"><table class="tbl"><thead><tr><th>時間</th><th>交易</th><th>貨幣</th><th>積分</th></tr></thead><tbody>${rows.map(row => {
    const type = labels[row.type] || '錢包交易';
    const sign = row.type === 'admin_deduct' ? '−' : '+';
    const currencyDelta = row.type === 'redeem_permanent_points' || row.type === 'admin_issue' ? `${sign}${fmt(row.amount)}` : `${row.type === 'buy_permanent_points' || row.type === 'admin_deduct' ? '−' : ''}${fmt(row.amount)}`;
    const points = row.pointsAmount ? `${row.type === 'redeem_permanent_points' ? '−' : '+'}${fmt(row.pointsAmount)}` : '—';
    return `<tr><td style="white-space:nowrap">${fmtDate(row.at)}</td><td>${esc(type)}${row.offerName ? `<div class="dim">${esc(row.offerName)}</div>` : ''}${row.reason ? `<div class="dim">${esc(row.reason)}</div>` : ''}</td><td>${esc(currencyDelta)}</td><td>${esc(points)}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

export async function renderCurrencyMember() {
  pane().innerHTML = `<div class="ph"><div><h2>${icon('sparkles')}貨幣錢包與商城</h2><p class="muted">在 RMS 官網管理貨幣、兌換永久積分，或選購積分套裝。</p></div><button class="btn ghost sm" id="currencyRefresh">${icon('refresh')}更新</button></div><div class="skel"></div>`;
  try {
    const model = await currencyAction('get');
    pane().innerHTML = `<div class="currency-hero">
      <section class="currency-balance"><div class="currency-eyebrow">RMS 貨幣錢包</div><div class="currency-number">${fmt(model.currencyBalance)} <small>貨幣</small></div><div class="currency-sub">兌換與消費紀錄會同步保存在你的帳號中。</div></section>
      <section class="currency-point-box"><div class="currency-stat"><span>永久積分</span><b>${fmt(model.permanentPoints)} 點</b></div><div class="currency-stat"><span>限時積分</span><b>${fmt(model.timedPoints)} 點</b></div></section>
    </div>
    <section class="card"><div class="ph"><div><h2>${icon('refresh')}積分兌換貨幣</h2><p class="muted">兌換比例固定為 10 點永久積分兌換 1 貨幣；限時積分不能兌換。</p></div></div>
      <form id="currencyRedeem" class="currency-exchange"><label class="field"><span>兌換貨幣數量</span><input class="inp" name="amount" type="number" min="1" step="1" inputmode="numeric" placeholder="例如 5" required></label><button class="btn pri" type="submit">兌換</button><span class="hint">本次將扣除等值的永久積分。</span></form></section>
    <div class="ph" style="margin-top:30px"><div><h2>${icon('box')}積分套裝</h2><p class="muted">由管理員設定的商城套裝；兌換所得皆為永久積分。</p></div></div>
    <div class="currency-products" id="currencyOffers">${(model.offers || []).length ? model.offers.map(offer => `<article class="currency-product"><div class="currency-eyebrow">RMS POINTS</div><h3>${esc(offer.name)}</h3><p>${esc(offer.description || '將套裝積分加入你的永久積分餘額。')}</p><div class="product-price"><b>${fmt(offer.pointsAmount)}</b><span>永久積分</span></div><div class="product-price" style="padding-top:0"><b>${fmt(offer.currencyCost)}</b><span>貨幣</span></div><button class="btn glow sm" type="button" data-buy-offer="${esc(offer.id)}">兌換套裝</button></article>`).join('') : '<div class="card empty"><p>目前沒有上架的積分套裝，請稍後再來看看。</p></div>'}</div>
    <section class="currency-ledger"><div class="ph"><div><h2>${icon('file')}錢包明細</h2><p class="muted">最近的兌換、消費及管理員調整記錄。</p></div></div>${ledgerHtml(model.ledger || [])}</section>`;

    $('#currencyRefresh').onclick = () => renderCurrencyMember();
    $('#currencyRedeem').onsubmit = async event => {
      event.preventDefault();
      const amount = Number(event.currentTarget.elements.amount.value);
      if (!Number.isSafeInteger(amount) || amount <= 0) return toast('請輸入大於 0 的整數貨幣數量。', 'bad');
      if (!await confirmDlg('確認兌換貨幣', `將扣除 ${fmt(amount * 10)} 點永久積分，兌換 ${fmt(amount)} 貨幣。限時積分不會被使用。`, '確認兌換')) return;
      const button = event.currentTarget.querySelector('button[type="submit"]'); busy(button, true);
      try { await currencyAction('redeem', { currencyAmount: amount }); toast('已完成貨幣兌換'); renderCurrencyMember(); }
      catch (error) { toast(error.message || errText(error), 'bad', 4500); busy(button, false); }
    };
    $('#currencyOffers').onclick = async event => {
      const button = event.target.closest('[data-buy-offer]'); if (!button) return;
      const offer = (model.offers || []).find(item => item.id === button.dataset.buyOffer); if (!offer) return;
      if (!await confirmDlg('確認購買積分套裝', `使用 ${fmt(offer.currencyCost)} 貨幣兌換「${offer.name}」，取得 ${fmt(offer.pointsAmount)} 點永久積分。`, '確認購買')) return;
      busy(button, true);
      try { await currencyAction('buyPoints', { offerId: offer.id }); toast('已購買套裝，永久積分已入帳'); renderCurrencyMember(); }
      catch (error) { toast(error.message || errText(error), 'bad', 4500); busy(button, false); }
    };
  } catch (error) {
    pane().innerHTML = `<div class="ph"><div><h2>${icon('sparkles')}貨幣錢包與商城</h2><p class="muted">錢包服務目前無法連線。</p></div></div><div class="notice">${icon('alert')}<div>${esc(error.message || errText(error))}</div></div>`;
  }
}
