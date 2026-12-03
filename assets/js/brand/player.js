// 商標動畫播放器：控制 canvas 動畫與配樂同步，可靜音自動播放、開聲音、重播、暫停
import { render, DURATION, layout } from './logo-anim.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const AUDIO_SRC = [['assets/media/rms-logo-theme.m4a', 'audio/mp4'], ['assets/media/rms-logo-theme.ogg', 'audio/ogg']];

export class LogoPlayer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} o
   * @param {boolean} [o.hold=false]  播完停在最後畫面並保持細微動態（首頁主視覺）
   * @param {number}  [o.maxDpr=1.5]  解析度上限，避免大螢幕太吃效能
   * @param {(st:object)=>void} [o.onState]  狀態改變時通知（playing、muted、ended、t）
   */
  constructor(canvas, o = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.o = { hold: false, maxDpr: 1.5, ...o };
    this.t = 0; this.playing = false; this.muted = true; this.ended = false; this.visible = true; this._raf = 0;
    this.audio = new Audio(); this.audio.preload = 'none';
    const ok = AUDIO_SRC.find(([, type]) => this.audio.canPlayType(type));
    if (ok) this.audio.src = ok[0];
    this.audio.addEventListener('ended', () => { this.muted = true; this._emit(); });
    new ResizeObserver(() => this._size()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this._loop(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (document.hidden && !this.muted) this.audio.pause(); else if (!document.hidden && !this.muted && this.playing && this.t < DURATION) this.audio.play().catch(() => {}); this._loop(); });
    this._size();
  }
  _size() {
    const d = Math.min(this.o.maxDpr, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (!w || !h) return;
    this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.dpr = d;
    this._draw(); this._emit();
  }
  layout() { const L = layout(this.cv.width, this.cv.height); return { sloganY: L.sloganY / this.dpr, logoY: L.logoY / this.dpr }; }
  _draw() { if (this.cv.width) render(this.ctx, this.t, this.cv.width, this.cv.height, { hold: this.o.hold }); }
  _emit() { this.o.onState?.({ playing: this.playing, muted: this.muted, ended: this.ended, t: this.t }); }
  _loop() {
    cancelAnimationFrame(this._raf);
    if (!this.playing || !this.visible || document.hidden) return;
    let last = performance.now();
    const step = (now) => {
      // 有聲音時以音樂時間為準，確保畫面和節拍對齊
      if (!this.muted && !this.audio.paused && this.t < DURATION) this.t = this.audio.currentTime;
      else this.t += Math.min(.1, (now - last) / 1000);
      last = now;
      if (this.t >= DURATION && !this.o.hold) { this.t = DURATION; this.playing = false; this.ended = true; this._draw(); this._emit(); return; }
      if (this.t >= DURATION && !this.ended) { this.ended = true; this._emit(); }
      // 播完後只再保留 12 秒的細微動態，之後停在靜止畫面，避免手機持續耗電發燙
      if (this.o.hold && this.t >= DURATION + 12) { this.playing = false; this._draw(); this._emit(); return; }
      this._draw();
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }
  /** 從頭播放；sound=true 時同時播放配樂（必須由使用者點擊觸發） */
  play(sound = false) {
    if (RM) { this.showEnd(); return; }
    this.t = 0; this.ended = false; this.playing = true; this.muted = !sound;
    if (sound) { this.audio.currentTime = 0; this.audio.play().catch(() => { this.muted = true; this._emit(); }); } else this.audio.pause();
    this._emit(); this._loop();
  }
  /** 中途開聲音：音樂跳到目前畫面的時間點；已播完就從頭再播一次 */
  unmute() {
    if (this.t >= DURATION - .3 || !this.playing) return this.play(true);
    this.muted = false; this.audio.currentTime = this.t; this.audio.play().catch(() => { this.muted = true; this._emit(); }); this._emit();
  }
  mute() { this.muted = true; this.audio.pause(); this._emit(); }
  pause() { this.playing = false; this.audio.pause(); this._emit(); this._loop(); }
  resume() { if (this.ended && !this.o.hold) return this.play(!this.muted); this.playing = true; if (!this.muted && this.t < DURATION) { this.audio.currentTime = this.t; this.audio.play().catch(() => {}); } this._emit(); this._loop(); }
  /** 直接顯示最後畫面（減少動態效果、或同一次瀏覽已看過） */
  showEnd() { this.t = 8.6; this.ended = true; this.playing = !!this.o.hold && !RM; this.muted = true; this._draw(); this._emit(); this._loop(); }
}
export { DURATION };
