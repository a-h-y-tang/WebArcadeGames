// ---------------------------------------------------------------------------
// Light of the World: turn the mirrors until every lampstand is lit. This file
// is the game around the rules in rules.js: turns, progress, drawing, input.
// See DESIGN.md.
// ---------------------------------------------------------------------------

const SAVE_KEY = 'lightoftheworld-progress';
const MIN_SIZE = 200;
const MAX_SIZE = 720;
const GAP = 8;                  // the flex gap in style.css
const SIDE_COLUMN = 230;        // the column beside the board, in style.css
const FIT_CHECK_MS = 150;
const WIN_PAUSE_MS = 1100;      // time to see the lit board
const TURN_MS = 140;
const GLOW_MS = 220;
const RAY_STEP_MS = 24;         // new light crosses one cell in this time...
const RAY_MAX_MS = 420;         // ...but never takes longer than this in all

const INK = {
    1: '#ff5a5a', 2: '#4fe077', 3: '#ffd24d', 4: '#6aabff',
    5: '#ff7ae6', 6: '#4de3e3', 7: '#ffffff',
};

const el = id => document.getElementById(id);
const wrap         = el('wrap');
const stage        = el('stage');
const canvas       = el('canvas');
const ctx          = canvas.getContext('2d');
const overlay      = el('overlay');
const overlayTitle = el('overlay-title');
const overlayStars = el('overlay-stars');
const overlayScore = el('overlay-score');
const overlaySub   = el('overlay-sub');
const levelsEl     = el('levels');
const btnStart     = el('btn-start');
const btnClose     = el('btn-close');

// --- State (var so tests can reach it as window.*) -------------------------
var state = 'idle';         // 'idle' | 'playing' | 'won'
var level = 1;              // 1-based
var moves = 0;
var grid;                   // grid[y][x], cells from parseBoard()
var light;                  // traceLight(grid), kept up to date
var history_ = [];          // [x, y] of each mirror turned, for undo
var hint = null;            // [x, y] of the mirror to turn next
var hinted = false;         // a hint was used on this board
var cursor = { x: 0, y: 0, shown: false };
var menuOpen = false;       // the board list is covering the game
var progress = loadProgress();
var viewSize = 400;         // side of the square canvas in CSS pixels
let winTimer = null;

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------
const canPlay = () => state === 'playing' && !menuOpen;
const isMirror = (x, y) => Boolean(grid[y] && grid[y][x] && grid[y][x].type === 'mirror');

function flipMirror(x, y) {
    grid[y][x].orient = flip(grid[y][x].orient);
    turning.set(`${x},${y}`, performance.now());
    hint = null;
    relight();
}

function turn(x, y) {
    if (!canPlay() || !isMirror(x, y)) return;
    history_.push([x, y]);
    moves++;
    flipMirror(x, y);
    announce(`${light.lit.size} of ${cellsOf(grid, 'target').length} lampstands lit.`);
    if (isSolved(grid, light)) win();
    refresh();
}

function undo() {
    if (!canPlay() || !history_.length) return;
    moves--;
    flipMirror(...history_.pop());
    refresh();
}

function showHint() {
    if (!canPlay()) return;
    hint = solveBoard(grid)[0];
    hinted = true;
    announce(`Turn the mirror in row ${hint[1] + 1}, column ${hint[0] + 1}.`);
    refresh();
}

function resetBoard() {
    if (canPlay()) setBoard();
}

// ---------------------------------------------------------------------------
// Moving between boards
// ---------------------------------------------------------------------------
/** Puts the current board out as it starts. */
function setBoard() {
    grid = parseBoard(LEVELS[level - 1].rows);
    moves = 0;
    history_ = [];
    hint = null;
    relight();
    refresh();
}

function startLevel(n) {
    clearTimeout(winTimer);
    level = n;
    state = 'playing';
    menuOpen = false;
    hinted = false;
    rays.clear();   // so the light sets out from the lamp again
    glow.clear();
    turning.clear();
    overlay.classList.remove('visible');
    setBoard();
    const [x, y] = mirrorsOf(grid)[0];
    cursor = { x, y, shown: false };
}

