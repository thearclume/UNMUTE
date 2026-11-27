/**
 * Lightweight text-to-speech helper used for "listen to question / lesson"
 * buttons. Uses the browser's built-in Speech Synthesis so that listening
 * to content costs zero server bandwidth — important for low-bandwidth
 * government school networks.
 */

function pickVoice(): SpeechSynthesisVoice | null {
  try {
    const voices = window.speechSynthesis.getVoices() ?? [];
    return (
      voices.find((v) => v.lang === "en-IN") ||
      voices.find((v) => v.lang === "en-GB") ||
      voices.find((v) => v.lang?.toLowerCase().startsWith("en")) ||
      null
    );
  } catch {
    return null;
  }
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking(): void {
  if (!speechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speak(
  text: string,
  handlers?: { onEnd?: () => void; onError?: () => void }
): void {
  if (!speechSupported()) {
    handlers?.onError?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "en-IN";
  utterance.rate = 0.95;
  utterance.pitch = 1;
  if (handlers?.onEnd) utterance.onend = handlers.onEnd;
  if (handlers?.onError) utterance.onerror = handlers.onError;
  window.speechSynthesis.speak(utterance);
}
