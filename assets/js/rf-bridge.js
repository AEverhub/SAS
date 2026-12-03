// RackForge ⇄ RMS 帳號：在機架產生器最上方加一條帳號列，可把設計存到雲端
import { onUser, getVal, setVal, updVal, newKey, now, errText, whenUser, canUseRackForge } from './fb.js';

// 授權檢查：被嵌在別的頁面（官網工具頁）時，沒有授權就整頁換成說明，防止直接開 iframe 網址使用
if (window.top !== window) {
  (async () => {
    let ok = false;
    try { await whenUser(); ok = await canUseRackForge(); } catch {}
    if (ok) return;
    try { window.stop(); } catch {}
    document.body.innerHTML = '<div id="rfLock" style="min-height:100vh;display:grid;place-content:center;gap:14px;text-align:center;padding:24px;background:#000;color:#f5f5f7;font:16px/1.6 -apple-system,\'PingFang TC\',\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif"><b style="font-size:24px">需要授權</b><span style="color:#a8adb4">RackForge 需要授權才能使用。請到官網工具頁，以智慧幣兌換永久授權或月租。</span><a target="_top" href="../tools.html?t=rackforge" style="color:#000;background:linear-gradient(100deg,#5ac8fa,#8e7dff);padding:12px 22px;border-radius:999px;text-decoration:none;justify-self:center">前往取得授權</a></div>';
  })();
}

const EMBED = window.top !== window && new URLSearchParams(location.search).has('embed');
const notify = () => { if (EMBED) try { parent.__rmsToolState?.({ rec: rec && { id: rec.id, name: rec.name } }); } catch {} };
const host = document.createElement('div');
host.id = 'rmsAcctBar';
document.body.prepend(host);
const sh = host.attachShadow({ mode: 'open' });
sh.innerHTML = `<style>
:host{all:initial;display:block;font:14px/1.4 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;color:#f5f5f7}
.bar{display:flex;align-items:center;gap:10px;padding:8px 14px;background:#000;border-bottom:1px solid rgba(255,255,255,.09);flex-wrap:wrap}
a{color:#a8adb4;text-decoration:none;display:inline-flex;align-items:center;gap:6px}a:hover{color:#f5f5f7}
img{width:20px;height:20px}
.sp{flex:1}
.who{color:#71767d;font-size:13px;max-width:40vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button{font:inherit;cursor:pointer;border-radius:999px;min-height:34px;padding:0 14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f5f5f7}
button.pri{border:0;color:#000;background:linear-gradient(100deg,#5ac8fa,#8e7dff)}
button:disabled{opacity:.5;cursor:default}
.tip{position:fixed;left:50%;top:70px;translate:-50% 0;z-index:9999;background:rgba(30,33,38,.96);border:1px solid rgba(255,255,255,.16);padding:12px 16px;border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.5);max-width:calc(100% - 32px)}
dialog{border:1px solid rgba(255,255,255,.16);border-radius:20px;background:#15171b;color:#f5f5f7;padding:22px;width:min(420px,calc(100% - 32px))}
dialog::backdrop{background:rgba(0,0,0,.6)}
input{font:inherit;width:100%;box-sizing:border-box;min-height:44px;margin:10px 0 16px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f5f5f7;font-size:16px}
.row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
</style>
<div class="bar"><a href="../index.html"><img src="../assets/img/logo.svg" alt="">RMS智慧科技官網</a><span class="sp"></span><span class="who" id="who"></span><span id="act"></span></div>
<dialog id="dlg"><form method="dialog"><b id="dt">儲存到 RMS 帳號</b><input id="dn" maxlength="40" required aria-label="設計名稱"><div class="row" id="dbtn"></div></form></dialog>`;
const $ = (s) => sh.querySelector(s);
if (EMBED) $('.bar').style.display = 'none';   // 內建在官網時，帳號按鈕改由官網工具列提供
window.__rmsSave = (ow) => save(ow && !!rec);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tip = (m) => { const t = document.createElement('div'); t.className = 'tip'; t.setAttribute('role', 'status'); t.textContent = m; sh.append(t); setTimeout(() => t.remove(), 3200); };

const rid = new URLSearchParams(location.search).get('rid');
let me = null, rec = null;

