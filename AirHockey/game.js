// ---------------------------------------------------------------------------
// Air Hockey — a low-friction puck on a portrait table, you (bottom mallet)
// versus the computer (top mallet), over a tournament of twelve tables.
//
// All motion is time-based (table units per second). `update(dt)` has no
// `state` gate, so tests can drive the simulation frame by frame; inside it the
// time is cut into steps of STEP seconds, so nothing fast can skip past
// anything else and the frame rate makes no difference to the play.
// ---------------------------------------------------------------------------

const WIDTH = 460;
const HEIGHT = 700;

const PUCK_R = 16;
const MALLET_R = 30;
const TABLE_CORNER = 64;            // rounded corners: a square one traps the puck
const POST_R = 13;
const CIRCLE_R = 70;                // face-off circle

const STEP = 1 / 240;               // longest physics step, seconds
const MALLET_SPEED = 520;           // your mallet on the keyboard
const POINTER_SPEED = 2600;         // your mallet chasing the mouse or a finger
const FRICTION = 0.5;               // share of speed lost per second
const WALL_BOUNCE = 0.94;
const MALLET_BOUNCE = 0.8;
const MAX_PUCK_SPEED = 900;
const SERVE_SPEED = 300;
const SERVE_SIDE_SPEED = 120;
const SERVE_DELAY = 0.8;            // the puck waits on the spot this long
const HOLD_LIMIT = 7;               // seconds a side may keep the puck
const WIN_SCORE = 7;
const RESULT_GRACE_MS = 500;        // keys are ignored this long after a match

// The tournament. What the computer is like on each table:
//   speed   how fast its mallet moves          strike  how fast it swings
//   react   seconds between looks at the puck  miss    how far out its aim is
//   home    how far off its goal line it waits bank    how often it plays a cushion
//   nerve   the fastest puck it will swing at rather than block
// and of the table itself: goal width, and fixed posts (always in fair pairs).
const TABLES = [
    { name: 'Junior Church', note: 'Still learning to hold the mallet', hue: 205, goal: 180,
        speed: 170, strike: 170, react: 0.34, miss: 66, home: 90, bank: 0, nerve: 200 },
    { name: 'Flower Arrangers', note: 'Neat, tidy and unhurried', hue: 330, goal: 180,
        speed: 200, strike: 200, react: 0.3, miss: 56, home: 80, bank: 0, nerve: 220 },
    { name: 'Bakers’ Stall', note: 'Wide goals, so plenty of them', hue: 28, goal: 236,
        speed: 235, strike: 220, react: 0.27, miss: 48, home: 80, bank: 0.1, nerve: 230 },
    { name: 'Bell Ringers', note: 'Two posts on the centre line', hue: 48, goal: 190,
        posts: [[115, 350], [345, 350]],
        speed: 280, strike: 260, react: 0.25, miss: 44, home: 80, bank: 0.1, nerve: 250 },
    { name: 'Choir', note: 'Loves a shot off the side wall', hue: 265, goal: 180,
        speed: 275, strike: 270, react: 0.23, miss: 38, home: 85, bank: 0.7, nerve: 260 },
    { name: 'Welcome Team', note: 'Narrow goals: aim carefully', hue: 160, goal: 150,
        speed: 290, strike: 285, react: 0.21, miss: 30, home: 80, bank: 0.25, nerve: 280 },
    { name: 'Youth Group', note: 'Charges at everything', hue: 350, goal: 180,
        speed: 370, strike: 370, react: 0.19, miss: 34, home: 170, bank: 0.2, nerve: 520 },
    { name: 'Gardeners', note: 'Four posts, planted in rows', hue: 110, goal: 190,
        posts: [[120, 250], [340, 250], [120, 450], [340, 450]],
        speed: 350, strike: 340, react: 0.17, miss: 27, home: 80, bank: 0.3, nerve: 340 },
    { name: 'Caretaker', note: 'Never strays far from the goal', hue: 220, goal: 216,
        speed: 400, strike: 430, react: 0.13, miss: 20, home: 62, bank: 0.2, nerve: 260 },
    { name: 'Quiz Night', note: 'Knows all the angles', hue: 290, goal: 200,
        posts: [[80, 350], [380, 350]],
        speed: 430, strike: 460, react: 0.11, miss: 15, home: 80, bank: 0.5, nerve: 380 },
    { name: 'Music Group', note: 'Quick hands, and wide goals', hue: 185, goal: 216,
        speed: 470, strike: 480, react: 0.09, miss: 12, home: 85, bank: 0.35, nerve: 420 },
    { name: 'The Pastor', note: 'Warm smile, fierce shot', hue: 40, goal: 210,
        speed: 520, strike: 550, react: 0.07, miss: 8, home: 80, bank: 0.35, nerve: 460 },
];

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const gameEl = document.querySelector('.game');
const hudEl = document.querySelector('.hud');
const helpEl = document.querySelector('.help');
const boardWrap = $('canvas-wrapper');
const scorePlayerEl = $('score-player');
const scoreCpuEl = $('score-cpu');
const winsEl = $('wins');
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlayScore = $('overlay-score');
const overlaySub = $('overlay-sub');
const picker = $('picker');
const btnStart = $('btn-start');
const btnPrev = $('btn-prev');
const btnNext = $('btn-next');
const btnPause = $('btn-pause');
const toastEl = $('toast');

