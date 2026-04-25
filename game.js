/* =============================================================
   CRIPTO-NOTES: FIREWALL — Motor del joc (Vanilla JS)
   ============================================================= */
'use strict';

// =============================================================
// CONSTANTS GENERALS
// =============================================================
const NOTES = ['DO', 'RE', 'MI', 'FA', 'SOL', 'LA', 'SI'];
const KEY_TO_NOTE = { A: 'DO', S: 'RE', D: 'MI', F: 'FA', G: 'SOL', H: 'LA', J: 'SI' };

// Geometria del pentagrama dins del canvas (clau de sol).
// pos 0 = línia superior; cada +1 = mig pas (línia ↔ espai).
const STAFF = {
  topLineY: 130,
  bottomLineY: 230,
  lineGap: 25,        // distància entre dues línies adjacents
  halfStep: 12.5,     // mig pas (línia ↔ espai)
  leftX: 110,         // on comença el pentagrama (just darrere del mur)
  rightX: 940,        // on acaba (limit dret del canvas útil)
  wallX: 88,          // posició x del mur làser
};

// Posicions del pentagrama. -2..-1 sobre, 0..8 dins, 9..10 sota.
const STAFF_POSITIONS = {
  '-2': { name: 'LA',  kind: 'ledger' },  // 1a línia addicional superior (LA agut)
  '-1': { name: 'SOL', kind: 'space'  },  // espai sobre la pauta
   0:   { name: 'FA',  kind: 'line'   },  // 5a línia
   1:   { name: 'MI',  kind: 'space'  },
   2:   { name: 'RE',  kind: 'line'   },
   3:   { name: 'DO',  kind: 'space'  },
   4:   { name: 'SI',  kind: 'line'   },
   5:   { name: 'LA',  kind: 'space'  },
   6:   { name: 'SOL', kind: 'line'   },
   7:   { name: 'FA',  kind: 'space'  },
   8:   { name: 'MI',  kind: 'line'   },  // 1a línia
   9:   { name: 'RE',  kind: 'space'  },  // espai sota la pauta
  10:   { name: 'DO',  kind: 'ledger' },  // 1a línia addicional inferior (DO greu)
};

