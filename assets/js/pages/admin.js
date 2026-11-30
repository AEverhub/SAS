import { boot, $, $$, icon, toast, busy, fmtDate, confirmDlg, ROLE } from '../ui.js';
import { esc, md, safeUrl, plain } from '../md.js';
import { whenUser, onUser, getVal, setVal, updVal, delVal, newKey, now, errText, F, db, r, isSystemAdmin } from '../fb.js';
import { DEFAULTS, CATS, list } from '../data.js';
import { ART_KEYS } from '../art.js';
import { renderCurrencyAdmin } from './currency-admin.js';

boot();
let me = null;


const V = (o) => o || {};
let seeded = true;

async function start() {
  $('#roleBadge').className = 'badge ' + me.role; $('#roleBadge').textContent = ROLE[me.role];
  onUser(u => { if (!u) location.replace('login.html?next=admin.html'); });
  try { seeded = !!(await getVal('site')); } catch {}
  const T = [['home', 'gauge', '總覽'], ['news', 'news', '最新消息'], ['products', 'box', '產品與技術']];
  if (me.admin) T.push(['sep'], ['banners', 'image', '首頁輪播'], ['site', 'settings', '網站設定'], ['messages', 'inbox', '聯絡訊息'], ['users', 'users', '帳號與權限'], ['currency', 'sparkles', '貨幣商城']);
  $('#side').innerHTML = T.map(([k, i, t]) => k === 'sep' ? '<div class="sep"></div>' : `<button role="tab" data-t="${k}">${icon(i)}${t}<span class="cnt" id="c-${k}"></span></button>`).join('');
  const show = (t) => { $$('#side button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); history.replaceState(null, '', '#' + t); P[t](); scrollTo({ top: 0, behavior: 'smooth' }); };
  $$('#side button').forEach(b => b.onclick = () => show(b.dataset.t));
  window.__show = show;
  const h = location.hash.slice(1);
  show(P[h] && $(`#side [data-t="${h}"]`) ? h : 'home');
  if (me.admin) getVal('messages').then(m => { const n = list(m).filter(x => !x.read).length; $('#c-messages').textContent = n || ''; }).catch(() => {});
}

const pane = () => $('#pane');
const head = (ic, t, sub, btn = '') => `<div class="ph"><div><h2>${icon(ic)}${t}</h2>${sub ? `<p class="muted">${sub}</p>` : ''}</div>${btn}</div>`;
const fail = (x) => toast(errText(x), 'bad', 4500);

// ---------- 共用表單 ----------
function field(f, v) {
  const val = v ?? f.def ?? '';
  const id = 'f-' + f.k;
  if (f.type === 'check') return `<label class="chk" style="margin-bottom:16px"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}>${f.label}</label>`;
  let inner;
  if (f.type === 'select') inner = `<select class="inp" name="${f.k}" id="${id}">${Object.entries(f.opts).map(([k, t]) => `<option value="${esc(k)}"${k == val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  else if (f.type === 'textarea' || f.type === 'md') inner = `<textarea class="inp" name="${f.k}" id="${id}" maxlength="${f.max || 20000}" style="min-height:${f.type === 'md' ? 320 : 90}px">${esc(val)}</textarea>`;
  else if (f.type === 'date') inner = `<input class="inp" type="date" name="${f.k}" id="${id}" value="${val ? new Date(val - new Date(val).getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : ''}">`;
  else inner = `<input class="inp" type="${f.type === 'number' ? 'number' : f.type === 'img' || f.type === 'url' ? 'url' : 'text'}" name="${f.k}" id="${id}" maxlength="${f.max || 200}" value="${esc(val)}" ${f.type === 'img' ? 'placeholder="https://…（貼上圖片網址）"' : ''}${f.type === 'url' ? ' placeholder="https://… 或站內路徑，例如 tools.html"' : ''}>`;
  const extra = f.type === 'img' ? `<img class="imgprev" data-prev="${f.k}" alt="" ${safeUrl(val, true) ? `src="${esc(safeUrl(val, true))}"` : 'hidden'}>` : '';
  return `<label class="field"><span>${f.label}${f.req ? ' *' : ''}</span>${inner}${f.hint ? `<span class="hint">${f.hint}</span>` : ''}${extra}</label>`;
}
function readForm(form, fields) {
  const o = {}, errs = [];
  for (const f of fields) {
    const el = form.elements[f.k]; if (!el) continue;
    let v = f.type === 'check' ? el.checked : el.value.trim();
    if (f.type === 'number') v = v === '' ? 0 : Math.max(-999, Math.min(999, Math.round(+v) || 0));
    if (f.type === 'date') v = v ? new Date(v + 'T12:00:00').getTime() : Date.now();
    if ((f.type === 'img') && v && !safeUrl(v, true)) errs.push(`「${f.label}」必須是 https:// 開頭的圖片網址`);
    if (f.type === 'url' && v && !safeUrl(v)) errs.push(`「${f.label}」格式不正確`);
    if (f.req && !v) errs.push(`請填寫「${f.label}」`);
    if (typeof v === 'string' && f.max && v.length > f.max) errs.push(`「${f.label}」最多 ${f.max} 字`);
    o[f.k] = v;
  }
  return { o, errs };
}
function wireForm(form) {
  $$('[data-prev]', form).forEach(img => {
    const inp = form.elements[img.dataset.prev];
    img.onerror = () => { img.hidden = true; };
    inp.addEventListener('input', () => { const u = safeUrl(inp.value.trim(), true); img.hidden = !u; if (u) img.src = u; });
  });
  const mdEl = $('textarea[data-md]', form), pv = $('.prev', form);
  if (mdEl && pv) { const up = () => pv.innerHTML = md(mdEl.value) || '<p class="dim">預覽會顯示在這裡</p>'; mdEl.addEventListener('input', up); up(); }
}
const mdBlock = (f, v) => `<div class="field"><span>${f.label}</span><div class="editor"><textarea class="inp" data-md name="${f.k}" maxlength="${f.max}" style="min-height:360px" aria-label="${f.label}">${esc(v ?? '')}</textarea><div class="prev prose" aria-label="預覽"></div></div><span class="hint">支援簡易格式：## 標題、**粗體**、- 清單、[文字](網址)、![說明](https://圖片網址)</span></div>`;
function guardLeave(form) {
  let dirty = false; form.addEventListener('input', () => dirty = true);
  const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', h);
  return () => { dirty = false; removeEventListener('beforeunload', h); };
}

// ---------- 分頁 ----------
const P = {
  async home() {
    pane().innerHTML = head('gauge', `你好，${esc(me.name)}`, '這裡可以管理官網的內容。') + `<div id="seed"></div><div class="kpis" id="kp"><div class="skel"></div></div>
      <div class="cards"><div class="card"><div class="ic">${icon('news')}</div><h3>發佈消息</h3><p>公告、消息與活動會顯示在首頁看板與最新消息頁。</p><p style="margin-top:14px"><button class="btn pri sm" data-go="news">管理消息</button></p></div>
      <div class="card"><div class="ic">${icon('box')}</div><h3>產品與技術</h3><p>首頁產品磚與產品頁的內容、圖片與排序。</p><p style="margin-top:14px"><button class="btn ghost sm" data-go="products">管理產品</button></p></div>
      ${me.admin ? `<div class="card"><div class="ic">${icon('users')}</div><h3>帳號與權限</h3><p>指定誰是編輯或管理員。</p><p style="margin-top:14px"><button class="btn ghost sm" data-go="users">管理帳號</button></p></div>` : ''}</div>`;
    $$('[data-go]').forEach(b => b.onclick = () => window.__show(b.dataset.go));
    if (!seeded) $('#seed').innerHTML = me.admin
      ? `<div class="notice info">${icon('database')}<div style="flex:1">資料庫還沒有官網內容，目前網站顯示的是內建的預設內容。按下右邊按鈕把預設內容匯入資料庫後，就能開始編輯。</div><button class="btn pri sm" id="doSeed">匯入預設內容</button></div>`
      : `<div class="notice">${icon('alert')}<div>網站內容尚未初始化，請管理員先登入後台匯入預設內容。</div></div>`;
    $('#doSeed') && ($('#doSeed').onclick = async (e) => {
      busy(e.target, true);
      try { await setVal('products', DEFAULTS.products); await setVal('news', DEFAULTS.news); await setVal('site', { ...DEFAULTS.site, updatedAt: now(), updatedBy: me.username }); seeded = true; toast('已匯入預設內容'); P.home(); }
      catch (x) { fail(x); busy(e.target, false); }
    });
    try {
      const [n, d, p, m, u] = await Promise.all([getVal('news'), getVal('drafts'), getVal('products'), me.admin ? getVal('messages') : null, me.admin ? getVal('users') : null]);
      const K = [['已發佈消息', list(n).length], ['草稿', list(d).length], ['產品', list(p).length]];
      if (me.admin) K.push(['未讀留言', list(m).filter(x => !x.read).length], ['註冊帳號', list(u).length]);
      $('#kp').innerHTML = K.map(([t, v]) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join('');
    } catch (x) { $('#kp').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; }
  },

  async news() {
    pane().innerHTML = head('news', '最新消息', '已發佈的消息所有人都看得到；草稿只有編輯與管理員看得到。', `<button class="btn pri sm" id="add">${icon('plus')}新增消息</button>`) + '<div id="nl"><div class="skel"></div><div class="skel"></div></div>';
    $('#add').onclick = () => newsForm();
    let pub, dr;
    try { [pub, dr] = await Promise.all([getVal('news'), getVal('drafts')]); } catch (x) { $('#nl').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    const L = [...list(pub).map(x => ({ ...x, st: 'pub' })), ...list(dr).map(x => ({ ...x, st: 'draft' }))].sort((a, b) => (b.date || 0) - (a.date || 0));
    $('#c-news').textContent = list(pub).length || '';
    if (!L.length) { $('#nl').innerHTML = `<div class="card empty">${icon('news')}<p>還沒有任何消息</p></div>`; return; }
    $('#nl').innerHTML = `<div class="tscroll"><table class="tbl"><thead><tr><th>狀態</th><th>標題</th><th>分類</th><th>日期</th><th></th></tr></thead><tbody>${L.map(n => `<tr data-id="${esc(n.id)}" data-st="${n.st}">
      <td>${n.st === 'pub' ? '<span class="badge" style="color:var(--ok)">已發佈</span>' : '<span class="badge draft">草稿</span>'}${n.pinned ? ` <span class="badge pin">${icon('pin')}</span>` : ''}</td>
      <td style="min-width:200px"><b>${esc(n.title)}</b></td><td>${CATS[n.cat] || ''}</td><td style="white-space:nowrap">${fmtDate(n.date)}</td>
      <td><div class="act">${n.st === 'pub' ? `<a class="icb" href="news.html?id=${encodeURIComponent(n.id)}" target="_blank" aria-label="查看">${icon('external')}</a>` : ''}<button class="icb" data-a="edit" aria-label="編輯">${icon('pencil')}</button><button class="icb del" data-a="del" aria-label="刪除">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
    $('#nl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const tr = b.closest('tr'), id = tr.dataset.id, st = tr.dataset.st, n = L.find(x => x.id === id && x.st === st);
      if (b.dataset.a === 'edit') newsForm(n);
      if (b.dataset.a === 'del' && await confirmDlg('刪除消息', `確定要刪除「${n.title}」嗎？`, '刪除', true)) {
        try { await delVal((st === 'pub' ? 'news/' : 'drafts/') + id); toast('已刪除'); P.news(); } catch (x) { fail(x); }
      }
    };
  },

  async products() {
    pane().innerHTML = head('box', '產品與技術', '排序數字越小越前面；首頁會依序顯示成產品磚。', `<button class="btn pri sm" id="add">${icon('plus')}新增產品</button>`) + '<div id="pl"><div class="skel"></div></div>';
    $('#add').onclick = () => prodForm();
    let o; try { o = await getVal('products'); } catch (x) { $('#pl').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    if (!seeded && !o) { $('#pl').innerHTML = `<div class="notice">${icon('alert')}<div>請先到「總覽」匯入預設內容。</div></div>`; return; }
    const L = list(o).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    if (!L.length) { $('#pl').innerHTML = `<div class="card empty">${icon('box')}<p>還沒有產品</p></div>`; return; }
    $('#pl').innerHTML = `<div class="tscroll"><table class="tbl"><thead><tr><th>排序</th><th>名稱</th><th>標籤</th><th></th></tr></thead><tbody>${L.map((p, i) => `<tr data-id="${esc(p.id)}"><td style="white-space:nowrap"><button class="icb" data-a="up" aria-label="往前" ${i ? '' : 'disabled'}>${icon('arrow-up')}</button> <button class="icb" data-a="down" aria-label="往後" ${i < L.length - 1 ? '' : 'disabled'}>${icon('arrow-down')}</button></td>
      <td style="min-width:160px"><b>${esc(p.name)}</b><div class="dim" style="font-size:13px">${esc(plain(p.summary, 40))}</div></td><td>${esc(p.tag || '')}</td>
      <td><div class="act"><a class="icb" href="products.html?id=${encodeURIComponent(p.id)}" target="_blank" aria-label="查看">${icon('external')}</a><button class="icb" data-a="edit" aria-label="編輯">${icon('pencil')}</button><button class="icb del" data-a="del" aria-label="刪除">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
    $('#pl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('tr').dataset.id, i = L.findIndex(x => x.id === id), p = L[i];
      if (b.dataset.a === 'edit') prodForm(p);
      if (b.dataset.a === 'del' && await confirmDlg('刪除產品', `確定要刪除「${p.name}」嗎？`, '刪除', true)) { try { await delVal('products/' + id); toast('已刪除'); P.products(); } catch (x) { fail(x); } }
      if (b.dataset.a === 'up' || b.dataset.a === 'down') {
        const j = i + (b.dataset.a === 'up' ? -1 : 1), q = L[j]; if (!q) return;
        const A = [...L]; A[i] = q; A[j] = p;
        try { await Promise.all(A.map((x, k) => updVal('products/' + x.id, { order: k + 1 }))); P.products(); } catch (x) { fail(x); }
      }
    };
  },

  async banners() {
    pane().innerHTML = head('image', '首頁輪播', '有輪播時，首頁主視覺下方會出現「焦點」輪播區；沒有就不顯示。', `<button class="btn pri sm" id="add">${icon('plus')}新增輪播</button>`) + '<div id="bl"><div class="skel"></div></div>';
    $('#add').onclick = () => bannerForm();
    let o; try { o = await getVal('banners'); } catch (x) { $('#bl').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    const L = list(o).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    $('#bl').innerHTML = L.length ? `<div class="racks">${L.map(b => `<div class="rk" data-id="${esc(b.id)}">${safeUrl(b.img, true) ? `<img src="${esc(safeUrl(b.img, true))}" alt="" style="border-radius:12px;aspect-ratio:21/9;object-fit:cover">` : ''}<h3>${esc(b.title)}</h3><span class="dim" style="font-size:13px">排序 ${b.order ?? '-'}　${esc(b.sub || '')}</span><div class="row"><button class="icb" data-a="edit" aria-label="編輯">${icon('pencil')}</button><button class="icb del" data-a="del" aria-label="刪除">${icon('trash')}</button></div></div>`).join('')}</div>`
      : `<div class="card empty">${icon('image')}<p>目前沒有輪播，首頁不會顯示焦點區</p></div>`;
    $('#bl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('.rk').dataset.id, x = L.find(v => v.id === id);
      if (b.dataset.a === 'edit') bannerForm(x);
      if (b.dataset.a === 'del' && await confirmDlg('刪除輪播', `確定要刪除「${x.title}」嗎？`, '刪除', true)) { try { await delVal('banners/' + id); toast('已刪除'); P.banners(); } catch (er) { fail(er); } }
    };
  },

  async site() {
    let s; try { s = await getVal('site'); } catch (x) { pane().innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    if (!s) { pane().innerHTML = head('settings', '網站設定') + `<div class="notice">${icon('alert')}<div>請先到「總覽」匯入預設內容。</div></div>`; return; }
    s = { ...DEFAULTS.site, ...s, contact: { ...DEFAULTS.site.contact, ...(s.contact || {}) } };
    const F1 = [{ k: 'name', label: '公司名稱', req: 1, max: 40 }, { k: 'slogan', label: '標語', req: 1, max: 60 }, { k: 'heroTitle', label: '首頁大標題（可換行）', type: 'textarea', req: 1, max: 60 }, { k: 'heroSub', label: '首頁副標題', type: 'textarea', max: 200 }, { k: 'footerNote', label: '頁尾附註（例如統一編號）', max: 100 }];
    const F2 = [{ k: 'email', label: '電子郵件', max: 80 }, { k: 'phone', label: '電話', max: 40 }, { k: 'address', label: '地址', max: 120 }, { k: 'hours', label: '服務時間', max: 60 }];
    pane().innerHTML = head('settings', '網站設定', s.updatedBy ? `上次由 ${esc(s.updatedBy)} 於 ${fmtDate(s.updatedAt)} 更新` : '') + `<form id="sf" novalidate>
      <div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:16px">品牌與首頁</h3><div class="grid2">${F1.map(f => field(f, s[f.k])).join('')}</div></div>
      <div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:4px">聯絡資訊</h3><p class="hint" style="margin-bottom:16px">空白的欄位不會顯示在網站上。</p><div class="grid2">${F2.map(f => field(f, s.contact[f.k])).join('')}</div></div>
      <div class="card" style="margin-bottom:16px"><h3 style="margin-bottom:16px">關於我們頁面</h3>${mdBlock({ k: 'about', label: '內容', max: 20000 }, s.about)}</div>
      <div class="err" id="se"></div><div class="row"><button class="btn pri">${icon('save')}儲存設定</button><a class="lnk" href="index.html" target="_blank">查看首頁 ${icon('external')}</a></div></form>`;
    const form = $('#sf'); wireForm(form); const done = guardLeave(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const a = readForm(form, F1), b = readForm(form, F2), about = form.elements.about.value.slice(0, 20000);
      if (b.o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.o.email)) a.errs.push('電子郵件格式不正確');
      if (a.errs.length) return $('#se').textContent = a.errs[0];
      const btn = form.querySelector('.btn.pri'); busy(btn, true);
      try { await updVal('site', { ...a.o, contact: b.o, about, updatedAt: now(), updatedBy: me.username }); done(); toast('設定已儲存'); $('#se').textContent = ''; }
      catch (x) { fail(x); }
      busy(btn, false);
    };
  },

  async messages() {
    pane().innerHTML = head('inbox', '聯絡訊息', '會員從「聯絡我們」送出的留言。') + '<div id="ml"><div class="skel"></div></div>';
    let o; try { o = await getVal('messages'); } catch (x) { $('#ml').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    const L = list(o).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    $('#c-messages').textContent = L.filter(x => !x.read).length || '';
    $('#ml').innerHTML = L.length ? L.map(m => `<article class="msg${m.read ? '' : ' new'}" data-id="${esc(m.id)}"><header><b>${esc(m.topic)}</b>${m.read ? '' : '<span class="badge admin">未讀</span>'}<span class="dim" style="font-size:13px">${esc(m.name)}（帳號 ${esc(m.username)}）　${fmtDate(m.createdAt)}</span></header>
      <p>${esc(m.text)}</p>${m.reply ? `<p class="hint" style="margin-top:8px">回覆方式：${esc(m.reply)}</p>` : ''}<div class="row" style="margin-top:12px"><button class="btn ghost sm" data-a="read">${m.read ? '標為未讀' : '標為已讀'}</button><button class="icb del" data-a="del" aria-label="刪除">${icon('trash')}</button></div></article>`).join('')
      : `<div class="card empty">${icon('inbox')}<p>目前沒有留言</p></div>`;
    $('#ml').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('.msg').dataset.id, m = L.find(x => x.id === id);
      try {
        if (b.dataset.a === 'read') { await updVal('messages/' + id, { read: !m.read }); P.messages(); }
        if (b.dataset.a === 'del' && await confirmDlg('刪除留言', '確定要刪除這則留言嗎？', '刪除', true)) { await delVal('messages/' + id); toast('已刪除'); P.messages(); }
      } catch (x) { fail(x); }
    };
  },

  async users() {
    pane().innerHTML = head('users', '帳號與權限', '管理員：可管理全部內容與帳號。編輯：可發佈消息與管理產品。會員：一般使用者。') + `<label class="uname" style="display:block;max-width:360px;margin-bottom:16px"><span class="sr">搜尋帳號</span>${icon('search')}<input class="inp" id="uq" type="search" placeholder="搜尋帳號或名稱"></label><div id="ul"><div class="skel"></div></div>`;
    let us, rs; try { [us, rs] = await Promise.all([getVal('users'), getVal('roles')]); } catch (x) { $('#ul').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    rs = V(rs);
    const L = list(us).map(u => ({ ...u, role: isSystemAdmin({ email: u.username + '@rms.com' }) ? 'admin' : (rs[u.id] || 'member') })).sort((a, b) => ({ admin: 0, editor: 1, member: 2 }[a.role] - { admin: 0, editor: 1, member: 2 }[b.role]) || (b.createdAt || 0) - (a.createdAt || 0));
    const render = (q = '') => {
      const M = L.filter(u => !q || (u.username + ' ' + u.name).toLowerCase().includes(q));
      $('#ul').innerHTML = `<p class="hint" style="margin-bottom:10px">共 ${L.length} 個帳號${q ? `，符合 ${M.length} 個` : ''}</p><div class="tscroll"><table class="tbl"><thead><tr><th>帳號</th><th>顯示名稱</th><th>建立日期</th><th>身分</th></tr></thead><tbody>${M.slice(0, 300).map(u => `<tr data-id="${esc(u.id)}"><td><b>${esc(u.username)}</b></td><td>${esc(u.name)}</td><td style="white-space:nowrap">${fmtDate(u.createdAt)}</td>
        <td>${u.id === me.uid || isSystemAdmin({ email: u.username + '@rms.com' }) ? `<span class="badge ${u.role}">${ROLE[u.role]}${u.id === me.uid ? '（你自己）' : '（固定最高管理員）'}</span>` : `<select class="inp" style="min-height:38px;width:auto" aria-label="${esc(u.username)} 的身分">${Object.entries(ROLE).map(([k, t]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${t}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table></div>`;
    };
    render();
    $('#uq').oninput = (e) => render(e.target.value.trim().toLowerCase());
    $('#ul').onchange = async (e) => {
      const s = e.target.closest('select'); if (!s) return;
      const id = s.closest('tr').dataset.id, u = L.find(x => x.id === id), v = s.value;
      if (isSystemAdmin({ email: u.username + '@rms.com' })) { s.value = 'admin'; return toast('admin@rms.com 固定為最高管理員，不可降級。', 'bad'); }
      if (v === 'admin' && !await confirmDlg('設為管理員', `「${u.username}」將可以管理全部內容與所有帳號，確定嗎？`, '設為管理員')) { s.value = u.role; return; }
      try { await (v === 'member' ? delVal('roles/' + id) : setVal('roles/' + id, v)); u.role = v; toast(`已將 ${u.username} 設為${ROLE[v]}`); }
      catch (x) { s.value = u.role; fail(x); }
    };
  },
  currency: () => renderCurrencyAdmin()
};

// ---------- 編輯表單 ----------
const NEWS_F = [{ k: 'title', label: '標題', req: 1, max: 120 }, { k: 'cat', label: '分類', type: 'select', opts: CATS, def: 'news' }, { k: 'date', label: '日期', type: 'date' },
  { k: 'author', label: '發佈單位／作者', max: 40 }, { k: 'summary', label: '摘要（列表上顯示的一句話）', type: 'textarea', max: 200 }, { k: 'img', label: '封面圖片網址', type: 'img', max: 500, hint: '請貼 https:// 開頭的圖片網址，可放在 GitHub 或圖床' }, { k: 'pinned', label: '置頂', type: 'check' }];
function newsForm(n) {
  const isNew = !n, id = n?.id || newKey('news'), wasPub = n?.st === 'pub';
  pane().innerHTML = head('pencil', isNew ? '新增消息' : '編輯消息', wasPub ? '這則消息目前已發佈。' : n ? '這是一則草稿。' : '') + `<form id="nf" class="card" novalidate><div class="grid2">${NEWS_F.map(f => field(f, n ? n[f.k] : (f.k === 'author' ? me.name : f.k === 'date' ? Date.now() : undefined))).join('')}</div>
    ${mdBlock({ k: 'body', label: '內文', max: 20000 }, n?.body)}<div class="err" id="ne"></div>
    <div class="row"><button class="btn pri" data-m="pub">${icon('megaphone')}${wasPub ? '更新發佈' : '發佈'}</button><button class="btn ghost" data-m="draft">${icon('save')}${wasPub ? '改回草稿（取消發佈）' : '存成草稿'}</button><button type="button" class="btn ghost" id="cancel">取消</button></div></form>`;
  const form = $('#nf'); wireForm(form); const done = guardLeave(form);
  $('#cancel').onclick = () => { done(); P.news(); };
  let mode = 'pub'; $$('[data-m]', form).forEach(b => b.onclick = () => mode = b.dataset.m);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { o, errs } = readForm(form, NEWS_F); o.body = form.elements.body.value.slice(0, 20000);
    if (errs.length) return $('#ne').textContent = errs[0];
    if (mode === 'draft' && wasPub && !await confirmDlg('取消發佈', '這則消息會從網站上移除，變成草稿。確定嗎？', '改回草稿')) return;
    const data = { ...o, authorUid: me.uid, updatedAt: now() };
    const btn = $(`[data-m="${mode}"]`, form); busy(btn, true);
    try {
      if (mode === 'pub') { await setVal('news/' + id, data); if (n?.st === 'draft' || !isNew) await delVal('drafts/' + id).catch(() => {}); }
      else { await setVal('drafts/' + id, data); if (wasPub) await delVal('news/' + id); }
      done(); toast(mode === 'pub' ? '已發佈' : '草稿已儲存'); P.news();
    } catch (x) { fail(x); busy(btn, false); }
  };
}
const PROD_F = [{ k: 'name', label: '名稱', req: 1, max: 40 }, { k: 'tag', label: '小標籤（例如：太空載具）', max: 20 }, { k: 'icon', label: '沒有圖片時的動畫插圖', type: 'select', opts: ART_KEYS, def: 'spark' }, { k: 'order', label: '排序（數字越小越前面）', type: 'number' },
  { k: 'summary', label: '一句話介紹', type: 'textarea', req: 1, max: 200 }, { k: 'img', label: '圖片網址（選填）', type: 'img', max: 500 }, { k: 'link', label: '按鈕連結（選填）', type: 'url', max: 500 }, { k: 'linkText', label: '按鈕文字', max: 20 }];
function prodForm(p) {
  const id = p?.id || newKey('products');
  pane().innerHTML = head('pencil', p ? '編輯產品' : '新增產品') + `<form id="pf" class="card" novalidate><div class="grid2">${PROD_F.map(f => field(f, p ? p[f.k] : f.k === 'order' ? 99 : undefined)).join('')}</div>${mdBlock({ k: 'body', label: '詳細介紹', max: 20000 }, p?.body)}<div class="err" id="pe"></div><div class="row"><button class="btn pri">${icon('save')}儲存</button><button type="button" class="btn ghost" id="cancel">取消</button></div></form>`;
  const form = $('#pf'); wireForm(form); const done = guardLeave(form);
  $('#cancel').onclick = () => { done(); P.products(); };
  form.onsubmit = async (e) => {
    e.preventDefault(); const { o, errs } = readForm(form, PROD_F); o.body = form.elements.body.value.slice(0, 20000);
    if (errs.length) return $('#pe').textContent = errs[0];
    const btn = form.querySelector('.btn.pri'); busy(btn, true);
    try { await setVal('products/' + id, { ...o, updatedAt: now() }); done(); toast('已儲存'); P.products(); } catch (x) { fail(x); busy(btn, false); }
  };
}
const BAN_F = [{ k: 'title', label: '標題', req: 1, max: 80 }, { k: 'sub', label: '副標題', max: 160 }, { k: 'img', label: '背景圖片網址（建議寬圖）', type: 'img', max: 500 }, { k: 'order', label: '排序', type: 'number' }, { k: 'link', label: '按鈕連結（選填）', type: 'url', max: 500 }, { k: 'linkText', label: '按鈕文字', max: 20 }];
function bannerForm(b) {
  const id = b?.id || newKey('banners');
  pane().innerHTML = head('pencil', b ? '編輯輪播' : '新增輪播') + `<form id="bf" class="card" novalidate><div class="grid2">${BAN_F.map(f => field(f, b ? b[f.k] : f.k === 'order' ? 1 : undefined)).join('')}</div><div class="err" id="be"></div><div class="row"><button class="btn pri">${icon('save')}儲存</button><button type="button" class="btn ghost" id="cancel">取消</button></div></form>`;
  const form = $('#bf'); wireForm(form); const done = guardLeave(form);
  $('#cancel').onclick = () => { done(); P.banners(); };
  form.onsubmit = async (e) => {
    e.preventDefault(); const { o, errs } = readForm(form, BAN_F);
    if (errs.length) return $('#be').textContent = errs[0];
    const btn = form.querySelector('.btn.pri'); busy(btn, true);
    try { await setVal('banners/' + id, o); done(); toast('已儲存'); P.banners(); } catch (x) { fail(x); busy(btn, false); }
  };
}

// 啟動放在最後，確保上面的分頁與表單定義都已就緒
me = await whenUser();
if (!me) location.replace('login.html?next=admin.html');
else if (!me.staff) {
  $('#side').remove();
  $('#pane').innerHTML = `<div class="card empty" style="max-width:560px;margin:40px auto">${icon('lock')}<h2 style="justify-content:center">沒有後台權限</h2><p class="muted" style="margin:10px 0 20px">你的帳號目前是「${ROLE[me.role]}」。需要編輯網站內容的話，請聯絡管理員幫你開通。</p><a class="btn ghost" href="member.html">回會員中心</a></div>`;
} else start();
