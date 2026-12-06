import { boot, $, $$, icon, toast, busy, fmtDate, confirmDlg, ROLE } from '../ui.js';
import { esc, md, safeUrl, plain } from '../md.js';
import { whenUser, onUser, getVal, setVal, updVal, delVal, newKey, now, errText, F, db, r, lookupUid, sendMail, adminSetCoins, getWallet } from '../fb.js';
import { DEFAULTS, CATS, list } from '../data.js';
import { ART_KEYS } from '../art.js';
import { BOT_DEFAULTS } from '../config.js';

boot();
let me = null;


const V = (o) => o || {};
let seeded = true;

async function start() {
  $('#roleBadge').className = 'badge ' + me.role; $('#roleBadge').textContent = ROLE[me.role];
  onUser(u => { if (!u) location.replace('login.html?next=admin.html'); });
  try { seeded = !!(await getVal('site')); } catch {}
  const T = [['home', 'gauge', '總覽'], ['news', 'news', '最新消息'], ['products', 'box', '產品與技術']];
  if (me.admin) T.push(['sep'], ['banners', 'image', '首頁輪播'], ['site', 'settings', '網站設定'], ['messages', 'inbox', '聯絡訊息'], ['users', 'users', '帳號與權限'], ['sep'], ['store', 'shop', '商城管理'], ['coins', 'coin', '智慧幣'], ['ai', 'sparkles', 'AI']);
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
  else if (f.type === 'date' || f.type === 'date-opt') inner = `<input class="inp" type="date" name="${f.k}" id="${id}" value="${val ? new Date(val - new Date(val).getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : ''}">`;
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
    if (f.type === 'date') v = v ? new Date(v + 'T00:00:00').getTime() : Date.now();
    if (f.type === 'date-opt') { if (!v) continue; v = new Date(v + 'T23:59:59').getTime(); }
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
      try { await updVal('products', DEFAULTS.products); await updVal('news', DEFAULTS.news); await updVal('store', DEFAULTS.store);   // 規則逐筆檢查，所以用 update 分筆寫入
         await setVal('site', { ...DEFAULTS.site, updatedAt: now(), updatedBy: me.username }); seeded = true; toast('已匯入預設內容'); P.home(); }
      catch (x) { fail(x); busy(e.target, false); }
    });
    try {
      const [n, d, p, m, u, st, cn] = await Promise.all([getVal('news'), getVal('drafts'), getVal('products'), me.admin ? getVal('messages') : null, me.admin ? getVal('users') : null, me.admin ? getVal('store') : null, me.admin ? getVal('coins') : null]);
      const K = [['已發佈消息', list(n).length], ['草稿', list(d).length], ['產品', list(p).length]];
      if (me.admin) K.push(['未讀留言', list(m).filter(x => !x.read).length], ['註冊帳號', list(u).length], ['商品數', list(st).length], ['流通中智慧幣', list(cn).reduce((a, c) => a + (c.bal || 0), 0)]);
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
      <td>${n.st !== 'pub' ? '<span class="badge draft">草稿</span>' : n.date > Date.now() ? '<span class="badge" style="color:var(--a2)">排程中</span>' : n.expireAt && n.expireAt < Date.now() ? '<span class="badge draft">已到期</span>' : '<span class="badge" style="color:var(--ok)">已發佈</span>'}${n.pinned ? ` <span class="badge pin">${icon('pin')}</span>` : ''}</td>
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
    const F1 = [{ k: 'name', label: '公司名稱', req: 1, max: 40 }, { k: 'slogan', label: '標語', req: 1, max: 60 }, { k: 'heroSub', label: '首頁主視覺說明文字（顯示在商標動畫下方）', type: 'textarea', max: 200 }, { k: 'footerNote', label: '頁尾附註（例如統一編號）', max: 100 }];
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
      <p>${esc(m.text)}</p>${m.reply ? `<p class="hint" style="margin-top:8px">回覆方式：${esc(m.reply)}</p>` : ''}${m.about ? `<p style="margin-top:8px"><span class="badge bad">${icon('flag')}被檢舉帳號：${esc(m.about)}</span></p>` : ''}<div class="row" style="margin-top:12px"><button class="btn ghost sm" data-a="read">${m.read ? '標為未讀' : '標為已讀'}</button><button class="btn pri sm" data-a="mreply">${icon('reply')}回覆到站內信</button>${m.about ? `<button class="btn danger sm" data-a="msus">${icon('ban')}停權此帳號</button>` : ''}<button class="icb del" data-a="del" aria-label="刪除這則留言" title="刪除這則留言">${icon('trash')}</button></div><div class="rbox" id="rb-${esc(m.id)}"></div></article>`).join('')
      : `<div class="card empty">${icon('inbox')}<p>目前沒有留言</p></div>`;
    $('#ml').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('.msg').dataset.id, m = L.find(x => x.id === id);
      try {
        if (b.dataset.a === 'read') { await updVal('messages/' + id, { read: !m.read }); P.messages(); }
        if (b.dataset.a === 'mreply') replyBox(m);
        if (b.dataset.a === 'msus') {
          const uid = await lookupUid(m.about); if (!uid) return toast('找不到這個帳號，可能已被刪除', 'bad');
          if (await confirmDlg('停權此帳號', `停權「${m.about}」後，對方不能寄信或留言，但還是可以登入與看信。確定嗎？`, '停權', true)) { await setVal('suspended/' + uid, true); toast(`已停權 ${m.about}`); }
        }
        if (b.dataset.a === 'del' && await confirmDlg('刪除留言', '確定要刪除這則留言嗎？', '刪除', true)) { await delVal('messages/' + id); toast('已刪除'); P.messages(); }
      } catch (x) { fail(x); }
    };
  },

  async store() {
    pane().innerHTML = head('shop', '商城管理', '排序數字越小越前面；下架的商品不會顯示在商城，但已擁有的人仍保有物品。', `<button class="btn pri sm" id="add">${icon('plus')}新增商品</button>`) + '<div id="rfseed"></div><div id="sl"><div class="skel"></div><div class="skel"></div></div>';
    $('#add').onclick = () => storeForm();
    let o; try { o = await getVal('store'); } catch (x) { $('#sl').innerHTML = `<div class="notice">${icon('alert')}<div style="flex:1">${errText(x)}</div></div>`; return; }
    const L = list(o).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    if (!L.some(i => i.id === 'rackforge') || !L.some(i => i.id === 'rackforge_month')) {
      $('#rfseed').innerHTML = `<div class="notice info">${icon('shop')}<div style="flex:1">缺少 RackForge 授權商品（永久 1999／月租 250）。工具頁需要它們才能讓會員取得授權。</div><button class="btn pri sm" id="mkrf">建立 RackForge 授權商品</button></div>`;
      $('#mkrf').onclick = async (e) => { busy(e.target, true); try { const D = DEFAULTS.store, miss = Object.fromEntries(Object.entries(D).filter(([k]) => !L.some(i => i.id === k))); await updVal('store', miss); toast('已建立 RackForge 授權商品'); P.store(); } catch (x) { fail(x); busy(e.target, false); } };
    }
    if (!L.length) { $('#sl').innerHTML = `<div class="card empty">${icon('shop')}<p>還沒有商品，按「新增商品」上架第一個</p></div>`; return; }
    $('#sl').innerHTML = `<div class="tscroll"><table class="tbl"><thead><tr><th>排序</th><th>名稱</th><th>代號</th><th>價格</th><th>狀態</th><th></th></tr></thead><tbody>${L.map(i => `<tr data-id="${esc(i.id)}"><td>${i.order ?? '-'}</td><td style="min-width:160px"><b>${esc(i.name)}</b>${i.kind === 'pass' ? ' <span class="badge">月租方案</span>' : ''}<div class="dim" style="font-size:13px">${esc(plain(i.desc, 40))}</div></td><td><code>${esc(i.id)}</code></td>
      <td>${i.price === 0 ? '免費' : esc(i.price)}</td><td>${i.active ? '<span class="badge ok">上架中</span>' : '<span class="badge draft">已下架</span>'}</td>
      <td><div class="act"><button class="icb" data-a="edit" aria-label="編輯 ${esc(i.name)}" title="編輯">${icon('pencil')}</button><button class="icb del" data-a="del" aria-label="刪除 ${esc(i.name)}" title="刪除">${icon('trash')}</button></div></td></tr>`).join('')}</tbody></table></div>`;
    $('#sl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.closest('tr').dataset.id, i = L.find(x => x.id === id);
      if (b.dataset.a === 'edit') storeForm(i);
      if (b.dataset.a === 'del' && await confirmDlg('刪除商品', `確定要刪除「${i.name}」嗎？已經擁有的會員仍保有物品，但商品會從商城消失。`, '刪除', true)) { try { await delVal('store/' + id); toast('已刪除'); P.store(); } catch (x) { fail(x); } }
    };
  },

  async coins() {
    pane().innerHTML = head('coin', '智慧幣', '搜尋會員，發放或扣除智慧幣。每次都會留下紀錄，會員在會員中心看得到原因。') + `<label class="uname" style="display:block;max-width:360px;margin-bottom:12px"><span class="sr">搜尋會員</span>${icon('search')}<input class="inp" id="cq" type="search" placeholder="搜尋帳號或名稱"></label><div id="cres"><div class="skel"></div></div><div id="cdet"></div>`;
    let us; try { us = list(await getVal('users')); } catch (x) { $('#cres').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    const find = (q) => { q = q.trim().toLowerCase(); const M = us.filter(u => !q || (u.username + ' ' + u.name).toLowerCase().includes(q)).slice(0, 8);
      $('#cres').innerHTML = M.length ? `<div class="res">${M.map(u => `<button data-u="${esc(u.id)}"><span><b>${esc(u.name)}</b>　<span class="dim">帳號 ${esc(u.username)}</span></span>${icon('chevron-right')}</button>`).join('')}</div>` : `<div class="card empty">${icon('search')}<p>找不到符合的會員</p></div>`; };
    find(''); $('#cq').oninput = (e) => find(e.target.value);
    $('#cres').onclick = (e) => { const b = e.target.closest('[data-u]'); if (b) coinPanel(us.find(u => u.id === b.dataset.u)); };
  },

  async ai() {
    pane().innerHTML = head('sparkles', 'AI（網頁版 Bot-lite）', '管理網頁版 Cross World Bot-lite 的金鑰、開關與每日則數。金鑰只顯示末 4 碼，儲存後無法再看到完整內容。') + '<div id="aib"><div class="skel"></div><div class="skel"></div></div>';
    let keys, cfg, use, us, rep;
    const tday = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
    try { [keys, cfg, use, us, rep] = await Promise.all([getVal('cwai/keys'), getVal('cwai/webcfg'), getVal('cwai/webuse'), getVal('users'), getVal('cwai/reports')]); }
    catch (x) { $('#aib').innerHTML = `<div class="notice">${icon('alert')}<div style="flex:1">${errText(x)}</div><button class="btn ghost sm" onclick="location.reload()">重新載入</button></div>`; return; }
    const KS = list(keys).sort((a, b) => (+a.id.slice(1)) - (+b.id.slice(1)));
    const C = { ...BOT_DEFAULTS, ...V(cfg) };
    const U = V(us), when = (t) => t ? new Date(t).toLocaleString('zh-TW', { hour12: false }) : '';
    const today = Object.entries(V(use)).map(([uid, days]) => ({ uid, ...V(V(days)[tday]) })).filter(x => x.n).sort((a, b) => b.n - a.n);
    const R = list(rep).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 50);
    const KIND = { up: '讚', down: '倒讚', report: '回報' };
    $('#aib').innerHTML = `
      <section class="card aisec"><h3>金鑰</h3><p class="hint">共 ${KS.length} 把，啟用中 ${KS.filter(k => k.on !== false).length} 把。網頁版會從啟用中的金鑰輪流使用，某把額度用完會自動換下一把。</p>
        <div id="kl">${KS.length ? KS.map((k, i) => `<div class="aikey" data-i="${i}"><span class="nm"><b>${esc(k.label || k.id)}</b>　<code>••••${esc(String(k.key || '').slice(-4))}</code></span>
          <label class="chk"><input type="checkbox" data-a="on" ${k.on !== false ? 'checked' : ''}>啟用</label>
          <button class="btn ghost sm" data-a="test">測試</button><span class="dim" data-r style="min-width:64px" role="status"></span>
          <button class="btn danger sm" data-a="del">${icon('trash')}刪除</button></div>`).join('') : `<div class="card empty">${icon('lock')}<p>還沒有金鑰，網頁版會顯示維護中。請在下方新增。</p></div>`}</div>
        <form id="kf" class="grid2" style="margin-top:16px" novalidate autocomplete="off"><label class="field"><span>金鑰</span><input class="inp" name="key" type="password" maxlength="200" autocomplete="new-password" spellcheck="false"></label>
          <label class="field"><span>標籤（最多 20 字，方便辨識）</span><input class="inp" name="label" maxlength="20"></label>
          <div class="err" id="ke" role="alert" style="grid-column:1/-1"></div><div><button class="btn pri sm">${icon('plus')}新增金鑰</button></div></form></section>
      <section class="card aisec"><h3>網頁版設定</h3><p class="hint">每人每天則數設為 0 等於暫停服務。</p>
        <form id="cf" novalidate><label class="chk" style="margin-bottom:16px"><input type="checkbox" name="on" ${C.on !== false ? 'checked' : ''}>開放網頁版（取消勾選＝暫停，會員會看到維護中）</label>
          <div class="grid2"><label class="field"><span>模型代號</span><input class="inp" name="model" maxlength="60" value="${esc(C.model)}"></label>
          <label class="field"><span>每人每天則數（0–1000）</span><input class="inp" name="daily" type="number" min="0" max="1000" value="${esc(C.daily)}"></label>
          <label class="field"><span>每幾則 AI 回覆插一次 App 推廣卡（1–20）</span><input class="inp" name="nudge" type="number" min="1" max="20" value="${esc(C.nudge)}"></label></div>
          <div class="err" id="ce" role="alert"></div><button class="btn pri sm">${icon('save')}儲存設定</button></form></section>
      <section class="card aisec"><h3>今日使用（台灣時間 ${tday.slice(0, 4)}/${tday.slice(4, 6)}/${tday.slice(6)}）</h3>
        ${today.length ? `<p class="hint">共 ${today.length} 人、${today.reduce((a, x) => a + x.n, 0)} 則。</p><div class="tscroll"><table class="tbl"><thead><tr><th>帳號</th><th>名稱</th><th>則數</th><th>最後送出</th></tr></thead><tbody>${today.map(x => `<tr><td><b>${esc(U[x.uid]?.username || '（已刪除）')}</b></td><td>${esc(U[x.uid]?.name || '')}</td><td>${x.n}／${C.daily}</td><td>${esc(when(x.at))}</td></tr>`).join('')}</tbody></table></div>` : `<div class="card empty">${icon('chat')}<p>今天還沒有人使用</p></div>`}</section>
      <section class="card aisec"><h3>回報與回饋（最新 50 筆）</h3>
        ${R.length ? R.map(x => `<details class="aikey" style="display:block"><summary><span class="badge ${x.kind === 'report' ? 'bad' : x.kind === 'up' ? 'ok' : ''}">${KIND[x.kind] || esc(x.kind)}</span>　<b>${esc(x.user || '')}</b>　<span class="dim">${esc(when(x.at))}</span>${x.reason ? `　${esc(plain(x.reason, 60))}` : ''}</summary>
          ${x.reason ? `<p style="margin-top:8px"><b>說明：</b>${esc(x.reason)}</p>` : ''}<p style="margin-top:8px"><b>問：</b>${esc(x.q || '')}</p><p style="margin-top:8px;white-space:pre-wrap"><b>答：</b>${esc(x.a || '')}</p></details>`).join('') : `<div class="card empty">${icon('flag')}<p>還沒有回報</p></div>`}</section>`;

    // 金鑰操作（完整金鑰只在這個閉包裡，用來測試，不會寫進畫面）
    $('#kl').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.dataset.a === 'on') return;
      const row = b.closest('.aikey'), k = KS[+row.dataset.i];
      if (b.dataset.a === 'del' && await confirmDlg('刪除金鑰', `確定要刪除金鑰「${k.label || k.id}」（尾碼 ${String(k.key).slice(-4)}）嗎？網頁版會立刻不再使用它，無法復原。`, '刪除', true)) {
        try { await delVal('cwai/keys/' + k.id); toast('已刪除'); P.ai(); } catch (x) { fail(x); }
      }
      if (b.dataset.a === 'test') {
        const out = $('[data-r]', row); busy(b, true); out.textContent = '測試中…'; out.style.color = '';
        try {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(C.model)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': k.key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], generationConfig: { maxOutputTokens: 8 } }) });
          const st = res.status; try { await res.text(); } catch {}
          out.textContent = st === 200 ? '正常' : st === 429 ? '額度用完' : [400, 401, 403].includes(st) ? '無效' : `無法判斷（HTTP ${st}）`;
          out.style.color = st === 200 ? 'var(--ok)' : 'var(--bad)';
        } catch { out.textContent = '無法連線'; out.style.color = 'var(--bad)'; }
        busy(b, false);
      }
    };
    $('#kl').onchange = async (e) => {
      const c = e.target.closest('[data-a=on]'); if (!c) return;
      const k = KS[+c.closest('.aikey').dataset.i];
      try { await updVal('cwai/keys/' + k.id, { on: c.checked }); k.on = c.checked; toast(c.checked ? '已啟用' : '已停用'); } catch (x) { c.checked = !c.checked; fail(x); }
    };
    const kf = $('#kf');
    kf.onsubmit = async (e) => {
      e.preventDefault(); const er = $('#ke'); er.textContent = '';
      const key = kf.key.value.trim(), label = kf.label.value.trim();
      if (key.length < 20 || key.length > 200) return er.textContent = '金鑰長度應該在 20 到 200 個字元之間';
      if (/\s/.test(key)) return er.textContent = '金鑰不能含空白';
      if (label.length > 20) return er.textContent = '標籤最多 20 字';
      if (KS.some(k => k.key === key)) return er.textContent = '這把金鑰已經新增過了';
      const used = new Set(KS.map(k => k.id)); let n = 0; while (used.has('k' + n) && n < 100) n++;
      if (n >= 100) return er.textContent = '金鑰已達 100 把上限';
      const btn = $('.btn', kf); busy(btn, true);
      try { await setVal('cwai/keys/k' + n, { key, label: label || '金鑰 ' + (n + 1), on: true, at: Date.now() }); kf.key.value = ''; toast('已新增金鑰'); P.ai(); }
      catch (x) { er.textContent = errText(x); busy(btn, false); }
    };
    const cf = $('#cf');
    cf.onsubmit = async (e) => {
      e.preventDefault(); const er = $('#ce'); er.textContent = '';
      const model = cf.model.value.trim(), daily = Number(cf.daily.value), nudge = Number(cf.nudge.value);
      if (!/^[a-z0-9.-]{3,60}$/.test(model)) return er.textContent = '模型代號只能用小寫英文、數字、點與連字號（3–60 字）';
      if (!Number.isInteger(daily) || daily < 0 || daily > 1000) return er.textContent = '每日則數要是 0 到 1000 的整數';
      if (!Number.isInteger(nudge) || nudge < 1 || nudge > 20) return er.textContent = '推廣間隔要是 1 到 20 的整數';
      const btn = $('.btn', cf); busy(btn, true);
      try { await setVal('cwai/webcfg', { on: cf.on.checked, model, daily, nudge }); toast('已儲存設定'); busy(btn, false); } catch (x) { er.textContent = errText(x); busy(btn, false); }
    };
  },

  async users() {
    pane().innerHTML = head('users', '帳號與權限', '管理員：可管理全部內容與帳號。編輯：可發佈消息與管理產品。會員：一般使用者。') + `<label class="uname" style="display:block;max-width:360px;margin-bottom:16px"><span class="sr">搜尋帳號</span>${icon('search')}<input class="inp" id="uq" type="search" placeholder="搜尋帳號或名稱"></label><div id="ul"><div class="skel"></div></div>`;
    let us, rs, sp; try { [us, rs, sp] = await Promise.all([getVal('users'), getVal('roles'), getVal('suspended')]); } catch (x) { $('#ul').innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
    rs = V(rs); sp = V(sp);
    const L = list(us).map(u => ({ ...u, role: u.username === 'admin' ? 'admin' : rs[u.id] || 'member' })).sort((a, b) => ({ admin: 0, editor: 1, member: 2 }[a.role] - { admin: 0, editor: 1, member: 2 }[b.role]) || (b.createdAt || 0) - (a.createdAt || 0));
    const render = (q = '') => {
      const M = L.filter(u => !q || (u.username + ' ' + u.name).toLowerCase().includes(q));
      $('#ul').innerHTML = `<p class="hint" style="margin-bottom:10px">共 ${L.length} 個帳號${q ? `，符合 ${M.length} 個` : ''}</p><div class="tscroll"><table class="tbl"><thead><tr><th>帳號</th><th>顯示名稱</th><th>建立日期</th><th>身分</th><th>狀態</th></tr></thead><tbody>${M.slice(0, 300).map(u => `<tr data-id="${esc(u.id)}"><td><b>${esc(u.username)}</b></td><td>${esc(u.name)}</td><td style="white-space:nowrap">${fmtDate(u.createdAt)}</td>
        <td>${u.username === 'admin' ? '<span class="badge admin">系統管理員（admin 帳號）</span>' : u.id === me.uid ? `<span class="badge ${u.role}">${ROLE[u.role]}（你自己）</span>` : `<select class="inp" style="min-height:38px;width:auto" aria-label="${esc(u.username)} 的身分">${Object.entries(ROLE).map(([k, t]) => `<option value="${k}"${k === u.role ? ' selected' : ''}>${t}</option>`).join('')}</select>`}</td>
        <td>${u.username === 'admin' || u.id === me.uid ? '<span class="dim">不能停權</span>' : `${sp[u.id] ? '<span class="badge bad">停權中</span> ' : ''}<button class="btn ${sp[u.id] ? 'ghost' : 'danger'} sm" data-sus="${esc(u.id)}">${sp[u.id] ? '解除停權' : '停權'}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
    };
    render();
    $('#uq').oninput = (e) => render(e.target.value.trim().toLowerCase());
    $('#ul').onclick = async (e) => {
      const b = e.target.closest('[data-sus]'); if (!b) return;
      const id = b.dataset.sus, u = L.find(x => x.id === id), on = !!sp[id];
      if (!await confirmDlg(on ? '解除停權' : '停權帳號', on ? `讓「${u.username}」恢復寄信與留言？` : `停權「${u.username}」後，對方不能寄信或留言，但還是可以登入與看信。確定嗎？`, on ? '解除停權' : '停權', !on)) return;
      try { if (on) { await delVal('suspended/' + id); delete sp[id]; } else { await setVal('suspended/' + id, true); sp[id] = true; } toast(on ? `已解除 ${u.username} 的停權` : `已停權 ${u.username}`); render($('#uq').value.trim().toLowerCase()); } catch (x) { fail(x); }
    };
    $('#ul').onchange = async (e) => {
      const s = e.target.closest('select'); if (!s) return;
      const id = s.closest('tr').dataset.id, u = L.find(x => x.id === id), v = s.value;
      if (v === 'admin' && !await confirmDlg('設為管理員', `「${u.username}」將可以管理全部內容與所有帳號，確定嗎？`, '設為管理員')) { s.value = u.role; return; }
      try { await (v === 'member' ? delVal('roles/' + id) : setVal('roles/' + id, v)); u.role = v; toast(`已將 ${u.username} 設為${ROLE[v]}`); }
      catch (x) { s.value = u.role; fail(x); }
    };
  }
};

