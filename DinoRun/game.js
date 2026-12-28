// ---------------------------------------------------------------------------
// Dino Run — a side-scrolling run through the twelve landscapes of Psalm 104.
//
// Written as a single classic (non-module) script so the game state and logic
// are reachable from the Playwright tests as plain globals, like the other
// games in this repo. All physics is expressed per-second and advanced through
// `step(dt)`, so the tests can simulate frames deterministically without
// depending on requestAnimationFrame wall-clock timing.
// ---------------------------------------------------------------------------

// --- World geometry (world units; the view is scaled to the screen) ---
const CANVAS_W = 600;          // every screen shows this much of the road ahead
const GROUND_Y = 170;          // y of the floor line — the dino's feet rest here
const BASE_VIEW_H = 200;       // the part of the world the run happens in
const MIN_VIEW_H = 220;        // the view grows upwards into the sky on tall screens
const MAX_VIEW_H = 540;
const MAX_VIEW_W = 960;        // CSS px

// --- Dino ---
const DINO_X = 50;             // fixed horizontal position (the world scrolls, not the dino)
const DINO_W = 44;
const DINO_H = 47;             // standing height
const DUCK_H = 26;             // crouched height

// --- Physics (units per second) ---
const GRAVITY = 2400;          // downward acceleration
const JUMP_V = -760;           // upward impulse applied on a jump
const DUCK_GRAVITY = 2400;     // extra downward pull while ducking in mid-air (fast-fall)
const JUMP_BUFFER = 0.12;      // a jump pressed this long before landing still counts
const AIRTIME = -2 * JUMP_V / GRAVITY;

// --- Pace ---
const MAX_SPEED = 720;
const STAGE_RAMP = 25;         // speed gained from the start to the end of a stage
const LAP_SPEED = 60;          // extra speed each time round after the twelfth stage

// --- Obstacles ---
const INITIAL_SPAWN = 420;     // grace distance before the first obstacle
const REACT_TIME = 0.35;       // seconds on the ground guaranteed between two obstacles
const BIRD_W = 36;
const BIRD_H = 28;
const BIRD_HEIGHTS = [GROUND_Y - DINO_H - 8, GROUND_Y - 62, GROUND_Y - BIRD_H];

// Things on the ground are jumped. A bird is ducked or jumped, depending on its
// height; a flock is two birds side by side and always flies high enough to duck.
const KINDS = {
    cactus: { w: 24, h: 40 },
    rock: { w: 34, h: 26 },
    thicket: { w: 52, h: 40 },
    stream: { w: 70, h: 6 },
    stump: { w: 26, h: 52 },
    bird: { w: BIRD_W, h: BIRD_H, heights: BIRD_HEIGHTS },
    flock: { w: 88, h: BIRD_H, heights: BIRD_HEIGHTS.slice(0, 2) },
};

// --- Lives ---
const MAX_LIVES = 3;
const HURT_TIME = 1.5;         // seconds of safety after a hit
const BANNER_TIME = 2.6;       // seconds a stage's name stays up
const RESULT_LOCK_MS = 500;    // a result stays up at least this long

