import { boot, $, $$, toast, busy, safeNext, bitField, confirmDlg } from '../ui.js';
import { login, register, errText, USER_RE, onUser } from '../fb.js';

bitField($('#bits'), { density: .7 });
boot();
const next = safeNext(new URLSearchParams(location.search).get('next'));
let justDone = false;
onUser(u => { if (u && !justDone) location.replace(next); });

const seg = $('#seg'), fL = $('#fLogin'), fR = $('#fReg');
const mode = (m) => {
  seg.dataset.on = m; $$('button', seg).forEach(b => b.setAttribute('aria-selected', b.dataset.m == m));
  fL.hidden = m == 1; fR.hidden = m == 0;
  $('#authTitle').textContent = m == 1 ? '建立 RMS 帳號' : '登入 RMS 帳號';
  $('#authSub').textContent = m == 1 ? '只要帳號名稱和密碼，不需要 Email。' : '一個帳號，使用 RMS 所有服務。';
  (m == 1 ? fR.u : fL.u).focus({ preventScroll: true });
};
$$('button', seg).forEach(b => b.onclick = () => { mode(+b.dataset.m); history.replaceState(null, '', b.dataset.m == 1 ? '#register' : location.pathname + location.search); });
mode(location.hash === '#register' ? 1 : 0);

$$('[data-eye]').forEach(b => b.onclick = () => {
  const i = b.parentElement.querySelector('input'), show = i.type === 'password';
  i.type = show ? 'text' : 'password'; b.setAttribute('aria-label', show ? '隱藏密碼' : '顯示密碼');
  b.querySelector('use').setAttribute('href', show ? '#i-eye-off' : '#i-eye');
});
$$('input[name=u]').forEach(i => i.addEventListener('input', () => { const p = i.selectionStart; i.value = i.value.toLowerCase().replace(/\s/g, ''); i.setSelectionRange(p, p); }));

const fail = (f, el, msg, input) => { el.textContent = msg; f.parentElement.classList.remove('shake'); void f.offsetWidth; f.parentElement.classList.add('shake'); if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); } };
const clear = (f) => $$('[aria-invalid]', f).forEach(i => i.removeAttribute('aria-invalid'));

fL.onsubmit = async (e) => {
  e.preventDefault(); clear(fL); const err = $('#eLogin'); err.textContent = '';
  const u = fL.u.value.trim(), p = fL.p.value;
  if (!u) return fail(fL, err, '請輸入帳號', fL.u);
  if (!USER_RE.test(u)) return fail(fL, err, '帳號或密碼錯誤', fL.u);
  if (!p) return fail(fL, err, '請輸入密碼', fL.p);
  const btn = fL.querySelector('.btn'); busy(btn, true); justDone = true;
  try { const me = await login(u, p, fL.rem.checked); toast(`歡迎回來，${me.name}`); setTimeout(() => location.replace(next), 600); }
  catch (x) { justDone = false; busy(btn, false); fail(fL, err, errText(x), fL.p); fL.p.select(); }
};

const strength = (p) => { let s = 0; if (p.length >= 8) s++; if (p.length >= 12) s++; if (/[a-z]/i.test(p) && /\d/.test(p)) s++; if (/[^a-z0-9]/i.test(p)) s++; return s; };
fR.p.addEventListener('input', () => { const s = strength(fR.p.value), m = $('#meter'); m.style.width = (fR.p.value ? 15 + s * 21 : 0) + '%'; m.style.background = ['#ff5f57', '#ff5f57', '#ffb340', '#5ac8fa', '#3ee6b5'][s]; $('#pHint').textContent = ['太短了', '有點弱', '普通', '不錯', '很強'][s] + '：至少 8 個字元，混合英文與數字更安全'; });
fR.u.addEventListener('input', () => { const v = fR.u.value; $('#uHint').textContent = !v ? '例如 rms_lin' : USER_RE.test(v) ? '可以使用（送出時確認是否已被註冊）' : '只能用 3–20 個小寫英文、數字或底線'; $('#uHint').style.color = v && !USER_RE.test(v) ? 'var(--bad)' : ''; });

fR.onsubmit = async (e) => {
  e.preventDefault(); clear(fR); const err = $('#eReg'); err.textContent = '';
  const u = fR.u.value.trim(), n = fR.n.value.trim(), p = fR.p.value;
  if (!USER_RE.test(u)) return fail(fR, err, '帳號名稱只能用 3–20 個小寫英文、數字或底線', fR.u);
  if (!n) return fail(fR, err, '請輸入顯示名稱', fR.n);
  if (p.length < 8) return fail(fR, err, '密碼至少 8 個字元', fR.p);
  if (p.toLowerCase().includes(u)) return fail(fR, err, '密碼不能包含帳號名稱', fR.p);
  if (p !== fR.p2.value) return fail(fR, err, '兩次輸入的密碼不一樣', fR.p2);
  if (!fR.agree.checked) return fail(fR, err, '請先閱讀並同意服務條款與隱私權政策');
  const btn = fR.querySelector('.btn'); busy(btn, true); justDone = true;
  try { await register(u, n, p, { guardian: fR.minor.checked }); toast('RMS 帳號建立完成'); setTimeout(() => location.replace(next), 700); }
  catch (x) { justDone = false; busy(btn, false); fail(fR, err, errText(x), /已被使用/.test(errText(x)) ? fR.u : null); }
};

$('#forgot').onclick = () => confirmDlg('忘記密碼', 'RMS 帳號沒有綁定 Email，所以無法自行重設密碼。請到「聯絡我們」或直接聯繫網站管理員，確認身分後由管理員協助處理。', '前往聯絡我們').then(ok => { if (ok) location.href = 'contact.html'; });