// ---------- 編輯表單 ----------
const NEWS_F = [{ k: 'title', label: '標題', req: 1, max: 120 }, { k: 'cat', label: '分類', type: 'select', opts: CATS, def: 'news' }, { k: 'date', label: '發佈日期（選未來日期＝排程，到那天才會出現在網站）', type: 'date' }, { k: 'expireAt', label: '下架日期（選填，過了這天自動從網站隱藏）', type: 'date-opt' },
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

const slug = (t) => { const s = String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30); return s || 'item-' + Math.random().toString(36).slice(2, 6); };
const STORE_F = [{ k: 'name', label: '名稱', req: 1, max: 40 }, { k: 'desc', label: '說明（最多 500 字）', type: 'textarea', max: 500 }, { k: 'img', label: '圖片網址（選填，沒有就用動畫插圖）', type: 'img', max: 500 }, { k: 'icon', label: '動畫插圖', type: 'select', opts: ART_KEYS, def: 'spark' }, { k: 'order', label: '排序（數字越小越前面）', type: 'number' }, { k: 'active', label: '上架（取消勾選就是下架，不會顯示在商城）', type: 'check' }, { k: 'kind', label: '類型', type: 'select', opts: { item: '永久物品', pass: '月租方案' }, def: 'item' }, { k: 'grants', label: '月租授權名稱 grants（小寫英數、-、_，例如 rackforge）', max: 40 }];
function storeForm(it) {
  const isNew = !it;
  pane().innerHTML = head('pencil', isNew ? '新增商品' : '編輯商品') + `<form id="stf" class="card" novalidate>
    <div class="grid2">${field(STORE_F[0], it?.name)}
    <label class="field"><span>商品代號（小寫英數、-、_，${isNew ? '儲存後不能再改' : '已鎖定'}）*</span><input class="inp" name="id" maxlength="40" value="${esc(it?.id || '')}" ${isNew ? '' : 'disabled'} autocomplete="off"></label>
    <label class="field"><span>價格（智慧幣，0 = 免費領取）*</span><input class="inp" name="price" type="number" min="0" max="10000000" step="1" inputmode="numeric" value="${it ? it.price : 100}"></label>
    ${field(STORE_F[4], it ? it.order : 99)}</div>
    ${field(STORE_F[1], it?.desc)}<div class="grid2">${field(STORE_F[2], it?.img)}${field(STORE_F[3], it?.icon)}</div>
    <div class="grid2">${field(STORE_F[6], it?.kind || 'item')}<div id="grw">${field(STORE_F[7], it?.grants)}</div></div>
    ${field(STORE_F[5], it ? it.active : true)}<div class="err" id="ste" role="alert"></div>
    <div class="row"><button class="btn pri">${icon('save')}儲存</button><button type="button" class="btn ghost" id="cancel">取消</button></div></form>`;
  const form = $('#stf'); wireForm(form); const done = guardLeave(form);
  let manual = !isNew; const fid = form.elements.id, fnm = form.elements.name; fid.addEventListener('input', () => manual = true);
  fnm.addEventListener('input', () => { if (!manual) fid.value = slug(fnm.value); });
  const kg = () => { $('#grw').hidden = form.elements.kind.value !== 'pass'; }; form.elements.kind.onchange = kg; kg();
  $('#cancel').onclick = () => { done(); P.store(); };
  form.onsubmit = async (e) => {
    e.preventDefault(); const { o, errs } = readForm(form, STORE_F), er = $('#ste');
    const id = isNew ? fid.value.trim() : it.id, price = form.price.value.trim();
    if (errs.length) return er.textContent = errs[0];
    if (!/^[a-z0-9_-]{1,40}$/.test(id)) return er.textContent = '商品代號只能用 1–40 個小寫英文、數字、- 或 _';
    if (!/^\d+$/.test(price) || +price > 10000000) return er.textContent = '價格必須是 0 到 10,000,000 的整數';
    const isPass = o.kind === 'pass';
    if (isPass && !/^[a-z0-9_-]{1,40}$/.test(o.grants)) return er.textContent = '月租方案要填「月租授權名稱」：1–40 個小寫英文、數字、- 或 _';
    const btn = form.querySelector('.btn.pri'); busy(btn, true);
    try {
      if (isNew && await getVal('store/' + id)) { er.textContent = '這個商品代號已被使用，請換一個'; busy(btn, false); return; }
      await setVal('store/' + id, { name: o.name, desc: o.desc, price: +price, active: !!o.active, img: o.img, icon: o.icon, order: o.order, kind: o.kind, ...(isPass ? { grants: o.grants } : {}), updatedAt: now() });
      done(); toast('商品已儲存'); P.store();
    } catch (x) { fail(x); busy(btn, false); }
  };
}
async function coinPanel(u) {
  const box = $('#cdet'); box.innerHTML = '<div class="skel" style="margin-top:16px"></div>';
  let w; try { w = await getWallet(u.id); w.pass = await getVal('passes/' + u.id + '/rackforge'); } catch (x) { box.innerHTML = `<div class="notice">${icon('alert')}${errText(x)}</div>`; return; }
  box.innerHTML = `<h3 class="sec-title">${icon('user')}${esc(u.name)}　<span class="dim" style="font-size:14px">帳號 ${esc(u.username)}</span></h3>
    <div class="walletbig"><img src="assets/img/coin.svg" alt="" width="84" height="84"><div><small>目前餘額</small><b>${w.bal}</b></div></div>
    <form class="card" id="cf2" novalidate style="max-width:560px"><div class="fgrid"><label class="field"><span>數量（正數＝發放、負數＝扣除）</span><input class="inp" name="amt" type="number" step="1" inputmode="numeric" placeholder="例如 100 或 -50"></label>
    <label class="field"><span>原因（必填，會員看得到）</span><input class="inp" name="why" maxlength="100"></label></div><div class="err" id="cerr2" role="alert"></div><button class="btn pri">${icon('coin')}送出</button></form>
    <h3 class="sec-title">${icon('server')}RackForge 月租（直接給天數）</h3>
    <form class="card" id="pf2" novalidate style="max-width:560px"><p class="muted" style="margin-bottom:12px">目前：${w.pass?.until ? (w.pass.until > Date.now() ? '月租到期 ' + fmtDate(w.pass.until) : '月租已於 ' + fmtDate(w.pass.until) + ' 到期') : '沒有月租'}。從現有到期日（已過期則從今天）往後加。</p>
    <label class="field"><span>增加天數（1–3650）</span><input class="inp" name="days" type="number" min="1" max="3650" step="1" inputmode="numeric"></label><div class="err" id="perr" role="alert"></div><button class="btn pri">${icon('server')}給月租天數</button></form>
    <h3 class="sec-title">${icon('clock')}最近 20 筆紀錄</h3>
    ${w.log.length ? `<div class="logs">${w.log.slice(0, 20).map(l => `<div class="logrow"><span class="rs">${esc(l.reason)}</span><span class="dl ${l.delta > 0 ? 'up' : l.delta < 0 ? 'dn' : ''}">${l.delta > 0 ? '+' : l.delta < 0 ? '−' : ''}${Math.abs(l.delta)}</span><small>${fmtDate(l.at)}${l.by ? '　由 ' + esc(l.by) : ''}</small><small style="text-align:right">${l.bal != null ? '餘額 ' + l.bal : ''}</small></div>`).join('')}</div>` : `<div class="card empty">${icon('clock')}<p>還沒有紀錄</p></div>`}`;
  $('#pf2').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, er = $('#perr'); er.textContent = '';
    const raw = f.days.value.trim(); if (!/^\d+$/.test(raw) || +raw < 1 || +raw > 3650) return er.textContent = '請輸入 1 到 3650 的整數天數';
    const base = (w.pass?.until || 0) > Date.now() ? w.pass.until : Date.now(), nu = base + (+raw) * 864e5;
    if (!await confirmDlg('確認給月租天數', `給「${u.username}」增加 ${raw} 天 RackForge 月租，新到期日 ${fmtDate(nu)}。`, '確認')) return;
    const btn = f.querySelector('.btn'); busy(btn, true);
    try { await setVal('passes/' + u.id + '/rackforge', { until: nu }); toast(`已設定到期日 ${fmtDate(nu)}`); coinPanel(u); } catch (x) { fail(x); busy(btn, false); }
  };
  $('#cf2').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, er = $('#cerr2'); er.textContent = '';
    const raw = f.amt.value.trim(), why = f.why.value.trim();
    if (!/^-?\d+$/.test(raw) || +raw === 0) return er.textContent = '請輸入不是 0 的整數';
    if (!why) return er.textContent = '請填寫原因';
    const d = +raw; let msg;
    if (d > 0) msg = `發放 ${d} 智慧幣給「${u.username}」，發放後餘額 ${w.bal + d}。`;
    else { const nb = Math.max(0, w.bal + d); msg = `扣除 ${-d} 智慧幣（${u.username}），扣除後餘額 ${nb}。${w.bal + d < 0 ? `扣除數量超過餘額，只會扣到 0（實際扣 ${w.bal}）。` : ''}` }
    if (!await confirmDlg(d > 0 ? '確認發放' : '確認扣除', msg + '原因：' + why, d > 0 ? '發放' : '扣除', d < 0)) return;
    const btn = f.querySelector('.btn'); busy(btn, true);
    try { const res = await adminSetCoins(u.id, d, why); toast(`已${d > 0 ? '發放' : '扣除'}，餘額 ${res.bal}`); coinPanel(u); } catch (x) { fail(x); busy(btn, false); }
  };
}
function replyBox(m) {
  const box = $('#rb-' + m.id); if (!box) return;
  const first = String(m.text || '').split('\n')[0];
  const sub = ('回覆：' + (m.topic === '站內信' && first ? first : m.topic)).slice(0, 80);
  box.innerHTML = `<form class="replyf" novalidate style="margin-top:14px"><label class="field"><span>主旨</span><input class="inp" name="s" maxlength="80" value="${esc(sub)}"></label><label class="field"><span>回覆內容（會寄到 ${esc(m.username)} 的站內信箱，標示「RMS 官方」）</span><textarea class="inp" name="b" maxlength="5000"></textarea></label><div class="err" role="alert"></div><div class="row"><button class="btn pri sm">${icon('send')}寄出回覆</button><button type="button" class="btn ghost sm" data-x>取消</button></div></form>`;
  const f = $('form', box); f.b.focus();
  $('[data-x]', f).onclick = () => box.innerHTML = '';
  f.onsubmit = async (e) => {
    e.preventDefault(); const er = $('.err', f); er.textContent = '';
    if (!f.s.value.trim()) return er.textContent = '請輸入主旨';
    if (!f.b.value.trim()) return er.textContent = '請輸入回覆內容';
    const btn = $('.btn.pri', f); busy(btn, true);
    try { await sendMail({ toUid: m.uid, toUser: m.username, subject: f.s.value.trim(), body: f.b.value.trim(), kind: 'reply' }); toast(`已寄給 ${m.username}`); box.innerHTML = ''; }
    catch (x) { er.textContent = errText(x); busy(btn, false); }
  };
}

// 啟動放在最後，確保上面的分頁與表單定義都已就緒
me = await whenUser();
if (!me) location.replace('login.html?next=admin.html');
else if (!me.staff) {
  $('#side').remove();
  $('#pane').innerHTML = `<div class="card empty" style="max-width:560px;margin:40px auto">${icon('lock')}<h2 style="justify-content:center">沒有後台權限</h2><p class="muted" style="margin:10px 0 20px">你的帳號目前是「${ROLE[me.role]}」。需要編輯網站內容的話，請聯絡管理員幫你開通。</p><a class="btn ghost" href="member.html">回會員中心</a></div>`;
} else start();
