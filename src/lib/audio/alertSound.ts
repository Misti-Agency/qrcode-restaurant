"use client";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {
      // Browser requires user gesture first
    });
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume = 0.22,
  type: OscillatorType = "sine"
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function unlockAlertAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    playTone(ctx, 880, 0, 0.08, 0.05, "sine");
  } catch {
    // ignore
  }
}

export function playAlertChime(
  kind: "new_order" | "kitchen_new" | "order_ready" | "waiter_call"
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (kind === "new_order") {
      // Pleasant Cashier ding-dong
      playTone(ctx, 880, 0, 0.18, 0.24, "triangle");
      playTone(ctx, 1174.66, 0.16, 0.28, 0.24, "triangle");
    } else if (kind === "kitchen_new") {
      // Clear Kitchen double-ping
      playTone(ctx, 783.99, 0, 0.16, 0.26, "square");
      playTone(ctx, 1046.5, 0.15, 0.26, 0.24, "triangle");
    } else if (kind === "order_ready") {
      // Ascending chime for Waiter pickup
      playTone(ctx, 659.25, 0, 0.14, 0.22, "triangle");
      playTone(ctx, 880, 0.12, 0.14, 0.22, "triangle");
      playTone(ctx, 1318.5, 0.24, 0.26, 0.24, "triangle");
    } else {
      // Waiter bell double ring
      playTone(ctx, 987.77, 0, 0.14, 0.24, "sine");
      playTone(ctx, 987.77, 0.18, 0.2, 0.24, "sine");
    }
  } catch {
    // ignore playback errors
  }
}
