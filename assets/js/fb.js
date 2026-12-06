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
// 接受 ARN 舊輸入格式；這只把官網登入輸入別名轉回既有官網 Auth 身分，不會合併兩個 Firebase 帳號。
export const toEmail = (u) => {
  const input = String(u || '').trim().toLowerCase();
  if (!input) return '';
  if (input.endsWith('@rms.com')) return input.slice(0, -'@rms.com'.length) + AUTH_SUFFIX;
  return input + AUTH_SUFFIX;
};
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
  // 帳號 admin（admin@id.vrms.cloud）由資料庫規則自動視為系統管理員
  if (username === 'admin') role = 'admin';
  // 帳號名稱對照表（寄信時用名稱找人）：舊帳號補建
  if (!registering && USER_RE.test(username)) {
    try { if (!(await getVal('usernames/' + username))) await setVal('usernames/' + username, u.uid); } catch {}
  }
  cur = { u, uid: u.uid, username, name: profile?.name || u.displayName || username, role: role || 'member',
    staff: role === 'admin' || role === 'editor', admin: role === 'admin', sysAdmin: username === 'admin', profile };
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
  'mail/denied': '無法寄出：對方可能已封鎖你、帳號不存在，或寄太快（15 秒一封）',
  'mail/link-denied': '配對失敗：配對資料可能已過期、已使用，或其中一個帳號已配對。請重新產生配對資料。',
  'mail/ambiguous': '這個帳號名稱在 ARN 與官網各有不同帳號，為避免寄錯，目前無法只用名稱寄送。請對方提供未重複的帳號名稱。',
  'mail/suspended': '你的帳號已被停權，暫時不能寄信',
  'store/owned': '你已經擁有這個物品了', 'store/inactive': '這個商品已下架', 'store/poor': '智慧幣不足',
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
    try { await setVal('usernames/' + username.toLowerCase(), cred.user.uid); } catch {}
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
  const uid = auth.currentUser.uid, name = fromEmail(auth.currentUser.email);
  // 智慧幣與物品必須在同一次更新一起刪除（資料庫規則要求）
  try { await F.update(r(''), { ['coins/' + uid]: null, ['inventory/' + uid]: null, ['coinlog/' + uid]: null, ['passes/' + uid]: null, ['rentlog/' + uid]: null }); } catch {}
  // 站內信：規則只允許逐封刪除，所以列出每封信一起刪
  try {
    const m = await getVal('mail/' + uid); const ids = Object.keys(m || {});
    for (let i = 0; i < ids.length; i += 300) await F.update(r(''), Object.fromEntries(ids.slice(i, i + 300).map(k => ['mail/' + uid + '/' + k, null])));
  } catch {}
  try { await delVal('blocks/' + uid); } catch {}
  try { await delVal('usernames/' + name); } catch {}
  try { await delVal('racks/' + uid); } catch {}
  try { await delVal('limits/' + uid); } catch {}
  try { await delVal('users/' + uid); } catch {}
  await F.deleteUser(auth.currentUser);
}

