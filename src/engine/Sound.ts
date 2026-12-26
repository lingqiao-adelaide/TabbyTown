/**
 * Small sound effects made in code, so no recordings are needed. Everything
 * is built from filtered noise and simple tones.
 */
export class Sound {
  enabled = true;
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private motorNodes: Record<'level' | 'road' | 'hiss' | 'engine', AudioParam> | null = null;
  private brookLevel: AudioParam | null = null;
  private purrNodes: { gain: GainNode; stop: () => void } | null = null;

  /** Browsers only allow sound after a click, so call this from one. */
  unlock(): void {
    this.context ??= new AudioContext();
    void this.context.resume();
  }

  suspend(): void {
    this.motor(0, 0);
    this.brook(0);
    this.purr(false);
    void this.context?.suspend();
  }

  meow(sad: boolean, loudness = 1): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    const length = sad ? 0.85 : 0.6;
    const base = (sad ? 470 : 560) * (0.94 + Math.random() * 0.12);
    const voice = c.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(base * 0.8, t);
    voice.frequency.linearRampToValueAtTime(base * 1.25, t + length * 0.3);
    voice.frequency.linearRampToValueAtTime(base * (sad ? 0.6 : 0.85), t + length);
    const vibrato = c.createOscillator();
    vibrato.frequency.value = 7;
    const depth = c.createGain();
    depth.gain.value = 9;
    vibrato.connect(depth).connect(voice.frequency);
    // Two mouth resonances slide from "mee" to "ow".
    const out = this.envelope(t, 0.05, length, 0.22 * loudness);
    for (const [from, to, q, level] of [[700, 1050, 5, 1], [2500, 1300, 7, 0.7]] as const) {
      const formant = c.createBiquadFilter();
      formant.type = 'bandpass';
      formant.Q.value = q;
      formant.frequency.setValueAtTime(from, t);
      formant.frequency.linearRampToValueAtTime(to, t + length * 0.7);
      const gain = c.createGain();
      gain.gain.value = level;
      voice.connect(formant).connect(gain).connect(out);
    }
    for (const o of [voice, vibrato]) {
      o.start(t);
      o.stop(t + length + 0.05);
    }
  }

  /** Soft steps, licks, crunches and scratches: a short burst of filtered noise. */
  burst(frequency: number, length: number, volume: number, q = 1): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    const source = c.createBufferSource();
    source.buffer = this.noiseBuffer(c);
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency * (0.9 + Math.random() * 0.2);
    filter.Q.value = q;
    source.connect(filter).connect(this.envelope(t, 0.004, length, volume));
    source.start(t, Math.random());
    source.stop(t + length + 0.02);
  }

  crash(): void {
    const c = this.ready();
    if (!c) return;
    this.burst(3200, 0.25, 0.5, 0.6);
    for (let i = 0; i < 7; i++) {
      const t = c.currentTime + Math.random() * 0.28;
      const ping = c.createOscillator();
      ping.frequency.value = 1800 + Math.random() * 3800;
      ping.connect(this.envelope(t, 0.002, 0.12 + Math.random() * 0.2, 0.05));
      ping.start(t);
      ping.stop(t + 0.4);
    }
  }

  /** A deep bark: a rough voice that drops, with breath in it. */
  bark(loudness = 1): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    const base = 215 * (0.92 + Math.random() * 0.16);
    const out = this.envelope(t, 0.012, 0.2, 0.55 * loudness);
    this.voice(c, t, 0.24, [[base * 0.8, 0], [base * 1.7, 0.035], [base * 0.75, 0.2]], [[480, 3, 1], [980, 4, 0.8], [2100, 5, 0.3]], out);
    this.burst(900, 0.13, 0.16 * loudness, 0.8);
  }

  growl(loudness = 1): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    const out = this.envelope(t, 0.12, 0.95, 0.5 * loudness);
    const flutter = c.createGain();
    flutter.gain.value = 0.55;
    const beat = c.createOscillator();
    beat.frequency.value = 27;
    const depth = c.createGain();
    depth.gain.value = 0.45;
    beat.connect(depth).connect(flutter.gain);
    beat.start(t);
    beat.stop(t + 1.2);
    flutter.connect(out);
    this.voice(c, t, 1.1, [[74, 0], [96, 0.4], [70, 1.05]], [[260, 2, 1], [620, 3, 0.7], [1500, 3, 0.2]], flutter);
  }

  /** A throat: a buzzing tone that moves through `pitch` [hertz, seconds] and rings in `mouth` [hertz, sharpness, volume]. */
  private voice(c: AudioContext, t: number, length: number, pitch: [number, number][], mouth: [number, number, number][], out: AudioNode): void {
    const voice = c.createOscillator();
    voice.type = 'sawtooth';
    pitch.forEach(([hertz, at], i) => (i ? voice.frequency.linearRampToValueAtTime(hertz, t + at) : voice.frequency.setValueAtTime(hertz, t)));
    for (const [hertz, q, volume] of mouth) {
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hertz;
      filter.Q.value = q;
      const gain = c.createGain();
      gain.gain.value = volume;
      voice.connect(filter).connect(gain).connect(out);
    }
    voice.start(t);
    voice.stop(t + length + 0.1);
  }

  /** The nearest car: tyres on the road, and an engine under it. Call it all the time. */
  motor(loudness: number, speed: number): void {
    if (!this.enabled) loudness = 0;
    const c = this.enabled ? this.ready() : this.motorNodes && this.context;
    if (!c || (loudness < 0.004 && !this.motorNodes)) return;
    if (!this.motorNodes) {
      const tyres = c.createBufferSource();
      tyres.buffer = this.noiseBuffer(c);
      tyres.loop = true;
      const hiss = c.createBiquadFilter();
      hiss.type = 'lowpass';
      const engine = c.createOscillator();
      engine.type = 'sawtooth';
      const muffler = c.createBiquadFilter();
      muffler.type = 'lowpass';
      muffler.frequency.value = 210;
      const level = c.createGain();
      level.gain.value = 0;
      const [road, hum] = [c.createGain(), c.createGain()];
      tyres.connect(hiss).connect(road).connect(level);
      engine.connect(muffler).connect(hum).connect(level);
      level.connect(c.destination);
      hum.gain.value = 0.16;
      tyres.start();
      engine.start();
      this.motorNodes = { level: level.gain, road: road.gain, hiss: hiss.frequency, engine: engine.frequency };
    }
    const { level, road, hiss, engine } = this.motorNodes;
    const t = c.currentTime;
    level.setTargetAtTime(loudness * 0.55, t, 0.12);
    road.setTargetAtTime(Math.min(1, speed / 8) * 0.5, t, 0.15);
    hiss.setTargetAtTime(260 + speed * 85, t, 0.15);
    engine.setTargetAtTime(34 + (speed % 4.2) * 9 + speed * 3, t, 0.18);
  }

  /** Falling water nearby, from 0 to 1. */
  brook(loudness: number): void {
    if (!this.enabled) loudness = 0;
    const c = this.enabled ? this.ready() : this.brookLevel && this.context;
    if (!c || (loudness < 0.004 && !this.brookLevel)) return;
    if (!this.brookLevel) {
      const level = c.createGain();
      level.gain.value = 0;
      level.connect(c.destination);
      for (const [hertz, q, rate, volume] of [[620, 0.7, 0.9, 0.5], [2300, 0.9, 1, 0.32]] as const) {
        const drops = c.createBufferSource();
        drops.buffer = this.noiseBuffer(c);
        drops.loop = true;
        drops.playbackRate.value = rate;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = hertz;
        filter.Q.value = q;
        const gain = c.createGain();
        gain.gain.value = volume;
        drops.connect(filter).connect(gain).connect(level);
        drops.start();
      }
      this.brookLevel = level.gain;
    }
    this.brookLevel.setTargetAtTime(loudness * 0.16, c.currentTime, 0.2);
  }

  /** Something light drops into a metal bin. */
  clank(): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    this.burst(900, 0.12, 0.3, 1.5);
    for (const [hertz, volume, length] of [[410, 0.1, 0.35], [983, 0.06, 0.25], [1720, 0.03, 0.16]] as const) {
      const ring = c.createOscillator();
      ring.frequency.value = hertz;
      ring.connect(this.envelope(t, 0.002, length, volume));
      ring.start(t);
      ring.stop(t + length + 0.3);
    }
  }

  splash(): void {
    if (!this.ready()) return;
    this.burst(700, 0.35, 0.6, 0.6);
    this.burst(2600, 0.7, 0.3, 0.5);
  }

  /** A car's horn: two notes at once. */
  hoot(loudness: number): void {
    const c = this.ready();
    if (!c || loudness < 0.01) return;
    for (const start of [0, 0.24]) {
      const t = c.currentTime + start;
      const out = this.envelope(t, 0.012, start ? 0.42 : 0.16, 0.14 * loudness);
      for (const hertz of [405, 508]) {
        const horn = c.createOscillator();
        horn.type = 'square';
        horn.frequency.value = hertz;
        const mouth = c.createBiquadFilter();
        mouth.type = 'lowpass';
        mouth.frequency.value = 1900;
        horn.connect(mouth).connect(out);
        horn.start(t);
        horn.stop(t + 0.7);
      }
    }
  }

  /** A dull bump, and tyres that squeal to a stop. */
  skid(): void {
    const c = this.ready();
    if (!c) return;
    const t = c.currentTime;
    const thud = c.createOscillator();
    thud.frequency.setValueAtTime(120, t);
    thud.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    thud.connect(this.envelope(t, 0.004, 0.22, 0.5));
    thud.start(t);
    thud.stop(t + 0.4);
    const tyres = c.createBufferSource();
    tyres.buffer = this.noiseBuffer(c);
    tyres.loop = true;
    const squeal = c.createBiquadFilter();
    squeal.type = 'bandpass';
    squeal.Q.value = 14;
    squeal.frequency.setValueAtTime(1500, t);
    squeal.frequency.linearRampToValueAtTime(950, t + 0.8);
    tyres.connect(squeal).connect(this.envelope(t + 0.03, 0.05, 0.85, 0.7));
    tyres.start(t);
    tyres.stop(t + 1.2);
  }

  purr(on: boolean): void {
    if (!on) {
      this.purrNodes?.stop();
      this.purrNodes = null;
      return;
    }
    const c = this.ready();
    if (!c || this.purrNodes) return;
    const source = c.createBufferSource();
    source.buffer = this.noiseBuffer(c);
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 190;
    const flutter = c.createGain();
    flutter.gain.value = 0.5;
    const beat = c.createOscillator();
    beat.type = 'sawtooth';
    beat.frequency.value = 24;
    const depth = c.createGain();
    depth.gain.value = 0.5;
    beat.connect(depth).connect(flutter.gain);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, c.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, c.currentTime + 1.2);
    source.connect(filter).connect(flutter).connect(gain).connect(c.destination);
    source.start();
    beat.start();
    this.purrNodes = {
      gain,
      stop: () => {
        const end = c.currentTime + 0.3;
        gain.gain.cancelScheduledValues(c.currentTime);
        gain.gain.setTargetAtTime(0, c.currentTime, 0.08);
        source.stop(end);
        beat.stop(end);
      },
    };
  }

  private ready(): AudioContext | null {
    return this.enabled && this.context?.state === 'running' ? this.context : null;
  }

  private envelope(t: number, attack: number, length: number, volume: number): GainNode {
    const c = this.context!;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.setTargetAtTime(0, t + length * 0.55, length * 0.16);
    gain.connect(c.destination);
    return gain;
  }

  private noiseBuffer(c: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return this.noise;
  }
}
