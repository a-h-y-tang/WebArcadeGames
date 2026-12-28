/* Flock to the Fold — a flock-rescue puzzle.
 *
 * The world is an integer cell grid and the whole simulation lives in
 * simStep(), which advances it exactly one tick. Nothing in the simulation
 * reads a clock or a float delta, so the render loop and the test suite can
 * both drive it and get the same answers. Everything is declared with `var` at
 * the top level on purpose: the Playwright suite pokes at these globals
 * directly to build a cave, drop in a critter and step the world by hand.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

var CELL = 8;
var COLS = 80;
var ROWS = 60;

var EMPTY = 0;
var DIRT = 1;
var STEEL = 2;
var WATER = 3;
var BRICK = 4;

var TICKS_PER_SEC = 10;
var TICK_MS = 1000 / TICKS_PER_SEC;
var SPAWN_INTERVAL = 20; // ticks between critters leaving the hatch
var FALL_SPEED = 2; // cells per tick
var FLOAT_SPEED = 1; // cells per tick while floating
var SPLAT_DIST = 16; // a longer fall than this is fatal
var BUILDER_BRICKS = 12;
var BASH_HEIGHT = 4; // cells of swath a basher clears
var BASH_REACH = 12; // cells a basher walks looking for something to bash
var BLOCK_REACH = 2; // steps up or down a blocker still turns the flock on
var FAST = 3; // how many times quicker the Fast button runs things
var ABILITIES = ['blocker', 'digger', 'basher', 'builder', 'floater'];
var BEST_KEY = 'burrowbrigade-best';
var PROGRESS_KEY = 'flocktothefold-progress';

// ---------------------------------------------------------------------------
// Levels
//
// Each level paints its hillside from rectangles, bottom layer first. `posts`
// are signposts, painted scenery that marks a good spot for a job. The tests
// play every one of these through, so edit the terrain with the suite running.
// ---------------------------------------------------------------------------

var SKY = { x: 0, y: 0, w: 80, h: 4, cell: DIRT }; // the turf along the top
var BED = { x: 0, y: 56, w: 80, h: 4, cell: STEEL }; // bedrock

var LEVELS = [
    {
        // A staircase of ledges from the hatch down to the exit. Every drop is
        // inside the splat limit, so this one can be cleared without spending
        // a single ability — it is there to show how the flock behaves.
        name: 'A Good Pasture',
        ref: 'Ezekiel 34:14',
        tip: 'This flock finds its own way down. Watch how sheep walk, turn and fall.',
        total: 10,
        required: 8,
        seconds: 120,
        hatch: { x: 6, y: 10 },
        exit: { x: 66, y: 42, w: 2, h: 2 },
        inventory: { blocker: 2, digger: 2, basher: 2, builder: 2, floater: 2 },
        rects: [
            SKY,
            { x: 16, y: 4, w: 3, h: 4, cell: DIRT },
            { x: 40, y: 4, w: 2, h: 6, cell: DIRT },
            { x: 62, y: 4, w: 3, h: 3, cell: DIRT },
            { x: 0, y: 18, w: 27, h: 4, cell: DIRT },
            { x: 20, y: 30, w: 33, h: 4, cell: DIRT },
            { x: 0, y: 44, w: 80, h: 12, cell: DIRT },
            { x: 58, y: 43, w: 5, h: 1, cell: DIRT },
            BED,
        ],
    },
    {
        name: 'Beside Still Waters',
        ref: 'Psalm 23:2',
        tip: 'A blocker turns the flock around. Post one before the water.',
        total: 10,
        required: 8,
        seconds: 90,
        hatch: { x: 30, y: 18 },
        exit: { x: 8, y: 28, w: 2, h: 2 },
        inventory: { blocker: 2, digger: 0, basher: 0, builder: 0, floater: 0 },
        posts: [{ x: 45, y: 29 }],
        rects: [
            SKY,
            { x: 0, y: 30, w: 80, h: 26, cell: DIRT },
            { x: 52, y: 30, w: 16, h: 6, cell: WATER },
            BED,
        ],
    },
    {
        name: "Isaac's Wells",
        ref: 'Genesis 26:18',
        tip: 'A digger sinks a well straight down. Dig past the pool below.',
        total: 10,
        required: 8,
        seconds: 100,
        hatch: { x: 8, y: 9 },
        exit: { x: 66, y: 33, w: 2, h: 2 },
        inventory: { blocker: 1, digger: 2, basher: 0, builder: 0, floater: 0 },
        posts: [{ x: 50, y: 18 }],
        rects: [
            SKY,
            { x: 0, y: 19, w: 80, h: 5, cell: DIRT },
            { x: 0, y: 35, w: 80, h: 21, cell: DIRT },
            { x: 28, y: 35, w: 10, h: 4, cell: WATER },
            BED,
        ],
    },
    {
        name: 'Make Straight a Highway',
        ref: 'Isaiah 40:3',
        tip: 'A basher tunnels straight ahead. Send one toward each hill.',
        total: 10,
        required: 8,
        seconds: 110,
        hatch: { x: 6, y: 25 },
        exit: { x: 72, y: 34, w: 2, h: 2 },
        inventory: { blocker: 1, digger: 0, basher: 4, builder: 0, floater: 0 },
        rects: [
            SKY,
            { x: 0, y: 36, w: 80, h: 20, cell: DIRT },
            { x: 30, y: 18, w: 13, h: 18, cell: DIRT },
            { x: 33, y: 14, w: 7, h: 4, cell: DIRT },
            { x: 54, y: 22, w: 9, h: 14, cell: DIRT },
            { x: 57, y: 18, w: 4, h: 4, cell: DIRT },
            BED,
        ],
    },
    {
        name: "Jacob's Stair",
        ref: 'Genesis 28:12',
        tip: 'A builder lays twelve steps. Start by the signpost to reach the top.',
        total: 10,
        required: 8,
        seconds: 110,
        hatch: { x: 6, y: 32 },
        exit: { x: 66, y: 34, w: 2, h: 2 },
        inventory: { blocker: 1, digger: 0, basher: 0, builder: 4, floater: 0 },
        posts: [{ x: 36, y: 43 }],
        rects: [
            SKY,
            { x: 0, y: 44, w: 80, h: 12, cell: DIRT },
            { x: 46, y: 36, w: 34, h: 8, cell: DIRT },
            BED,
        ],
    },
    {
        name: 'Under His Wings',
        ref: 'Psalm 91:4',
        tip: 'The cliff is too high to jump. Every sheep needs a floater.',
        total: 6,
        required: 5,
        seconds: 90,
        hatch: { x: 6, y: 7 },
        exit: { x: 66, y: 48, w: 2, h: 2 },
        inventory: { blocker: 1, digger: 0, basher: 0, builder: 0, floater: 7 },
        rects: [
            SKY,
            { x: 0, y: 16, w: 32, h: 34, cell: DIRT },
            { x: 0, y: 50, w: 80, h: 6, cell: DIRT },
            BED,
        ],
    },
    {
        name: 'Valley of the Shadow',
        ref: 'Psalm 23:4',
        tip: 'Bridge the ravine from its edge, then bash through the pillar beyond.',
        total: 12,
        required: 6,
        seconds: 160,
        hatch: { x: 6, y: 12 },
        exit: { x: 70, y: 38, w: 2, h: 2 },
        inventory: { blocker: 3, digger: 1, basher: 3, builder: 3, floater: 2 },
        posts: [{ x: 21, y: 39 }],
        rects: [
            { x: 0, y: 26, w: 19, h: 4, cell: DIRT },
            { x: 0, y: 40, w: 24, h: 20, cell: DIRT },
            { x: 32, y: 40, w: 48, h: 20, cell: DIRT },
            { x: 24, y: 52, w: 8, h: 8, cell: WATER },
            SKY,
            { x: 24, y: 58, w: 8, h: 2, cell: STEEL },
            { x: 0, y: 56, w: 24, h: 4, cell: STEEL },
            { x: 32, y: 56, w: 48, h: 4, cell: STEEL },
            { x: 40, y: 34, w: 2, h: 6, cell: DIRT },
            { x: 56, y: 38, w: 6, h: 2, cell: DIRT },
            { x: 32, y: 37, w: 2, h: 3, cell: DIRT },
        ],
    },
    {
        name: 'Cave of Adullam',
        ref: '1 Samuel 22:1',
        tip: 'Dig beyond the stone floor. Sheep that land facing left head for the pool.',
        total: 12,
        required: 7,
        seconds: 200,
        hatch: { x: 10, y: 22 },
        exit: { x: 68, y: 42, w: 2, h: 2 },
        inventory: { blocker: 2, digger: 2, basher: 1, builder: 2, floater: 2 },
        rects: [
            { x: 0, y: 44, w: 80, h: 16, cell: DIRT },
            { x: 0, y: 30, w: 80, h: 4, cell: DIRT },
            { x: 26, y: 4, w: 3, h: 5, cell: DIRT },
            { x: 58, y: 4, w: 2, h: 7, cell: DIRT },
            { x: 20, y: 30, w: 22, h: 4, cell: STEEL },
            SKY,
            { x: 30, y: 44, w: 12, h: 4, cell: WATER },
            BED,
            { x: 0, y: 24, w: 2, h: 6, cell: STEEL },
            { x: 78, y: 24, w: 2, h: 6, cell: STEEL },
        ],
    },
    {
        // No spare sheep: the whole flock has to come home.
        name: 'Until He Find It',
        ref: 'Luke 15:4',
        tip: 'Not one may be lost. Let the first sheep open the way for the rest.',
        total: 10,
        required: 10,
        seconds: 110,
        hatch: { x: 20, y: 28 },
        exit: { x: 73, y: 38, w: 2, h: 2 },
        inventory: { blocker: 0, digger: 0, basher: 2, builder: 2, floater: 0 },
        posts: [{ x: 54, y: 39 }],
        rects: [
            SKY,
            { x: 0, y: 40, w: 80, h: 16, cell: DIRT },
            { x: 0, y: 40, w: 9, h: 6, cell: WATER },
            { x: 40, y: 24, w: 5, h: 16, cell: DIRT },
            { x: 57, y: 40, w: 8, h: 8, cell: WATER },
            BED,
        ],
    },
    {
        name: 'The Narrow Gate',
        ref: 'Matthew 7:14',
        tip: 'Stone everywhere but one low gate. Dig down, then bash through it.',
        total: 12,
        required: 9,
        seconds: 130,
        hatch: { x: 6, y: 9 },
        exit: { x: 70, y: 34, w: 2, h: 2 },
        inventory: { blocker: 1, digger: 2, basher: 3, builder: 0, floater: 0 },
        rects: [
            SKY,
            { x: 0, y: 20, w: 40, h: 8, cell: DIRT },
            { x: 40, y: 20, w: 40, h: 8, cell: STEEL },
            { x: 0, y: 36, w: 80, h: 20, cell: DIRT },
            { x: 0, y: 36, w: 14, h: 4, cell: WATER },
            { x: 50, y: 28, w: 4, h: 4, cell: STEEL },
            { x: 50, y: 32, w: 4, h: 4, cell: DIRT },
            BED,
        ],
    },
    {
        name: 'Watch by Night',
        ref: 'Luke 2:8',
        tip: 'Up the stair, through the hill and over the brook, one job at a time.',
        night: true,
        total: 12,
        required: 9,
        seconds: 150,
        hatch: { x: 6, y: 38 },
        exit: { x: 74, y: 40, w: 2, h: 2 },
        inventory: { blocker: 2, digger: 1, basher: 3, builder: 4, floater: 0 },
        posts: [{ x: 24, y: 49 }, { x: 53, y: 41 }],
        rects: [
            SKY,
            { x: 0, y: 50, w: 80, h: 6, cell: DIRT },
            { x: 34, y: 42, w: 46, h: 8, cell: DIRT },
            { x: 45, y: 32, w: 4, h: 10, cell: DIRT },
            { x: 56, y: 42, w: 8, h: 10, cell: WATER },
            BED,
        ],
    },
    {
        name: 'One Fold, One Shepherd',
        ref: 'John 10:16',
        tip: 'Dig, bash, build and dig again. Hold the hillside still to think.',
        total: 12,
        required: 8,
        seconds: 170,
        hatch: { x: 6, y: 9 },
        exit: { x: 76, y: 46, w: 2, h: 2 },
        inventory: { blocker: 2, digger: 4, basher: 3, builder: 3, floater: 1 },
        posts: [{ x: 57, y: 35 }],
        rects: [
            SKY,
            { x: 0, y: 20, w: 45, h: 4, cell: STEEL },
            { x: 24, y: 20, w: 11, h: 4, cell: DIRT },
            { x: 45, y: 4, w: 2, h: 20, cell: STEEL },
            { x: 0, y: 36, w: 60, h: 24, cell: DIRT },
            { x: 0, y: 36, w: 7, h: 4, cell: WATER },
            { x: 44, y: 24, w: 3, h: 12, cell: DIRT },
            { x: 60, y: 50, w: 8, h: 6, cell: WATER },
            { x: 68, y: 36, w: 12, h: 4, cell: DIRT },
            { x: 68, y: 40, w: 2, h: 8, cell: DIRT },
            { x: 68, y: 48, w: 12, h: 8, cell: DIRT },
            BED,
        ],
    },
];

// ---------------------------------------------------------------------------
// World state
// ---------------------------------------------------------------------------

var terrain = new Uint8Array(COLS * ROWS);
var critters = [];
var state = 'idle'; // idle | running | paused | levelcomplete | won | lost
var level = 1;
var saved = 0;
var lost = 0;
var spawned = 0;
var spawnTimer = 0;
var ticksLeft = 0;
var totalCritters = 0;
var requiredCritters = 0;
var inventory = {};
var selectedAbility = 'blocker';
var hatch = { x: 0, y: 0 };
var exitRect = { x: 0, y: 0, w: 0, h: 0 };
var score = 0;
var scoreAtStart = 0; // the run's score when this hillside began, for a retry
var best = 0;
var home = LEVELS.map(() => 0); // most sheep brought home on each hillside
var ticks = 0; // simulation ticks this session
var bannerUntil = 0; // draw the hillside's name until this tick
var still = false; // Still: the world holds its breath, jobs can be given
var speed = 1; // 1, or FAST
var notice = { text: '', until: 0 }; // a short message on the board (clock ms)
var warnedTooFew = false;
var hoverCritter = null; // the critter under the pointer, for the aim ring
var autoRun = true; // the render loop drives simStep() when true
var autoResolve = true; // simStep() ends the level when true
var accumulator = 0; // real time not yet simulated, in ms

// ---------------------------------------------------------------------------
// Terrain helpers
// ---------------------------------------------------------------------------

function clearTerrain() {
    terrain.fill(EMPTY);
}

function cellAt(cx, cy) {
    if (cx < 0 || cx >= COLS) return STEEL; // the walls of the world
    if (cy < 0 || cy >= ROWS) return EMPTY;
    return terrain[cy * COLS + cx];
}

function setCell(cx, cy, value) {
    if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return;
    terrain[cy * COLS + cx] = value;
}

function fillRect(x, y, w, h, value) {
    for (let cy = y; cy < y + h; cy++) {
        for (let cx = x; cx < x + w; cx++) setCell(cx, cy, value);
    }
}

function isSolid(cx, cy) {
    if (cx < 0 || cx >= COLS) return true; // turn around at the edges
    if (cy < 0 || cy >= ROWS) return false;
    const v = terrain[cy * COLS + cx];
    return v === DIRT || v === STEEL || v === BRICK;
}

function isDiggable(cx, cy) {
    const v = cellAt(cx, cy);
    return v === DIRT || v === BRICK;
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

function loadLevel(n) {
    const spec = LEVELS[Math.min(n, LEVELS.length) - 1];
    level = n;
    clearTerrain();
    spec.rects.forEach((r) => fillRect(r.x, r.y, r.w, r.h, r.cell));
    hatch = { x: spec.hatch.x, y: spec.hatch.y };
    exitRect = { x: spec.exit.x, y: spec.exit.y, w: spec.exit.w, h: spec.exit.h };
    totalCritters = spec.total;
    requiredCritters = spec.required;
    ticksLeft = spec.seconds * TICKS_PER_SEC;
    inventory = Object.assign({}, spec.inventory);
    // Offer the job this hillside has most of, which is the one it is about.
    selectedAbility = ABILITIES.reduce((a, b) => (inventory[b] > inventory[a] ? b : a));
    critters.length = 0;
    saved = 0;
    lost = 0;
    spawned = 0;
    spawnTimer = 0;
    scoreAtStart = score;
    still = false;
    speed = 1;
    warnedTooFew = false;
    notice.text = '';
    accumulator = 0;
    bannerUntil = ticks + 3 * TICKS_PER_SEC;
    hoverCritter = null;
    buildBackdrop(n, spec.night);
    updateHud();
}

// The sky behind the terrain: far hills by day, stars by night. Deterministic,
// and baked once per level into an offscreen canvas.
function buildBackdrop(seed, night) {
    backdrop = document.createElement('canvas');
    backdrop.width = VIEW_W;
    backdrop.height = VIEW_H;
    const b = backdrop.getContext('2d');
    const stops = night ? ['#0d1638', '#22346b', '#41568c'] : ['#7fb2e0', '#b9d6ee', '#e3efd8'];
    const grad = b.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, stops[0]);
    grad.addColorStop(0.6, stops[1]);
    grad.addColorStop(1, stops[2]);
    b.fillStyle = grad;
    b.fillRect(0, 0, VIEW_W, VIEW_H);

    let r = seed * 9301 + 49297;
    const rand = () => {
        r = (r * 9301 + 49297) % 233280;
        return r / 233280;
    };
    if (night) {
        b.fillStyle = '#ffffff';
        for (let i = 0; i < 90; i++) {
            b.globalAlpha = 0.25 + rand() * 0.65;
            b.fillRect(rand() * VIEW_W, 34 + rand() * 280, 1.6, 1.6);
        }
        b.globalAlpha = 1;
    } else {
        // clouds
        for (let i = 0; i < 7; i++) {
            const x = rand() * VIEW_W;
            const y = 60 + rand() * 170;
            b.fillStyle = 'rgba(255,255,255,0.28)';
            for (let k = 0; k < 4; k++) {
                b.beginPath();
                b.ellipse(x + k * 20, y + (k % 2) * -7, 22, 11, 0, 0, Math.PI * 2);
                b.fill();
            }
        }
    }
    // two rows of far hills, faint enough never to be taken for ground
    for (let row = 0; row < 2; row++) {
        b.fillStyle = night ? 'rgba(10,18,48,0.28)' : 'rgba(96,140,150,0.16)';
        b.beginPath();
        b.moveTo(0, VIEW_H);
        const phase = rand() * 6;
        for (let x = 0; x <= VIEW_W; x += 8) {
            b.lineTo(x, 270 + row * 60 + Math.sin(x / (70 + row * 25) + phase) * 26);
        }
        b.lineTo(VIEW_W, VIEW_H);
        b.fill();
    }
}

// Begin a hillside: a fresh one with the run's score carried in.
function enterLevel(n) {
    loadLevel(n);
    state = 'running';
    hideOverlay();
    draw();
}

// Start a new run at hillside `n`.
function startLevel(n) {
    score = 0;
    enterLevel(n);
}

function startGame() {
    startLevel(1);
}

// Try the hillside again. Anything a failed attempt added to the run is undone.
function restartLevel() {
    score = scoreAtStart;
    enterLevel(level);
}

function nextLevel() {
    if (level >= LEVELS.length) {
        state = 'won';
        return;
    }
    enterLevel(level + 1);
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

function isWon(n) {
    return home[n - 1] >= LEVELS[n - 1].required;
}

function isUnlocked(n) {
    return n === 1 || isWon(n - 1);
}

// The first open hillside not yet won, or the first of all once every one is.
function nextToPlay() {
    for (let n = 1; n <= LEVELS.length; n++) if (!isWon(n)) return isUnlocked(n) ? n : 1;
    return 1;
}

function loadProgress() {
    let list = [];
    try {
        list = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)).home;
    } catch (e) {
        /* nothing saved, or nothing readable */
    }
    home = LEVELS.map((spec, i) => {
        const v = Array.isArray(list) ? list[i] : 0;
        return Number.isInteger(v) && v >= 0 && v <= spec.total ? v : 0;
    });
}

