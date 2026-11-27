/**
 * Client-side audio helpers for UNMUTE.
 *
 * The Wispr Flow REST API requires base64-encoded, 16 kHz mono WAV audio
 * (max 25 MB / 6 minutes). Browsers record in webm/opus or mp4/aac, so we
 * decode the recording and resample it to a 16 kHz mono 16-bit PCM WAV
 * before sending it to our backend. This follows the official Wispr Flow
 * REST quickstart approach.
 */

export function pickRecordingMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      /* keep looking */
    }
  }
  return "";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result === "string" && result.includes(",")) {
        resolve(result.split(",")[1]);
      } else {
        reject(new Error("Failed to convert audio to base64"));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read audio data"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Decode any supported browser audio blob (webm/opus, mp4/aac, ogg) and
 * re-encode it as a 16 kHz mono 16-bit PCM WAV file.
 */
export async function decodeToWav16k(blob: Blob): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer();
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const ctx = new AC();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(arrayBuffer);
  } finally {
    ctx.close().catch(() => {});
  }

  if (audioBuffer.duration < 0.5) {
    throw new Error("recording-too-short");
  }

  const targetSampleRate = 16000;
  const newLength = Math.max(
    1,
    Math.floor(audioBuffer.length * (targetSampleRate / audioBuffer.sampleRate))
  );
  const offline = new OfflineAudioContext(1, newLength, targetSampleRate);
  const source = offline.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offline.destination);
  source.start(0);
  const rendered = await offline.startRendering();

  const numberOfChannels = 1;
  const dataLength = rendered.length * numberOfChannels * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  let offset = 0;
  writeString(offset, "RIFF");
  offset += 4;
  view.setUint32(offset, 36 + dataLength, true);
  offset += 4;
  writeString(offset, "WAVE");
  offset += 4;
  writeString(offset, "fmt ");
  offset += 4;
  view.setUint32(offset, 16, true); // PCM fmt chunk size
  offset += 4;
  view.setUint16(offset, 1, true); // PCM format
  offset += 2;
  view.setUint16(offset, numberOfChannels, true); // mono
  offset += 2;
  view.setUint32(offset, targetSampleRate, true);
  offset += 4;
  view.setUint32(offset, targetSampleRate * numberOfChannels * 2, true);
  offset += 4;
  view.setUint16(offset, numberOfChannels * 2, true);
  offset += 2;
  view.setUint16(offset, 16, true); // 16-bit
  offset += 2;
  writeString(offset, "data");
  offset += 4;
  view.setUint32(offset, dataLength, true);
  offset += 4;

  const channelData = rendered.getChannelData(0);
  for (let i = 0; i < rendered.length; i++) {
    const sample = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([view], { type: "audio/wav" });
}

export function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
