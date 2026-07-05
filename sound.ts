// Web Audio API Sound Synthesizer for high-quality, interactive UX sound feedback
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    // Standard and webkit support
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

export type SoundType = "click" | "like" | "comment" | "success" | "delete" | "error" | "laser" | "ambient_uplift" | "cosmic_ping" | "bass_drop" | "cinematic_swell" | "message_beep";

let isSilenced = false;

export function setSoundSilenced(silenced: boolean) {
  isSilenced = silenced;
}

export function playSound(type: SoundType) {
  if (isSilenced) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (type) {
      case "click": {
        // Crisp, tiny mechanical click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.03);

        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }

      case "like": {
        // Double sweet arpeggio / bubble pop
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.type = "sine";
        osc1.frequency.setValueAtTime(261.63, now); // C4
        osc1.frequency.exponentialRampToValueAtTime(523.25, now + 0.12); // C5

        osc2.type = "sine";
        osc2.frequency.setValueAtTime(329.63, now + 0.04); // E4
        osc2.frequency.exponentialRampToValueAtTime(659.25, now + 0.15); // E5

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.setValueAtTime(0.12, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        osc1.start(now);
        osc1.stop(now + 0.25);
        osc2.start(now + 0.04);
        osc2.stop(now + 0.25);
        break;
      }

      case "comment": {
        // Warm rising synthesizer swoop
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, now); // A3
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.25); // A5

        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.start(now);
        osc.stop(now + 0.3);
        break;
      }

      case "success": {
        // Uplifting ascending major triad arpeggio (C Major)
        const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.06);

          gain.gain.setValueAtTime(0.0, now + idx * 0.06);
          gain.gain.linearRampToValueAtTime(0.06, now + idx * 0.06 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.18);

          osc.start(now + idx * 0.06);
          osc.stop(now + idx * 0.06 + 0.2);
        });
        break;
      }

      case "delete": {
        // Quick low-pitch slide down
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.15);

        // Filter out harsh highs for sawtooth
        if (ctx.createBiquadFilter) {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(300, now);
          osc.disconnect(gain);
          osc.connect(filter);
          filter.connect(gain);
        }

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }

      case "error": {
        // Double alert tone (dissonant)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.type = "sawtooth";
        osc1.frequency.setValueAtTime(180, now);
        osc1.frequency.setValueAtTime(180, now + 0.1);

        osc2.type = "sawtooth";
        osc2.frequency.setValueAtTime(185, now);
        osc2.frequency.setValueAtTime(185, now + 0.1);

        if (ctx.createBiquadFilter) {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(400, now);
          osc1.disconnect(gain);
          osc2.disconnect(gain);
          osc1.connect(filter);
          osc2.connect(filter);
          filter.connect(gain);
        }

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.setValueAtTime(0.0, now + 0.08);
        gain.gain.setValueAtTime(0.08, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        osc1.start(now);
        osc1.stop(now + 0.25);
        osc2.start(now + 0.25);
        break;
      }

      case "laser": {
        // Quick high frequency futuristic chirp down
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1600, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.15);

        if (ctx.createBiquadFilter) {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(1000, now);
          osc.disconnect(gain);
          osc.connect(filter);
          filter.connect(gain);
        }

        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.start(now);
        osc.stop(now + 0.2);
        break;
      }

      case "ambient_uplift": {
        // Celestial rising swell with light vibration
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.8);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

        osc.start(now);
        osc.stop(now + 1.0);
        break;
      }

      case "cosmic_ping": {
        // High frequency delayed space ping
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(1500, now);
        osc.frequency.exponentialRampToValueAtTime(1400, now + 0.4);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

        osc.start(now);
        osc.stop(now + 0.6);
        break;
      }

      case "bass_drop": {
        // Deep sub-bass cinematic sweep (808 style)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(32, now + 1.2);

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);

        osc.start(now);
        osc.stop(now + 1.4);
        break;
      }

      case "cinematic_swell": {
        // Dramatic swelling detuned multi-oscillator chord
        const freqs = [196.00, 246.94, 293.66, 392.00]; // G3, B3, D4, G4
        freqs.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq - 1, now); // Detune slightly
          osc.frequency.linearRampToValueAtTime(freq + 1, now + 1.0);

          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.04, now + 0.4);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);

          osc.start(now);
          osc.stop(now + 1.2);
        });
        break;
      }

      case "message_beep": {
        // A nice pleasant 2-second pulsed notification synth beep
        const duration = 2.0;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now); // D5 pleasant tone

        // Pulse sound twice or three times during the 2 seconds
        gain.gain.setValueAtTime(0, now);
        // Pulse 1
        gain.gain.linearRampToValueAtTime(0.08, now + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        // Pulse 2
        gain.gain.linearRampToValueAtTime(0.08, now + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
        // Pulse 3
        gain.gain.linearRampToValueAtTime(0.08, now + 1.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

        osc.start(now);
        osc.stop(now + duration);
        break;
      }
    }
  } catch (e) {
    console.warn("Audio playback not supported or blocked by browser policies", e);
  }
}
