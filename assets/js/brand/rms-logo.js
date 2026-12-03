/*!
 * RMS智慧科技 商標 SVG 函數
 * 用法：
 *   import { rmsLogoSVG, rmsLogoElement, rmsLogoPath2D } from './rms-logo.js';
 *   el.innerHTML = rmsLogoSVG({ size: 64 });              // 字串
 *   el.append(rmsLogoElement({ size: 120, theme: 'dark' })); // DOM 元素
 *   ctx.fill(rmsLogoPath2D(), 'evenodd');                    // Canvas
 * 座標：中心 (0,0)，圓盤半徑 0.52，viewBox -0.55 -0.55 1.1 1.1
 */

// 商標鏤空圖形（外環＋RMS 字形），需搭配 fill-rule="evenodd"
export const RMS_LOGO_PATH = "M-0.025,-0.500L-0.057,-0.498L-0.105,-0.490L-0.166,-0.473L-0.218,-0.453L-0.257,-0.432L-0.298,-0.406L-0.332,-0.379L-0.372,-0.340L-0.397,-0.310L-0.423,-0.274L-0.447,-0.230L-0.469,-0.180L-0.482,-0.137L-0.494,-0.080L-0.499,-0.041L-0.500,0.015L-0.496,0.060L-0.487,0.114L-0.471,0.166L-0.457,0.201L-0.436,0.241L-0.408,0.286L-0.382,0.321L-0.344,0.361L-0.304,0.395L-0.265,0.421L-0.239,0.437L-0.181,0.465L-0.140,0.479L-0.096,0.490L-0.042,0.498L-0.001,0.499L0.044,0.496L0.109,0.485L0.157,0.472L0.211,0.450L0.258,0.425L0.291,0.403L0.334,0.368L0.372,0.331L0.396,0.302L0.426,0.258L0.454,0.206L0.469,0.171L0.482,0.130L0.494,0.074L0.499,0.031L0.499,-0.027L0.495,-0.066L0.487,-0.114L0.472,-0.165L0.453,-0.213L0.432,-0.253L0.406,-0.294L0.380,-0.327L0.345,-0.365L0.306,-0.397L0.272,-0.421L0.216,-0.452L0.178,-0.467L0.137,-0.481L0.068,-0.495L0.014,-0.500ZM-0.033,-0.429L0.009,-0.430L0.056,-0.426L0.086,-0.421L0.134,-0.409L0.168,-0.397L0.213,-0.376L0.236,-0.362L0.278,-0.333L0.303,-0.311L0.333,-0.280L0.355,-0.252L0.376,-0.221L0.394,-0.186L0.408,-0.149L0.419,-0.112L0.425,-0.080L0.424,-0.076L0.239,-0.076L0.226,-0.071L0.220,-0.065L0.216,-0.056L0.216,-0.047L0.220,-0.039L0.233,-0.030L0.367,-0.026L0.396,-0.015L0.417,0.003L0.423,0.011L0.431,0.032L0.431,0.071L0.421,0.094L0.414,0.103L0.401,0.116L0.386,0.124L0.357,0.131L0.090,0.131L0.088,0.129L0.088,-0.013L0.005,0.067L0.002,0.066L-0.078,-0.013L-0.078,0.131L-0.080,0.134L-0.094,0.134L-0.102,0.129L-0.134,0.099L-0.132,-0.131L-0.123,-0.131L-0.117,-0.128L0.005,-0.011L0.119,-0.120L0.131,-0.130L0.141,-0.130L0.143,-0.128L0.143,0.076L0.356,0.076L0.368,0.071L0.377,0.061L0.378,0.045L0.368,0.033L0.361,0.030L0.235,0.027L0.217,0.024L0.198,0.015L0.177,-0.003L0.170,-0.014L0.164,-0.028L0.160,-0.050L0.163,-0.071L0.173,-0.095L0.190,-0.113L0.211,-0.125L0.236,-0.131L0.392,-0.131L0.378,-0.164L0.345,-0.212L0.305,-0.256L0.270,-0.286L0.215,-0.324L0.171,-0.345L0.134,-0.360L0.082,-0.373L0.036,-0.379L-0.024,-0.379L-0.071,-0.373L-0.113,-0.363L-0.159,-0.348L-0.207,-0.325L-0.257,-0.293L-0.292,-0.265L-0.325,-0.234L-0.355,-0.199L-0.383,-0.159L-0.397,-0.131L-0.242,-0.130L-0.224,-0.128L-0.204,-0.121L-0.182,-0.108L-0.166,-0.091L-0.158,-0.076L-0.153,-0.057L-0.153,-0.033L-0.158,-0.015L-0.169,0.004L-0.192,0.025L-0.206,0.032L-0.224,0.037L-0.125,0.131L-0.128,0.134L-0.206,0.134L-0.306,0.037L-0.373,0.037L-0.373,0.091L-0.366,0.132L-0.355,0.164L-0.330,0.210L-0.294,0.252L-0.265,0.279L-0.212,0.316L-0.166,0.340L-0.105,0.362L-0.073,0.369L-0.027,0.376L0.030,0.376L0.053,0.373L0.092,0.366L0.141,0.351L0.176,0.337L0.220,0.314L0.255,0.291L0.281,0.270L0.327,0.228L0.365,0.186L0.406,0.131L0.410,0.132L0.400,0.164L0.380,0.204L0.350,0.251L0.316,0.291L0.264,0.337L0.216,0.368L0.153,0.397L0.096,0.414L0.033,0.424L-0.025,0.424L-0.051,0.421L-0.094,0.414L-0.130,0.405L-0.176,0.388L-0.206,0.373L-0.241,0.352L-0.276,0.327L-0.302,0.305L-0.337,0.269L-0.362,0.236L-0.384,0.203L-0.410,0.147L-0.423,0.109L-0.431,0.062L-0.431,-0.020L-0.236,-0.019L-0.220,-0.025L-0.212,-0.032L-0.209,-0.041L-0.209,-0.051L-0.212,-0.060L-0.222,-0.068L-0.236,-0.073L-0.429,-0.077L-0.419,-0.125L-0.400,-0.180L-0.372,-0.232L-0.345,-0.269L-0.332,-0.285L-0.291,-0.325L-0.259,-0.349L-0.221,-0.373L-0.172,-0.396L-0.135,-0.409L-0.079,-0.423Z";
export const RMS_LOGO_VIEWBOX = "-0.55 -0.55 1.1 1.1";
export const RMS_LOGO_DISC_R = 0.52;

