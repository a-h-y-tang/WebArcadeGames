// ---------------------------------------------------------------------------
// Jordan Crossing — lead a lamb across a busy caravan road and the log-strewn
// River Jordan to the sheepfolds. Internally the genre's names are kept: the
// `frog` is the lamb, `cars` are caravan traffic and `bays` are sheepfolds.
// Top-level declarations live in the page's global scope so the Playwright
// suite can drive and inspect the game directly (same convention as the other
// games in this repo).
//
// The board is always a 13 × 13 grid of 40-unit cells in game coordinates.
// Only the *drawing* is scaled to whatever room the screen has (see fitBoard),
// so hops, speeds and collisions are identical on a phone and on a desktop.
// ---------------------------------------------------------------------------

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const COLS = 13;
const ROWS = 13;
const CELL = 40;                // one cell in game units — never changes
const W = COLS * CELL;          // 520
const H = ROWS * CELL;          // 520

const START_COL = 6;            // the lamb spawns in the middle column
const BAY_COLS = [2, 4, 6, 8, 10]; // five sheepfolds across the goal row (row 0)
const START_LIVES = 3;

// Drawn size limits, in screen pixels per cell.
const MIN_CELL_PX = 18;
const MAX_CELL_PX = 40;

const BEST_KEY = 'jordan-crossing-best';
const OLD_BEST_KEY = 'frogger-best'; // where early versions kept the best score

const BANNER_MS = 1800;

const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const stageEl = document.getElementById('stage');
const containerEl = document.getElementById('container');
const wrapperEl = document.getElementById('canvas-wrapper');
const rotateHint = document.getElementById('rotate-hint');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlayStage = document.getElementById('overlay-stage');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// Static lane definitions — no randomness, so the world is reproducible.
// row, type, direction (+1 right / −1 left), base speed (units/s), count, length (cells)
const LANES = [
    { row: 1, type: 'log', dir:  1, speed: 55, count: 2, len: 3 },
    { row: 2, type: 'log', dir: -1, speed: 90, count: 3, len: 2 },
    { row: 3, type: 'log', dir:  1, speed: 70, count: 2, len: 4 },
    { row: 4, type: 'log', dir: -1, speed: 100, count: 3, len: 2 },
    { row: 5, type: 'log', dir:  1, speed: 60, count: 2, len: 3 },
    // row 6 is the safe median
    { row: 7,  type: 'car', dir: -1, speed: 110, count: 3, len: 1 },
    { row: 8,  type: 'car', dir:  1, speed: 80,  count: 2, len: 2 },
    { row: 9,  type: 'car', dir: -1, speed: 135, count: 3, len: 1 },
    { row: 10, type: 'car', dir:  1, speed: 95,  count: 2, len: 2 },
    { row: 11, type: 'car', dir: -1, speed: 105, count: 3, len: 1 },
];

// Twelve named stages, following Israel's crossing of the Jordan (Joshua 3-4)
// with the shepherd imagery of Psalm 23 at either end. Every stage is faster
// than the one before it; later ones also shorten the long logs and put more
// traffic on the road.
//
//   speed      multiplies every lane's base speed
//   logTrim    cells taken off logs of three cells or more (never below two)
//   extraCars  extra single-cell beasts on the fast lanes (3 -> up to 4)
//   extraCarts extra two-cell carts on the slow lanes (2 -> up to 3)
//
// The trims and the extra traffic are deliberately gentle: the tests check
// that no lane is ever more than half blocked and that no log is ever shorter
// than two cells, so every stage stays crossable by a patient player.
const LEVELS = [
    { name: 'Quiet Waters',            speed: 1.00, logTrim: 0, extraCars: 0, extraCarts: 0 },
    { name: 'Green Pastures',          speed: 1.08, logTrim: 0, extraCars: 0, extraCarts: 0 },
    { name: 'The Camp at Shittim',     speed: 1.16, logTrim: 0, extraCars: 0, extraCarts: 0 },
    { name: 'Fords of the Jordan',     speed: 1.24, logTrim: 0, extraCars: 1, extraCarts: 0 },
    { name: 'The Ark Goes Before',     speed: 1.32, logTrim: 1, extraCars: 1, extraCarts: 0 },
    { name: 'Feet at the Brink',       speed: 1.40, logTrim: 1, extraCars: 1, extraCarts: 0 },
    { name: 'Waters Stand in a Heap',  speed: 1.48, logTrim: 1, extraCars: 1, extraCarts: 0 },
    { name: 'Dry Ground in the Midst', speed: 1.56, logTrim: 1, extraCars: 1, extraCarts: 1 },
    { name: 'Twelve Stones Taken Up',  speed: 1.64, logTrim: 2, extraCars: 1, extraCarts: 1 },
    { name: 'The Camp at Gilgal',      speed: 1.72, logTrim: 2, extraCars: 1, extraCarts: 1 },
    { name: 'Plains of Jericho',       speed: 1.81, logTrim: 2, extraCars: 1, extraCarts: 1 },
    { name: 'Home to the Fold',        speed: 1.90, logTrim: 2, extraCars: 1, extraCarts: 1 },
];
const MAX_LEVEL = LEVELS.length;
const MAX_SPEED_FACTOR = 2.6;    // however long the run lasts, speed stops here

