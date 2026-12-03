// 全站共用：導覽、帳號選單、動畫、提示、對話框
import { onUser, logout, errText, startAnalytics, updVal, now, refreshUser, listMail, getVal } from './fb.js';
import { TERMS_VER } from './config.js';
import { esc } from './md.js';
import { loadContent } from './data.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ROLE = { admin: '管理員', editor: '編輯', member: '會員' };
export const fmtDate = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; };

export function toast(msg, type = 'ok', ms = 3200) {
  const box = $('#toast'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'tst ' + type; el.setAttribute('role', type === 'bad' ? 'alert' : 'status');
  el.innerHTML = icon(type === 'bad' ? 'alert' : 'check') + '<span></span>';
  el.lastChild.textContent = msg; box.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
}

function dlg(html) {
  const d = document.createElement('dialog'); d.innerHTML = html; document.body.append(d); d.showModal();
  d.addEventListener('close', () => setTimeout(() => d.remove(), 50));
  return d;
}
export function confirmDlg(title, text, ok = '確定', danger = false) {
  return new Promise(res => {
    const d = dlg(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="row"><button class="btn ghost sm" value="0">取消</button><button class="btn ${danger ? 'danger' : 'pri'} sm" value="1">${esc(ok)}</button></div>`);
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b) d.close(b.value); });
    d.addEventListener('close', () => res(d.returnValue === '1'));
  });
}
export function promptDlg(title, label, value = '', { type = 'text', max = 40, ok = '確定', hint = '' } = {}) {
  return new Promise(res => {
    const d = dlg(`<form method="dialog"><h3>${esc(title)}</h3><label class="field"><span>${esc(label)}</span><input class="inp" name="v" type="${type}" maxlength="${max}" required autocomplete="${type === 'password' ? 'current-password' : 'off'}"></label>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}<div class="row"><button type="button" class="btn ghost sm" data-x>取消</button><button class="btn pri sm" value="1">${esc(ok)}</button></div></form>`);
    const inp = $('input', d); inp.value = value; inp.focus(); inp.select();
    $('[data-x]', d).onclick = () => d.close('0');
    d.addEventListener('close', () => res(d.returnValue === '1' ? inp.value.trim() : null));
  });
}
export function busy(btn, on) { if (!btn) return; btn.disabled = on; btn.classList.toggle('busy', on); }

// 只允許站內相對路徑，避免被拿來導向外部網站
export function safeNext(n, def = 'member.html') {
  n = String(n || '');
  if (!n || /^[a-z]+:/i.test(n) || n.startsWith('//') || n.startsWith('\\') || n.includes('..')) return def;
  return /^[a-z0-9_\-./#?=&%]+$/i.test(n) ? n.replace(/^\/+/, '') : def;
}

// 頁首信箱未讀數：每次載入頁面只讀一次（信箱頁讀信後會用 setUnread 同步更新）
let unread = null, walletBal = null, loadedFor = null;
export function setUnread(n) {
  unread = n;
  const b = $('#mailBtn'); if (!b) return;
  const m = $('.mb', b); m.textContent = n > 99 ? '99+' : n; m.hidden = !n;
  b.setAttribute('aria-label', `站內信箱，${n} 封未讀`);
}
export function setBal(n) { walletBal = n; paintBal(); }
const paintBal = () => { const e = $('#menuBal'); if (e) e.textContent = walletBal == null ? '—' : walletBal; };
function loadHeadData(u) {
  if (loadedFor === u.uid) { if (unread != null) setUnread(unread); paintBal(); return; }
  loadedFor = u.uid;
  listMail().then(L => setUnread(L.filter(x => x.box === 'in' && !x.read).length)).catch(() => {});
  getVal('coins/' + u.uid).then(c => { walletBal = c?.bal || 0; paintBal(); }).catch(() => {});
  // 管理員：未讀客服／檢舉訊息提醒（條款承諾未成年相關檢舉 24 小時內處理）
  if (u.admin) getVal('messages').then(o => {
    const L = Object.values(o || {}).filter(x => !x.read), rep = L.filter(x => x.topic === '檢舉').length;
    const a = $('#adminLink'); if (!L.length || !a) return;
    a.href = 'admin.html#messages';
    a.insertAdjacentHTML('beforeend', `<span class="badge admin" style="margin-left:auto">${L.length > 99 ? '99+' : L.length} 則未讀</span>`);
    $('.acct-btn')?.classList.add('has-alert');
    let shown = false; try { shown = sessionStorage.getItem('rms-admin-alert') === '1'; sessionStorage.setItem('rms-admin-alert', '1'); } catch {}
    if (!shown) toast(rep ? `有 ${rep} 則檢舉待處理（共 ${L.length} 則未讀客服訊息），請盡快到後台處理` : `有 ${L.length} 則未讀客服訊息`, rep ? 'bad' : 'ok', 6000);
  }).catch(() => {});
}

function initNav() {
  const b = $('.burger');
  if (b) b.onclick = () => { const on = document.body.classList.toggle('nav-open'); b.setAttribute('aria-expanded', on); };
  $$('.nlinks a').forEach((a, i) => { a.parentElement.style.transitionDelay = (i * 40) + 'ms'; a.onclick = () => document.body.classList.remove('nav-open'); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { document.body.classList.remove('nav-open'); $('.menu.open')?.classList.remove('open'); } });
  const box = $('#acct'); if (!box) return;
  let asked = false;
  onUser(u => {
    // 條款或隱私權政策改版：登入的會員要重新確認一次
    if (u && u.profile && u.profile.consentVer !== TERMS_VER && !asked && !document.body.dataset.noconsent) {
      asked = true;
      confirmDlg('條款已更新', '我們更新了服務條款與隱私權政策。請先閱讀（頁尾連結），同意後繼續使用 RMS 帳號；不同意會登出，你也可以到會員中心刪除帳號。', '我同意').then(async ok => {
        if (ok) { try { await updVal('users/' + u.uid, { consentVer: TERMS_VER, consentAt: now() }); await refreshUser(); toast('謝謝，已記錄你的同意'); } catch (e) { toast(errText(e), 'bad'); } }
        else { await logout(); toast('已登出'); }
      });
    }
    if (!u) { unread = walletBal = loadedFor = null; box.innerHTML = `<a class="acct-btn" href="login.html">${icon('user')}<span class="nm">登入</span></a>`; return; }
    box.innerHTML = `<a class="mailbtn" id="mailBtn" href="mail.html" aria-label="站內信箱" title="站內信箱">${icon('mailbox')}<span class="mb" hidden></span></a>
      <button class="acct-btn" aria-haspopup="true" aria-expanded="false"><span class="avatar">${esc((u.name || u.username)[0]?.toUpperCase() || 'R')}</span><span class="nm">${esc(u.name)}</span></button>
      <div class="menu" role="menu"><div class="who"><b>${esc(u.name)}</b><span>帳號 ${esc(u.username)}　${u.sysAdmin ? '系統管理員' : ROLE[u.role]}</span></div>
      <a href="member.html" role="menuitem">${icon('user')}會員中心</a>
      <a href="member.html#wallet" role="menuitem" class="balrow">${icon('coin')}<span>智慧幣 餘額</span><b id="menuBal">—</b></a>
      <a href="shop.html" role="menuitem">${icon('shop')}商城</a>
      <a href="mail.html" role="menuitem">${icon('mailbox')}站內信箱</a>
      ${u.staff ? `<a href="admin.html" id="adminLink" role="menuitem">${icon('shield')}後台管理</a>` : ''}
      <a href="tools.html?t=rackforge" role="menuitem">${icon('server')}RackForge 機架工具</a>
      <button data-out role="menuitem">${icon('logout')}登出</button></div>`;
    loadHeadData(u);
    const btn = $('.acct-btn', box), m = $('.menu', box);
    btn.onclick = (e) => { e.stopPropagation(); const on = m.classList.toggle('open'); btn.setAttribute('aria-expanded', on); };
    $('[data-out]', box).onclick = async () => { try { await logout(); toast('已登出'); if (document.body.dataset.auth) setTimeout(() => location.href = 'index.html', 500); } catch (e) { toast(errText(e), 'bad'); } };
  });
  document.addEventListener('click', e => { if (!e.target.closest('.acct')) $('.menu.open')?.classList.remove('open'); });
}

export function initReveal(root = document) {
  const els = $$('.rv:not(.in)', root);
  if (RM || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: .08 });
  els.forEach(e => io.observe(e));
}
export function spotlight(root = document) {
  $$('.tile', root).forEach(t => t.addEventListener('pointermove', e => { const r = t.getBoundingClientRect(); t.style.setProperty('--mx', (e.clientX - r.left) + 'px'); t.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));
}
export function splitText(el) {
  if (!el || RM) return;
  let c = 0;
  el.innerHTML = [...el.textContent].map(ch => ch === '\n' ? '<br>' : `<span style="--c:${c++}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
  el.classList.add('split');
}
export function countUp(el) {
  const to = +el.dataset.to; if (!isFinite(to) || RM) { el.textContent = el.dataset.to; return; }
  const t0 = performance.now(), dur = 1400;
  const f = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}

// 0 與 1 粒子背景：會跟著游標連線，畫面外或分頁隱藏時自動暫停
export function bitField(cv, { density = 1 } = {}) {
  if (!cv) return;
  const ctx = cv.getContext('2d'); let w, h, dpr, pts = [], run = true, mx = -999, my = -999, raf;
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(140, w * h / 9000) * density);
    pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, b: Math.random() < .5 ? '0' : '1', s: 10 + Math.random() * 8, a: .15 + Math.random() * .45 }));
  };
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '600 12px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of pts) {
      if (!RM) { p.x += p.vx; p.y += p.vy; if (p.x < -20) p.x = w + 20; if (p.x > w + 20) p.x = -20; if (p.y < -20) p.y = h + 20; if (p.y > h + 20) p.y = -20; }
      const dx = p.x - mx, dy = p.y - my, d = Math.hypot(dx, dy);
      const near = d < 160 ? 1 - d / 160 : 0;
      if (near && !RM) { p.x += dx / d * near * .8; p.y += dy / d * near * .8; }
      ctx.globalAlpha = Math.min(1, p.a + near * .6);
      ctx.fillStyle = near ? '#5ac8fa' : '#8b929b';
      ctx.font = `600 ${p.s}px ui-monospace,monospace`;
      ctx.fillText(p.b, p.x, p.y);
      if (Math.random() < .002) p.b = p.b === '0' ? '1' : '0';
    }
    ctx.globalAlpha = 1; ctx.lineWidth = .6;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 90) { ctx.strokeStyle = `rgba(142,125,255,${(1 - d / 90) * .22})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    if (run && !RM) raf = requestAnimationFrame(draw);
  };
  size(); draw();
  addEventListener('resize', () => { size(); if (RM) draw(); });
  const host = cv.parentElement;
  host.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; });
  host.addEventListener('pointerleave', () => { mx = my = -999; });
  const set = (on) => { if (on === run) return; run = on; cancelAnimationFrame(raf); if (on && !RM) raf = requestAnimationFrame(draw); };
  new IntersectionObserver(([e]) => set(e.isIntersecting && !document.hidden)).observe(cv);
  document.addEventListener('visibilitychange', () => set(!document.hidden));
}

function fillFooter(site) {
  const f = $('#footInfo'); if (!f) return;
  const c = site.contact || {};
  const rows = [['mail', c.email && `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`], ['phone', c.phone && `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>`], ['map', c.address && esc(c.address)], ['clock', c.hours && esc(c.hours)]].filter(r => r[1]);
  f.innerHTML = rows.length ? rows.map(([i, h]) => `<li class="ci">${icon(i)}<span>${h}</span></li>`).join('') : `<li><a href="contact.html">透過聯絡表單留言給我們</a></li>`;
  const s = $('#footSlogan'); if (s) s.textContent = site.slogan;
  const n = $('#footNote'); if (n && site.footerNote) n.textContent = site.footerNote;
}

// 分析同意橫幅：沒選過就顯示；選「同意」才啟用 Google Analytics
function consent(force) {
  let v = null; try { v = localStorage.getItem('rms-consent'); } catch {}
  if (v && !force) return;
  document.querySelector('.consent')?.remove();
  const el = document.createElement('div');
  el.className = 'consent'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '分析設定');
  el.innerHTML = `<p><b>幫助我們把網站做得更好</b>我們想用 Google Analytics 了解哪些頁面最常被看（不含你的帳號資料，資料會傳到 Google 在美國的伺服器）。你同意後才會啟用，隨時可以在頁尾「分析設定」更改。<a href="privacy.html">隱私權政策</a></p>
    <div class="row"><button class="btn ghost sm" data-c="no">不同意</button><button class="btn pri sm" data-c="yes">同意</button></div>`;
  document.body.append(el);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    const was = v; try { localStorage.setItem('rms-consent', b.dataset.c); } catch {}
    el.remove();
    if (b.dataset.c === 'yes') { startAnalytics(); toast('已啟用分析，謝謝你'); }
    else { toast('已關閉分析'); if (was === 'yes') setTimeout(() => location.reload(), 800); }
  });
}

export async function boot() {
  consent();
  document.addEventListener('click', e => { if (e.target.closest('[data-consent]')) consent(true); });
  document.documentElement.classList.remove('no-js');
  initNav(); initReveal(); spotlight();
  $$('#year').forEach(e => e.textContent = new Date().getFullYear());
  const c = await loadContent(); fillFooter(c.site);
  return c;
}
