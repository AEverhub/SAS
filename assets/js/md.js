// 安全的簡易 Markdown：先跳脫全部 HTML，再轉換少數格式
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 只允許 https 網址或站內相對路徑
export function safeUrl(u, imgOnly) {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^https:\/\//i.test(u)) return u;
  if (!imgOnly && /^http:\/\//i.test(u)) return u;
  if (/^(\.{0,2}\/)?[a-z0-9_\-./]+(\?[^"'<>\s]*)?(#[^"'<>\s]*)?$/i.test(u) && !u.startsWith('//') && !/^[a-z]+:/i.test(u)) return u;
  return '';
}

function inline(s) {
  return s
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) => { const x = safeUrl(u.replace(/&amp;/g, '&'), true); return x ? `<img src="${esc(x)}" alt="${a}" loading="lazy">` : ''; })
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => { const x = safeUrl(u.replace(/&amp;/g, '&')); if (!x) return t; const ext = /^https?:/i.test(x); return `<a href="${esc(x)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${t}</a>`; })
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
}

// 給其他模組用：對「原始文字」做跳脫＋行內格式（粗體、程式碼、連結）
export const inlineMd = (s) => inline(esc(s));

export function md(src) {
  const lines = esc(src).replace(/\r/g, '').split('\n');
  let out = '', para = [], list = null;
  const flushP = () => { if (para.length) { out += '<p>' + inline(para.join('<br>')) + '</p>'; para = []; } };
  const flushL = () => { if (list) { out += `<${list.t}>` + list.items.map(i => '<li>' + inline(i) + '</li>').join('') + `</${list.t}>`; list = null; } };
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const isSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '') && (l || '').includes('|');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trimEnd();
    let m;
    // 表格：標題列＋分隔列（---）＋資料列
    if (/^\s*\|.*\|\s*$/.test(l) && isSep(lines[i + 1])) {
      flushP(); flushL();
      const head = cells(l); let rows = '', j = i + 2;
      while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j]) && rows.length < 60000) { rows += '<tr>' + cells(lines[j]).map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>'; j++; }
      out += '<div class="tscroll"><table class="mdt"><thead><tr>' + head.map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>';
      i = j - 1; continue;
    }
    if (!l.trim()) { flushP(); flushL(); continue; }
    if ((m = l.match(/^(#{1,3})\s+(.*)$/))) { flushP(); flushL(); const n = Math.max(2, m[1].length); out += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
    if (/^(-{3,}|\*{3,})$/.test(l.trim())) { flushP(); flushL(); out += '<hr>'; continue; }
    if ((m = l.match(/^&gt;\s?(.*)$/))) { flushP(); flushL(); out += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
    if ((m = l.match(/^\s*[-*]\s+(.*)$/))) { flushP(); if (!list || list.t !== 'ul') { flushL(); list = { t: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { flushP(); if (!list || list.t !== 'ol') { flushL(); list = { t: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    flushL(); para.push(l);
  }
  flushP(); flushL();
  return out;
}
export const plain = (s, n = 120) => { const t = String(s || '').replace(/[#*`>\[\]()!_-]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n) + '…' : t; };
