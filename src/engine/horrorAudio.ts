/**
 * Procedural Binaural Horror Audio Engine (Web Audio API)
 * Zero external MP3 dependencies — 100% real-time spatialized sound synthesis:
 * - Deep shaft drone & 50Hz fluorescent ballast buzz
 * - Metallic elevator cable groans, hydraulic door hiss, pneumatic slams
 * - Haunted brass floor chime (detunes & drops darker deeper underground)
 * - Stereo-panned footsteps, water splashes, whispers, VHS static & slams
 * - Adaptive heartbeat tied dynamically to player tension (dread)
 */

class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private buzzOsc: OscillatorNode | null = null;
  private buzzGain: GainNode | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private heartbeatTimer: number | null = null;
  private muted = false;
  private unlocked = false;
  private currentDread = 0.15;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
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

    // Build reusable 2-second white/pinkish noise buffer
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    this.setupAmbience();
    this.startHeartbeatLoop();
    this.unlocked = true;
  }

  private setupAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    // Sub-bass elevator shaft rumble
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.16;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 115;

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 38;

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 51.4; // Eerie tritone-ish beat

    this.droneOsc1.connect(droneFilter);
    this.droneOsc2.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc1.start();
    this.droneOsc2.start();

    // 50Hz / 100Hz Fluorescent ballast hum
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = 0.025;
    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 120;
    buzzFilter.Q.value = 2.4;

    this.buzzOsc = this.ctx.createOscillator();
    this.buzzOsc.type = 'sawtooth';
    this.buzzOsc.frequency.value = 59.5;
    this.buzzOsc.connect(buzzFilter);
    buzzFilter.connect(this.buzzGain);
    this.buzzGain.connect(this.masterGain);
    this.buzzOsc.start();

    // Continuous subtle analog hiss/static bed
    this.staticGain = this.ctx.createGain();
    this.staticGain.gain.value = 0.015;
    const staticFilter = this.ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 1800;
    staticFilter.Q.value = 0.8;

    this.staticSource = this.ctx.createBufferSource();
    this.staticSource.buffer = this.noiseBuffer;
    this.staticSource.loop = true;
    this.staticSource.connect(staticFilter);
    staticFilter.connect(this.staticGain);
    this.staticGain.connect(this.masterGain);
    this.staticSource.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateAtmosphere(mode: string, dread: number, moving: boolean): void {
    this.currentDread = dread;
    if (!this.ctx || !this.droneGain || !this.droneOsc1 || !this.buzzGain || !this.staticGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const baseDrone = moving ? 0.36 : 0.14 + dread * 0.22;
    this.droneGain.gain.setTargetAtTime(baseDrone, now, 0.35);

    const dronePitch = moving ? 46 : mode === 'void' ? 30 : mode === 'machinery' ? 34 : 38 - dread * 4;
    this.droneOsc1.frequency.setTargetAtTime(dronePitch, now, 0.45);

    const buzzTarget = mode === 'lobby' ? 0.04 : mode === 'mirrors' ? 0.032 : mode === 'archive' ? 0.02 : 0.008;
    this.buzzGain.gain.setTargetAtTime(buzzTarget * (0.7 + dread * 0.6), now, 0.3);

    const staticTarget = mode === 'archive' ? 0.075 + dread * 0.08 : mode === 'void' ? 0.04 + dread * 0.06 : 0.012 + dread * 0.03;
    this.staticGain.gain.setTargetAtTime(staticTarget, now, 0.25);
  }

  private startHeartbeatLoop(): void {
    if (this.heartbeatTimer !== null) return;
    const tick = () => {
      if (this.ctx && !this.muted && this.currentDread > 0.32 && this.ctx.state === 'running') {
        const vol = Math.min(0.45, (this.currentDread - 0.3) * 0.62);
        this.playHeartbeatThump(vol);
      }
      const bpm = 58 + this.currentDread * 76;
      const interval = Math.max(410, Math.round((60 / bpm) * 1000));
      this.heartbeatTimer = window.setTimeout(tick, interval);
    };
    this.heartbeatTimer = window.setTimeout(tick, 900);
  }

  private playHeartbeatThump(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const beat = (offset: number, freq: number, gainAmt: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.14);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(gainAmt, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };

    beat(0, 72, volume);
    beat(0.19, 60, volume * 0.72);
  }

  public playButtonClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1400 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 320 : 180, now + 0.035);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playElevatorChime(depthFactor = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Classic warm brass chime, progressively detuned deeper down
    const detune = -depthFactor * 140;
    const f1 = 1046 * Math.pow(2, detune / 1200);
    const f2 = 784 * Math.pow(2, (detune - depthFactor * 60) / 1200);

    const strike = (freq: number, offset: number, dur: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const harm = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      harm.type = 'triangle';
      osc.frequency.value = freq;
      harm.frequency.value = freq * 2.01;
      const hGain = this.ctx.createGain();
      hGain.gain.value = 0.14;

      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.24, now + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      osc.connect(g);
      harm.connect(hGain);
      hGain.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      harm.start(now + offset);
      osc.stop(now + offset + dur + 0.05);
      harm.stop(now + offset + dur + 0.05);
    };

    strike(f1, 0, 1.35);
    strike(f2, 0.24, 1.85);
  }

  public playDoorSlide(opening: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Hydraulic steel scrape
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(opening ? 340 : 480, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 220 : 180, now + 0.9);
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.12);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.02);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.08);

    // Heavy mechanical lock thud at end of closing
    if (!opening) {
      this.playMetalThud(0.84, 0.34, 0);
    }
  }

  public playMetalThud(delay = 0, volume = 0.45, pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.28);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(g);
    g.connect(panner);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playCableCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.linearRampToValueAtTime(64, now + 0.7);
    osc.frequency.linearRampToValueAtTime(124, now + 1.2);

    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 6.5;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.4);
  }

  public playFootstep(pan: number, wet = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = wet ? 920 : 280;
    filter.Q.value = wet ? 1.4 : 2.1;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(wet ? 0.26 : 0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (wet ? 0.28 : 0.14));

    src.connect(filter);
    filter.connect(g);
    g.connect(panner);
    src.start(now);
    src.stop(now + 0.3);
  }

  public playWhisperBurst(pan = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1100, now);
    formant.frequency.linearRampToValueAtTime(680, now + 0.45);
    formant.frequency.linearRampToValueAtTime(1650, now + 0.9);
    formant.Q.value = 5.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    src.connect(formant);
    formant.connect(g);
    g.connect(panner);
    src.start(now);
    src.stop(now + 1.1);
  }

  public playHorrorStinger(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Dissonant metallic screech + sub drop
    const freqs = [185, 196, 523.25, 554.37];
    freqs.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 1.35);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = idx < 2 ? 420 : 1900;
      filter.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.5);
    });

    // Sub punch
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.7);
    sg.gain.setValueAtTime(0.55 * intensity, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.9);
  }

  public playAlarmBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1480 + (i % 2) * 90;
      g.gain.setValueAtTime(0.001, now + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.22, now + i * 0.14 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.13);
    }
  }

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineActive = false;

  public startEngine(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.engineActive) return;
    const now = this.ctx.currentTime;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.001, now);
    this.engineGain.gain.linearRampToValueAtTime(0.18, now + 0.35);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.8;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 54;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 27; // deep classic ZMZ low-end thrum

    this.engineOsc1.connect(filter);
    this.engineOsc2.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineActive = true;
  }

  public updateEngine(speedKmh: number, boosting: boolean): void {
    if (!this.ctx || !this.engineActive || !this.engineOsc1 || !this.engineOsc2 || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    // Simulate 5-speed gearbox RPM curve (classic Volga + tuned 5th highway gear)
    const s = Math.max(0, Math.min(245, speedKmh));
    const gear = s < 42 ? 1 : s < 86 ? 2 : s < 132 ? 3 : s < 178 ? 4 : 5;
    const gearStart = gear === 1 ? 0 : gear === 2 ? 40 : gear === 3 ? 84 : gear === 4 ? 130 : 174;
    const gearSpan = gear === 1 ? 46 : gear === 2 ? 48 : gear === 3 ? 50 : gear === 4 ? 52 : 76;
    const rpmNorm = Math.min(1, Math.max(0, (s - gearStart) / gearSpan));
    const baseFreq = 46 + rpmNorm * 88 + (boosting ? 34 : 0);

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.055);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.055);
    this.engineGain.gain.setTargetAtTime(boosting ? 0.30 : 0.14 + rpmNorm * 0.09, now, 0.075);
  }

  public playNitroBurst(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.38);
    filter.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.3, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.66);
  }

  public playNearMiss(combo = 1): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const topF = Math.min(2600, 1200 + combo * 180);
    filter.frequency.setValueAtTime(topF, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.24);
    filter.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.28);

    // Subtle crisp harmonic ping scaled by combo
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    const base = Math.min(1320, 580 + combo * 95);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.11);
    og.gain.setValueAtTime(0.09, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, now + i * 0.045);
      g.gain.linearRampToValueAtTime(0.16, now + i * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.2);
    });
  }

  public playRadioSquelch(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2100;
    filter.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.13);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1650, now + 0.02);
    osc.frequency.setValueAtTime(1920, now + 0.065);
    og.gain.setValueAtTime(0.06, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now + 0.02);
    osc.stop(now + 0.12);
  }

  public playThunder(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 1.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.85);
  }

  public playGearShift(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playGpsChime(ok = true): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = ok ? [880, 1174.66] : [520, 390];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = now + idx * 0.085;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    this.playMetalThud(0, 0.85, 0);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.48);
  }

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenTimer: number | null = null;
  private sirenHigh = false;

  public startPoliceSiren(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.sirenOsc) return;
    const now = this.ctx.currentTime;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.setValueAtTime(0.001, now);
    this.sirenGain.gain.linearRampToValueAtTime(this.muted ? 0 : 0.085, now + 0.45);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 980;
    filter.Q.value = 1.4;

    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    this.sirenOsc.connect(filter);
    filter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    this.sirenTimer = window.setInterval(() => {
      if (!this.ctx || !this.sirenOsc) return;
      this.sirenHigh = !this.sirenHigh;
      this.sirenOsc.frequency.setTargetAtTime(this.sirenHigh ? 880 : 620, this.ctx.currentTime, 0.09);
    }, 520);
  }

  public fadePoliceSiren(volume: number): void {
    if (!this.ctx || !this.sirenGain) return;
    this.sirenGain.gain.setTargetAtTime(this.muted ? 0 : Math.max(0, Math.min(0.14, volume)), this.ctx.currentTime, 0.25);
  }

  public stopPoliceSiren(): void {
    if (this.sirenTimer !== null) {
      window.clearInterval(this.sirenTimer);
      this.sirenTimer = null;
    }
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
      } catch {
        // ignore
      }
      this.sirenOsc = null;
    }
    this.sirenGain = null;
  }

  public stopEngine(): void {
    this.stopPoliceSiren();
    if (!this.engineActive) return;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
    } catch {
      // ignore already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineActive = false;
  }

  public dispose(): void {
    this.stopEngine();
    this.stopPoliceSiren();
    if (this.heartbeatTimer !== null) {
      window.clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const horrorAudio = new HorrorAudioEngine();