// 配色：light＝銀白圓盤＋石墨字（官網預設）、dark＝反白、mono＝單色線稿可用任意顏色
const THEMES = {
  light: { disc: "#e9edf1", mark: "#0a0c0f" },
  dark:  { disc: "#0a0c0f", mark: "#e9edf1" },
  mono:  { disc: "none",    mark: "currentColor" }
};

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * 產生商標 SVG 字串
 * @param {object}  [o]
 * @param {number|string} [o.size=64]   寬高（數字為 px，也可傳 "100%"、"2em"）
 * @param {"light"|"dark"|"mono"} [o.theme="light"]
 * @param {string}  [o.disc]   圓盤顏色（覆蓋 theme）
 * @param {string}  [o.mark]   字形顏色（覆蓋 theme）
 * @param {boolean} [o.glow=false]  外圍青紫光暈（官網科技風）
 * @param {string}  [o.title="RMS智慧科技"]  無障礙名稱，傳空字串表示純裝飾
 * @param {string}  [o.className=""]
 * @returns {string}
 */
export function rmsLogoSVG(o = {}) {
  const t = THEMES[o.theme] || THEMES.light;
  const disc = o.disc ?? t.disc, mark = o.mark ?? t.mark;
  const size = typeof o.size === "number" || o.size == null ? (o.size ?? 64) + "px" : o.size;
  const title = o.title ?? "RMS智慧科技";
  const id = "rmsg" + Math.random().toString(36).slice(2, 8);
  const a11y = title ? `role="img" aria-label="${esc(title)}"` : `aria-hidden="true"`;
  const glow = o.glow ? `<defs><radialGradient id="${id}"><stop offset=".6" stop-color="#5ac8fa" stop-opacity=".55"/><stop offset=".8" stop-color="#8e7dff" stop-opacity=".25"/><stop offset="1" stop-color="#8e7dff" stop-opacity="0"/></radialGradient></defs><circle r=".55" fill="url(#${id})"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${RMS_LOGO_VIEWBOX}" width="${size}" height="${size}" ${a11y}${o.className ? ` class="${esc(o.className)}"` : ""} style="overflow:visible">`
    + glow
    + (disc !== "none" ? `<circle r="${RMS_LOGO_DISC_R}" fill="${disc}"/>` : "")
    + `<path fill="${mark}" fill-rule="evenodd" d="${RMS_LOGO_PATH}"/></svg>`;
}

/** 產生商標 DOM 元素（參數同 rmsLogoSVG） */
export function rmsLogoElement(o = {}) {
  const tpl = document.createElement("template");
  tpl.innerHTML = rmsLogoSVG(o);
  return tpl.content.firstElementChild;
}

/** 產生 data URI，可直接當 <img src>、CSS background 或 favicon */
export const rmsLogoDataURI = (o = {}) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(rmsLogoSVG({ title: "", ...o }));

/** Canvas 用：回傳 Path2D（單位座標，畫之前請自行 translate/scale），填色時用 ctx.fill(p, "evenodd") */
export const rmsLogoPath2D = () => new Path2D(RMS_LOGO_PATH);

/** 取得商標輪廓的點陣列（每個子路徑一組 [[x,y],…]），可做描線、粒子聚合等動畫 */
export function rmsLogoContours() {
  return RMS_LOGO_PATH.split("M").filter(Boolean).map(seg =>
    seg.replace(/Z/g, "").split("L").map(p => p.split(",").map(Number)));
}
