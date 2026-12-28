// ---------------------------------------------------------------------------
// Turbo Racer — a top-down racing / dodging game over twelve stages.
//
// All game logic lives in a fixed 400 x 600 grid of world units. How big the
// canvas happens to be on screen is fitRoad()'s business alone: it sizes the
// backing store and sets a single transform on the context, so neither step()
// nor any drawing code has to know the scale.
//
// All motion is expressed in units-per-millisecond and integrated by a single
// step(dt) function, so the simulation is frame-rate independent and can be
// driven deterministically from the tests.
// ---------------------------------------------------------------------------

// --- World geometry (units) ---
const WIDTH = 400;
const HEIGHT = 600;

// The road sits in the centre with grass verges on either side.
const VERGE = 40;
const ROAD_LEFT = VERGE;                 // 40
const ROAD_RIGHT = WIDTH - VERGE;        // 360
const ROAD_W = ROAD_RIGHT - ROAD_LEFT;   // 320
const LANES = 4;
const LANE_W = ROAD_W / LANES;           // 80

// --- Car dimensions ---
const CAR_W = 48;
const CAR_H = 78;
// Collision boxes are shrunk by this much on every side, so a near miss that
// only clips the rounded corners of two cars is forgiven.
const HIT_INSET = 6;

// --- Speeds (units per ms) ---
const PLAYER_SPEED = 0.34;   // horizontal steering speed
const MAX_SCROLL = 0.70;     // speed cap: no stage may ask for more
const ENEMY_EXTRA_SPEED = 0.09; // max per-car speed added on top of the scroll

// --- The twelve stages -----------------------------------------------------
// One row per stretch of road. `dist` is how much road clears it; `from`/`to`
// are the scroll speeds at its start and end (each stretch picks up where the
// last one left off); `spawn` is the spawn interval at the start of it.
const STAGES = [
    { name: 'Morning Mist',     dist: 2200, from: 0.22, to: 0.28, spawn: 1000 },
    { name: 'River Bend',       dist: 2600, from: 0.28, to: 0.33, spawn: 960 },
    { name: 'Cedar Pass',       dist: 3000, from: 0.33, to: 0.38, spawn: 920 },
    { name: 'Harvest Flats',    dist: 3400, from: 0.38, to: 0.42, spawn: 880 },
    { name: 'Quarry Climb',     dist: 3800, from: 0.42, to: 0.46, spawn: 840 },
    { name: 'The Long Straight', dist: 4200, from: 0.46, to: 0.50, spawn: 800 },
    { name: 'Windmill Ridge',   dist: 4600, from: 0.50, to: 0.54, spawn: 760 },
    { name: 'Orchard Mile',     dist: 5000, from: 0.54, to: 0.58, spawn: 720 },
    { name: 'Granite Gorge',    dist: 5400, from: 0.58, to: 0.62, spawn: 680 },
    { name: 'Lakeside Run',     dist: 5800, from: 0.62, to: 0.65, spawn: 640 },
    { name: 'Summit Road',      dist: 6200, from: 0.65, to: 0.68, spawn: 600 },
    { name: 'Homeward Stretch', dist: 6600, from: 0.68, to: 0.70, spawn: 560 },
];

// --- Scoring ---
const SCORE_UNIT = 20;       // units of road travelled per score point
const STAGE_BONUS = 25;      // multiplied by the stage number when it is cleared

// --- Lives ---
const START_LIVES = 3;
const INVULN_MS = 1600;      // how long the car is untouchable after a knock
const CLEAR_RADIUS = 170;    // traffic this close is waved off when a life is lost

// --- Stage banner ---
const BANNER_MS = 2000;

// --- Traffic spawning (ms) ---
const SPAWN_FIRST = 800;     // grace period before the first car of a stage
const SPAWN_MIN = 360;       // shortest spawn interval any stage may reach