// Configuració per tier. Cada paràmetre [start, end] s'interpola linealment
// entre el primer i l'últim nivell del tier. Els valors d'inici de cada tier
// són una mica més tous que el final del tier anterior: això dona "aire" al
// jugador quan ha d'aprendre posicions noves o quan apareixen els grups.
//
// Progressió pedagògica:
//   Tier 1 (1-4):  DO · MI · SOL          (3 posicions, sense grups)
//   Tier 2 (5-8):  RE · FA · LA           (3 posicions noves)
//   Tier 3 (9-12): DO RE MI FA SOL        (pentacord — combina les apreses)
//   Tier 4 (13-16): escala completa       (entren SI, LA i MI/FA aguts + GRUPS)
//   Tier 5 (17-20): rang extrem           (línies addicionals + grups de 3)
const TIER_CONFIG = {
  1: {
    range: [1, 4],
    positions: [3, 8, 6],                    // DO C5, MI E4 (baixa), SOL G4
    tag: 'DO·MI·SOL',
    speed:       [55,   80],
    interval:    [2400, 2000],
    target:      [15,   18],
    groupChance: [0,    0],
    groupMax: 1,
  },
  2: {
    range: [5, 8],
    positions: [2, 7, 5],                    // RE D5, FA F4 (baixa), LA A4
    tag: 'RE·FA·LA',
    speed:       [75,   105],                // alleujament: 75 < 80 (final tier 1)
    interval:    [2100, 1700],               // alleujament: 2100 > 2000
    target:      [18,   22],
    groupChance: [0,    0],
    groupMax: 1,
  },
  3: {
    range: [9, 12],
    positions: [3, 2, 8, 7, 6],              // pentacord amb posicions ja apreses
    tag: 'PENTACORD',
    speed:       [100,  140],                // alleujament: 100 < 105
    interval:    [1750, 1350],
    target:      [22,   26],
    groupChance: [0,    0],
    groupMax: 1,
  },
  4: {
    range: [13, 16],
    positions: [0, 1, 2, 3, 4, 5, 6, 7, 8],  // tota la pauta (s'hi sumen SI, LA, MI/FA aguts)
    tag: 'ESCALA',
    speed:       [130,  180],                // alleujament + entrada suau dels grups
    interval:    [1400, 950],
    target:      [26,   30],
    groupChance: [0.20, 0.40],
    groupMax: 2,
  },
  5: {
    range: [17, 20],
    positions: [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    tag: 'EXTREM',
    speed:       [175,  260],
    interval:    [1000, 580],
    target:      [30,   36],
    groupChance: [0.45, 0.70],
    groupMax: 3,
  },
};

function lerp(a, b, t) { return a + (b - a) * t; }

function tierOf(i) {
  if (i <= 4) return 1;
  if (i <= 8) return 2;
  if (i <= 12) return 3;
  if (i <= 16) return 4;
  return 5;
}

function buildLevels() {
  const levels = [];
  for (let i = 1; i <= 20; i++) {
    const tier = tierOf(i);
    const cfg = TIER_CONFIG[tier];
    const span = cfg.range[1] - cfg.range[0];
    const t = span === 0 ? 0 : (i - cfg.range[0]) / span;
    levels.push({
      num: i,
      positions: cfg.positions,
      tag: cfg.tag,
      tier,
      speed:         Math.round(lerp(cfg.speed[0],       cfg.speed[1],       t)),
      spawnInterval: Math.round(lerp(cfg.interval[0],    cfg.interval[1],    t)),
      target:        Math.round(lerp(cfg.target[0],      cfg.target[1],      t)),
      groupChance:           lerp(cfg.groupChance[0], cfg.groupChance[1], t),
      groupMin: cfg.groupMax >= 2 ? 2 : 1,
      groupMax: cfg.groupMax,
      groupGap: cfg.groupMax >= 3 ? 180 : 240,
    });
  }
  return levels;
}
const LEVELS = buildLevels();

// =============================================================
// ESTAT GLOBAL
// =============================================================
const state = {
  currentScreen: 'screen-landing',
  unlockedLevel: 1,
  completed: new Set(),
  // partida
  level: null,
  viruses: [],
  particles: [],
  shockwaves: [],
  lives: 3,
  destroyed: 0,
  spawnTimer: 0,
  running: false,
  paused: false,
  lastFrame: 0,
  ended: false,
};

// =============================================================
// LOCALSTORAGE — progressió persistent
// =============================================================
const SAVE_KEY = 'cripto_notes_firewall_v1';
function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    state.unlockedLevel = Math.max(1, Math.min(20, data.unlocked || 1));
    state.completed = new Set(data.completed || []);
  } catch (e) { /* ignorem */ }
}
function saveProgress() {
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    unlocked: state.unlockedLevel,
    completed: [...state.completed],
  }));
}
function resetProgress() {
  state.unlockedLevel = 1;
  state.completed = new Set();
  saveProgress();
  renderLevelGrid();
}

// =============================================================
// GESTIÓ DE PANTALLES
// =============================================================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
  state.currentScreen = id;
}

// =============================================================
// SELECTOR DE NIVELLS — render
// =============================================================
function renderLevelGrid() {
  const grid = document.getElementById('level-grid');
  grid.innerHTML = '';
  LEVELS.forEach(lv => {
    const card = document.createElement('button');
    const locked = lv.num > state.unlockedLevel;
    const completed = state.completed.has(lv.num);
    card.className = 'level-card tier-' + lv.tier + (locked ? ' locked' : '') + (completed ? ' completed' : '');
    card.innerHTML = locked
      ? `<div class="lvl-num">🔒</div><div class="lvl-tag">N${String(lv.num).padStart(2,'0')}</div>`
      : `<div class="lvl-num">${String(lv.num).padStart(2,'0')}</div><div class="lvl-tag">${lv.tag}</div>`;
    if (!locked) card.addEventListener('click', () => startLevel(lv.num));
    grid.appendChild(card);
  });
}

