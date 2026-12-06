import {
  MODES, KEYS, keyName, noteName, pcOf, octaveOf, spellPc, poolFor, Drill, pickMidi, midiToFreq, freqToMidi,
} from './theory.js';
import { INSTRUMENTS, FRETS, instrumentById, loadInstrument, playMidi, stopAll } from './audio.js';
import { PitchListener } from './pitch.js';
/* global Tone */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- ustawienia (zapamiętywane w przeglądarce) ----------
const DEFAULTS = {
  mode: 'notes12', custom: [], instrument: 'guitar-acoustic', notation: 'pl', acc: 'mixed', octave: 'exact',
  strings: {}, // strój → numery zaznaczonych strun (brak wpisu = wszystkie)
  timerOn: false, timerSec: 10,
};
const STORE = 'learnscale.settings.v1';
let S = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch (e) { /* brak dostępu */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignoruj */ } };

// ---------- struny ----------
const selStrings = (inst) => {
  if (!inst.strings) return [];
  const sel = S.strings[inst.tuning];
  return Array.isArray(sel) ? inst.strings.filter((x) => sel.includes(x.n)) : inst.strings;
};
const restricted = (inst) => !!inst.strings && selStrings(inst).length < inst.strings.length;
const openName = (midi) => noteName(spellPc(midi % 12, 'mixed'), S.notation);
const effRange = (inst) => {
  const ss = selStrings(inst);
  if (!inst.strings || !ss.length) return inst.range;
  return [Math.min(...ss.map((x) => x.midi)), Math.max(...ss.map((x) => x.midi)) + FRETS];
};

// ---------- ekran wyboru ----------
function radio(el, items, value, onPick) {
  el.innerHTML = items.map((it) => it.html(it.value === value)).join('');
  el.onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    onPick(b.dataset.v);
  };
}

function renderModes() {
  radio($('#modes'), MODES.map((m, i) => ({
    value: m.id,
    html: (on) => `<button class="mode" role="radio" aria-checked="${on}" data-v="${m.id}">
      <span class="num">${i + 1}</span>
      <b>${esc(m.title)}${m.count ? ` <em>· ${m.count}</em>` : ''}</b>
      <span class="d">${esc(m.desc)}</span></button>`,
  })), S.mode, (v) => { S.mode = v; save(); renderSetup(); });
  $('#customKeys').hidden = S.mode !== 'custom';
}

const GROUPS = [
  { type: 'maj', title: 'Durowe' },
  { type: 'min', title: 'Molowe naturalne' },
  { type: 'harm', title: 'Molowe harmoniczne' },
  { type: 'mel', title: 'Molowe melodyczne' },
];
function renderCustom() {
  const sel = new Set(S.custom);
  $('#customKeys').innerHTML = GROUPS.map((g) => {
    const keys = KEYS[g.type];
    const all = keys.every((k) => sel.has(k.id));
    return `<div class="kgroup"><header><b>${g.title}</b>
      <button class="link" data-all="${g.type}">${all ? 'Odznacz wszystkie' : 'Zaznacz wszystkie'}</button></header>
      <div class="chips kchips">${keys.map((k) => `<button class="chip" aria-pressed="${sel.has(k.id)}" data-k="${k.id}">${esc(keyName(k.type === 'maj' ? k : { ...k, type: 'min' }, S.notation))}</button>`).join('')}</div></div>`;
  }).join('');
}
$('#customKeys').addEventListener('click', (e) => {
  const k = e.target.closest('[data-k]');
  const g = e.target.closest('[data-all]');
  const sel = new Set(S.custom);
  if (k) sel.has(k.dataset.k) ? sel.delete(k.dataset.k) : sel.add(k.dataset.k);
  else if (g) {
    const ids = KEYS[g.dataset.all].map((x) => x.id);
    const all = ids.every((id) => sel.has(id));
    ids.forEach((id) => (all ? sel.delete(id) : sel.add(id)));
  } else return;
  S.custom = [...sel];
  save();
  renderCustom();
  renderSummary();
});