// --- Lane markings ---
const DASH_LEN = 26;
const DASH_GAP = 24;
const DASH_PERIOD = DASH_LEN + DASH_GAP;

// --- Fitting the screen ---
const MIN_VIEW_W = 170;      // below this the road is unreadable; let the page scroll
const MAX_VIEW_W = 440;      // above this it just wastes screen

const BEST_KEY = 'turboRacerBest';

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
const btnPause = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');

// --- State ---
let player, enemies, score, best, state, distance, scroll, spawnTimer, dashOffset, lastTime;
let lives, stage, stageDistance, invuln, bannerTimer, bannerText;
let roadPoints = 0;          // score points already banked from distance travelled
let viewScale = 1;
let dragTargetX = null;      // world x the pointer is asking for, or null
let dragPointerId = null;    // the pointer currently held on the road, if any
const keys = {};

// ---------------------------------------------------------------------------
// Seeded RNG (mulberry32) — keeps traffic reproducible when reseeded.
// ---------------------------------------------------------------------------
let rngState = 0x9e3779b9;
function seedRng(s) {
    rngState = s >>> 0;
}
function rand() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function currentStage() {
    return STAGES[Math.min(stage, STAGES.length) - 1];
}

/** How far through the current stretch of road we are, 0 → 1. */
function stageProgress() {
    const st = currentStage();
    return Math.max(0, Math.min(1, stageDistance / st.dist));
}

function laneX(lane) {
    // Left edge of a car centred in the given lane.
    const center = ROAD_LEFT + LANE_W * (lane + 0.5);
    return center - CAR_W / 2;
}

function spawnInterval() {
    // Faster road → cars appear more often. Scaled by the current speed and
    // jittered a little so the pattern doesn't feel mechanical.
    const st = currentStage();
    const scaled = st.spawn * (st.from / scroll);
    const base = Math.max(SPAWN_MIN, scaled);
    return base * (0.7 + rand() * 0.6);
}

function spawnEnemy() {
    const lane = Math.floor(rand() * LANES);
    enemies.push({
        x: laneX(lane),
        y: -CAR_H,
        w: CAR_W,
        h: CAR_H,
        speed: rand() * ENEMY_EXTRA_SPEED,
        lane,
    });
}

/** Overlap of two car boxes, both shrunk by HIT_INSET on every side. */
function overlaps(a, b) {
    const i = HIT_INSET;
    return (
        a.x + i < b.x + b.w - i &&
        a.x + a.w - i > b.x + i &&
        a.y + i < b.y + b.h - i &&
        a.y + a.h - i > b.y + i
    );
}

function updateScore() {
    const shown = String(score);
    if (scoreEl.textContent !== shown) scoreEl.textContent = shown;
}

function banner(text) {
    bannerText = text;
    bannerTimer = BANNER_MS;
}

