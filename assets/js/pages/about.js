import { boot, $ } from '../ui.js';
import { md, esc } from '../md.js';
import { LogoPlayer, DURATION } from '../brand/player.js';

// 品牌動畫播放器（含配樂，需使用者點擊才播放）
const box = $('#bplayer'), big = $('#bpBig'), bp = $('#bpPlay'), bs = $('#bpSound'), prog = $('#bpProg');
const ico = (b, n, label) => { b.querySelector('use').setAttribute('href', '#i-' + n); b.setAttribute('aria-label', label); };
let lastT = -1, started = false;
const pl = new LogoPlayer($('#bpCv'), { maxDpr: 2, onState: (st) => {
  box.classList.toggle('paused', !st.playing);
  big.classList.toggle('off', st.playing || (st.t > 0 && !st.ended));
  big.querySelector('b').textContent = st.ended && started ? '再看一次' : '播放品牌動畫';
  ico(bp, st.playing ? 'pause' : 'play', st.playing ? '暫停' : '繼續播放');
  ico(bs, st.muted ? 'mute' : 'volume', st.muted ? '開啟聲音' : '靜音');
} });
pl.t = 8.4; pl.ended = true; pl._draw(); pl._emit();   // 未播放前顯示最後一幕當封面
(function tick() { if (pl.t !== lastT) { prog.style.width = (started ? Math.min(100, pl.t / DURATION * 100) : 0) + '%'; lastT = pl.t; } requestAnimationFrame(tick); })();
big.onclick = () => { started = true; pl.play(true); };
bp.onclick = () => pl.playing ? pl.pause() : pl.resume();
bs.onclick = () => pl.muted ? pl.unmute() : pl.mute();
$('#bpReplay').onclick = () => pl.play(true);

const c = await boot();
const s = c.site.slogan || '';
const k = s.indexOf('，');
$('#slogan').innerHTML = k > 0 ? esc(s.slice(0, k + 1)) + '<br><span class="grad-t">' + esc(s.slice(k + 1)) + '</span>' : `<span class="grad-t">${esc(s)}</span>`;
$('#about').innerHTML = md(c.site.about || '');