// --- The twelve stages, in the order Psalm 104 names them ---
// length: world units; loose: how much random slack is added between obstacles.
const STAGES = [
    { name: 'First Light', ref: 'Psalm 104:2', speed: 340, length: 4600, loose: 0.9,
        kinds: ['cactus'],
        sky: ['#2b3a6b', '#f6b26b'], hills: ['#6b5b86', '#4a4a6e'], ground: '#8a6a4a', deco: 'cactus', orb: 'sun', orbY: 118, orbX: 430 },
    { name: 'Cloud Country', ref: 'Psalm 104:3', speed: 365, length: 5000, loose: 0.85,
        kinds: ['cactus', 'rock'],
        sky: ['#3b82c4', '#cfe8f7'], hills: ['#9cc3d9', '#7fae9b'], ground: '#a58a5c', deco: 'bush', orb: 'sun', orbY: 45, orbX: 500, clouds: 9 },
    { name: 'Rising Hills', ref: 'Psalm 104:8', speed: 390, length: 5400, loose: 0.8,
        kinds: ['cactus', 'rock', 'thicket'],
        sky: ['#4f93c9', '#f3e3bd'], hills: ['#b08d6a', '#8a6f52'], ground: '#9b7447', deco: 'bush', orb: 'sun', orbY: 60, orbX: 470, tall: 1.7 },
    { name: 'Valley Springs', ref: 'Psalm 104:10', speed: 415, length: 5800, loose: 0.75,
        kinds: ['stream', 'rock', 'thicket'],
        sky: ['#4aa3c7', '#d8f0dc'], hills: ['#8fbf9a', '#5f9a72'], ground: '#6f8f4e', deco: 'palm', orb: 'sun', orbY: 50, orbX: 420 },
    { name: 'Singing Branches', ref: 'Psalm 104:12', speed: 440, length: 6200, loose: 0.7,
        kinds: ['bird', 'bird', 'cactus', 'rock'],
        sky: ['#5aa9d6', '#e9f5d0'], hills: ['#93c47d', '#6aa35a'], ground: '#6a8a45', deco: 'tree', orb: 'sun', orbY: 45, orbX: 480 },
    { name: 'Green Pastures', ref: 'Psalm 104:14', speed: 465, length: 6600, loose: 0.65,
        kinds: ['bird', 'stream', 'thicket', 'rock'],
        sky: ['#6db7e0', '#f2f7cf'], hills: ['#a8d08d', '#7dbb5f'], ground: '#5d9440', deco: 'sheep', orb: 'sun', orbY: 40, orbX: 400 },
    { name: 'Cedars of Lebanon', ref: 'Psalm 104:16', speed: 490, length: 7000, loose: 0.6,
        kinds: ['stump', 'stump', 'bird', 'rock'],
        sky: ['#5f9fb5', '#dfe8c8'], hills: ['#7fa08a', '#4f7a62'], ground: '#5b5a3a', deco: 'cedar', orb: 'sun', orbY: 55, orbX: 520 },
    { name: 'Wild Goat Crags', ref: 'Psalm 104:18', speed: 515, length: 7400, loose: 0.55,
        kinds: ['rock', 'thicket', 'stump', 'bird'],
        sky: ['#7a8fb8', '#f0dcc8'], hills: ['#a59bab', '#7b7386'], ground: '#77706a', deco: 'goat', orb: 'sun', orbY: 70, orbX: 450, peaks: true, tall: 1.9 },
    { name: 'Moonrise', ref: 'Psalm 104:19', speed: 540, length: 7800, loose: 0.5,
        kinds: ['flock', 'cactus', 'stream', 'rock'],
        sky: ['#241f4d', '#c9708a'], hills: ['#6a4a78', '#46345f'], ground: '#4d3c57', deco: 'palm', orb: 'moon', orbY: 80, orbX: 440, stars: 25 },
    { name: 'Forest by Night', ref: 'Psalm 104:20', speed: 565, length: 8200, loose: 0.45,
        kinds: ['stump', 'flock', 'bird', 'thicket'],
        sky: ['#070c22', '#27406b'], hills: ['#1d3350', '#142640'], ground: '#1f3a3a', deco: 'cedar', orb: 'moon', orbY: 35, orbX: 480, stars: 70 },
    { name: 'Sunrise', ref: 'Psalm 104:22', speed: 590, length: 8600, loose: 0.4,
        kinds: ['thicket', 'flock', 'stream', 'stump'],
        sky: ['#5a6fae', '#ffd08a'], hills: ['#c58a72', '#94606a'], ground: '#8f6b45', deco: 'tree', orb: 'sun', orbY: 105, orbX: 400 },
    { name: 'The Great Wide Sea', ref: 'Psalm 104:25', speed: 615, length: 9000, loose: 0.35,
        kinds: ['stream', 'flock', 'bird', 'rock', 'thicket'],
        sky: ['#2f8fcb', '#d6f1f5'], hills: ['#2b86ad', '#1f6f98'], ground: '#d9bd84', deco: 'palm', orb: 'sun', orbY: 45, orbX: 500, sea: true },
];

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const stageEl = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const picker = document.getElementById('picker');
const pickName = document.getElementById('pick-name');
const pickRef = document.getElementById('pick-ref');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnStart = document.getElementById('btn-start');