// --- State ---
let player, cpu, puck, playerScore, cpuScore, wins, state, keys;
let level = 0;                      // the table being played
let chosen = 0;                     // the table on the start screen
let unlocked = 0;
let stars = [];
let table = TABLES[0];
let posts = [];
let GOAL_LEFT, GOAL_RIGHT;
let pointer = null;                 // where the mouse or finger wants your mallet
let serveTimer = 0;                 // > 0: the puck is waiting to be served
let serveDown = true;
let holdTime = 0;
let holdSide = null;
let overAt = 0;
let plan = null;                    // what the computer has decided to do
let seed = (Date.now() % 2147483647) || 1;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

function rand() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}

// Storage may be missing, blocked or full; the game plays on without it.
function load(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
}
function save(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* not saved */ }
}
function loadInt(key, max) {
    const n = parseInt(load(key), 10);
    return Number.isFinite(n) ? clamp(n, 0, max) : 0;
}
function loadStars() {
    let saved = [];
    try { saved = JSON.parse(load('airhockey-stars')) || []; } catch (_) { /* spoiled */ }
    return TABLES.map((_, i) => (saved[i] >= 1 && saved[i] <= 3 ? Math.floor(saved[i]) : 0));
}

const starsFor = (conceded) => (conceded <= 2 ? 3 : conceded <= 4 ? 2 : 1);
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------------------------------------------------------------------------
// Serving
// ---------------------------------------------------------------------------
function servePuck(towardTop) {
    puck.x = WIDTH / 2;
    puck.y = HEIGHT / 2;
    puck.vx = puck.vy = 0;
    serveDown = !towardTop;
    serveTimer = SERVE_DELAY;
    holdTime = 0;
    plan = null;
    trail.length = 0;
}

function releasePuck() {
    puck.vx = ((playerScore + cpuScore) % 2 === 0 ? 1 : -1) * SERVE_SIDE_SPEED;
    puck.vy = (serveDown ? 1 : -1) * SERVE_SPEED;
}

function resetMallets() {
    for (const [m, y] of [[player, HEIGHT - 90], [cpu, 90]]) {
        m.x = m.px = WIDTH / 2;
        m.y = m.py = y;
        m.vx = m.vy = 0;
    }
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
function useTable(i) {
    table = TABLES[i];
    GOAL_LEFT = (WIDTH - table.goal) / 2;
    GOAL_RIGHT = (WIDTH + table.goal) / 2;
    posts = (table.posts || []).map(([x, y]) => ({ x, y, r: POST_R }));
    $('rival-name').textContent = table.name;
    $('table-no').textContent = `${i + 1}/${TABLES.length}`;
}

function chooseTable(i) {
    chosen = clamp(i, 0, unlocked);
    useTable(chosen);
    $('pick-name').textContent = table.name;
    $('pick-note').textContent = table.note;
    $('pick-stars').textContent = starText(stars[chosen]);
    $('pick-stars').setAttribute('aria-label', `${stars[chosen]} of 3 stars`);
    btnPrev.disabled = chosen === 0;
    btnNext.disabled = chosen >= unlocked;
    // The heading now names this rival, so it must not keep the last one's score.
    scorePlayerEl.textContent = scoreCpuEl.textContent = '0';
}

function showOverlay(title, score, sub, button) {
    overlayTitle.textContent = title;
    overlayScore.textContent = score;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    picker.hidden = state === 'paused';
    overlay.classList.add('visible');
    gameEl.classList.remove('playing');
}

function hideOverlay() {
    overlay.classList.remove('visible');
    gameEl.classList.add('playing');
    toastEl.classList.remove('visible');
}

function showScores() {
    scorePlayerEl.textContent = playerScore;
    scoreCpuEl.textContent = cpuScore;
}

function releaseControls() {
    keys = { up: false, down: false, left: false, right: false };
    pointer = null;
    finger = null;
}

function startGame() {
    level = chosen;
    useTable(level);
    playerScore = 0;
    cpuScore = 0;
    releaseControls();
    resetMallets();
    servePuck(false);
    showScores();
    state = 'running';
    hideOverlay();
}

function endGame(winner) {
    state = 'over';
    overAt = performance.now();
    const score = `${playerScore} – ${cpuScore}`;
    if (winner === 'player') {
        wins++;
        winsEl.textContent = wins;
        save('airhockey-wins', wins);
        const got = starsFor(cpuScore);
        stars[level] = Math.max(stars[level], got);
        save('airhockey-stars', JSON.stringify(stars));
        const last = level === TABLES.length - 1;
        const beaten = TABLES[level].name;
        unlocked = Math.max(unlocked, Math.min(level + 1, TABLES.length - 1));
        save('airhockey-unlocked', unlocked);
        chooseTable(level + (last ? 0 : 1));
        showOverlay(last ? 'Tournament Champion!' : 'You Win!', `${score} ${starText(got)}`,
            last ? 'Every table won. Well played!' : `${beaten} beaten. Next up:`,
            last ? 'Play Again' : 'Next Table');
    } else {
        chooseTable(level);
        showOverlay('Game Over', score, `${table.name} won this one`, 'Try Again');
    }
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    releaseControls();
    showOverlay('Paused', `${playerScore} – ${cpuScore}`, 'Press P or Space to resume', 'Resume');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

function handleGoal(scorer) {
    if (scorer === 'player') playerScore++;
    else cpuScore++;
    showScores();
    burst(puck.x, scorer === 'player' ? 0 : HEIGHT, scorer === 'player' ? YOU : THEM, 28);

    if (playerScore >= WIN_SCORE) return endGame('player');
    if (cpuScore >= WIN_SCORE) return endGame('cpu');
    toast(scorer === 'player' ? 'Goal!' : `${table.name} scored`);
    // Serve toward the side that conceded (they get first crack at the puck).
    servePuck(scorer === 'player');
}

let toastTimer = 0;
function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 1300);
}

