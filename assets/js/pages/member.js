import { boot, $, $$, icon, toast, busy, fmtDate, confirmDlg, promptDlg, ROLE } from '../ui.js';
import { esc } from '../md.js';
import { whenUser, onUser, getVal, setVal, updVal, delVal, errText, changePassword, deleteAccount, auth, F, refreshUser, exportMyData, getWallet, getAccess } from '../fb.js';
import { art } from '../art.js';
import { safeUrl } from '../md.js';

boot();
let me = null, leaving = false;

function start() {
  onUser(u => { if (!u) { if (!leaving) location.replace('login.html?next=member.html'); return; } me = u; head(); });
  const tabs = $$('.side button');
  const show = (t) => { tabs.forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); history.replaceState(null, '', '#' + t); PANES[t](); };
  tabs.forEach(b => b.onclick = () => show(b.dataset.t));
  show(PANES[location.hash.slice(1)] ? location.hash.slice(1) : 'racks');
}
function head() {
  $('#dhead').innerHTML = `<span class="avatar lg">${esc((me.name || 'R')[0].toUpperCase())}</span><div><h1>${esc(me.name)}</h1><div class="row" style="gap:8px;margin-top:4px"><span class="dim">帳號 ${esc(me.username)}</span><span class="badge ${me.role}">${ROLE[me.role]}</span>${me.staff ? `<a class="btn ghost sm" href="admin.html">${icon('shield')}後台管理</a>` : ''}</div></div>`;
}

