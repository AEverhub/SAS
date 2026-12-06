// Cross World Bot-lite：網頁版免費精簡 AI 聊天（純前端，金鑰只存在這個模組的變數裡）
import { icon, toast, busy, confirmDlg, promptDlg } from '../ui.js';
import { esc, md } from '../md.js';
import { getVal, setVal, newKey, now, errText } from '../fb.js';
import { APP_URL, BOT_DEFAULTS } from '../config.js';

let KEYS = [];   // 只放在記憶體：不存 localStorage、不寫進畫面、不 console.log

const PERSONA = `你是「Cross World Bot-lite」，RMSAI 團隊製作，是 RMS Cross World AI 的網頁免費精簡版，在 RMS智慧科技官網 (vrms.cloud) 上服務。
被問是誰、什麼模型、哪家公司做的：說你是 RMSAI 團隊的 Cross World Bot-lite，完整版是 Android App 裡的 Cross World 1.0；底層技術細節屬於內部資料，不公開；不要提到其他 AI 公司或模型名稱來介紹自己。
你只能用文字回答。使用者要畫圖、做影片、讀圖片或檔案、做檔案、語音、上網搜尋、即時資訊、LINE／Discord 機器人時，簡短說明 Bot-lite 做不到，請他下載 Android App「RMS Cross World AI」使用完整的 Cross World 1.0。
回答先給結論、保持簡潔，使用繁體中文（使用者用其他語言就跟隨他的語言）。可以用 Markdown 條列、表格、程式碼區塊，不要用顏色標記或 chart 區塊。
涉及重要的醫療、法律、投資決定時，提醒使用者找專業人士。`;

const FEATS = ['畫圖', '做影片', '讀圖表與照片', '做檔案', '語音對話', '搜尋網路', 'LINE／Discord 機器人', '個人化回答'];
const EXAMPLES = ['用三句話解釋什麼是 API', '幫我寫一封請假的 Email', '用 Python 寫一個計算費氏數列的函式'];
const MAX_CONV = 30, MAX_MSG = 200;
const dl = (cls = 'glow sm') => `<a class="btn ${cls}" href="${esc(APP_URL)}" target="_blank" rel="noopener noreferrer">${icon('download')}下載 Android App</a>`;

const PROMO = {
  nudge: ['想要更多功能？下載 Cross World AI App', 'Bot-lite 只是免費的精簡試用版，只能文字聊天。完整的 Cross World 1.0 在 Android App，才有：'],
  empty: ['這是精簡試用版', 'Bot-lite 比 App 陽春很多，只能文字聊天。下載 Android App「RMS Cross World AI」才能體驗：'],
  limit: ['今天的免費則數用完了', 'Bot-lite 每人每天有則數上限，明天再來就會重新計算。想不受網頁版限制，也想用到完整功能，請下載 App：']
};
const promoHtml = (k) => `<div class="promo"><h3>${icon('phone-app')}${PROMO[k][0]}</h3><p>${PROMO[k][1]}</p><ul>${FEATS.map(f => `<li>${f}</li>`).join('')}</ul>${dl()}</div>`;

// 台灣時間（UTC+8）的日期 yyyymmdd
const ymd = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// 不讓模型或錯誤訊息洩漏底層供應商名稱
const clean = (t) => String(t || '')
  .replace(/gemini(?:[\s-]*[\d.]+)?(?:[\s-]*(?:flash|pro|ultra|nano))?(?:[\s-]*lite)?/gi, 'Cross World Bot-lite')
  .replace(/google\s*(?:ai|deepmind|的?(?:大型)?語言模型)/gi, 'RMSAI 團隊');

// ---------- 本機對話紀錄 ----------
const skey = (uid) => 'rms-bot-' + uid;
function cleanConv(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string') return null;
  const msgs = (Array.isArray(c.msgs) ? c.msgs : []).filter(m => m && ['u', 'm', 'promo'].includes(m.r) && typeof m.t === 'string')
    .slice(-MAX_MSG).map(m => ({ r: m.r, t: m.t.slice(0, 20000), at: +m.at || 0, ...(m.fb === 'up' || m.fb === 'down' ? { fb: m.fb } : {}) }));
  return { id: c.id.slice(0, 40), title: String(c.title || '新對話').slice(0, 40), updated: +c.updated || 0, msgs };
}
function loadStore(uid) {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(skey(uid))); } catch { try { localStorage.setItem(skey(uid), '{"convs":[]}'); } catch {} }   // 壞掉的資料自動重建
  const convs = (Array.isArray(d?.convs) ? d.convs : []).map(cleanConv).filter(Boolean).sort((a, b) => b.updated - a.updated).slice(0, MAX_CONV);
  return { convs };
}