function renderSettings() {
  radio($('#instruments'), INSTRUMENTS.map((i) => ({
    value: i.id,
    html: (on) => `<button class="chip" role="radio" aria-checked="${on}" data-v="${i.id}">${esc(i.name)}<small>${esc(i.hint)}</small></button>`,
  })), S.instrument, (v) => { S.instrument = v; save(); renderSetup(); });

  // Notacja pokazana na przykładzie: A · B · H  vs  A · B♭ · B
  const nEx = (nt) => [{ l: 5, a: 0 }, { l: 6, a: -1 }, { l: 6, a: 0 }].map((n) => noteName(n, nt)).join(' · ');
  radio($('#notation'), [
    { value: 'pl', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="pl" aria-label="Notacja polska"><span class="ex">${nEx('pl')}</span><small>… C D E F G A B H</small></button>` },
    { value: 'en', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="en" aria-label="Notacja angielska"><span class="ex">${nEx('en')}</span><small>… C D E F G A B♭ B</small></button>` },
  ], S.notation, (v) => { S.notation = v; save(); renderSetup(); });

  const aEx = (pref) => [1, 3, 6, 10].map((pc) => noteName(spellPc(pc, pref), S.notation)).join(' · ');
  radio($('#accidentals'), [
    { value: 'mixed', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="mixed"><span class="ex">${aEx('mixed')}</span><small>mieszane, najczęstsze</small></button>` },
    { value: 'sharp', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="sharp"><span class="ex">${aEx('sharp')}</span><small>same krzyżyki</small></button>` },
    { value: 'flat', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="flat"><span class="ex">${aEx('flat')}</span><small>same bemole</small></button>` },
  ], S.acc, (v) => { S.acc = v; save(); renderSetup(); });
  $('#exFdur').textContent = noteName({ l: 6, a: -1 }, S.notation);

  const e = noteName({ l: 2, a: 0 }, S.notation);
  radio($('#octave'), [
    { value: 'exact', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="exact"><span class="ex">${e}<sub>2</sub> ≠ ${e}<sub>3</sub></span><small>dokładna wysokość</small></button>` },
    { value: 'any', html: (on) => `<button class="opt" role="radio" aria-checked="${on}" data-v="any"><span class="ex">${e}<sub>2</sub> = ${e}<sub>3</sub></span><small>dowolna oktawa</small></button>` },
  ], S.octave, (v) => { S.octave = v; save(); renderSetup(); });
}

function renderStrings() {
  const inst = instrumentById(S.instrument);
  $('#stringsSetting').hidden = !inst.strings;
  if (!inst.strings) return;
  const sel = new Set(selStrings(inst).map((x) => x.n));
  const all = sel.size === inst.strings.length;
  // Gryf w miniaturze: struna 1 (najwyższa) na górze, jak w tabulaturze; grubość rośnie ku basom.
  const k = inst.strings.length;
  const maxW = inst.tuning === 'bass' ? 6 : 4.5;
  const rows = inst.strings.map((x, i) => {
    const w = (1.4 + (i * (maxW - 1.4)) / Math.max(1, k - 1)).toFixed(1);
    const name = openName(x.midi);
    return `<button class="str" aria-pressed="${sel.has(x.n)}" data-s="${x.n}" style="--w:${w}px"
      aria-label="Struna ${x.n}, ${esc(name)}">
      <span class="peg">${esc(name)}</span><span class="wire"></span>
      <span class="sn">${x.n}<small>${esc(name)}${Math.floor(x.midi / 12) - 1}</small></span></button>`;
  }).join('');
  const dots = [3, 5, 7, 9].map((f) => `<i style="--f:${f}"></i>`).join('') + `<i style="--f:12;--y:${(Math.round(k / 3) / k) * 100}%"></i><i style="--f:12;--y:${(1 - Math.round(k / 3) / k) * 100}%"></i>`;
  $('#strings').innerHTML = `<div class="board"><div class="frets" aria-hidden="true">${dots}</div>${rows}</div>
    <div class="boardbar"><span>Wybrane: ${sel.size} z ${k}</span>
    <button class="link" data-sall>${all ? 'Odznacz wszystkie' : 'Zaznacz wszystkie'}</button></div>`;
}
$('#strings').addEventListener('click', (e) => {
  const inst = instrumentById(S.instrument);
  const b = e.target.closest('[data-s]');
  let sel = new Set(selStrings(inst).map((x) => x.n));
  if (b) { const n = +b.dataset.s; sel.has(n) ? sel.delete(n) : sel.add(n); }
  else if (e.target.closest('[data-sall]')) sel = sel.size === inst.strings.length ? new Set() : new Set(inst.strings.map((x) => x.n));
  else return;
  S.strings = { ...S.strings, [inst.tuning]: [...sel].sort() };
  save();
  renderStrings();
  renderSummary();
});

