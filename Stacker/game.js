// ---------------------------------------------------------------------------
// Stacker — the arcade tower-builder. A block slides back and forth at the top
// of the tower; tap to drop it. Any overhang past the block below is sliced off,
// so the tower narrows with every imperfect drop. Miss entirely and the block is
// lost — that costs one of three lives.
//
// The climb is split into twelve named storeys (`STAGES`); clear the twelfth and
// the tower is complete.
//
// All game logic lives in a fixed 480 x 640 grid of world units. How big the
// canvas happens to be on screen is a rendering detail: `fitBoard()` picks the
// largest 480 x 640 rectangle the window has room for and `draw()` applies the
// scale as a single transform, so the same code fills a desktop window and a
// phone screen.
//
// Motion is time-based (units per second) and integrated by `update(dt)`
// (seconds), which only slides the active block and ages the cosmetic debris.
// The core game logic is `drop()` — a pure, event-driven step with no `state`
// gate — so tests can set up an exact geometry and assert the trim / score /
// storey / life / game-over result.
// ---------------------------------------------------------------------------

const WIDTH = 480;               // world units across
const HEIGHT = 640;              // world units down

// Tunables
const BLOCK_H = 40;              // block height (world units)
const BASE_W = 200;              // full / starting block width (world units)
const SPEED_RAMP = 10;           // added slide speed per block placed in a storey
const PERFECT_TOL = 4;           // smallest "perfect" window, in units of misalignment
const FPS = 60;                  // frames a second the perfect window is sized against
const GROW = 8;                  // width regained (toward BASE_W) on a perfect drop
const STAGE_BONUS = 24;          // width regained (toward BASE_W) on clearing a storey
const LIVES = 3;                 // missed drops allowed per run
const BANNER_MS = 1100;          // how long the "storey cleared" banner shows
const DEBRIS_MS = 900;           // how long a trimmed slice tumbles away
const ACTIVE_ROW_Y = HEIGHT * 0.30; // fixed world y where the sliding block sits
const VISIBLE_ROWS = Math.ceil((HEIGHT - ACTIVE_ROW_Y) / BLOCK_H) + 1;

// How big the tower may be drawn, in CSS pixels. Below the minimum the blocks
// stop being readable; above the maximum it just wastes screen.
const MIN_VIEW_W = 180;
const MAX_VIEW_W = WIDTH;

// ---------------------------------------------------------------------------
// The twelve storeys. `blocks` is how many must be placed to clear the storey;
// `speed` is the slide speed (world units / second) of its first block, which
// then ramps by SPEED_RAMP for each block placed inside the storey.
// ---------------------------------------------------------------------------
const STAGES = [
    { name: 'Foundation',     blocks: 4, speed: 110 },
    { name: 'Ground Floor',   blocks: 4, speed: 130 },
    { name: 'The Colonnade',  blocks: 5, speed: 150 },
    { name: 'Second Storey',  blocks: 5, speed: 170 },
    { name: 'The Gallery',    blocks: 5, speed: 190 },
    { name: 'The Terrace',    blocks: 6, speed: 210 },
    { name: 'The Balcony',    blocks: 6, speed: 230 },
    { name: 'The Clock Face', blocks: 6, speed: 250 },
    { name: 'The Belfry',     blocks: 6, speed: 270 },
    { name: 'The Lantern',    blocks: 7, speed: 295 },
    { name: 'The Crown',      blocks: 7, speed: 320 },
    { name: 'The Spire',      blocks: 8, speed: 340 },
];

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const stageEl = document.getElementById('stage');
const stageNameEl = document.getElementById('stage-name');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// --- State ---
// tower: array of { x, w } bottom-to-top (geometry only; y is derived at draw).
// active: the sliding block { x, w, vx } waiting to be dropped.
// debris: cosmetic falling slices { x, y, w, vy, vx, born, color }.
let tower, active, score, best, state, lives, stage, stageBlocks, streak;
let debris = [];
let bannerText = '';
let bannerUntil = 0;
let viewScale = 1;
let lastTime = null;
let animId = null;
let clockMs = 0;                 // the latest frame timestamp, for debris ageing

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function updateScore() {
    scoreEl.textContent = score;
}

function updateBest() {
    bestEl.textContent = best;
}

