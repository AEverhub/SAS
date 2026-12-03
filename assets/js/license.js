// RackForge 授權：取得狀態與「永久／月租」面板（工具頁、商城頁共用）
import { icon, toast, busy, confirmDlg, setBal } from './ui.js';
import { esc } from './md.js';
import { getVal, getAccess, buyItem, rentPass, errText } from './fb.js';

export const MONTH = 2592000000, DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
export const fmtD = (ms) => { const d = new Date(ms); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`; };
export const daysLeft = (until) => Math.ceil((until - Date.now()) / DAY);

/** 讀取授權商品、我的授權狀態與餘額 */
export async function loadLicense(uid) {
  const [store, access, coin] = await Promise.all([getVal('store'), getAccess('rackforge'), uid ? getVal('coins/' + uid) : null]);
  const S = store || {}, ok = (i) => i && i.active === true ? i : null;
  return { perm: ok(S.rackforge), pass: S.rackforge_month && S.rackforge_month.kind === 'pass' ? ok(S.rackforge_month) : null, access, bal: coin?.bal || 0 };
}

/** 畫出兩張授權卡片。st = loadLicense 的結果；onChange(st) 在兌換或租用成功後呼叫 */
export function renderLicense(box, st, onChange) {
  const { perm, pass, access } = st, owned = access.permanent, active = (access.until || 0) > Date.now();
  box.innerHTML = `<div class="lic-grid">
    <article class="lic-card" data-k="perm"><div class="tag">永久授權</div><h3>${esc(perm?.name || '永久授權')}</h3>
      <div class="price">${icon('coin')}${perm ? perm.price : '—'}</div><p>${esc(perm?.desc || '這項商品目前尚未上架。')}</p><div class="st dim" data-st></div>
      <button class="btn pri" data-perm>${icon('coin')}兌換永久授權</button></article>
    <article class="lic-card" data-k="rent"><div class="tag">月租</div><h3>${esc(pass?.name || '月租')}</h3>
      <div class="price">${icon('coin')}${pass ? pass.price : '—'}<small>／月</small></div><p>${esc(pass?.desc || '這項商品目前尚未上架。')}</p>
      <label class="field"><span>租用月數</span><select class="inp" name="m" aria-label="租用月數">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1} 個月</option>`).join('')}</select></label>
      <div class="st" data-info></div><button class="btn glow" data-rent>${icon('coin')}${active ? '續租' : '租用'}</button></article></div>
    <p class="fine" style="margin-top:16px">智慧幣由 RMS 發放，不能用金錢購買、不能兌換現金、不能轉讓，兌換與租用後不能退回。月租每月以 30 天計算，可提前續租，到期日從原到期日往後加。企業使用另需企業授權。</p>`;
  const pb = box.querySelector('[data-perm]'), rb = box.querySelector('[data-rent]'), sel = box.querySelector('select'), ps = box.querySelector('[data-st]'), ri = box.querySelector('[data-info]');
  const upd = () => {
    const m = +sel.value;
    if (owned) { pb.disabled = true; pb.className = 'btn own'; pb.innerHTML = `${icon('check')}已擁有`; ps.textContent = '你已經擁有永久授權'; }
    else if (!perm) { pb.disabled = true; pb.textContent = '尚未上架'; }
    else if (st.bal < perm.price) { pb.disabled = true; pb.className = 'btn ghost'; pb.textContent = '智慧幣不足'; ps.textContent = `還差 ${perm.price - st.bal} 智慧幣；智慧幣由 RMS 發放`; }
    else { pb.disabled = false; ps.textContent = ''; }
    if (!pass) { rb.disabled = true; rb.textContent = '尚未上架'; ri.textContent = ''; return; }
    const cost = pass.price * m, base = active ? access.until : Date.now(), nu = base + m * MONTH;
    ri.textContent = `合計 ${cost} 智慧幣；新到期日 ${fmtD(nu)}${active ? '（從原到期日往後加）' : ''}`;
    if (owned) { rb.disabled = true; rb.className = 'btn own'; rb.textContent = '已有永久授權，不需租用'; }
    else if (st.bal < cost) { rb.disabled = true; rb.className = 'btn ghost'; rb.textContent = '智慧幣不足'; ri.textContent += `。還差 ${cost - st.bal} 智慧幣；智慧幣由 RMS 發放`; }
    else { rb.disabled = false; }
  };
  sel.onchange = upd; upd();
  pb.onclick = async () => {
    if (!await confirmDlg('確認兌換永久授權', `用 ${perm.price} 智慧幣兌換「${perm.name}」？兌換後剩 ${st.bal - perm.price} 智慧幣，兌換後不能退回。`, '兌換')) return;
    busy(pb, true);
    try { st.bal = await buyItem('rackforge'); st.access = { ...access, permanent: true }; setBal(st.bal); toast('已兌換 RackForge 永久授權'); onChange(st); }
    catch (e) { toast(errText(e), 'bad', 4500); busy(pb, false); }
  };
  rb.onclick = async () => {
    const m = +sel.value, cost = pass.price * m, nu = (active ? access.until : Date.now()) + m * MONTH;
    if (!await confirmDlg(active ? '確認續租' : '確認租用', `用 ${cost} 智慧幣租用 RackForge ${m} 個月？到期日會是 ${fmtD(nu)}。租用後剩 ${st.bal - cost} 智慧幣，不能退回。`, active ? '續租' : '租用')) return;
    busy(rb, true);
    try { const r = await rentPass('rackforge_month', m); st.bal = r.bal; st.access = { ...access, until: r.until }; setBal(st.bal); toast(`已租用，到期日 ${fmtD(r.until)}`); onChange(st); }
    catch (e) { toast(errText(e), 'bad', 4500); busy(rb, false); }
  };
}
