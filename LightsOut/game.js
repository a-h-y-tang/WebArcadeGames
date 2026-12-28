// ---------------------------------------------------------------------------
// Lamps Burning — press a lamp and it changes along with its neighbours; light
// every lamp on the board. Twelve boards, from Genesis 1 to Revelation 21.
//
// The rules (press / undo / solveBoard / ...) work on a plain global grid and
// never look at the screen, so the Playwright suite can drive them directly.
// See DESIGN.md.
// ---------------------------------------------------------------------------

// Board rows: '*' a lit lamp, 'o' a dark lamp, '.' no lamp there.
// `par` is the fewest presses that light the board (checked by the tests).
const LEVELS = [
    { name: 'Let There Be Light', ref: 'Genesis 1:3', par: 1,
      verse: 'And God said, Let there be light: and there was light.',
      rows: ['*o*', 'ooo', '*o*'] },
    { name: 'The Lamp Between the Pieces', ref: 'Genesis 15:17', par: 3,
      verse: 'A burning lamp that passed between those pieces.',
      rows: ['o*o', 'ooo', '*o*', '*o*'] },
    { name: 'The Burning Bush', ref: 'Exodus 3:2', par: 4,
      verse: 'The bush burned with fire, and the bush was not consumed.',
      rows: ['.o*o.', 'ooooo', '*****', '.o*o.', '..o..'] },
    { name: 'The Pillar of Fire', ref: 'Exodus 13:21', par: 5,
      verse: 'By night in a pillar of fire, to give them light.',
      rows: ['ooo', '*o*', '*o*', 'o*o', 'o*o', 'o*o'] },
    { name: 'The Seven Lamps', ref: 'Exodus 25:37', par: 6,
      verse: 'And thou shalt make the seven lamps thereof.',
      rows: ['*o*o*o*', 'o..o..o', 'oo*o*oo', '...o...', '..*o*..'] },
    { name: 'Gideon’s Pitchers', ref: 'Judges 7:16', par: 7,
      verse: 'Empty pitchers, and lamps within the pitchers.',
      rows: ['**o**', 'ooooo', 'oo.oo', 'o***o', '*o*o*'] },
    { name: 'Samuel in the Night', ref: '1 Samuel 3:3', par: 8,
      verse: 'Ere the lamp of God went out in the temple of the LORD.',
      rows: ['.o**o.', 'o*oo*o', 'o*oo*o', '.*oo*.'] },
    { name: 'Solomon’s Candlesticks', ref: '1 Kings 7:49', par: 8,
      verse: 'Five on the right side, and five on the left, before the oracle.',
      rows: ['o*.*o', 'o*.*o', 'oo*oo', 'o*.*o', '*o.o*'] },
    { name: 'The Star in the East', ref: 'Matthew 2:9', par: 9,
      verse: 'The star, which they saw in the east, went before them.',
      rows: ['...o...', '..ooo..', '*ooooo*', '.*o*o*.', '*oo*oo*', '..*o*..', '...*...'] },
    { name: 'Light to All in the House', ref: 'Matthew 5:15', par: 10,
      verse: 'It giveth light unto all that are in the house.',
      rows: ['..**..', '.o**o.', '*oooo*', 'o*oo*o', 'oo..oo', '*o..o*'] },
    { name: 'Oil in Their Vessels', ref: 'Matthew 25:4', par: 11,
      verse: 'But the wise took oil in their vessels with their lamps.',
      rows: ['o***o', 'oo*oo', '**o**', 'ooooo', 'ooooo', '**o**'] },
    // Its shortest answer is the city's twelve gates, three on each side.
    { name: 'The City Foursquare', ref: 'Revelation 21:23', par: 12,
      verse: 'The glory of God did lighten it, and the Lamb is the light thereof.',
      rows: ['*o*o*o*', 'o**o**o', '*******', 'oo***oo', '*******', 'o**o**o', '*o*o*o*'] },
];

const SAVE_KEY = 'lampsburning-progress';
const CROSS = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];
const WIN_PAUSE_MS = 900;   // time to see the lit board before the overlay
const MIN_SIZE = 200;
const MAX_SIZE = 720;
const FIT_CHECK_MS = 150;

// --- DOM -------------------------------------------------------------------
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
var par = 1;
var moves = 0;
var grid;                   // true lit, false dark, null no lamp
var initialGrid;
var history_ = [];          // presses made, for undo
var hint = null;            // [r, c] of the lamp to press next
var hinted = false;         // a hint was used on this board
var cursor = { r: 0, c: 0, shown: false };
var menuOpen = false;       // the board list is covering the game
var progress = loadProgress();
var viewSize = 400;         // side of the square canvas in CSS pixels
let winTimer = null;

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------
function parseBoard(rows) {
    return rows.map(row => [...row].map(ch => (ch === '.' ? null : ch === '*')));
}