function recordHome() {
    if (saved < requiredCritters || saved <= home[level - 1]) return;
    home[level - 1] = saved;
    try {
        window.localStorage.setItem(PROGRESS_KEY, JSON.stringify({ home }));
    } catch (e) {
        /* private mode — progress lasts until the page closes */
    }
}

function resolveLevel() {
    score += saved;
    if (score > best) {
        best = score;
        try {
            window.localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {
            /* private mode — the run simply isn't remembered */
        }
    }
    recordHome();
    if (saved >= requiredCritters) {
        state = level >= LEVELS.length ? 'won' : 'levelcomplete';
    } else {
        state = 'lost';
    }
    showResultOverlay();
    draw();
}

// ---------------------------------------------------------------------------
// Critters
// ---------------------------------------------------------------------------

function spawnCritter(x, y, dir) {
    const c = {
        x: x,
        y: y,
        dir: dir === undefined ? 1 : dir,
        ability: 'walker',
        alive: true,
        saved: false,
        fallDist: 0,
        bricks: BUILDER_BRICKS,
        reach: BASH_REACH,
        age: 0,
        fromX: x, // where it stood a tick ago, for smooth drawing
        fromY: y,
    };
    critters.push(c);
    return c;
}

function kill(c) {
    if (!c.alive) return;
    c.alive = false;
    c.deadTick = ticks;
    lost++;
}

function assignAbility(c, name) {
    if (!c || !c.alive || c.saved) return false;
    if (c.ability === 'blocker') return false; // blockers are permanent
    if (c.ability === name) return false; // it already has that job
    if (ABILITIES.indexOf(name) === -1) return false;
    if (!inventory[name] || inventory[name] <= 0) return false;
    inventory[name]--;
    c.ability = name;
    c.bricks = BUILDER_BRICKS;
    c.reach = BASH_REACH;
    c.airborne = !isSolid(c.x, c.y + 1); // the job starts on landing
    return true;
}

// Is a blocker in the way of someone stepping into column `cx` from foot row
// `cy`? A walker climbs and descends up to two cells in its stride, so a
// blocker standing that much higher or lower turns it back as well.
function blockerAt(cx, cy) {
    return critters.some((c) => c.alive && !c.saved && c.ability === 'blocker' &&
        c.x === cx && Math.abs(c.y - cy) <= BLOCK_REACH);
}

// Blockers with their feet on the ground are done for good.
function isSettled(c) {
    return c.ability === 'blocker' && isSolid(c.x, c.y + 1);
}

// Where a critter is drawn: between its last cell and this one, in world units.
function drawPos(c) {
    const t = autoRun && state === 'running' ? Math.min(1, accumulator / TICK_MS) : 1;
    return {
        x: (c.fromX + (c.x - c.fromX) * t) * CELL + CELL / 2,
        y: (c.fromY + (c.y - c.fromY) * t + 1) * CELL, // under its feet
    };
}

// The nearest critter to a point in world units that could take a job.
// Blockers are passed over, so they never shield the sheep beside them.
function pickCritter(wx, wy, radius) {
    let hit = null;
    let nearest = radius;
    for (const c of critters) {
        if (!c.alive || c.saved || c.ability === 'blocker') continue;
        const p = drawPos(c);
        const d = Math.hypot(p.x - wx, p.y - CELL - wy);
        if (d <= nearest) {
            nearest = d;
            hit = c;
        }
    }
    return hit;
}

function inExit(c) {
    return (
        c.x >= exitRect.x &&
        c.x < exitRect.x + exitRect.w &&
        c.y >= exitRect.y &&
        c.y < exitRect.y + exitRect.h
    );
}

function checkHazards(c) {
    if (!c.alive || c.saved) return;
    if (cellAt(c.x, c.y) === WATER || cellAt(c.x, c.y - 1) === WATER) kill(c);
}

function checkExit(c) {
    if (!c.alive || c.saved) return;
    if (inExit(c)) {
        c.saved = true;
        saved++;
    }
}

// One tick of one critter.
function stepCritter(c) {
    if (!c.alive || c.saved) return;
    c.age++;
    c.fromX = c.x;
    c.fromY = c.y;

    // --- falling -----------------------------------------------------------
    if (!isSolid(c.x, c.y + 1)) {
        const speed = c.ability === 'floater' ? FLOAT_SPEED : FALL_SPEED;
        for (let i = 0; i < speed; i++) {
            if (isSolid(c.x, c.y + 1)) break;
            c.y++;
            c.fallDist++;
            if (c.y >= ROWS) {
                kill(c);
                return;
            }
            checkHazards(c);
            if (!c.alive) return;
        }
        if (isSolid(c.x, c.y + 1)) {
            if (c.fallDist > SPLAT_DIST && c.ability !== 'floater') {
                kill(c);
                return;
            }
            // A digger or basher that drops into open air has finished the job
            // it was given; it goes back to walking rather than boring on
            // through whatever it lands on.
            // One given the job on the way down has yet to start it.
            if (!c.airborne && (c.ability === 'digger' || c.ability === 'basher')) c.ability = 'walker';
            c.airborne = false;
            c.fallDist = 0;
        }
        checkExit(c);
        return;
    }

    c.fallDist = 0;

    // A blocker only stops walking — gravity still has its say, so one
    // assigned in mid-air drops to the ground before it takes root.
    if (c.ability === 'blocker') return; // scenery with a heartbeat

    // --- working -----------------------------------------------------------
    if (c.ability === 'digger') {
        dig(c);
    } else if (c.ability === 'basher') {
        bash(c);
    } else if (c.ability === 'builder') {
        build(c);
    } else {
        walk(c);
    }

    checkHazards(c);
    checkExit(c);
}

function dig(c) {
    if (!isDiggable(c.x, c.y + 1)) {
        c.ability = 'walker'; // steel floor: nothing to be done
        return;
    }
    for (let dx = -1; dx <= 1; dx++) {
        if (isDiggable(c.x + dx, c.y + 1)) setCell(c.x + dx, c.y + 1, EMPTY);
    }
    c.y++;
}

function bash(c) {
    const t = c.x + c.dir;
    let diggable = false;
    let steel = false;
    for (let dy = 0; dy < BASH_HEIGHT; dy++) {
        const v = cellAt(t, c.y - dy);
        if (v === STEEL) steel = true;
        else if (v === DIRT || v === BRICK) diggable = true;
    }
    if (!steel && !diggable && c.reach > 0) {
        c.reach--; // nothing here yet: walk on and look for it
        walk(c);
        return;
    }
    if (steel || !diggable) {
        c.ability = 'walker';
        return;
    }
    c.reach = 0;
    for (let dy = 0; dy < BASH_HEIGHT; dy++) {
        if (isDiggable(t, c.y - dy)) setCell(t, c.y - dy, EMPTY);
    }
    c.x = t;
}

function build(c) {
    if (c.bricks <= 0) {
        c.ability = 'walker';
        return;
    }
    const t = c.x + c.dir;
    const ny = c.y - 1;
    if (isSolid(t, ny) || isSolid(t, ny - 1)) {
        c.dir = -c.dir; // no headroom for another step
        c.ability = 'walker';
        return;
    }
    setCell(t, c.y, BRICK);
    c.x = t;
    c.y = ny;
    c.bricks--;
}

function walk(c) {
    const t = c.x + c.dir;
    if (blockerAt(t, c.y)) {
        c.dir = -c.dir;
        return;
    }
    if (!isSolid(t, c.y) && !isSolid(t, c.y - 1)) {
        c.x = t; // clear ahead
        return;
    }
    if (isSolid(t, c.y) && !isSolid(t, c.y - 1) && !isSolid(t, c.y - 2)) {
        c.x = t; // one-cell ledge
        c.y -= 1;
        return;
    }
    if (
        isSolid(t, c.y) &&
        isSolid(t, c.y - 1) &&
        !isSolid(t, c.y - 2) &&
        !isSolid(t, c.y - 3)
    ) {
        c.x = t; // two-cell ledge
        c.y -= 2;
        return;
    }
    c.dir = -c.dir;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function simStep() {
    ticks++;

    for (let i = 0; i < critters.length; i++) stepCritter(critters[i]);

    // The hatch opens at the end of the tick, so a new critter is visible
    // standing in the hatch for one tick before it starts walking.
    if (spawned < totalCritters) {
        if (spawnTimer <= 0) {
            spawnCritter(hatch.x, hatch.y, 1);
            spawned++;
            spawnTimer = SPAWN_INTERVAL;
        }
        spawnTimer--;
    }

    if (state === 'running' && ticksLeft > 0) ticksLeft--;

    if (autoResolve && state === 'running') {
        const active = critters.some((c) => c.alive && !c.saved && !isSettled(c));
        if (ticksLeft <= 0 || (spawned >= totalCritters && !active)) resolveLevel();
    }
    if (state === 'running') warnIfTooFew();
}

// Tell the player, once, when the quota can no longer be met.
function warnIfTooFew() {
    if (warnedTooFew) return;
    const blockers = critters.filter((c) => c.alive && !c.saved && c.ability === 'blocker').length;
    if (totalCritters - lost - blockers >= requiredCritters) return;
    warnedTooFew = true;
    say(isTouch() ? 'Too few sheep left. Tap \u21bb to try again' : 'Too few sheep left. Press R to try again', 4000);
}

function say(text, ms) {
    notice = { text, until: clock + (ms || 1800) };
}

// ---------------------------------------------------------------------------
// Rendering
//
// Everything is drawn in world units, 640 x 480 of them; one transform maps
// them onto whatever size fitBoard() has given the canvas.
// ---------------------------------------------------------------------------

var VIEW_W = COLS * CELL;
var VIEW_H = ROWS * CELL;
var clock = 0; // the animation frame's time in ms; drives scenery only

var canvas = document.getElementById('canvas');
var ctx = canvas.getContext('2d');
var backdrop = null;

var elOverlay = document.getElementById('overlay');
var elTitle = document.getElementById('overlay-title');
var elScore = document.getElementById('overlay-score');
var elSub = document.getElementById('overlay-sub');
var elStart = document.getElementById('btn-start');
var elPicker = document.getElementById('picker');

var DIRT_TOP = '#5f9e3c';
var DIRT_BODY = '#6b431f';
var STEEL_BODY = '#737e96';
var BRICK_BODY = '#c2703a';

var ABILITY_COLOR = {
    walker: '#f8f6ee',
    floater: '#9ad8ff',
    digger: '#ffd166',
    basher: '#ff9f68',
    builder: '#d7a7ff',
    blocker: '#ff6b81',
};

function drawTerrain() {
    for (let cy = 0; cy < ROWS; cy++) {
        for (let cx = 0; cx < COLS; cx++) {
            const v = terrain[cy * COLS + cx];
            if (v === EMPTY) continue;
            const px = cx * CELL;
            const py = cy * CELL;
            if (v === DIRT) {
                const turf = cy === 0 || cellAt(cx, cy - 1) === EMPTY;
                ctx.fillStyle = turf ? DIRT_TOP : DIRT_BODY;
                ctx.fillRect(px, py, CELL, CELL);
                if (turf) {
                    ctx.fillStyle = DIRT_BODY; // turf over soil
                    ctx.fillRect(px, py + CELL / 2, CELL, CELL / 2);
                } else if ((cx * 7 + cy * 13) % 11 === 0) {
                    ctx.fillStyle = 'rgba(0,0,0,0.18)';
                    ctx.fillRect(px + 2, py + 3, 3, 2);
                }
            } else if (v === STEEL) {
                ctx.fillStyle = STEEL_BODY;
                ctx.fillRect(px, py, CELL, CELL);
                ctx.fillStyle = 'rgba(255,255,255,0.18)';
                ctx.fillRect(px + 1, py + 1, 2, 2);
            } else if (v === BRICK) {
                ctx.fillStyle = BRICK_BODY;
                ctx.fillRect(px, py, CELL, CELL);
                ctx.fillStyle = 'rgba(0,0,0,0.22)';
                ctx.fillRect(px, py + CELL - 1, CELL, 1);
            } else if (v === WATER) {
                ctx.fillStyle = '#4f97dd';
                ctx.fillRect(px, py, CELL, CELL);
                if (cellAt(cx, cy - 1) !== WATER) {
                    const wob = Math.sin(clock * 0.0024 + cx * 0.6) * 1.2;
                    ctx.fillStyle = 'rgba(225,242,255,0.7)';
                    ctx.fillRect(px, py + 2 + wob, CELL, 1.2);
                }
            }
        }
    }
}

// The sheepfold: a stone pen with a thatched roof and a lamp in the doorway.
function drawExit() {
    const w = exitRect.w * CELL;
    const h = exitRect.h * CELL;
    if (w <= 0 || h <= 0) return;
    const px = exitRect.x * CELL;
    const py = exitRect.y * CELL;
    const cx = px + w / 2;
    const base = py + h;
    const glow = 0.5 + 0.5 * Math.sin(clock * 0.003);
    const g = ctx.createRadialGradient(cx, base - 10, 2, cx, base - 10, 40);
    g.addColorStop(0, `rgba(255,226,140,${0.55 + 0.25 * glow})`);
    g.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 40, base - 50, 80, 50);
    ctx.fillStyle = '#b9ab93';
    ctx.fillRect(cx - 17, base - 18, 34, 18);
    ctx.fillStyle = '#94866f';
    for (let i = 0; i < 3; i++) {
        ctx.fillRect(cx - 17, base - 13 + i * 6, 34, 1);
        ctx.fillRect(cx - 14 + (i % 2) * 3, base - 18 + i * 6, 1, 5);
        ctx.fillRect(cx + 12 - (i % 2) * 3, base - 18 + i * 6, 1, 5);
    }
    ctx.fillStyle = '#c08a3e';
    ctx.beginPath();
    ctx.moveTo(cx - 22, base - 17);
    ctx.lineTo(cx, base - 32);
    ctx.lineTo(cx + 22, base - 17);
    ctx.fill();
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(cx - 8, base - 15, 16, 15);
    ctx.fillStyle = `rgba(255,214,110,${0.5 + 0.4 * glow})`;
    ctx.fillRect(cx - 7, base - 14, 14, 14);
}

// The gate: a plank hung from the turf, with a hatch that shuts when all are out.
function drawHatch() {
    const px = hatch.x * CELL + CELL / 2;
    const py = hatch.y * CELL;
    ctx.strokeStyle = 'rgba(90,70,45,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px - 12, SKY.h * CELL);
    ctx.lineTo(px - 12, py - 12);
    ctx.moveTo(px + 12, SKY.h * CELL);
    ctx.lineTo(px + 12, py - 12);
    ctx.stroke();
    ctx.fillStyle = '#7a5532';
    ctx.fillRect(px - 17, py - 15, 34, 9);
    ctx.fillStyle = '#9b7046';
    ctx.fillRect(px - 17, py - 15, 34, 3);
    ctx.fillStyle = spawned < totalCritters ? '#ffd98a' : '#4b3a28';
    ctx.fillRect(px - 9, py - 7, 18, 2);
}

function drawPosts() {
    for (const p of LEVELS[level - 1].posts || []) {
        const x = p.x * CELL + CELL / 2;
        const y = (p.y + 1) * CELL;
        if (!isSolid(p.x, p.y + 1)) continue; // dug out from under
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(x - 1, y - 24, 2, 24);
        ctx.fillStyle = '#e9c98a';
        ctx.fillRect(x - 9, y - 30, 18, 10);
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(x - 5, y - 26, 10, 2);
    }
}

function drawCritter(c) {
    if (c.saved) return;
    if (!c.alive) {
        const age = ticks - (c.deadTick || 0);
        if (age > 15) return;
        ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - age / 15)})`; // a tuft of wool
        ctx.beginPath();
        ctx.arc(c.x * CELL + CELL / 2, Math.min(c.y + 1, ROWS) * CELL - 4 - age, 4, 0, Math.PI * 2);
        ctx.fill();
        return;
    }

    const p = drawPos(c);
    const falling = !isSolid(c.x, c.y + 1);
    ctx.save();
    ctx.translate(p.x, p.y);

    if (c === hoverCritter && state === 'running') {
        ctx.strokeStyle = 'rgba(255,217,138,0.95)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -7, 12, 0, Math.PI * 2);
        ctx.stroke();
    }
    drawJob(c);

    // A woolly sheep facing the way it walks, its fleece tinted by its job.
    ctx.scale(c.dir, 1);
    const stride = c.ability === 'blocker' || falling || still ? 0 : Math.sin(clock * 0.02 + c.fromX) * 1.6;
    ctx.fillStyle = '#2b2622';
    ctx.fillRect(-4 + stride, -4, 1.8, 4);
    ctx.fillRect(2 - stride, -4, 1.8, 4);
    for (const [grow, colour] of [[0.9, 'rgba(43,38,34,0.55)'], [0, ABILITY_COLOR[c.ability]]]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (const [x, y, r] of [[-4, -7, 3.2], [0, -8.5, 3.8], [3.5, -7, 3], [0, -5.5, 3.4]]) {
            ctx.moveTo(x, y);
            ctx.arc(x, y, r + grow, 0, Math.PI * 2);
        }
        ctx.fill();
    }
    ctx.fillStyle = LEVELS[level - 1].night ? '#a08c7a' : '#2b2622'; // seen against the sky
    ctx.beginPath();
    ctx.ellipse(6.4, -9.5, 2.6, 2.1, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(3.6, -12, 2.4, 1.4); // ear
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(6.6, -10.6, 1.1, 1.1);
    ctx.restore();
}

// A small sign over a working sheep, so its job never rests on colour alone.
function drawJob(c) {
    if (c.ability === 'walker') return;
    ctx.strokeStyle = '#1d2440';
    ctx.fillStyle = ABILITY_COLOR[c.ability];
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (c.ability === 'floater') {
        ctx.moveTo(-9, -18); // a canopy, with lines down to the fleece
        ctx.quadraticCurveTo(0, -30, 9, -18);
        ctx.closePath();
        ctx.moveTo(-8, -18);
        ctx.lineTo(-2, -11);
        ctx.moveTo(8, -18);
        ctx.lineTo(2, -11);
    } else if (c.ability === 'blocker') {
        ctx.rect(-7, -21, 14, 5); // a bar across the way
    } else if (c.ability === 'builder') {
        const d = c.dir; // three steps
        ctx.moveTo(-6 * d, -15);
        for (let i = 0; i < 3; i++) {
            ctx.lineTo((-6 + i * 4) * d, -18 - i * 3);
            ctx.lineTo((-2 + i * 4) * d, -18 - i * 3);
        }
        ctx.lineTo(6 * d, -15);
        ctx.closePath();
    } else if (c.ability === 'digger') {
        ctx.moveTo(-6, -22);
        ctx.lineTo(6, -22);
        ctx.lineTo(0, -15);
        ctx.closePath();
    } else {
        ctx.moveTo(-4 * c.dir, -24);
        ctx.lineTo(5 * c.dir, -19);
        ctx.lineTo(-4 * c.dir, -14);
        ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
}

// Write to the page only when something changed: this runs every frame.
function setText(id, value) {
    const el = document.getElementById(id);
    const text = String(value);
    if (hudText[id] === text) return;
    hudText[id] = text;
    el.textContent = text;
}

var hudText = {};

function updateHud() {
    setText('level', level);
    setText('saved', saved);
    setText('required', requiredCritters);
    setText('out', spawned);
    setText('time', Math.ceil(ticksLeft / TICKS_PER_SEC));
    setText('best', best);
    const spec = LEVELS[level - 1];
    setText('hill-name', spec.name);
    setText('hill-ref', spec.ref);
    setText('tip', spec.tip);
    ABILITIES.forEach((name) => {
        const count = inventory[name] || 0;
        setText('count-' + name, count);
        const btn = document.getElementById('btn-' + name);
        btn.classList.toggle('empty', count === 0);
        btn.classList.toggle('selected', selectedAbility === name);
    });
}

function draw() {
    const k = canvas.width / VIEW_W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.drawImage(backdrop, 0, 0, VIEW_W, VIEW_H);

    drawTerrain();
    drawExit();
    drawPosts();
    drawHatch();
    for (const c of critters) drawCritter(c);
    drawBanner();
    drawStatus();
    updateHud();
}

function drawBanner() {
    if (ticks >= bannerUntil || still || state !== 'running') return;
    const spec = LEVELS[level - 1];
    ctx.save();
    ctx.globalAlpha = Math.min(1, (bannerUntil - ticks) / 6);
    ctx.fillStyle = 'rgba(8,12,24,0.75)';
    ctx.fillRect(0, 190, VIEW_W, 74);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${level}. ${spec.name}`, VIEW_W / 2, 224);
    ctx.fillStyle = '#c3cdf0';
    ctx.font = '18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`Bring ${spec.required} of ${spec.total} sheep home to the fold`, VIEW_W / 2, 250);
    ctx.restore();
}