const pane = () => $('#pane');
const PANES = {
  async racks() {
    pane().innerHTML = `<div class="ph"><div><h2>${icon('server')}我的機架設計</h2><p class="muted">在 RackForge 按「存到 RMS 帳號」，設計就會出現在這裡。</p></div><a class="btn glow sm" href="tools.html?t=rackforge">${icon('plus')}新設計</a></div><div id="rl"><div class="skel"></div><div class="skel"></div></div>`;
    let o; try { o = await getVal('racks/' + me.uid) || {}; } catch (e) { $('#rl').innerHTML = `<div class="notice">${icon('alert')}${errText(e)}</div>`; return; }
    const L = Object.entries(o).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    $('#rcnt').textContent = L.length || '';
    if (!L.length) { $('#rl').innerHTML = `<div class="card empty">${icon('server')}<p>還沒有儲存的設計</p><p style="margin-top:16px"><a class="btn pri sm" href="tools.html?t=rackforge">開啟 RackForge 開始設計</a></p></div>`; return; }
    $('#rl').innerHTML = `<div class="racks">${L.map(r => `<div class="rk" data-id="${esc(r.id)}"><h3>${esc(r.name)}</h3><span class="dim" style="font-size:13px">${icon('clock')} ${fmtDate(r.updatedAt)}　${r.summary ? esc(r.summary) : ''}</span>
      <div class="row"><a class="btn pri sm" href="tools.html?t=rackforge&rid=${encodeURIComponent(r.id)}#cfg=${encodeURIComponent(r.cfg)}">${icon('open')}開啟</a>
      <button class="icb" data-a="ren" aria-label="重新命名">${icon('pencil')}</button><button class="icb" data-a="link" aria-label="複製分享連結">${icon('link')}</button><button class="icb del" data-a="del" aria-label="刪除">${icon('trash')}</button></div></div>`).join('')}</div>`;
    $('#rl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('.rk').dataset.id, r = L.find(x => x.id === id);
      if (b.dataset.a === 'ren') { const n = await promptDlg('重新命名', '設計名稱', r.name, { max: 40 }); if (n) { try { await updVal(`racks/${me.uid}/${id}`, { name: n }); toast('已重新命名'); PANES.racks(); } catch (x) { toast(errText(x), 'bad'); } } }
      if (b.dataset.a === 'link') { const url = new URL('tools.html?t=rackforge#cfg=' + r.cfg, location.href).href; try { await navigator.clipboard.writeText(url); toast('分享連結已複製'); } catch { await promptDlg('分享連結', '複製下面的連結', url, { max: 30000 }); } }
      if (b.dataset.a === 'del' && await confirmDlg('刪除設計', `確定要刪除「${r.name}」嗎？刪除後無法復原。`, '刪除', true)) { try { await delVal(`racks/${me.uid}/${id}`); toast('已刪除'); PANES.racks(); } catch (x) { toast(errText(x), 'bad'); } }
    };
  },
  async wallet() {
    pane().innerHTML = `<div class="ph"><div><h2>${icon('coin')}智慧幣與物品</h2><p class="muted">智慧幣由 RMS 發放，可以到商城兌換物品。</p></div><a class="btn glow sm" href="shop.html">${icon('shop')}前往商城</a></div><div id="wl"><div class="skel" style="height:120px"></div><div class="skel"></div></div>`;
    let w, ac; try { [w, ac] = await Promise.all([getWallet(), getAccess('rackforge')]); } catch (e) { $('#wl').innerHTML = `<div class="notice">${icon('alert')}<div style="flex:1">${errText(e)}</div><button class="btn ghost sm" id="wr">重新載入</button></div>`; $('#wr').onclick = () => PANES.wallet(); return; }
    const tm = (ms) => { if (!ms) return ''; const d = new Date(ms), p2 = n => String(n).padStart(2, '0'); return `${fmtDate(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
    $('#wl').innerHTML = `<div class="walletbig"><img src="assets/img/coin.svg" alt="" width="84" height="84"><div><small>目前餘額（智慧幣）</small><b id="wbal">${w.bal}</b></div></div>
      <h3 class="sec-title" style="margin-top:8px">${icon('server')}RackForge 授權狀態</h3>
      <div class="card" id="lstat" style="margin-bottom:8px">${me.admin ? '<span class="badge ok">管理員，不受授權限制</span>' : ac.permanent ? '<span class="badge ok">永久授權</span>' : (ac.until || 0) > Date.now() ? `<span class="badge ok">月租中</span> 到期日 ${fmtDate(ac.until)}（剩 ${Math.ceil((ac.until - Date.now()) / 864e5)} 天）` : `<span class="badge draft">未取得</span> ${ac.until ? '月租已於 ' + fmtDate(ac.until) + ' 到期。' : ''}<a class="btn pri sm" style="margin-left:8px" href="tools.html?t=rackforge">前往取得</a>`}</div>
      <h3 class="sec-title" style="margin-top:8px">${icon('gift')}我的物品</h3>
      ${w.items.length ? `<div class="invgrid">${w.items.map(i => `<div class="inv"><div class="pic in">${safeUrl(i.img, true) ? `<img src="${esc(safeUrl(i.img, true))}" alt="" loading="lazy">` : art(i.icon)}</div><b>${esc(i.name)}</b><span class="dim" style="font-size:12px">${fmtDate(i.at)} 取得</span></div>`).join('')}</div>`
        : `<div class="card empty">${icon('gift')}<p>還沒有物品，到商城看看吧</p></div>`}
      <h3 class="sec-title">${icon('clock')}智慧幣紀錄</h3>
      ${w.log.length ? `<div class="logs">${w.log.map(l => `<div class="logrow"><span class="rs">${esc(l.reason)}</span><span class="dl ${l.delta > 0 ? 'up' : l.delta < 0 ? 'dn' : ''}">${l.delta > 0 ? '+' : l.delta < 0 ? '−' : ''}${Math.abs(l.delta)}</span><small>${tm(l.at)}${l.by ? '　由 ' + esc(l.by) + ' 處理' : ''}</small><small style="text-align:right">${l.bal != null ? '餘額 ' + l.bal : ''}</small></div>`).join('')}</div>`
        : `<div class="card empty">${icon('clock')}<p>還沒有任何紀錄</p></div>`}
      <p class="fine">智慧幣由 RMS 發放，不能用金錢購買、不能兌換現金、不能轉讓給其他人，RMS 可依活動規則調整。</p>`;
  },
  profile() {
    const created = me.profile?.createdAt;
    pane().innerHTML = `<div class="ph"><div><h2>${icon('user')}個人資料</h2></div></div><form novalidate class="card" id="pf" style="max-width:560px">
      <label class="field"><span>帳號名稱（無法修改）</span><input class="inp" value="${esc(me.username)}" disabled></label>
      <label class="field"><span>顯示名稱</span><input class="inp" name="n" maxlength="30" required value="${esc(me.name)}"></label>
      <p class="hint" style="margin-bottom:16px">身分：${ROLE[me.role]}${created ? '　建立於 ' + fmtDate(created) : ''}</p>
      <div class="err" id="pe"></div><button class="btn pri">儲存</button></form>
      <div class="card" style="max-width:560px;margin-top:16px"><h3 style="margin-bottom:6px">我的資料權利</h3>
      <p class="muted" style="margin-bottom:14px">依個人資料保護法，你可以隨時查閱、下載、更正或刪除你的資料。下載的檔案包含帳號資料與所有機架設計。</p>
      <div class="row"><button class="btn ghost sm" id="dl">${icon('arrow-down')}下載我的資料</button><a class="lnk" href="privacy.html">隱私權政策</a><a class="lnk" href="contact.html">其他資料請求</a></div></div>`;
    $('#dl').onclick = async (e) => {
      busy(e.currentTarget, true);
      try { const d = await exportMyData(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = `RMS帳號資料_${me.username}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('已下載你的資料'); }
      catch (x) { toast(errText(x), 'bad'); }
      busy(e.currentTarget, false);
    };
    $('#pf').onsubmit = async (e) => {
      e.preventDefault(); const n = e.target.n.value.trim(); if (!n) { $('#pe').textContent = '請輸入顯示名稱'; return; }
      const btn = e.target.querySelector('.btn'); busy(btn, true);
      try { await updVal('users/' + me.uid, { name: n }); try { await F.updateProfile(auth.currentUser, { displayName: n }); } catch {} await refreshUser(); toast('已儲存'); }
      catch (x) { $('#pe').textContent = errText(x); }
      busy(btn, false);
    };
  },
  security() {
    pane().innerHTML = `<div class="ph"><div><h2>${icon('lock')}密碼與安全</h2><p class="muted">RMS 帳號沒有綁定 Email，請記好新密碼。</p></div></div><form novalidate class="card" id="sf" style="max-width:560px" autocomplete="on">
      <input type="text" name="username" value="${esc(me.username)}" autocomplete="username" hidden>
      <label class="field"><span>目前密碼</span><input class="inp" name="o" type="password" autocomplete="current-password" required></label>
      <label class="field"><span>新密碼（至少 8 個字元）</span><input class="inp" name="n" type="password" autocomplete="new-password" required></label>
      <label class="field"><span>再輸入一次新密碼</span><input class="inp" name="n2" type="password" autocomplete="new-password" required></label>
      <div class="err" id="se"></div><button class="btn pri">更改密碼</button></form>`;
    $('#sf').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, er = $('#se'); er.textContent = '';
      if (f.n.value.length < 8) return er.textContent = '新密碼至少 8 個字元';
      if (f.n.value !== f.n2.value) return er.textContent = '兩次輸入的新密碼不一樣';
      if (f.n.value === f.o.value) return er.textContent = '新密碼不能跟目前密碼一樣';
      const btn = f.querySelector('.btn'); busy(btn, true);
      try { await changePassword(f.o.value, f.n.value); f.reset(); toast('密碼已更新'); }
      catch (x) { er.textContent = errText(x); }
      busy(btn, false);
    };
  },
  danger() {
    pane().innerHTML = `<div class="ph"><div><h2>${icon('trash')}刪除帳號</h2></div></div><div class="card" style="max-width:560px">
      <div class="notice">${icon('alert')}<div>刪除後，你的個人資料與所有機架設計都會永久移除，無法復原；智慧幣與物品會一併清除，站內信也會一併刪除。帳號名稱之後可以再被註冊。</div></div>
      ${me.admin ? `<div class="notice info">${icon('shield')}<div>你是管理員。刪除前請先把管理員身分交給其他人，否則可能沒有人能管理網站。</div></div>` : ''}
      <form novalidate id="df"><input type="text" name="username" value="${esc(me.username)}" autocomplete="username" hidden><label class="field"><span>輸入密碼以確認</span><input class="inp" name="p" type="password" autocomplete="current-password" required></label><div class="err" id="de"></div><button class="btn danger">永久刪除我的帳號</button></form></div>`;
    $('#df').onsubmit = async (e) => {
      e.preventDefault(); const p = e.target.p.value; if (!p) return $('#de').textContent = '請輸入密碼';
      if (!await confirmDlg('最後確認', '真的要永久刪除 RMS 帳號嗎？', '永久刪除', true)) return;
      const btn = e.target.querySelector('.btn'); busy(btn, true);
      try { leaving = true; await deleteAccount(p); toast('帳號已刪除'); setTimeout(() => location.replace('index.html'), 900); }
      catch (x) { leaving = false; $('#de').textContent = errText(x); busy(btn, false); }
    };
  }
};

// 啟動放在最後，確保上面的分頁定義都已就緒
me = await whenUser();
if (!me) location.replace('login.html?next=member.html');
else start();