const cloneBoard = g => g.map(row => row.slice());
const hasLamp = (g, r, c) => r >= 0 && r < g.length && c >= 0 && c < g[0].length && g[r][c] !== null;

function flipCross(g, r, c) {
    for (const [dr, dc] of CROSS) {
        if (hasLamp(g, r + dr, c + dc)) g[r + dr][c + dc] = !g[r + dr][c + dc];
    }
}

function lampsOf(g) {
    const out = [];
    g.forEach((row, r) => row.forEach((v, c) => { if (v !== null) out.push([r, c]); }));
    return out;
}

const lampsDark = () => lampsOf(grid).filter(([r, c]) => !grid[r][c]).length;

/**
 * The fewest presses that light board `g`, as a list of [r, c], or null when it
 * cannot be lit. Order never matters and pressing twice does nothing, so this
 * is a set of linear equations over {0, 1}: one per lamp, solved by elimination.
 * Sets of presses that change nothing ("quiet" sets) can be added to any answer,
 * so every combination of them is tried to find the shortest.
 */
function solveBoard(g) {
    const lamps = lampsOf(g);
    const index = new Map(lamps.map(([r, c], i) => [r * 100 + c, i]));
    const bit = i => 1n << BigInt(i);
    const pivots = [];  // { flips, presses, low }
    const quiet = [];
    lamps.forEach(([r, c], i) => {
        let flips = 0n;
        for (const [dr, dc] of CROSS) {
            const j = hasLamp(g, r + dr, c + dc) ? index.get((r + dr) * 100 + c + dc) : -1;
            if (j >= 0) flips |= bit(j);
        }
        let presses = bit(i);
        for (const p of pivots) {
            if (flips & p.low) { flips ^= p.flips; presses ^= p.presses; }
        }
        if (flips) pivots.push({ flips, presses, low: flips & -flips });
        else quiet.push(presses);
    });

    let want = 0n;
    lamps.forEach(([r, c], i) => { if (!g[r][c]) want |= bit(i); });
    let answer = 0n;
    for (const p of pivots) {
        if (want & p.low) { want ^= p.flips; answer ^= p.presses; }
    }
    if (want) return null;

    let best = null;
    for (let k = 0; k < 1 << quiet.length; k++) {
        let set = answer;
        quiet.forEach((q, j) => { if (k >> j & 1) set ^= q; });
        const list = lamps.filter((_, i) => set & bit(i));
        if (!best || list.length < best.length) best = list;
    }
    return best;
}

/** A random board of the same shape whose shortest answer is exactly `par`. */
function dealBoard(shape, presses, avoid) {
    for (let tries = 0; tries < 400; tries++) {
        const g = shape.map(row => row.map(v => (v === null ? null : true)));
        const lamps = lampsOf(g);
        for (let i = 0; i < presses; i++) {
            const [[r, c]] = lamps.splice(Math.floor(Math.random() * lamps.length), 1);
            flipCross(g, r, c);
        }
        if (JSON.stringify(g) !== JSON.stringify(avoid) && solveBoard(g).length === presses) return g;
    }
    return cloneBoard(shape); // not reached in practice; still a fair board
}

function starsFor(used, target, usedHint) {
    const n = used <= target ? 3 : used <= Math.ceil(target * 1.5) ? 2 : 1;
    return usedHint ? Math.min(n, 2) : n;
}

const canPlay = () => state === 'playing' && !menuOpen;

function press(r, c) {
    if (!canPlay() || !hasLamp(grid, r, c)) return;
    flipCross(grid, r, c);
    history_.push([r, c]);
    moves++;
    hint = null;
    const dark = lampsDark();
    announce(`${dark} of ${lampsOf(grid).length} lamps are dark.`);
    if (dark === 0) win();
    refresh();
}

function undo() {
    if (!canPlay() || !history_.length) return;
    const [r, c] = history_.pop();
    flipCross(grid, r, c);
    moves--;
    hint = null;
    refresh();
}

function showHint() {
    if (!canPlay()) return;
    const answer = solveBoard(grid);
    if (!answer || !answer.length) return;
    hint = answer[0];
    hinted = true;
    announce(`Press the lamp in row ${hint[0] + 1}, column ${hint[1] + 1}.`);
    refresh();
}

function resetPuzzle() {
    if (!canPlay()) return;
    setBoard(initialGrid);
}

