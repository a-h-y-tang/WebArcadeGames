// Clusters of Eshcol: the state of play and its rules. Nothing here touches the
// page except by calling updateHud() and showScreen(), which live in ui.js.

// ---------------------------------------------------------------------------
// Settings. Lengths are in board units: the board is always W by H of them,
// whatever size it is drawn.
// ---------------------------------------------------------------------------

const R = 20;                   // radius of a fruit
const D = 2 * R;
const COLS = 10;                // fruits in an even row; odd rows hold one fewer
const ROW_H = R * Math.sqrt(3); // rows nest into each other
const ROWS = 14;
const W = COLS * D;
const H = 520;

const SHOOTER_X = W / 2;
const SHOOTER_Y = H - 40;
const DEATH_Y = SHOOTER_Y - 60; // a fruit whose centre is below this line costs a try

const MIN_ANGLE = -Math.PI + 0.22; // straight up is -PI / 2
const MAX_ANGLE = -0.22;
const NUDGE = 0.02;             // one press of an arrow
const SWEEP = 1.3;              // an arrow held, radians a second
const SWEEP_AFTER = 0.18;       // seconds

const STEP = 1 / 120;           // seconds in one step of a fruit in flight
const SPEED = 8;                // units a step
const TOUCH = D * 0.9;          // a little less than D, so gaps can be threaded

const KINDS = ['pomegranate', 'olive', 'honey', 'grapes', 'fig', 'barley'];
const LEAF = 'leaf';

const PICK_POINTS = 10;
const FALL_POINTS = 20;
const CLEAR_POINTS = 100;
const TOSS_POINTS = 20;         // for each toss under par

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;     // places

let random = Math.random;       // the tests put their own here

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle'; // idle | ready | firing | paused | spilled | cleared | lost | won
let place = 1;      // counted from 1
let grid = [];      // grid[row][column]: a kind of fruit, LEAF or null
let sag = 0;        // rows the branch has come down
let misses = 0;     // tosses that picked nothing since it last sagged
let tosses = 0;
let score = 0;
let scoreAtStart = 0; // when this place was begun
let tossBonus = 0;    // what the last place cleared paid for its tosses
let lives = START_LIVES;
let shooter = { angle: -Math.PI / 2, color: KINDS[0], nextColor: KINDS[0] };
let movingBubble = null; // { x, y, vx, vy, color }
let falling = [];        // fruit on its way down, for draw.js: { x, y, vx, vy, color, age }
let turning = 0;         // -1, 0 or 1 while an arrow key is held
let turnTime = 0;
let flightTime = 0;

let reached = loadReached();
let best = loadBest();

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const here = () => PLACES[place - 1];

// ---------------------------------------------------------------------------
// The lattice
// ---------------------------------------------------------------------------

const colsInRow = (r) => (r % 2 ? COLS - 1 : COLS);
const branchY = () => R + sag * ROW_H; // the centres of row 0

function gridToPixel(r, c) {
    return { x: c * D + (r % 2 ? D : R), y: branchY() + r * ROW_H };
}

function pixelToGrid(x, y) {
    const r = clamp(Math.round((y - branchY()) / ROW_H), 0, ROWS - 1);
    const c = clamp(Math.round((x - (r % 2 ? D : R)) / D), 0, colsInRow(r) - 1);
    return { r, c };
}

function neighbors(r, c) {
    const side = r % 2 ? 1 : -1; // odd rows sit half a fruit to the right
    return [[r, c - 1], [r, c + 1], [r - 1, c], [r - 1, c + side], [r + 1, c], [r + 1, c + side]]
        .filter(([a, b]) => a >= 0 && a < ROWS && b >= 0 && b < colsInRow(a));
}

/** Every filled cell, as [row, column, kind]. */
function filledCells() {
    return grid.flatMap((row, r) => row.map((kind, c) => [r, c, kind])).filter(([, , kind]) => kind !== null);
}

/** Every cell that can be walked to from these, stepping only where ok(kind). */
function reach(from, ok) {
    const seen = new Set(from.map(([r, c]) => r * COLS + c));
    const found = [...from];
    for (const [r, c] of found) { // grows as it goes
        for (const [a, b] of neighbors(r, c)) {
            const id = a * COLS + b;
            if (seen.has(id) || !ok(grid[a][b])) continue;
            seen.add(id);
            found.push([a, b]);
        }
    }
    return found;
}