// ---------------------------------------------------------------------------
// Simulation — advance the world by dt milliseconds.
// ---------------------------------------------------------------------------
function step(dt) {
    if (state !== 'running') return;

    const st = currentStage();

    // Difficulty: each stretch accelerates from its own speed to the next one's.
    scroll = Math.min(MAX_SCROLL, st.from + (st.to - st.from) * stageProgress());

    // Timers.
    if (invuln > 0) invuln = Math.max(0, invuln - dt);
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);

    // Steering: a held pointer wins, otherwise the keys.
    if (dragTargetX !== null) {
        const want = Math.max(
            ROAD_LEFT,
            Math.min(ROAD_RIGHT - player.w, dragTargetX - player.w / 2)
        );
        const reach = PLAYER_SPEED * dt;
        const gap = want - player.x;
        player.x += Math.abs(gap) <= reach ? gap : Math.sign(gap) * reach;
    } else {
        const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        player.x += dir * PLAYER_SPEED * dt;
    }
    if (player.x < ROAD_LEFT) player.x = ROAD_LEFT;
    if (player.x + player.w > ROAD_RIGHT) player.x = ROAD_RIGHT - player.w;

    // Spawn traffic.
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        spawnEnemy();
        spawnTimer = spawnInterval();
    }

    // Move traffic downward and recycle anything off the bottom.
    for (const e of enemies) {
        e.y += (scroll + e.speed) * dt;
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
        if (enemies[i].y > HEIGHT) enemies.splice(i, 1);
    }

    // Scroll the lane markings.
    dashOffset = (dashOffset + scroll * dt) % DASH_PERIOD;

    // Distance & score.
    const covered = scroll * dt;
    distance += covered;
    stageDistance += covered;
    const fromRoad = Math.floor(distance / SCORE_UNIT);
    if (fromRoad > roadPoints) {
        score += fromRoad - roadPoints;
        roadPoints = fromRoad;
        updateScore();
    }

    // Collisions cost a life — or the run, if it was the last one.
    if (invuln <= 0) {
        for (const e of enemies) {
            if (overlaps(player, e)) {
                loseLife();
                return;
            }
        }
    }

    // End of the stretch?
    if (stageDistance >= st.dist) clearStage();
}

// ---------------------------------------------------------------------------
// Game lifecycle
// ---------------------------------------------------------------------------
function showStage() {
    stageEl.textContent = String(Math.min(stage, STAGES.length));
    stageNameEl.textContent = currentStage().name;
}

function showLives() {
    livesEl.textContent = String(Math.max(0, lives));
}

/** The current stretch is done: bank it and open the next one, or win. */
function clearStage() {
    score += STAGE_BONUS * stage;
    updateScore();

    if (stage >= STAGES.length) {
        win();
        return;
    }

    stage += 1;
    stageDistance = 0;
    enemies.length = 0;           // the new stretch always opens with a clean gap
    spawnTimer = SPAWN_FIRST;
    invuln = Math.max(invuln, 600);
    showStage();
    banner('Stage ' + stage + ' — ' + currentStage().name);
}

function loseLife() {
    lives -= 1;
    showLives();

    if (lives <= 0) {
        gameOver();
        return;
    }

    // Back to the middle of the road, with the traffic around it waved off so
    // the car is not knocked straight back out again.
    player.x = WIDTH / 2 - CAR_W / 2;
    // A finger still on the road keeps steering — it is just asked to take the
    // car from the middle again, rather than yanking it back where it was.
    dragTargetX = dragPointerId !== null ? WIDTH / 2 : null;
    keys.left = false;
    keys.right = false;
    for (let i = enemies.length - 1; i >= 0; i--) {
        if (Math.abs(enemies[i].y - player.y) < CLEAR_RADIUS) enemies.splice(i, 1);
    }
    invuln = INVULN_MS;
    banner(lives === 1 ? 'Last car!' : lives + ' cars left');
}

function resetWorld() {
    player = {
        x: WIDTH / 2 - CAR_W / 2,
        y: HEIGHT - CAR_H - 24,
        w: CAR_W,
        h: CAR_H,
    };
    enemies = [];
    score = 0;
    roadPoints = 0;
    distance = 0;
    stage = 1;
    stageDistance = 0;
    lives = START_LIVES;
    invuln = 0;
    bannerTimer = 0;
    bannerText = '';
    scroll = STAGES[0].from;
    spawnTimer = SPAWN_FIRST;
    dashOffset = 0;
    dragTargetX = null;
    dragPointerId = null;
    keys.left = false;
    keys.right = false;
    updateScore();
    showLives();
    showStage();
}

function start() {
    seedRng((Date.now() >>> 0) || 1);
    resetWorld();
    state = 'running';
    hideOverlay();
    lastTime = performance.now();
}

