// RMS智慧科技 商標動畫 v2（9.6 秒，114 BPM，畫面與配樂節拍同步）
// 0/1 粒子 → 螺旋收束、光速光束、閃電蓄能 → 吸入停頓 → 爆閃衝擊（震動、色散、橫向光暈、火花）
// → 品牌名隨旋律逐字重擊 → 標語故障風浮現 → 結尾「RMS」回音
// render(ctx, t, W, H) 只依時間 t 決定畫面，可即時播放也可逐格輸出影片。
import { RMS_LOGO_PATH, rmsLogoContours } from './rms-logo.js';

export const DURATION = 9.6;
export const BEAT = 4.2 / 8;                      // 一拍 0.525 秒（114.3 BPM），第 8 拍＝衝擊
export const IMPACT = 4.2;
// 品牌名七個字＝主旋律七個音（八分音符節奏：短短長、短短短長）
export const NAME_T = [5.0, 5.2625, 5.525, 6.05, 6.3125, 6.575, 6.8375];
const SLOGAN_T = 7.35;

const C1 = '#5ac8fa', C2 = '#8e7dff', SILVER = '#d8dee5';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eio = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eout = (x) => 1 - Math.pow(1 - x, 3);
const ein = (x) => x * x * x;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

let s0 = 20261130; const rnd = () => ((s0 = (s0 * 1664525 + 1013904223) >>> 0) / 4294967296);
const N = 380;
const P = Array.from({ length: N }, (_, i) => ({
  x: rnd(), y: rnd(), vx: (rnd() - .5) * .03, vy: (rnd() - .5) * .03, b: rnd() < .5 ? '0' : '1',
  s: 14 + rnd() * 16, a: .25 + rnd() * .55, ang: i / N * Math.PI * 2, spin: 1.4 + rnd() * 1.8, delay: rnd() * .5, burst: .6 + rnd() * 1.6, flip: rnd() * 8
}));
const STREAK = Array.from({ length: 160 }, () => ({ ang: rnd() * Math.PI * 2, off: rnd(), sp: .7 + rnd() * .8, w: .6 + rnd() * 1.8, c: rnd() < .5 }));
const SPARK = Array.from({ length: 170 }, () => ({ ang: rnd() * Math.PI * 2, v: .25 + rnd() * 1.1, len: .03 + rnd() * .09, life: .6 + rnd() * 1.1, c: rnd() }));
const CONT = rmsLogoContours().map(pts => {
  const L = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return { pts, L, total: L[L.length - 1] };
});
const LOGO = new Path2D(RMS_LOGO_PATH);
const DISC = new Path2D(); DISC.arc(0, 0, .52, 0, Math.PI * 2);

function strokePartial(ctx, k) {
  for (const c of CONT) {
    const lim = c.total * k; ctx.beginPath(); ctx.moveTo(...c.pts[0]);
    for (let i = 1; i <= c.pts.length; i++) {
      const a = c.pts[i - 1], b = c.pts[i % c.pts.length];
      if (c.L[i] <= lim) ctx.lineTo(...b);
      else { const r = (lim - c.L[i - 1]) / (c.L[i] - c.L[i - 1]); ctx.lineTo(a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r); break; }
    }
    ctx.stroke();
  }
}
const headPoint = (k) => { const c = CONT[1], lim = c.total * k; for (let i = 1; i <= c.pts.length; i++) if (c.L[i] >= lim) { const a = c.pts[i - 1], b = c.pts[i % c.pts.length], r = (lim - c.L[i - 1]) / (c.L[i] - c.L[i - 1] || 1); return [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r]; } return c.pts[0]; };

// 節拍脈衝：衝擊後每拍一次（大鼓）
const beatPulse = (t) => t < IMPACT ? 0 : Math.exp(-((t - IMPACT) % BEAT) * 9) * (1 - seg(t, 8.6, 9.4));
// 故障尖峰：每個字重擊、標語出現時
const glitch = (t) => { let g = 0; for (const tc of [...NAME_T, SLOGAN_T]) if (t >= tc) g = Math.max(g, Math.exp(-(t - tc) * 22)); return g; };

