/**
 * 100% Asset-Free Procedural Web Audio SFX Engine.
 * Synthesizes gritty survival sound effects with zero external audio files.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainPeak: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainPeak: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSwing(): void {
    this.playNoise(0.14, 'bandpass', 520, 1.2, 0.14);
  }

  playGlassBreak(): void {
    this.playNoise(0.28, 'highpass', 2400, 0.8, 0.32);
    this.playTone('sine', 3400, 1800, 0.12, 0.09, 0.01);
    this.playTone('sine', 4200, 2600, 0.15, 0.07, 0.04);
    this.playTone('sine', 2900, 1500, 0.18, 0.06, 0.09);
  }

  playWoodHit(destroyed = false): void {
    this.playTone('triangle', 155, 58, 0.13, 0.28);
    this.playNoise(destroyed ? 0.3 : 0.14, 'bandpass', 720, 1.4, destroyed ? 0.34 : 0.22);
    if (destroyed) {
      this.playNoise(0.22, 'bandpass', 1200, 1.0, 0.2, 0.07);
    }
  }

  playMetalClank(): void {
    this.playTone('triangle', 680, 520, 0.16, 0.18);
    this.playTone('square', 1040, 890, 0.11, 0.07);
    this.playNoise(0.08, 'highpass', 1800, 1.5, 0.16);
  }

  playBrickHit(destroyed = false): void {
    this.playTone('sine', 105, 36, destroyed ? 0.26 : 0.16, 0.35);
    this.playNoise(destroyed ? 0.42 : 0.18, 'lowpass', 580, 0.9, destroyed ? 0.38 : 0.24);
  }

  playExplosion(): void {
    this.playTone('sine', 125, 22, 0.95, 0.55);
    this.playNoise(1.15, 'lowpass', 420, 0.6, 0.52);
    this.playNoise(0.55, 'bandpass', 900, 0.8, 0.28, 0.05);
  }

  playBuild(): void {
    // Crisp double hammer-on-wood strike
    this.playTone('triangle', 180, 85, 0.08, 0.24, 0);
    this.playNoise(0.06, 'bandpass', 950, 1.8, 0.18, 0);
    this.playTone('triangle', 205, 92, 0.09, 0.26, 0.11);
    this.playNoise(0.07, 'bandpass', 1050, 1.8, 0.2, 0.11);
  }

  playDoor(): void {
    this.playTone('triangle', 140, 95, 0.09, 0.16);
    this.playNoise(0.07, 'bandpass', 600, 2.0, 0.1);
  }

  playLoot(): void {
    this.playTone('sine', 520, 680, 0.08, 0.12, 0);
    this.playTone('sine', 780, 940, 0.1, 0.12, 0.07);
  }

  playZombieHit(killed = false): void {
    this.playTone('sawtooth', 120, 48, 0.14, 0.22);
    this.playNoise(0.12, 'lowpass', 620, 1.0, 0.24);
    if (killed) {
      this.playTone('sawtooth', 95, 38, 0.28, 0.16, 0.05);
    }
  }

  playZombieGroan(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 82 + Math.random() * 24;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.72, now + 0.55);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  playPlayerHurt(): void {
    this.playTone('sine', 95, 34, 0.22, 0.42);
    this.playNoise(0.16, 'lowpass', 420, 1.0, 0.26);
  }

  playFootstep(indoors: boolean, sprinting: boolean, crouching: boolean): void {
    if (crouching) {
      this.playNoise(0.04, 'lowpass', 320, 0.8, 0.025);
      return;
    }
    const vol = sprinting ? 0.1 : 0.055;
    if (indoors) {
      // Warm hollow wooden floorboard thud
      this.playTone('triangle', 120, 62, 0.06, vol * 1.1);
      this.playNoise(0.045, 'bandpass', 480, 1.2, vol * 0.5);
    } else {
      // Crisp tarmac / gravel crunch
      this.playNoise(0.05, 'bandpass', 920, 0.9, vol);
      this.playTone('sine', 88, 45, 0.045, vol * 0.6);
    }
  }

  playNightWindGust(): void {
    this.playNoise(1.4, 'bandpass', 260 + Math.random() * 140, 2.2, 0.04);
  }

  playBowRelease(): void {
    // Crisp bowstring twang + arrow whoosh
    this.playTone('triangle', 220, 115, 0.14, 0.2);
    this.playNoise(0.12, 'bandpass', 1650, 1.4, 0.15, 0.02);
  }

  playCrossbowFire(): void {
    // Sharp mechanical trigger snap + high-speed bolt zip
    this.playTone('square', 480, 190, 0.06, 0.14, 0);
    this.playNoise(0.11, 'highpass', 2200, 1.2, 0.2, 0.01);
  }

  playShotgunBlast(): void {
    // Booming 12-gauge British double-barrel thunder + low punch
    this.playTone('sine', 160, 28, 0.42, 0.55, 0);
    this.playNoise(0.55, 'lowpass', 950, 0.7, 0.55, 0);
    this.playNoise(0.24, 'bandpass', 1800, 0.9, 0.36, 0.02);
    // Subtle breech clack after firing
    this.playTone('triangle', 620, 440, 0.06, 0.1, 0.32);
  }

  playEmptyClick(): void {
    this.playTone('square', 920, 620, 0.035, 0.12);
  }

  playHeadshot(): void {
    this.playTone('triangle', 840, 320, 0.09, 0.22);
    this.playNoise(0.08, 'highpass', 1400, 1.2, 0.18);
  }

  playThunder(): void {
    this.playTone('sine', 68, 22, 1.4, 0.35, 0.25);
    this.playNoise(1.6, 'lowpass', 240, 0.7, 0.34, 0.25);
  }

  playCarAlarmBeep(): void {
    this.playTone('sawtooth', 760, 740, 0.18, 0.12, 0);
    this.playTone('sawtooth', 580, 560, 0.18, 0.12, 0.22);
  }

  playMolotovBurst(): void {
    this.playGlassBreak();
    this.playNoise(0.85, 'lowpass', 620, 0.7, 0.38, 0.04);
    this.playTone('sine', 135, 38, 0.45, 0.28, 0.03);
  }

  playRadioStatic(): void {
    this.playNoise(0.32, 'bandpass', 2200, 1.8, 0.16, 0);
    this.playTone('sine', 1050, 980, 0.08, 0.06, 0.06);
    this.playNoise(0.22, 'bandpass', 1800, 1.5, 0.12, 0.28);
  }

  updateRainAmbience(intensity: number, indoors: boolean): void {
    if (this.muted || intensity <= 0.01) {
      if (this.rainGain && this.ctx) {
        this.rainGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;

    if (!this.rainGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();

      this.rainFilter = filter;
      this.rainGain = gain;
    }

    if (this.rainFilter && this.rainGain) {
      // Muffle rain warmly when sheltered indoors!
      const targetFreq = indoors ? 420 : 1850;
      const targetVol = intensity * (indoors ? 0.025 : 0.065);
      this.rainFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.2);
      this.rainGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.25);
    }
  }

  /** Subtle low-HP heartbeat double-thump ("lub-dub") */
  playHeartbeat(): void {
    this.playTone('sine', 62, 34, 0.12, 0.16, 0);
    this.playTone('sine', 54, 30, 0.14, 0.12, 0.18);
  }

  /** Crisp tactical hit-confirm tick (higher metallic ping on headshot) */
  playHitConfirm(headshot: boolean): void {
    if (headshot) {
      this.playTone('triangle', 1240, 1680, 0.09, 0.14, 0);
    } else {
      this.playTone('triangle', 760, 480, 0.045, 0.08, 0);
    }
  }
}

export const sfx = new SoundEngine();