function win() {
    state = 'won';
    const stars = starsFor(moves, LEVELS[level - 1].par, hinted);
    const i = level - 1;
    progress.best[i] = progress.best[i] ? Math.min(progress.best[i], moves) : moves;
    progress.stars[i] = Math.max(progress.stars[i], stars);
    saveProgress();
    clearTimeout(winTimer);
    winTimer = setTimeout(() => showWin(stars), WIN_PAUSE_MS);
}

function showWin(stars) {
    const l = LEVELS[level - 1];
    const last = level === LEVELS.length;
    const total = progress.stars.reduce((a, b) => a + b, 0);
    const line = `${moves} ${moves === 1 ? 'turn' : 'turns'}, par ${l.par}`;
    showOverlay({
        title: last ? 'All twelve boards are lit' : 'Every lampstand is lit',
        stars: '★'.repeat(stars) + '☆'.repeat(3 - stars),
        score: last ? `${line}. You have ${total} of ${LEVELS.length * 3} stars.` : line,
        sub: `“${l.verse}” — ${l.ref}`,
        button: last ? 'Choose a board' : 'Next board',
    });
    announce(`${overlayTitle.textContent}. ${line}.`);
}

function showOverlay({ title, stars = '', score = '', sub = '', button }) {
    overlayTitle.textContent = title;
    overlayStars.textContent = stars;
    overlayScore.textContent = score;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    btnStart.hidden = false;
    levelsEl.hidden = true;
    btnClose.hidden = true;
    overlay.classList.add('visible');
}

/** What the big overlay button does. */
function goOn() {
    if (!overlay.classList.contains('visible') || menuOpen) return;
    if (state === 'won' && level < LEVELS.length) startLevel(level + 1);
    else if (state === 'won' || progress.stars.every(Boolean)) showLevels();
    else startLevel(unlocked());
}

function showLevels() {
    // Opened in the pause after a win: count the board as finished with.
    clearTimeout(winTimer);
    showOverlay({ title: 'Boards', button: '' });
    menuOpen = true;
    btnStart.hidden = true;
    levelsEl.hidden = false;
    btnClose.hidden = state !== 'playing';
    levelsEl.replaceChildren(...LEVELS.map((l, i) => {
        const b = document.createElement('button');
        const n = progress.stars[i];
        const open = i < unlocked();
        b.type = 'button';
        b.disabled = !open;
        b.className = i === level - 1 ? 'now' : '';
        const s = document.createElement('small');
        s.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
        b.append(String(i + 1), s);
        b.title = l.name;
        b.setAttribute('aria-label', `Board ${i + 1}, ${l.name}, ` +
            (n ? `${n} ${n === 1 ? 'star' : 'stars'}` : open ? 'not lit yet' : 'locked'));
        b.addEventListener('click', () => startLevel(i + 1));
        return b;
    }));
    refresh();
}

function closeLevels() {
    if (!menuOpen || state !== 'playing') return;
    menuOpen = false;
    overlay.classList.remove('visible');
    refresh();
}

// ---------------------------------------------------------------------------
// Saved progress. Anything unreadable is treated as "not lit yet", and the
// game plays on without saving if the browser refuses storage.
// ---------------------------------------------------------------------------
function loadProgress() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (_) { /* start afresh */ }
    const at = (name, i) => (raw && Array.isArray(raw[name]) ? raw[name][i] : 0);
    const out = { best: [], stars: [] };
    LEVELS.forEach((_, i) => {
        const best = at('best', i);
        const stars = at('stars', i);
        const ok = Number.isInteger(best) && best > 0 && Number.isInteger(stars) && stars >= 1 && stars <= 3;
        out.best.push(ok ? best : 0);
        out.stars.push(ok ? stars : 0);
    });
    return out;
}

function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (_) { /* play on */ }
}

