// Lost Sheep — a shepherd gathers the lambs of twelve pastures (Luke 15:3-7).
//
// The code keeps the classic genre's internal names so the logic stays easy to
// follow: `snake` is the shepherd and the flock behind him (index 0 is the
// shepherd) and `food` is the next lost lamb.

const COLS = 20;
const ROWS = 20;
const CELL = 25; // pixels per grid cell

// Scoring
const LAMB_POINTS = 10;      // every lamb brought into the flock
const PASTURE_BONUS = 25;    // times the pasture number, when its quota is met
const LIVES = 3;             // searches the shepherd may make

// The twelve pastures. Each one names a place or a moment from the shepherd
// passages of Scripture, and sets how many lambs must be gathered, how fast the
// flock walks (milliseconds per step) and where the stone walls lie. A wall is
// a rectangle of grid cells: [x, y, width, height].
const PASTURES = [
    {
        name: 'Green Pastures', ref: 'Psalm 23:2', quota: 5, tickMs: 150,
        walls: [],
    },
    {
        name: 'Still Waters', ref: 'Psalm 23:2', quota: 6, tickMs: 146,
        walls: [[2, 15, 6, 1], [12, 4, 6, 1]],
    },
    {
        name: 'Paths of Righteousness', ref: 'Psalm 23:3', quota: 7, tickMs: 142,
        walls: [[6, 2, 1, 6], [13, 12, 1, 6]],
    },
    {
        name: 'The Sheepfold', ref: 'John 10:1', quota: 8, tickMs: 138,
        walls: [[5, 5, 10, 1], [5, 14, 10, 1]],
    },
    {
        name: 'The Open Gate', ref: 'John 10:9', quota: 9, tickMs: 134,
        walls: [[9, 0, 1, 8], [9, 12, 1, 8]],
    },
    {
        name: 'Rocky Ground', ref: 'Matthew 13:5', quota: 10, tickMs: 130,
        walls: [[3, 3, 2, 2], [15, 3, 2, 2], [3, 15, 2, 2], [15, 15, 2, 2], [9, 8, 2, 2]],
    },
    {
        name: 'The Hundredth Lamb', ref: 'Luke 15:4', quota: 11, tickMs: 126,
        walls: [[4, 4, 12, 1], [4, 5, 1, 11], [4, 15, 12, 1]],
    },
    {
        name: 'Thickets of Thorn', ref: 'Luke 8:7', quota: 12, tickMs: 122,
        walls: [[2, 6, 5, 1], [13, 6, 5, 1], [2, 13, 5, 1], [13, 13, 5, 1]],
    },
    {
        name: 'Valley of the Shadow', ref: 'Psalm 23:4', quota: 13, tickMs: 116,
        walls: [[7, 0, 1, 8], [12, 0, 1, 8], [7, 12, 1, 8], [12, 12, 1, 8]],
    },
    {
        name: 'Mountains of Israel', ref: 'Ezekiel 34:14', quota: 14, tickMs: 110,
        walls: [[1, 4, 5, 1], [6, 4, 1, 4], [14, 4, 5, 1], [13, 4, 1, 4],
                [1, 15, 5, 1], [14, 15, 5, 1], [9, 14, 2, 2]],
    },
    {
        name: "The Shepherd's Search", ref: 'Ezekiel 34:12', quota: 15, tickMs: 100,
        walls: [[4, 3, 1, 6], [4, 12, 1, 6], [15, 3, 1, 6], [15, 12, 1, 6],
                [7, 7, 6, 1], [7, 13, 6, 1]],
    },
    {
        name: 'Rejoice With Me', ref: 'Luke 15:6', quota: 16, tickMs: 90,
        walls: [[2, 2, 6, 1], [12, 2, 6, 1], [2, 17, 6, 1], [12, 17, 6, 1],
                [2, 7, 1, 6], [17, 7, 1, 6], [8, 6, 4, 1], [8, 14, 4, 1]],
    },
];

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const gatheredEl = document.getElementById('gathered');
const pastureNameEl = document.getElementById('pasture-name');
const pastureCountEl = document.getElementById('pasture-count');
const pastureRefEl = document.getElementById('pasture-ref');
const furthestEl = document.getElementById('furthest');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// Directions as unit vectors
const DIR = {
    ArrowUp:    { x: 0, y: -1 },
    ArrowDown:  { x: 0, y:  1 },
    ArrowLeft:  { x: -1, y: 0 },
    ArrowRight: { x:  1, y: 0 },
    w: { x: 0, y: -1 },
    s: { x: 0, y:  1 },
    a: { x: -1, y: 0 },
    d: { x:  1, y: 0 },
};

