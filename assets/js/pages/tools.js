// 線上工具：工具列表＋內建工具執行畫面（RackForge 在官網框架內運作）
import { boot, $, icon, initReveal, spotlight } from '../ui.js';
import { onUser } from '../fb.js';
import { esc } from '../md.js';
import { art } from '../art.js';

const TOOLS = {
  rackforge: { name: 'RackForge 機架產生器', short: 'RackForge', tag: '3D 列印', art: 'rack', src: 'rackforge/',
    desc: '依照設備尺寸、承重、散熱與走線自動排出模組化伺服器機架，一鍵下載 STL 列印檔與組裝說明。登入 RMS 帳號可把設計存到雲端。' }
};

boot();
const qs = new URLSearchParams(location.search), t = qs.get('t'), T = TOOLS[t];

if (!T) {
  $('#toolList').innerHTML = Object.entries(TOOLS).map(([k, v]) => `<article class="tile wide rv">
      <div class="tag">${esc(v.tag)}・免費</div><h3>${esc(v.name)}</h3><p>${esc(v.desc)}</p>
      <div class="row"><a class="btn glow" href="tools.html?t=${k}">開啟工具</a><a class="lnk" href="products.html?id=p5">了解更多 ${icon('chevron-right')}</a></div>
      <div class="art">${art(v.art)}</div></article>`).join('')
    + `<article class="tile rv" style="min-height:280px;justify-content:center"><div class="tag">即將推出</div><h3 style="font-size:28px">更多工具開發中</h3><p>有想要的工具嗎？歡迎<a href="contact.html">留言告訴我們</a>。</p></article>`;
  initReveal($('#toolList')); spotlight($('#toolList'));
} else {
  document.title = T.name + '｜RMS智慧科技';
  document.body.classList.add('tool-mode');
  $('#hub').hidden = true; $('#tool').hidden = false;
  $('#tname').textContent = T.name;
  const fr = $('#tframe');
  fr.title = T.name;
  const p = new URLSearchParams({ embed: '1' }); if (qs.get('rid')) p.set('rid', qs.get('rid'));
  fr.src = T.src + '?' + p + location.hash;
  // 工具載入完成（RackForge 幾何引擎就緒）才拿掉載入畫面
  const poll = setInterval(() => { try { if (fr.contentWindow.__booted) { clearInterval(poll); $('#tload').classList.add('done'); } } catch {} }, 300);
  setTimeout(() => $('#tload').classList.add('done'), 30000);

  // 全螢幕（iPhone Safari 不支援就不顯示）
  const tool = $('#tool');
  if (tool.requestFullscreen) {
    $('#tfull').hidden = false;
    $('#tfull').onclick = () => document.fullscreenElement ? document.exitFullscreen() : tool.requestFullscreen().catch(() => {});
    document.addEventListener('fullscreenchange', () => { $('#tfull use').setAttribute('href', '#i-' + (document.fullscreenElement ? 'x' : 'maximize')); });
  }

  // 帳號存檔按鈕：實際存檔由工具內的橋接程式執行，這裡只負責顯示與觸發
  let me = null, st = { rec: null };
  const save = (ow) => { try { fr.contentWindow.__rmsSave(ow); } catch { } };
  const render = () => {
    const a = $('#tact');
    if (!me) { a.innerHTML = `<a class="btn pri sm" href="login.html?next=${encodeURIComponent('tools.html?t=' + t)}">${icon('user')}<span class="lbl">登入後可存到雲端</span><span class="sr">登入</span></a>`; $('#tstate').textContent = ''; return; }
    $('#tstate').textContent = st.rec ? `雲端設計：${st.rec.name}` : '';
    a.innerHTML = st.rec
      ? `<button class="btn glow sm" id="tsv" title="更新雲端設計">${icon('cloud')}<span class="lbl">更新</span></button><button class="btn ghost sm" id="tsa">${icon('plus')}<span class="lbl">另存</span></button>`
      : `<button class="btn glow sm" id="tsv">${icon('cloud')}<span class="lbl">存到 RMS 帳號</span></button>`;
    $('#tsv').onclick = () => save(!!st.rec);
    if ($('#tsa')) $('#tsa').onclick = () => save(false);
    $('#tsv').setAttribute('aria-label', st.rec ? '更新雲端設計' : '存到 RMS 帳號');
  };
  window.__rmsToolState = (s) => { st = s || { rec: null }; render(); };
  onUser(u => { me = u; render(); });
}
