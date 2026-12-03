import { boot, $, icon, toast, busy, initReveal } from '../ui.js';
import { esc } from '../md.js';
import { onUser, sendMessage, now, errText } from '../fb.js';

const c = await boot();
const C = c.site.contact || {};
const info = [['mail', '電子郵件', C.email, C.email && `mailto:${C.email}`], ['phone', '電話', C.phone, C.phone && `tel:${C.phone.replace(/[^\d+]/g, '')}`], ['map', '地址', C.address], ['clock', '服務時間', C.hours]].filter(x => x[2]);
$('#cinfo').innerHTML = info.map(([i, t, v, h], k) => `<div class="card rv" style="--d:${k}"><div class="ic">${icon(i)}</div><h3>${t}</h3><p>${h ? `<a href="${esc(h)}">${esc(v)}</a>` : esc(v)}</p></div>`).join('');
initReveal($('#cinfo'));

const f = $('#cform'), err = $('#cerr');
let me = null;
onUser(u => {
  me = u;
  $('#cact').innerHTML = u ? `<button class="btn pri" type="submit">送出留言</button><span class="hint">以 ${esc(u.name)}（帳號 ${esc(u.username)}）身分送出</span>`
    : `<a class="btn pri" href="login.html?next=contact.html">登入後留言</a><a class="lnk" href="login.html?next=contact.html#register">還沒有帳號？建立 RMS 帳號</a>`;
  [...f.elements].forEach(e => { if (e.tagName !== 'BUTTON') e.disabled = !u; });
});
f.text.oninput = () => $('#ccount').textContent = `${f.text.value.length} / 2000`;
f.onsubmit = async (e) => {
  e.preventDefault(); err.textContent = '';
  if (!me) return;
  const text = f.text.value.trim();
  if (text.length < 5) { err.textContent = '內容至少 5 個字'; f.text.focus(); return; }
  let last = 0; try { last = +localStorage.getItem('rms-msg-t') || 0; } catch {}
  if (Date.now() - last < 60000) { err.textContent = '剛送出過留言，請一分鐘後再試'; return; }
  const btn = f.querySelector('button[type=submit]'); busy(btn, true);
  try {
    await sendMessage(me.uid, { uid: me.uid, username: me.username, name: me.name, topic: f.topic.value, reply: f.reply.value.trim().slice(0, 80), text: text.slice(0, 2000), createdAt: now(), read: false });
    try { localStorage.setItem('rms-msg-t', Date.now()); } catch {}
    f.text.value = ''; f.reply.value = ''; f.text.oninput();
    toast('留言已送出，謝謝你！');
  } catch (x) { err.textContent = /權限/.test(errText(x)) ? '剛送出過留言，請一分鐘後再試' : errText(x); }
  busy(btn, false);
};