// =============================================================
// MODAL GENÈRIC
// =============================================================
const modal = document.getElementById('modal');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalPrimary = document.getElementById('modal-primary');
const modalSecondary = document.getElementById('modal-secondary');

function openModal({ title, body, primary, onPrimary, secondary, onSecondary }) {
  modalTitle.innerHTML = title;
  modalBody.innerHTML = body;
  modalPrimary.textContent = primary || 'OK';
  modalPrimary.onclick = () => { closeModal(); onPrimary && onPrimary(); };
  if (secondary) {
    modalSecondary.textContent = secondary;
    modalSecondary.style.display = '';
    modalSecondary.onclick = () => { closeModal(); onSecondary && onSecondary(); };
  } else {
    modalSecondary.style.display = 'none';
  }
  modal.classList.remove('hidden');
}
function closeModal() { modal.classList.add('hidden'); }

// =============================================================
// CANVAS — referències i utilitats
// =============================================================
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

function yForPosition(pos) {
  return STAFF.topLineY + pos * STAFF.halfStep;
}

function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

// =============================================================
// ÀUDIO — síntesi via Web Audio API (sense fitxers)
// =============================================================
let audioCtx = null;
function getAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { audioCtx = null; }
  }
  return audioCtx;
}
function playTone(freq, dur, type = 'square', vol = 0.18) {
  const a = getAudio(); if (!a) return;
  const t = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function sfxDestroy() {
  playTone(660, 0.09, 'square', 0.18);
  setTimeout(() => playTone(990, 0.10, 'sine', 0.14), 50);
}
function sfxError() { playTone(120, 0.14, 'sawtooth', 0.18); }
function sfxImpact() {
  playTone(70, 0.40, 'sawtooth', 0.32);
  playTone(50, 0.50, 'square', 0.22);
}
function sfxLevelUp() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => playTone(f, 0.14, 'square', 0.20), i * 90));
}
function sfxGameOver() {
  [400, 320, 240, 160].forEach((f, i) => setTimeout(() => playTone(f, 0.20, 'sawtooth', 0.22), i * 130));
}

// =============================================================
// PARTIDA — inicialització i lifecycle
// =============================================================
function startLevel(num) {
  const lv = LEVELS[num - 1];
  if (!lv) return;
  state.level = lv;
  state.viruses = [];
  state.particles = [];
  state.shockwaves = [];
  state.lives = 3;
  state.destroyed = 0;
  state.spawnTimer = 1000; // espera curta abans del primer spawn
  state.paused = false;
  state.ended = false;
  state.running = true;

  document.getElementById('hud-level').textContent = String(num).padStart(2, '0');
  document.getElementById('hud-score').textContent = `0 / ${lv.target}`;
  updateLivesHUD();

  showScreen('screen-game');
  // Despertem l'AudioContext en interacció directa
  getAudio() && audioCtx.state === 'suspended' && audioCtx.resume();

  state.lastFrame = performance.now();
  requestAnimationFrame(loop);
}

function endLevel(victory) {
  if (state.ended) return;
  state.ended = true;
  state.running = false;
  const lv = state.level;

  if (victory) {
    state.completed.add(lv.num);
    if (lv.num === state.unlockedLevel && lv.num < 20) state.unlockedLevel = lv.num + 1;
    saveProgress();
    sfxLevelUp();
    openModal({
      title: '<span class="cyan">SERVIDOR</span> <span class="magenta">ASSEGURAT</span>',
      body: `Has destruït <strong>${lv.target}</strong> virus. Nivell ${lv.num} completat.<br>` +
            (lv.num < 20 ? `Servidor ${lv.num + 1} desbloquejat.` : 'Has dominat tots els servidors!'),
      primary: lv.num < 20 ? 'SEGÜENT NIVELL' : 'TORNAR',
      onPrimary: () => {
        if (lv.num < 20) startLevel(lv.num + 1);
        else { showScreen('screen-levels'); renderLevelGrid(); }
      },
      secondary: 'TORNAR',
      onSecondary: () => { showScreen('screen-levels'); renderLevelGrid(); },
    });
  } else {
    sfxGameOver();
    openModal({
      title: '<span class="magenta">FIREWALL</span> <span class="cyan">CAIGUT</span>',
      body: `El sistema ha estat compromès al nivell ${lv.num}.<br>Virus destruïts: ${state.destroyed} / ${lv.target}.`,
      primary: 'REINTENTAR',
      onPrimary: () => startLevel(lv.num),
      secondary: 'TORNAR',
      onSecondary: () => { showScreen('screen-levels'); renderLevelGrid(); },
    });
  }
}