/** The fruit of one kind joined to (r, c), which must already hold it. */
const getCluster = (r, c, kind) => reach([[r, c]], (k) => k === kind);

/** Everything no longer joined to the branch. */
function getFloating() {
    const top = grid[0].map((_, c) => [0, c]).filter(([, c]) => grid[0][c] !== null);
    const held = new Set(reach(top, (k) => k !== null).map(([r, c]) => r * COLS + c));
    return filledCells().filter(([r, c]) => !held.has(r * COLS + c)).map(([r, c]) => [r, c]);
}

const isPastLine = () => filledCells().some(([r, c]) => gridToPixel(r, c).y > DEATH_Y);

// ---------------------------------------------------------------------------
// Fruit in hand
// ---------------------------------------------------------------------------

/** A kind still on the vine, so that every fruit tossed can be of use. */
function pickFruit() {
    const kinds = kindsLeft();
    return kinds.length ? kinds[Math.floor(random() * kinds.length)] : KINDS[0];
}

const kindsLeft = () => [...new Set(filledCells().map(([, , kind]) => kind))].filter((k) => k !== LEAF);

/** The last of a kind may have come down since it was drawn from the basket. */
function changeUselessFruit() {
    const kinds = kindsLeft();
    if (!kinds.includes(shooter.color)) shooter.color = pickFruit();
    if (!kinds.includes(shooter.nextColor)) shooter.nextColor = pickFruit();
}

function swapFruit() {
    if (state !== 'ready' && state !== 'firing') return;
    [shooter.color, shooter.nextColor] = [shooter.nextColor, shooter.color];
}

function aim(angle) {
    shooter.angle = clamp(angle, MIN_ANGLE, MAX_ANGLE);
}

// ---------------------------------------------------------------------------
// Tossing
// ---------------------------------------------------------------------------

const newBall = (angle) => ({
    x: SHOOTER_X, y: SHOOTER_Y, vx: Math.cos(angle) * SPEED, vy: Math.sin(angle) * SPEED,
});

/** Moves a ball one step. True once it touches the branch or something hanging. */
function advance(ball) {
    ball.x += ball.vx;
    ball.y += ball.vy;
    if (ball.x < R || ball.x > W - R) {
        ball.x = clamp(ball.x, R, W - R);
        ball.vx = -ball.vx;
    }
    if (ball.y <= branchY()) return true;
    const near = pixelToGrid(ball.x, ball.y).r;
    for (let r = Math.max(0, near - 2); r <= Math.min(ROWS - 1, near + 2); r++) {
        for (let c = 0; c < colsInRow(r); c++) {
            if (grid[r][c] === null) continue;
            const p = gridToPixel(r, c);
            if ((p.x - ball.x) ** 2 + (p.y - ball.y) ** 2 < TOUCH ** 2) return true;
        }
    }
    return false;
}

/** The nearest empty cell that something holds up, or null on a full board. */
function landingCell(x, y) {
    let found = null;
    let least = Infinity;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < colsInRow(r); c++) {
            const p = gridToPixel(r, c);
            const far = (p.x - x) ** 2 + (p.y - y) ** 2;
            if (far >= least || grid[r][c] !== null) continue;
            if (r > 0 && !neighbors(r, c).some(([a, b]) => grid[a][b] !== null)) continue;
            least = far;
            found = { r, c };
        }
    }
    return found;
}

/** Where a fruit tossed at this angle would go: its path, and the cell it takes. */
function traceShot(angle) {
    const ball = newBall(angle);
    const points = [{ x: ball.x, y: ball.y }];
    // It always rises, so it always lands; the count is only a backstop.
    for (let i = 0; i < 5000; i++) {
        const landed = advance(ball);
        points.push({ x: ball.x, y: ball.y });
        if (landed) break;
    }
    return { points, cell: landingCell(ball.x, ball.y) };
}

function fire() {
    if (state !== 'ready') return;
    movingBubble = { ...newBall(shooter.angle), color: shooter.color };
    shooter.color = shooter.nextColor;
    shooter.nextColor = pickFruit();
    flightTime = 0;
    state = 'firing';
}