const START_KEYS = new Set([' ', 'Spacebar', 'ArrowUp', 'w', 'W']);
const DUCK_KEYS = new Set(['ArrowDown', 's', 'S']);

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state, score, best, distance, speed, nextSpawnDist;
let stage = 0;                 // index into STAGES
let stageDist = 0;             // distance run inside the current stage
let lap = 0;                   // times round all twelve
let lives = MAX_LIVES;
let hurtFor = 0;               // seconds of safety left
let bannerFor = 0;             // seconds the stage name has left on screen
let jumpWanted = 0;            // seconds a buffered jump has left
let unlocked = 0;              // furthest stage index reached
let picked = 0;                // stage index the next run starts from
let lockedUntil = 0;           // performance.now() before which a result can't be left
const heldDuck = new Set();
const dino = { x: DINO_X, y: GROUND_Y, vy: 0, onGround: true, ducking: false };
const obstacles = [];
const clouds = [];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function dinoHitbox() {
    const h = dino.ducking ? DUCK_H : DINO_H;
    // A little forgiveness inset so grazes near the edges don't count as hits.
    return { x: dino.x + 2, y: dino.y - h + 2, w: DINO_W - 4, h: h - 4 };
}

function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
           a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

// Storage can be missing or blocked (private windows, embedded frames). The
// game then simply forgets between visits.
function load(key) {
    try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (e) { return 0; }
}

