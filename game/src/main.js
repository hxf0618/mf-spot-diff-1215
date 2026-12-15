// Revision: first screen stays straight in level 1 play; a menu would
// hide the two pictures the screenshots need to show.
// Almost the Same — game logic. The two postcards are painted every frame by
// scenes.js into off-screen canvases, then blitted to the visible pair with
// found-markers, hint rings, wrong-click crosses and the optional loupe on
// top. Clicking either picture marks a difference on both.
//
// ?shot=start|play|night|end stages a deterministic scene for screenshots/
// (see shots.json) and sets window.__shotReady once it is painted.
import { LEVELS, Painter, W, H } from './scenes.js';

const SCALE = 1.5; // canvas pixels per picture unit (1200x900 backing store)
const MAX_MISTAKES = 5;
const HINTS_PER_LEVEL = 3;
const WRONG_TIME_COST = 3;

const $ = (id) => document.getElementById(id);
const canvases = [$('picL'), $('picR')];
const ctxs = canvases.map((c) => c.getContext('2d'));
const offs = [0, 1].map(() => {
  const c = document.createElement('canvas');
  c.width = W * SCALE; c.height = H * SCALE;
  return c;
});
const offCtxs = offs.map((c) => c.getContext('2d'));

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const state = {
  level: 0,
  found: new Set(),
  foundAt: new Map(),
  score: 0,
  levelScore: 0,
  mistakes: 0,
  hintsLeft: HINTS_PER_LEVEL,
  hintDiff: -1,
  hintUntil: 0,
  timeLeft: LEVELS[0].time,
  playing: true,
  paused: false,
  over: false,
  combo: 0,
  lastFindAt: -10,
  wrongs: [], // {side, x, y, at}
  floaters: [], // {side, x, y, text, at, colour}
  loupe: false,
  pointer: null, // {side, x, y}
  kb: { side: 0, x: W / 2, y: H / 2, visible: false },
  shakeUntil: 0,
  shakeSide: 0,
  stars: loadStars(),
  startedAt: performance.now() / 1000,
};

function loadStars() {
  try {
    const raw = JSON.parse(window.localStorage.getItem('almost-the-same-stars') ?? '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}
function saveStars() {
  try { window.localStorage.setItem('almost-the-same-stars', JSON.stringify(state.stars)); } catch { /* private window */ }
}

const level = () => LEVELS[state.level];
const remaining = () => level().diffs.length - state.found.size;
const now = () => performance.now() / 1000;

let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2400);
  $('status').textContent = msg;
}

/* ------------------------------------------------------------------- HUD */
function buildLevelButtons() {
  const box = $('levelBtns');
  box.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.title = `Postcard ${i + 1}: ${lv.name}`;
    if (i === state.level) b.classList.add('cur');
    if (state.stars[i]) {
      const s = document.createElement('span');
      s.className = 'star';
      s.textContent = '★';
      b.appendChild(s);
    }
    b.addEventListener('click', () => startLevel(i));
    box.appendChild(b);
  });
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function refreshHud() {
  const lv = level();
  $('lvTitle').textContent = `Postcard ${state.level + 1} of ${LEVELS.length} — ${lv.name}`;
  $('lvSub').textContent = lv.sub;
  $('remainNum').textContent = String(remaining());
  $('foundLbl').textContent = `${state.found.size} of ${lv.diffs.length} found`;
  $('time').textContent = fmtTime(state.timeLeft);
  $('timeStat').classList.toggle('warn', state.timeLeft <= 20 && state.playing);
  $('score').textContent = String(state.score);
  $('hintNum').textContent = String(state.hintsLeft);
  $('hintBtn').disabled = state.hintsLeft <= 0 || !state.playing || remaining() === 0;
  const hearts = [];
  for (let i = 0; i < MAX_MISTAKES; i++) {
    hearts.push(i < MAX_MISTAKES - state.mistakes ? '♥' : '<span class="lost">♥</span>');
  }
  $('hearts').innerHTML = hearts.join('');
  const pips = $('pips');
  if (pips.childElementCount !== lv.diffs.length) {
    pips.innerHTML = '';
    lv.diffs.forEach(() => {
      const d = document.createElement('div');
      d.className = 'pip';
      pips.appendChild(d);
    });
  }
  [...pips.children].forEach((pip, i) => pip.classList.toggle('found', state.found.has(i)));
}

