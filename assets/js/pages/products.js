import { boot, $, icon, initReveal } from '../ui.js';
import { esc, md, safeUrl } from '../md.js';
import { prodSorted } from '../data.js';
import { art } from '../art.js';

const c = await boot();
const ps = prodSorted(c.products);
const id = new URLSearchParams(location.search).get('id') || document.body.dataset.id;
// Google 標準網址指向預渲染的靜態頁
if (id && /^[A-Za-z0-9_-]+$/.test(id)) document.querySelector('link[rel=canonical]')?.setAttribute('href', `https://vrms.cloud/products/${id}/`);
const media = (p) => { const img = safeUrl(p.img, true); return img ? `<img src="${esc(img)}" alt="" loading="lazy">` : art(p.icon); };

if (id) {
  $('#listView').hidden = true; $('#detail').hidden = false;
  const p = ps.find(x => x.id === id);
  if (!p) $('#detailIn').innerHTML = `<div class="empty">${icon('box')}<h1 style="font-size:28px">找不到這項產品</h1><p style="margin-top:20px"><a class="btn ghost" href="products.html">回到產品與技術</a></p></div>`;
  else {
    document.title = p.name + '｜RMS智慧科技';
    const link = safeUrl(p.link);
    $('#detailIn').innerHTML = `<a class="backl" href="products.html">${icon('chevron-left')}產品與技術</a>
      <div style="text-align:center;margin-top:30px"><div class="tag rv" style="color:var(--a1);letter-spacing:.18em;font-size:14px">${esc(p.tag || '')}</div><h1 class="rv">${esc(p.name)}</h1><p class="muted rv" style="font-size:21px">${esc(p.summary || '')}</p>
      ${link ? `<p class="rv" style="margin-top:22px"><a class="btn glow" href="${esc(link)}">${esc(p.linkText || '前往')}</a></p>` : ''}</div>
      <div class="feat-art rv zoom" style="margin:40px 0;aspect-ratio:16/9">${media(p)}</div>
      <div class="prose rv">${md(p.body || '')}</div>`;
    initReveal($('#detail'));
  }
} else {
  $('#feats').innerHTML = ps.map(p => {
    const link = safeUrl(p.link);
    return `<section class="feat"><div class="rv"><div class="tag">${esc(p.tag || '')}</div><h2>${esc(p.name)}</h2><p>${esc(p.summary || '')}</p>
      <div class="row"><a class="btn pri sm" href="products.html?id=${encodeURIComponent(p.id)}">了解更多</a>${link ? `<a class="lnk" href="${esc(link)}">${esc(p.linkText || '前往')} ${icon('chevron-right')}</a>` : ''}</div></div>
      <div class="feat-art rv zoom" style="--d:2">${media(p)}</div></section>`;
  }).join('') || `<div class="empty">${icon('box')}<div>產品資訊準備中</div></div>`;
  initReveal($('#feats'));
}