function stepMovingBubble() {
    if (!movingBubble || !advance(movingBubble)) return;
    const { x, y, color } = movingBubble;
    const cell = landingCell(x, y);
    movingBubble = null;
    state = 'ready';
    tosses++;
    if (cell) landBubble(cell.r, cell.c, color);
}

// ---------------------------------------------------------------------------
// Picking
// ---------------------------------------------------------------------------

/** Takes fruit off the vine and lets it fall. */
function takeDown(cells) {
    for (const [r, c] of cells) {
        falling.push({ ...gridToPixel(r, c), vx: (random() - 0.5) * 120, vy: -60 - random() * 120, color: grid[r][c], age: 0 });
        grid[r][c] = null;
    }
    return cells.length;
}

/** A fruit comes to rest: picks what matches, drops what hung from it, and settles what follows. */
function landBubble(r, c, kind) {
    grid[r][c] = kind;
    const group = getCluster(r, c, kind);
    const popped = group.length >= 3 ? takeDown(group) : 0;
    const dropped = popped ? takeDown(getFloating()) : 0;
    score += popped * PICK_POINTS + dropped * FALL_POINTS;

    if (!popped && ++misses >= here().sagEvery) {
        misses = 0;
        sag++;
    }
    if (!filledCells().length) {
        clearPlace();
    } else {
        changeUselessFruit();
        if (isPastLine()) loseTry();
    }
    updateHud();
    return { popped, dropped };
}

// ---------------------------------------------------------------------------
// Places and tries
// ---------------------------------------------------------------------------

/** Hangs the vine of place n (from 1), dealing its letters to the fruits afresh. */
function loadPlace(n) {
    place = n;
    const deal = [...KINDS];
    for (let i = deal.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deal[i], deal[j]] = [deal[j], deal[i]];
    }
    const kindOf = (ch) => (ch === '#' ? LEAF : deal['abcdef'.indexOf(ch)] || null);
    grid = Array.from({ length: ROWS }, (_, r) => {
        const row = here().vine[r] || '';
        return Array.from({ length: colsInRow(r) }, (__, c) => kindOf(row[c]));
    });
    sag = 0;
    misses = 0;
    tosses = 0;
    scoreAtStart = score;
    movingBubble = null;
    falling = [];
    shooter = { angle: -Math.PI / 2, color: pickFruit(), nextColor: pickFruit() };
}

function play(n) {
    loadPlace(n);
    state = 'ready';
    hideOverlay();
    updateHud();
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    play(n);
}

function nextPlace() {
    if (state === 'cleared') play(place + 1);
}

/** The same place again after a lost try, with the score it was entered with. */
function retryPlace() {
    if (state !== 'spilled') return;
    score = scoreAtStart;
    play(place);
}

function clearPlace() {
    tossBonus = Math.max(0, here().par - tosses) * TOSS_POINTS;
    score += CLEAR_POINTS + tossBonus;
    keepBest();
    if (place === PLACES.length) {
        endGame(true);
        return;
    }
    if (place % EXTRA_LIFE_EVERY === 0) lives = Math.min(MAX_LIVES, lives + 1);
    reached = Math.max(reached, place + 1);
    store.set(REACHED_KEY, reached);
    state = 'cleared';
    showScreen('cleared');
}

function loseTry() {
    lives--;
    if (lives <= 0) {
        endGame();
        return;
    }
    state = 'spilled';
    showScreen('spilled');
}

function endGame(finished = false) {
    state = finished ? 'won' : 'lost';
    movingBubble = null;
    keepBest();
    showScreen(state);
    updateHud();
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function pauseGame() {
    if (state !== 'ready' && state !== 'firing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = movingBubble ? 'firing' : 'ready';
    hideOverlay();
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

const GRAVITY = 900;

function step(dt) {
    if (state === 'paused') return;
    for (const f of falling) {
        f.age += dt;
        f.vy += GRAVITY * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
    }
    falling = falling.filter((f) => f.y < H + D);

    if (state !== 'ready' && state !== 'firing') return;
    if (turning) {
        turnTime += dt;
        if (turnTime > SWEEP_AFTER) aim(shooter.angle + turning * SWEEP * dt);
    }
    if (state !== 'firing') return;
    flightTime += dt;
    while (state === 'firing' && flightTime >= STEP) {
        flightTime -= STEP;
        stepMovingBubble();
    }
}

loadPlace(reached);