function updateLives() {
    livesEl.textContent = Math.max(0, lives);
}

function updateStage() {
    stageEl.textContent = stage + 1;
    stageNameEl.textContent = STAGES[stage].name;
}

/** Slide speed for the next block: the storey's speed plus its own ramp. */
function currentSpeed() {
    return STAGES[stage].speed + stageBlocks * SPEED_RAMP;
}

/**
 * How far out of line a drop may be and still count as perfect.
 *
 * The block only ever exists at the positions the render loop leaves it at, one
 * frame apart. On the fastest storeys it travels further in a frame than a flat
 * four-unit window is wide, which would turn a perfect drop into a lottery —
 * the player can aim, but cannot land between two frames. So the window is at
 * least half a frame of travel on each side, which guarantees the block passes
 * through it on every sweep.
 */
function perfectTol() {
    return Math.max(PERFECT_TOL, Math.abs(active.vx) / (2 * FPS));
}

// Spawn the next sliding block: it matches the current top width and starts at
// the left wall, sliding right.
function spawnActive() {
    const top = tower[tower.length - 1];
    active = { x: 0, w: top.w, vx: currentSpeed() };
}

/** Widens a block toward BASE_W, keeping it centred and inside the walls. */
function widen(block, by) {
    const w = Math.min(BASE_W, block.w + by);
    block.x = clamp(block.x - (w - block.w) / 2, 0, WIDTH - w);
    block.w = w;
}

function addDebris(x, w, color) {
    if (w <= 0) return;
    debris.push({ x, y: ACTIVE_ROW_Y, w, vx: 0, vy: 260, born: clockMs, color });
}

function showBanner(text) {
    bannerText = text;
    bannerUntil = clockMs + BANNER_MS;
}

// ---------------------------------------------------------------------------
// Physics — slide the active block and age the debris. No `state` gating on
// purpose, so tests can step the simulation by hand.
// ---------------------------------------------------------------------------
function update(dt) {
    active.x += active.vx * dt;
    if (active.x < 0) {
        active.x = 0;
        active.vx = Math.abs(active.vx);
    } else if (active.x + active.w > WIDTH) {
        active.x = WIDTH - active.w;
        active.vx = -Math.abs(active.vx);
    }

    for (const d of debris) {
        d.vy += 900 * dt;
        d.y += d.vy * dt;
        d.x += d.vx * dt;
    }
    if (debris.length) debris = debris.filter((d) => clockMs - d.born < DEBRIS_MS);
}

// ---------------------------------------------------------------------------
// Drop — the core trim / score / storey / life / game-over step.
// ---------------------------------------------------------------------------
function drop() {
    const top = tower[tower.length - 1];
    const left = Math.max(active.x, top.x);
    const right = Math.min(active.x + active.w, top.x + top.w);
    const overlap = right - left;

    if (overlap <= 0) {
        loseLife();
        return;
    }

    const color = blockColor(tower.length);
    let newX = left;
    let newW = overlap;

    if (Math.abs(active.x - top.x) <= perfectTol()) {
        // A near-perfect drop keeps its width and regrows a little toward
        // BASE_W, centred on the block below, so a skilled player can recover.
        const grown = { x: top.x, w: top.w };
        widen(grown, GROW);
        newX = grown.x;
        newW = grown.w;
        streak++;
    } else {
        // Everything that hung over the edge tumbles away.
        if (active.x < left) addDebris(active.x, left - active.x, color);
        if (active.x + active.w > right) addDebris(right, active.x + active.w - right, color);
        streak = 0;
    }

    tower.push({ x: newX, w: newW });
    score++;
    updateScore();

    stageBlocks++;
    if (stageBlocks >= STAGES[stage].blocks) {
        advanceStage();
        return;
    }
    spawnActive();
}

/** A storey is full: pay the width bonus, then move up (or win). */
function advanceStage() {
    stageBlocks = 0;
    widen(tower[tower.length - 1], STAGE_BONUS);

    if (stage >= STAGES.length - 1) {
        winGame();
        return;
    }

    stage++;
    updateStage();
    showBanner(STAGES[stage].name);
    spawnActive();
}