// ---------- 站內信 ----------
const denied = (c) => Object.assign(new Error(c), { code: c });
const me0 = () => { if (!cur) throw denied('PERMISSION_DENIED'); return cur; };
/** 用帳號名稱查 uid；找不到回傳 null */
export async function lookupUid(name) {
  name = String(name || '').trim().toLowerCase();
  if (!USER_RE.test(name)) return null;
  return await getVal('usernames/' + name);
}
export async function lookupArnUid(name) {
  name = String(name || '').trim().toLowerCase();
  if (!USER_RE.test(name)) return null;
  return await getVal('arnUsernames/' + name);
}
export const isSuspended = async () => { if (!auth.currentUser) return false; try { return (await getVal('suspended/' + auth.currentUser.uid)) === true; } catch { return false; } };
const mailBody = (box, c, o) => ({ box, from: c.uid, fromUser: c.username, fromName: c.name.slice(0, 30), to: o.toUid, toUser: o.toUser, subject: o.subject, body: o.body, at: now(), read: box === 'out', kind: o.kind || 'user' });
/** 寄信：對方收件匣＋自己的寄件備份＋寄信時間，一次寫入（規則會檢查封鎖、停權、限流與對方是否存在） */
export async function sendMail({ toUid, toUser, subject, body, kind = 'user' }) {
  const c = me0(), k = newKey('mail/' + toUid);
  const o = { toUid, toUser, subject: String(subject).slice(0, 80), body: String(body).slice(0, 5000), kind };
  try {
    await F.update(r(''), { ['mail/' + toUid + '/' + k]: mailBody('in', c, o), ['mail/' + c.uid + '/' + k]: mailBody('out', c, o), ['limits/' + c.uid + '/mail']: now() });
  } catch (e) { throw denied(/permission/i.test(e?.code || e?.message || '') ? ((await isSuspended()) ? 'mail/suspended' : 'mail/denied') : (e?.code || 'x')); }
  return k;
}
/** 管理員群發：讀全部會員，每批最多 300 個路徑；自己留一份寄件備份。回傳寄出人數 */
export async function broadcastMail(subject, body) {
  const c = me0(); if (!c.admin) throw denied('PERMISSION_DENIED');
  const us = await getVal('users', 20000), ids = Object.keys(us || {}).filter(u => u !== c.uid);
  const k = newKey('mail/' + c.uid), o = { subject: String(subject).slice(0, 80), body: String(body).slice(0, 5000), kind: 'broadcast' };
  const out = mailBody('out', c, { ...o, toUid: 'all', toUser: '全部會員' });
  for (let i = 0; i < ids.length || i === 0; i += 298) {
    const batch = { ['limits/' + c.uid + '/mail']: now() };
    if (i === 0) batch['mail/' + c.uid + '/' + k] = out;
    for (const id of ids.slice(i, i + 298)) batch['mail/' + id + '/' + k] = mailBody('in', c, { ...o, toUid: id, toUser: '' });
    await F.update(r(''), batch);
    if (!ids.length) break;
  }
  return ids.length;
}
/** 取得自己的全部信件（新到舊） */
export async function listMail() {
  const c = me0(), m = await getVal('mail/' + c.uid);
  return Object.entries(m || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0));
}
export const setRead = (mid) => updVal('mail/' + me0().uid + '/' + mid, { read: true });
export const deleteMail = (mid) => delVal('mail/' + me0().uid + '/' + mid);
export const block = (uid) => setVal('blocks/' + me0().uid + '/' + uid, true);
export const unblock = (uid) => delVal('blocks/' + me0().uid + '/' + uid);
export async function listBlocks() { const b = await getVal('blocks/' + me0().uid); return Object.keys(b || {}); }