// ---------------------------------------------------------------------------
// Physics
// ---------------------------------------------------------------------------
function capPuckSpeed() {
    const s = Math.hypot(puck.vx, puck.vy);
    if (s > MAX_PUCK_SPEED) {
        puck.vx *= MAX_PUCK_SPEED / s;
        puck.vy *= MAX_PUCK_SPEED / s;
    }
}

/** Turns the puck back off a surface whose normal is (nx, ny), if it is closing. */
function bounce(nx, ny, e) {
    const vn = puck.vx * nx + puck.vy * ny;
    if (vn >= 0) return;
    puck.vx -= (1 + e) * vn * nx;
    puck.vy -= (1 + e) * vn * ny;
}

/** Keeps a disc inside the rounded corners. Returns the wall's normal, or null. */
function insideCorner(d) {
    const cx = d.x < TABLE_CORNER ? TABLE_CORNER : d.x > WIDTH - TABLE_CORNER ? WIDTH - TABLE_CORNER : null;
    const cy = d.y < TABLE_CORNER ? TABLE_CORNER : d.y > HEIGHT - TABLE_CORNER ? HEIGHT - TABLE_CORNER : null;
    if (cx === null || cy === null) return null;
    const dx = d.x - cx;
    const dy = d.y - cy;
    const dist = Math.hypot(dx, dy);
    const room = TABLE_CORNER - d.r;
    if (dist <= room) return null;
    d.x = cx + (dx / dist) * room;
    d.y = cy + (dy / dist) * room;
    return [-dx / dist, -dy / dist];
}

function puckVsWalls() {
    const p = puck;
    if (p.y < 0 || p.y > HEIGHT) {          // through the mouth: only the goal's sides
        if (p.x < GOAL_LEFT + p.r) { p.x = GOAL_LEFT + p.r; bounce(1, 0, WALL_BOUNCE); }
        if (p.x > GOAL_RIGHT - p.r) { p.x = GOAL_RIGHT - p.r; bounce(-1, 0, WALL_BOUNCE); }
        return;
    }
    const n = insideCorner(p);
    if (n) bounce(n[0], n[1], WALL_BOUNCE);
    if (p.x < p.r) { p.x = p.r; bounce(1, 0, WALL_BOUNCE); }
    if (p.x > WIDTH - p.r) { p.x = WIDTH - p.r; bounce(-1, 0, WALL_BOUNCE); }
    if (p.y >= p.r && p.y <= HEIGHT - p.r) return;

    const top = p.y < HEIGHT / 2;
    if (p.x > GOAL_LEFT && p.x < GOAL_RIGHT) {
        // In the mouth: nothing to hit but the corner of the wall on each side.
        for (const x of [GOAL_LEFT, GOAL_RIGHT]) puckVsDisc(x, top ? 0 : HEIGHT, 0, WALL_BOUNCE);
    } else {
        p.y = top ? p.r : HEIGHT - p.r;
        bounce(0, top ? 1 : -1, WALL_BOUNCE);
    }
}

