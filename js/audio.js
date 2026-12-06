// Odtwarzanie dźwięków instrumentów: sample z biblioteki tonejs-instruments
// (Nicholaus P. Brosowsky, sample na licencji CC BY 3.0) przez Tone.Sampler.
/* global Tone */

const SAMPLE_BASE = 'https://nbrosowsky.github.io/tonejs-instruments/samples/';

// range: zakres losowania jako numery MIDI (wysokość brzmiąca). 40 = E2, 60 = C4.
export const INSTRUMENTS = [
  { id: 'guitar-acoustic', name: 'Gitara akustyczna', range: [40, 76], hint: 'E2 – E5 (do 12. progu)',
    notes: ['E2', 'G2', 'A#2', 'C#3', 'E3', 'G3', 'A#3', 'C#4', 'E4', 'G4', 'A#4', 'C#5'] },
  { id: 'guitar-nylon', name: 'Gitara klasyczna', range: [40, 76], hint: 'E2 – E5 (do 12. progu)',
    notes: ['E2', 'A2', 'D3', 'E3', 'A3', 'C#4', 'E4', 'A4', 'C#5', 'E5'] },
  { id: 'guitar-electric', name: 'Gitara elektryczna', range: [40, 76], hint: 'E2 – E5 (do 12. progu)',
    notes: ['E2', 'A2', 'C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5'] },
  { id: 'bass-electric', name: 'Gitara basowa', range: [28, 55], hint: 'E1 – G3 (do 12. progu)',
    notes: ['E1', 'G1', 'A#1', 'C#2', 'E2', 'G2', 'A#2', 'C#3', 'E3', 'G3', 'A#3'] },
  { id: 'piano', name: 'Pianino', range: [48, 84], hint: 'C3 – C6',
    notes: ['C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'F#5', 'A5', 'C6'] },
  { id: 'violin', name: 'Skrzypce', range: [55, 81], hint: 'G3 – A5',
    notes: ['A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5', 'A5', 'C6'] },
  { id: 'cello', name: 'Wiolonczela', range: [36, 67], hint: 'C2 – G4',
    notes: ['C2', 'D#2', 'A2', 'C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4'] },
  { id: 'flute', name: 'Flet', range: [60, 84], hint: 'C4 – C6',
    notes: ['C4', 'E4', 'A4', 'C5', 'E5', 'A5', 'C6', 'E6'] },
];
export const instrumentById = (id) => INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];

const cache = new Map();

export async function loadInstrument(inst, timeoutMs = 20000) {
  if (cache.has(inst.id)) return cache.get(inst.id);
  const urls = {};
  for (const n of inst.notes) urls[n] = n.replace('#', 's') + '.mp3';

  const sampler = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    const s = new Tone.Sampler({
      urls,
      baseUrl: `${SAMPLE_BASE}${inst.id}/`,
      release: 0.6,
      onload: () => { clearTimeout(timer); resolve(s); },
      onerror: (e) => { clearTimeout(timer); reject(e); },
    }).toDestination();
  }).catch(() => null);

  // Gdy sample się nie wczytają (brak sieci, blokada), gramy prostą syntezą — trening działa dalej.
  const voice = sampler
    ? { kind: 'sample', node: sampler }
    : { kind: 'synth', node: new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' } }).toDestination() };
  if (sampler) cache.set(inst.id, voice);
  return voice;
}

export function playMidi(voice, midi, seconds = 1.4) {
  const note = Tone.Frequency(midi, 'midi').toNote();
  voice.node.releaseAll && voice.node.releaseAll();
  voice.node.triggerAttackRelease(note, seconds, Tone.now() + 0.02);
}

export function stopAll(voice) {
  if (voice && voice.node.releaseAll) voice.node.releaseAll();
}