/* -------------------------------------------------------------- game flow */
function startLevel(index, keepScore = false) {
  state.level = index;
  state.found = new Set();
  state.foundAt = new Map();
  state.mistakes = 0;
  state.hintsLeft = HINTS_PER_LEVEL;
  state.hintDiff = -1;
  state.timeLeft = level().time;
  state.levelScore = 0;
  if (!keepScore) state.score = 0;
  state.combo = 0;
  state.lastFindAt = -10;
  state.wrongs = [];
  state.floaters = [];
  state.playing = true;
  state.paused = false;
  $('pauseBtn').textContent = 'Pause';
  state.over = false;
  hideOverlay();
  buildLevelButtons();
  refreshHud();
}

function starsFor() {
  if (state.mistakes === 0 && state.hintsLeft === HINTS_PER_LEVEL) return 3;
  if (state.mistakes <= 2) return 2;
  return 1;
}

function completeLevel() {
  state.playing = false;
  state.over = true;
  const timeBonus = Math.ceil(state.timeLeft) * 5;
  const heartBonus = (MAX_MISTAKES - state.mistakes) * 40;
  state.score += timeBonus + heartBonus;
  state.levelScore += timeBonus + heartBonus;
  const stars = starsFor();
  if ((state.stars[state.level] ?? 0) < stars) {
    state.stars[state.level] = stars;
    saveStars();
  }
  buildLevelButtons();
  refreshHud();
  const last = state.level === LEVELS.length - 1;
  const totalStars = state.stars.reduce((a, b) => a + (b ?? 0), 0);
  showOverlay(`
    <h2>${last ? 'Every postcard, solved!' : 'Postcard complete!'}</h2>
    <div class="stars">${[1, 2, 3].map((i) => `<span class="${i <= stars ? 'lit' : ''}">★</span>`).join('')}</div>
    <p>${last
      ? `You found every last difference — ${totalStars} of ${LEVELS.length * 3} stars across the set.`
      : `All ${level().diffs.length} differences found on “${level().name}”.`}</p>
    <div class="rows">
      <div><b>${fmtTime(level().time - state.timeLeft)}</b><span>time taken</span></div>
      <div><b>+${timeBonus}</b><span>time bonus</span></div>
      <div><b>${state.mistakes}</b><span>mistakes</span></div>
      <div><b>${state.score}</b><span>score</span></div>
    </div>
    <div class="btns">
      ${last ? '' : '<button class="primary" id="ovNext">Next postcard →</button>'}
      <button id="ovReplay">Play this one again</button>
      ${last ? '<button class="primary" id="ovAgain">Start the set over</button>' : ''}
    </div>`);
  const next = $('ovNext');
  if (next) next.addEventListener('click', () => startLevel(state.level + 1, true));
  $('ovReplay').addEventListener('click', () => startLevel(state.level));
  const again = $('ovAgain');
  if (again) again.addEventListener('click', () => startLevel(0));
  (next ?? again ?? $('ovReplay')).focus();
}

function failLevel(reason) {
  state.playing = false;
  state.over = true;
  refreshHud();
  showOverlay(`
    <h2>The postcard wins… this time</h2>
    <p>${reason} ${remaining()} difference${remaining() === 1 ? ' was' : 's were'} still hiding.</p>
    <div class="rows">
      <div><b>${state.found.size} / ${level().diffs.length}</b><span>found</span></div>
      <div><b>${state.score}</b><span>score</span></div>
    </div>
    <div class="btns">
      <button class="primary" id="ovRetry">Try this postcard again</button>
      <button id="ovOther">Pick another postcard</button>
    </div>`);
  $('ovRetry').addEventListener('click', () => startLevel(state.level));
  $('ovOther').addEventListener('click', () => { hideOverlay(); toast('Pick a postcard number above.'); });
  $('ovRetry').focus();
}

function showOverlay(html) {
  $('overlayCard').innerHTML = html;
  $('overlay').classList.add('show');
}
function hideOverlay() { $('overlay').classList.remove('show'); }