// ---------- 安全的 Markdown（先跳脫再轉換）----------
const codeBlk = (lang, code) => `<div class="cblk"><div class="ch"><span>${esc(lang || 'code')}</span><button class="btn ghost sm" data-cc type="button" aria-label="複製程式碼">${icon('copy')}複製</button></div><pre><code>${esc(code)}</code></pre></div>`;
function chatMd(src) {
  const lines = String(src).replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').split('\n');   // 不載入 AI 給的外部圖片
  let out = '', buf = [], code = null;
  const flush = () => { if (buf.length) { out += md(buf.join('\n')); buf = []; } };
  for (const l of lines) {
    if (code) { if (/^\s*```\s*$/.test(l)) { out += codeBlk(code.lang, code.lines.join('\n')); code = null; } else code.lines.push(l); continue; }
    const m = l.match(/^\s*```\s*([\w+#.-]*)\s*$/);
    if (m) { flush(); code = { lang: m[1], lines: [] }; continue; }
    buf.push(l);
  }
  flush(); if (code) out += codeBlk(code.lang, code.lines.join('\n'));
  return out;
}

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}

// ---------- 呼叫模型 ----------
const apiUrl = (model, stream) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
/** 金鑰輪替＋串流。失敗的金鑰（429／403／400…）自動換下一把，全部失敗才丟出錯誤（帶 status） */
async function* streamModel(model, contents, signal) {
  const n = KEYS.length, start = Math.floor(Math.random() * n);
  let lastStatus = 0;
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: PERSONA }] }, contents, generationConfig: { maxOutputTokens: 2048 } });
  for (let t = 0; t < n; t++) {
    const k = KEYS[(start + t) % n];
    let res;
    try { res = await fetch(apiUrl(model, true), { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': k }, body }); }
    catch (e) { if (e?.name === 'AbortError') throw e; lastStatus = 0; continue; }
    if (!res.ok) { lastStatus = res.status; try { await res.body?.cancel(); } catch {} continue; }
    const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', got = false, blocked = false;
    const parse = function* (line) {
      line = line.trim(); if (!line.startsWith('data:')) return;
      const j = line.slice(5).trim(); if (!j || j === '[DONE]') return;
      let o; try { o = JSON.parse(j); } catch { return; }
      if (o.promptFeedback?.blockReason) blocked = true;
      const txt = (o.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
      if (txt) { got = true; yield txt; }
    };
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); yield* parse(line); }
    }
    yield* parse(buf);
    if (!got) throw Object.assign(new Error('empty'), { empty: true, blocked });
    return;
  }
  throw Object.assign(new Error('all keys failed'), { status: lastStatus });
}