function save(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Obstacles
// ---------------------------------------------------------------------------

function spawnObstacle(type, opts) {
    opts = opts || {};
    const kind = KINDS[type];
    const x = opts.x != null ? opts.x : CANVAS_W;
    let y = GROUND_Y - kind.h;
    if (opts.y != null) y = opts.y;
    else if (kind.heights) y = kind.heights[Math.floor(Math.random() * kind.heights.length)];
    const o = { type, x, y, w: kind.w, h: kind.h, flap: 0 };
    obstacles.push(o);
    return o;
}

// The gap is measured in time, not distance: however fast the world moves there
// is always room to come down from one jump and see the next obstacle.
function scheduleNextSpawn(last) {
    const slack = Math.random() * STAGES[stage].loose;
    nextSpawnDist = distance + (last ? last.w : 0) + speed * (AIRTIME + REACT_TIME + slack);
}

function autoSpawn() {
    const kinds = STAGES[stage].kinds;
    return spawnObstacle(kinds[Math.floor(Math.random() * kinds.length)]);
}

// ---------------------------------------------------------------------------
// Stages
// ---------------------------------------------------------------------------

function currentSpeed() {
    const s = STAGES[stage];
    const along = Math.min(1, stageDist / s.length);
    return Math.min(MAX_SPEED, s.speed + STAGE_RAMP * along + LAP_SPEED * lap);
}

function enterStage(i) {
    stage = i;
    stageDist = 0;
    bannerFor = BANNER_TIME;
    if (lap === 0 && i > unlocked) {
        unlocked = i;
        save('dino-stage', unlocked);
    }
}

function nextStage() {
    if (stage === STAGES.length - 1) {
        winGame();
        return;
    }
    lives = Math.min(MAX_LIVES, lives + 1);
    saveBest();
    enterStage(stage + 1);
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function substep(h) {
    hurtFor = Math.max(0, hurtFor - h);
    bannerFor = Math.max(0, bannerFor - h);
    jumpWanted = Math.max(0, jumpWanted - h);

    // Vertical physics.
    let g = GRAVITY;
    if (dino.ducking && !dino.onGround) g += DUCK_GRAVITY;
    dino.vy += g * h;
    dino.y += dino.vy * h;
    if (dino.y >= GROUND_Y) {
        dino.y = GROUND_Y;
        dino.vy = 0;
        dino.onGround = true;
        if (jumpWanted > 0) jump();
    }

    // Advance the world.
    const dx = speed * h;
    distance += dx;
    stageDist += dx;
    speed = currentSpeed();
    for (const o of obstacles) {
        o.x -= dx;
        o.flap += h * 12;
    }
    for (let i = obstacles.length - 1; i >= 0; i--) {
        if (obstacles[i].x + obstacles[i].w < 0) obstacles.splice(i, 1);
    }
    moveClouds(dx);

    // Spawn on a distance-based timer.
    if (distance >= nextSpawnDist) scheduleNextSpawn(autoSpawn());

    score = Math.floor(distance / 10);

    // Collision.
    if (hurtFor <= 0) {
        const hb = dinoHitbox();
        const i = obstacles.findIndex((o) => aabb(hb, o));
        if (i >= 0) {
            obstacles.splice(i, 1);
            hit();
            if (state !== 'running') return;
        }
    }

    if (stageDist >= STAGES[stage].length) nextStage();
}

function hit() {
    lives--;
    if (lives <= 0) endGame();
    else hurtFor = HURT_TIME;
}

// Advance the simulation by `dt` seconds, in small fixed sub-steps so the
// integration is stable and resolution-independent.
function step(dt) {
    if (state !== 'running') return;
    const SUB = 1 / 240;
    let remaining = dt;
    while (remaining > 1e-6) {
        const h = Math.min(SUB, remaining);
        substep(h);
        remaining -= h;
        if (state !== 'running') break;
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------

function jump() {
    if (state !== 'running') return;
    if (dino.onGround) {
        dino.vy = JUMP_V;
        dino.onGround = false;
        jumpWanted = 0;
    } else {
        jumpWanted = JUMP_BUFFER;
    }
}

function setDuck(on) {
    dino.ducking = !!on;
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function startGame(from = picked) {
    distance = 0;
    score = 0;
    lap = 0;
    lives = MAX_LIVES;
    setOff(from);
}

// After the twelfth stage the run can go round again, a little faster.
function keepRunning() {
    lap++;
    lives = MAX_LIVES;
    setOff(0);
}

function setOff(from) {
    state = 'running';
    hurtFor = 0;
    jumpWanted = 0;
    enterStage(from);
    speed = currentSpeed();
    nextSpawnDist = distance + INITIAL_SPAWN;
    obstacles.length = 0;
    dino.y = GROUND_Y;
    dino.vy = 0;
    dino.onGround = true;
    dino.ducking = heldDuck.size > 0;
    hideOverlay();
    updateHud();
}

function saveBest() {
    if (score > best) {
        best = score;
        save('dino-best', best);
    }
}

function endGame() {
    if (state === 'over') return;
    state = 'over';
    saveBest();
    picked = lap > 0 ? unlocked : stage;
    showOverlay('Game Over', 'Score ' + score, 'Press Space to run again', 'Play Again');
    lockResult();
    updateHud();
}

function winGame() {
    state = 'won';
    saveBest();
    showOverlay('All Twelve!', 'Score ' + score,
        '“O LORD, how manifold are thy works!” Psalm 104:24', 'Keep Running');
    lockResult();
    updateHud();
}

// The button lands right where a phone player is tapping, and Space is the jump
// key, so a jump pressed a moment too late would skip the result unseen.
function lockResult() {
    lockedUntil = performance.now() + RESULT_LOCK_MS;
    btnStart.disabled = true;
    setTimeout(() => { btnStart.disabled = false; }, RESULT_LOCK_MS);
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', '', 'Press Space or P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        dino.ducking = heldDuck.size > 0;
        hideOverlay();
    }
}

// Whatever the big button says, for every state that shows it.
function proceed() {
    if (performance.now() < lockedUntil && (state === 'over' || state === 'won')) return;
    if (state === 'paused') togglePause();
    else if (state === 'won') keepRunning();
    else if (state !== 'running') startGame();
}

function pick(i) {
    picked = clamp(i, 0, unlocked);
    updatePicker();
}

// ---------------------------------------------------------------------------
// HUD & overlay
// ---------------------------------------------------------------------------

function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText(scoreEl, String(score));
    setText(bestEl, String(best));
    const left = clamp(lives, 0, MAX_LIVES);
    const hearts = '♥'.repeat(left) + '♡'.repeat(MAX_LIVES - left);
    if (livesEl.textContent !== hearts) {
        livesEl.textContent = hearts;
        livesEl.setAttribute('aria-label', left + ' of ' + MAX_LIVES);
    }
    setText(stageEl, (stage + 1) + '/' + STAGES.length);
}

function updatePicker() {
    picker.hidden = unlocked === 0 || state === 'paused' || state === 'won';
    setText(pickName, (picked + 1) + '. ' + STAGES[picked].name);
    setText(pickRef, STAGES[picked].ref);
    btnPrev.disabled = picked === 0;
    btnNext.disabled = picked >= unlocked;
    // The scene behind the overlay is the stage on offer.
    if (state === 'idle') {
        stage = picked;
        updateHud();
    }
}

function showOverlay(title, scoreText, sub, buttonText) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonText;
    updatePicker();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Clouds
// ---------------------------------------------------------------------------

const CLOUD_SPAN = CANVAS_W + 160;

function seedClouds() {
    clouds.length = 0;
    for (let i = 0; i < 9; i++) {
        // `up` is a share of the sky, so clouds spread out on a tall screen too.
        clouds.push({ x: (i * 0.37 % 1) * CLOUD_SPAN, up: (i * 0.618 + 0.2) % 1, size: 0.7 + (i % 3) * 0.3 });
    }
}

function moveClouds(dx) {
    for (const c of clouds) {
        c.x -= dx * 0.12 * c.size;
        if (c.x < -60) c.x += CLOUD_SPAN;
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

let viewH = MIN_VIEW_H;        // world units shown vertically
let viewScale = 1;             // CSS px per world unit
let pixelScale = 1;            // canvas px per world unit

function blob(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function poly(...pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.fill();
}

// A repeatable 0..1 value for scenery, so it never consumes Math.random().
function hash(n) {
    const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
}

function drawSky(s, top) {
    const g = ctx.createLinearGradient(0, top, 0, GROUND_Y);
    g.addColorStop(0, s.sky[0]);
    g.addColorStop(1, s.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, top, CANVAS_W, GROUND_Y - top);

    ctx.fillStyle = '#fff';
    for (let i = 0; i < (s.stars || 0); i++) {
        ctx.globalAlpha = 0.3 + hash(i + 500) * 0.6;
        const r = 1 + hash(i + 900);
        ctx.fillRect(hash(i) * CANVAS_W, top + hash(i + 200) * (GROUND_Y - top) * 0.75, r, r);
    }
    ctx.globalAlpha = 1;

    // Sun or moon: orbY is where it hangs in the shortest view.
    const share = s.orbY / GROUND_Y;
    const y = top + (GROUND_Y - top) * share;
    ctx.fillStyle = s.orb === 'moon' ? 'rgba(226,232,255,0.16)' : 'rgba(255,240,190,0.28)';
    blob(s.orbX, y, 34, 34);
    ctx.fillStyle = s.orb === 'moon' ? '#eef1ff' : '#fff1b8';
    blob(s.orbX, y, 21, 21);
    if (s.orb === 'moon') {
        ctx.fillStyle = 'rgba(150,160,200,0.45)';
        blob(s.orbX - 6, y - 5, 5, 4);
        blob(s.orbX + 7, y + 6, 4, 3);
    }

    ctx.fillStyle = s.stars ? 'rgba(200,205,240,0.18)' : 'rgba(255,255,255,0.75)';
    for (const c of clouds.slice(0, s.clouds || 4)) {
        const cy = top + 22 + c.up * (GROUND_Y - top - 22) * 0.45;
        blob(c.x, cy, 26 * c.size, 9 * c.size);
        blob(c.x - 9 * c.size, cy - 6 * c.size, 12 * c.size, 9 * c.size);
        blob(c.x + 8 * c.size, cy - 8 * c.size, 14 * c.size, 11 * c.size);
    }
}

function drawHills(s) {
    if (s.sea) {
        for (let n = 0; n < 2; n++) {
            const y = GROUND_Y - 62 + n * 30;
            ctx.fillStyle = s.hills[n];
            ctx.fillRect(0, y, CANVAS_W, GROUND_Y - y);
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            const off = (distance * (0.12 + n * 0.12)) % 90;
            for (let x = -off; x < CANVAS_W; x += 90) {
                ctx.fillRect(x, y + 8, 30, 2);
                ctx.fillRect(x + 48, y + 19, 20, 2);
            }
        }
        return;
    }
    const tall = s.tall || 1;
    s.hills.forEach((colour, n) => {
        const off = distance * (0.1 + n * 0.12);
        const w = 190 - n * 50;
        ctx.fillStyle = colour;
        const first = Math.floor(off / w) - 1;
        for (let k = first; k * w - off < CANVAS_W + w; k++) {
            const x = k * w - off;
            const h = (52 - n * 18) * tall * (0.65 + hash(k + n * 77) * 0.6);
            if (s.peaks) {
                poly(x - w * 0.35, GROUND_Y, x + w * 0.5, GROUND_Y - h, x + w * 1.35, GROUND_Y);
            } else {
                blob(x + w / 2, GROUND_Y, w * 0.85, h);
            }
        }
    });
}

function drawDeco(kind, x, size, dark) {
    const y = GROUND_Y;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    const wood = dark ? '#1a2230' : '#6b4a2f';
    const leaf = dark ? '#16324a' : '#3f7d4a';
    if (kind === 'cedar') {
        ctx.fillStyle = wood;
        ctx.fillRect(-3, -16, 6, 16);
        ctx.fillStyle = dark ? '#112a3d' : '#2f5f47';
        for (let i = 0; i < 4; i++) poly(-26 + i * 6, -12 - i * 14, 0, -34 - i * 14, 26 - i * 6, -12 - i * 14);
    } else if (kind === 'tree') {
        ctx.fillStyle = wood;
        ctx.fillRect(-3, -28, 6, 28);
        ctx.fillStyle = leaf;
        blob(0, -40, 20, 17);
        blob(-13, -32, 12, 10);
        blob(13, -32, 12, 10);
    } else if (kind === 'palm') {
        ctx.fillStyle = wood;
        poly(-4, 0, 4, 0, 8, -44, 4, -44);
        ctx.fillStyle = leaf;
        for (const a of [-2.9, -2.3, -0.85, -0.25, 0.25]) {
            ctx.save();
            ctx.translate(6, -45);
            ctx.rotate(a);
            blob(12, 0, 14, 3.5);
            ctx.restore();
        }
    } else if (kind === 'bush') {
        ctx.fillStyle = leaf;
        blob(0, -5, 15, 8);
        blob(9, -8, 9, 8);
    } else if (kind === 'cactus') {
        ctx.fillStyle = '#5c5470';
        ctx.fillRect(-2, -20, 5, 20);
        ctx.fillRect(-8, -14, 3, 7);
        ctx.fillRect(-8, -9, 8, 3);
    } else { // sheep and goats, grazing well behind the road
        const goat = kind === 'goat';
        ctx.fillStyle = '#4b4038';
        for (const lx of [-7, -3, 3, 7]) ctx.fillRect(lx, -6, 2, 6);
        ctx.fillStyle = goat ? '#c9b8a4' : '#fbfaf3';
        blob(0, -11, 11, goat ? 5 : 7);
        ctx.fillStyle = goat ? '#a8947e' : '#4b4038';
        blob(-12, -13, 4, 3.5);
        if (goat) poly(-12, -16, -7, -23, -9, -15);
    }
    ctx.restore();
}

function drawScenery(s) {
    const off = distance * 0.4;
    const gap = 130;
    ctx.globalAlpha = 0.75;
    for (let k = Math.floor(off / gap) - 1; k * gap - off < CANVAS_W + gap; k++) {
        drawDeco(s.deco, k * gap - off + hash(k) * 70, 0.7 + hash(k + 40) * 0.45, (s.stars || 0) > 40);
    }
    ctx.globalAlpha = 1;
}

function drawGround(s, bottom) {
    ctx.fillStyle = s.ground;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, bottom - GROUND_Y);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, GROUND_Y, CANVAS_W, 2);
    // Pebbles that move with the road.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    const gap = 46;
    for (let k = Math.floor(distance / gap) - 1; k * gap - distance < CANVAS_W; k++) {
        const x = k * gap - distance + hash(k) * 30;
        const depth = 8 + hash(k + 60) * (bottom - GROUND_Y - 14);
        ctx.fillRect(x, GROUND_Y + depth, 5 + hash(k + 90) * 12, 2);
    }
}

const EDGE = '#1c1917';        // dark outline that reads against every sky

function outlined(fill, path) {
    ctx.beginPath();
    path();
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = EDGE;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
}

function drawCactus(x, y, w, h) {
    outlined('#4caf50', () => {
        ctx.roundRect(x + w / 2 - 5, y, 10, h, [5, 5, 0, 0]);
        ctx.roundRect(x + 1, y + h * 0.3, 6, h * 0.35, 3);
        ctx.rect(x + 3, y + h * 0.55, w / 2 - 6, 5);
        ctx.roundRect(x + w - 7, y + h * 0.18, 6, h * 0.35, 3);
        ctx.rect(x + w / 2 + 3, y + h * 0.42, w / 2 - 6, 5);
    });
}

function drawBird(x, y, flap) {
    const up = Math.sin(flap) > 0;
    outlined('#f3f4f6', () => {
        ctx.ellipse(x + 20, y + 14, 13, 6, 0, 0, Math.PI * 2);
    });
    outlined('#d1d5db', () => { // the wing
        ctx.moveTo(x + 14, y + 13);
        ctx.lineTo(x + 24, up ? y : y + 28);
        ctx.lineTo(x + 28, y + 13);
        ctx.closePath();
    });
    outlined('#f59e0b', () => {
        ctx.moveTo(x + 8, y + 11);
        ctx.lineTo(x, y + 14);
        ctx.lineTo(x + 8, y + 16);
        ctx.closePath();
    });
    ctx.fillStyle = EDGE;
    blob(x + 12, y + 12, 1.6, 1.6);
}

function drawObstacle(o) {
    const { x, y, w, h } = o;
    if (o.type === 'cactus') {
        drawCactus(x, y, w, h);
    } else if (o.type === 'thicket') {
        drawCactus(x, y + 8, 18, h - 8);
        drawCactus(x + 34, y + 10, 18, h - 10);
        drawCactus(x + 14, y, 24, h);
    } else if (o.type === 'rock') {
        outlined('#a8a29e', () => {
            const pts = [0, 1, 0.12, 0.35, 0.42, 0, 0.78, 0.15, 1, 0.65, 1, 1];
            for (let i = 0; i < pts.length; i += 2) ctx.lineTo(x + pts[i] * w, y + pts[i + 1] * h);
            ctx.closePath();
        });
    } else if (o.type === 'stump') {
        outlined('#8b5e3c', () => ctx.roundRect(x, y, w, h, [4, 4, 0, 0]));
        ctx.fillStyle = '#d6a56f';
        blob(x + w / 2, y + 5, w / 2 - 2, 4);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x + 6, y + 16, 2, h - 22);
        ctx.fillRect(x + 16, y + 22, 2, h - 30);
    } else if (o.type === 'stream') {
        outlined('#38bdf8', () => ctx.roundRect(x, GROUND_Y - 3, w, 13, 6));
        ctx.fillStyle = '#e0f2fe';
        const slide = Math.sin(o.flap * 0.4) * 5;
        ctx.fillRect(x + 12 + slide, GROUND_Y + 1, 16, 2);
        ctx.fillRect(x + 40 - slide, GROUND_Y + 5, 16, 2);
    } else if (o.type === 'flock') {
        drawBird(x, y, o.flap);
        drawBird(x + w - BIRD_W, y, o.flap + 1.5);
    } else {
        drawBird(x, y, o.flap);
    }
}

function drawDino() {
    const x = dino.x;
    const y = dino.y;
    const body = '#fb923c';
    // Seconds would freeze when paused; distance does that for free.
    const stride = dino.onGround && state === 'running' ? Math.sin(distance / 14) : 0;
    ctx.save();
    if (hurtFor > 0) ctx.globalAlpha = 0.55;
    const leg = (lx, lift) => outlined('#ea7317', () => ctx.roundRect(lx, y - 13, 7, 13 - Math.max(0, lift) * 6, 2));
    leg(x + 14, stride);
    leg(x + 24, -stride);
    if (dino.ducking) {
        outlined(body, () => {
            ctx.moveTo(x, y - 20);
            ctx.quadraticCurveTo(x + 12, y - 27, x + 28, y - 21);
            ctx.lineTo(x + 28, y - 8);
            ctx.lineTo(x + 12, y - 8);
            ctx.closePath();
            ctx.roundRect(x + 25, y - 25, 21, 14, 5);
        });
    } else {
        outlined(body, () => {
            ctx.moveTo(x - 1, y - 27);
            ctx.quadraticCurveTo(x + 8, y - 20, x + 16, y - 27);
            ctx.lineTo(x + 21, y - 36);
            ctx.lineTo(x + 33, y - 34);
            ctx.quadraticCurveTo(x + 36, y - 12, x + 25, y - 9);
            ctx.quadraticCurveTo(x + 6, y - 7, x - 1, y - 27);
            ctx.closePath();
            ctx.roundRect(x + 19, y - 47, 26, 16, 5);
        });
        ctx.fillStyle = '#fed7aa';
        blob(x + 27, y - 18, 4, 7);
        outlined('#ea7317', () => ctx.roundRect(x + 33, y - 25, 8, 4, 2)); // arm
    }
    const eyeY = dino.ducking ? y - 20 : y - 41;
    ctx.fillStyle = EDGE;
    if (state === 'over') ctx.fillRect(x + 34, eyeY, 6, 2);
    else blob(x + 37, eyeY, 2.2, 2.2);
    ctx.restore();
}

function drawBanner(top) {
    if (state !== 'running' && state !== 'paused') return;
    // How far through the stage: a thin line across the very top.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(0, top, CANVAS_W, 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, top, CANVAS_W * Math.min(1, stageDist / STAGES[stage].length), 5);

    if (bannerFor <= 0) return;
    const s = STAGES[stage];
    const big = Math.max(20, 17 / viewScale);
    const y = top + 14 + big;
    ctx.globalAlpha = Math.min(1, bannerFor * 2);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(15,23,42,0.85)';
    ctx.lineWidth = big / 5;
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${big}px "Segoe UI", system-ui, sans-serif`;
    ctx.strokeText(s.name, CANVAS_W / 2, y);
    ctx.fillText(s.name, CANVAS_W / 2, y);
    ctx.font = `600 ${big * 0.7}px "Segoe UI", system-ui, sans-serif`;
    ctx.strokeText(s.ref, CANVAS_W / 2, y + big);
    ctx.fillText(s.ref, CANVAS_W / 2, y + big);
    ctx.globalAlpha = 1;
}

function draw() {
    // Extra height goes mostly to the sky, with a little more ground.
    const extra = viewH - BASE_VIEW_H;
    const top = -extra * 0.8;
    const s = STAGES[stage];
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, -top * pixelScale);
    drawSky(s, top);
    drawHills(s);
    drawScenery(s);
    drawGround(s, top + viewH);
    for (const o of obstacles) drawObstacle(o);
    drawDino();
    drawBanner(top);
}

// ---------------------------------------------------------------------------
// Fit the screen. The road is always 600 units long, so every screen gives the
// same warning of what is coming; spare height becomes sky.
// ---------------------------------------------------------------------------

function fitView() {
    const bar = document.getElementById('tc-bar');
    document.body.style.paddingBottom = bar ? Math.ceil(bar.getBoundingClientRect().height) + 'px' : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The heading wraps differently at different widths, so its height depends
    // on the answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const availW = Math.min(w, roomW - (gameEl.offsetWidth - boardWrap.offsetWidth));
        const availH = roomH - (gameEl.offsetHeight - boardWrap.offsetHeight);
        viewH = clamp(availH / availW * CANVAS_W, MIN_VIEW_H, MAX_VIEW_H);
        w = Math.max(200, Math.floor(Math.min(availW, availH / viewH * CANVAS_W)));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.floor(w * viewH / CANVAS_W) + 'px';
    }
    viewScale = w / CANVAS_W;
    boardWrap.style.setProperty('--view-w', w + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * viewH / CANVAS_W * dpr);
    pixelScale = canvas.width / CANVAS_W;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitView();
}

// ---------------------------------------------------------------------------
// Main loop (real-time). Physics runs through the same `step()` the tests use.
// ---------------------------------------------------------------------------

let lastTime = null;
function frame(t) {
    if (lastTime === null) lastTime = t;
    let dt = (t - lastTime) / 1000;
    lastTime = t;
    if (dt > 0.05) dt = 0.05; // clamp after tab switches / long frames
    maybeFit();
    if (state === 'running') step(dt);
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

window.addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') {
        if ((state === 'running' || state === 'paused') && !e.repeat) { togglePause(); e.preventDefault(); }
        return;
    }
    if (START_KEYS.has(e.key)) {
        // Space on a stage-picker button should press that button.
        if (e.key === ' ' && e.target.closest && e.target.closest('.picker button')) return;
        if (state === 'running') jump();
        else if (!e.repeat) proceed(); // a key held through a fall must not skip the result
        e.preventDefault();
        return;
    }
    if (DUCK_KEYS.has(e.key)) {
        heldDuck.add(e.key.toLowerCase());
        if (state === 'running') setDuck(true);
        e.preventDefault();
    }
});

window.addEventListener('keyup', (e) => {
    if (!DUCK_KEYS.has(e.key)) return;
    heldDuck.delete(e.key.toLowerCase());
    setDuck(heldDuck.size > 0);
});

// A key released in another window never reports it.
window.addEventListener('blur', () => {
    heldDuck.clear();
    setDuck(false);
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') togglePause();
});

// Touch taps arrive through touch-controls.js; this is the mouse.
canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button === 0) jump();
});

btnStart.addEventListener('click', proceed);
for (const [btn, by] of [[btnPrev, -1], [btnNext, 1]]) {
    btn.addEventListener('click', (e) => {
        pick(picked + by);
        if (e.detail > 0) btn.blur(); // after a mouse click, Space should start the run
    });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

best = Math.max(0, load('dino-best'));
unlocked = clamp(load('dino-stage'), 0, STAGES.length - 1);
state = 'idle';
score = 0;
distance = 0;
speed = currentSpeed();
nextSpawnDist = INITIAL_SPAWN;
seedClouds();
pick(unlocked);
updateHud();
maybeFit();
requestAnimationFrame(frame);
