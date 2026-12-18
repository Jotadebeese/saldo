"use client";

/**
 * Delicate zero-asset acoustic marimba & porcelain chime engine.
 * Warm sine + gentle harmonic overtone cues inspired by iOS/Bevel haptics.
 */

const SFX_STORAGE_KEY = "saldo_sfx_enabled_v1";

let audioCtx: AudioContext | null = null;
let cachedEnabled: boolean | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!isSfxEnabled()) return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSfxEnabled(): boolean {
  if (typeof window === "undefined") return true;
  if (cachedEnabled !== null) return cachedEnabled;
  const saved = window.localStorage.getItem(SFX_STORAGE_KEY);
  cachedEnabled = saved === null ? true : saved === "1";
  return cachedEnabled;
}

export function setSfxEnabled(enabled: boolean): void {
  cachedEnabled = enabled;
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? "1" : "0");
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
      .userActivation;
    if (activation && !activation.hasBeenActive) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration environments
    }
  }
}

function playMarimbaNote(freq: number, gainPeak: number, durationSec: number, delaySec = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const t0 = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const gain = ctx.createGain();
  const harmonicGain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t0);

  harmonic.type = "sine";
  harmonic.frequency.setValueAtTime(freq * 2, t0);

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

  harmonicGain.gain.setValueAtTime(0.0001, t0);
  harmonicGain.gain.linearRampToValueAtTime(gainPeak * 0.16, t0 + 0.004);
  harmonicGain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec * 0.45);

  osc.connect(gain);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t0);
  harmonic.start(t0);
  osc.stop(t0 + durationSec + 0.02);
  harmonic.stop(t0 + durationSec + 0.02);
}

// Gentle warm pentatonic scale for numeric keypad taps
const SOFT_PENTATONIC = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];

export function playKeyThock(scaleIndex = 0): void {
  const freq = SOFT_PENTATONIC[Math.abs(scaleIndex) % SOFT_PENTATONIC.length] ?? 587.33;
  playMarimbaNote(freq, 0.055, 0.075);
  triggerHaptic(6);
}

export function playSwitchSnap(): void {
  playMarimbaNote(680, 0.038, 0.045);
  triggerHaptic(5);
}

export function playMascotChime(): void {
  playMarimbaNote(587.33, 0.06, 0.14, 0);
  playMarimbaNote(880.0, 0.055, 0.2, 0.065);
  triggerHaptic(10);
}

export function playExpensePop(): void {
  playMarimbaNote(493.88, 0.06, 0.09, 0);
  playMarimbaNote(392.0, 0.055, 0.13, 0.045);
  triggerHaptic(12);
}

export function playStampVictory(): void {
  // Calm Apple-Pay-like rising triad chime
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((f, idx) => {
    playMarimbaNote(f, 0.065, 0.24, idx * 0.06);
  });
  triggerHaptic([12, 30, 18]);
}

export function playCoinRain(count = 4): void {
  const notes = [587.33, 739.99, 880.0, 1174.66, 1318.51];
  for (let i = 0; i < Math.min(count, notes.length); i += 1) {
    playMarimbaNote(notes[i]!, 0.06, 0.28, i * 0.065);
  }
  triggerHaptic([10, 28, 12, 28, 20]);
}

// Legacy aliases preserved cleanly if referenced
export function playCoinClink(pitchMultiplier = 1): void {
  playMarimbaNote(880 * pitchMultiplier, 0.045, 0.12);
}

export function playHoldTick(progressRatio: number): void {
  playMarimbaNote(360 + progressRatio * 340, 0.03, 0.04);
}

export function playShakeRattle(): void {
  playMascotChime();
}
