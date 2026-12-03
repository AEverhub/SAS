// Firebase 連線、帳號與資料存取
import * as F from '../../vendor/firebase.js';
import { FIREBASE_CONFIG, AUTH_SUFFIX, ROOT, ANALYTICS, TERMS_VER } from './config.js';

const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const qs = new URLSearchParams(location.search);
try { if (LOCAL && qs.has('emu')) sessionStorage.setItem('rms-emu', '1'); } catch {}
let emuFlag = false; try { emuFlag = sessionStorage.getItem('rms-emu') === '1'; } catch {}
export const EMU = LOCAL && emuFlag;

export const app = F.initializeApp(FIREBASE_CONFIG);
export const auth = F.getAuth(app);
export const db = F.getDatabase(app);
if (EMU) {
  F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  F.connectDatabaseEmulator(db, '127.0.0.1', 9000);
}
// Google Analytics：訪客按下同意後才啟用（同意橫幅在 ui.js）
let gaOn = false;
export function startAnalytics() { if (gaOn || !ANALYTICS || LOCAL) return; gaOn = true; F.isSupported().then(ok => ok && F.getAnalytics(app)).catch(() => {}); }
try { if (localStorage.getItem('rms-consent') === 'yes') startAnalytics(); } catch {}

export { F };
export const r = (p) => F.ref(db, ROOT + (p ? '/' + p : ''));
export const USER_RE = /^[a-z0-9_]{3,20}$/;
export const toEmail = (u) => String(u).trim().toLowerCase() + AUTH_SUFFIX;
export const fromEmail = (e) => String(e || '').replace(AUTH_SUFFIX, '');

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
export async function getVal(p, ms = 8000) {
  const s = await withTimeout(F.get(r(p)), ms);
  return s.exists() ? s.val() : null;
}
export const setVal = (p, v) => F.set(r(p), v);
export const updVal = (p, v) => F.update(r(p), v);
export const delVal = (p) => F.remove(r(p));
export const newKey = (p) => F.push(r(p)).key;
export const now = () => F.serverTimestamp();

// 目前登入者（含角色與個人資料）
let cur; const subs = new Set(); let registering = false;
export function onUser(cb) { subs.add(cb); if (cur !== undefined) cb(cur); return () => subs.delete(cb); }
export async function refreshUser() {
  const u = auth.currentUser;
  if (!u) { cur = null; subs.forEach(f => f(cur)); return cur; }
  let role = null, profile = null;
  try { [role, profile] = await Promise.all([getVal('roles/' + u.uid), getVal('users/' + u.uid)]); } catch {}
  const username = fromEmail(u.email);
  // 舊帳號或註冊中斷時補建個人資料
  if (!profile && !registering && USER_RE.test(username)) {
    profile = { username, name: u.displayName || username, createdAt: Date.now() };
    try { await setVal('users/' + u.uid, { username, name: profile.name, createdAt: now() }); } catch {}
  }
  cur = { u, uid: u.uid, username, name: profile?.name || u.displayName || username, role: role || 'member',
    staff: role === 'admin' || role === 'editor', admin: role === 'admin', profile };
  subs.forEach(f => f(cur));
  return cur;
}
F.onAuthStateChanged(auth, () => refreshUser());
export const whenUser = () => new Promise(res => { const off = onUser(u => { res(u); queueMicrotask(() => off()); }); });

const ERR = {
  'auth/invalid-credential': '帳號或密碼錯誤', 'auth/wrong-password': '帳號或密碼錯誤', 'auth/user-not-found': '帳號或密碼錯誤',
  'auth/invalid-email': '帳號格式不正確', 'auth/email-already-in-use': '這個帳號名稱已被使用，請換一個',
  'auth/weak-password': '密碼太簡單，請至少 8 個字元', 'auth/too-many-requests': '嘗試次數太多，請稍後再試',
  'auth/network-request-failed': '網路連線失敗，請檢查網路後再試', 'auth/requires-recent-login': '為了安全，請重新登入後再操作',
  'auth/operation-not-allowed': '網站尚未開啟帳號功能，請通知管理員', 'auth/user-disabled': '這個帳號已被停用',
  'PERMISSION_DENIED': '沒有權限執行這個動作', 'permission_denied': '沒有權限執行這個動作', 'timeout': '連線逾時，請稍後再試'
};
// 錯誤訊息一律轉成中文，絕不顯示含 Email 的原始訊息
export function errText(e) {
  const c = e?.code || e?.message || '';
  for (const k in ERR) if (c.includes(k)) return ERR[k];
  if (/permission/i.test(c)) return ERR.PERMISSION_DENIED;
  return '發生錯誤，請稍後再試';
}

export async function login(username, pw, remember) {
  await F.setPersistence(auth, remember ? F.browserLocalPersistence : F.browserSessionPersistence);
  await F.signInWithEmailAndPassword(auth, toEmail(username), pw);
  return refreshUser();
}
export async function register(username, name, pw, { guardian = false } = {}) {
  await F.setPersistence(auth, F.browserLocalPersistence);
  registering = true;   // 避免登入狀態監聽同時搶先建立個人資料
  try {
    const cred = await F.createUserWithEmailAndPassword(auth, toEmail(username), pw);
    try { await F.updateProfile(cred.user, { displayName: name }); } catch {}
    await setVal('users/' + cred.user.uid, { username: username.toLowerCase(), name, createdAt: now(), consentVer: TERMS_VER, consentAt: now(), guardian: !!guardian });
  } finally { registering = false; }
  return refreshUser();
}
export const logout = () => F.signOut(auth);
export async function reauth(pw) {
  const u = auth.currentUser;
  await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, pw));
}
export async function changePassword(oldPw, newPw) { await reauth(oldPw); await F.updatePassword(auth.currentUser, newPw); }
export async function deleteAccount(pw) {
  await reauth(pw);
  const uid = auth.currentUser.uid;
  try { await delVal('racks/' + uid); } catch {}
  try { await delVal('limits/' + uid); } catch {}
  try { await delVal('users/' + uid); } catch {}
  await F.deleteUser(auth.currentUser);
}

// 留言：留言與「最後留言時間」一起寫入，資料庫規則強制每人 60 秒一則
export async function sendMessage(uid, msg) {
  const k = newKey('messages');
  await F.update(r(''), { ['messages/' + k]: msg, ['limits/' + uid + '/msg']: now() });
}
// 個資法第 3 條：當事人可查閱、取得自己的資料副本
export async function exportMyData() {
  const uid = auth.currentUser.uid;
  const [profile, role, racks] = await Promise.all([getVal('users/' + uid), getVal('roles/' + uid), getVal('racks/' + uid)]);
  return { exportedAt: new Date().toISOString(), account: { username: fromEmail(auth.currentUser.email), uid, createdAt: profile?.createdAt }, profile, role: role || 'member', rackDesigns: racks || {} };
}