function setPaused(paused) {
  if (!state.playing) return;
  state.paused = paused;
  $('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
  if (paused) {
    showOverlay(`
      <h2>Paused</h2>
      <p>The postcards are face down. No peeking.</p>
      <div class="btns"><button class="primary" id="ovResume">Back to looking</button></div>`);
    $('ovResume').addEventListener('click', () => setPaused(false));
    $('ovResume').focus();
  } else {
    hideOverlay();
  }
}

/* ---------------------------------------------------------------- marking */
function mark(side, x, y) {
  if (!state.playing || state.paused || shot) return;
  const t = now();
  let best = -1;
  let bestDist = Infinity;
  level().diffs.forEach((d, i) => {
    if (state.found.has(i)) return;
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist <= d.r && dist < bestDist) { best = i; bestDist = dist; }
  });
  if (best >= 0) {
    state.found.add(best);
    state.foundAt.set(best, t);
    if (state.hintDiff === best) state.hintDiff = -1;
    state.combo = t - state.lastFindAt <= 6 ? state.combo + 1 : 0;
    state.lastFindAt = t;
    const gained = 100 + state.combo * 25;
    state.score += gained;
    state.levelScore += gained;
    const d = level().diffs[best];
    state.floaters.push({ side, x: d.x, y: d.y - d.r * 0.7, text: `+${gained}`, at: t, colour: '#2e8b57' });
    toast(state.combo > 0
      ? `${d.label}. Combo ×${state.combo + 1}! ${remaining()} still hiding.`
      : `${d.label}. ${remaining()} still hiding.`);
    refreshHud();
    if (remaining() === 0) {
      state.playing = false;
      const lv = state.level;
      window.setTimeout(() => { if (state.level === lv && remaining() === 0) completeLevel(); }, 650);
    }
  } else {
    // Clicking an already-found difference is a gentle no-op, not a mistake.
    const already = level().diffs.some((d, i) => state.found.has(i) && Math.hypot(x - d.x, y - d.y) <= d.r);
    if (already) { toast('Already found that one.'); return; }
    state.mistakes += 1;
    state.combo = 0;
    state.timeLeft = Math.max(0, state.timeLeft - WRONG_TIME_COST);
    state.wrongs.push({ side, x, y, at: t });
    state.floaters.push({ side, x, y: y - 26, text: `−${WRONG_TIME_COST}s`, at: t, colour: '#c0392b' });
    state.shakeSide = side;
    state.shakeUntil = t + 0.32;
    toast(state.mistakes >= MAX_MISTAKES
      ? 'That was the last heart.'
      : `Not there — ${MAX_MISTAKES - state.mistakes} heart${MAX_MISTAKES - state.mistakes === 1 ? '' : 's'} left.`);
    refreshHud();
    if (state.mistakes >= MAX_MISTAKES || state.timeLeft <= 0) {
      state.playing = false;
      const lv = state.level;
      const reason = state.mistakes >= MAX_MISTAKES ? 'Out of hearts.' : 'Out of time.';
      window.setTimeout(() => { if (state.level === lv && !state.playing) failLevel(reason); }, 450);
    }
  }
}

function useHint() {
  if (!state.playing || state.paused || state.hintsLeft <= 0 || remaining() === 0) return;
  const hidden = level().diffs.map((d, i) => i).filter((i) => !state.found.has(i));
  state.hintDiff = hidden[Math.floor(Math.random() * hidden.length)];
  state.hintUntil = now() + 1.6;
  state.hintsLeft -= 1;
  state.score = Math.max(0, state.score - 50);
  toast('One of them is circled, briefly. (−50)');
  refreshHud();
}

/* ---------------------------------------------------------------- drawing */
function drawMarker(p, d, index, t) {
  const age = t - (state.foundAt.get(index) ?? -10);
  const pop = age < 0.35 ? 1 + Math.sin((age / 0.35) * Math.PI) * 0.35 : 1;
  const rad = Math.min(d.r, 48) * pop;
  p.alpha(0.16).c(d.x, d.y, rad, '#2e8b57').alpha(1);
  p.ring(d.x, d.y, rad, '#ffffff', 7);
  p.ring(d.x, d.y, rad, '#2e8b57', 4);
  // Number badge at the top of the ring.
  const bx = d.x + rad * 0.72, by = d.y - rad * 0.72;
  p.c(bx, by, 13, '#2e8b57').ring(bx, by, 13, '#ffffff', 3)
    .txt(String(index + 1), bx, by + 1, 15, '#ffffff');
}

