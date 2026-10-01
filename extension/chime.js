let context;
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "chime.play") return;
  try {
    context ||= new AudioContext();
    const tones = message.kind === "finish" ? [660, 880] : message.kind === "warn" ? [660] : [523, 659];
    tones.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = context.currentTime + index * 0.13;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.07, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.26);
    });
  } catch { /* no available audio device */ }
});