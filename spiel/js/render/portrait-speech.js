const rest = [0, 0];
const smooth = x => x * x * (3 - 2 * x);
const clamp = x => Math.max(0, Math.min(1, x));
const vowels = /[aeiouäöüy]/;
const lightWords = /^(der|die|das|ein|eine|im|am|zu|den|dem|des|in|an|mit|von|und|es|sich|wir|sie|ihr|ich|du)$/;

// A subtitle gives the reading time, not the syllable boundaries. Build one
// continuous curve per line. Times here are relative to one stressed syllable.
export function lipTrack(text) {
  const keys = [[0, 0, 0]], beats = [];
  let time = 0, lastBeat = -4;
  for (const [word] of text.toLowerCase().matchAll(/[a-zäöüß]+|[.!?…]+|[,;:–—]/gu)) {
    if (/^[.!?…,;:–—]/.test(word)) {
      if (time && /[!?]/.test(word)) beats.push([time - 0.45, word.includes('?') ? 1 : -0.85]);
      time += 0.15;
      keys.push([time, 0, 0]);
      time += /[,;:–—]/.test(word) ? 0.72 : 1.27;
      keys.push([time, 0, 0]);
      continue;
    }
    const parts = word.match(/ei|ai|eu|äu|au|ie|aa|ee|oo|[aeiouäöüy]|[^aeiouäöüy]+/g);
    const stress = /^(ge|be|ver|ent|er)[^aeiouäöüy]+[aeiouäöüy]/.test(word) ? 1 : 0;
    let syllable = 0;
    for (const part of parts) {
      if (!vowels.test(part)) {
        const closed = /[bmp]/.test(part), narrow = /[fvw]/.test(part), hiss = /sch|ch/.test(part);
        time += 0.23 + Math.min(3, part.length) * 0.062;
        keys.push([time, closed ? 0 : narrow ? 0.09 : 0.22, !closed && hiss ? 0.42 : 0]);
        if (closed) keys.push([time += 0.13, 0, 0]);
        continue;
      }
      const strong = syllable++ === stress && !lightWords.test(word);
      const diphthong = /^(ei|ai|eu|äu|au)$/.test(part);
      const length = (strong ? 0.78 : 0.58) + (part.length > 1 ? 0.24 : 0);
      const peak = time + length * (diphthong ? 0.30 : 0.49);
      const jaw = /^(a|ä|aa|ei|ai|au)$/.test(part) ? 1 : /^(e|o|ö|ee|oo|eu|äu)$/.test(part) ? 0.7 : 0.44;
      const round = /[ouöüy]/.test(part) && part !== 'au';
      keys.push([peak, jaw * (strong ? 1 : 0.68), round ? 1 : 0]);
      if (diphthong) keys.push([time + length * 0.83, 0.36, part === 'au' ? 1 : 0]);
      // Lift the brow into an accented word, then let it settle over several syllables.
      if (strong && peak - lastBeat > 3.2) {
        beats.push([peak - 0.27, 0.43 + jaw * 0.17]);
        lastBeat = peak;
      }
      time += length;
    }
    time += 0.08;
  }
  keys.push([time + 0.05, 0, 0]);
  // Give wide vowels time to form, especially after sealed consonants.
  // Leave the subtitle clock alone and borrow from the following sustain.
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    const travel = Math.max(Math.abs(a[1] - b[1]), 0.6 * Math.abs(a[2] - b[2]));
    b[0] = Math.max(b[0], a[0] + (travel ? 0.71 * travel : 0.13));
  }
  return progress => {
    if (!(progress > 0 && progress < 1)) return rest;
    const t = progress * keys.at(-1)[0];
    const i = keys.findIndex(([at]) => at >= t), a = keys[i - 1], b = keys[i];
    const f = smooth((t - a[0]) / (b[0] - a[0]));
    let accent = 0;
    for (const [at, amount] of beats) {
      const dt = t - at;
      if (dt > -0.95 && dt < 1.55) accent += amount * smooth(1 - Math.abs(dt) / (dt < 0 ? 0.95 : 1.55));
    }
    accent *= smooth(clamp(t)) * smooth(clamp((time - t) / 0.9));
    return [a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2]), Math.max(-1, Math.min(1, accent))];
  };
}

// Read the already decoded voice, never the mix. A short forward window lets
// the lips part just before a vowel while still closing in audible pauses.
export function speechEnvelope(buffer) {
  const samples = buffer.getChannelData(0), step = Math.max(1, Math.round(buffer.sampleRate * 0.02));
  const rms = new Float32Array(Math.ceil(samples.length / step));
  let peak = 0;
  for (let i = 0; i < rms.length; i++) {
    const start = i * step, end = Math.min(samples.length, start + step);
    let sum = 0, count = 0;
    for (let p = start; p < end; p += 4) {
      sum += samples[p] * samples[p];
      count++;
    }
    rms[i] = Math.sqrt(sum / count);
    peak = Math.max(peak, rms[i]);
  }
  const scale = Math.max(peak, 0.008);
  const energy = i => ((rms[i - 1] || 0) + 2 * (rms[i] || 0) + 2 * (rms[i + 1] || 0) + (rms[i + 2] || 0)) / (6 * scale);
  return t => {
    const sample = t * buffer.sampleRate / step, i = Math.floor(sample);
    const value = energy(i) + (energy(i + 1) - energy(i)) * smooth(sample - i);
    return clamp((value - 0.019) / 0.51);
  };
}

export function speechPose(scene, line) {
  const elapsed = scene.bt - line.start;
  if (elapsed < 0 || scene.zustand === 'aus') return rest;
  const active = scene.game?.stimme?.an;
  if (!line.key || active?.lineKey !== line.key || active === line.previous) {
    return line.audio ? rest : line.track(elapsed / line.duration);
  }
  const buffer = active.q?.buffer;
  if (!buffer || active.startedAt == null) return rest;
  if (line.source !== active.q) {
    line.source = active.q;
    line.audio = speechEnvelope(buffer);
  }
  const t = (active.ctx.currentTime - active.startedAt) * active.q.playbackRate.value;
  if (t <= 0 || t >= buffer.duration) return rest;
  const energy = line.audio(t);
  const [jaw, round, accent] = line.track(t / buffer.duration), gate = smooth(clamp(energy * 5));
  return [gate * (0.45 * jaw + 0.55 * Math.sqrt(energy)), gate * round, accent];
}