function drawSide(side, t) {
  const g = ctxs[side];
  const off = offCtxs[side];
  off.save();
  off.scale(SCALE, SCALE);
  level().draw(new Painter(off), side === 1, t);
  off.restore();

  g.save();
  g.clearRect(0, 0, W * SCALE, H * SCALE);
  if (state.shakeSide === side && now() < state.shakeUntil) {
    const k = (state.shakeUntil - now()) / 0.32;
    g.translate(Math.sin(now() * 70) * 7 * k * SCALE, 0);
  }
  g.drawImage(offs[side], 0, 0);
  g.scale(SCALE, SCALE);
  const p = new Painter(g);

  // Hint ring, pulsing on both pictures.
  if (state.hintDiff >= 0 && (shot || now() < state.hintUntil)) {
    const d = level().diffs[state.hintDiff];
    const pulse = 1 + Math.sin(t * 7) * 0.10;
    g.setLineDash([10, 8]);
    p.ring(d.x, d.y, Math.min(d.r, 52) * pulse, '#ffffff', 7);
    p.ring(d.x, d.y, Math.min(d.r, 52) * pulse, '#1488a6', 4);
    g.setLineDash([]);
  }

  level().diffs.forEach((d, i) => {
    if (state.found.has(i)) drawMarker(p, d, i, t);
  });

  // Wrong-click crosses fade out.
  state.wrongs = state.wrongs.filter((w) => now() - w.at < 0.8);
  for (const w of state.wrongs) {
    if (w.side !== side) continue;
    const age = now() - w.at;
    p.alpha(1 - age / 0.8);
    const s = 15;
    p.line(w.x - s, w.y - s, w.x + s, w.y + s, '#ffffff', 8)
      .line(w.x + s, w.y - s, w.x - s, w.y + s, '#ffffff', 8)
      .line(w.x - s, w.y - s, w.x + s, w.y + s, '#c0392b', 4.5)
      .line(w.x + s, w.y - s, w.x - s, w.y + s, '#c0392b', 4.5);
    p.alpha(1);
  }

  // Floating score text.
  state.floaters = state.floaters.filter((f) => now() - f.at < 1.15);
  for (const f of state.floaters) {
    if (f.side !== side) continue;
    const age = now() - f.at;
    p.alpha(1 - age / 1.15)
      .txt(f.text, f.x, f.y - age * 42, 27, f.colour);
    p.alpha(1);
  }

  // Keyboard reticle.
  if (state.kb.visible && state.kb.side === side && state.playing) {
    const { x, y } = state.kb;
    p.ring(x, y, 24, '#ffffff', 6).ring(x, y, 24, '#c4502e', 3.5)
      .line(x - 34, y, x - 14, y, '#c4502e', 3.5).line(x + 14, y, x + 34, y, '#c4502e', 3.5)
      .line(x, y - 34, x, y - 14, '#c4502e', 3.5).line(x, y + 14, x, y + 34, '#c4502e', 3.5)
      .c(x, y, 3.5, '#c4502e');
  }

  // Loupe: a 2x magnifying glass over the clean picture (no markers inside,
  // so it shows exactly what your eyes should compare).
  if (state.loupe && state.pointer && state.pointer.side === side && state.playing && !state.paused) {
    const { x, y } = state.pointer;
    const R = 92, zoom = 2.1;
    g.save();
    g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.clip();
    g.drawImage(offs[side],
      (x - R / zoom) * SCALE, (y - R / zoom) * SCALE, (2 * R / zoom) * SCALE, (2 * R / zoom) * SCALE,
      x - R, y - R, 2 * R, 2 * R);
    g.restore();
    p.ring(x, y, R, '#7a4a2b', 7).ring(x, y, R - 5, '#c99a5a', 3)
      .line(x + R * 0.72, y + R * 0.72, x + R * 0.72 + 34, y + R * 0.72 + 34, '#7a4a2b', 13)
      .c(x, y, 3, 'rgba(196,80,46,0.9)');
  }
  g.restore();
}