function newBoard() {
    if (!canPlay()) return;
    hinted = false;
    setBoard(dealBoard(grid, par, initialGrid));
}

// ---------------------------------------------------------------------------
// Moving between boards
// ---------------------------------------------------------------------------
function setBoard(g) {
    initialGrid = cloneBoard(g);
    grid = cloneBoard(g);
    moves = 0;
    history_ = [];
    hint = null;
    refresh();
}

function startLevel(n) {
    clearTimeout(winTimer);
    level = n;
    par = LEVELS[n - 1].par;
    state = 'playing';
    menuOpen = false;
    hinted = false;
    glow = null;
    const [r, c] = lampsOf(parseBoard(LEVELS[n - 1].rows))[0];
    cursor = { r, c, shown: false };
    overlay.classList.remove('visible');
    setBoard(parseBoard(LEVELS[n - 1].rows));
}

function win() {
    state = 'won';
    const stars = starsFor(moves, par, hinted);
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
    const line = `${moves} ${moves === 1 ? 'press' : 'presses'}, par ${par}`;
    showOverlay({
        title: last ? 'All twelve are lit' : 'Every lamp is lit',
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
    if (state === 'won') {
        if (level === LEVELS.length) showLevels();
        else startLevel(level + 1);
    } else if (progress.stars.every(Boolean)) {
        showLevels();
    } else {
        startLevel(unlocked());
    }
}

function showLevels() {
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
        b.append(String(i + 1));
        const s = document.createElement('small');
        s.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
        b.append(s);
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
    el('moves').textContent = moves;
    el('par').textContent = par;
    el('best').textContent = progress.best[level - 1] || '—';
    el('board-name').textContent = `${l.name} · ${l.ref}`;
    el('btn-undo').disabled = !canPlay() || !history_.length;
    for (const id of ['hint', 'reset', 'new']) el(`btn-${id}`).disabled = !canPlay();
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
    let availW = innerWidth - 24;
    let availH = innerHeight - pad - 24;
    if (side) {
        availW -= 230 + 16; // the column beside the board
    } else {
        for (const child of wrap.children) {
            const cs = getComputedStyle(child);
            if (child === stage || cs.display === 'none' || cs.position === 'absolute') continue;
            availH -= child.offsetHeight + 8;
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
    draw();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
let glow = null;    // how brightly each lamp is drawn, 0..1, easing to the grid
let dirty = true;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function geometry() {
    const rows = grid.length;
    const cols = grid[0].length;
    const margin = viewSize * 0.02;
    const cell = Math.min((viewSize - margin * 2) / Math.max(rows, cols), viewSize / 4);
    return { cell, x0: (viewSize - cols * cell) / 2, y0: (viewSize - rows * cell) / 2 };
}

function lampCentre(r, c) {
    const { cell, x0, y0 } = geometry();
    return { x: x0 + (c + 0.5) * cell, y: y0 + (r + 0.5) * cell };
}

function cellAt(x, y) {
    const { cell, x0, y0 } = geometry();
    const r = Math.floor((y - y0) / cell);
    const c = Math.floor((x - x0) / cell);
    return hasLamp(grid, r, c) ? [r, c] : null;
}

/** Eases the drawn brightness towards the real grid. True while still moving. */
function stepGlow(dt) {
    if (!glow) glow = grid.map(row => row.map(v => (v ? 1 : 0)));
    const step = calm.matches ? 1 : dt / 180;
    let moving = false;
    grid.forEach((row, r) => row.forEach((v, c) => {
        const to = v ? 1 : 0;
        const d = to - glow[r][c];
        if (!d) return;
        glow[r][c] = Math.abs(d) <= step ? to : glow[r][c] + Math.sign(d) * step;
        moving = true;
    }));
    return moving;
}

function mix(a, b, t) {
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
}

function drawLamp(r, c, cell, lit) {
    const { x, y } = lampCentre(r, c);
    const s = cell * 0.92;

    ctx.fillStyle = mix([25, 32, 68], [122, 66, 24], lit);
    ctx.beginPath();
    ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.16);
    ctx.fill();
    ctx.lineWidth = Math.max(1, cell * 0.02);
    ctx.strokeStyle = mix([58, 68, 122], [255, 196, 92], lit);
    ctx.stroke();

    if (lit > 0) {
        const g = ctx.createRadialGradient(x, y - s * 0.12, 0, x, y - s * 0.12, s * 0.62);
        g.addColorStop(0, `rgba(255, 214, 110, ${0.95 * lit})`);
        g.addColorStop(1, 'rgba(255, 160, 50, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.16);
        ctx.fill();
    }

    // The clay lamp: a shallow bowl with a spout for the wick.
    ctx.fillStyle = mix([84, 92, 140], [120, 52, 18], lit);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y + s * 0.14);
    ctx.lineTo(x + s * 0.3, y + s * 0.14);
    ctx.quadraticCurveTo(x + s * 0.24, y + s * 0.36, x, y + s * 0.36);
    ctx.quadraticCurveTo(x - s * 0.24, y + s * 0.36, x - s * 0.3, y + s * 0.14);
    ctx.fill();
    ctx.fillRect(x - s * 0.025, y + s * 0.06, s * 0.05, s * 0.1);

    // The flame grows out of the wick.
    if (lit > 0) {
        const base = y + s * 0.1;
        for (const [w, h, colour] of [[0.15, 0.46, '#fff3c4'], [0.08, 0.24, '#ff9d2e']]) {
            const top = base - s * h * lit;
            const half = s * w * lit;
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.bezierCurveTo(x + half * 0.5, top + (base - top) * 0.4, x + half * 1.7, base, x, base);
            ctx.bezierCurveTo(x - half * 1.7, base, x - half * 0.5, top + (base - top) * 0.4, x, top);
            ctx.fill();
        }
    }
}

function ring(r, c, cell, colour, dash) {
    const { x, y } = lampCentre(r, c);
    const s = cell * 0.9;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(3, cell * 0.055);
    ctx.setLineDash(dash ? [cell * 0.14, cell * 0.08] : []);
    ctx.beginPath();
    ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.16);
    ctx.stroke();
    ctx.setLineDash([]);
}

function draw() {
    const k = canvas.width / viewSize;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#080c1f';
    ctx.fillRect(0, 0, viewSize, viewSize);
    if (!glow) stepGlow(0);
    const { cell } = geometry();
    for (const [r, c] of lampsOf(grid)) drawLamp(r, c, cell, glow[r][c]);
    if (hint) ring(hint[0], hint[1], cell, '#7ff0c0', true);
    if (cursor.shown && state === 'playing') ring(cursor.r, cursor.c, cell, '#8fd3ff', false);
}

let lastTime = 0;
function loop(now) {
    const dt = Math.min(50, now - lastTime);
    lastTime = now;
    // The touch layer and a phone's address bar change the room there is
    // without always firing a resize event, so look again now and then.
    if (now - lastFitCheck >= FIT_CHECK_MS) {
        lastFitCheck = now;
        fitBoard();
    }
    if (stepGlow(dt) || dirty) {
        dirty = false;
        draw();
    }
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
/** Moves the keyboard marker to the next lamp that way, stepping over gaps. */
function moveCursor(dr, dc) {
    if (cursor.shown) {
        let r = cursor.r + dr;
        let c = cursor.c + dc;
        while (r >= 0 && r < grid.length && c >= 0 && c < grid[0].length) {
            if (grid[r][c] !== null) { cursor.r = r; cursor.c = c; break; }
            r += dr;
            c += dc;
        }
    }
    cursor.shown = true;
    dirty = true;
}

canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect();
    const at = cellAt((e.clientX - rect.left) * viewSize / rect.width, (e.clientY - rect.top) * viewSize / rect.height);
    if (!at) return;
    cursor = { r: at[0], c: at[1], shown: false };
    press(at[0], at[1]);
});

const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const KEYS = { u: undo, h: showHint, r: resetPuzzle, n: newBoard };

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrow = ARROWS[e.key];
    if (arrow) {
        if (!canPlay()) return;
        e.preventDefault();
        moveCursor(arrow[0], arrow[1]);
        return;
    }
    const go = e.key === 'Enter' || e.key === ' ';
    if (go && e.target.closest && e.target.closest('button')) return; // the button's own key
    if (go) e.preventDefault();
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (go) {
        if (!canPlay()) goOn();
        else if (cursor.shown) press(cursor.r, cursor.c);
        else moveCursor(0, 0); // show where the marker is before it can press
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
onClick(el('btn-reset'), resetPuzzle);
onClick(el('btn-new'), newBoard);
onClick(el('btn-boards'), () => (menuOpen ? closeLevels() : showLevels()));

window.addEventListener('resize', fitBoard);

// --- Init ------------------------------------------------------------------
level = unlocked();
par = LEVELS[level - 1].par;
setBoard(parseBoard(LEVELS[level - 1].rows));
if (progress.stars[0]) btnStart.textContent = progress.stars.every(Boolean) ? 'Choose a board' : 'Continue';
fitBoard();
requestAnimationFrame(loop);
