import { boot, $, $$, icon, toast, busy, confirmDlg, setBal } from '../ui.js';
import { esc, safeUrl } from '../md.js';
import { list } from '../data.js';
import { art } from '../art.js';
import { whenUser, onUser, getVal, getWallet, buyItem, errText } from '../fb.js';
import { loadLicense, renderLicense, fmtD } from '../license.js';

boot();
let me = null, items = [], bal = 0, owned = new Set(), err = '', lic = null;

async function load() {
  err = ''; $('#sg').innerHTML = '<div class="sgrid"><div class="skel" style="height:360px"></div><div class="skel" style="height:360px"></div><div class="skel" style="height:360px"></div></div>';
  try {
    const st = await getVal('store');
    items = list(st).filter(i => i.active === true && i.kind !== 'pass' && i.id !== 'rackforge').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
    lic = await loadLicense(me?.uid);
    if (me) { const w = await getWallet(); bal = w.bal; owned = new Set(w.items.map(i => i.id)); setBal(bal); }
  } catch (e) { err = errText(e); }
  render();
}
function render() {
  $('#bal').innerHTML = me ? `<div class="balbox"><img src="assets/img/coin.svg" alt="" width="56" height="56"><div><small>我的智慧幣</small><b id="balN">${bal}</b></div></div>`
    : `<a class="btn pri" href="login.html?next=shop.html">${icon('user')}登入後查看餘額</a>`;
  if (err) { $('#sg').innerHTML = `<div class="notice">${icon('alert')}<div style="flex:1">${esc(err)}</div><button class="btn ghost sm" id="retry">重新載入</button></div>`; $('#retry').onclick = load; return; }
  const special = lic && (lic.perm || lic.pass);
  if (!items.length && !special) { $('#sg').innerHTML = `<div class="card empty">${icon('shop')}<p>商城目前沒有商品，敬請期待</p></div>`; return; }
  $('#sg').innerHTML = `<div class="sgrid">${special ? licCard() : ''}${items.map(card).join('')}</div>`;
  if (special && me) renderLicense($('#licBox'), lic, (s) => { lic = s; bal = s.bal; load(); });
  $$('[data-buy]').forEach(b => b.onclick = () => buy(b.dataset.buy, b));
}
function licCard() {
  const a = lic.access, on = (a.until || 0) > Date.now();
  const stt = a.permanent ? '已擁有永久授權' : on ? `月租到期 ${fmtD(a.until)}` : '尚未取得授權';
  return `<article class="lic-card shop-lic" data-id="rackforge"><div class="head"><div class="pic in">${art('rack')}</div><div><h3>RackForge 機架產生器授權</h3><p>永久授權或月租，取得後到「工具」頁使用。企業另需企業授權。</p><p><span class="badge ${a.permanent || on ? 'ok' : ''}">${a.permanent ? icon('check') : ''}${esc(stt)}</span>${a.permanent ? ' <b>已擁有</b>' : ''}</p></div></div>
    ${me ? '<div id="licBox"></div>' : `<p class="muted">登入後可以用智慧幣兌換永久授權（${lic.perm?.price ?? '—'}）或月租（${lic.pass?.price ?? '—'}／月）。</p><p><a class="btn pri" href="login.html?next=shop.html">登入後兌換</a></p>`}</article>`;
}
function card(i) {
  const img = safeUrl(i.img, true), own = owned.has(i.id), free = i.price === 0, poor = me && !own && bal < i.price;
  let btn, st = '';
  if (own) { btn = `<button class="btn own" disabled>${icon('check')}已擁有</button>`; st = '已擁有，可在會員中心「智慧幣與物品」查看'; }
  else if (!me) btn = `<a class="btn pri" href="login.html?next=shop.html">登入後兌換</a>`;
  else if (poor) { btn = `<button class="btn ghost" disabled>智慧幣不足</button>`; st = `還差 ${i.price - bal} 智慧幣`; }
  else btn = `<button class="btn ${free ? 'glow' : 'pri'}" data-buy="${esc(i.id)}">${icon(free ? 'gift' : 'coin')}${free ? '免費領取' : '兌換'}</button>`;
  return `<article class="scard${own ? ' own' : ''}" data-id="${esc(i.id)}"><div class="pic in">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : art(i.icon)}</div>
    <h3>${esc(i.name)}</h3><p>${esc(i.desc || '')}</p>
    <div class="price${free ? ' free' : ''}">${free ? `${icon('gift')}免費領取` : `${icon('coin')}${i.price}`}</div><div class="st dim">${esc(st)}</div>${btn}</article>`;
}
async function buy(id, b) {
  const i = items.find(x => x.id === id); if (!i) return;
  const free = i.price === 0;
  const ok = await confirmDlg(free ? '免費領取' : '確認兌換', free ? `領取「${i.name}」？領取後會放進你的物品。` : `用 ${i.price} 智慧幣兌換「${i.name}」？兌換後剩 ${bal - i.price} 智慧幣，兌換後不能退回。`, free ? '領取' : '兌換');
  if (!ok) return;
  busy(b, true);
  try { bal = await buyItem(id); owned.add(id); setBal(bal); toast(free ? `已領取「${i.name}」` : `已兌換「${i.name}」`); render(); }
  catch (e) { toast(errText(e), 'bad', 4500); busy(b, false); await load(); }
}

me = await whenUser();
onUser(u => { if ((u?.uid || null) !== (me?.uid || null)) { me = u; bal = 0; owned = new Set(); load(); } });
await load();