/** Puck against something round that does not move. */
function puckVsDisc(x, y, r, e) {
    const dx = puck.x - x;
    const dy = puck.y - y;
    const dist = Math.hypot(dx, dy);
    const min = puck.r + r;
    if (dist >= min || dist === 0) return;
    puck.x = x + (dx / dist) * min;
    puck.y = y + (dy / dist) * min;
    bounce(dx / dist, dy / dist, e);
}

function collideMallet(m) {
    let dx = puck.x - m.x;
    let dy = puck.y - m.y;
    let dist = Math.hypot(dx, dy);
    const min = puck.r + m.r;
    if (dist >= min) return;
    if (dist === 0) { dx = 0; dy = m === player ? -1 : 1; dist = 1; }
    const nx = dx / dist;
    const ny = dy / dist;
    puck.x = m.x + nx * min;
    puck.y = m.y + ny * min;

    // Bounce in the mallet's frame of reference: a still mallet deflects the
    // puck, a swung one adds its own speed.
    const closing = (puck.vx - m.vx) * nx + (puck.vy - m.vy) * ny;
    if (closing < 0) {
        puck.vx -= (1 + MALLET_BOUNCE) * closing * nx;
        puck.vy -= (1 + MALLET_BOUNCE) * closing * ny;
        capPuckSpeed();
        if (closing < -120) burst(puck.x - nx * puck.r, puck.y - ny * puck.r, m === player ? YOU : THEM, 5);
    }

    // Squeezed against a wall it is the mallet that gives way, never the wall.
    puckVsWalls();
    dx = m.x - puck.x;
    dy = m.y - puck.y;
    dist = Math.hypot(dx, dy);
    if (dist < min - 0.01 && dist > 0) {
        m.x = puck.x + (dx / dist) * min;
        m.y = puck.y + (dy / dist) * min;
        confineMallet(m);
    }
}

/** A mallet stays on its own half, inside the walls and clear of the posts. */
function confineMallet(m) {
    const bottom = m === player;
    for (const p of posts) pushOut(m, p.x, p.y, p.r + m.r);
    if (serveTimer > 0) pushOut(m, WIDTH / 2, HEIGHT / 2, CIRCLE_R + m.r);
    m.x = clamp(m.x, m.r, WIDTH - m.r);
    m.y = bottom ? clamp(m.y, HEIGHT / 2 + m.r, HEIGHT - m.r) : clamp(m.y, m.r, HEIGHT / 2 - m.r);
    insideCorner(m);
}

function pushOut(m, x, y, min) {
    const dx = m.x - x;
    const dy = m.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist >= min || dist === 0) return;
    m.x = x + (dx / dist) * min;
    m.y = y + (dy / dist) * min;
}

function update(dt) {
    if (!(dt > 0)) return;
    const n = Math.max(1, Math.ceil(dt / STEP - 1e-9));
    const h = dt / n;

    // Your mallet's move is shared evenly between the steps, so that a slow
    // push is never felt by the puck as one fast jab.
    let mx = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * MALLET_SPEED * h;
    let my = ((keys.down ? 1 : 0) - (keys.up ? 1 : 0)) * MALLET_SPEED * h;
    if (mx && my) { mx *= Math.SQRT1_2; my *= Math.SQRT1_2; }
    if (pointer) {
        const dx = pointer.x - player.x;
        const dy = pointer.y - player.y;
        const dist = Math.hypot(dx, dy);
        const k = dist > POINTER_SPEED * dt ? POINTER_SPEED * dt / dist : 1;
        mx = dx * k / n;
        my = dy * k / n;
    }

    for (let i = 0; i < n; i++) {
        if (step(h, mx, my)) return;        // a goal: the rest of the frame is void
    }
}

/** One physics step. Returns true if it ended the point. */
function step(h, mx, my) {
    player.px = player.x; player.py = player.y;
    cpu.px = cpu.x; cpu.py = cpu.y;
    player.x += mx;
    player.y += my;
    confineMallet(player);
    moveCpu(h);
    confineMallet(cpu);
    for (const m of [player, cpu]) {
        m.vx = (m.x - m.px) / h;
        m.vy = (m.y - m.py) / h;
    }

    if (serveTimer > 0) {
        serveTimer -= h;
        if (serveTimer <= 0) releasePuck();
        return false;
    }

    const decay = Math.exp(-FRICTION * h);
    puck.vx *= decay;
    puck.vy *= decay;
    capPuckSpeed();
    puck.x += puck.vx * h;
    puck.y += puck.vy * h;

    puckVsWalls();
    for (const p of posts) puckVsDisc(p.x, p.y, p.r, 1);
    collideMallet(player);
    collideMallet(cpu);

    if (puck.y + puck.r < 0) { handleGoal('player'); return true; }
    if (puck.y - puck.r > HEIGHT) { handleGoal('cpu'); return true; }
    return watchClock(h);
}

