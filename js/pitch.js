// Detekcja wysokości dźwięku algorytmem YIN (de Cheveigné & Kawahara, 2002).
// Działa na jednej ramce próbek z mikrofonu i zwraca częstotliwość podstawową albo null.

export function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

export function yin(buf, sampleRate, minFreq, maxFreq, threshold = 0.15) {
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  const tauMax = Math.min(Math.ceil(sampleRate / minFreq), Math.floor(buf.length / 2));
  if (tauMax <= tauMin + 2) return null;
  const W = buf.length - tauMax;
  const d = new Float32Array(tauMax + 1);

  // 1) funkcja różnicowa
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0;
    for (let j = 0; j < W; j++) {
      const x = buf[j] - buf[j + tau];
      sum += x * x;
    }
    d[tau] = sum;
  }
  // 2) skumulowana, znormalizowana średnia różnica
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += d[tau];
    d[tau] = running ? (d[tau] * tau) / running : 1;
  }
  // 3) pierwsze minimum poniżej progu (chroni przed błędem oktawy w dół)
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (d[t] < threshold) {
      while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // 4) interpolacja paraboliczna dla precyzji poniżej jednej próbki
  let better = tau;
  if (tau > 1 && tau < tauMax) {
    const a = d[tau - 1], b = d[tau], c = d[tau + 1];
    const den = a + c - 2 * b;
    if (den) better = tau + (a - c) / (2 * den);
  }
  return { freq: sampleRate / better, clarity: 1 - d[tau] };
}

// Nasłuch mikrofonu: woła onFrame({ freq|null, level }) ~25 razy na sekundę.
export class PitchListener {
  constructor(ctx, { minFreq, maxFreq, onFrame }) {
    this.ctx = ctx;
    this.minFreq = minFreq;
    this.maxFreq = maxFreq;
    this.onFrame = onFrame;
    this.running = false;
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    this.buf = new Float32Array(this.analyser.fftSize);
    this.source.connect(this.analyser);
    this.running = true;
    this.timer = setInterval(() => this.tick(), 40);
  }

  setRange(minFreq, maxFreq) {
    this.minFreq = minFreq;
    this.maxFreq = maxFreq;
  }

  tick() {
    if (!this.running) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    const level = rms(this.buf);
    let freq = null;
    if (level > 0.008) {
      const r = yin(this.buf, this.ctx.sampleRate, this.minFreq, this.maxFreq);
      if (r && r.clarity > 0.8) freq = r.freq;
    }
    this.onFrame({ freq, level });
  }

  stop() {
    this.running = false;
    clearInterval(this.timer);
    try { this.source && this.source.disconnect(); } catch (e) { /* już odłączony */ }
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}