const OPPOSITE = {
    ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp',
    ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft',
    w: 's', s: 'w', a: 'd', d: 'a',
};

// Colors: a green pasture, a shepherd leading his flock, and a lost lamb
const CLR = {
    bg:        '#1f3d24',
    grid:      '#26482b',
    snakeHead: '#a16207',   // the shepherd's cloak
    snakeBody: '#f8fafc',   // the flock's wool
    food:      '#fef9c3',   // the lost lamb
    foodGlow:  '#fde68a99',
    face:      '#1f2937',
    skin:      '#fcd9b6',
    staff:     '#78350f',
    wall:      '#6b7280',   // dry stone wall
    wallTop:   '#9ca3af',
    wallShade: '#4b5563',
};

// Where the shepherd and his first two sheep stand at the start of a pasture.
// Row 10, columns 8-15 are kept clear of walls in every pasture so this is
// always a safe place to set out from.
const START = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];

// --- State ---
let snake, dir, pendingDir, food, score, best, state, lastTime, animId;
let pasture, gathered, lives, walls, scoreAtPastureStart, furthest;

/** Expands wall rectangles ([x, y, w, h]) into a flat list of grid cells. */
function wallCells(rects) {
    const cells = [];
    for (const [x, y, w, h] of rects) {
        for (let dy = 0; dy < h; dy++) {
            for (let dx = 0; dx < w; dx++) {
                cells.push({ x: x + dx, y: y + dy });
            }
        }
    }
    return cells;
}

function config() {
    return PASTURES[pasture - 1];
}

function isWall(x, y) {
    return walls.some(w => w.x === x && w.y === y);
}

function speedMs() {
    // Each pasture has its own pace, and the flock quickens as lambs join it.
    const base = config().tickMs;
    return Math.max(60, base - 40, base - gathered * 4);
}

/**
 * Every cell the shepherd can walk to from his head without climbing a wall.
 * The flock is not counted: it moves on as he does.
 */
function reachableCells() {
    const seen = new Set();
    const key = (c) => c.y * COLS + c.x;
    const queue = [snake[0]];
    seen.add(key(snake[0]));
    while (queue.length) {
        const c = queue.shift();
        for (const d of [DIR.ArrowUp, DIR.ArrowDown, DIR.ArrowLeft, DIR.ArrowRight]) {
            const n = { x: c.x + d.x, y: c.y + d.y };
            if (n.x < 0 || n.x >= COLS || n.y < 0 || n.y >= ROWS) continue;
            if (isWall(n.x, n.y) || seen.has(key(n))) continue;
            seen.add(key(n));
            queue.push(n);
        }
    }
    return seen;
}

/**
 * A free cell for the next lost lamb: never inside a wall, never under the
 * flock, and never walled off from the shepherd.
 */
function randomCell() {
    const canReach = reachableCells();
    const open = [];
    const free = [];
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (isWall(x, y)) continue;
            if (snake.some(s => s.x === x && s.y === y)) continue;
            open.push({ x, y });
            if (canReach.has(y * COLS + x)) free.push({ x, y });
        }
    }
    const pool = free.length ? free : open;
    return pool[Math.floor(Math.random() * pool.length)];
}

// --- Pastures ---

/** Loads a pasture and sets the flock down at its gate, ready to walk. */
function setPasture(n) {
    pasture = Math.min(Math.max(1, n), PASTURES.length);
    walls = wallCells(config().walls);
    scoreAtPastureStart = score;
    rememberFurthest();
    startPasture();
}

