// audio.js — bunyi sintetis WebAudio, tanpa file eksternal.
// - Gesekan es: noise terfilter, volume mengikuti kecepatan stone.
// - Sapuan brush: noise lebih terang saat sweeping.
// - Benturan stone: klik granit (osilator pendek + noise burst).
// - Lemparan & skor: nada lembut.
// AudioContext baru dibuat/dilanjutkan setelah interaksi pertama pemain,
// sesuai kebijakan autoplay browser.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.slideGain = null;
    this.slideFilter = null;
    this.sweepGain = null;
  }

  // Panggil dari handler klik/keydown pertama.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.ctx = new AudioCtor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.#startNoiseLoops();
  }

  #noiseBuffer() {
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      // Noise agak kecoklatan supaya gesekan es terdengar lembut.
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  #startNoiseLoops() {
    const buffer = this.#noiseBuffer();

    // Loop gesekan stone di es.
    const slideSource = this.ctx.createBufferSource();
    slideSource.buffer = buffer;
    slideSource.loop = true;
    this.slideFilter = this.ctx.createBiquadFilter();
    this.slideFilter.type = "bandpass";
    this.slideFilter.frequency.value = 900;
    this.slideFilter.Q.value = 0.7;
    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0;
    slideSource.connect(this.slideFilter).connect(this.slideGain).connect(this.master);
    slideSource.start();

    // Loop sapuan brush (lebih terang, berdenyut lewat gain dari main).
    const sweepSource = this.ctx.createBufferSource();
    sweepSource.buffer = buffer;
    sweepSource.loop = true;
    sweepSource.playbackRate.value = 1.7;
    const sweepFilter = this.ctx.createBiquadFilter();
    sweepFilter.type = "highpass";
    sweepFilter.frequency.value = 2400;
    this.sweepGain = this.ctx.createGain();
    this.sweepGain.gain.value = 0;
    sweepSource.connect(sweepFilter).connect(this.sweepGain).connect(this.master);
    sweepSource.start();
  }

  // Dipanggil tiap frame: speed stone aktif + apakah sedang sweeping.
  updateSlide(speed, sweeping, timeMs) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const slideLevel = Math.min(0.34, Math.max(0, speed / 800) * 0.34);
    this.slideGain.gain.setTargetAtTime(slideLevel, t, 0.08);
    this.slideFilter.frequency.setTargetAtTime(620 + speed * 0.9, t, 0.1);
    // Brush menyapu bolak-balik: volume berdenyut ~3x per detik.
    const pulse = sweeping ? 0.13 + 0.09 * Math.sin(timeMs / 55) : 0;
    this.sweepGain.gain.setTargetAtTime(Math.max(0, pulse), t, 0.03);
  }

  stopSlide() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.slideGain.gain.setTargetAtTime(0, t, 0.06);
    this.sweepGain.gain.setTargetAtTime(0, t, 0.04);
  }

  // Benturan granit: impact 0..600 (kecepatan relatif).
  stoneHit(impact) {
    if (!this.ctx || this.muted) return;
    const strength = Math.min(1, impact / 420);
    if (strength < 0.04) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2100 + strength * 900, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.07);
    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.32 * strength, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(oscGain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.13);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.#noiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 3200;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.2 * strength, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    noise.connect(filter).connect(noiseGain).connect(this.master);
    noise.start(t, Math.random());
    noise.stop(t + 0.07);
  }

  throwWhoosh() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.#noiseBuffer();
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(1500, t + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(t, Math.random());
    noise.stop(t + 0.4);
  }

  // Nada skor / akhir end: dua nada naik yang hangat.
  scoreChime(points) {
    if (!this.ctx || this.muted) return;
    const notes = points > 0 ? [523.25, 659.25, 783.99] : [392, 329.63];
    notes.forEach((freq, i) => {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }
}
