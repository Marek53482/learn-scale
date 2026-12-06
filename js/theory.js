// Teoria muzyki: pisownia dźwięków, tonacje, gamy i pule losowania.
// Dźwięk zapisany jest jako { l, a }: l = indeks litery (0=C … 6=H/B), a = znak (-2 … +2).

export const NAT = [0, 2, 4, 5, 7, 9, 11];

const EN_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const EN_ACC = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };
const PL_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'H'];
const PL_SUFFIX = { '-2': 'eses', '-1': 'es', '0': '', '1': 'is', '2': 'isis' };

export const pcOf = (n) => (((NAT[n.l] + n.a) % 12) + 12) % 12;

function wrapAcc(semis) {
  let d = ((semis % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return d;
}

export function noteName(n, notation) {
  if (notation === 'en') return EN_LETTERS[n.l] + EN_ACC[n.a];
  // Notacja polska (niemiecka): H = B naturalne, B = B♭, Es, As.
  if (n.l === 6) return { '-2': 'Heses', '-1': 'B', '0': 'H', '1': 'His', '2': 'Hisis' }[n.a];
  if (n.l === 2 && n.a < 0) return n.a === -1 ? 'Es' : 'Eses';
  if (n.l === 5 && n.a < 0) return n.a === -1 ? 'As' : 'Ases';
  return PL_LETTERS[n.l] + PL_SUFFIX[n.a];
}

// Oktawa w notacji naukowej (C4 = środkowe C), liczona od litery, nie od wysokości:
// Ces4 brzmi jak H3, ale nadal jest „w oktawie 4”.
export const octaveOf = (n, midi) => (midi - n.a - NAT[n.l]) / 12 - 1;

// Pisownia chromatyczna (tryb 12 dźwięków i nazwa dźwięku rozpoznanego z mikrofonu).
const SPELL = {
  mixed: [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]],
  sharp: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]],
  flat: [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]],
};
export function spellPc(pc, pref = 'mixed') {
  const [l, a] = (SPELL[pref] || SPELL.mixed)[pc];
  return { l, a };
}

// ---- Tonacje ----
const STEPS = {
  maj: [0, 2, 4, 5, 7, 9, 11],
  min: [0, 2, 3, 5, 7, 8, 10], // moll naturalny
  harm: [0, 2, 3, 5, 7, 8, 11], // podwyższony 7. stopień
  mel: [0, 2, 3, 5, 7, 9, 11], // podwyższony 6. i 7. stopień
};

const T = (l, a) => ({ l, a });
const MAJOR_TONICS = [T(0, 0), T(4, 0), T(1, 0), T(5, 0), T(2, 0), T(6, 0), T(3, 1), T(0, 1),
  T(3, 0), T(6, -1), T(2, -1), T(5, -1), T(1, -1), T(4, -1), T(0, -1)];
const MINOR_TONICS = [T(5, 0), T(2, 0), T(6, 0), T(3, 1), T(0, 1), T(4, 1), T(1, 1), T(5, 1),
  T(1, 0), T(4, 0), T(0, 0), T(3, 0), T(6, -1), T(2, -1), T(5, -1)];

export function buildScale(tonic, type) {
  const tpc = pcOf(tonic);
  return STEPS[type].map((s, i) => {
    const l = (tonic.l + i) % 7;
    return { l, a: wrapAcc(tpc + s - NAT[l]) };
  });
}

function makeKey(tonic, type) {
  return { id: `${type}-${tonic.l}${tonic.a}`, type, tonic, notes: buildScale(tonic, type) };
}

export const KEYS = {
  maj: MAJOR_TONICS.map((t) => makeKey(t, 'maj')),
  min: MINOR_TONICS.map((t) => makeKey(t, 'min')),
  harm: MINOR_TONICS.map((t) => makeKey(t, 'harm')),
  mel: MINOR_TONICS.map((t) => makeKey(t, 'mel')),
};
export const ALL_KEYS = [...KEYS.maj, ...KEYS.min, ...KEYS.harm, ...KEYS.mel];
export const keyById = (id) => ALL_KEYS.find((k) => k.id === id);

const TYPE_PL = { maj: 'dur', min: 'moll', harm: 'moll harm.', mel: 'moll mel.' };
const TYPE_EN = { maj: 'major', min: 'minor', harm: 'harmonic minor', mel: 'melodic minor' };

