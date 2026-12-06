// 線上工具：工具列表＋內建工具執行畫面（RackForge 在官網框架內運作）
import { boot, $, icon, initReveal, spotlight } from '../ui.js';
import { whenUser, errText } from '../fb.js';
import { loadLicense, renderLicense, fmtD, daysLeft } from '../license.js';
import { esc } from '../md.js';
import { art } from '../art.js';

const TOOLS = {
  rackforge: { name: 'RackForge 機架產生器', short: 'RackForge', tag: '付費工具', art: 'rack', src: 'rackforge/', pid: 'p5',
    desc: '依照設備尺寸、承重、散熱與走線自動排出模組化伺服器機架，一鍵下載 STL 列印檔與組裝說明。登入 RMS 帳號並取得授權後使用，可把設計存到雲端。' },
  bot: { name: 'Cross World Bot-lite', short: 'Bot-lite', tag: '免費試用', art: 'ai', pid: 'p6', bot: true,
    desc: 'RMS Cross World AI 的網頁免費精簡版，只能文字聊天、功能比 App 陽春。完整的 Cross World 1.0（畫圖、做影片、讀圖表與照片、做檔案、語音、搜尋網路…）請下載 Android App。' }
};

boot();
const qs = new URLSearchParams(location.search), t = qs.get('t'), T = TOOLS[t];