/** The highest board that may be opened: the first one not yet lit. */
function unlocked() {
    const i = progress.stars.findIndex(s => !s);
    return i < 0 ? LEVELS.length : i + 1;
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function announce(text) {
    el('announce').textContent = text;
}

function refresh() {
    const l = LEVELS[level - 1];
    el('level').textContent = `${level} / ${LEVELS.length}`;
    el('lit').textContent = `${light.lit.size} / ${cellsOf(grid, 'target').length}`;
    el('moves').textContent = moves;
    el('par').textContent = l.par;
    el('best').textContent = progress.best[level - 1] || '—';
    el('board-name').textContent = `${l.name} · ${l.ref}`;
    el('tip').textContent = l.tip;
    el('mixes').hidden = Boolean(l.tip);
    el('btn-undo').disabled = !canPlay() || !history_.length;
    for (const id of ['hint', 'reset']) el(`btn-${id}`).disabled = !canPlay();
    dirty = true;
}

// ---------------------------------------------------------------------------
// Fitting the window. The canvas is a square of `viewSize` CSS pixels, as large
// as the window allows once everything around it has been measured.
// ---------------------------------------------------------------------------
let lastFitKey = '';
let lastFitCheck = -Infinity;

function fitBoard() {
    const side = innerWidth > innerHeight * 1.2 && innerHeight < 560;
    wrap.classList.toggle('side', side);
    const pad = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    let availW = innerWidth - 16;
    let availH = innerHeight - pad - 16;
    if (side) {
        availW -= SIDE_COLUMN + 16;
    } else {
        for (const child of wrap.children) {
            const cs = getComputedStyle(child);
            if (child === stage || cs.display === 'none' || cs.position === 'absolute') continue;
            availH -= child.offsetHeight + GAP;
        }
    }
    const size = Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.floor(Math.min(availW, availH))));
    const dpr = window.devicePixelRatio || 1;
    const key = `${size} ${side} ${dpr}`;
    if (key === lastFitKey) return;
    lastFitKey = key;
    viewSize = size;
    canvas.width = canvas.height = Math.round(size * dpr);
    document.documentElement.style.setProperty('--s', size + 'px');
    draw(performance.now());
}

function geometry() {
    const margin = viewSize * 0.01;
    const cell = (viewSize - margin * 2) / Math.max(grid.length, grid[0].length);
    return { cell, x0: (viewSize - grid[0].length * cell) / 2, y0: (viewSize - grid.length * cell) / 2 };
}

function cellCentre(x, y) {
    const { cell, x0, y0 } = geometry();
    return { x: x0 + (x + 0.5) * cell, y: y0 + (y + 0.5) * cell };
}

// ---------------------------------------------------------------------------
// Movement. The rules change at once; the picture catches up. New light runs
// out from where it changed, a lampstand brightens when the light gets there,
// and a mirror swings round. None of it is waited for.
// ---------------------------------------------------------------------------
let rays = new Map();       // key of each piece of light -> { from, ms }: when it is drawn
const glow = new Map();     // "x,y" of a lit lampstand -> when its light arrives
const turning = new Map();  // "x,y" of a mirror -> when it was turned
let movingUntil = 0;        // redraw every frame until then
let dirty = true;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const segKey = s => [s.x, s.y, s.dx, s.dy, s.color].join();

/** Works the light out again after the board changed. */
function relight() {
    light = traceLight(grid);
    const now = performance.now();
    const fresh = light.segs.filter(s => !rays.has(segKey(s)));
    const first = Math.min(...fresh.map(s => s.depth));
    const steps = Math.max(...fresh.map(s => s.depth)) - first + 1;
    const ms = calm.matches ? 0 : Math.min(RAY_STEP_MS, RAY_MAX_MS / steps);
    const next = new Map();
    for (const s of light.segs) {
        const key = segKey(s);
        next.set(key, rays.get(key) || { from: now + (s.depth - first) * ms, ms });
    }
    rays = next;
    for (const key of glow.keys()) if (!light.lit.has(key)) glow.delete(key);
    for (const [key, depth] of light.lit) {
        if (!glow.has(key)) glow.set(key, fresh.length ? now + Math.max(0, depth - first + 1) * ms : now);
    }
    movingUntil = now + RAY_MAX_MS + GLOW_MS + 50;
    dirty = true;
}