// ---------- ARN/SAS 安全配對與隔離的新郵件 ----------
const linkedMailPath = 'linkedMail/mailboxes';
export async function getMailLink() {
  const c = me0();
  return await getVal('mailLinks/byUid/' + c.uid);
}
export async function claimMailLink({ arnUid, code }) {
  const c = me0();
  arnUid = String(arnUid || '').trim(); code = String(code || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(code) || !arnUid || arnUid.length > 128 || arnUid === c.uid) throw denied('PERMISSION_DENIED');
  const stamp = now();
  try {
    await F.update(r(''), {
      ['mailLinks/byUid/' + arnUid]: { peerUid: c.uid, pairCode: code, createdAt: stamp },
      ['mailLinks/byUid/' + c.uid]: { peerUid: arnUid, pairCode: code, createdAt: stamp },
      ['mailLinks/challenges/' + code]: null
    });
  } catch (e) { throw denied(/permission/i.test(e?.code || e?.message || '') ? 'mail/link-denied' : (e?.code || 'x')); }
  return true;
}
export async function unlinkMailLink() {
  const c = me0(), link = await getMailLink();
  if (!link?.peerUid) return false;
  try {
    await F.update(r(''), {
      ['mailLinks/byUid/' + c.uid]: null,
      ['mailLinks/byUid/' + link.peerUid]: null
    });
  } catch (e) { throw denied(/permission/i.test(e?.code || e?.message || '') ? 'mail/link-denied' : (e?.code || 'x')); }
  return true;
}
export async function sendLinkedMail({ toUser, subject, body }) {
  const c = me0();
  toUser = String(toUser || '').trim().toLowerCase();
  if (!USER_RE.test(toUser) || toUser === c.username) throw denied('mail/denied');
  const [siteUid, arnUid] = await Promise.all([lookupUid(toUser), lookupArnUid(toUser)]);
  if (siteUid && arnUid && siteUid !== arnUid) throw denied('mail/ambiguous');
  const toUid = siteUid || arnUid;
  if (!toUid || toUid === c.uid) throw denied('mail/denied');
  const id = newKey(linkedMailPath + '/' + c.uid), at = now();
  const common = {
    fromUid: c.uid, fromEmail: String(c.u.email || ''), toUid, toUser,
    subject: String(subject || '').trim().slice(0, 80),
    body: String(body || '').trim().slice(0, 5000), at, deleted: false
  };
  if (!common.subject || !common.body) throw denied('mail/denied');
  try {
    await F.update(r(''), {
      [linkedMailPath + '/' + c.uid + '/' + id]: { ...common, box: 'out', read: true },
      [linkedMailPath + '/' + toUid + '/' + id]: { ...common, box: 'in', read: false },
      ['limits/' + c.uid + '/mail']: now()
    });
  } catch (e) { throw denied(/permission/i.test(e?.code || e?.message || '') ? ((await isSuspended()) ? 'mail/suspended' : 'mail/denied') : (e?.code || 'x')); }
  return id;
}
export async function listLinkedMail() {
  const c = me0(), link = await getMailLink().catch(() => null);
  const owners = [...new Set([c.uid, link?.peerUid].filter(Boolean))];
  const snapshots = await Promise.all(owners.map(async uid => [uid, await getVal(linkedMailPath + '/' + uid)]));
  return snapshots.flatMap(([mailboxUid, rows]) => Object.entries(rows || {}).map(([id, m]) => ({
    id: 'shared:' + id, mailId: id, mailboxUid, shared: true, box: m.box, from: m.fromUid,
    fromUid: m.fromUid, fromUser: String(m.fromEmail || '').split('@')[0],
    fromName: String(m.fromEmail || '').split('@')[0], to: m.toUid, toUid: m.toUid,
    toUser: m.toUser, subject: m.subject, body: m.body, at: m.at,
    read: m.read, deleted: m.deleted, kind: 'user'
  })));
}
async function assertLinkedMailboxOwner(mailboxUid) {
  const c = me0(), link = await getMailLink().catch(() => null);
  if (mailboxUid !== c.uid && mailboxUid !== link?.peerUid) throw denied('PERMISSION_DENIED');
}
export async function setLinkedMailRead(mailboxUid, id) {
  await assertLinkedMailboxOwner(mailboxUid);
  return updVal(linkedMailPath + '/' + mailboxUid + '/' + id, { read: true });
}
export async function deleteLinkedMail(mailboxUid, id) {
  await assertLinkedMailboxOwner(mailboxUid);
  return updVal(linkedMailPath + '/' + mailboxUid + '/' + id, { deleted: true });
}
export function subscribeLinkedMail(callback) {
  const c = me0(); let offPeer = null;
  const offBox = F.onValue(r(linkedMailPath + '/' + c.uid), callback);
  const offPair = F.onValue(r('mailLinks/byUid/' + c.uid), snap => {
    offPeer?.(); offPeer = null;
    const peer = snap.val()?.peerUid;
    if (peer) offPeer = F.onValue(r(linkedMailPath + '/' + peer), callback);
    callback();
  });
  return () => { offBox(); offPeer?.(); offPair(); };
}