/** The seven-second rule: a side that sits on the puck gives it up. */
function watchClock(h) {
    const side = puck.y > HEIGHT / 2 ? 'player' : 'cpu';
    if (side !== holdSide) { holdSide = side; holdTime = 0; }
    holdTime += h;
    if (holdTime < HOLD_LIMIT) return false;
    toast(`${HOLD_LIMIT} seconds! ${side === 'player' ? table.name : 'You'} to play`);
    servePuck(side === 'player');
    return true;
}

// ---------------------------------------------------------------------------
// The computer. It looks at the puck every `react` seconds and settles on a
// place to go, and how fast; between looks it only carries the plan out. A
// slow, careless rival therefore swings at where the puck used to be.
// ---------------------------------------------------------------------------
function moveCpu(h) {
    if (!plan || (plan.t -= h) <= 0) {
        plan = think();
        plan.t = table.react * (0.8 + 0.4 * rand());
    }
    const dx = plan.x - cpu.x;
    const dy = plan.y - cpu.y;
    const dist = Math.hypot(dx, dy);
    // It eases into place, but swings flat out.
    const speed = plan.speed === table.strike ? plan.speed : Math.min(plan.speed, 40 + dist * 9);
    const reach = speed * h;
    if (dist <= reach) {
        cpu.x = plan.x;
        cpu.y = plan.y;
        if (plan.then) plan = Object.assign(plan.then, { t: plan.t + 0.15 });
    } else {
        cpu.x += (dx / dist) * reach;
        cpu.y += (dy / dist) * reach;
    }
}

/** Where a puck travelling to height y will be, folding in the side walls. */
function foldX(x) {
    const lo = PUCK_R;
    const span = WIDTH - 2 * PUCK_R;
    let u = (x - lo) % (2 * span);
    if (u < 0) u += 2 * span;
    return lo + (u > span ? 2 * span - u : u);
}

const slip = () => (rand() + rand() - 1) * table.miss;

// It misjudges each shot once, when the puck turns, and lives with it. A fresh
// mistake at every look would have the mallet twitching along the goal line.
let misread = 0;
let misreadWay = 0;

function think() {
    const guardX = (x) => clamp(x, GOAL_LEFT - 10, GOAL_RIGHT + 10);
    const speed = Math.hypot(puck.vx, puck.vy);
    const min = puck.r + cpu.r;
    if (Math.sign(puck.vy) !== misreadWay) {
        misreadWay = Math.sign(puck.vy);
        misread = slip();
    }

    // Waiting for a serve, or for you: stand between the puck and the goal.
    if (serveTimer > 0) return { x: WIDTH / 2, y: table.home, speed: table.speed };
    if (puck.y > HEIGHT / 2 + 10) {
        let x = WIDTH / 2 + (puck.x - WIDTH / 2) * 0.4;
        if (puck.vy < -80) x = foldX(puck.x + puck.vx * (puck.y - table.home) / -puck.vy);
        return { x: guardX(x + misread), y: table.home, speed: table.speed };
    }
    // Coming in too fast to swing at: get in the way.
    if (puck.vy < 0 && speed > table.nerve && puck.y > cpu.y) {
        const x = foldX(puck.x + puck.vx * (puck.y - cpu.y) / -puck.vy);
        return { x: guardX(x + misread), y: Math.min(cpu.y, table.home), speed: table.speed };
    }

    // Where it will be by the time the mallet arrives, roughly.
    const lead = Math.min(0.35, Math.hypot(puck.x - cpu.x, puck.y - cpu.y) / table.speed * 0.6);
    const px = foldX(puck.x + puck.vx * lead);
    const py = clamp(puck.y + puck.vy * lead, PUCK_R, HEIGHT / 2);

    // Level with the mallet or behind it. Never swipe at it from in front,
    // which is an own goal: step sideways past it on the side nearer the goal,
    // drop back level, then knock it outward to the side wall.
    if (py < cpu.y + 14) {
        const side = px < WIDTH / 2 ? 1 : -1;       // the goal side of the puck
        const gap = (cpu.x - px) * side;
        const y = Math.max(cpu.r, py - 12);
        if (gap < min) return { x: px + side * (min + 10), y: Math.max(cpu.y, py + 14), speed: table.speed };
        if (cpu.y - y > 8) return { x: px + side * (min + 8), y, speed: table.speed };
        return { x: px - side * 30, y: y + 4, speed: table.strike };
    }

    // In front: line up behind it and swing through, at the goal or a cushion.
    let aimX = WIDTH / 2 + (rand() - 0.5) * (table.goal - 2 * PUCK_R) + slip();
    if (rand() < table.bank) aimX = rand() < 0.5 ? 2 * PUCK_R - aimX : 2 * (WIDTH - PUCK_R) - aimX;
    const ax = aimX - px;
    const ay = HEIGHT - py;
    const al = Math.hypot(ax, ay);
    const swing = { x: px + (ax / al) * 26 + slip() * 0.4, y: py + (ay / al) * 26, speed: table.strike };
    const back = { x: px - (ax / al) * (min + 14), y: Math.max(cpu.r, py - (ay / al) * (min + 14)), speed: table.speed, then: swing };
    // Already lined up, so swing at once.
    const off = Math.abs((cpu.x - px) * (ay / al) - (cpu.y - py) * (ax / al));
    return off < 14 ? swing : back;
}