function abandonLevel() {
  state.running = false;
  state.ended = true;
  showScreen('screen-levels');
  renderLevelGrid();
}

function togglePause() {
  if (!state.running || state.ended) return;
  state.paused = !state.paused;
  const btn = document.getElementById('btn-pause');
  btn.textContent = state.paused ? '▶ REPRENDRE' : '⏸ PAUSA';
  const overlay = document.getElementById('game-overlay');
  if (state.paused) {
    overlay.textContent = '// PAUSA //';
    overlay.classList.add('show');
  } else {
    overlay.classList.remove('show');
    state.lastFrame = performance.now();
    requestAnimationFrame(loop);
  }
}

// =============================================================
// SPAWN
// =============================================================
function spawn() {
  const lv = state.level;
  const isGroup = Math.random() < lv.groupChance;
  const count = isGroup ? randInt(lv.groupMin, lv.groupMax) : 1;
  for (let i = 0; i < count; i++) {
    const pos = pickRandom(lv.positions);
    const def = STAFF_POSITIONS[pos];
    state.viruses.push({
      pos,
      x: W + 30 + i * lv.groupGap,
      y: yForPosition(pos),
      name: def.name,
      kind: def.kind,
      glow: Math.random() * Math.PI * 2,
      destroyed: false,
    });
  }
}

// =============================================================
// INPUT — premuda d'una nota
// =============================================================
function pressNote(noteName, sourceKey = null) {
  if (!state.running || state.paused || state.ended) return;
  // efecte visual al botó
  const btn = document.querySelector(`.key-btn[data-note="${noteName}"]`);
  if (btn) {
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 110);
  }

  // Busquem el virus més proper al mur (x mínima) que encara no s'ha destruït.
  let leftmost = null;
  for (const v of state.viruses) {
    if (v.destroyed) continue;
    if (!leftmost || v.x < leftmost.x) leftmost = v;
  }

  if (leftmost && leftmost.name === noteName) {
    destroyVirus(leftmost);
  } else {
    sfxError();
    flashKey(btn, '#ff2266');
  }
}

function flashKey(btn, color) {
  if (!btn) return;
  btn.style.boxShadow = `0 0 30px ${color}`;
  setTimeout(() => { btn.style.boxShadow = ''; }, 160);
}

function destroyVirus(v) {
  v.destroyed = true;
  state.destroyed++;
  spawnParticles(v.x, v.y, v.kind === 'ledger' ? '#ffea00' : '#00ffff');
  state.shockwaves.push({ x: v.x, y: v.y, r: 8, life: 1.0 });
  sfxDestroy();
  document.getElementById('hud-score').textContent = `${state.destroyed} / ${state.level.target}`;
  if (state.destroyed >= state.level.target) endLevel(true);
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 16; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 200;
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      life: 1.0,
      color,
      size: 2 + Math.random() * 2.5,
    });
  }
}

function loseLife() {
  state.lives--;
  updateLivesHUD();
  sfxImpact();
  const wrapper = document.querySelector('.canvas-wrapper');
  wrapper.classList.add('shake');
  wrapper.classList.add('flash-red');
  setTimeout(() => wrapper.classList.remove('shake'), 450);
  setTimeout(() => wrapper.classList.remove('flash-red'), 460);
  if (state.lives <= 0) endLevel(false);
}

function updateLivesHUD() {
  const el = document.getElementById('hud-lives');
  el.textContent = '🛡️ '.repeat(Math.max(0, state.lives)).trim() || '— SENSE ESCUTS —';
}