// ---------- 智慧幣與商城 ----------
/** 我的錢包：{ bal 餘額, items 擁有的物品, log 紀錄（發放／扣除＋兌換，新到舊） } */
export async function getWallet(uid) {
  uid = uid || me0().uid;
  const [coin, inv, log, store, rent] = await Promise.all([getVal('coins/' + uid), getVal('inventory/' + uid), getVal('coinlog/' + uid), getVal('store'), getVal('rentlog/' + uid)]);
  const S = store || {};
  const items = Object.entries(inv || {}).map(([id, v]) => ({ id, at: v.at, price: v.price, name: S[id]?.name || id, desc: S[id]?.desc || '', icon: S[id]?.icon || 'spark', img: S[id]?.img || '' })).sort((a, b) => (b.at || 0) - (a.at || 0));
  const L = Object.entries(log || {}).map(([id, v]) => ({ id, ...v }));
  const buys = items.map(i => ({ id: 'buy-' + i.id, delta: -i.price, reason: (i.price ? '兌換「' : '免費領取「') + i.name + '」', by: '', at: i.at, bal: null, buy: true }));
  const rents = Object.entries(rent || {}).map(([id, v]) => ({ id: 'rent-' + id, delta: -v.cost, reason: `租用 ${S[v.item]?.grants === 'rackforge' ? 'RackForge' : (S[v.item]?.name || v.item)} ${v.months} 個月`, by: '', at: v.at, bal: null, rent: true }));
  return { bal: coin?.bal || 0, items, log: [...L, ...buys, ...rents].sort((a, b) => (b.at || 0) - (a.at || 0)) };
}
/** 兌換商品：同一次更新扣餘額＋放入物品（資料庫規則會再檢查一次價格、上架狀態與重複兌換） */
export async function buyItem(itemId) {
  const c = me0(), [it, coin, own] = await Promise.all([getVal('store/' + itemId), getVal('coins/' + c.uid), getVal('inventory/' + c.uid + '/' + itemId)]);
  if (!it || it.active !== true) throw denied('store/inactive');
  if (own) throw denied('store/owned');
  const bal = coin?.bal || 0; if (bal < it.price) throw denied('store/poor');
  await F.update(r(''), { ['coins/' + c.uid]: { bal: bal - it.price, last: itemId }, ['inventory/' + c.uid + '/' + itemId]: { at: now(), price: it.price } });
  invCache = null;
  return bal - it.price;
}
/** 管理員發放（delta>0）或扣除（delta<0）智慧幣；餘額不會低於 0。同一次更新寫入餘額與紀錄，回傳 { bal, delta }（delta 是實際增減） */
export async function adminSetCoins(uid, delta, reason) {
  const c = me0(); if (!c.admin) throw denied('PERMISSION_DENIED');
  const cur0 = await getVal('coins/' + uid), old = cur0?.bal || 0, nb = Math.max(0, old + Math.round(delta)), real = nb - old, k = newKey('coinlog/' + uid);
  await F.update(r(''), { ['coins/' + uid + '/bal']: nb, ['coinlog/' + uid + '/' + k]: { delta: real, reason: String(reason).slice(0, 100), by: c.username, at: now(), bal: nb } });
  return { bal: nb, delta: real };
}
const MONTH = 2592000000;   // 一個月 = 30 天
/** 租用月租方案（如 rackforge_month）months 個月：同一次更新扣款、延長到期日、寫租用紀錄。回傳 { bal, until } */
export async function rentPass(storeId, months) {
  const c = me0(); months = Math.round(months);
  if (!(months >= 1 && months <= 12)) throw denied('PERMISSION_DENIED');
  const [it, coin] = await Promise.all([getVal('store/' + storeId), getVal('coins/' + c.uid)]);
  if (!it || it.active !== true || it.kind !== 'pass' || !it.grants) throw denied('store/inactive');
  const old = await getVal('passes/' + c.uid + '/' + it.grants), cost = it.price * months, bal = coin?.bal || 0;
  if (bal < cost) throw denied('store/poor');
  // 還沒過期：從原到期日往後加；已過期或沒有：從現在起算（比伺服器時間早 1 分鐘，規則允許 2 分鐘內誤差）
  const until = old?.until > Date.now() ? old.until + months * MONTH : Date.now() - 60000 + months * MONTH;
  await F.update(r(''), { ['coins/' + c.uid]: { bal: bal - cost, last: storeId, months }, ['passes/' + c.uid + '/' + it.grants]: { until },
    ['rentlog/' + c.uid + '/' + newKey('rentlog/' + c.uid)]: { at: now(), item: storeId, months, cost, until } });
  return { bal: bal - cost, until };
}
/** 某項授權的狀態：{ permanent 是否永久擁有（商城物品）, until 月租到期毫秒或 null } */
export async function getAccess(grant) {
  const u = auth.currentUser; if (!u) return { permanent: false, until: null };
  const [inv, pass] = await Promise.all([getVal('inventory/' + u.uid + '/' + grant).catch(() => null), getVal('passes/' + u.uid + '/' + grant).catch(() => null)]);
  return { permanent: !!inv, until: pass?.until || null };
}
/** 能不能使用 RackForge：管理員、永久授權（物品 rackforge）、或月租尚未到期 */
export async function canUseRackForge() {
  if (!cur) return false;
  if (cur.admin) return true;
  const a = await getAccess('rackforge');
  return a.permanent || (a.until || 0) > Date.now();
}
let invCache = null;
/**
 * 是否擁有某個商城物品（給其他程式解鎖功能用）。
 * 用法：if (await hasItem('rackforge-pro')) { 開啟進階功能(); }
 * itemId 就是商城商品的代號（後台「商城管理」的商品代號）。未登入或沒買過回傳 false。
 * 整個頁面只讀一次資料庫（結果會暫存），買了新東西後會自動重新讀取。
 */
export async function hasItem(itemId) {
  if (!auth.currentUser) return false;
  invCache = invCache || getVal('inventory/' + auth.currentUser.uid).catch(() => ({}));
  return !!((await invCache) || {})[itemId];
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
