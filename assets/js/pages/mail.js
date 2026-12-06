import { boot, $, $$, icon, toast, busy, confirmDlg, setUnread } from '../ui.js';
import { esc, md, plain } from '../md.js';
import { whenUser, onUser, errText, USER_RE, sendLinkedMail, claimMailLink, getMailLink, unlinkMailLink, listLinkedMail, setLinkedMailRead, deleteLinkedMail, subscribeLinkedMail, broadcastMail, listMail, setRead, deleteMail, block, unblock, listBlocks, isSuspended, sendMessage, now, getVal } from '../fb.js';

boot();
let me = null, mails = [], blocks = [], susp = false, linkInfo = null, tab = 'in', openId = null, draft = null, loadErr = '';
const pend = new Map();   // 已按刪除、正在等 5 秒復原的信：id → 計時器
let stopShared = null, reloadTimer = null;
const mp = () => $('#mp');
const OFFICIAL = new Set(['broadcast', 'admin', 'reply']);
const pad = (n) => String(n).padStart(2, '0');
const fmtTime = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const who = (m) => m.box === 'out' ? `收件人：${esc(m.toUser)}` : `${esc(m.fromName)}（${esc(m.fromUser)}）`;
const visible = (box) => mails.filter(m => m.box === box && !m.deleted);
const unreadN = () => mails.filter(m => m.box === 'in' && !m.read && !m.deleted && !pend.has(m.id)).length;
const syncBadge = () => { const n = unreadN(); setUnread(n); $('#cin').textContent = n || ''; };

function renderLinkState() {
  const status = $('#mail-link-status'), claimBox = $('#mail-link-claim-box'), unlink = $('#mail-link-unlink');
  if (!status || !claimBox || !unlink) return;
  if (loadErr) { status.textContent = '目前無法確認跨站配對狀態；請稍後重試。'; claimBox.hidden = true; unlink.hidden = true; return; }
  const paired = !!linkInfo?.peerUid;
  status.textContent = paired ? '已安全配對。兩站可查看同一人的一般新信；舊信不會搬移。' : '尚未配對。未配對時，新信只會顯示在各自登入帳號的隔離信箱。';
  claimBox.hidden = paired; unlink.hidden = !paired;
}
function scheduleLoad() { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => load(), 180); }
function bindLinkControls() {
  const input = $('#mail-link-pair-data'), claim = $('#mail-link-claim'), unlink = $('#mail-link-unlink');
  claim.onclick = async () => {
    const raw = input.value.trim(), split = raw.lastIndexOf(':'), arnUid = raw.slice(0, split), code = raw.slice(split + 1);
    if (split < 1 || arnUid.length > 128 || !/^[a-f0-9]{64}$/i.test(code)) { toast('請貼上 ARN 顯示的完整配對資料。', 'bad'); return; }
    if (!await confirmDlg('確認跨站配對', '配對後，你的 ARN 帳號與目前官網帳號可互看各自的新信箱內容；舊信不搬移。任何一方都可以解除配對。只有在兩個帳號都由你本人控制時繼續。', '確認配對', true)) return;
    busy(claim, true);
    try { await claimMailLink({ arnUid, code }); input.value = ''; toast('配對完成'); await load(); }
    catch (e) { toast(errText(e), 'bad'); }
    busy(claim, false);
  };
  unlink.onclick = async () => {
    if (!await confirmDlg('解除跨站配對', '解除後，另一站將不能再查看你的新信箱；已建立的新信與舊信都保留在原資料路徑，不會刪除。', '解除配對', true)) return;
    busy(unlink, true);
    try { await unlinkMailLink(); toast('已解除配對'); await load(); }
    catch (e) { toast(errText(e), 'bad'); }
    busy(unlink, false);
  };
}