// 從會員中心開啟自己的設計時，把「別人分享的設計」改成正確說法
const fixShareText = () => {
  const b = document.querySelector('#shareBar.info b');
  if (b && rec && !b.dataset.rms) { b.dataset.rms = 1; b.textContent = `這是你存在 RMS 帳號的設計「${rec.name}」`; }
};
new MutationObserver(fixShareText).observe(document.body, { childList: true, subtree: true });

const ready = () => new Promise(res => { const t = setInterval(() => { if (window.__rack && window.__booted) { clearInterval(t); res(); } }, 200); });

onUser(async (u) => {
  me = u; rec = null;
  if (!u) {
    notify();
    $('#who').textContent = '';
    $('#act').innerHTML = `<button class="pri" id="lg">登入後可把設計存到雲端</button>`;
    $('#lg').onclick = () => location.href = '../login.html?next=' + encodeURIComponent('tools.html?t=rackforge');
    return;
  }
  if (rid) { try { const v = await getVal(`racks/${u.uid}/${rid}`); if (v) rec = { id: rid, ...v }; } catch {} fixShareText(); }
  notify();
  $('#who').textContent = `${u.name}（${u.username}）`;
  $('#act').innerHTML = rec ? `<button class="pri" id="sv">更新「${esc(rec.name.slice(0, 12))}」</button> <button id="sa">另存新設計</button>` : `<button class="pri" id="sv">存到 RMS 帳號</button>`;
  $('#sv').onclick = () => save(!!rec);
  if ($('#sa')) $('#sa').onclick = () => save(false);
});

function ask(def, title) {
  return new Promise(res => {
    const d = $('#dlg'); $('#dt').textContent = title; $('#dn').value = def;
    $('#dbtn').innerHTML = '<button type="button" id="dx">取消</button><button class="pri" value="1">儲存</button>';
    $('#dx').onclick = () => d.close('0');
    d.onclose = () => res(d.returnValue === '1' ? $('#dn').value.trim().slice(0, 40) : null);
    d.returnValue = ''; d.showModal(); $('#dn').select();
  });
}

async function save(overwrite) {
  if (!me) return;
  const btns = sh.querySelectorAll('#act button'); btns.forEach(b => b.disabled = true);
  try {
    await ready();
    const R = window.__rack, o = { ...R.C }; delete o.tplNotes;
    const cfg = await R.pack(o);
    if (cfg.length > 20000) throw new Error('設計內容太大，無法儲存');
    const d = new Date();
    const name = await ask(overwrite ? rec.name : `機架設計 ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, overwrite ? '更新雲端設計' : '儲存到 RMS 帳號');
    if (!name) return;
    const summary = `${o.units || '?'}U × ${o.cols || 1} 欄・${(o.modules || []).length} 個模組`.slice(0, 60);
    let id = rec?.id;
    if (!overwrite) {   // 每人 50 個儲存格 s0–s49（資料庫規則強制上限）
      const used = Object.keys((await getVal('racks/' + me.uid)) || {});
      id = Array.from({ length: 50 }, (_, i) => 's' + i).find(k => !used.includes(k));
      if (!id) throw new Error('雲端最多存 50 個設計，請先到會員中心刪除舊的設計');
    }
    await setVal(`racks/${me.uid}/${id}`, { name, cfg, summary, updatedAt: now() });
    rec = { id, name, cfg, summary };
    if (!overwrite) {
      const u = new URL(location.href); u.searchParams.set('rid', id); u.hash = ''; history.replaceState(null, '', u);
      if (EMBED) try { const pu = new URL(parent.location.href); pu.searchParams.set('rid', id); pu.hash = ''; parent.history.replaceState(null, '', pu); } catch {}
    }
    notify();
    tip(overwrite ? '雲端設計已更新' : '已存到 RMS 帳號，可在會員中心找到');
    $('#act').innerHTML = `<button class="pri" id="sv">更新「${esc(name.slice(0, 12))}」</button> <button id="sa">另存新設計</button>`;
    $('#sv').onclick = () => save(true); $('#sa').onclick = () => save(false);
  } catch (e) { tip(e.message?.includes('設計') ? e.message : errText(e)); }
  finally { sh.querySelectorAll('#act button').forEach(b => b.disabled = false); }
}