function renderTimer() {
  $('#timerOn').checked = !!S.timerOn;
  $('#timerSec').value = S.timerSec;
  $('.timerset').classList.toggle('off', !S.timerOn);
}
$('#timerOn').addEventListener('change', (e) => { S.timerOn = e.target.checked; save(); renderTimer(); renderSummary(); });
$('#timerSec').addEventListener('focus', () => { if (!S.timerOn) { S.timerOn = true; save(); renderTimer(); renderSummary(); } });
$('#timerSec').addEventListener('input', (e) => {
  const v = Math.round(Number(e.target.value));
  if (v >= 1 && v <= 999) { S.timerSec = v; save(); renderSummary(); }
});
$('#timerSec').addEventListener('change', () => renderTimer()); // poprawia wpisaną złą wartość

function renderSummary() {
  const n = poolFor(S.mode, S.custom).length;
  const inst = instrumentById(S.instrument);
  const ss = selStrings(inst);
  let problem = '';
  if (!n) problem = 'Zaznacz co najmniej jedną tonację';
  else if (inst.strings && !ss.length) problem = 'Zaznacz co najmniej jedną strunę';
  $('#startBtn').disabled = !!problem;
  const unit = S.mode === 'notes12' ? 'dźwięków' : (n === 1 ? 'tonacja' : n < 5 ? 'tonacje' : 'tonacji');
  const parts = [`${n} ${unit}`, inst.name];
  if (restricted(inst)) parts.push(`${ss.length === 1 ? 'struna' : 'struny'} ${ss.map((x) => x.n).join(', ')}`);
  if (S.timerOn) parts.push(`${S.timerSec} s na dźwięk`);
  $('#summary').textContent = problem || parts.join(' · ');
}

function renderSetup() {
  renderModes();
  renderCustom();
  renderSettings();
  renderStrings();
  renderTimer();
  renderSummary();
}

// ---------- trening ----------
const R = {
  drill: null, task: null, voice: null, listener: null, inst: null,
  suppressUntil: 0, playTimer: null, hist: [], silentMs: 0, holdMs: 0, locked: false, hits: 0, attempts: 0, wakeLock: null,
  limit: 0, elapsed: 0, lastTick: 0, range: null, strings: [], showString: false,
};
const TOL = 40; // centów – tolerancja trafienia
const HOLD = 240; // ms – jak długo trzeba utrzymać poprawny dźwięk
const FRAME = 40;

const field = $('#field');
const msg = (t, err = false) => { $('#msg').textContent = t; $('#msg').classList.toggle('err', err); };
const fmtNote = (n, midi) => `${esc(noteName(n, S.notation))}${S.octave === 'exact' ? `<sub>${octaveOf(n, midi)}</sub>` : ''}`;

function setArrows(dir, dist) {
  // dist w półtonach: daleko → czerwony, średnio → żółty, blisko → jasnozielony
  const hue = Math.max(0, Math.min(120, 120 - ((dist - 0.4) / 5) * 120));
  for (const [el, on] of [[$('#arrowUp'), dir === 'up'], [$('#arrowDown'), dir === 'down']]) {
    el.classList.toggle('on', on);
    if (on) el.style.setProperty('--c', `hsl(${hue} 90% 52%)`);
  }
}

function resetField(text = '—', sub = 'zagraj dźwięk') {
  field.className = 'field idle';
  $('#heard').innerHTML = text;
  $('#cents').textContent = sub;
  setArrows(null);
  R.hist = []; R.holdMs = 0;
}

function setPlaying(on) {
  $('#playBtn').classList.toggle('playing', on);
  $('#playBtn').setAttribute('aria-label', on ? 'Zatrzymaj dźwięk' : 'Odtwórz dźwięk');
}

function playTarget() {
  if (!R.voice || !R.task) return;
  const dur = 1.4;
  playMidi(R.voice, R.task.midi, dur);
  setPlaying(true);
  // W trakcie odtwarzania nie słuchamy, żeby aplikacja nie „zaliczyła” sama siebie.
  R.suppressUntil = performance.now() + dur * 1000 + 450;
  resetField('♪', 'słuchaj…');
  clearTimeout(R.playTimer);
  R.playTimer = setTimeout(() => { setPlaying(false); resetField(); }, dur * 1000 + 450);
}

function stopTarget() {
  stopAll(R.voice);
  clearTimeout(R.playTimer);
  setPlaying(false);
  R.suppressUntil = performance.now() + 250;
  resetField();
}

