/**
 * Platform adapter isolating browser hardware/OS interactions.
 *
 * Future Capacitor integration points:
 * - Haptics: swap navigator.vibrate -> @capacitor/haptics
 * - KeepAwake: swap navigator.wakeLock -> @capacitor-community/keep-awake
 * - StatusBar: @capacitor/status-bar for light/dark theme sync
 * - Bluetooth Scale: future BLE GATT weight stream adapter
 */

export interface WakeLockHandle {
  active: boolean;
  supported: boolean;
  release: () => Promise<void>;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export const platformAdapter = {
  isWakeLockSupported(): boolean {
    if (typeof navigator === 'undefined') return false;
    return 'wakeLock' in navigator && Boolean(navigator.wakeLock);
  },

  async requestWakeLock(): Promise<WakeLockHandle> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) {
      return {
        active: false,
        supported: false,
        release: async () => {},
      };
    }

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      return {
        active: !sentinel.released,
        supported: true,
        release: async () => {
          try {
            if (!sentinel.released) {
              await sentinel.release();
            }
          } catch {
            // Safe fallback
          }
        },
      };
    } catch {
      return {
        active: false,
        supported: true,
        release: async () => {},
      };
    }
  },

  isVibrationSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  },

  vibrate(pattern: number | number[], enabled: boolean): boolean {
    if (!enabled || typeof navigator === 'undefined') return false;
    if (typeof navigator.vibrate === 'function') {
      try {
        return Boolean(navigator.vibrate(pattern));
      } catch {
        // Not supported or blocked
      }
    }
    return false;
  },

  /**
   * Triggers tuned short haptic pulses via the browser Vibration API:
   * - 'step': crisp 35ms pulse when transitioning to a new brew step
   * - 'wait-zero': crisp double pulse when a 'wait' step timer reaches 00:00
   * - 'complete': celebratory brew completion pattern
   */
  triggerHaptic(
    kind: 'step' | 'wait-zero' | 'complete',
    enabled: boolean
  ): boolean {
    const pattern: number | number[] =
      kind === 'step'
        ? 35
        : kind === 'wait-zero'
        ? [40, 30, 40]
        : [60, 40, 90];
    return this.vibrate(pattern, enabled);
  },

  playTone(
    kind: 'step' | 'countdown' | 'complete',
    enabled: boolean
  ): void {
    if (!enabled) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const playNote = (freq: number, startOffset: number, duration: number, peakGain = 0.08) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      if (kind === 'countdown') {
        playNote(523.25, 0, 0.12, 0.05); // Soft C5 tick
      } else if (kind === 'step') {
        playNote(587.33, 0, 0.18, 0.07); // D5
        playNote(880, 0.12, 0.25, 0.06); // A5 warm interval
      } else if (kind === 'complete') {
        playNote(523.25, 0, 0.22, 0.08); // C5
        playNote(659.25, 0.16, 0.22, 0.08); // E5
        playNote(783.99, 0.32, 0.35, 0.08); // G5
        playNote(1046.5, 0.5, 0.5, 0.07); // C6 gentle resolve
      }
    } catch {
      // Audio playback blocked prior to user gesture
    }
  },

  speak(text: string, enabled: boolean): void {
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.96;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis unavailable
    }
  },

  stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  },

  syncThemeColorMeta(theme: 'light' | 'dark'): void {
    if (typeof document === 'undefined') return;
    const color = theme === 'dark' ? '#191411' : '#F5F0E7';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = color;
  },
};
