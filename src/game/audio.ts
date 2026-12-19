export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private droneGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private muted = false;
  private initialized = false;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(this.ctx.destination);

    // Precompute white noise buffer
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 1.5;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Procedural indoor wooden house reverb impulse
    const irLen = Math.floor(sampleRate * 1.15);
    const irBuf = this.ctx.createBuffer(2, irLen, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = irBuf.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const env = Math.pow(1 - i / irLen, 2.8);
        d[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = irBuf;
    const revGain = this.ctx.createGain();
    revGain.gain.value = 0.42;
    this.reverbNode.connect(revGain);
    revGain.connect(this.masterGain);

    this.startDrone();
    this.initialized = true;
  }

  private startDrone() {
    if (!this.ctx || !this.masterGain) return;
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.08;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 130;
    this.droneGain.connect(lp);
    lp.connect(this.masterGain);

    const freqs = [41.2, 43.65, 61.7]; // unsettling tritone-ish low house hum
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = f < 50 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = f < 50 ? 0.28 : 0.14;
      osc.connect(g);
      g.connect(this.droneGain);
      osc.start();
      this.droneOscs.push(osc);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  public setAmbientIntensity(level: number) {
    if (!this.droneGain || !this.ctx) return;
    this.droneGain.gain.setTargetAtTime(0.05 + level * 0.08, this.ctx.currentTime, 0.25);
  }

  public playGunshot() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || !this.reverbNode) return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass punch
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.85, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // 2. Sharp blast crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.24);
    bp.Q.value = 0.7;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.95, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    ng.connect(this.reverbNode);
    noise.start(now);
    noise.stop(now + 0.3);

    // 3. Metallic slide clack tail
    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(2100, now + 0.045);
    click.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.setValueAtTime(0.14, now + 0.045);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    click.connect(cg);
    cg.connect(this.masterGain);
    click.start(now + 0.04);
    click.stop(now + 0.1);
  }

  public playDryFire() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playReload() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const clack = (t: number, freq: number, dur: number, gain: number) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, now + t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.45, now + t + dur);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + dur);
      o.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      o.start(now + t);
      o.stop(now + t + dur + 0.01);
    };

    clack(0.02, 720, 0.08, 0.22); // mag release
    clack(0.55, 580, 0.09, 0.28); // mag insert
    clack(0.95, 1180, 0.11, 0.24); // slide rack
  }

  public playFlashlightClick(on: boolean) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1900 : 1450, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 920 : 620, now + 0.028);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playFootstep(sprint: boolean) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitch = 0.86 + Math.random() * 0.28;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(34 * pitch, now + 0.085);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprint ? 0.24 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);

    // Subtle floorboard creak occasionally
    if (Math.random() < 0.22) {
      const creak = this.ctx.createOscillator();
      creak.type = 'sawtooth';
      const base = 240 + Math.random() * 140;
      creak.frequency.setValueAtTime(base, now + 0.02);
      creak.frequency.linearRampToValueAtTime(base * 0.72, now + 0.19);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = base * 2.2;
      bp.Q.value = 6;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.025, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      creak.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      creak.start(now + 0.02);
      creak.stop(now + 0.22);
    }
  }

  public playZombieHit(headshot: boolean) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = headshot ? 'bandpass' : 'lowpass';
    lp.frequency.value = headshot ? 1600 : 480;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.55 : 0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (headshot ? 0.16 : 0.11));
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.18);

    if (headshot) {
      // Crisp skull crunch snap
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520, now);
      o.frequency.exponentialRampToValueAtTime(95, now + 0.09);
      const og = this.ctx.createGain();
      og.gain.setValueAtTime(0.38, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      o.connect(og);
      og.connect(this.masterGain);
      o.start(now);
      o.stop(now + 0.12);
    }
  }

  public playZombieGroan(distance: number, aggressive = false) {
    if (!this.ctx || !this.masterGain || !this.reverbNode) return;
    const atten = Math.max(0.04, Math.min(1, 1 - distance / 24));
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = aggressive ? 105 + Math.random() * 25 : 68 + Math.random() * 22;
    const dur = aggressive ? 0.38 : 0.72;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * (aggressive ? 1.35 : 0.72), now + dur * 0.6);
    osc.frequency.linearRampToValueAtTime(base * 0.62, now + dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = aggressive ? 460 : 280;
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((aggressive ? 0.24 : 0.15) * atten, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playZombieDeath(distance: number) {
    if (!this.ctx || !this.masterGain) return;
    const atten = Math.max(0.15, Math.min(1, 1 - distance / 22));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24 * atten, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playPlayerHurt() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playWaveSting() {
    if (!this.ctx || !this.masterGain || !this.reverbNode) return;
    const now = this.ctx.currentTime;
    const notes = [82.4, 87.3]; // eerie minor second brassy swell
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n, now);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(160, now);
      lp.frequency.linearRampToValueAtTime(420, now + 0.6);
      lp.frequency.exponentialRampToValueAtTime(120, now + 2.0);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      g.connect(this.reverbNode);
      osc.start(now);
      osc.stop(now + 2.2);
    }
  }

  public playPickup(kind: 'ammo' | 'health') {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = kind === 'ammo' ? [520, 740] : [440, 660];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now + idx * 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.14);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(now + idx * 0.06);
      o.stop(now + idx * 0.06 + 0.16);
    });
  }

  public dispose() {
    for (const o of this.droneOscs) {
      try { o.stop(); } catch { /* noop */ }
    }
    this.droneOscs = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