const COLORS = {
    grass: '#3f6b2e',
    road: '#8a6d47',     // dusty caravan road
    water: '#1f6f8b',    // the River Jordan
    goal: '#2f4f23',
    log: '#8b5a2b',
    logDark: '#6b4423',
    bayEmpty: '#5c4630', // empty sheepfold
    frog: '#f8fafc',     // the lamb's fleece
    frogDark: '#e2e8f0',
    // camels, donkeys, ox carts, merchants' wagons and chariots
    cars: ['#d4a373', '#94a3b8', '#7c4a2d', '#b45309', '#9f1239'],
};

// --- State ---
let frog, obstacles, bays, score, best, lives, level, maxRow, state, lastTime, animId;
let banner = { text: '', until: 0 };

// How the board is drawn right now: `cell` screen pixels per game cell.
const view = { size: W, cell: CELL, scale: 1, dpr: 1 };

const now = () => (window.performance ? performance.now() : Date.now());

function rowType(row) {
    if (row === 0) return 'goal';
    if (row >= 1 && row <= 5) return 'water';
    if (row >= 7 && row <= 11) return 'road';
    return 'safe'; // rows 6 and 12
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

/** The stage entry for a level, clamped to the table. */
function levelSpec(lvl) {
    return LEVELS[Math.min(MAX_LEVEL, Math.max(1, lvl | 0)) - 1];
}

/** The stage's name. Past the table the last stage repeats, numbered. */
function levelName(lvl) {
    const spec = levelSpec(lvl);
    return lvl > MAX_LEVEL ? `${spec.name} ${lvl - MAX_LEVEL + 1}` : spec.name;
}

/** Lane speeds are multiplied by this. It keeps climbing, but not forever. */
function levelSpeed(lvl) {
    if (lvl <= MAX_LEVEL) return levelSpec(lvl).speed;
    const beyond = LEVELS[MAX_LEVEL - 1].speed * Math.pow(1.04, lvl - MAX_LEVEL);
    return Math.min(MAX_SPEED_FACTOR, beyond);
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

function buildObstacles() {
    const spec = levelSpec(level);
    const factor = levelSpeed(level);
    obstacles = [];
    let carColor = 0;
    for (const L of LANES) {
        const speed = L.speed * factor;
        // Long logs get shorter as the river rises, but never below two cells.
        const len = L.type === 'log' ? Math.max(2, L.len - (L.len >= 3 ? spec.logTrim : 0)) : L.len;
        // Extra traffic joins the road only; the counts are chosen so that no
        // lane is ever more than half blocked.
        const extra = L.type !== 'car' ? 0 : (L.len === 1 ? spec.extraCars : spec.extraCarts);
        const count = L.count + extra;
        const w = len * CELL;
        const gap = W / count;
        for (let i = 0; i < count; i++) {
            obstacles.push({
                row: L.row,
                x: i * gap,
                w,
                dir: L.dir,
                speed,
                type: L.type,
                color: L.type === 'car' ? COLORS.cars[carColor++ % COLORS.cars.length] : COLORS.log,
            });
        }
    }
}

function resetFrog() {
    frog = { x: START_COL * CELL, y: (ROWS - 1) * CELL };
    maxRow = ROWS - 1;
}

/** Lays out the current level: fresh folds, fresh traffic, and an announcement. */
function startLevel() {
    bays = BAY_COLS.map(() => false);
    buildObstacles();
    resetFrog();
    showStage();
    banner = { text: `Level ${level} — ${levelName(level)}`, until: now() + BANNER_MS };
}

function showStage() {
    levelEl.textContent = level;
    stageEl.textContent = levelName(level);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function moveFrog(dx, dy) {
    if (state !== 'running') return;

    let nx = frog.x + dx * CELL;
    let ny = frog.y + dy * CELL;

    // Clamp horizontally and to the bottom start row; the top edge is the goal.
    nx = Math.max(0, Math.min((COLS - 1) * CELL, nx));
    ny = Math.min((ROWS - 1) * CELL, ny);
    if (ny < 0) ny = 0;

    const row = Math.round(ny / CELL);
    // Riding a log leaves the lamb between columns. Stepping back onto dry
    // land lines it up again, so the sheepfolds are where they look to be.
    if (rowType(row) !== 'water') nx = Math.round(nx / CELL) * CELL;

    frog.x = nx;
    frog.y = ny;

    if (row === 0) {
        resolveGoal();
        return;
    }
    // Award points for reaching a row nearer the goal than ever this trip.
    if (row < maxRow) {
        maxRow = row;
        score += 10;
        scoreEl.textContent = score;
    }
}

function resolveGoal() {
    const col = Math.round(frog.x / CELL);
    const bi = BAY_COLS.indexOf(col);
    if (bi >= 0 && !bays[bi]) {
        bays[bi] = true;
        score += 50;
        if (bays.every(Boolean)) {
            // Whole set complete: bonus, then on to the next stage.
            score += 100;
            level++;
            scoreEl.textContent = score;
            startLevel();
            return;
        }
        scoreEl.textContent = score;
        resetFrog();
    } else {
        die();
    }
}

function die() {
    lives--;
    livesEl.textContent = Math.max(0, lives);
    if (lives <= 0) {
        endGame();
        return;
    }
    resetFrog();
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function frogCenterX() {
    return frog.x + CELL / 2;
}

function onObstacle(o) {
    const fc = frogCenterX();
    return fc >= o.x && fc <= o.x + o.w;
}

function update(dt) {
    // Move every obstacle and wrap it around the screen edges.
    for (const o of obstacles) {
        o.x += o.dir * o.speed * dt;
        if (o.dir > 0 && o.x > W) o.x = -o.w;
        else if (o.dir < 0 && o.x + o.w < 0) o.x = W;
    }

    const row = Math.round(frog.y / CELL);
    const type = rowType(row);

    if (type === 'road') {
        for (const o of obstacles) {
            if (o.row === row && onObstacle(o)) {
                die();
                return;
            }
        }
    } else if (type === 'water') {
        let log = null;
        for (const o of obstacles) {
            if (o.row === row && onObstacle(o)) { log = o; break; }
        }
        if (log) {
            frog.x += log.dir * log.speed * dt;
            if (frog.x < 0 || frog.x > (COLS - 1) * CELL) {
                die();
                return;
            }
        } else {
            die();
            return;
        }
    }
}

// ---------------------------------------------------------------------------
// Fitting the board to the screen
// ---------------------------------------------------------------------------

const px = (v) => parseFloat(v) || 0;

/**
 * Everything on the page that is not the board: the body's padding (which the
 * shared touch layer also uses to reserve room for its buttons), the title,
 * the HUD, the hint and the verse, plus the gaps between them.
 */
function chromeHeight() {
    const body = getComputedStyle(document.body);
    const cs = getComputedStyle(containerEl);
    const gap = px(cs.rowGap);
    let h = px(body.paddingTop) + px(body.paddingBottom) + px(cs.paddingTop) + px(cs.paddingBottom);
    let siblings = 0;
    for (const el of containerEl.children) {
        if (el === wrapperEl) continue;
        if (getComputedStyle(el).display === 'none' || !el.offsetHeight) continue;
        h += el.offsetHeight;
        siblings++;
    }
    return h + gap * siblings + 4; // 4 = the canvas's own 2px border, both sides
}

/**
 * Picks the largest whole number of screen pixels per cell that still leaves
 * the whole board — and everything round it — on screen, then resizes the
 * canvas. Game coordinates are untouched: only the drawing transform changes.
 */
function fitBoard() {
    const body = getComputedStyle(document.body);
    // Width is measured from the window, never from the container: the
    // container shrinks to fit its contents, so measuring it would hand back
    // the width the board already has and the board could never grow again.
    const availW = window.innerWidth - px(body.paddingLeft) - px(body.paddingRight) - 4 - 12;
    const availH = window.innerHeight - chromeHeight();

    let fitted = Math.floor(Math.min(availW, availH) / COLS);

    // A phone held sideways leaves the board below its smallest useful size,
    // because the on-screen buttons need the bottom third of the screen. Say
    // so, and take the room the hint uses back off the board.
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    const sideways = touch && window.innerWidth > window.innerHeight && fitted < MIN_CELL_PX;
    if (sideways !== !rotateHint.hidden) {
        rotateHint.hidden = !sideways;
        fitted = Math.floor(Math.min(availW, window.innerHeight - chromeHeight()) / COLS);
    }

    const cell = Math.max(MIN_CELL_PX, Math.min(MAX_CELL_PX, fitted));
    const size = cell * COLS;
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));

    if (size !== view.size || dpr !== view.dpr || canvas.width !== Math.round(size * dpr)) {
        view.size = size;
        view.cell = cell;
        view.dpr = dpr;
        view.scale = size / W;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        canvas.style.width = size + 'px';
        canvas.style.height = size + 'px';
        // The overlay sizes its text from the board, so it never spills out.
        wrapperEl.style.setProperty('--board-w', size + 'px');
    }
    draw();
}

// ---------------------------------------------------------------------------
// Rendering — all of it in game units; the transform does the scaling.
// ---------------------------------------------------------------------------

function draw() {
    const k = (view.size * view.dpr) / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // Lane backgrounds
    for (let r = 0; r < ROWS; r++) {
        const t = rowType(r);
        ctx.fillStyle = t === 'water' ? COLORS.water
            : t === 'road' ? COLORS.road
            : t === 'goal' ? COLORS.goal
            : COLORS.grass;
        ctx.fillRect(0, r * CELL, W, CELL);
    }

    // Sheepfolds on the goal row
    for (let i = 0; i < BAY_COLS.length; i++) {
        const x = BAY_COLS[i] * CELL;
        ctx.fillStyle = COLORS.bayEmpty;
        roundRect(x + 3, 3, CELL - 6, CELL - 6, 6);
        ctx.fill();
        if (bays[i]) drawFrogShape(x, 0, COLORS.frogDark);
    }

    // Obstacles
    for (const o of obstacles) {
        const y = o.row * CELL;
        if (o.type === 'log') {
            ctx.fillStyle = COLORS.log;
            roundRect(o.x, y + 5, o.w, CELL - 10, 8);
            ctx.fill();
            ctx.strokeStyle = COLORS.logDark;
            ctx.lineWidth = 2;
            for (let gx = o.x + CELL; gx < o.x + o.w; gx += CELL) {
                ctx.beginPath();
                ctx.moveTo(gx, y + 6);
                ctx.lineTo(gx, y + CELL - 6);
                ctx.stroke();
            }
        } else {
            ctx.fillStyle = o.color;
            roundRect(o.x + 3, y + 6, o.w - 6, CELL - 12, 5);
            ctx.fill();
        }
    }

    drawFrogShape(frog.x, frog.y, COLORS.frog);
    drawBanner();
}

/** The name of the stage, across the middle of the board, for a moment. */
function drawBanner() {
    if (!banner.text || now() > banner.until) return;
    const h = 46;
    const y = (H - h) / 2;
    ctx.fillStyle = 'rgba(5, 7, 13, 0.78)';
    ctx.fillRect(0, y, W, h);
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.text, W / 2, y + h / 2, W - 16);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
}

// The lamb: a fluffy fleece with a dark face peeking upward.
function drawFrogShape(x, y, color) {
    const cx = x + CELL / 2;
    const cy = y + CELL / 2;
    ctx.fillStyle = color;
    for (const [dx, dy] of [[-5, -2], [5, -2], [-5, 6], [5, 6], [0, 2]]) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 7, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 9, 5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 10, 1.2, 0, Math.PI * 2);
    ctx.arc(cx + 2, cy - 10, 1.2, 0, Math.PI * 2);
    ctx.fill();
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

// ---------------------------------------------------------------------------
// Game loop
// ---------------------------------------------------------------------------

function loop(ts) {
    if (state !== 'running') return;
    if (lastTime == null) lastTime = ts;
    let dt = (ts - lastTime) / 1000;
    lastTime = ts;
    if (dt > 0.05) dt = 0.05;

    update(dt);
    draw();
    animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------

function startGame() {
    score = 0;
    lives = START_LIVES;
    level = 1;
    startLevel();
    state = 'running';
    lastTime = null;

    scoreEl.textContent = score;
    livesEl.textContent = lives;
    overlay.classList.remove('visible');

    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

function endGame() {
    state = 'over';
    if (score > best) {
        best = score;
        bestEl.textContent = best;
        localStorage.setItem(BEST_KEY, best);
    }
    overlayTitle.textContent = 'Game Over';
    overlayScore.textContent = `${score} pts`;
    overlayStage.textContent = `Reached level ${level} — ${levelName(level)}`;
    overlaySub.textContent = 'Press an arrow key or WASD to play again';
    btnStart.textContent = 'Play Again';
    overlay.classList.add('visible');
}

function pauseGame() {
    state = 'paused';
    overlayTitle.textContent = 'Paused';
    overlayScore.textContent = '';
    overlayStage.textContent = `Level ${level} — ${levelName(level)}`;
    overlaySub.textContent = 'Press P to resume';
    btnStart.textContent = 'Resume';
    overlay.classList.add('visible');
    cancelAnimationFrame(animId);
}

function resumeGame() {
    state = 'running';
    lastTime = null;
    overlay.classList.remove('visible');
    animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const MOVES = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
};

function normKey(k) {
    return k.length === 1 ? k.toLowerCase() : k;
}

document.addEventListener('keydown', e => {
    const k = normKey(e.key);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
    }

    // Pause toggle
    if (k === 'p') {
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        return;
    }

    // Start / restart from the idle or game-over screen
    if (state === 'idle' || state === 'over') {
        if (MOVES[k]) startGame();
        return;
    }

    if (state === 'paused') return; // ignore hops while paused

    // Running: hop
    if (MOVES[k]) {
        const [dx, dy] = MOVES[k];
        moveFrog(dx, dy);
    }
});

btnStart.addEventListener('click', () => {
    if (state === 'paused') resumeGame();
    else startGame();
});

// Keep the board fitted to whatever room the page has.
window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', fitBoard);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);
// The shared touch layer settles its own layout shortly after load; fit again
// once it has, so the board uses the room that is really there.
setTimeout(fitBoard, 400);

// ---------------------------------------------------------------------------
// Init — seed a world so the idle start screen has something behind the
// overlay, then draw one frame.
// ---------------------------------------------------------------------------

best = parseInt(localStorage.getItem(BEST_KEY) || localStorage.getItem(OLD_BEST_KEY) || '0', 10);
bestEl.textContent = best;

score = 0;
lives = START_LIVES;
level = 1;
bays = BAY_COLS.map(() => false);
buildObstacles();
resetFrog();
showStage();
state = 'idle';
fitBoard();