if (!T) {
  $('#toolList').innerHTML = Object.entries(TOOLS).map(([k, v]) => `<article class="tile wide rv">
      <div class="tag">${esc(v.tag)}</div><h3>${esc(v.name)}</h3><p>${esc(v.desc)}</p>
      <div class="row"><a class="btn glow" href="tools.html?t=${k}">開啟工具</a><a class="lnk" href="products.html?id=${v.pid}">了解更多 ${icon('chevron-right')}</a></div>
      <div class="art">${art(v.art)}</div></article>`).join('')
    + `<article class="tile rv" style="min-height:280px;justify-content:center"><div class="tag">即將推出</div><h3 style="font-size:28px">更多工具開發中</h3><p>有想要的工具嗎？歡迎<a href="contact.html">留言告訴我們</a>。</p></article>`;
  initReveal($('#toolList')); spotlight($('#toolList'));
} else if (T.bot) {
  document.title = T.name + '｜RMS智慧科技';
  document.body.classList.add('tool-mode');
  $('#hub').hidden = true; $('#tool').hidden = false;
  $('#tname').textContent = T.name;
  $('.tname use').setAttribute('href', '#i-bot');
  $('#tload').remove(); $('#gate').remove();
  const { startBot } = await import('./bot.js');
  startBot($('.toolframe'), whenUser);
} else {
  document.title = T.name + '｜RMS智慧科技';
  document.body.classList.add('tool-mode');
  $('#hub').hidden = true; $('#tool').hidden = false;
  $('#tname').textContent = T.name;
  const gate = $('#gate'), tload = $('#tload');
  let me = null, st = { rec: null }, lic = null, fr = null, started = false, isAdmin = false;
  const back = `login.html?next=${encodeURIComponent('tools.html?t=' + t)}`;
  const show = (html) => { gate.innerHTML = `<div class="inner">${html}</div>`; gate.hidden = false; tload.classList.add('done'); };
  const intro = `<h2>${esc(T.name)}</h2><p class="lead">${esc(T.desc)}</p>`;

  // 鎖定畫面：未登入時完全不載入工具（連 iframe 都不建立）
  const lockGuest = () => show(`<div class="locked">${icon('lock')}${intro}<p class="lead" style="margin-inline:auto">RackForge 需要授權才能使用：以智慧幣兌換永久授權（1999）或月租（250／月）。企業另需企業授權。</p><a class="btn glow" href="${back}">${icon('user')}登入後取得授權</a></div>`);
  const panel = () => {
    show(`<h2>取得 RackForge 授權</h2><p class="lead">你的目前餘額：<b id="gbal">${lic.bal}</b> 智慧幣。選一種方式取得授權，成功後會直接開啟工具。</p><div id="lic"></div>${started ? `<p style="margin-top:18px"><button class="btn ghost" id="gback">${icon('chevron-left')}返回工具</button></p>` : ''}`);
    renderLicense($('#lic'), lic, (s) => { lic = s; gate.hidden = true; startTool(); });
    if ($('#gback')) $('#gback').onclick = () => { gate.hidden = true; };
  };
  const hasLic = () => isAdmin || lic.access.permanent || (lic.access.until || 0) > Date.now();

  function startTool() {
    gate.hidden = true;
    if (!started) {
      started = true;
      fr = document.createElement('iframe'); fr.id = 'tframe'; fr.title = T.name; fr.setAttribute('allow', 'fullscreen; clipboard-write; web-share');
      const p = new URLSearchParams({ embed: '1' }); if (qs.get('rid')) p.set('rid', qs.get('rid'));
      fr.src = T.src + '?' + p + location.hash; $('.toolframe').prepend(fr);
      tload.classList.remove('done');
      // 工具載入完成（RackForge 幾何引擎就緒）才拿掉載入畫面
      const poll = setInterval(() => { try { if (fr.contentWindow.__booted) { clearInterval(poll); tload.classList.add('done'); } } catch {} }, 300);
      setTimeout(() => tload.classList.add('done'), 30000);
    }
    render();
  }

  // 全螢幕（iPhone Safari 不支援就不顯示）
  const tool = $('#tool');
  if (tool.requestFullscreen) {
    $('#tfull').hidden = false;
    $('#tfull').onclick = () => document.fullscreenElement ? document.exitFullscreen() : tool.requestFullscreen().catch(() => {});
    document.addEventListener('fullscreenchange', () => { $('#tfull use').setAttribute('href', '#i-' + (document.fullscreenElement ? 'x' : 'maximize')); });
  }

  // 工具列：授權狀態＋帳號存檔按鈕（實際存檔由工具內的橋接程式執行）
  const save = (ow) => { try { fr.contentWindow.__rmsSave(ow); } catch { } };
  const render = () => {
    const a = $('#tact'), tl = $('#tlic');
    if (!started) { a.innerHTML = ''; tl.textContent = ''; return; }
    let renew = false;
    if (isAdmin) { tl.textContent = '管理員（不受授權限制）'; tl.className = 'tlic'; }
    else if (lic.access.permanent) { tl.textContent = '永久授權'; tl.className = 'tlic'; }
    else { const n = daysLeft(lic.access.until); tl.textContent = n > 0 ? `月租到期 ${fmtD(lic.access.until)}（剩 ${n} 天）` : `月租已到期（${fmtD(lic.access.until)}）`; renew = n <= 3; tl.className = 'tlic' + (renew ? ' warn' : ''); }
    $('#tstate').textContent = st.rec ? `雲端設計：${st.rec.name}` : '';
    a.innerHTML = (renew ? `<button class="btn ghost sm" id="trenew">${icon('coin')}<span>續租</span></button>` : '') + (st.rec
      ? `<button class="btn glow sm" id="tsv" title="更新雲端設計">${icon('cloud')}<span class="lbl">更新</span></button><button class="btn ghost sm" id="tsa">${icon('plus')}<span class="lbl">另存</span></button>`
      : `<button class="btn glow sm" id="tsv">${icon('cloud')}<span class="lbl">存到 RMS 帳號</span></button>`);
    $('#tsv').onclick = () => save(!!st.rec);
    if ($('#tsa')) $('#tsa').onclick = () => save(false);
    if ($('#trenew')) $('#trenew').onclick = panel;
    $('#tsv').setAttribute('aria-label', st.rec ? '更新雲端設計' : '存到 RMS 帳號');
  };
  window.__rmsToolState = (s) => { st = s || { rec: null }; render(); };

  (async () => {
    me = await whenUser();
    if (!me) return lockGuest();
    isAdmin = !!me.admin;
    try { if (!isAdmin) lic = await loadLicense(me.uid); } catch (e) { return show(`<div class="notice">${icon('alert')}<div style="flex:1">${esc(errText(e))}</div><button class="btn ghost sm" onclick="location.reload()">重新載入</button></div>`); }
    if (hasLic()) startTool(); else panel();
  })();
}