// =============================================================
// LOOP — actualització + renderització
// =============================================================
function loop(ts) {
  if (!state.running || state.paused) return;
  const dt = Math.min((ts - state.lastFrame) / 1000, 0.05);
  state.lastFrame = ts;

  update(dt);
  render();

  if (state.running && !state.paused) requestAnimationFrame(loop);
}

function update(dt) {
  const lv = state.level;

  // spawn
  state.spawnTimer -= dt * 1000;
  if (state.spawnTimer <= 0) {
    spawn();
    state.spawnTimer = lv.spawnInterval + (Math.random() * 400 - 200);
  }

  // moviment dels virus
  for (const v of state.viruses) {
    if (v.destroyed) continue;
    v.x -= lv.speed * dt;
    v.glow += dt * 4;
    if (v.x <= STAFF.wallX + 8) {
      v.destroyed = true;
      loseLife();
    }
  }

  // partícules
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt * 2.0;
  }

  // ones expansives
  for (const s of state.shockwaves) {
    s.r += dt * 220;
    s.life -= dt * 2.4;
  }

  // neteja
  state.viruses = state.viruses.filter(v => !v.destroyed && v.x > -50);
  state.particles = state.particles.filter(p => p.life > 0);
  state.shockwaves = state.shockwaves.filter(s => s.life > 0);
}

// =============================================================
// RENDER
// =============================================================
function render() {
  ctx.clearRect(0, 0, W, H);

  drawBackdrop();
  drawStaff();
  drawClef();
  drawWall();
  drawShockwaves();
  for (const v of state.viruses) drawNote(v);
  drawParticles();
  drawProgressBar();
}

function drawBackdrop() {
  // gradient horitzontal subtil cap al mur
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, 'rgba(255, 0, 255, 0.15)');
  grad.addColorStop(0.15, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 255, 255, 0.06)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

function drawStaff() {
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#00ffff';
  ctx.shadowBlur = 10;
  for (let i = 0; i < 5; i++) {
    const y = STAFF.topLineY + i * STAFF.lineGap;
    ctx.beginPath();
    ctx.moveTo(STAFF.leftX - 8, y);
    ctx.lineTo(STAFF.rightX + 12, y);
    ctx.stroke();
  }
  // marges verticals (com una "consola" estilitzada)
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 0, 255, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(STAFF.rightX + 12, STAFF.topLineY - 30);
  ctx.lineTo(STAFF.rightX + 12, STAFF.bottomLineY + 30);
  ctx.stroke();
  ctx.restore();
}

function drawClef() {
  // Clau de sol estilitzada — caràcter unicode amb glow.
  ctx.save();
  ctx.fillStyle = '#00ffff';
  ctx.shadowColor = '#00ffff';
  ctx.shadowBlur = 14;
  ctx.font = 'bold 78px serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('𝄞', STAFF.leftX - 8, STAFF.topLineY + 2 * STAFF.lineGap + 4);
  ctx.restore();
}