/** A drop with no overlap at all: the block is lost, and so is a life. */
function loseLife() {
    lives--;
    updateLives();
    addDebris(active.x, active.w, blockColor(tower.length));
    streak = 0;

    if (lives <= 0) {
        endGame();
        return;
    }

    showBanner(lives === 1 ? 'Last life!' : `${lives} lives left`);
    spawnActive();
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
function resetWorld() {
    tower = [{ x: (WIDTH - BASE_W) / 2, w: BASE_W }];
    score = 0;
    lives = LIVES;
    stage = 0;
    stageBlocks = 0;
    streak = 0;
    debris = [];
    bannerText = '';
    bannerUntil = 0;
    updateScore();
    updateLives();
    updateStage();
    spawnActive();
}

function startGame() {
    resetWorld();
    hideOverlay();
    state = 'running';
    lastTime = null;
}

function endGame() {
    if (state === 'over' || state === 'won') return;
    state = 'over';
    bankBest();
    showOverlay('Game Over', String(score), 'Press Space to play again', 'Play Again');
    draw();
}

function winGame() {
    if (state === 'won' || state === 'over') return;
    state = 'won';
    bankBest();
    showOverlay('Tower Complete!', String(score),
        'All twelve storeys stood up. Press Space to climb again', 'Play Again');
    draw();
}

function bankBest() {
    if (score > best) {
        best = score;
        try {
            localStorage.setItem('stacker-best', best);
        } catch (_) { /* private browsing */ }
        updateBest();
    }
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Paused', '', 'Press P to resume', 'Resume');
    draw();
}

function resumeGame() {
    if (state === 'over' || state === 'won') return;
    state = 'running';
    lastTime = null;
    hideOverlay();
}

function showOverlay(title, scoreText, sub, button) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Fitting the screen
//
// The tower is drawn in 480 x 640 world units and shown at whatever size the
// window has room for. Everything stacked around it — body padding, the title,
// the HUD, the storey name and the hint line — is measured rather than guessed,
// so the tower is never pushed off the bottom of a short window.
// ---------------------------------------------------------------------------
function px(v) {
    return parseFloat(v) || 0;
}

/** Height of everything stacked above and below the tower. */
function chromeHeight() {
    const bodyStyle = getComputedStyle(document.body);
    const contStyle = getComputedStyle(container);
    let h = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom)
        + px(contStyle.paddingTop) + px(contStyle.paddingBottom);
    const gap = px(contStyle.rowGap);
    let items = 0;
    for (const el of container.children) {
        if (getComputedStyle(el).display === 'none') continue;
        items += 1;
        if (el !== wrapper) h += el.offsetHeight;
    }
    if (items > 1) h += gap * (items - 1);
    return h;
}

/** Sizes the canvas to the biggest 480 x 640 tower that fits the window. */
function fitBoard() {
    const bodyStyle = getComputedStyle(document.body);
    const availW = window.innerWidth
        - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - 6;
    const availH = window.innerHeight - chromeHeight() - 8; // slack for rounding

    const fitted = Math.floor(Math.min(availW, availH * (WIDTH / HEIGHT)));
    const w = Math.max(MIN_VIEW_W, Math.min(MAX_VIEW_W, fitted));
    const h = Math.round((w * HEIGHT) / WIDTH);

    // Setting width/height clears the backing store, so only touch them when
    // the size has actually changed.
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    viewScale = w / WIDTH;

    // The overlay sizes its text from the tower, so it never spills out of it.
    wrapper.style.setProperty('--view-w', w + 'px');

    draw();
}

// The touch layer reserves room for its button bar by padding the body, which
// fires no resize event, and a phone's address bar slides in and out without
// one either. Re-measuring a few times a second costs nothing and catches both.
const FIT_CHECK_MS = 200;
let lastFitCheck = -Infinity;
let lastFitKey = '';

function fitKey() {
    return [
        window.innerWidth,
        window.innerHeight,
        Math.round(px(getComputedStyle(document.body).paddingBottom)),
    ].join('x');
}