// Still, Fast and passing notices, on a pill in the turf along the top.
function drawStatus() {
    if (state !== 'running') return;
    let text = '';
    if (notice.text && clock < notice.until) text = notice.text;
    else if (still) text = 'Still. Give jobs, then let the flock go on';
    else if (speed > 1) text = 'Fast';
    if (!text) return;
    ctx.save();
    ctx.font = 'bold 18px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(text).width + 28;
    ctx.fillStyle = 'rgba(8,12,24,0.85)';
    ctx.fillRect((VIEW_W - w) / 2, 2, w, 28);
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(text, VIEW_W / 2, 22);
    ctx.restore();
}

// ---------------------------------------------------------------------------
// Overlay
// ---------------------------------------------------------------------------

function hideOverlay() {
    elOverlay.classList.remove('visible');
}

// `picker` adds the row of hillsides to choose from.
function showOverlay(title, scoreLine, sub, button, picker) {
    elTitle.textContent = title;
    elScore.textContent = scoreLine;
    elSub.textContent = sub;
    elStart.textContent = button;
    elPicker.hidden = !picker;
    if (picker) buildPicker();
    elOverlay.classList.add('visible');
}

function buildPicker() {
    elPicker.replaceChildren(...LEVELS.map((spec, i) => {
        const n = i + 1;
        const btn = document.createElement('button');
        const small = document.createElement('small');
        btn.type = 'button';
        btn.disabled = !isUnlocked(n);
        btn.classList.toggle('won', isWon(n));
        btn.title = btn.disabled ? 'Bring the flock before this one home first' : spec.name;
        btn.setAttribute('aria-label', `Hillside ${n}, ${btn.title}`);
        small.textContent = home[i] ? `${home[i]}/${spec.total}` : '';
        btn.append(String(n), small);
        btn.addEventListener('click', () => startLevel(n));
        return btn;
    }));
}