/* ------------------------------------------------------------------- loop */
let lastFrame = performance.now();
let shotPainted = 0;
function frame() {
  const tNow = performance.now();
  const dt = Math.min(0.1, (tNow - lastFrame) / 1000);
  lastFrame = tNow;
  if (state.playing && !state.paused && !shot) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      refreshHud();
      failLevel('Out of time.');
    } else if (Math.ceil(state.timeLeft) !== Number($('time').dataset.sec ?? -1)) {
      $('time').dataset.sec = String(Math.ceil(state.timeLeft));
      refreshHud();
    }
  }
  const t = shot ? 2.4 : now() - state.startedAt;
  drawSide(0, t);
  drawSide(1, t);
  if (shot) {
    shotPainted += 1;
    if (shotPainted >= 2) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ input */
function picturePos(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}
canvases.forEach((canvas, side) => {
  canvas.addEventListener('pointerdown', (event) => {
    const pos = picturePos(canvas, event);
    state.kb.visible = false;
    mark(side, pos.x, pos.y);
  });
  canvas.addEventListener('pointermove', (event) => {
    const pos = picturePos(canvas, event);
    state.pointer = { side, x: pos.x, y: pos.y };
  });
  canvas.addEventListener('pointerleave', () => {
    if (state.pointer?.side === side) state.pointer = null;
  });
});

$('hintBtn').addEventListener('click', useHint);
$('restartBtn').addEventListener('click', () => startLevel(state.level));
$('pauseBtn').addEventListener('click', () => setPaused(!state.paused));
$('loupeBtn').addEventListener('click', () => {
  state.loupe = !state.loupe;
  $('loupeBtn').classList.toggle('on', state.loupe);
  toast(state.loupe ? 'Loupe on — it follows your pointer over either picture.' : 'Loupe off.');
});

window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLButtonElement && (event.key === 'Enter' || event.key === ' ')) return;
  const step = event.shiftKey ? 48 : 18;
  switch (event.key) {
    case 'ArrowLeft': state.kb.x = Math.max(8, state.kb.x - step); break;
    case 'ArrowRight': state.kb.x = Math.min(W - 8, state.kb.x + step); break;
    case 'ArrowUp': state.kb.y = Math.max(8, state.kb.y - step); break;
    case 'ArrowDown': state.kb.y = Math.min(H - 8, state.kb.y + step); break;
    case 'Tab': state.kb.side = 1 - state.kb.side; break;
    case 'Enter': case ' ':
      if (state.kb.visible) mark(state.kb.side, state.kb.x, state.kb.y);
      break;
    case 'h': case 'H': useHint(); return;
    case 'm': case 'M': $('loupeBtn').click(); return;
    case 'p': case 'P': setPaused(!state.paused); return;
    case 'r': case 'R': startLevel(state.level); return;
    default:
      if (/^[1-6]$/.test(event.key)) startLevel(Number(event.key) - 1);
      return;
  }
  state.kb.visible = true;
  event.preventDefault();
});

/* --------------------------------------------------------- screenshot mode */
function stageShot(name) {
  const stage = (levelIndex, foundIdx, score, timeLeft, mistakes, hintIdx = -1) => {
    startLevel(levelIndex);
    state.score = score;
    state.timeLeft = timeLeft;
    state.mistakes = mistakes;
    foundIdx.forEach((i) => {
      state.found.add(i);
      state.foundAt.set(i, -10);
    });
    if (hintIdx >= 0) {
      state.hintDiff = hintIdx;
      state.hintsLeft = HINTS_PER_LEVEL - 1;
    }
    refreshHud();
  };
  if (name === 'play') stage(2, [1, 2, 4], 620, 96, 1, 0);
  else if (name === 'night') stage(4, [0, 2, 4, 7], 1180, 104, 1);
  else if (name === 'end') {
    stage(1, [0, 1, 2, 3, 4, 5], 940, 47, 1);
    completeLevel();
  } else stage(0, [0, 4], 230, 94, 0);
}

if (shot) stageShot(shot);
else startLevel(0);
requestAnimationFrame(frame);