/** Starts the current pasture over: a fresh flock, an empty count. */
function startPasture() {
    snake = START.map(c => ({ ...c }));
    dir = DIR.ArrowRight;
    pendingDir = null;
    gathered = 0;
    score = scoreAtPastureStart;
    food = randomCell();
    state = 'running';
    lastTime = null;

    hideOverlay();
    updateHud();

    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

function nextPasture() {
    if (pasture >= PASTURES.length) {
        winGame();
        return;
    }
    setPasture(pasture + 1);
}

function clearPasture() {
    score += PASTURE_BONUS * pasture;
    if (pasture >= PASTURES.length) {
        winGame();
        return;
    }
    state = 'cleared';
    saveBest();
    updateHud();
    // There is always a next one here: the last pasture wins above.
    showOverlay(
        'Pasture Gathered',
        `${score} pts`,
        `Press an arrow key or WASD to go on to ${PASTURES[pasture].name}`,
        'Continue'
    );
}

function winGame() {
    state = 'won';
    saveBest();
    updateHud();
    showOverlay(
        'The Whole Flock Is Home',
        `${score} pts`,
        'All twelve pastures gathered. Press an arrow key or WASD to play again',
        'Play Again'
    );
}

/** The shepherd stumbles: one search is spent. */
function loseLife() {
    lives--;
    updateHud();
    if (lives <= 0) {
        endGame();
        return;
    }
    state = 'lost';
    showOverlay(
        'The Lamb Slipped Away',
        `${lives} ${lives === 1 ? 'search' : 'searches'} left`,
        'Press an arrow key or WASD to play again',
        'Try Again'
    );
}

function newGame() {
    score = 0;
    scoreAtPastureStart = 0;
    lives = LIVES;
    setPasture(1);
}

function endGame() {
    state = 'over';
    lives = 0;
    saveBest();
    updateHud();
    showOverlay('Game Over', `${score} pts`, 'Press an arrow key or WASD to play again', 'Play Again');
}

/** What a key press or the overlay button does, depending on where we are. */
function advance() {
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextPasture();
    else if (state === 'lost') startPasture();
    else newGame();
}

// --- Score and HUD ---
function saveBest() {
    if (score > best) {
        best = score;
        localStorage.setItem('snake-best', best);
    }
}

function rememberFurthest() {
    if (pasture > furthest) {
        furthest = pasture;
        localStorage.setItem('sheep-pasture', furthest);
    }
}

function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = best;
    livesEl.textContent = lives;
    gatheredEl.textContent = `${gathered} / ${config().quota}`;
    pastureNameEl.textContent = config().name;
    pastureCountEl.textContent = `Pasture ${pasture} of ${PASTURES.length}`;
    pastureRefEl.textContent = config().ref;
    furthestEl.textContent = `Furthest pasture reached: ${furthest} of ${PASTURES.length}`;
}

function showOverlay(title, scoreText, sub, button) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    // The verse and the furthest-pasture line belong to the title card only.
    overlay.classList.toggle('is-title', state === 'idle');
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// --- Game loop (timestamp-driven, not setInterval) ---
function loop(timestamp) {
    if (state !== 'running') return;

    if (!lastTime) lastTime = timestamp;
    const elapsed = timestamp - lastTime;

    if (elapsed >= speedMs()) {
        lastTime = timestamp;
        tick();
    }

    draw();
    animId = requestAnimationFrame(loop);
}

function tick() {
    if (pendingDir) {
        dir = pendingDir;
        pendingDir = null;
    }

    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    // The hedge around the pasture
    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
        loseLife();
        return;
    }

    // A dry stone wall
    if (isWall(head.x, head.y)) {
        loseLife();
        return;
    }

    // The flock itself (skip the tail tip — it moves away this tick)
    for (let i = 0; i < snake.length - 1; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
            loseLife();
            return;
        }
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
        gathered++;
        score += LAMB_POINTS;
        updateHud();
        if (gathered >= config().quota) {
            clearPasture();
            return;
        }
        food = randomCell();
        // Don't pop: the flock grows by one sheep
    } else {
        snake.pop();
    }
}

// --- Rendering ---
function draw() {
    // Background
    ctx.fillStyle = CLR.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
    ctx.strokeStyle = CLR.grid;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(canvas.width, y * CELL);
        ctx.stroke();
    }

    // The dry stone walls of this pasture
    for (const w of walls) drawWall(w.x, w.y);

    // The lost lamb, with a warm glow so it is easy to spot
    ctx.shadowColor = CLR.foodGlow;
    ctx.shadowBlur = 14;
    drawSheep(food.x, food.y, CLR.food, 0.8);
    ctx.shadowBlur = 0;

    // The flock following the shepherd (tail → neck, skip head)
    for (let i = 1; i < snake.length; i++) {
        drawSheep(snake[i].x, snake[i].y, CLR.snakeBody, 1);
    }

    // The shepherd at the front
    drawShepherd(snake[0].x, snake[0].y);
}