export function keyName(key, notation, short = false) {
  const t = noteName(key.tonic, notation);
  if (notation === 'en') {
    const shortEn = { harm: 'harm. minor', mel: 'mel. minor' };
    return `${t} ${short && shortEn[key.type] ? shortEn[key.type] : TYPE_EN[key.type]}`;
  }
  if (key.type === 'maj') return `${t}-dur`;
  const base = `${t.toLowerCase()}-moll`;
  if (key.type === 'min') return base;
  if (short) return `${base} ${key.type === 'harm' ? 'harm.' : 'mel.'}`;
  return `${base} ${key.type === 'harm' ? 'harmoniczny' : 'melodyczny'}`;
}
export const typeLabel = (type, notation) => (notation === 'en' ? TYPE_EN[type] : TYPE_PL[type]);

// ---- Tryby losowania ----
export const MODES = [
  { id: 'notes12', title: '12 dźwięków', count: 12, desc: 'Same nazwy dźwięków, bez trybu dur/moll.' },
  { id: 'maj', title: 'Tonacje durowe', count: 15, desc: 'Od C-dur do Ces-dur, wszystkie 15 tonacji.' },
  { id: 'min', title: 'Tonacje molowe', count: 15, desc: 'Moll naturalny, od a-moll do as-moll.' },
  { id: 'majmin', title: 'Durowe i molowe', count: 30, desc: 'Suma pul durowej i molowej.' },
  { id: 'all45', title: 'Dur + moll harmoniczny + melodyczny', count: 45, desc: 'Moll harm. z podwyższonym 7. stopniem, mel. z 6. i 7.' },
  { id: 'custom', title: 'Własny wybór tonacji', count: null, desc: 'Zaznacz jedną lub więcej tonacji.' },
];

export function poolFor(modeId, customIds = []) {
  switch (modeId) {
    case 'notes12': return Array.from({ length: 12 }, (_, pc) => ({ kind: 'pc', pc }));
    case 'maj': return KEYS.maj.map((k) => ({ kind: 'key', key: k }));
    case 'min': return KEYS.min.map((k) => ({ kind: 'key', key: k }));
    case 'majmin': return [...KEYS.maj, ...KEYS.min].map((k) => ({ kind: 'key', key: k }));
    case 'all45': return [...KEYS.maj, ...KEYS.harm, ...KEYS.mel].map((k) => ({ kind: 'key', key: k }));
    case 'custom': return customIds.map(keyById).filter(Boolean).map((k) => ({ kind: 'key', key: k }));
    default: return [];
  }
}

// ---- Losowanie bez powtórzeń ----
export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Zwraca kolejne zadania. Pula pozycji (dźwięków lub tonacji) losowana bez powtórzeń;
// po wyczerpaniu resetuje się. Dla tonacji: 7 dźwięków gamy w losowej kolejności, każdy raz.
export class Drill {
  constructor(pool, rnd = Math.random) {
    this.pool = pool;
    this.rnd = rnd;
    this.queue = [];
    this.inner = [];
    this.current = null;
    this.lastPc = null;
    this.round = 0;
  }

  refill(queue, items, sameFirst) {
    let q = shuffle(items, this.rnd);
    if (q.length > 1 && sameFirst(q[0])) [q[0], q[1]] = [q[1], q[0]];
    return q;
  }

  next() {
    if (!this.inner.length) {
      if (!this.queue.length) {
        this.round++;
        const prev = this.current;
        this.queue = this.refill(this.queue, this.pool, (it) => prev && it === prev);
      }
      this.current = this.queue.shift();
      const notes = this.current.kind === 'pc'
        ? [{ pc: this.current.pc }]
        : this.current.key.notes.map((n) => ({ note: n }));
      this.innerTotal = notes.length;
      this.inner = this.refill(this.inner, notes, (n) => (n.note ? pcOf(n.note) : n.pc) === this.lastPc);
    }
    const item = this.inner.shift();
    const pc = item.note ? pcOf(item.note) : item.pc;
    this.lastPc = pc;
    return {
      pc,
      note: item.note || null,
      key: this.current.kind === 'key' ? this.current.key : null,
      step: this.innerTotal - this.inner.length,
      steps: this.innerTotal,
      poolLeft: this.queue.length,
      poolSize: this.pool.length,
      round: this.round,
    };
  }
}

// Wybór konkretnej wysokości (MIDI) w zakresie instrumentu, inna niż poprzednia jeśli się da.
export function pickMidi(pc, [lo, hi], prevMidi = null, rnd = Math.random) {
  const opts = [];
  for (let m = lo; m <= hi; m++) if (m % 12 === pc) opts.push(m);
  const filtered = opts.length > 1 ? opts.filter((m) => m !== prevMidi) : opts;
  return filtered[Math.floor(rnd() * filtered.length)];
}

export const midiToFreq = (m) => 440 * 2 ** ((m - 69) / 12);
export const freqToMidi = (f) => 69 + 12 * Math.log2(f / 440);
