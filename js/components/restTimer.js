import { formatDurationClock } from '../utils/calculators.js';

/**
 * Wall-clock anchored Rest Timer so mobile tab backgrounding never drifts countdowns.
 */
export class RestTimerController {
  constructor({ barEl, countdownEl, progressFillEl, minusBtn, plusBtn, skipBtn, onComplete }) {
    this.barEl = barEl;
    this.countdownEl = countdownEl;
    this.progressFillEl = progressFillEl;
    this.onComplete = onComplete;

    this.totalDurationSec = 0;
    this.endAtMs = 0;
    this.pausedRemainingMs = null;
    this.intervalId = null;
    this.audioCtx = null;

    minusBtn?.addEventListener('click', () => this.adjust(-15));
    plusBtn?.addEventListener('click', () => this.adjust(15));
    skipBtn?.addEventListener('click', () => this.stop());
  }

  unlockAudio() {
    try {
      if (!this.audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) this.audioCtx = new Ctx();
      }
      if (this.audioCtx?.state === 'suspended') {
        this.audioCtx.resume();
      }
    } catch (_) {
      // Ignore audio restrictions silently
    }
  }

  start(seconds, soundEnabled = true) {
    this.unlockAudio();
    this.soundEnabled = soundEnabled;
    const dur = Math.max(5, Math.round(Number(seconds) || 90));
    this.totalDurationSec = dur;
    this.pausedRemainingMs = null;
    this.endAtMs = Date.now() + dur * 1000;

    this.barEl.classList.remove('hidden');
    this.tick();
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = setInterval(() => this.tick(), 250);
  }

  pause() {
    if (!this.endAtMs || this.pausedRemainingMs !== null) return;
    this.pausedRemainingMs = Math.max(1000, this.endAtMs - Date.now());
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  resume() {
    if (this.pausedRemainingMs === null) return;
    this.endAtMs = Date.now() + this.pausedRemainingMs;
    this.pausedRemainingMs = null;
    this.tick();
    if (this.intervalId) clearInterval(this.intervalId);
    this.intervalId = setInterval(() => this.tick(), 250);
  }

  adjust(deltaSec) {
    if (!this.endAtMs) return;
    if (this.pausedRemainingMs !== null) {
      this.pausedRemainingMs = Math.max(1000, this.pausedRemainingMs + deltaSec * 1000);
      this.totalDurationSec = Math.max(10, this.totalDurationSec + deltaSec);
      const remSec = Math.ceil(this.pausedRemainingMs / 1000);
      this.countdownEl.textContent = formatDurationClock(remSec);
      return;
    }
    this.endAtMs += deltaSec * 1000;
    this.totalDurationSec = Math.max(10, this.totalDurationSec + deltaSec);
    const remaining = Math.ceil((this.endAtMs - Date.now()) / 1000);
    if (remaining <= 0) {
      this.finish();
    } else {
      this.tick();
    }
  }

  tick() {
    const remainingMs = this.endAtMs - Date.now();
    if (remainingMs <= 0) {
      this.finish();
      return;
    }
    const remainingSec = Math.ceil(remainingMs / 1000);
    this.countdownEl.textContent = formatDurationClock(remainingSec);
    const pct = Math.max(0, Math.min(100, (remainingMs / (this.totalDurationSec * 1000)) * 100));
    this.progressFillEl.style.width = `${pct}%`;
  }

  finish() {
    this.stop();
    if (this.soundEnabled) this.playChime();
    if (navigator.vibrate) {
      try { navigator.vibrate([140, 70, 140]); } catch (_) {}
    }
    this.onComplete?.();
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.endAtMs = 0;
    this.pausedRemainingMs = null;
    this.barEl.classList.add('hidden');
  }

  playChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!this.audioCtx) this.audioCtx = new Ctx();
      const ctx = this.audioCtx;
      const now = ctx.currentTime;

      const notes = [587.33, 880]; // D5 -> A5 crisp gym bell
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.13);
        gain.gain.setValueAtTime(0.18, now + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.36);
      });
    } catch (_) {
      // Ignore audio errors
    }
  }
}
