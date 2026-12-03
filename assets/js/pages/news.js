import { boot, $, $$, icon, fmtDate, initReveal } from '../ui.js';
import { esc, md, safeUrl, plain } from '../md.js';
import { newsSorted, CATS } from '../data.js';
import { newsRow } from '../blocks.js';

const c = await boot();
const all = newsSorted(c.news);
const id = new URLSearchParams(location.search).get('id') || document.body.dataset.id;
// Google 標準網址指向預渲染的靜態頁
if (id && /^[A-Za-z0-9_-]+$/.test(id)) document.querySelector('link[rel=canonical]')?.setAttribute('href', `https://vrms.cloud/news/${id}/`);

if (id) {
  $('#listView').hidden = true; $('#detail').hidden = false;
  const byDate = [...all].sort((a, b) => b.date - a.date);
  const i = byDate.findIndex(n => n.id === id), n = byDate[i];
  if (!n) {
    $('#detailIn').innerHTML = `<div class="empty">${icon('news')}<h1 style="font-size:28px">找不到這則消息</h1><p>可能已被移除。</p><p style="margin-top:20px"><a class="btn ghost" href="news.html">回到最新消息</a></p></div>`;
  } else {
    document.title = n.title + '｜RMS智慧科技';
    const img = safeUrl(n.img, true), nx = byDate[i - 1], pv = byDate[i + 1];
    $('#detailIn').innerHTML = `<a class="backl" href="news.html">${icon('chevron-left')}最新消息</a>
      <div class="row" style="margin-top:28px;gap:8px"><span class="badge">${CATS[n.cat] || '消息'}</span>${n.pinned ? `<span class="badge pin">${icon('pin')}置頂</span>` : ''}<span class="dim" style="font-size:14px">${fmtDate(n.date)}${n.author ? '　' + esc(n.author) : ''}</span></div>
      <h1 class="rv">${esc(n.title)}</h1>${n.summary ? `<p class="muted rv" style="font-size:20px">${esc(n.summary)}</p>` : ''}
      ${img ? `<img class="cover rv zoom" src="${esc(img)}" alt="">` : '<hr style="border:0;border-top:1px solid var(--line);margin:28px 0">'}
      <div class="prose rv">${md(n.body || '')}</div>
      <nav class="pn" aria-label="其他消息">${pv ? `<a href="news.html?id=${encodeURIComponent(pv.id)}"><small>上一則</small>${esc(pv.title)}</a>` : '<span></span>'}${nx ? `<a class="nx" href="news.html?id=${encodeURIComponent(nx.id)}"><small>下一則</small>${esc(nx.title)}</a>` : ''}</nav>`;
    initReveal($('#detail'));
  }
} else {
  let cat = new URLSearchParams(location.search).get('cat') || 'all', q = '', page = 1;
  const PER = 10;
  $('#ntabs').innerHTML = [['all', '全部'], ...Object.entries(CATS)].map(([k, t]) => `<button role="tab" data-c="${k}" aria-selected="${k === cat}">${t}</button>`).join('');
  const render = () => {
    const L = all.filter(n => (cat === 'all' || n.cat === cat) && (!q || (n.title + ' ' + (n.summary || '') + ' ' + (n.body || '')).toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(L.length / PER)); page = Math.min(page, pages);
    $('#nlist').innerHTML = L.length ? L.slice((page - 1) * PER, page * PER).map(newsRow).join('') : `<li class="empty">${icon('search')}<div>${q ? '找不到符合的消息' : '這個分類目前沒有消息'}</div></li>`;
    $('#pager').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button aria-current="${i + 1 === page}" aria-label="第 ${i + 1} 頁">${i + 1}</button>`).join('') : '';
    $$('#pager button').forEach((b, i) => b.onclick = () => { page = i + 1; render(); $('#listView .board').scrollIntoView({ behavior: 'smooth' }); });
  };
  $$('#ntabs button').forEach(b => b.onclick = () => { cat = b.dataset.c; page = 1; $$('#ntabs button').forEach(x => x.setAttribute('aria-selected', x === b)); render(); });
  let t; $('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim().toLowerCase(); page = 1; render(); }, 200); };
  render();
}