async function load() {
  loadErr = ''; mp().innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  try {
    const [legacy, shared, pair, nextBlocks, nextSusp] = await Promise.all([listMail(), listLinkedMail(), getMailLink(), listBlocks(), isSuspended()]);
    mails = [...legacy.map(m => ({ ...m, shared: false })), ...shared];
    blocks = nextBlocks; susp = nextSusp; linkInfo = pair;
  }
  catch (e) { loadErr = errText(e); }
  renderLinkState();
  $('#susp').innerHTML = susp ? `<div class="suspend-note">${icon('ban')}<div><b>你的帳號已被停權</b><br>停權期間可以看信，但不能寄信或留言。如有疑問請聯絡網站管理員。</div></div>` : '';
  syncBadge(); render();
}
function show(t) {
  tab = t; openId = null;
  $$('#mt button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t));
  history.replaceState(null, '', '#' + t); render();
}
function render() {
  if (loadErr) { mp().innerHTML = `<div class="notice">${icon('alert')}<div style="flex:1">${esc(loadErr)}</div><button class="btn ghost sm" id="retry">重新載入</button></div>`; $('#retry').onclick = load; return; }
  if (tab === 'new') return compose();
  if (openId) { const m = mails.find(x => x.id === openId); if (m) return detail(m); openId = null; }
  list();
}

function list() {
  const L = visible(tab);
  if (!L.length) { mp().innerHTML = `<div class="card empty">${icon(tab === 'in' ? 'inbox' : 'send')}<p>${tab === 'in' ? '收件匣是空的，還沒有人寄信給你' : '還沒有寄出過信'}</p><p style="margin-top:16px"><button class="btn pri sm" data-new>${icon('pencil')}寫一封信</button></p></div>`; $('[data-new]').onclick = () => show('new'); return; }
  mp().innerHTML = `<div class="mlist">${L.map(m => pend.has(m.id)
    ? `<div class="undo" data-id="${esc(m.id)}"><span>已刪除「${esc(plain(m.subject, 30))}」</span><button class="btn ghost sm" data-undo>${icon('undo')}復原</button></div>`
    : `<button class="mrow${m.read || m.box === 'out' ? '' : ' unread'}" data-id="${esc(m.id)}"><span class="dot" aria-hidden="true"></span><div><span class="who">${who(m)}${m.shared ? '<span class="badge">跨站新信</span>' : ''}${OFFICIAL.has(m.kind) ? '<span class="badge official">RMS 官方</span>' : ''}${!m.read && m.box === 'in' ? '<span class="sr">（未讀）</span>' : ''}</span><span class="sub">${esc(m.subject)}</span><span class="snip">${esc(plain(m.body, 60))}</span></div><span class="tm">${fmtTime(m.at)}</span></button>`).join('')}</div>`;
  mp().onclick = (e) => {
    const u = e.target.closest('[data-undo]');
    if (u) { const id = u.closest('.undo').dataset.id; clearTimeout(pend.get(id)); pend.delete(id); syncBadge(); render(); return; }
    const r = e.target.closest('.mrow'); if (r) open(r.dataset.id);
  };
}

async function open(id) {
  openId = id; const m = mails.find(x => x.id === id); render();
  if (m && m.box === 'in' && !m.read) {
    m.read = true; syncBadge();
    try { if (m.shared) await setLinkedMailRead(m.mailboxUid, m.mailId); else await setRead(id); }
    catch { m.read = false; syncBadge(); }
  }
}

function detail(m) {
  const official = OFFICIAL.has(m.kind), mine = m.box === 'out';
  mp().innerHTML = `<div class="mview"><button class="btn ghost sm" id="back">${icon('chevron-left')}返回${mine ? '寄件備份' : '收件匣'}</button>
    <h2>${esc(m.subject)}</h2>
    <div class="meta"><span>${mine ? '寄給' : '寄件人'}：${mine ? esc(m.toUser) : esc(m.fromName) + '（' + esc(m.fromUser) + '）'}</span>${m.shared ? '<span class="badge">跨站新信</span>' : ''}${official ? '<span class="badge official">RMS 官方</span>' : ''}<span>${fmtTime(m.at)}</span></div>
    <div class="prose">${md(m.body)}</div>
    <div class="acts">${!mine ? `<button class="btn pri sm" data-a="reply">${icon('reply')}回覆</button>` : ''}
      <button class="btn ghost sm" data-a="del">${icon('trash')}刪除</button><span class="gap"></span>
      ${!mine && !official ? `<button class="btn danger sm" data-a="block">${icon('ban')}封鎖寄件人</button><button class="btn danger sm" data-a="report">${icon('flag')}檢舉</button>` : ''}</div></div>`;
  $('#back').onclick = () => { openId = null; render(); };
  $('.acts', mp()).onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'reply') { draft = { to: m.fromUser, subject: ('回覆：' + m.subject.replace(/^回覆：/, '')).slice(0, 80) }; show('new'); }
    if (a === 'del') {
      openId = null; pend.set(m.id, setTimeout(async () => {
        try {
          if (m.shared) { await deleteLinkedMail(m.mailboxUid, m.mailId); m.deleted = true; }
          else mails = mails.filter(x => x.id !== m.id);
        } catch (x) { toast(errText(x), 'bad'); }
        pend.delete(m.id); syncBadge(); if (tab !== 'new' && !openId) render();
      }, 5000)); syncBadge(); render();
    }
    if (a === 'block') {
      if (!await confirmDlg(`封鎖 ${m.fromName}（${m.fromUser}）`, '封鎖後，對方就不能再寄信給你；你已經收到的信會保留。你可以隨時到「寫信」分頁下方解除封鎖。', '封鎖', true)) return;
      busy(b, true);
      try { await block(m.from); if (!blocks.includes(m.from)) blocks.push(m.from); toast(`已封鎖 ${m.fromUser}`); } catch (x) { toast(errText(x), 'bad'); }
      busy(b, false);
    }
    if (a === 'report') {
      if (!await confirmDlg('檢舉這封信', '我們會把這封信的主旨與內容（前 1000 字）送到 RMS 客服信箱審查，不會通知對方。確定要檢舉嗎？', '送出檢舉', true)) return;
      busy(b, true);
      try {
        await sendMessage(me.uid, { uid: me.uid, username: me.username, name: me.name, topic: '檢舉', about: m.fromUser, text: `檢舉帳號：${m.fromUser}\n信件主旨：${m.subject}\n信件內容：${m.body.slice(0, 1000)}`.slice(0, 2000), createdAt: now(), read: false });
        toast('已送出檢舉，謝謝你的回報');
      } catch (x) { toast(/權限/.test(errText(x)) ? '剛送出過留言或檢舉，請一分鐘後再試' : errText(x), 'bad'); }
      busy(b, false);
    }
  };
}

