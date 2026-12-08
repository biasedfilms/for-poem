export function createAudio(getPreferences) {
  let context;
  let output;
  const voices = new Set();
  const update = () => {
    if (!context) return;
    const { muted, volume } = getPreferences();
    output.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, 0.025);
  };
  return {
    async start() {
      try {
        if (!context) {
          const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
          if (!Audio) return false;
          const created = new Audio();
          try {
            const bus = created.createGain();
            bus.connect(created.destination);
            context=created;
            output=bus;
            update();
          } catch (error) {
            context=undefined;
            output=undefined;
            try { await created.close(); } catch { /* Audio is unavailable. */ }
            throw error;
          }
        }
        if (context.state !== 'running') await context.resume();
        return context.state === 'running';
      } catch {
        return false;
      }
    },
    get currentTime() { return context?.currentTime ?? 0; },
    update,
    note(midi, { duration, volume = 0.3, delay = 0, timbre = 'piano' } = {}) {
      if (context?.state !== 'running' || !Number.isFinite(midi) || !Number.isFinite(volume) || volume<=0 || !Number.isFinite(delay)) return () => {};
      volume=Math.min(1,volume);
      if (voices.size >= 32) voices.values().next().value();
      const time = context.currentTime + Math.max(0, delay);
      const frequency = 440 * 2 ** ((midi - 69) / 12);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, time);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.65), time + 0.009);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * 0.15), time + 0.32);
      envelope.gain.exponentialRampToValueAtTime(0.0001, time + 4);
      envelope.connect(output);
      const partials = (timbre === 'wood' ? [[1,0.75],[2.78,0.23]] : [[1,0.76],[2.003,0.16],[3.01,0.06],[4.03,0.025]]).map(([ratio, level]) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency * ratio;
        gain.gain.value = level;
        oscillator.connect(gain).connect(envelope);
        oscillator.start(time);
        oscillator.stop(time + 4.1);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        return oscillator;
      });
      let ended = false;
      const stop = () => {
        if (ended) return;
        ended = true;
        voices.delete(stop);
        const now = context.currentTime;
        if (now < time) {
          for (const oscillator of partials) oscillator.stop(now);
          return;
        }
        if(envelope.gain.cancelAndHoldAtTime)envelope.gain.cancelAndHoldAtTime(now);
        else envelope.gain.cancelScheduledValues(now);
        envelope.gain.setTargetAtTime(0.0001, now, 0.035);
        for (const oscillator of partials) oscillator.stop(now + 0.18);
      };
      voices.add(stop);
      partials[0].addEventListener('ended', () => {
        ended = true;
        envelope.disconnect();
        voices.delete(stop);
      });
      if (Number.isFinite(duration)) {
        const end = time + Math.min(4,Math.max(0.02, duration));
        if(envelope.gain.cancelAndHoldAtTime)envelope.gain.cancelAndHoldAtTime(end);
        else envelope.gain.cancelScheduledValues(end);
        envelope.gain.setTargetAtTime(0.0001, end, 0.06);
        for (const oscillator of partials) oscillator.stop(end + 0.3);
      }
      return stop;
    },
    quiet() { for (const stop of voices) stop(); }
  };
}