function drawWall() {
  const x = STAFF.wallX;
  // base vertical
  ctx.save();
  const grad = ctx.createLinearGradient(x - 18, 0, x + 6, 0);
  grad.addColorStop(0, 'rgba(255, 0, 255, 0)');
  grad.addColorStop(0.6, 'rgba(255, 0, 255, 0.55)');
  grad.addColorStop(1, 'rgba(255, 0, 255, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(x - 18, 0, 22, H);

  ctx.strokeStyle = '#ff00ff';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ff00ff';
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, H);
  ctx.stroke();

  // patrons de circuit damunt el mur (efecte "firewall")
  ctx.strokeStyle = 'rgba(255, 200, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.shadowBlur = 0;
  const t = performance.now() / 700;
  for (let i = 0; i < 6; i++) {
    const y = (((t * 30 + i * 60) % H) + H) % H;
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x - 4, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawNote(v) {
  const baseColor = v.kind === 'ledger' ? '#ffea00' : '#00ffff';
  const glowColor = v.kind === 'ledger' ? '#ffea00' : '#ff00ff';

  ctx.save();

  // Línies addicionals (si és LA agut o DO greu, etc.).
  if (v.kind === 'ledger') {
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(v.x - 18, v.y);
    ctx.lineTo(v.x + 18, v.y);
    ctx.stroke();
  }
  // Si està fora del pentagrama però en posició d'espai, també dibuixem
  // una mica de línia addicional contigua si cal (DO greu pos 10 ja és ledger).
  if (v.pos === 9) {
    // RE sota: espai entre pos 8 (línia inferior) i pos 10 (ledger). cap línia addicional.
  }
  if (v.pos === -1) {
    // SOL sobre: espai entre pos 0 i pos -2.
  }

  // halo de neó al voltant
  const pulse = 1 + Math.sin(v.glow) * 0.08;
  ctx.fillStyle = glowColor;
  ctx.globalAlpha = 0.18;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.ellipse(v.x, v.y, 22 * pulse, 17 * pulse, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // capçal de la nota
  ctx.globalAlpha = 1;
  ctx.fillStyle = baseColor;
  ctx.shadowColor = baseColor;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.ellipse(v.x, v.y, 15, 11, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // anell intern fosc per donar contrast
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#0a0228';
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.ellipse(v.x, v.y, 9, 6, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // núvol central petit (com un node de dades)
  ctx.globalAlpha = 1;
  ctx.fillStyle = baseColor;
  ctx.shadowColor = baseColor;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(v.x, v.y, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawShockwaves() {
  for (const s of state.shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff00ff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawProgressBar() {
  const lv = state.level;
  if (!lv) return;
  const pct = Math.min(1, state.destroyed / lv.target);
  const x = STAFF.leftX, y = H - 18, w = STAFF.rightX - STAFF.leftX, h = 6;

  ctx.save();
  ctx.strokeStyle = 'rgba(0, 255, 255, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = '#00ffff';
  ctx.shadowColor = '#00ffff';
  ctx.shadowBlur = 12;
  ctx.fillRect(x + 1, y + 1, (w - 2) * pct, h - 2);
  ctx.restore();
}

// =============================================================
// INPUT — events globals
// =============================================================
window.addEventListener('keydown', e => {
  // Activem àudio amb la primera tecla (Chrome autoplay policy)
  getAudio() && audioCtx.state === 'suspended' && audioCtx.resume();

  if (e.repeat) return;
  if (state.currentScreen !== 'screen-game') return;
  const k = e.key.toUpperCase();
  if (KEY_TO_NOTE[k]) {
    e.preventDefault();
    pressNote(KEY_TO_NOTE[k]);
  } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    togglePause();
  }
});

document.querySelectorAll('.key-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    getAudio() && audioCtx.state === 'suspended' && audioCtx.resume();
    pressNote(btn.dataset.note);
  });
});

// Botons amb data-action — delegació senzilla
document.body.addEventListener('click', e => {
  const t = e.target.closest('[data-action]');
  if (!t) return;
  const action = t.dataset.action;
  switch (action) {
    case 'start-levels':
      renderLevelGrid();
      showScreen('screen-levels');
      break;
    case 'open-tutorial':
      showScreen('screen-tutorial');
      break;
    case 'back-landing':
      showScreen('screen-landing');
      break;
    case 'back-landing-from-tutorial':
      renderLevelGrid();
      showScreen('screen-levels');
      break;
    case 'back-levels':
      openModal({
        title: '<span class="magenta">ABANDONAR</span> <span class="cyan">MISSIÓ?</span>',
        body: 'Es perdrà el progrés d\'aquesta partida.',
        primary: 'SÍ, SORTIR',
        onPrimary: abandonLevel,
        secondary: 'CANCEL·LAR',
      });
      break;
    case 'pause':
      togglePause();
      break;
    case 'reset-progress':
      openModal({
        title: '<span class="magenta">ESBORRAR</span> <span class="cyan">PROGRÉS?</span>',
        body: 'Es bloquejaran tots els nivells excepte el primer.',
        primary: 'SÍ, ESBORRAR',
        onPrimary: resetProgress,
        secondary: 'CANCEL·LAR',
      });
      break;
  }
});

// =============================================================
// BOOTSTRAP
// =============================================================
loadProgress();
renderLevelGrid();
showScreen('screen-landing');