function compose() {
  const d = draft || {}; draft = null;
  const blk = blocks.map(id => { const m = mails.find(x => x.from === id || x.to === id); const nm = m ? (m.from === id ? `${m.fromName}（${m.fromUser}）` : m.toUser) : '（已不在你的信件中的帳號）'; return { id, nm }; });
  mp().innerHTML = `${susp ? `<div class="notice">${icon('ban')}<div>你的帳號目前被停權，不能寄信。</div></div>` : ''}
    <form class="card" id="cf" novalidate>
      <div class="fgrid">
        <label class="field"><span>收件人帳號名稱</span><input class="inp" name="to" maxlength="20" autocomplete="off" placeholder="例如 rms_lin" value="${esc(d.to || '')}"></label>
        <label class="field"><span>或快速選擇</span><select class="inp" name="quick" aria-label="快速選擇收件人"><option value="">（自己輸入帳號）</option><option value="support">管理員（客服信箱）</option></select></label>
      </div>
      ${me.admin ? `<label class="chk" style="margin-bottom:16px"><input type="checkbox" name="bc">寄給全部會員（公告）</label>` : ''}
      <label class="field"><span>主旨（最多 80 字）</span><input class="inp" name="subject" maxlength="80" value="${esc(d.subject || '')}"></label>
      <label class="field"><span>內容（最多 5000 字）</span><textarea class="inp" name="body" maxlength="5000"></textarea><span class="hint" id="cc">0 / 5000</span></label>
      <div class="err" id="ce" role="alert"></div>
      <div class="row"><button class="btn pri" type="submit">${icon('send')}送出</button><span class="hint" id="chint">一般會員每 15 秒可以寄一封信。</span></div>
    </form>
    <h2 class="sec-title">${icon('ban')}封鎖名單</h2>
    ${blk.length ? `<div class="blocks">${blk.map(b => `<div class="undo" data-b="${esc(b.id)}"><span>${esc(b.nm)}</span><button class="btn ghost sm" data-unb>解除封鎖</button></div>`).join('')}</div>` : '<p class="muted">目前沒有封鎖任何人。</p>'}`;
  const f = $('#cf'); if (d.to) f.subject.focus();
  const sync = () => {
    const sup = f.quick.value === 'support', bc = f.bc?.checked;
    f.to.disabled = sup || bc; f.quick.disabled = !!bc;
    $('#chint').textContent = bc ? '公告會寄到每一位會員的收件匣，並標示「RMS 官方」。' : sup ? '會送到 RMS 客服信箱，管理員會在後台看到；每 60 秒可送一則。' : '一般會員每 15 秒可以寄一封信。';
  };
  f.quick.onchange = sync; if (f.bc) f.bc.onchange = sync;
  f.body.oninput = () => $('#cc').textContent = `${f.body.value.length} / 5000`;
  if (susp) [...f.elements].forEach(e => e.disabled = true);
  $$('[data-unb]', mp()).forEach(b => b.onclick = async () => {
    const id = b.closest('[data-b]').dataset.b; busy(b, true);
    try { await unblock(id); blocks = blocks.filter(x => x !== id); toast('已解除封鎖'); compose(); } catch (x) { toast(errText(x), 'bad'); busy(b, false); }
  });
  f.onsubmit = async (e) => {
    e.preventDefault(); const er = $('#ce'); er.textContent = '';
    const sup = f.quick.value === 'support', bc = !!f.bc?.checked, to = f.to.value.trim().toLowerCase(), subject = f.subject.value.trim(), body = f.body.value.trim();
    if (susp) return er.textContent = '你的帳號已被停權，不能寄信';
    if (!sup && !bc && !to) return er.textContent = '請輸入收件人帳號名稱';
    if (!sup && !bc && !USER_RE.test(to)) return er.textContent = '找不到這個帳號';
    if (!subject) return er.textContent = '請輸入主旨';
    if (!body) return er.textContent = '請輸入內容';
    const btn = f.querySelector('.btn.pri'); busy(btn, true);
    try {
      if (bc) {
        const us = await getVal('users', 20000), n = Object.keys(us || {}).filter(u => u !== me.uid).length;
        if (!await confirmDlg('寄給全部會員', `這封公告會寄給全部 ${n} 位會員（不含你自己），寄出後無法收回。確定要寄出嗎？`, `寄給 ${n} 位會員`)) { busy(btn, false); return; }
        const sent = await broadcastMail(subject, body); toast(`公告已寄給 ${sent} 位會員`);
      } else if (sup) {
        await sendMessage(me.uid, { uid: me.uid, username: me.username, name: me.name, topic: '站內信', reply: '', text: `${subject}\n\n${body}`.slice(0, 2000), createdAt: now(), read: false });
        toast('已送到客服信箱');
      } else {
        if (to === me.username) { er.textContent = '不能寄信給自己'; busy(btn, false); return; }
        await sendLinkedMail({ toUser: to, subject, body }); toast('信已寄出');
      }
      await load(); show('out');
    } catch (x) { er.textContent = sup && /權限/.test(errText(x)) ? '剛送出過留言，請一分鐘後再試' : errText(x); busy(btn, false); }
  };
}

me = await whenUser();
if (!me) location.replace('login.html?next=mail.html');
else {
  onUser(u => { if (!u) location.replace('login.html?next=mail.html'); });
  $$('#mt button').forEach(b => b.onclick = () => show(b.dataset.t));
  bindLinkControls();
  const h = location.hash.slice(1); if (['in', 'out', 'new'].includes(h)) { tab = h; $$('#mt button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === h)); }
  await load();
  stopShared = subscribeLinkedMail(scheduleLoad);
  window.addEventListener('focus', scheduleLoad);
  window.addEventListener('beforeunload', () => stopShared?.(), { once: true });
}