function recordBest() {
    if (score > best) {
        best = score;
        try {
            localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {
            /* ignore storage errors */
        }
    }
    bestEl.textContent = String(best);
}

function gameOver() {
    state = 'gameover';
    recordBest();
    showOverlay(
        'Game Over',
        'Stage ' + stage + '  ·  Score ' + score + '  ·  Best ' + best,
        'Press Space to race again'
    );
}

function win() {
    state = 'won';
    recordBest();
    showOverlay(
        'Drive Complete',
        'All twelve stages  ·  Score ' + score + '  ·  Best ' + best,
        'Press Space to drive it again'
    );
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', currentStage().name, 'Press P to resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
        lastTime = performance.now();
    }
}

// ---------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------
function showOverlay(title, sub, hint) {
    overlayTitle.textContent = title;
    overlayScore.textContent = sub;
    overlaySub.textContent = hint;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Fitting the screen
//
// The road is drawn in 400 x 600 world units and shown at whatever size the
// window has room for. Everything stacked around it — body padding, the title,
// the HUD, the stage name, the buttons and the hint line — is measured rather
// than guessed, so the road is never pushed off the bottom of a short window.
// ---------------------------------------------------------------------------
function px(v) {
    return parseFloat(v) || 0;
}

/**
 * Width of the column of furniture beside the road, or 0 when the page is
 * stacked. The stylesheet owns the decision — it sets `--panel-w` in the
 * media query that switches the layout — so there is one source of truth.
 */
function panelWidth() {
    return px(getComputedStyle(container).getPropertyValue('--panel-w'));
}

/** Height of everything stacked above and below the road. */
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

/** Sizes the canvas to the biggest 400 x 600 road that fits the window. */
function fitRoad() {
    const bodyStyle = getComputedStyle(document.body);
    const contStyle = getComputedStyle(container);
    const panel = panelWidth();
    const side = panel > 0 ? panel + px(contStyle.columnGap) : 0;

    const availW = window.innerWidth
        - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - side - 2;
    // Beside the furniture the road gets the whole window height; stacked
    // under it, only what the title, HUD and buttons leave behind.
    const availH = window.innerHeight
        - (side
            ? px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom)
            : chromeHeight())
        - 8;   // slack for rounding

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

    // The overlay sizes its text from the road, so it never spills out of it.
    wrapper.style.setProperty('--view-w', w + 'px');

    render();
}

// The touch layer reserves room for its button bar by padding the body, which
// fires no resize event, and a phone's address bar slides in and out without
// one either. Re-measuring a few times a second costs nothing and catches both.
const FIT_CHECK_MS = 250;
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
    fitRoad();
}