// ---------------------------------------------------------------------------
// Fitting the screen. The drawing covers the table and a RIM all round it. In
// a wide, short window it is turned a quarter: your end is then on the left.
// ---------------------------------------------------------------------------
const RIM = 24;
const VIEW_W = WIDTH + 2 * RIM;
const VIEW_H = HEIGHT + 2 * RIM;
const MAX_VIEW = 1.5;               // CSS pixels per table unit, at most
const SIDEWAYS = window.matchMedia('(max-height: 500px) and (min-aspect-ratio: 13/10)');
let sideways = false;
let viewScale = 1;
let dpr = 1;

/** Table coordinates to CSS pixels on the board, and back. */
function toScreen(x, y) {
    return sideways
        ? [(HEIGHT - y + RIM) * viewScale, (x + RIM) * viewScale]
        : [(x + RIM) * viewScale, (y + RIM) * viewScale];
}
function toTable(sx, sy) {
    const u = sx / viewScale - RIM;
    const v = sy / viewScale - RIM;
    return sideways ? [v, HEIGHT - u] : [u, v];
}

function fitTable() {
    sideways = SIDEWAYS.matches;
    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const gap = num(getComputedStyle(gameEl).rowGap);
    const vw = sideways ? VIEW_H : VIEW_W;
    const vh = sideways ? VIEW_W : VIEW_H;
    let roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    if (sideways) roomW -= hudEl.offsetWidth + num(getComputedStyle(gameEl).columnGap);

    // The heading and help wrap to the table's width, so their height depends
    // on the answer: settle in a few passes, only ever shrinking.
    let k = Math.min(MAX_VIEW, roomW / vw);
    for (let pass = 0; pass < 4; pass++) {
        let above = 0;
        if (!sideways) {
            boardWrap.style.width = Math.floor(vw * k) + 'px';
            for (const el of [hudEl, helpEl]) if (el.offsetHeight) above += el.offsetHeight + gap;
        }
        k = Math.max(0.2, Math.min(k, (roomH - above) / vh));
    }
    const w = Math.floor(vw * k);
    const h = Math.floor(vh * k);
    viewScale = Math.min(w / vw, h / vh);
    boardWrap.style.width = w + 'px';
    boardWrap.style.height = h + 'px';
    boardWrap.style.setProperty('--short', Math.min(w, h) + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    backdropKey = '';
}

// The touch layer and a phone's address bar change the room without a resize
// event, so compare a cheap key each frame.
let fitKey = '';
function maybeFit() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, helpEl.textContent.length].join();
    if (key === fitKey) return;
    fitKey = key;
    fitTable();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const YOU = '#ff8a9b';
const THEM = '#7dd3fc';
const trail = [];
const sparks = [];
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const backdrop = document.createElement('canvas');
let backdropKey = '';

function burst(x, y, color, n) {
    if (calm.matches || sparks.length > 80) return;
    for (let i = 0; i < n; i++) {
        // Not rand(): the picture must not change the play.
        const a = Math.random() * Math.PI * 2;
        const v = 40 + Math.random() * 200;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.45, color });
    }
}

function animate(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
    }
    if (state !== 'running' || calm.matches) return;
    trail.push([puck.x, puck.y]);
    if (trail.length > 10) trail.shift();
}

/** Makes a context draw in table coordinates. */
function useTableSpace(c) {
    const k = viewScale * dpr;
    if (sideways) c.setTransform(0, k, -k, 0, (HEIGHT + RIM) * k, RIM * k);
    else c.setTransform(k, 0, 0, k, RIM * k, RIM * k);
}

function disc(c, x, y, r, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
}