// A length of dry stone wall: two courses of rough stones.
function drawWall(cx, cy) {
    const x = cx * CELL;
    const y = cy * CELL;
    ctx.fillStyle = CLR.wallShade;
    ctx.fillRect(x, y, CELL, CELL);
    ctx.fillStyle = CLR.wall;
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 3);
    ctx.fillStyle = CLR.wallTop;
    for (const [sx, sy, sw, sh] of [[1, 1, 10, 9], [12, 1, 11, 9], [1, 12, 15, 9], [17, 12, 6, 9]]) {
        ctx.fillRect(x + sx, y + sy, sw, sh);
    }
    ctx.fillStyle = CLR.wallShade;
    ctx.fillRect(x, y + CELL - 2, CELL, 2);
}

// A woolly sheep: a cluster of fleece puffs and a dark face.
function drawSheep(cx, cy, wool, scale) {
    const x = cx * CELL + CELL / 2;
    const y = cy * CELL + CELL / 2;
    const r = (CELL / 4.2) * scale;
    ctx.fillStyle = wool;
    for (const [dx, dy] of [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6], [0, 0]]) {
        ctx.beginPath();
        ctx.arc(x + dx * r * 0.8, y + dy * r * 0.8, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = CLR.face;
    ctx.beginPath();
    ctx.ellipse(x + r * 1.2, y, r * 0.55, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
}

// The shepherd: a brown cloak, a face, and a crook over the shoulder.
function drawShepherd(cx, cy) {
    const x = cx * CELL;
    const y = cy * CELL;
    ctx.fillStyle = CLR.snakeHead;
    roundRect(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 6);
    ctx.fillStyle = CLR.skin;
    ctx.beginPath();
    ctx.arc(x + CELL / 2, y + CELL / 2, CELL / 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = CLR.staff;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + CELL - 4, y + CELL - 2);
    ctx.lineTo(x + CELL - 4, y + 5);
    ctx.arc(x + CELL - 7, y + 5, 3, 0, Math.PI, true);
    ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

// --- Input ---
document.addEventListener('keydown', e => {
    // Start / carry on / try again from the overlay
    if (state !== 'running' && state !== 'paused' && DIR[e.key]) {
        advance();
        // Apply the key that started the walk as the first direction
        dir = DIR[e.key];
        e.preventDefault();
        return;
    }

    // Pause
    if (e.key === 'p' || e.key === 'P') {
        if (state === 'running') {
            state = 'paused';
            showOverlay('Paused', '', 'Press P to resume', 'Resume');
        } else if (state === 'paused') {
            resumeGame();
        }
        return;
    }

    // Start the current pasture over
    if (e.key === 'r' || e.key === 'R') {
        if (state === 'running' || state === 'paused') startPasture();
        return;
    }

    // Direction — queue one pending change; reject reversal
    if (state === 'running' && DIR[e.key]) {
        const currentKey = Object.keys(DIR).find(k => DIR[k] === dir);
        if (e.key !== OPPOSITE[currentKey]) {
            pendingDir = DIR[e.key];
        }
        e.preventDefault();
    }
});

btnStart.addEventListener('click', () => advance());

function resumeGame() {
    state = 'running';
    lastTime = null;
    hideOverlay();
    animId = requestAnimationFrame(loop);
}

// --- Init ---
best = parseInt(localStorage.getItem('snake-best') || '0', 10);
furthest = parseInt(localStorage.getItem('sheep-pasture') || '1', 10);
score = 0;
scoreAtPastureStart = 0;
gathered = 0;
lives = LIVES;
pasture = 1;
walls = wallCells(PASTURES[0].walls);

// Seed the board before the first draw so draw() has a valid flock and lamb.
snake = START.map(c => ({ ...c }));
food = { x: 14, y: 10 };
dir = DIR.ArrowRight;
state = 'idle';
updateHud();
draw();