// Wybór wysokości: na instrumentach strunowych losujemy konkretną pozycję (struna + próg)
// spośród zaznaczonych strun, poza tym dowolną wysokość z zakresu instrumentu.
function pickTarget(pc, prevMidi) {
  if (!R.strings.length) return { midi: pickMidi(pc, R.range, prevMidi), string: null };
  const opts = [];
  for (const st of R.strings) for (let f = 0; f <= FRETS; f++) if ((st.midi + f) % 12 === pc) opts.push({ midi: st.midi + f, string: st });
  const pool = opts.length > 1 ? opts.filter((o) => o.midi !== prevMidi) : opts;
  return pool[Math.floor(Math.random() * pool.length)];
}

function updateScore() {
  $('#score').textContent = `Trafione: ${R.hits}/${R.attempts}`;
}

function renderTime() {
  if (!R.limit) return;
  const left = Math.max(0, R.limit - R.elapsed);
  const low = left <= Math.min(3000, R.limit * 0.3);
  $('#timebar').style.width = `${(left / R.limit) * 100}%`;
  $('#timebar').classList.toggle('low', low);
  $('#timeLeft').textContent = `${Math.ceil(left / 1000)} s`;
  $('#timeLeft').classList.toggle('low', low);
}

function nextTask() {
  const t = R.drill.next();
  const note = t.note || spellPc(t.pc, S.acc);
  const { midi, string } = pickTarget(t.pc, R.task && R.task.midi);
  R.task = { ...t, note, midi, string };
  R.elapsed = 0;
  renderTime();
  const tgt = $('#target');
  tgt.innerHTML = fmtNote(note, midi);
  $('#stringHint').hidden = !(R.showString && string);
  if (R.showString && string) $('#stringHint').textContent = `struna ${string.n} · ${openName(string.midi)}`;
  tgt.parentElement.classList.remove('pop'); void tgt.offsetWidth; tgt.parentElement.classList.add('pop');
  $('#keyInfo').textContent = t.key
    ? `${keyName(t.key, S.notation)} · dźwięk ${t.step}/${t.steps}`
    : `Dźwięk ${t.poolSize - t.poolLeft}/${t.poolSize}`;
  msg(t.key && t.step === 1 ? `Nowa tonacja: ${keyName(t.key, S.notation)}` : '');
  playTarget();
}

function finishTask(hit) {
  R.locked = true;
  R.attempts++;
  if (hit) R.hits++;
  updateScore();
  setArrows(null);
  if (hit) {
    field.className = 'field ok';
    $('#cents').textContent = 'dobrze!';
  } else {
    field.className = 'field miss';
    $('#heard').innerHTML = fmtNote(R.task.note, R.task.midi);
    $('#cents').textContent = 'czas minął';
  }
  const task = R.task;
  setTimeout(() => {
    if ($('#train').hidden || R.task !== task) return;
    R.locked = false;
    nextTask();
  }, hit ? 900 : 1400);
}
const onSuccess = () => finishTask(true);

function onFrame({ freq, level }) {
  $('#levelBar').style.width = `${Math.min(100, level * 600)}%`;
  const now = performance.now();
  const dt = Math.min(120, now - (R.lastTick || now));
  R.lastTick = now;
  if (R.locked || now < R.suppressUntil || !R.task) return;

  // Timer liczy tylko czas nasłuchu (nie w trakcie odtwarzania wzorca).
  if (R.limit) {
    R.elapsed += dt;
    renderTime();
    if (R.elapsed >= R.limit) { finishTask(false); return; }
  }

  if (!freq) {
    R.silentMs += FRAME;
    R.holdMs = 0;
    if (R.silentMs > 400 && !field.classList.contains('idle')) resetField();
    return;
  }
  R.silentMs = 0;
  R.hist.push(freq);
  if (R.hist.length > 5) R.hist.shift();
  const f = [...R.hist].sort((a, b) => a - b)[R.hist.length >> 1]; // mediana – tłumi pojedyncze skoki

  const m = freqToMidi(f);
  const near = Math.round(m);
  let diff = (m - R.task.midi) * 100; // w centach
  if (S.octave === 'any') diff = ((((diff + 600) % 1200) + 1200) % 1200) - 600;

  const pc = ((near % 12) + 12) % 12;
  // Pisownia rozpoznanego dźwięku: jak cel, potem jak w bieżącej tonacji, a dopiero potem wg ustawień.
  const inKey = R.task.key && R.task.key.notes.find((x) => pcOf(x) === pc);
  const n = pc === R.task.pc ? R.task.note : inKey || spellPc(pc, S.acc);
  $('#heard').innerHTML = fmtNote(n, near);
  const dev = Math.round((m - near) * 100);
  $('#cents').textContent = dev === 0 ? 'czysto' : `${dev > 0 ? '+' : '−'}${Math.abs(dev)} ct`;

  if (Math.abs(diff) <= TOL) {
    field.className = 'field near';
    setArrows(null);
    R.holdMs += FRAME;
    if (R.holdMs >= HOLD) onSuccess();
  } else {
    field.className = 'field';
    R.holdMs = 0;
    setArrows(diff < 0 ? 'up' : 'down', Math.abs(diff) / 100);
  }
}

