const TARGET_INPUT_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

function downsampleToInt16(input: Float32Array, inputRate: number): Int16Array {
  const ratio = inputRate / TARGET_INPUT_RATE;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const clamped = Math.max(-1, Math.min(1, input[idx]));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

export interface MicCaptureController {
  setMuted: (muted: boolean) => void;
  stop: () => void;
}

export async function startMicCapture(
  onChunk: (base64Pcm: string, hasVoiceEnergy: boolean, level: number) => void,
  initialMuted: boolean,
): Promise<MicCaptureController> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('เบราว์เซอร์หรือ WebView นี้ไม่รองรับการใช้ไมโครโฟน กรุณาสลับไปใช้แท็บแชทพิมพ์ครับ');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const ctx = new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();

  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  let muted = initialMuted;

  processor.onaudioprocess = (ev) => {
    if (muted) return;
    const data = ev.inputBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) sumSq += data[i] * data[i];
    const rms = Math.sqrt(sumSq / data.length);
    const level = Math.min(1, rms * 6);
    const pcm16 = downsampleToInt16(data, ctx.sampleRate);
    onChunk(bytesToBase64(new Uint8Array(pcm16.buffer)), rms > 0.015, level);
  };

  source.connect(processor);
  processor.connect(ctx.destination);

  return {
    setMuted: (m) => { muted = m; },
    stop: () => {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void ctx.close().catch(() => {});
    },
  };
}

export interface PcmAudioPlayer {
  enqueueBase64: (b64: string) => void;
  stopAll: () => void;
  close: () => void;
}

export function createPcmPlayer(onSpeakingChange?: (speaking: boolean) => void): PcmAudioPlayer {
  let ctx: AudioContext | null = null;
  let nextPlayTime = 0;
  let speaking = false;
  const activeSources = new Set<AudioBufferSourceNode>();

  const setSpeaking = (next: boolean) => {
    if (speaking !== next) {
      speaking = next;
      onSpeakingChange?.(next);
    }
  };

  const ensureCtx = () => {
    if (!ctx) ctx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  };

  return {
    enqueueBase64: (b64) => {
      const audioCtx = ensureCtx();
      const int16 = base64ToInt16(b64);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 0x8000;
      const buf = audioCtx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
      buf.getChannelData(0).set(float32);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      const now = audioCtx.currentTime;
      const startAt = Math.max(now + 0.02, nextPlayTime);
      nextPlayTime = startAt + buf.duration;
      activeSources.add(src);
      setSpeaking(true);
      src.onended = () => {
        activeSources.delete(src);
        if (activeSources.size === 0) setSpeaking(false);
      };
      src.start(startAt);
    },
    stopAll: () => {
      activeSources.forEach((src) => {
        try { src.stop(); } catch { /* ignore */ }
      });
      activeSources.clear();
      nextPlayTime = 0;
      setSpeaking(false);
    },
    close: () => {
      activeSources.forEach((src) => {
        try { src.stop(); } catch { /* ignore */ }
      });
      activeSources.clear();
      setSpeaking(false);
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
