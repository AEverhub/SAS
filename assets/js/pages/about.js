import { boot, $, RM } from '../ui.js';
import { md, esc } from '../md.js';
import { LogoPlayer } from '../brand/player.js';

// 品牌動畫：捲到畫面內自動靜音播放一次，停在最後畫面；右下角只有聲音開關（按下從頭有聲播放）
const box = $('#bplayer'), bs = $('#bpSound');
const pl = new LogoPlayer($('#bpCv'), { maxDpr: 2, hold: true, onState: (st) => {
  box.dataset.state = st.ended ? 'ended' : st.playing ? 'playing' : 'idle';
  bs.setAttribute('aria-pressed', !st.muted);
  bs.querySelector('use').setAttribute('href', st.muted ? '#i-mute' : '#i-volume');
  bs.querySelector('span').textContent = st.muted ? '開啟聲音' : '靜音';
  bs.title = st.muted ? '開啟聲音' : '靜音';
} });
pl.t = 8.4; pl._draw(); pl._emit();   // 還沒捲到之前先顯示最後一幕當封面
if (RM) pl.showEnd();
else new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); pl.play(false); } }, { threshold: .5 }).observe(box);
bs.onclick = () => pl.muted ? pl.unmute() : pl.mute();

const c = await boot();
const s = c.site.slogan || '';
const k = s.indexOf('，');
$('#slogan').innerHTML = k > 0 ? esc(s.slice(0, k + 1)) + '<br><span class="grad-t">' + esc(s.slice(k + 1)) + '</span>' : `<span class="grad-t">${esc(s)}</span>`;
$('#about').innerHTML = md(c.site.about || '');
