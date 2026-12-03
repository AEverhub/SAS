import { boot, $, $$, icon, fmtDate, initReveal, spotlight, splitText, countUp, bitField, RM } from '../ui.js';
import { esc, safeUrl, plain } from '../md.js';
import { newsSorted, prodSorted, list, CATS } from '../data.js';
import { art } from '../art.js';
import { newsRow } from '../blocks.js';
import { onUser } from '../fb.js';
import { LogoPlayer } from '../brand/player.js';

// ---------- 品牌動畫主視覺 ----------
// 靜音自動播放一次（同一次瀏覽只播一次），可開聲音、跳過、重播；減少動態效果時直接顯示最後畫面
const ui = $('#heroUi'), bS = $('#hSound'), bK = $('#hSkip'), bR = $('#hReplay');
const place = () => { const L = lp.layout(); ui.style.setProperty('--ui-top', Math.round(L.sloganY + 48) + 'px'); };
const lp = new LogoPlayer($('#logoCv'), { hold: true, onState: (st) => {
  ui.classList.toggle('on', st.ended || st.t > 7.9);
  bK.hidden = st.ended || st.t > 7.9; bR.hidden = !bK.hidden;
  bS.setAttribute('aria-pressed', !st.muted);
  bS.querySelector('use').setAttribute('href', st.muted ? '#i-mute' : '#i-volume');
  bS.querySelector('span').textContent = st.muted ? '開啟聲音' : '靜音';
  if (st.ended) try { sessionStorage.setItem('rms-intro', '1'); } catch {}
} });
place(); addEventListener('resize', place);
let seen = false; try { seen = sessionStorage.getItem('rms-intro') === '1'; } catch {}
if (seen || RM) lp.showEnd(); else lp.play(false);
bS.onclick = () => lp.muted ? lp.unmute() : lp.mute();
bK.onclick = () => { lp.mute(); lp.showEnd(); };
bR.onclick = () => lp.play(!lp.muted);
// 捲過主視覺後才讓導覽列變成霧面
const topCheck = () => document.body.classList.toggle('top', scrollY < innerHeight * .6);
addEventListener('scroll', topCheck, { passive: true }); topCheck();

const c = await boot();
const S = c.site;
$('#heroT').textContent = `${S.name}｜${S.slogan}`;
$('#heroS').textContent = S.heroSub;

// 跑馬燈
const words = ['晶片', '人工智慧', '火箭', '衛星', '高階機器人', 'RackForge', '0 與 1'];
$('#mq').innerHTML = [0, 1].map(() => `<span>${words.map(w => `<span>${esc(w)}</span>`).join('')}</span>`).join('');

// 焦點輪播
const bn = list(c.banners).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
if (bn.length) {
  $('#focusSec').hidden = false;
  const car = $('#car');
  car.innerHTML = bn.map((b, i) => {
    const img = safeUrl(b.img, true), link = safeUrl(b.link);
    return `<div class="sl${i ? '' : ' on'}" role="group" aria-roledescription="投影片" aria-label="${i + 1} / ${bn.length}" ${i ? 'aria-hidden="true"' : ''}>
      ${img ? `<img src="${esc(img)}" alt="" loading="${i ? 'lazy' : 'eager'}">` : '<div class="noimg"></div>'}
      <div class="tx"><h3>${esc(b.title)}</h3>${b.sub ? `<p>${esc(b.sub)}</p>` : ''}${link ? `<p style="margin-top:14px"><a class="btn pri sm" href="${esc(link)}">${esc(b.linkText || '了解更多')}</a></p>` : ''}</div></div>`;
  }).join('') + (bn.length > 1 ? `<div class="ctl"><div class="dots">${bn.map((_, i) => `<button aria-label="第 ${i + 1} 張"${i ? '' : ' class="on"'}></button>`).join('')}</div>
    <button class="cbtn" data-d="-1" aria-label="上一張">${icon('chevron-left')}</button><button class="cbtn" data-d="1" aria-label="下一張">${icon('chevron-right')}</button></div>` : '');
  if (bn.length > 1) {
    let k = 0, t;
    const go = (n) => { k = (n + bn.length) % bn.length; $$('.sl', car).forEach((s, i) => { s.classList.toggle('on', i === k); s.toggleAttribute('aria-hidden', i !== k); }); $$('.dots button', car).forEach((d, i) => d.classList.toggle('on', i === k)); };
    const auto = () => { clearInterval(t); if (!RM) t = setInterval(() => go(k + 1), 6000); };
    $$('.dots button', car).forEach((d, i) => d.onclick = () => { go(i); auto(); });
    $$('.cbtn', car).forEach(b => b.onclick = () => { go(k + +b.dataset.d); auto(); });
    car.addEventListener('pointerenter', () => clearInterval(t)); car.addEventListener('pointerleave', auto);
    let x0 = null; car.addEventListener('touchstart', e => x0 = e.touches[0].clientX, { passive: true });
    car.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { go(k + (dx < 0 ? 1 : -1)); auto(); } x0 = null; });
    auto();
  }
}

