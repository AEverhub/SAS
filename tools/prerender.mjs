// 預渲染：由 GitHub Actions 每天與每次推送時執行（Node 20 以上，不需安裝套件）
// 從 Firebase 讀取公開內容 → 產生消息／產品靜態頁、sitemap.xml、rss.xml、data/content.json 快照、首頁結構化資料
// 讓 Google 與社群分享預覽直接讀到內容，也作為資料庫暫時連不上時的備援。
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { md, esc, plain } from '../assets/js/md.js';

const ROOT = new URL('..', import.meta.url);
const cfg = await readFile(new URL('assets/js/config.js', ROOT), 'utf8');
const DB = cfg.match(/databaseURL:\s*"([^"]+)"/)[1];
const SITE = cfg.match(/SITE_URL\s*=\s*"([^"]+)"/)[1];
const NODE = cfg.match(/ROOT\s*=\s*"([^"]+)"/)[1];
const CATS = { notice: '公告', news: '消息', event: '活動' };
const now = Date.now();
const iso = (ms) => new Date(ms || now).toISOString();
const ymd = (ms) => { const d = new Date(ms + 8 * 3600e3); return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`; };

async function get(k) {
  const r = await fetch(`${DB}/${NODE}/${k}.json`);
  if (!r.ok) throw new Error(`讀取 ${k} 失敗：HTTP ${r.status}`);
  return r.json();
}
const out = async (path, text) => { const u = new URL(path, ROOT); await mkdir(new URL('.', u), { recursive: true }); await writeFile(u, text); };

let site, news, products, banners;
try { [site, news, products, banners] = await Promise.all(['site', 'news', 'products', 'banners'].map(get)); }
catch (e) { console.log('無法讀取資料庫，略過預渲染：', e.message); process.exit(0); }
if (!site) { console.log('資料庫尚未匯入內容，只產生 sitemap'); }

const live = Object.entries(news || {}).map(([id, v]) => ({ id, ...v }))
  .filter(n => (!n.date || n.date <= now) && (!n.expireAt || n.expireAt > now)).sort((a, b) => b.date - a.date);
const prods = Object.entries(products || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const safeImg = (u) => /^https:\/\//i.test(u || '') ? u : '';

if (site) await out('data/content.json', JSON.stringify({ generatedAt: iso(), site, news: Object.fromEntries(live.map(({ id, ...v }) => [id, v])), products: products || {}, banners: banners || {} }));

// 以 news.html / products.html 為模板產生 /news/<id>/ 與 /products/<id>/
async function pages(tpl, list, dir, toHTML, ld) {
  const base = await readFile(new URL(tpl, ROOT), 'utf8');
  for (const it of list) {
    if (!/^[A-Za-z0-9_-]+$/.test(it.id)) continue;
    const url = `${SITE}/${dir}/${it.id}/`, title = `${it.title || it.name}｜RMS智慧科技`, desc = esc(plain(it.summary || it.body, 140));
    const img = safeImg(it.img) || `${SITE}/assets/img/og-image.png`;
    let h = base
      .replace('<head>', '<head>\n<base href="/">')
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${desc}">`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${desc}">`)
      .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(img)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`)
      .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`)
      .replace('<meta property="og:type" content="website">', `<meta property="og:type" content="${dir === 'news' ? 'article' : 'website'}">`)
      .replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld(it, url)).replace(/</g, '\\u003c')}</script>\n</head>`)
      .replace(/<body data-page="([^"]*)"/, `<body data-page="$1" data-id="${it.id}"`)
      .replace('<div id="listView">', '<div id="listView" hidden>')
      .replace('<article class="article" id="detail" hidden>', '<article class="article" id="detail">')
      .replace('<div class="wrap narrow" id="detailIn"></div>', `<div class="wrap narrow" id="detailIn">${toHTML(it)}</div>`);
    await out(`${dir}/${it.id}/index.html`, h);
  }
}
const crumbs = (name, sec, secUrl, url) => ({ '@type': 'BreadcrumbList', itemListElement: [
  { '@type': 'ListItem', position: 1, name: '首頁', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: sec, item: secUrl }, { '@type': 'ListItem', position: 3, name, item: url }] });

await pages('news.html', live, 'news',
  n => `<a class="backl" href="news.html">最新消息</a><p class="dim" style="margin-top:28px">${CATS[n.cat] || '消息'}　${ymd(n.date)}</p><h1>${esc(n.title)}</h1>${n.summary ? `<p class="muted">${esc(n.summary)}</p>` : ''}${safeImg(n.img) ? `<img class="cover" src="${esc(n.img)}" alt="">` : ''}<div class="prose">${md(n.body || '')}</div>`,
  (n, url) => ({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'NewsArticle', headline: n.title, datePublished: iso(n.date), dateModified: iso(n.updatedAt || n.date), image: [safeImg(n.img) || `${SITE}/assets/img/og-image.png`],
      author: { '@type': 'Organization', name: n.author || 'RMS智慧科技' }, publisher: { '@type': 'Organization', name: 'RMS智慧科技', logo: { '@type': 'ImageObject', url: `${SITE}/assets/img/logo.svg` } }, mainEntityOfPage: url },
    crumbs(n.title, '最新消息', `${SITE}/news.html`, url)] }));
await pages('products.html', prods, 'products',
  p => `<a class="backl" href="products.html">產品與技術</a><div style="text-align:center;margin-top:30px"><p class="dim">${esc(p.tag || '')}</p><h1>${esc(p.name)}</h1><p class="muted">${esc(p.summary || '')}</p></div><div class="prose">${md(p.body || '')}</div>`,
  (p, url) => ({ '@context': 'https://schema.org', '@graph': [crumbs(p.name, '產品與技術', `${SITE}/products.html`, url)] }));

// 首頁：組織結構化資料
const idx = await readFile(new URL('index.html', ROOT), 'utf8');
if (!idx.includes('"Organization"')) {
  const org = { '@context': 'https://schema.org', '@type': 'Organization', name: site?.name || 'RMS智慧科技', url: `${SITE}/`, logo: `${SITE}/assets/img/logo.svg`, slogan: site?.slogan,
    ...(site?.contact?.email ? { email: site.contact.email } : {}), ...(site?.contact?.phone ? { telephone: site.contact.phone } : {}) };
  await out('index.html', idx.replace('</head>', `<script type="application/ld+json">${JSON.stringify(org).replace(/</g, '\\u003c')}</script>\n</head>`));
}

// sitemap 與 RSS
const statics = ['', 'about.html', 'products.html', 'news.html', 'tools.html', 'shop.html', 'contact.html', 'terms.html', 'privacy.html', 'licenses.html'];
const urls = [...statics.map(p => [`${SITE}/${p}`, now]), ...live.map(n => [`${SITE}/news/${n.id}/`, n.updatedAt || n.date]), ...prods.map(p => [`${SITE}/products/${p.id}/`, p.updatedAt || now])];
await out('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, t]) => `  <url><loc>${u}</loc><lastmod>${iso(t).slice(0, 10)}</lastmod></url>`).join('\n')}\n</urlset>\n`);
const x = (s) => esc(s);
await out('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>\n<title>RMS智慧科技 最新消息</title><link>${SITE}/news.html</link><description>${x(site?.slogan || 'RMS智慧科技')}</description><language>zh-TW</language>\n<atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>\n${live.slice(0, 30).map(n => `<item><title>${x(n.title)}</title><link>${SITE}/news/${n.id}/</link><guid>${SITE}/news/${n.id}/</guid><pubDate>${new Date(n.date).toUTCString()}</pubDate><category>${CATS[n.cat] || '消息'}</category><description>${x(plain(n.summary || n.body, 200))}</description></item>`).join('\n')}\n</channel></rss>\n`);
console.log(`完成：消息 ${live.length} 則、產品 ${prods.length} 項、sitemap ${urls.length} 個網址`);
