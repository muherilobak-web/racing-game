// audio.js — Suara dari kode (WebAudio, tanpa berkas).
//
// Dengung mesin mengikuti kecepatan, derit ban saat menikung keras, bunyi
// benturan pelan saat menyentuh dinding, denting saat melewati garis finis,
// dan nada naik saat hitung mundur start. Semua suara bisa dimatikan dengan
// satu tombol (M). Konteks audio baru dibuat setelah gestur pengguna, jadi
// di lingkungan tanpa interaksi suara diam-diam tidak aktif.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidGain = null;
    this.skidSrc = null;
    this.ready = false;
  }

  ensure() {
    if (this.ready) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      // Mesin: osilator gergaji lewat filter lowpass.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 55;
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      // Derit ban: noise putih lewat bandpass.
      const len = this.ctx.sampleRate * 1;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      const skidFilter = this.ctx.createBiquadFilter();
      skidFilter.type = "bandpass";
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 1.2;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSrc.start();
      this.ready = true;
      return true;
    } catch (e) {
      return false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = m;
    if (this.engineGain) this.engineGain.gain.value = 0;
    if (this.skidGain) this.skidGain.gain.value = 0;
  }

  // Dipanggil tiap frame: mesin mengikuti kecepatan, derit mengikuti tikungan.
  update(speed, skidding, racing) {
    if (!this.ready || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const rpm = 55 + Math.abs(speed) * 0.24;
      this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(320 + Math.abs(speed) * 1.1, t, 0.08);
      this.engineGain.gain.setTargetAtTime(racing ? 0.045 + Math.abs(speed) * 0.00006 : 0, t, 0.09);
      this.skidGain.gain.setTargetAtTime(skidding ? 0.05 : 0, t, 0.06);
    } catch (e) {
      /* abaikan */
    }
  }

  beep(freq, dur, vol, when) {
    if (!this.ready || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + (when || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    } catch (e) {
      /* abaikan */
    }
  }

  // Nada hitung mundur: tiga nada sama lalu nada GO yang lebih tinggi.
  countdownBeep(light) {
    if (light === 0) {
      this.beep(880, 0.5, 0.2);
      this.beep(1320, 0.4, 0.1, 0.02);
    } else {
      this.beep(440, 0.16, 0.16);
    }
  }

  thud() {
    if (!this.ready || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(110, t0);
      o.frequency.exponentialRampToValueAtTime(55, t0 + 0.12);
      g.gain.setValueAtTime(0.22, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.16);
    } catch (e) {
      /* abaikan */
    }
  }

  chime() {
    this.beep(660, 0.18, 0.16);
    this.beep(990, 0.3, 0.16, 0.12);
  }

  boostWhoosh() {
    if (!this.ready || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(240, t0);
      o.frequency.exponentialRampToValueAtTime(720, t0 + 0.35);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.45);
    } catch (e) {
      /* abaikan */
    }
  }
}