// Everything that stays still, drawn once for each table and size.
function drawBackdrop() {
    const key = [table.name, canvas.width, canvas.height, sideways].join();
    if (key === backdropKey) return;
    backdropKey = key;
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const c = backdrop.getContext('2d');
    const hsl = (s, l) => `hsl(${table.hue} ${s}% ${l}%)`;
    useTableSpace(c);

    // Frame, bed, and the gaps in the frame that are the goals.
    c.fillStyle = hsl(32, 30);
    c.beginPath();
    c.roundRect(-RIM, -RIM, VIEW_W, VIEW_H, TABLE_CORNER * 0.7);
    c.fill();
    c.fillStyle = hsl(38, 13);
    c.beginPath();
    c.roundRect(0, 0, WIDTH, HEIGHT, TABLE_CORNER);
    c.fill();
    c.fillStyle = '#05070d';
    c.fillRect(GOAL_LEFT, -RIM, table.goal, RIM);
    c.fillRect(GOAL_LEFT, HEIGHT, table.goal, RIM);

    c.fillStyle = hsl(35, 18);
    for (let y = 20; y < HEIGHT; y += 22) {
        for (let x = 21; x < WIDTH; x += 22) {
            if (Math.min(x, WIDTH - x) + Math.min(y, HEIGHT - y) < 40) continue;
            c.beginPath();
            c.arc(x, y, 1.6, 0, Math.PI * 2);
            c.fill();
        }
    }

    c.strokeStyle = hsl(50, 38);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, HEIGHT / 2);
    c.lineTo(WIDTH, HEIGHT / 2);
    c.moveTo(WIDTH / 2 + CIRCLE_R, HEIGHT / 2);
    c.arc(WIDTH / 2, HEIGHT / 2, CIRCLE_R, 0, Math.PI * 2);
    c.stroke();
    // Goal creases and goal lines in each side's colour.
    for (const [y, color, from] of [[0, THEM, 0], [HEIGHT, YOU, Math.PI]]) {
        c.strokeStyle = hsl(50, 38);
        c.lineWidth = 3;
        c.beginPath();
        c.arc(WIDTH / 2, y, table.goal / 2, from, from + Math.PI);
        c.stroke();
        c.strokeStyle = color;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(GOAL_LEFT, y);
        c.lineTo(GOAL_RIGHT, y);
        c.stroke();
    }
    c.strokeStyle = hsl(60, 62);
    c.lineWidth = 3;
    c.beginPath();                          // the wall, with a gap for each goal
    c.moveTo(GOAL_RIGHT, 0);
    c.arcTo(WIDTH, 0, WIDTH, HEIGHT, TABLE_CORNER);
    c.arcTo(WIDTH, HEIGHT, 0, HEIGHT, TABLE_CORNER);
    c.lineTo(GOAL_RIGHT, HEIGHT);
    c.moveTo(GOAL_LEFT, HEIGHT);
    c.arcTo(0, HEIGHT, 0, 0, TABLE_CORNER);
    c.arcTo(0, 0, WIDTH, 0, TABLE_CORNER);
    c.lineTo(GOAL_LEFT, 0);
    c.stroke();

    for (const p of posts) {
        disc(c, p.x, p.y, p.r, hsl(60, 62));
        disc(c, p.x, p.y, p.r * 0.55, hsl(45, 30));
    }
}

function draw() {
    drawBackdrop();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(backdrop, 0, 0);
    useTableSpace(ctx);

    trail.forEach(([x, y], i) => {
        ctx.globalAlpha = 0.03 * i;
        disc(ctx, x, y, puck.r * (0.4 + 0.06 * i), '#fff');
    });
    ctx.globalAlpha = 1;

    // The puck slides under the lip of the frame as it goes in.
    disc(ctx, puck.x, puck.y, puck.r, '#f4f7fa');
    disc(ctx, puck.x, puck.y, puck.r * 0.62, '#c3ccd6');

    // A ring round the puck runs down: the serve, or the seven-second rule.
    const left = serveTimer > 0 ? serveTimer / SERVE_DELAY : holdTime > HOLD_LIMIT - 3 ? (HOLD_LIMIT - holdTime) / 3 : 0;
    if (left > 0 && state !== 'idle') {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(puck.x, puck.y, puck.r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, left));
        ctx.stroke();
    }

    drawMallet(cpu, THEM);
    drawMallet(player, YOU);

    for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life / 0.45);
        disc(ctx, s.x, s.y, 2.5, s.color);
    }
    ctx.globalAlpha = 1;
}

function drawMallet(m, color) {
    disc(ctx, m.x, m.y, m.r, color);
    disc(ctx, m.x, m.y, m.r * 0.82, 'rgba(0, 0, 0, 0.22)');
    disc(ctx, m.x, m.y, m.r * 0.5, 'rgba(0, 0, 0, 0.35)');
    disc(ctx, m.x, m.y, m.r * 0.4, color);
}