// 產品磚：第一個與第五個做寬版
const ps = prodSorted(c.products);
$('#tiles').innerHTML = ps.map((p, i) => {
  const img = safeUrl(p.img, true), wide = i === 0 || (i === ps.length - 1 && ps.length % 2 === 0);
  const link = safeUrl(p.link);
  return `<article class="tile rv${wide ? ' wide' : ''}" style="--d:${i % 2}">
    <div class="tag">${esc(p.tag || '')}</div><h3>${esc(p.name)}</h3><p>${esc(p.summary || '')}</p>
    <div class="row"><a class="lnk" href="products.html?id=${encodeURIComponent(p.id)}">了解更多 ${icon('chevron-right')}</a>${link ? `<a class="lnk" href="${esc(link)}">${esc(p.linkText || '前往')} ${icon('chevron-right')}</a>` : ''}</div>
    <div class="art">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : art(p.icon)}</div></article>`;
}).join('') || '<p class="empty">產品資訊準備中</p>';
initReveal($('#tiles')); spotlight($('#tiles'));

// 捲動故事
const STORY = [['0', '一切，從 0 開始。', 'RMS 從高職校園起步，從最基礎的邏輯與電路學起。'],
  ['01', '把 0 與 1，變成判斷力。', '晶片與人工智慧，是 RMS 每一項產品的運算核心。'],
  ['∞', '然後，走向更遠的地方。', '火箭、衛星與高階機器人，把運算帶到天空、軌道與真實世界。']];
const story = $('#story'), sb = $('#storyBits'), cap = $('#storyCap'), dots = $$('.prog i', story);
let cur = 0;
const setStep = (n) => {
  if (n === cur) return; cur = n;
  cap.classList.add('swap'); dots.forEach((d, i) => d.classList.toggle('on', i <= n));
  setTimeout(() => { sb.textContent = STORY[n][0]; $('h3', cap).textContent = STORY[n][1]; $('p', cap).textContent = STORY[n][2]; cap.classList.remove('swap'); }, 260);
};
let tick = false;
const onScroll = () => {
  tick = false;
  const r = story.getBoundingClientRect(), span = r.height - innerHeight;
  const p = Math.min(1, Math.max(0, -r.top / span));
  setStep(Math.min(2, Math.floor(p * 3)));
  if (!RM) sb.style.transform = `scale(${.85 + p * .3}) translateY(${(p - .5) * -40}px)`;
};
addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// 數字
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } }), { threshold: .6 });
$$('.stat b').forEach(b => io.observe(b));

// 消息看板
const all = newsSorted(c.news);
const tabs = [['all', '全部'], ...Object.entries(CATS)];
let cat = 'all';
$('#ntabs').innerHTML = tabs.map(([k, t]) => `<button role="tab" data-c="${k}" aria-selected="${k === cat}">${t}</button>`).join('');
const renderNews = () => {
  const L = all.filter(n => cat === 'all' || n.cat === cat).slice(0, 6);
  $('#nlist').innerHTML = L.length ? L.map(newsRow).join('') : `<li class="empty">${icon('news')}<div>這個分類目前沒有消息</div></li>`;
};
$$('#ntabs button').forEach(b => b.onclick = () => { cat = b.dataset.c; $$('#ntabs button').forEach(x => x.setAttribute('aria-selected', x === b)); renderNews(); });
renderNews();

onUser(u => { if (u) $('#ctaRow').innerHTML = `<a class="btn pri" href="member.html">前往會員中心</a><a class="btn ghost" href="tools.html?t=rackforge">開啟 RackForge</a>`; });