function showTitle() {
    const n = nextToPlay();
    showOverlay('FLOCK TO THE FOLD', '', 'Press Space or click Start to play',
        n === 1 ? 'Start Game' : `Start Hillside ${n}`, true);
}

function showResultOverlay() {
    const tally = `Saved ${saved} of ${totalCritters}, needed ${requiredCritters}. Run total: ${score}.`;
    if (state === 'won') {
        showOverlay('ALL RESCUED! THE FLOCK IS HOME', tally, 'Press Space to lead the flock again', 'Play Again', true);
    } else if (state === 'levelcomplete') {
        showOverlay('LEVEL CLEAR', tally, `Next: ${LEVELS[level].name}`, 'Next Hillside');
    } else {
        showOverlay('THE FLOCK IS SCATTERED', tally, 'Press Space or R to try this hillside again', 'Try Again');
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function selectAbility(name) {
    if (ABILITIES.indexOf(name) === -1) return;
    selectedAbility = name;
    updateHud();
}

// Space and the button on the card: whatever comes next.
function onSpace() {
    if (state === 'idle') startLevel(nextToPlay());
    else if (state === 'won') startGame();
    else if (state === 'lost') restartLevel();
    else if (state === 'levelcomplete') nextLevel();
    else if (state === 'paused') togglePause();
    else still = !still;
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('PAUSED', '', 'Press P to get back to work', 'Resume', true);
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

function toggleFast() {
    if (state === 'running') speed = speed === 1 ? FAST : 1;
}

document.addEventListener('keydown', (e) => {
    if (e.repeat) {
        if (e.code === 'Space') e.preventDefault(); // held down, it would scroll
        return;
    }
    const digit = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4 }[e.code];
    if (digit !== undefined) {
        selectAbility(ABILITIES[digit]);
        return;
    }
    if (e.code === 'Space') {
        e.preventDefault();
        onSpace();
    } else if (e.code === 'KeyP') {
        togglePause();
    } else if (e.code === 'KeyR') {
        if (state === 'running' || state === 'paused' || state === 'lost') restartLevel();
    } else if (e.code === 'KeyF') {
        toggleFast();
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') togglePause();
});

// Buttons give up the focus once used, or a later Space would press them too.
elStart.addEventListener('click', () => {
    elStart.blur();
    onSpace();
});

document.querySelectorAll('.ability').forEach((btn) => {
    btn.addEventListener('click', () => {
        btn.blur();
        selectAbility(btn.dataset.ability);
    });
});

function isTouch() {
    return document.documentElement.classList.contains('tc-touch');
}

// The critter a pointer event is aimed at. A fingertip gets a wider reach, in
// screen pixels, than a mouse pointer does.
function critterFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const perPx = VIEW_W / r.width;
    const reach = Math.max(14, (isTouch() ? 28 : 14) * perPx);
    return pickCritter((e.clientX - r.left) * perPx, (e.clientY - r.top) * perPx, reach);
}

canvas.addEventListener('mousemove', (e) => {
    hoverCritter = isTouch() ? null : critterFromEvent(e);
    canvas.style.cursor = hoverCritter ? 'pointer' : 'crosshair';
});

canvas.addEventListener('mouseleave', () => {
    hoverCritter = null;
});

canvas.addEventListener('click', (e) => {
    if (state !== 'running') return;
    const c = critterFromEvent(e);
    if (c && !inventory[selectedAbility]) say(`No ${selectedAbility}s left`);
    else if (c) assignAbility(c, selectedAbility);
    draw();
});

// ---------------------------------------------------------------------------
// Fitting the window
//
// The board takes the largest size that leaves room for everything around it.
// In a window wider than it is tall the panels stand beside the board; in a
// tall one they stack above and below. style.css switches on the same query.
// ---------------------------------------------------------------------------

var MIN_VIEW_W = 240;
var MAX_VIEW_W = 1280;
var elGame = document.querySelector('.game');
var elWrap = document.querySelector('.board-wrap');
var sideways = window.matchMedia('(min-aspect-ratio: 5/4)');

// Room left for the board, in CSS pixels.
function roomForBoard() {
    const bar = document.getElementById('tc-bar'); // the shared touch buttons
    const pad = parseFloat(getComputedStyle(document.body).paddingTop);
    // style.css stands the touch buttons on end at the right when sideways
    document.body.style.paddingRight = bar && sideways.matches ? `${bar.offsetWidth}px` : '';
    document.body.style.paddingBottom = bar && !sideways.matches ? `${bar.offsetHeight}px` : '';
    const box = getComputedStyle(document.body);
    let w = document.documentElement.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
    let h = window.innerHeight - pad - parseFloat(box.paddingBottom);
    if (sideways.matches) w -= elGame.offsetWidth - elWrap.offsetWidth;
    else h -= elGame.offsetHeight - elWrap.offsetHeight;
    return { w, h };
}

function fitBoard() {
    const room = roomForBoard();
    const want = Math.max(MIN_VIEW_W, Math.min(MAX_VIEW_W, room.w, (room.h * VIEW_W) / VIEW_H));
    // A whole number of device pixels to the cell: no seams in the terrain.
    const dpr = window.devicePixelRatio || 1;
    const cell = Math.max(1, Math.floor((want * dpr) / COLS));
    const w = (cell * COLS) / dpr;
    if (canvas.width !== cell * COLS || elWrap.style.width !== `${w}px`) {
        canvas.width = cell * COLS;
        canvas.height = cell * ROWS;
        elWrap.style.width = `${w}px`;
        elWrap.style.height = `${(cell * ROWS) / dpr}px`;
        return true;
    }
    return false;
}

// Text around the board rewraps, touch bars appear and address bars slide away
// without a resize event, so look again a few times a second.
var FIT_CHECK_MS = 150;
var lastFit = -Infinity;

function maybeFit(now) {
    if (now - lastFit < FIT_CHECK_MS) return;
    lastFit = now;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function loadBest() {
    try {
        const raw = window.localStorage.getItem(BEST_KEY);
        best = raw ? parseInt(raw, 10) || 0 : 0;
    } catch (e) {
        best = 0;
    }
}

var lastFrame = 0;

// Run the simulation for `ms` of real time.
function advance(ms) {
    if (!autoRun || still || state !== 'running') return;
    accumulator += ms * speed;
    while (accumulator >= TICK_MS && state === 'running') {
        simStep();
        accumulator -= TICK_MS;
    }
}

function frame(now) {
    clock = now;
    maybeFit(now);
    advance(Math.min(now - (lastFrame || now), 250));
    lastFrame = now;
    draw();
    requestAnimationFrame(frame);
}

loadBest();
loadProgress();
loadLevel(nextToPlay());
fitBoard();
showTitle();
draw();
requestAnimationFrame(frame);
