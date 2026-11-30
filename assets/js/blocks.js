import { icon } from './ui.js';
import { esc, plain } from './md.js';
import { CATS } from './data.js';

export function newsRow(n) {
  const d = new Date(n.date || 0);
  return `<li><a href="news.html?id=${encodeURIComponent(n.id)}"><span class="dt"><b>${d.getDate()}</b><span>${d.getFullYear()}.${d.getMonth() + 1}</span></span>
    <span><span class="meta"><span class="badge">${CATS[n.cat] || '消息'}</span>${n.pinned ? `<span class="badge pin">${icon('pin')}置頂</span>` : ''}</span><span class="t">${esc(n.title)}</span><span class="s">${esc(n.summary || plain(n.body, 80))}</span></span>
    <span class="go">${icon('chevron-right')}</span></a></li>`;
}

