import { boot, $ } from '../ui.js';
import { md, esc } from '../md.js';

const c = await boot();
const s = c.site.slogan || '';
const k = s.indexOf('，');
$('#slogan').innerHTML = k > 0 ? esc(s.slice(0, k + 1)) + '<br><span class="grad-t">' + esc(s.slice(k + 1)) + '</span>' : `<span class="grad-t">${esc(s)}</span>`;
$('#about').innerHTML = md(c.site.about || '');
