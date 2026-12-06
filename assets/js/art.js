// 產品插圖：線條繪製動畫 SVG
const W = (inner, ox = 130, oy = 110) => `<svg class="art-svg" viewBox="0 0 260 220" style="--ox:${ox}px;--oy:${oy}px" aria-hidden="true">${inner}</svg>`;
export const ART = {
  chip: W(`
    <g class="float">
      <rect class="ln draw" x="80" y="60" width="100" height="100" rx="12" style="--len:420"/>
      <rect class="ln ac draw" x="100" y="80" width="60" height="60" rx="6" style="--len:260"/>
      <text x="130" y="117" text-anchor="middle" fill="currentColor" font-family="ui-monospace,monospace" font-size="18" font-weight="700" class="pulse">01</text>
      ${[0, 1, 2, 3, 4].map(i => { const p = 74 + i * 28 / 1; const x = 88 + i * 21; return `<path class="ln draw" d="M${x} 60v-22M${x} 160v22M80 ${68 + i * 21}h-22M180 ${68 + i * 21}h22" style="--len:200"/>`; }).join('')}
      <path class="ln ac flow" d="M30 40h28M202 40h28M30 182h28M202 182h28"/>
    </g>`),
  rocket: W(`
    <g class="float">
      <path class="ln draw" d="M130 28c22 22 30 54 26 96h-52c-4-42 4-74 26-96z" style="--len:330"/>
      <circle class="ln ac draw" cx="130" cy="78" r="11" style="--len:80"/>
      <path class="ln draw" d="M104 124l-20 26 22-6M156 124l20 26-22-6M114 144h32" style="--len:200"/>
      <path class="ln ac2 flame" d="M120 150c2 18 6 26 10 32 4-6 8-14 10-32"/>
    </g>
    <path class="ln ac flow" d="M60 200h40M160 200h40M40 30h20M200 60h20"/>`),
  satellite: W(`
    <g class="orbit"><circle class="ln ac2" cx="130" cy="110" r="92" stroke-dasharray="2 8" opacity=".6"/><circle class="fillac" cx="222" cy="110" r="4"/></g>
    <g class="float">
      <rect class="ln draw" x="112" y="92" width="36" height="36" rx="6" style="--len:150"/>
      <rect class="ln ac draw" x="44" y="96" width="56" height="28" rx="3" style="--len:170"/>
      <rect class="ln ac draw" x="160" y="96" width="56" height="28" rx="3" style="--len:170"/>
      <path class="ln draw" d="M100 110h12M148 110h12M58 96v28M72 96v28M86 96v28M174 96v28M188 96v28M202 96v28M130 92V72" style="--len:160"/>
      <path class="ln ac2 pulse" d="M120 62a14 14 0 0 1 20 0M114 54a24 24 0 0 1 32 0"/>
    </g>`),
  robot: W(`
    <g class="float">
      <rect class="ln draw" x="92" y="52" width="76" height="58" rx="16" style="--len:260"/>
      <circle class="fillac pulse" cx="114" cy="80" r="6"/><circle class="fillac pulse" cx="146" cy="80" r="6"/>
      <path class="ln draw" d="M130 52V34M122 30h16M108 110v14h44v-14M100 124h60v52H100zM100 136l-26 22M160 136l26 22M114 176v22M146 176v22" style="--len:420"/>
      <path class="ln ac flow" d="M112 146h36M112 158h36"/>
    </g>`),
  rack: W(`
    <g class="float">
      <path class="ln draw" d="M82 30h96v170H82zM74 200h112" style="--len:560"/>
      ${[0, 1, 2, 3, 4].map(i => `<rect class="ln ${i % 2 ? 'ac' : ''} draw" x="90" y="${40 + i * 31}" width="80" height="24" rx="4" style="--len:220"/><circle class="fillac pulse" cx="100" cy="${52 + i * 31}" r="2.6" style="animation-delay:${i * .3}s"/><path class="ln" d="M140 ${48 + i * 31}h22M140 ${56 + i * 31}h22" opacity=".5"/>`).join('')}
    </g>`),
  ai: W(`
    <g class="float">
      <path class="ln draw" d="M62 62h136a14 14 0 0 1 14 14v62a14 14 0 0 1-14 14h-70l-34 28v-28H62a14 14 0 0 1-14-14V76a14 14 0 0 1 14-14z" style="--len:560"/>
      <path class="ln ac draw" d="M86 94h26M86 112h56M86 130h38" style="--len:200"/>
      <circle class="fillac pulse" cx="170" cy="100" r="5"/>
      <path class="ln ac2 flow" d="M170 100l16-14M170 100l18 12M186 86v-18M188 112h20"/>
      <circle class="fillac pulse" cx="186" cy="68" r="3" style="animation-delay:.4s"/><circle class="fillac pulse" cx="208" cy="112" r="3" style="animation-delay:.8s"/>
    </g>
    <path class="ln ac flow" d="M30 196h40M190 196h40"/>`),
  spark: W(`
    <g class="float"><circle class="ln ac draw" cx="130" cy="110" r="60" style="--len:380"/><path class="ln draw" d="M130 50v120M70 110h120M88 68l84 84M172 68l-84 84" style="--len:520"/></g>`)
};
export const art = (k) => ART[k] || ART.spark;
export const ART_KEYS = { chip: '晶片', rocket: '火箭', satellite: '衛星', robot: '機器人', rack: '機架', ai: 'AI', spark: '通用' };
