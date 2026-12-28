/**
 * Zero-dependency procedural Web Audio engine for Meridian Drive.
 * Generates subtle RPM-modulated engine hum, traffic wash, and outdoor breeze
 * without external audio assets. Initializes lazily on first user gesture.
 */
export interface AudioVolumes {
  master: number;
  engine: number;
  traffic: number;
  environment: number;
}

export class MeridianAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private envGain: GainNode | null = null;
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private volumes: AudioVolumes = { master: 0.7, engine: 0.65, traffic: 0.45, environment: 0.5 };
  private muted = false;
  private initialized = false;
  private disposed = false;

  public unlock = (): void => {
    if (this.disposed || typeof window === 'undefined') return;
    if (!this.initialized) {
      this.initGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  };

  private initGraph(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic synth (warm lowpass-filtered sawtooth + sub triangle)
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineFilter.Q.value = 2.2;
      this.engineFilter = engineFilter;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      this.engineGain = engineGain;

      const oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 54;
      const oscMainGain = ctx.createGain();
      oscMainGain.gain.value = 0.08;
      oscMain.connect(oscMainGain);
      oscMainGain.connect(engineFilter);
      oscMain.start();
      this.engineOscMain = oscMain;

      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 27;
      const oscSubGain = ctx.createGain();
      oscSubGain.gain.value = 0.14;
      oscSub.connect(oscSubGain);
      oscSubGain.connect(engineFilter);
      oscSub.start();
      this.engineOscSub = oscSub;

      // Shared soft filtered noise buffer for traffic hum & ambient breeze
      const sampleRate = ctx.sampleRate;
      const bufferLen = sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufferLen, sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferLen; i++) {
        const white = Math.random() * 2 - 1;
        // Gentle brownian noise for warm natural tone
        lastOut = (lastOut + 0.04 * white) / 1.04;
        data[i] = lastOut * 2.2;
      }

      const trafficSource = ctx.createBufferSource();
      trafficSource.buffer = noiseBuf;
      trafficSource.loop = true;
      const trafficFilter = ctx.createBiquadFilter();
      trafficFilter.type = 'bandpass';
      trafficFilter.frequency.value = 280;
      trafficFilter.Q.value = 0.7;
      const trafficGain = ctx.createGain();
      trafficGain.gain.value = 0;
      trafficSource.connect(trafficFilter);
      trafficFilter.connect(trafficGain);
      trafficGain.connect(master);
      trafficSource.start();
      this.trafficGain = trafficGain;

      const envSource = ctx.createBufferSource();
      envSource.buffer = noiseBuf;
      envSource.loop = true;
      const envFilter = ctx.createBiquadFilter();
      envFilter.type = 'lowpass';
      envFilter.frequency.value = 520;
      const envGain = ctx.createGain();
      envGain.gain.value = 0;
      envSource.connect(envFilter);
      envFilter.connect(envGain);
      envGain.connect(master);
      envSource.start();
      this.envGain = envGain;

      this.initialized = true;
      this.applyVolumes();
    } catch {
      // Audio unsupported or blocked
    }
  }

  public setVolumes(volumes: AudioVolumes): void {
    this.volumes = { ...volumes };
    this.applyVolumes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const targetMaster = this.muted ? 0 : this.volumes.master * 0.4;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.06);
  }

  public update(params: {
    rpm: number;
    maxRpm: number;
    speedKmh: number;
    throttleActive: boolean;
    engineRunning: boolean;
    trafficActiveCount: number;
    paused: boolean;
  }): void {
    if (!this.initialized || !this.ctx || !this.engineGain || !this.trafficGain || !this.envGain) {
      return;
    }
    const now = this.ctx.currentTime;

    if (params.paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.trafficGain.gain.setTargetAtTime(0, now, 0.08);
      this.envGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1, params.rpm / Math.max(1, params.maxRpm)));
    const engineTarget = params.engineRunning
      ? this.volumes.engine * (0.22 + rpmNorm * 0.58 + (params.throttleActive ? 0.16 : 0))
      : 0;
    this.engineGain.gain.setTargetAtTime(engineTarget, now, 0.06);

    const baseFreq = 46 + rpmNorm * 145;
    this.engineOscMain?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOscSub?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter?.frequency.setTargetAtTime(190 + rpmNorm * 580 + (params.throttleActive ? 180 : 0), now, 0.06);

    const trafficFactor = Math.min(1, params.trafficActiveCount / 14);
    this.trafficGain.gain.setTargetAtTime(this.volumes.traffic * 0.25 * trafficFactor, now, 0.2);

    const speedNorm = Math.min(1, params.speedKmh / 140);
    this.envGain.gain.setTargetAtTime(this.volumes.environment * (0.08 + speedNorm * 0.18), now, 0.2);
  }

  public dispose(): void {
    this.disposed = true;
    try {
      this.engineOscMain?.stop();
      this.engineOscSub?.stop();
      void this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}