const bufs = {};
const buf = (k, W, H) => { let c = bufs[k]; if (!c || c.width !== W || c.height !== H) { c = bufs[k] = (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H })); } return c; };

// ================= 場景 =================
function scene(ctx, t, W, H, opt = {}) {
  const S = scaleOf(W, H), cx = W / 2;
  const lift = eio(seg(t, 4.75, 5.5));
  const cy = H / 2 - 150 * S * lift;
  const LS = (300 - 50 * lift) * S;
  const ringR = LS * .78;
  const bp = beatPulse(t);
  const fadeOut = opt.hold ? 1 : 1 - seg(t, 9.0, 9.6);
  const suck = seg(t, 3.92, 4.2);                     // 衝擊前吸入
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = fadeOut;

  // 背景光暈
  const glowK = .3 * seg(t, 1.5, 3.9) * (1 - suck) + .7 * Math.exp(-Math.max(0, t - IMPACT) * 2) * (t >= IMPACT) + (.14 + .1 * bp) * seg(t, 4.2, 5);
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, H * .8);
  bg.addColorStop(0, `rgba(90,200,250,${.25 * glowK})`); bg.addColorStop(.45, `rgba(142,125,255,${.14 * glowK})`); bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // 透視地面網格（衝擊後亮起，隨節拍閃）
  const floorA = seg(t, 4.2, 4.6) * (.18 + .25 * bp) * (1 - seg(t, 8.8, 9.4));
  const gridA = .05 * seg(t, .2, 1.4) * (1 - seg(t, 3.5, 4.2));
  if (gridA > 0) {
    ctx.strokeStyle = `rgba(216,222,229,${gridA})`; ctx.lineWidth = 1; const g = 60 * S, off = (t * 14 * S) % g; ctx.beginPath();
    for (let x = -off; x < W; x += g) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } for (let y = -off; y < H; y += g) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke();
  }
  if (floorA > 0) {
    ctx.save(); const hz = H * .62; ctx.strokeStyle = C1; ctx.lineWidth = 1.2 * S;
    const mv = ((t - 4.2) * 1.2) % 1;
    for (let i = 0; i < 14; i++) { const z = (i + mv) / 14, y = hz + Math.pow(z, 2.2) * (H - hz) * 1.2; ctx.globalAlpha = fadeOut * floorA * z; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let i = -16; i <= 16; i++) { ctx.globalAlpha = fadeOut * floorA * .7; ctx.beginPath(); ctx.moveTo(cx + i * 8 * S, hz); ctx.lineTo(cx + i * 190 * S, H * 1.15); ctx.stroke(); }
    const fm = ctx.createLinearGradient(0, hz, 0, hz + 120 * S); fm.addColorStop(0, 'rgba(0,0,0,1)'); fm.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = fm; ctx.fillRect(0, hz - 2, W, 122 * S); ctx.restore();
  }

  // 旋轉光束（衝擊後在商標背後）
  const rayA = seg(t, 4.2, 4.5) * (.55 + .45 * bp) * (1 - seg(t, 8.8, 9.5));
  if (rayA > 0) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * .18); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI * 2 / 16); const g = ctx.createLinearGradient(0, 0, H * .9, 0);
      g.addColorStop(0, `rgba(90,200,250,${.16 * rayA})`); g.addColorStop(1, 'rgba(90,200,250,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(H * .9, -H * .045 * (i % 3 + 1)); ctx.lineTo(H * .9, H * .045 * (i % 3 + 1)); ctx.fill();
    }
    ctx.restore();
  }

  // 光速光束：從畫面外衝向中心
  const warp = seg(t, 2.5, 3.9) * (1 - seg(t, 4.0, 4.2));
  if (warp > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const s of STREAK) {
      const ph = (s.off + t * s.sp * (.6 + warp * 1.6)) % 1;
      const r1 = (1 - ph) * W * .75 + ringR * 1.2, r2 = r1 + (60 + 380 * warp * warp) * S;
      ctx.strokeStyle = s.c ? C1 : C2; ctx.globalAlpha = fadeOut * warp * ph * .8; ctx.lineWidth = s.w * S * (1 + warp);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(s.ang) * r1, cy + Math.sin(s.ang) * r1); ctx.lineTo(cx + Math.cos(s.ang) * r2, cy + Math.sin(s.ang) * r2); ctx.stroke();
    }
    ctx.restore();
  }

  // 0/1 粒子
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const appear = seg(t, 0, 1.2);
  for (const p of P) {
    const fx = (p.x + p.vx * t) * W, fy = (p.y + p.vy * t) * H;
    const g = eio(seg(t, 1.3 + p.delay * .8, 2.8 + p.delay * .3));
    const a = p.ang + t * (.9 + seg(t, 3, 4.2) * 2.5) + (1 - g) * p.spin;
    const rr = ringR * (1 - suck * .45);
    let x = fx + (cx + Math.cos(a) * rr - fx) * g, y = fy + (cy + Math.sin(a) * rr - fy) * g;
    let alpha = p.a * appear, size = p.s * S * (1 - g * .55);
    if (t > IMPACT) { const e = eout(seg(t, IMPACT, 5.6)), d = e * p.burst * H * .9; x = cx + Math.cos(a) * (ringR + d); y = cy + Math.sin(a) * (ringR + d); alpha *= 1 - seg(t, 4.3, 5.8); size *= 1 + e; }
    if (alpha <= .01) continue;
    const ch = Math.floor(t * 8 + p.flip) % 6 === 0 ? (p.b === '0' ? '1' : '0') : p.b;
    ctx.globalAlpha = alpha * fadeOut; ctx.fillStyle = g > .6 || t > IMPACT ? (p.ang < Math.PI ? C1 : C2) : '#8b929b';
    ctx.font = `600 ${size.toFixed(1)}px ui-monospace,"SF Mono",Menlo,Consolas,monospace`; ctx.fillText(ch, x, y);
  }
  ctx.globalAlpha = fadeOut;

  // 軌道環（隨節拍放大發亮）
  const ring = eout(seg(t, 2.3, 3.4));
  if (ring > 0) {
    ctx.save(); ctx.translate(cx, cy); const rr = ringR * (1 - suck * .2) * (1 + .05 * bp);
    const grad = ctx.createLinearGradient(-rr, 0, rr, 0); grad.addColorStop(0, C1); grad.addColorStop(1, C2);
    ctx.rotate(t * (.55 + seg(t, 3, 4.2) * 3)); ctx.strokeStyle = grad; ctx.lineWidth = (3 + 4 * bp) * S; ctx.lineCap = 'round';
    ctx.setLineDash([rr * .9, rr * .22, rr * .08, rr * .22]); ctx.shadowColor = C1; ctx.shadowBlur = (18 + 30 * bp) * S;
    ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2 * ring); ctx.stroke();
    ctx.rotate(-t * 1.6); ctx.setLineDash([2 * S, 12 * S]); ctx.lineWidth = 2 * S; ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(216,222,229,.5)';
    ctx.beginPath(); ctx.arc(0, 0, rr * 1.13, 0, Math.PI * 2 * ring); ctx.stroke();
    ctx.fillStyle = C1; ctx.shadowColor = C1; ctx.shadowBlur = 14 * S; ctx.beginPath(); ctx.arc(rr * 1.13, 0, 5 * S * ring, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 蓄能：中心能量核心＋閃電
  const charge = seg(t, 3.1, 4.15) * (t < IMPACT ? 1 : 0);
  if (charge > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, LS * (.3 + charge * .5));
    core.addColorStop(0, `rgba(255,255,255,${.7 * charge})`); core.addColorStop(.4, `rgba(90,200,250,${.45 * charge})`); core.addColorStop(1, 'rgba(90,200,250,0)');
    ctx.fillStyle = core; ctx.fillRect(cx - LS, cy - LS, LS * 2, LS * 2);
    const fr = Math.floor(t * 20), nb = 2 + Math.floor(charge * 9);
    ctx.lineJoin = 'round'; ctx.shadowColor = C1; ctx.shadowBlur = 16 * S;
    for (let b = 0; b < nb; b++) {
      const h = hash(fr * 31 + b); if (h < .25) continue;
      const a0 = hash(fr * 7 + b * 13) * Math.PI * 2, r0 = ringR * (1 - suck * .2), r1 = LS * .5;
      ctx.strokeStyle = h > .6 ? '#fff' : C1; ctx.lineWidth = (1 + 2 * hash(b + fr)) * S; ctx.globalAlpha = fadeOut * (.5 + .5 * h);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
      for (let k = 1; k <= 7; k++) { const r = r0 + (r1 - r0) * k / 7, j = (hash(fr * 3 + b * 17 + k) - .5) * .35 * (1 - k / 8); ctx.lineTo(cx + Math.cos(a0 + j) * r, cy + Math.sin(a0 + j) * r); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 商標
  const draw = eio(seg(t, 2.8, 3.85));
  const fill = seg(t, 4.18, 4.3);
  const slam = t < IMPACT ? 1 - suck * .12 : 1 + .32 * Math.exp(-(t - IMPACT) * 9) * Math.cos((t - IMPACT) * 22);
  if (draw > 0) {
    ctx.save(); ctx.translate(cx, cy); const sc = LS * slam * (1 + .035 * bp); ctx.scale(sc, sc);
    if (fill > 0) {
      ctx.globalAlpha = fadeOut * fill; ctx.shadowColor = 'rgba(90,200,250,.75)'; ctx.shadowBlur = (50 + 110 * Math.exp(-(t - IMPACT) * 1.5) + 40 * bp) * S;
      ctx.fillStyle = '#e9edf1'; ctx.fill(DISC); ctx.shadowBlur = 0; ctx.fillStyle = '#0a0c0f'; ctx.fill(LOGO, 'evenodd');
      const sweeps = [[4.55, 5.35], [8.3, 8.9]]; if (opt.hold && t > 9) { const k = Math.floor((t - 9) / 7); sweeps.push([9 + k * 7 + 5, 9 + k * 7 + 5.8]); }
      for (const [a, b] of sweeps) {          // 表面掠光
        const sw = seg(t, a, b); if (sw <= 0 || sw >= 1) continue;
        ctx.save(); ctx.clip(DISC); const x = -.9 + sw * 1.8, lg = ctx.createLinearGradient(x - .25, -.3, x + .25, .3);
        lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.6)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.fillRect(-.6, -.6, 1.2, 1.2); ctx.restore();
      }
    }
    const sa = 1 - seg(t, 4.2, 4.6);
    if (sa > 0) {
      ctx.globalAlpha = fadeOut * sa; const lg = ctx.createLinearGradient(-.5, -.5, .5, .5); lg.addColorStop(0, C1); lg.addColorStop(1, C2);
      ctx.strokeStyle = charge > .5 ? '#fff' : lg; ctx.lineWidth = (3.2 + charge * 3) / sc * S; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.shadowColor = C1; ctx.shadowBlur = (22 + charge * 30) * S; strokePartial(ctx, draw);
      if (draw < 1) { const [hx, hy] = headPoint(draw); ctx.fillStyle = '#fff'; ctx.shadowBlur = 30 * S; ctx.beginPath(); ctx.arc(hx, hy, 8 / sc * S, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }

  // 衝擊：震波＋火花
  if (t >= IMPACT && t < 6) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [d, col, w] of [[0, '#fff', 14], [.06, C1, 10], [.14, C2, 8]]) {
      const k = seg(t, IMPACT + d, 5.6); if (k <= 0 || k >= 1) continue;
      ctx.globalAlpha = fadeOut * (1 - k); ctx.strokeStyle = col; ctx.lineWidth = (w * (1 - k) + 1) * S;
      ctx.beginPath(); ctx.ellipse(cx, cy, LS * .5 + eout(k) * W * .7, (LS * .5 + eout(k) * W * .7) * (d ? .92 : 1), 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (const s of SPARK) {
      const age = t - IMPACT; if (age > s.life) continue; const k = age / s.life;
      const r = LS * .45 + eout(Math.min(1, age * 1.4)) * s.v * H, l = s.len * H * (1 - k);
      ctx.strokeStyle = s.c < .4 ? '#fff' : s.c < .75 ? C1 : C2; ctx.globalAlpha = fadeOut * (1 - k); ctx.lineWidth = 2.2 * S * (1 - k) + .5;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(s.ang) * r, cy + Math.sin(s.ang) * r); ctx.lineTo(cx + Math.cos(s.ang) * (r - l), cy + Math.sin(s.ang) * (r - l)); ctx.stroke();
    }
    ctx.restore();
  }

  // 品牌名：隨旋律逐字重擊
  const name = 'RMS智慧科技';
  if (t > NAME_T[0] - .02) {
    ctx.save(); const fs = 84 * S;
    ctx.font = `800 ${fs}px "PingFang TC","Noto Sans CJK TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    const gap = 8 * S, ws = [...name].map(c => ctx.measureText(c).width), total = ws.reduce((a, b) => a + b, 0) + gap * (name.length - 1);
    let x = cx - total / 2; const y = cy + ringR * 1.13 + 100 * S;
    [...name].forEach((c, i) => {
      const k = seg(t, NAME_T[i], NAME_T[i] + .16), e = eout(k), w = ws[i];
      if (k > 0) {
        const sc = 1 + 1.4 * (1 - e) + .05 * beatPulse(t);
        ctx.save(); ctx.translate(x + w / 2, y); ctx.scale(sc, sc);
        ctx.globalAlpha = fadeOut * Math.min(1, k * 2.5); ctx.filter = k < 1 ? `blur(${((1 - e) * 10 * S).toFixed(1)}px)` : 'none';
        const hit = Math.exp(-(t - NAME_T[i]) * 10);
        ctx.shadowColor = C1; ctx.shadowBlur = 30 * S * hit;
        ctx.fillStyle = hit > .3 ? '#fff' : '#f5f5f7'; ctx.fillText(c, 0, 0);
        ctx.restore();
      }
      x += w + gap;
    });
    ctx.restore();
  }

  // 標語
  const sl = eout(seg(t, SLOGAN_T, SLOGAN_T + .6));
  if (sl > 0) {
    const text = '掌握0與1的人，終將掌握全世界';
    ctx.save(); ctx.font = `600 ${40 * S}px "PingFang TC","Noto Sans CJK TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width, y = cy + ringR * 1.13 + 190 * S, sh = (t - SLOGAN_T) * .4 % 1;
    const lg = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    for (let i = 0; i <= 4; i++) lg.addColorStop((i / 4 + sh) % 1, [C1, C2, C1, C2, C1][i]);
    // 打字機式由左到右揭露
    ctx.beginPath(); ctx.rect(cx - w / 2 - 10, y - 40 * S, (w + 20) * eio(seg(t, SLOGAN_T, SLOGAN_T + .7)), 80 * S); ctx.clip();
    ctx.fillStyle = lg; ctx.globalAlpha = fadeOut * sl; ctx.fillText(text, cx, y);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = fadeOut * sl * .55; ctx.fillStyle = SILVER; const lw = 80 * S * sl;
    ctx.fillRect(cx - w / 2 - 26 * S - lw, y, lw, 1.5 * S); ctx.fillRect(cx + w / 2 + 26 * S, y, lw, 1.5 * S); ctx.restore();
  }
  ctx.restore();
  return { cx, cy, S };
}

// 色散：把畫面拆成 RGB 三色錯位疊回去
function chroma(dst, src, amt, W, H) {
  const tmp = buf('tmp', W, H), tc = tmp.getContext('2d');
  dst.fillStyle = '#000'; dst.fillRect(0, 0, W, H);
  for (const [col, dx, dy] of [['#f00', -amt, 0], ['#0f0', 0, amt * .2], ['#00f', amt, 0]]) {
    tc.globalCompositeOperation = 'source-over'; tc.drawImage(src, 0, 0);
    tc.globalCompositeOperation = 'multiply'; tc.fillStyle = col; tc.fillRect(0, 0, W, H);
    dst.globalCompositeOperation = 'lighter'; dst.drawImage(tmp, dx, dy);
  }
  dst.globalCompositeOperation = 'source-over';
}

// ================= 合成：鏡頭、震動、色散、閃白、光暈 =================
// 依畫面大小決定縮放：以 1080p 高度為準，直式手機改以寬度為準
export const scaleOf = (W, H) => Math.min(H / 1080, W / 1000);
// 版面位置（給網頁把按鈕放在標語下方用）
export function layout(W, H) { const S = scaleOf(W, H), cy = H / 2 - 150 * S, ringR = 250 * S * .78; return { S, sloganY: cy + ringR * 1.13 + 190 * S, logoY: cy }; }

// opt.hold：播完後停在最後畫面並保持細微動態（網站主視覺用），不淡出
export function render(ctx, t, W = 1920, H = 1080, opt = {}) {
  const sc = buf('scene', W, H), sctx = sc.getContext('2d');
  const { cx, cy, S } = scene(sctx, t, W, H, opt);
  const mid = buf('mid', W, H), m = mid.getContext('2d');
  // 鏡頭：慢推 → 吸入拉遠 → 衝擊猛推回彈 → 隨節拍輕推
  let z = 1 + .1 * eio(seg(t, 0, 3.9)) - .14 * eio(seg(t, 3.9, 4.2));
  if (t >= IMPACT) z = 1 + .2 * Math.exp(-(t - IMPACT) * 5) + .012 * beatPulse(t) + .03 * seg(t, 5, 9.6);
  const shakeA = (t < IMPACT ? 4 * seg(t, 3.2, 4.15) : 34 * Math.exp(-(t - IMPACT) * 4.5)) * S;
  const sx = shakeA * (Math.sin(t * 91) + Math.sin(t * 57.3) * .6), sy = shakeA * (Math.cos(t * 83) + Math.sin(t * 41.7) * .6);
  m.setTransform(1, 0, 0, 1, 0, 0); m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
  m.setTransform(z, 0, 0, z, W / 2 - W / 2 * z + sx, H / 2 - H / 2 * z + sy); m.drawImage(sc, 0, 0);
  m.setTransform(1, 0, 0, 1, 0, 0);

  const g = glitch(t);
  const ca = (t >= IMPACT ? 22 * Math.exp(-(t - IMPACT) * 3.5) : 3 * seg(t, 3.5, 4.15)) + 9 * g;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (ca > .6) chroma(ctx, mid, ca * S, W, H); else ctx.drawImage(mid, 0, 0);

  // 故障切片
  if (g > .15) {
    const fr = Math.floor(t * 30);
    for (let i = 0; i < 7; i++) {
      const y = hash(fr * 11 + i) * H, h = (8 + hash(fr + i * 5) * 50) * S, dx = (hash(fr * 3 + i) - .5) * 120 * S * g;
      ctx.drawImage(mid, 0, y, W, h, dx, y, W, h);
    }
  }

  // 衝擊閃白與橫向光暈
  if (t >= IMPACT - .02) {
    const fl = t < IMPACT + .06 ? 1 : Math.exp(-(t - IMPACT - .06) * 16);
    if (fl > .01) { ctx.fillStyle = `rgba(255,255,255,${fl * .95})`; ctx.fillRect(0, 0, W, H); }
    const fa = Math.exp(-(t - IMPACT) * 1.6) * .9 + .12 * beatPulse(t) * seg(t, 4.2, 5);
    if (fa > .01) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(cx + sx, cy * z + (1 - z) * H / 2 + sy);
      for (const [sy2, col, a] of [[.012, '90,200,250', 1], [.004, '255,255,255', .9], [.03, '142,125,255', .45]]) {
        ctx.save(); ctx.scale(1, sy2); const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, W * .75);
        rg.addColorStop(0, `rgba(${col},${a * fa})`); rg.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = rg; ctx.fillRect(-W, -W, W * 2, W * 2); ctx.restore();
      }
      ctx.restore();
    }
  }
  // 吸入瞬間壓暗
  const dim = seg(t, 3.95, 4.18) * (t < IMPACT ? 1 : 0);
  if (dim > 0) { ctx.fillStyle = `rgba(0,0,0,${dim * .55})`; ctx.fillRect(0, 0, W, H); }
  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, H * 1.05);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.65)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