// ---------------------------------------------------------------------------
// Game loop
// ---------------------------------------------------------------------------
let lastTime = null;
function loop(t) {
    const dt = lastTime === null ? 0 : Math.min((t - lastTime) / 1000, 0.05);
    lastTime = t;
    maybeFit();
    if (state === 'running') update(dt);
    animate(dt);
    draw();
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input: keyboard
// ---------------------------------------------------------------------------
const HELD = {
    ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
    ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
};
// On a table laid on its side, "up" on the screen is "left" on the table.
const TURNED = { up: 'left', right: 'up', down: 'right', left: 'down' };

// Letters in lower case: pressing "a" and letting go of "A" is the same key.
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
const heldDir = (k) => (sideways ? TURNED[HELD[k]] : HELD[k]);

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = keyName(e);

    if (k === 'p' || k === 'Escape') {
        if (e.repeat) return;
        if (state === 'running') pauseGame();
        else resumeGame();
        return;
    }
    if (state === 'running') {
        if (!(k in HELD)) return;
        pointer = null;                     // the keys take over from the mouse
        keys[heldDir(k)] = true;
        e.preventDefault();
        return;
    }
    if (k === ' ' || k === 'Enter') {
        if (e.target.tagName === 'BUTTON') return;      // it presses itself
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'paused') resumeGame();
        else if (state === 'idle' || performance.now() - overAt > RESULT_GRACE_MS) startGame();
        return;
    }
    if (state !== 'paused' && !e.repeat && (HELD[k] === 'left' || HELD[k] === 'right')) {
        chooseTable(chosen + (HELD[k] === 'left' ? -1 : 1));
        e.preventDefault();
    }
});

document.addEventListener('keyup', (e) => {
    const k = keyName(e);
    if (k in HELD) keys[heldDir(k)] = false;
});

// ---------------------------------------------------------------------------
// Input: mouse and touch. The mouse places the mallet under the cursor. A
// finger would hide it there, so a finger moves it by as much as it slides,
// from wherever it is put down.
// ---------------------------------------------------------------------------
let finger = null;                          // { id, x, y } of the finger in charge

function limitPointer() {
    pointer.x = clamp(pointer.x, MALLET_R, WIDTH - MALLET_R);
    pointer.y = clamp(pointer.y, HEIGHT / 2 + MALLET_R, HEIGHT - MALLET_R);
}

window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || finger || state !== 'running' || e.target.closest('button')) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    pointer = { x: player.x, y: player.y };
});

window.addEventListener('pointermove', (e) => {
    if (state !== 'running') return;
    if (e.pointerType === 'mouse') {
        const rect = boardWrap.getBoundingClientRect();
        const [x, y] = toTable(e.clientX - rect.left, e.clientY - rect.top);
        pointer = { x, y };
        limitPointer();
        return;
    }
    if (!finger || finger.id !== e.pointerId) return;
    const dx = (e.clientX - finger.x) / viewScale;
    const dy = (e.clientY - finger.y) / viewScale;
    finger.x = e.clientX;
    finger.y = e.clientY;
    if (!pointer) pointer = { x: player.x, y: player.y };
    pointer.x += sideways ? dy : dx;
    pointer.y += sideways ? -dx : dy;
    limitPointer();
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
        if (finger && finger.id === e.pointerId) finger = null;
    });
}

// The keyup or pointerup never arrives if focus is lost first.
window.addEventListener('blur', releaseControls);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

btnStart.addEventListener('click', () => {
    btnStart.blur();
    if (state === 'paused') resumeGame();
    else startGame();
});
btnPause.addEventListener('click', () => {
    btnPause.blur();
    if (state === 'running') pauseGame();
    else resumeGame();
});
for (const [btn, by] of [[btnPrev, -1], [btnNext, 1]]) {
    btn.addEventListener('click', (e) => {
        chooseTable(chosen + by);
        if (e.detail > 0) btn.blur();       // clicked, not pressed: Space starts the match again
    });
}

// ---------------------------------------------------------------------------
// Init — a still, centred table behind the start screen.
// ---------------------------------------------------------------------------
wins = loadInt('airhockey-wins', 1e9);
unlocked = loadInt('airhockey-unlocked', TABLES.length - 1);
stars = loadStars();
winsEl.textContent = wins;
playerScore = 0;
cpuScore = 0;
player = { r: MALLET_R };
cpu = { r: MALLET_R };
puck = { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0, r: PUCK_R };
state = 'idle';
releaseControls();
resetMallets();
chooseTable(unlocked);
showOverlay('Air Hockey', '', `Move your mallet with the mouse or the arrow keys. First to ${WIN_SCORE} wins.`, 'Start Game');
requestAnimationFrame(loop);