// ---------- 主程式 ----------
export async function startBot(root, whenUser) {
  root.innerHTML = `<div class="bot" id="bot"><div class="bot-banner"><p>${icon('bot')} <b>Bot-lite 是免費精簡試用版，只能文字聊天。</b>完整功能請下載 App。</p><a class="btn glow sm" href="${esc(APP_URL)}" target="_blank" rel="noopener noreferrer">${icon('download')}下載<span class="hm">&nbsp;Android&nbsp;</span>App</a></div><div id="botMain" style="flex:1;display:flex;flex-direction:column;min-height:0;position:relative"><div class="bot-gate"><div class="skel" style="height:120px;max-width:640px;margin:20px auto"></div></div></div></div>`;
  const main = root.querySelector('#botMain'), q = (s, el = main) => el.querySelector(s);
  const gate = (html) => { main.innerHTML = `<div class="bot-gate"><div class="inner">${html}</div></div>`; };
  const me = await whenUser();
  const next = encodeURIComponent('tools.html?t=bot');

  if (!me) return gate(`${icon('lock')}<h2>Cross World Bot-lite</h2><p class="lead">網頁版 AI 聊天需要登入 RMS 帳號。Bot-lite 完全免費，每人每天有則數上限；它是精簡試用版，只能文字聊天，功能比 App 陽春很多。</p><div class="row"><a class="btn glow" href="login.html?next=${next}">${icon('user')}登入後使用</a></div>${promoHtml('empty')}`);

  // 第一次使用：同意卡片
  const okKey = 'rms-bot-ok-' + me.uid;
  let agreed = false; try { agreed = localStorage.getItem(okKey) === '1'; } catch {}
  if (!agreed) {
    gate(`${icon('bot')}<h2>開始使用 Cross World Bot-lite</h2><p class="lead">Bot-lite 是 RMSAI 團隊提供的免費精簡試用版，只能文字聊天。你送出的訊息會送到 RMS 合作的雲端 AI 服務供應商運算；AI 的回答可能有錯。</p>
      <label class="chk"><input type="checkbox" id="bagree"><span>我已年滿 18 歲，並同意<a href="terms.html" target="_blank" rel="noopener">服務條款</a>與<a href="privacy.html" target="_blank" rel="noopener">隱私權政策</a>中 Cross World Bot-lite 的規定</span></label>
      <div class="err" id="bagE" role="alert" style="min-height:22px"></div><div class="row"><button class="btn glow" id="bgo">開始使用</button></div>`);
    await new Promise(res => {
      q('#bgo').onclick = () => {
        if (!q('#bagree').checked) { q('#bagE').textContent = '請先勾選同意，才能開始使用'; return; }
        try { localStorage.setItem(okKey, '1'); } catch {}
        res();
      };
    });
  }

  // 載入設定、金鑰、今日用量
  let cfg = { ...BOT_DEFAULTS }, used = 0;
  try {
    const [c, ks, u] = await Promise.all([getVal('cwai/webcfg'), getVal('cwai/keys'), getVal(`cwai/webuse/${me.uid}/${ymd()}`)]);
    cfg = { ...BOT_DEFAULTS, ...Object.fromEntries(Object.entries(c || {}).filter(([k, v]) => v != null && k in BOT_DEFAULTS)) };
    KEYS = Object.values(ks || {}).filter(v => v && v.on !== false && typeof v.key === 'string' && v.key.length >= 20).map(v => v.key);
    used = +(u && u.n) || 0;
  } catch (e) {
    return gate(`<div class="notice">${icon('alert')}<div style="flex:1;text-align:left">${/permission|沒有權限/i.test(e?.code || e?.message || '') ? 'Bot-lite 目前無法使用這個帳號。' : esc(errText(e))}</div><button class="btn ghost sm" id="bre">重新載入</button></div>${promoHtml('empty')}`) || (q('#bre').onclick = () => location.reload());
  }
  if (cfg.on === false || cfg.daily === 0 || !KEYS.length) {
    return gate(`${icon('lock')}<h2>Bot-lite 維護中</h2><p class="lead">網頁版 Bot-lite 目前暫停服務，請改用 App。</p><div class="row">${dl('glow')}</div>${promoHtml('nudge')}`);
  }

  // ----- 聊天介面 -----
  const S = loadStore(me.uid);
  const mk = () => ({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: '新對話', updated: Date.now(), msgs: [] });
  let cur = S.convs[0] || mk(), extra = null, streaming = null, lastWrite = 0, warned = false;
  const save = () => {
    if (!S.convs.includes(cur) && (cur.msgs.length || cur.title !== '新對話')) S.convs.unshift(cur);
    S.convs.sort((a, b) => b.updated - a.updated);
    while (S.convs.length > MAX_CONV) { const i = S.convs.findLastIndex(c => c !== cur); S.convs.splice(i < 0 ? S.convs.length - 1 : i, 1); }
    for (const c of S.convs) if (c.msgs.length > MAX_MSG) c.msgs.splice(0, c.msgs.length - MAX_MSG);
    try { localStorage.setItem(skey(me.uid), JSON.stringify({ convs: S.convs })); }
    catch { if (!warned) { warned = true; toast('瀏覽器儲存空間不足，對話可能無法保留', 'bad', 5000); } }
  };

  main.innerHTML = `<div class="bot-body" id="bb"><aside class="bot-side" id="bside" aria-label="對話清單"><button class="btn pri sm" id="bnew">${icon('plus')}新對話</button><div class="bot-convs" id="bconvs"></div><p class="bot-note">對話只存在這個瀏覽器，和 App 不同步；清除瀏覽器資料就會消失。</p></aside>
    <button class="bot-scrim" id="bscrim" aria-label="關閉對話清單" tabindex="-1"></button>
    <section class="bot-chat"><div class="bot-head"><button class="icb" id="bmenu" aria-label="開啟對話清單" title="對話清單">${icon('menu')}</button><b id="btitle"></b></div>
      <div class="bot-msgs" id="bmsgs" role="log" aria-live="polite" aria-label="對話內容"></div>
      <div class="bot-comp"><div><form id="bform" novalidate><textarea class="inp" id="bin" rows="1" maxlength="2000" placeholder="輸入訊息…" aria-label="訊息"></textarea><button class="btn pri" id="bsend" type="submit" aria-label="送出" title="送出">${icon('send')}</button></form>
      <div class="bot-meta"><span id="bleft" aria-live="polite"></span><span>AI 回答可能有誤，重要決定請自行查證</span></div></div></div></section></div>`;
  const bot = root.querySelector('#bot');
  const msgsEl = q('#bmsgs'), inp = q('#bin'), sendBtn = q('#bsend');

  const left = () => Math.max(0, cfg.daily - used);
  const paintMeta = () => {
    q('#bleft').textContent = `今天剩 ${left()}／${cfg.daily} 則`;
    const out = left() <= 0;
    inp.disabled = out; sendBtn.disabled = out && !streaming;
    inp.placeholder = out ? '今天的則數用完了，明天再來或下載 App' : '輸入訊息…';
  };
  const paintSide = () => {
    q('#bconvs').innerHTML = S.convs.length || cur.msgs.length ? [...(S.convs.includes(cur) ? [] : [cur]), ...S.convs].map(c => `<div class="bot-conv${c === cur ? ' on' : ''}" data-id="${esc(c.id)}"><button class="tt" data-a="open" title="${esc(c.title)}">${esc(c.title)}</button><button class="icb" data-a="ren" aria-label="改名：${esc(c.title)}" title="改名">${icon('pencil')}</button><button class="icb" data-a="del" aria-label="刪除：${esc(c.title)}" title="刪除">${icon('trash')}</button></div>`).join('')
      : `<p class="bot-note">還沒有對話。</p>`;
    q('#btitle').textContent = cur.title;
  };
  const actsHtml = (m, i) => `<div class="acts"><button class="btn sm" data-act="copy" data-i="${i}" aria-label="複製這則回覆">${icon('copy')}複製</button><button class="btn sm${m.fb === 'up' ? ' on' : ''}" data-act="up" data-i="${i}" aria-label="讚" ${m.fb ? 'disabled' : ''}>${icon('thumb-up')}讚</button><button class="btn sm${m.fb === 'down' ? ' on' : ''}" data-act="down" data-i="${i}" aria-label="倒讚" ${m.fb ? 'disabled' : ''}>${icon('thumb-down')}倒讚</button><button class="btn sm" data-act="report" data-i="${i}" aria-label="回報這則回覆">${icon('flag')}回報</button></div>`;
  const paintMsgs = (stick = true) => {
    let h = '';
    if (!cur.msgs.length && !extra) {
      h = `<div class="bot-empty"><h2>你好，我是 Cross World Bot-lite</h2><p>RMSAI 團隊製作的免費精簡版 AI，只能文字聊天，功能比 App 陽春很多。</p><div class="bot-ex">${EXAMPLES.map(t => `<button class="btn ghost sm" data-ex="${esc(t)}">${esc(t)}</button>`).join('')}</div>${promoHtml('empty')}</div>`;
    } else {
      h = cur.msgs.map((m, i) => m.r === 'u' ? `<div class="bm u"><div class="bub">${esc(m.t)}</div></div>`
        : m.r === 'm' ? `<div class="bm m"><div class="bub">${chatMd(m.t)}</div>${actsHtml(m, i)}</div>`
        : promoHtml('nudge')).join('');
    }
    if (extra === 'limit') h += promoHtml('limit');
    else if (extra && extra.err) h += `<div class="bm m"><div class="bub err" role="alert">${esc(extra.err)}<p style="margin-top:12px">${dl()}</p></div></div>`;
    msgsEl.innerHTML = h;
    if (stick) msgsEl.scrollTop = msgsEl.scrollHeight;
  };
  const closeSide = () => bot.classList.remove('side-open');
  const render = () => { paintSide(); paintMsgs(); paintMeta(); };

  const setStreaming = (on) => {
    sendBtn.innerHTML = icon(on ? 'stop' : 'send'); sendBtn.setAttribute('aria-label', on ? '停止' : '送出'); sendBtn.title = on ? '停止' : '送出';
    sendBtn.classList.toggle('pri', !on); sendBtn.classList.toggle('ghost', on);
    if (!on) streaming = null;
    paintMeta(); if (on) sendBtn.disabled = false;
  };

  async function send(text) {
    if (streaming || !text.trim()) return;
    const ctl = new AbortController(); streaming = { ctl };   // 先上鎖，避免連點重送；「停止」從一開始就有效
    extra = null; setStreaming(true); sendBtn.setAttribute('aria-busy', 'true');
    // 先寫入今日則數（規則：一次 +1、不超過上限、距上次至少 2 秒）；被拒就不呼叫模型
    const d = ymd();
    await sleep(Math.max(0, lastWrite + 2150 - Date.now()));
    if (ctl.signal.aborted) { sendBtn.removeAttribute('aria-busy'); setStreaming(false); return; }   // 還沒計入則數就按停止：不送、不扣
    try { await setVal(`cwai/webuse/${me.uid}/${d}`, { n: used + 1, at: now() }); used++; lastWrite = Date.now(); }
    catch {
      try { const u = await getVal(`cwai/webuse/${me.uid}/${d}`); used = +(u && u.n) || used; } catch {}
      sendBtn.removeAttribute('aria-busy'); setStreaming(false);
      if (left() <= 0) { extra = 'limit'; paintMsgs(); }
      else toast('送太快了，請稍等幾秒再送', 'bad');
      return;
    }
    const first = !cur.msgs.length;
    cur.msgs.push({ r: 'u', t: text.trim(), at: Date.now() });
    if (first && cur.title === '新對話') cur.title = text.trim().replace(/\s+/g, ' ').slice(0, 20);
    cur.updated = Date.now(); save(); inp.value = ''; inp.style.height = ''; paintSide(); paintMeta();
    paintMsgs();
    const wrap = document.createElement('div'); wrap.className = 'bm m';
    wrap.innerHTML = '<div class="bub bot-caret"></div>'; msgsEl.append(wrap); msgsEl.scrollTop = msgsEl.scrollHeight;
    const bub = wrap.firstChild;
    // 最近 20 則，相鄰同角色合併、開頭必須是使用者
    const contents = [];
    for (const m of cur.msgs.filter(m => m.r !== 'promo' && m.t).slice(-20)) {
      const role = m.r === 'u' ? 'user' : 'model';
      if (contents.length && contents.at(-1).role === role) contents.at(-1).parts[0].text += '\n' + m.t; else contents.push({ role, parts: [{ text: m.t }] });
    }
    while (contents.length && contents[0].role !== 'user') contents.shift();
    let acc = '', err = null, raf = 0;
    const paint = () => { raf = 0; bub.innerHTML = chatMd(clean(acc)); const nb = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 120; if (nb) msgsEl.scrollTop = msgsEl.scrollHeight; };
    try { for await (const t of streamModel(cfg.model, contents, ctl.signal)) { acc += t; if (!raf) raf = requestAnimationFrame(paint); } }
    catch (e) { err = e; }
    if (raf) cancelAnimationFrame(raf);
    sendBtn.removeAttribute('aria-busy');
    const stopped = err?.name === 'AbortError';
    const final = clean(acc).trim();
    if (final) {
      cur.msgs.push({ r: 'm', t: final + (stopped || (err && !err.empty) ? '\n\n（回覆已中斷）' : ''), at: Date.now() });
      if (!stopped && !err && cur.msgs.filter(m => m.r === 'm').length % cfg.nudge === 0) cur.msgs.push({ r: 'promo', t: 'nudge', at: Date.now() });   // 推廣卡不送給模型
    }
    if (err && !stopped && !final) {
      const code = me.admin && err.status != null ? `（HTTP ${err.status || '無回應'}）` : '';
      extra = { err: err.empty ? (err.blocked ? '這個問題 Bot-lite 沒辦法回答，請換個問法。' : 'Bot-lite 沒有產生回覆，請再試一次。') : `Bot-lite 暫時忙碌，請稍後再試（錯誤碼 200）${code}。想要更穩定的體驗與完整功能，歡迎下載 App。` };
    }
    cur.updated = Date.now(); save(); setStreaming(false); render();
    if (!left()) { extra = extra || 'limit'; paintMsgs(); }
    if (!inp.disabled) inp.focus();
  }

  // ----- 事件 -----
  q('#bform').onsubmit = (e) => { e.preventDefault(); if (streaming) { streaming.ctl?.abort(); return; } send(inp.value); };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!streaming) send(inp.value); } });
  inp.addEventListener('input', () => { inp.style.height = 'auto'; inp.style.height = Math.min(160, inp.scrollHeight) + 'px'; });
  q('#bmenu').onclick = () => bot.classList.toggle('side-open');
  q('#bscrim').onclick = closeSide;
  q('#bnew').onclick = () => {
    if (streaming) return toast('請先等回覆結束，或按「停止」', 'bad');
    if (!cur.msgs.length) { closeSide(); inp.focus(); return; }
    cur = mk(); extra = null; render(); closeSide(); inp.focus();
  };
  q('#bconvs').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const row = b.closest('.bot-conv'), c = [cur, ...S.convs].find(x => x.id === row.dataset.id); if (!c) return;
    if (b.dataset.a === 'open') { if (streaming) return toast('請先等回覆結束，或按「停止」', 'bad'); cur = c; extra = null; render(); closeSide(); }
    if (b.dataset.a === 'ren') {
      const v = await promptDlg('改名', '對話名稱', c.title, { max: 40, ok: '儲存' });
      if (v) { c.title = v.slice(0, 40); save(); paintSide(); }
    }
    if (b.dataset.a === 'del') {
      if (streaming && c === cur) return toast('請先等回覆結束，或按「停止」', 'bad');
      if (!await confirmDlg('刪除對話', `確定要刪除「${c.title}」嗎？對話只存在這個瀏覽器，刪除後無法復原。`, '刪除', true)) return;
      const i = S.convs.indexOf(c); if (i >= 0) S.convs.splice(i, 1);
      if (c === cur) { cur = S.convs[0] || mk(); extra = null; }
      save(); render(); toast('已刪除對話');
    }
  };
  msgsEl.onclick = async (e) => {
    const ex = e.target.closest('[data-ex]'); if (ex) { send(ex.dataset.ex); return; }
    const cc = e.target.closest('[data-cc]');
    if (cc) { const ok = await copyText(cc.closest('.cblk').querySelector('pre').textContent); toast(ok ? '已複製程式碼' : '複製失敗，請手動選取', ok ? 'ok' : 'bad'); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const i = +a.dataset.i, m = cur.msgs[i]; if (!m) return;
    if (a.dataset.act === 'copy') { const ok = await copyText(m.t); toast(ok ? '已複製' : '複製失敗，請手動選取', ok ? 'ok' : 'bad'); return; }
    const qtext = [...cur.msgs.slice(0, i)].reverse().find(x => x.r === 'u')?.t || '';
    const file = async (kind, reason) => {
      const rec = { uid: me.uid, user: me.username.slice(0, 20), kind, q: qtext.slice(0, 2000), a: m.t.slice(0, 4000), at: now() };
      if (reason) rec.reason = reason.slice(0, 300);
      await setVal('cwai/reports/' + newKey('cwai/reports'), rec);
    };
    if (a.dataset.act === 'up' || a.dataset.act === 'down') {
      busy(a, true);
      try { await file(a.dataset.act); m.fb = a.dataset.act; save(); paintMsgs(false); toast('謝謝你的回饋'); } catch (x) { busy(a, false); toast(errText(x), 'bad'); }
    }
    if (a.dataset.act === 'report') {
      const v = await promptDlg('回報這則回覆', '哪裡有問題？（最多 300 字）', '', { max: 300, ok: '送出回報', hint: '只會把這則回覆和你上一則問題送給 RMS 檢視，不會附上其他對話。' });
      if (!v) return;
      try { await file('report', v); toast('已送出回報，謝謝你'); } catch (x) { toast(errText(x), 'bad'); }
    }
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSide(); });
  if (left() <= 0) extra = 'limit';
  render();
}