const ease = (now, from, ms) => (calm.matches || ms <= 0 ? 1 : Math.max(0, Math.min(1, (now - from) / ms)));

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

function letter(text, x, y, size, colour) {
    ctx.fillStyle = colour;
    ctx.font = `700 ${size}px "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + size * 0.05);
}

function drawFloor(cell) {
    ctx.fillStyle = '#0c0818';
    ctx.fillRect(0, 0, viewSize, viewSize);
    grid.forEach((row, y) => row.forEach((c, x) => {
        const p = cellCentre(x, y);
        const s = cell * 0.96;
        ctx.fillStyle = (x + y) % 2 ? '#191129' : '#1d1430';
        ctx.beginPath();
        ctx.roundRect(p.x - s / 2, p.y - s / 2, s, s, cell * 0.08);
        ctx.fill();
    }));
}

function drawLight(cell, now) {
    // A wide soft pass, then a narrow bright one. The soft one has flat ends, as
    // round ones would overlap and show as a bead in every cell.
    for (const [width, alpha, cap] of [[0.24, 0.2, 'butt'], [0.075, 1, 'round']]) {
        ctx.globalAlpha = alpha;
        ctx.lineCap = cap;
        for (const s of light.segs) {
            const r = rays.get(segKey(s));
            const t = calm.matches ? 1 : r.ms ? (now - r.from) / r.ms : 1;
            if (t <= 0) continue;
            // Light stops at the face of a wall or lamp, and at the board's edge.
            const reach = ['wall', 'emitter'].includes(s.hits) ? 0.58 : s.hits === 'edge' ? 0.5 : 1;
            const len = cell * Math.min(1, t) * reach;
            const p = cellCentre(s.x, s.y);
            const x = p.x + Math.abs(s.dy) * s.lane * cell * 0.06;
            const y = p.y + Math.abs(s.dx) * s.lane * cell * 0.06;
            ctx.strokeStyle = INK[s.color];
            ctx.lineWidth = cell * width;
            line(x, y, x + s.dx * len, y + s.dy * len);
        }
    }
    ctx.globalAlpha = 1;
}

function drawWall(p, cell) {
    const s = cell * 0.88;
    ctx.fillStyle = '#4a3f5e';
    ctx.beginPath();
    ctx.roundRect(p.x - s / 2, p.y - s / 2, s, s, cell * 0.08);
    ctx.fill();
    // Courses of dressed stone.
    ctx.strokeStyle = '#2b2240';
    ctx.lineWidth = Math.max(1, cell * 0.04);
    ctx.lineCap = 'butt';
    for (const k of [-1, 1]) line(p.x - s / 2, p.y + k * s / 6, p.x + s / 2, p.y + k * s / 6);
    line(p.x, p.y - s / 2, p.x, p.y - s / 6);
    line(p.x - s / 4, p.y - s / 6, p.x - s / 4, p.y + s / 6);
    line(p.x + s / 4, p.y - s / 6, p.x + s / 4, p.y + s / 6);
    line(p.x, p.y + s / 6, p.x, p.y + s / 2);
}

function drawLamp(p, cell, [dx, dy]) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cell * 0.62);
    g.addColorStop(0, 'rgba(255, 236, 170, 0.75)');
    g.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - cell * 0.62, p.y - cell * 0.62, cell * 1.24, cell * 1.24);
    // A bronze housing with an opening on the side the light leaves by.
    ctx.fillStyle = '#b8792c';
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = Math.max(1, cell * 0.035);
    ctx.beginPath();
    const a = Math.atan2(dy, dx);
    ctx.arc(p.x, p.y, cell * 0.34, a + 0.5, a - 0.5 + Math.PI * 2);
    ctx.lineTo(p.x + dx * cell * 0.46 + dy * cell * 0.2, p.y + dy * cell * 0.46 - dx * cell * 0.2);
    ctx.lineTo(p.x + dx * cell * 0.46 - dy * cell * 0.2, p.y + dy * cell * 0.46 + dx * cell * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.18, 0, Math.PI * 2);
    ctx.fill();
}

/** A bar along '/' (or '\'), turned by `angle` from there. */
function drawBar(p, cell, orient, angle, colours) {
    const a = (orient === '/' ? -Math.PI / 4 : Math.PI / 4) + angle;
    const r = cell * 0.38;
    ctx.lineCap = 'round';
    for (const [colour, width] of colours) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = cell * width;
        line(p.x - Math.cos(a) * r, p.y - Math.sin(a) * r, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
    }
}

function drawMirror(p, cell, x, y, now) {
    // The round plate says "this one turns".
    ctx.fillStyle = 'rgba(150, 175, 230, 0.13)';
    ctx.strokeStyle = 'rgba(170, 195, 245, 0.5)';
    ctx.lineWidth = Math.max(1, cell * 0.025);
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const t = turning.has(`${x},${y}`) ? ease(now, turning.get(`${x},${y}`), TURN_MS) : 1;
    drawBar(p, cell, grid[y][x].orient, -(1 - t) * Math.PI / 2, [['#5d7199', 0.17], ['#eaf2ff', 0.1]]);
}

function drawPrism(p, cell, orient) {
    ctx.fillStyle = 'rgba(255, 214, 130, 0.16)';
    ctx.strokeStyle = 'rgba(255, 214, 130, 0.75)';
    ctx.lineWidth = Math.max(1, cell * 0.03);
    const s = cell * 0.74;
    ctx.beginPath();
    ctx.rect(p.x - s / 2, p.y - s / 2, s, s);
    ctx.fill();
    ctx.stroke();
    const d = orient === '/' ? 1 : -1;
    ctx.lineWidth = cell * 0.07;
    ctx.strokeStyle = '#ffc85a';
    ctx.setLineDash([cell * 0.13, cell * 0.09]);
    ctx.lineCap = 'butt';
    line(p.x - s / 2, p.y + d * s / 2, p.x + s / 2, p.y - d * s / 2);
    ctx.setLineDash([]);
}

function drawGlass(p, cell, mask) {
    const r = cell * 0.4;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fillStyle = '#1a1230';
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = INK[mask];
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK[mask];
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.stroke();
    letter(LETTER[mask], p.x, p.y, cell * 0.32, '#fff');
}

function drawStand(p, cell, mask, lit) {
    const ink = INK[mask];
    if (lit > 0) {
        const r = cell * (0.55 + 0.2 * lit);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, ink);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = 0.55 * lit;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    // Stem and foot.
    ctx.strokeStyle = lit ? '#ffd98a' : '#8d7650';
    ctx.lineCap = 'round';
    ctx.lineWidth = cell * 0.08;
    line(p.x, p.y + cell * 0.2, p.x, p.y + cell * 0.38);
    line(p.x - cell * 0.18, p.y + cell * 0.4, p.x + cell * 0.18, p.y + cell * 0.4);
    // The bowl carries the letter of the colour it asks for.
    ctx.beginPath();
    ctx.arc(p.x, p.y, cell * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#171029';
    ctx.fill();
    ctx.globalAlpha = lit;
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, cell * 0.055);
    ctx.stroke();
    letter(LETTER[mask], p.x, p.y, cell * 0.32, lit > 0.5 ? '#160e26' : ink);
    if (lit > 0) {
        const h = cell * 0.26 * lit;
        const base = p.y - cell * 0.22;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(p.x, base - h);
        ctx.quadraticCurveTo(p.x + cell * 0.15, base - h * 0.25, p.x, base);
        ctx.quadraticCurveTo(p.x - cell * 0.15, base - h * 0.25, p.x, base - h);
        ctx.fill();
    }
}

function ring(x, y, cell, colour, dash) {
    const p = cellCentre(x, y);
    const s = cell * 0.92;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2.5, cell * 0.055);
    ctx.lineCap = 'butt';
    ctx.setLineDash(dash ? [cell * 0.14, cell * 0.08] : []);
    ctx.beginPath();
    ctx.roundRect(p.x - s / 2, p.y - s / 2, s, s, cell * 0.12);
    ctx.stroke();
    ctx.setLineDash([]);
}

function draw(now) {
    const k = canvas.width / viewSize;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const { cell } = geometry();
    drawFloor(cell);
    drawLight(cell, now);
    grid.forEach((row, y) => row.forEach((c, x) => {
        const p = cellCentre(x, y);
        if (c.type === 'wall') drawWall(p, cell);
        else if (c.type === 'emitter') drawLamp(p, cell, c.dir);
        else if (c.type === 'mirror') drawMirror(p, cell, x, y, now);
        else if (c.type === 'splitter') drawPrism(p, cell, c.orient);
        else if (c.type === 'filter') drawGlass(p, cell, c.mask);
        else if (c.type === 'target') {
            const from = glow.get(`${x},${y}`);
            drawStand(p, cell, c.mask, from === undefined ? 0 : ease(now, from, GLOW_MS));
        }
    }));
    if (hint) ring(hint[0], hint[1], cell, '#7ff0c0', true);
    if (cursor.shown && state === 'playing') ring(cursor.x, cursor.y, cell, '#8fd3ff', false);
}

function loop(now) {
    // The touch layer and a phone's address bar change the room there is
    // without always firing a resize event, so look again now and then.
    if (now - lastFitCheck >= FIT_CHECK_MS) {
        lastFitCheck = now;
        fitBoard();
    }
    if (dirty || now < movingUntil) {
        dirty = false;
        draw(now);
    }
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function moveCursor(dx, dy) {
    // The first arrow only shows where the marker is.
    if (cursor.shown) {
        cursor.x = Math.max(0, Math.min(grid[0].length - 1, cursor.x + dx));
        cursor.y = Math.max(0, Math.min(grid.length - 1, cursor.y + dy));
    }
    cursor.shown = true;
    dirty = true;
}

canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const { cell, x0, y0 } = geometry();
    const x = Math.floor(((e.clientX - rect.left) * viewSize / rect.width - x0) / cell);
    const y = Math.floor(((e.clientY - rect.top) * viewSize / rect.height - y0) / cell);
    if (!canPlay() || !isMirror(x, y)) return;
    cursor = { x, y, shown: false };
    turn(x, y);
});

const ARROWS = {
    arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};
const KEYS = { u: undo, h: showHint, r: resetBoard };

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (Object.hasOwn(ARROWS, key)) {
        if (!canPlay()) return;
        e.preventDefault();
        moveCursor(...ARROWS[key]);
        return;
    }
    const go = key === 'enter' || key === ' ';
    if (go && e.target.closest && e.target.closest('button')) return; // the button's own key
    if (go) e.preventDefault();
    if (e.repeat) return;
    if (go) {
        if (!canPlay()) goOn();
        else if (cursor.shown) turn(cursor.x, cursor.y);
        else moveCursor(0, 0);
    } else if (key === 'n') {
        if (state === 'won') goOn();
    } else if (key === 'l') {
        if (menuOpen) closeLevels();
        else showLevels();
    } else if (key === 'escape') {
        closeLevels();
    } else if (Object.hasOwn(KEYS, key)) {
        KEYS[key]();
    }
});

function onClick(button, action) {
    button.addEventListener('click', e => {
        // A mouse or finger must not leave the button holding Enter and Space.
        if (e.detail > 0) button.blur();
        action();
    });
}
onClick(btnStart, goOn);
onClick(btnClose, closeLevels);
onClick(el('btn-undo'), undo);
onClick(el('btn-hint'), showHint);
onClick(el('btn-reset'), resetBoard);
onClick(el('btn-boards'), () => (menuOpen ? closeLevels() : showLevels()));

window.addEventListener('resize', fitBoard);

// --- Init ------------------------------------------------------------------
level = unlocked();
setBoard();
if (progress.stars[0]) btnStart.textContent = progress.stars.every(Boolean) ? 'Choose a board' : 'Continue';
fitBoard();
requestAnimationFrame(loop);