async function startTraining() {
  const pool = poolFor(S.mode, S.custom);
  if (!pool.length) return;
  $('#setup').hidden = true;
  $('#train').hidden = false;
  window.scrollTo(0, 0);
  R.inst = instrumentById(S.instrument);
  R.drill = new Drill(pool);
  R.task = null; R.hits = 0; R.attempts = 0; R.locked = false; R.lastTick = 0;
  R.strings = selStrings(R.inst);
  R.range = effRange(R.inst);
  R.showString = restricted(R.inst);
  R.limit = S.timerOn ? S.timerSec * 1000 : 0;
  $('#timeLeft').hidden = !R.limit;
  $('#timebar').hidden = !R.limit;
  $('#stringHint').hidden = true;
  updateScore();
  $('#target').textContent = '…';
  $('#keyInfo').textContent = R.inst.name;
  resetField('…', 'przygotowuję');

  if (typeof Tone === 'undefined') { msg('Nie udało się wczytać silnika audio (Tone.js). Sprawdź połączenie.', true); return; }
  try { await Tone.start(); } catch (e) { /* kontekst wznowi się przy odtwarzaniu */ }

  msg('Proszę o dostęp do mikrofonu…');
  const [lo, hi] = R.range;
  const span = S.octave === 'any' ? [midiToFreq(lo - 12), midiToFreq(hi + 12)] : [midiToFreq(lo - 6), midiToFreq(hi + 7)];
  R.listener = new PitchListener(Tone.getContext().rawContext, {
    minFreq: Math.max(30, span[0]), maxFreq: Math.min(4200, span[1]), onFrame,
  });
  try {
    if (!navigator.mediaDevices || !window.isSecureContext) throw new Error('insecure');
    await R.listener.start();
  } catch (e) {
    R.listener = null;
    msg(e.message === 'insecure'
      ? 'Mikrofon działa tylko przez HTTPS albo na localhost.'
      : 'Brak dostępu do mikrofonu. Zezwól na mikrofon w przeglądarce i spróbuj ponownie.', true);
    resetField('!', 'brak mikrofonu');
    return;
  }

  msg(`Wczytuję dźwięki: ${R.inst.name}…`);
  R.voice = await loadInstrument(R.inst);
  if ($('#train').hidden) return; // użytkownik wrócił w trakcie ładowania
  msg(R.voice.kind === 'synth' ? 'Nie udało się pobrać sampli, gram dźwiękiem syntetycznym.' : '');
  try { R.wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { /* opcjonalne */ }
  nextTask();
}

// Pominięcie dźwięku (np. gdy mikrofon go nie łapie) liczy się jako próba bez trafienia.
function skipTask() {
  if (!R.task || R.locked || !R.voice) return;
  stopAll(R.voice);
  clearTimeout(R.playTimer);
  setPlaying(false);
  R.attempts++;
  updateScore();
  nextTask();
}

function stopTraining() {
  clearTimeout(R.playTimer);
  stopAll(R.voice);
  setPlaying(false);
  if (R.listener) R.listener.stop();
  R.listener = null; R.task = null;
  try { R.wakeLock && R.wakeLock.release(); } catch (e) { /* ignoruj */ }
  R.wakeLock = null;
  $('#train').hidden = true;
  $('#setup').hidden = false;
  msg('');
}

$('#startBtn').addEventListener('click', startTraining);
$('#backBtn').addEventListener('click', stopTraining);
$('#skipBtn').addEventListener('click', skipTask);
$('#playBtn').addEventListener('click', () => ($('#playBtn').classList.contains('playing') ? stopTarget() : playTarget()));
document.addEventListener('keydown', (e) => {
  if ($('#train').hidden) return;
  if (e.code === 'Space') { e.preventDefault(); $('#playBtn').click(); }
  if (e.code === 'Escape') stopTraining();
  if (e.code === 'KeyN' || e.code === 'ArrowRight') skipTask();
});

renderSetup();
