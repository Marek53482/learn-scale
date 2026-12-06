import {
  MODES, KEYS, keyName, noteName, pcOf, octaveOf, spellPc, poolFor, Drill, pickMidi, midiToFreq, freqToMidi,
} from './theory.js';
import { INSTRUMENTS, instrumentById, loadInstrument, playMidi, stopAll } from './audio.js';
import { PitchListener } from './pitch.js';
/* global Tone */

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- ustawienia (zapamiętywane w przeglądarce) ----------
const DEFAULTS = {
  mode: 'notes12', custom: [], instrument: 'guitar-acoustic', notation: 'pl', acc: 'mixed', octave: 'exact',
};
const STORE = 'learnscale.settings.v1';
let S = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch (e) { /* brak dostępu */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignoruj */ } };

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

function renderSummary() {
  const n = poolFor(S.mode, S.custom).length;
  const ok = n > 0;
  $('#startBtn').disabled = !ok;
  const unit = S.mode === 'notes12' ? 'dźwięków' : (n === 1 ? 'tonacja' : n < 5 ? 'tonacje' : 'tonacji');
  $('#summary').textContent = ok
    ? `${n} ${unit} · ${instrumentById(S.instrument).name}`
    : 'Zaznacz co najmniej jedną tonację';
}

function renderSetup() {
  renderModes();
  renderCustom();
  renderSettings();
  renderSummary();
}

// ---------- trening ----------
const R = {
  drill: null, task: null, voice: null, listener: null, inst: null,
  suppressUntil: 0, playTimer: null, hist: [], silentMs: 0, holdMs: 0, success: false, hits: 0, wakeLock: null,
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

function nextTask() {
  const t = R.drill.next();
  const note = t.note || spellPc(t.pc, S.acc);
  const midi = pickMidi(t.pc, R.inst.range, R.task && R.task.midi);
  R.task = { ...t, note, midi };
  const tgt = $('#target');
  tgt.innerHTML = fmtNote(note, midi);
  tgt.parentElement.classList.remove('pop'); void tgt.offsetWidth; tgt.parentElement.classList.add('pop');
  $('#keyInfo').textContent = t.key
    ? `${keyName(t.key, S.notation)} · dźwięk ${t.step}/${t.steps}`
    : `Dźwięk ${t.poolSize - t.poolLeft}/${t.poolSize}`;
  msg(t.key && t.step === 1 ? `Nowa tonacja: ${keyName(t.key, S.notation)}` : '');
  playTarget();
}

function onSuccess() {
  R.success = true;
  R.hits++;
  $('#score').textContent = `Trafione: ${R.hits}`;
  field.className = 'field ok';
  $('#cents').textContent = 'dobrze!';
  setArrows(null);
  setTimeout(() => { R.success = false; if (!$('#train').hidden) nextTask(); }, 900);
}

function onFrame({ freq, level }) {
  $('#levelBar').style.width = `${Math.min(100, level * 600)}%`;
  if (R.success || performance.now() < R.suppressUntil || !R.task) return;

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
  R.task = null; R.hits = 0; R.success = false;
  $('#score').textContent = 'Trafione: 0';
  $('#target').textContent = '…';
  $('#keyInfo').textContent = R.inst.name;
  resetField('…', 'przygotowuję');

  if (typeof Tone === 'undefined') { msg('Nie udało się wczytać silnika audio (Tone.js). Sprawdź połączenie.', true); return; }
  try { await Tone.start(); } catch (e) { /* kontekst wznowi się przy odtwarzaniu */ }

  msg('Proszę o dostęp do mikrofonu…');
  const [lo, hi] = R.inst.range;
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
$('#playBtn').addEventListener('click', () => ($('#playBtn').classList.contains('playing') ? stopTarget() : playTarget()));
document.addEventListener('keydown', (e) => {
  if ($('#train').hidden) return;
  if (e.code === 'Space') { e.preventDefault(); $('#playBtn').click(); }
  if (e.code === 'Escape') stopTraining();
});

renderSetup();