// ---------------------------------------------------------------------------
// Rendering — everything below is in world units.
// ---------------------------------------------------------------------------
function drawCar(x, y, w, h, body, roof) {
    // Body.
    ctx.fillStyle = body;
    roundRect(x, y, w, h, 8);
    ctx.fill();
    // Windows / roof.
    ctx.fillStyle = roof;
    roundRect(x + 7, y + 12, w - 14, 16, 4);
    ctx.fill();
    roundRect(x + 7, y + h - 28, w - 14, 16, 4);
    ctx.fill();
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function render() {
    // One transform maps the 400 x 600 world onto however big the canvas is.
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);

    // Grass verges.
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Road.
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(ROAD_LEFT, 0, ROAD_W, HEIGHT);

    // Road edges.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(ROAD_LEFT - 3, 0, 3, HEIGHT);
    ctx.fillRect(ROAD_RIGHT, 0, 3, HEIGHT);

    // Dashed lane markings.
    ctx.fillStyle = '#fcd34d';
    for (let l = 1; l < LANES; l++) {
        const x = ROAD_LEFT + LANE_W * l - 2;
        for (let y = -DASH_PERIOD + dashOffset; y < HEIGHT; y += DASH_PERIOD) {
            ctx.fillRect(x, y, 4, DASH_LEN);
        }
    }

    // Traffic.
    for (const e of enemies) {
        drawCar(e.x, e.y, e.w, e.h, '#ef4444', '#7f1d1d');
    }

    // Player. It blinks while the shield from a knock is still up.
    if (player) {
        const blink = invuln > 0 && Math.floor(invuln / 120) % 2 === 0;
        ctx.globalAlpha = blink ? 0.35 : 1;
        drawCar(player.x, player.y, player.w, player.h, '#38bdf8', '#0c4a6e');
        ctx.globalAlpha = 1;
    }

    // Stage banner, fading out over its last half second.
    if (bannerTimer > 0 && bannerText) {
        ctx.globalAlpha = Math.min(1, bannerTimer / 500);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(0, 64, WIDTH, 48);
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bannerText, WIDTH / 2, 88, WIDTH - 24);
        ctx.globalAlpha = 1;
    }
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
function frame(now) {
    // Clamp to [0, 50]: cap long stalls, and guard against a frame timestamp
    // that predates the performance.now() captured when the game (re)started.
    const dt = Math.max(0, Math.min(50, now - lastTime));
    lastTime = now;
    maybeFit(now);
    step(dt);
    render();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const START_KEYS = new Set([
    ' ', 'Spacebar', 'ArrowLeft', 'ArrowRight', 'ArrowUp',
    'a', 'A', 'd', 'D',
]);

function idle() {
    return state === 'idle' || state === 'gameover' || state === 'won';
}

window.addEventListener('keydown', (e) => {
    const k = e.key;

    if (idle() && START_KEYS.has(k)) {
        e.preventDefault();
        start();
        return;
    }

    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true;
        e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true;
        e.preventDefault();
    } else if (k === 'p' || k === 'P') {
        togglePause();
    } else if (k === 'r' || k === 'R') {
        start();
    }
});

window.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});

// --- Drag steering ---------------------------------------------------------
// Dragging on the road steers the car towards the pointer. The same handlers
// serve a mouse and a finger, and the conversion from a page coordinate to a
// world one is read from the canvas's own box, so it is right at any size.

/** The world x under a page x, or null if the canvas is not laid out. */
function worldX(clientX) {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return null;
    return ((clientX - r.left) / r.width) * WIDTH;
}

canvas.addEventListener('pointerdown', (e) => {
    if (idle()) {
        start();
        return;
    }
    if (state !== 'running') return;
    const x = worldX(e.clientX);
    if (x === null) return;
    dragPointerId = e.pointerId;
    dragTargetX = x;
    if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not captureable */ }
    }
    e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
    if (dragPointerId === null || e.pointerId !== dragPointerId) return;
    const x = worldX(e.clientX);
    if (x !== null) dragTargetX = x;
    e.preventDefault();
});

function endDrag() {
    dragPointerId = null;
    dragTargetX = null;
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
window.addEventListener('pointerup', endDrag);
window.addEventListener('blur', endDrag);

// --- Buttons ---------------------------------------------------------------
btnStart.addEventListener('click', () => {
    if (state !== 'running') start();
});

btnPause.addEventListener('click', () => {
    togglePause();
});

btnRestart.addEventListener('click', () => {
    start();
});

// --- Layout ----------------------------------------------------------------
window.addEventListener('resize', fitRoad);
window.addEventListener('orientationchange', () => setTimeout(fitRoad, 120));
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitRoad);

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function init() {
    best = Number(localStorage.getItem(BEST_KEY)) || 0;
    bestEl.textContent = String(best);
    resetWorld();
    state = 'idle';
    showOverlay('Turbo Racer', 'Twelve stages \u00B7 three lives',
        'Press Space or an arrow key to start');
    fitRoad();
    // The touch layer and web fonts both land after this script runs, and both
    // change how tall the furniture is.
    setTimeout(fitRoad, 0);
    setTimeout(fitRoad, 300);
    window.addEventListener('load', fitRoad);
    lastTime = performance.now();
    requestAnimationFrame(frame);
}

init();