function maybeFit(now) {
    if (now - lastFitCheck < FIT_CHECK_MS) return;
    lastFitCheck = now;
    const key = fitKey();
    if (key === lastFitKey) return;
    lastFitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Game loop — one ticker, always running. It fits the screen, advances the
// simulation only while the game is running, and draws. Keeping it single means
// a double start / resume can never leave two loops racing each other.
// ---------------------------------------------------------------------------
function loop(timestamp) {
    clockMs = timestamp;
    maybeFit(timestamp);

    if (state === 'running') {
        if (lastTime == null) lastTime = timestamp;
        let dt = (timestamp - lastTime) / 1000;
        lastTime = timestamp;
        if (dt > 0.05) dt = 0.05; // clamp big gaps (tab switches)
        update(dt);
    } else {
        lastTime = timestamp;
    }

    draw();
    animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Rendering — the top of the tower is drawn just below the sliding block, and
// each lower block one row further down, giving the illusion of a rising camera.
// Everything below is in world units; one transform maps them onto the canvas.
// ---------------------------------------------------------------------------
const HUES = [199, 152, 33, 280, 340, 48]; // cycle of block colours

function blockColor(index) {
    return `hsl(${HUES[index % HUES.length]}, 70%, 58%)`;
}

function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);

    drawSky();

    const topIndex = tower.length - 1;
    for (let d = 0; d < VISIBLE_ROWS; d++) {
        const i = topIndex - d;
        if (i < 0) break;
        const b = tower[i];
        const y = ACTIVE_ROW_Y + BLOCK_H + d * BLOCK_H;
        drawBlock(b.x, y, b.w, blockColor(i));
    }

    for (const d of debris) {
        ctx.globalAlpha = Math.max(0, 1 - (clockMs - d.born) / DEBRIS_MS);
        drawBlock(d.x, d.y, d.w, d.color);
        ctx.globalAlpha = 1;
    }

    // The sliding block (only while there is a live game).
    if (state === 'running' || state === 'paused') {
        drawBlock(active.x, ACTIVE_ROW_Y, active.w, blockColor(tower.length), true);
    }

    drawStreak();
    drawBanner();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** A few static stars, so the climb reads as going upward into the night. */
function drawSky() {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    for (let i = 0; i < 40; i++) {
        const x = ((i * 97) % WIDTH);
        const y = ((i * 149) % Math.floor(ACTIVE_ROW_Y));
        ctx.fillRect(x, y, 2, 2);
    }
}

function drawBlock(x, y, w, color, glow) {
    if (glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, BLOCK_H - 2);
    ctx.shadowBlur = 0;
    // a subtle top highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, w, 5);
}

function drawStreak() {
    if (streak < 2 || state !== 'running') return;
    ctx.fillStyle = 'rgba(240, 163, 94, 0.9)';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${streak} perfect in a row`, WIDTH / 2, ACTIVE_ROW_Y - 34);
    ctx.textAlign = 'left';
}

function drawBanner() {
    if (!bannerText || clockMs > bannerUntil) return;
    const fade = Math.min(1, (bannerUntil - clockMs) / 300);
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#e6edf3';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bannerText, WIDTH / 2, HEIGHT * 0.12);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function isDropKey(k) {
    return k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown';
}

function handleAction() {
    if (state === 'running') drop();
    else if (state !== 'paused') startGame(); // idle / over / won → new game
}

document.addEventListener('keydown', (e) => {
    const k = e.key;

    if (k === 'p' || k === 'P') {
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        return;
    }

    if (!isDropKey(k)) return;

    // The Start / Play Again / Resume button keeps focus after a click, and the
    // browser turns Space or Enter on a focused button into a click of its own.
    // Letting both through dropped a block *and* restarted the run, so the
    // button's own handler is left to deal with it.
    if (e.target === btnStart) return;

    e.preventDefault();
    handleAction();
});

canvas.addEventListener('pointerdown', () => {
    if (state === 'paused') return;
    handleAction();
});

btnStart.addEventListener('click', () => {
    // Drop keyboard focus, so a later Space goes to the game and not back here.
    btnStart.blur();
    if (state === 'paused') resumeGame();
    else startGame();
});

window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', fitBoard);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);

// ---------------------------------------------------------------------------
// Init — a still frame behind the start overlay.
// ---------------------------------------------------------------------------
best = parseInt(localStorage.getItem('stacker-best') || '0', 10) || 0;
updateBest();
state = 'idle';
resetWorld();
fitBoard();
animId = requestAnimationFrame(loop);
