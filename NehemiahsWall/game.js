// ---------------------------------------------------------------------------
// Nehemiah's Wall: the rules. A siege game of walls and catapults, themed on
// Nehemiah rebuilding the walls of Jerusalem (Nehemiah 3 to 6). The code keeps
// the genre's internal names: cannons are catapults, ships are the raiders'
// wagons and castles are the city's towers.
//
// Each watch has three phases. In PLACE you set cannons inside the walls you
// hold. In BATTLE raiders come up the valley and throw stones at the wall while
// you throw back. In REPAIR you are handed wall pieces and must close the gaps:
// when the clock runs out, a castle that can still be walked into is lost. Hold
// at least one for two watches and the gate is finished.
//
// The scripts are classic ones sharing plain globals, so the Playwright tests
// can set up a position and call step(dt) without waiting on real time.
//   gates.js   the twelve maps          scores.js  what the browser remembers
//   game.js    the rules (this file)    draw.js    the board on the canvas
//   ui.js      HUD, menus, input, fitting the screen and the main loop
// ---------------------------------------------------------------------------

// --- Grid ----------------------------------------------------------------
const COLS = 28;
const ROWS = 22;
const CELL = 20;
const CANVAS_W = COLS * CELL;  // 560: the board's own units, whatever its size on screen
const CANVAS_H = ROWS * CELL;  // 440

// Terrain codes. Only LAND can be built on; raiders can cross all of them.
const VALLEY = 0;
const LAND = 1;
const POOL = 2;
const HEAP = 3;

// Structure codes
const EMPTY = 0;
const WALL = 1;
const CASTLE = 2;
const CANNON = 3;

const DEFAULT_SEED = 20240914;
const CASTLE_SIZE = 3;

// --- Phases --------------------------------------------------------------
const WATCHES = 2;             // per gate
const PLACE_TIME = 15;
const BATTLE_TIME = 30;
const REPAIR_BASE = 25;
const REPAIR_STEP = 0.45;
const REPAIR_MIN = 15;

// --- Cannons -------------------------------------------------------------
const CANNON_SIZE = 2;         // cells on a side
const CANNON_RANGE = 320;      // px
const CANNON_COOL = 1.4;       // s between shots
const SHOT_SPEED = 300;        // px/s
const BLAST_R = 18;            // px — a blast clears its own cell and its neighbours

// --- Raiders ---------------------------------------------------------------
const SHIP_CELLS = 3;
const SHIP_W = SHIP_CELLS * CELL; // 60
const SHIP_H = CELL;
const SHIP_SPEED = 22;            // px/s
const SHIP_STOP_GAP = 24;         // px kept between a wagon and the high ground
const SHIP_FIRING_RANGE = 70;     // px short of the halt where they begin to throw
const SHIP_FIRST_SPAWN = 1.5;     // s into the battle
const SHIP_MAX_ALIVE_BASE = 3;
const SHIP_MAX_ALIVE_CAP = 5;
const SHELL_SPEED = 220;          // px/s
const SHELL_SCATTER = 5;          // px of aiming slop, so craters do not stack

// from: the gate (counted from 0) where this kind first comes.
const RAIDERS = {
    cart: { points: 200, speed: 1, armour: 0, from: 0 },
    scout: { points: 250, speed: 1.8, armour: 0, from: 3 },
    heavy: { points: 400, speed: 0.75, armour: 1, from: 5 },
};

// --- Scoring -------------------------------------------------------------
const CASTLE_BONUS = 150;
const GATE_BONUS = 500;

// --- State ---------------------------------------------------------------
// state: 'idle' | 'running' | 'paused' | 'gate' (one finished) | 'over' | 'won'
// phase: 'place' | 'battle' | 'repair'
let state = 'idle';
let phase = 'place';
let phaseTime = PLACE_TIME;
let round = 1;           // watches since the first gate: 1 to 24
let score = 0;
let best = loadBest();
let reached = loadReached();
let runSeed = DEFAULT_SEED;
let cannonsLeft = 0;
let shipTimer = 0;
let shipsSpawned = 0;
let currentPiece = null;
let nextPiece = null;
let RING = null;         // { left, top, right, bottom } of this gate's first wall

const terrain = [];      // [row][col] -> VALLEY | LAND | POOL | HEAP
const structures = [];   // [row][col] -> EMPTY | WALL | CASTLE | CANNON
const rubble = [];       // [row][col] -> true where stonework was blown away
const outside = [];      // [row][col] -> true when raiders can walk in
const shore = [];        // [row] -> first land column
const decor = [];        // static scenery, seeded with the map
const castles = [];
const cannons = [];
const ships = [];
const shots = [];
const blasts = [];
const pieceBag = [];

const cursor = { col: 14, row: 11 };

// Test seams: the specs turn the raiders off so long simulations stay
// deterministic, and turn the requestAnimationFrame stepping off so the real
// clock never races a simulated one.
let shipSpawnEnabled = true;
let autoStep = true;

// ---------------------------------------------------------------------------
// Seeded RNG — a gate has the same map every time, and a test the same battle.
// ---------------------------------------------------------------------------

let rngState = DEFAULT_SEED;

function setSeed(n) {
    rngState = n >>> 0;
}

function rand() {
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randInt(lo, hi) { return lo + Math.floor(rand() * (hi - lo + 1)); }

// ---------------------------------------------------------------------------
// Geometry helpers (pure)
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Centre of a cell along either axis — cells are square, so one helper does.
function cellCenter(index) { return index * CELL + CELL / 2; }

function inBounds(col, row) { return col >= 0 && row >= 0 && col < COLS && row < ROWS; }

const gateIndex = (r) => Math.floor((r - 1) / WATCHES);
const watchOf = (r) => ((r - 1) % WATCHES) + 1;

// How hard each watch is, for r from 1 to 24.
const repairTime = (r) => Math.max(REPAIR_MIN, REPAIR_BASE - REPAIR_STEP * (r - 1));
const shipsForRound = (r) => 3 + Math.floor(r / 3);
const shipSpawnInterval = (r) => Math.max(1.6, 4.2 - 0.1 * (r - 1));
const shipFireInterval = (r) => Math.max(2.8, 5.5 - 0.11 * (r - 1));
const shipArmour = (r) => 1 + Math.floor((r - 1) / 12);
const shipsAtOnce = (r) => Math.min(SHIP_MAX_ALIVE_CAP, SHIP_MAX_ALIVE_BASE + Math.floor(r / 8));

// ---------------------------------------------------------------------------
// The map
// ---------------------------------------------------------------------------

function buildTerrain(gate) {
    shore.length = 0;
    // The edge of the high ground wanders: a long swell plus a little noise.
    const offset = rand() * Math.PI * 2;
    for (let r = 0; r < ROWS; r++) {
        const swell = Math.sin(r * 0.55 + offset) * 1.15;
        const noise = (rand() - 0.5) * 1.2;
        shore.push(clamp(Math.round(gate.edge + swell + noise), gate.edge - 1, gate.edge + 1));
    }

    terrain.length = 0;
    for (let r = 0; r < ROWS; r++) {
        const row = [];
        for (let c = 0; c < COLS; c++) row.push(c < shore[r] ? VALLEY : LAND);
        terrain.push(row);
    }
    const fill = (areas, code) => {
        for (const [col, row, w, h] of areas || []) {
            for (let r = row; r < row + h; r++) terrain[r].fill(code, col, col + w);
        }
    };
    fill(gate.pools, POOL);
    fill(gate.heaps, HEAP);
}

function buildStructures(gate) {
    structures.length = 0;
    rubble.length = 0;
    for (let r = 0; r < ROWS; r++) {
        structures.push(new Array(COLS).fill(EMPTY));
        rubble.push(new Array(COLS).fill(false));
    }

    castles.length = 0;
    for (const [col, row] of gate.towers) {
        castles.push({ col, row, size: CASTLE_SIZE });
        for (let r = row; r < row + CASTLE_SIZE; r++) structures[r].fill(CASTLE, col, col + CASTLE_SIZE);
    }

    const [left, top, right, bottom] = gate.ring;
    RING = { left, top, right, bottom };
    for (let c = left; c <= right; c++) structures[top][c] = structures[bottom][c] = WALL;
    for (let r = top; r <= bottom; r++) structures[r][left] = structures[r][right] = WALL;
}

function buildDecor() {
    decor.length = 0;
    for (let i = 0; i < 90; i++) {
        decor.push({
            x: rand() * CANVAS_W,
            y: rand() * CANVAS_H,
            r: 1 + rand() * 1.6,
            shade: rand(),
        });
    }
}

/** Clears the board and sets out gate `index`, counted from 0. */
function loadGate(index) {
    setSeed(DEFAULT_SEED + index * 7919);
    buildTerrain(GATES[index]);
    buildStructures(GATES[index]);
    buildDecor();
    for (const list of [cannons, ships, shots, blasts, pieceBag]) list.length = 0;
    currentPiece = null;
    nextPiece = null;
    cursor.col = RING.left + 1;
    cursor.row = RING.top + 1;
    computeOutside();
}

// ---------------------------------------------------------------------------
// Enclosure — walk in from the border of the board; walls are the only barrier.
// Anything that cannot be reached is yours.
// ---------------------------------------------------------------------------

function computeOutside() {
    outside.length = 0;
    for (let r = 0; r < ROWS; r++) outside.push(new Array(COLS).fill(false));

    const queue = [];
    const visit = (c, r) => {
        if (!inBounds(c, r) || outside[r][c] || structures[r][c] === WALL) return;
        outside[r][c] = true;
        queue.push(c, r);
    };

    for (let c = 0; c < COLS; c++) { visit(c, 0); visit(c, ROWS - 1); }
    for (let r = 0; r < ROWS; r++) { visit(0, r); visit(COLS - 1, r); }

    for (let i = 0; i < queue.length; i += 2) {
        const c = queue[i];
        const r = queue[i + 1];
        visit(c + 1, r);
        visit(c - 1, r);
        visit(c, r + 1);
        visit(c, r - 1);
    }
    return outside;
}

function isEnclosed(castle) {
    for (let dr = 0; dr < castle.size; dr++) {
        for (let dc = 0; dc < castle.size; dc++) {
            if (outside[castle.row + dr][castle.col + dc]) return false;
        }
    }
    return true;
}

function heldCastles() { return castles.filter(isEnclosed).length; }

// Enclosed, empty land — the ground a cannon may stand on.
const isTerritory = (c, r) => !outside[r][c] && terrain[r][c] === LAND && structures[r][c] === EMPTY;

function countTerritory() {
    let n = 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (isTerritory(c, r)) n++;
        }
    }
    return n;
}

// ---------------------------------------------------------------------------
// Cannons
// ---------------------------------------------------------------------------

function canPlaceCannon(col, row) {
    if (state !== 'running' || phase !== 'place' || cannonsLeft <= 0) return false;
    for (let dr = 0; dr < CANNON_SIZE; dr++) {
        for (let dc = 0; dc < CANNON_SIZE; dc++) {
            const c = col + dc;
            const r = row + dr;
            if (!inBounds(c, r)) return false;
            if (terrain[r][c] !== LAND) return false;
            if (structures[r][c] !== EMPTY) return false;
            if (outside[r][c]) return false;
        }
    }
    return true;
}

function placeCannon(col, row) {
    if (!canPlaceCannon(col, row)) return false;
    for (let dr = 0; dr < CANNON_SIZE; dr++) {
        for (let dc = 0; dc < CANNON_SIZE; dc++) {
            structures[row + dr][col + dc] = CANNON;
            rubble[row + dr][col + dc] = false;
        }
    }
    cannons.push({ col, row, cool: 0, angle: -Math.PI / 2, recoil: 0 });
    cannonsLeft--;
    return true;
}

function cannonCenter(cannon) {
    return {
        x: cannon.col * CELL + CELL,
        y: cannon.row * CELL + CELL,
    };
}

function destroyCannonAt(col, row) {
    const index = cannons.findIndex(
        (k) => col >= k.col && col < k.col + CANNON_SIZE && row >= k.row && row < k.row + CANNON_SIZE
    );
    if (index < 0) return;
    const cannon = cannons[index];
    for (let dr = 0; dr < CANNON_SIZE; dr++) {
        for (let dc = 0; dc < CANNON_SIZE; dc++) {
            structures[cannon.row + dr][cannon.col + dc] = EMPTY;
            rubble[cannon.row + dr][cannon.col + dc] = true;
        }
    }
    cannons.splice(index, 1);
}

/** Whether any cannon, loaded or not, could throw as far as this point. */
function canReach(x, y) {
    return cannons.some((cannon) => {
        const from = cannonCenter(cannon);
        return Math.hypot(x - from.x, y - from.y) <= CANNON_RANGE;
    });
}

// Every loaded cannon in range answers the call — a volley.
function fireAt(x, y) {
    if (state !== 'running' || phase !== 'battle') return 0;
    let fired = 0;
    for (const cannon of cannons) {
        if (cannon.cool > 0) continue;
        const from = cannonCenter(cannon);
        const dist = Math.hypot(x - from.x, y - from.y);
        if (dist > CANNON_RANGE) continue;
        launchShot(from.x, from.y, x, y, 'player', SHOT_SPEED);
        cannon.cool = CANNON_COOL;
        cannon.angle = Math.atan2(y - from.y, x - from.x);
        cannon.recoil = 1;
        fired++;
    }
    return fired;
}

// ---------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------

function launchShot(x0, y0, tx, ty, side, speed) {
    const dist = Math.hypot(tx - x0, ty - y0);
    const shot = {
        x0, y0, tx, ty, side,
        t: 0,
        dur: Math.max(0.2, dist / speed),
        arc: Math.min(70, 18 + dist * 0.22),
        x: x0,
        y: y0,
    };
    shots.push(shot);
    return shot;
}

function launchShell(ship, col, row) {
    return launchShot(
        ship.x + SHIP_W / 2,
        cellCenter(ship.row),
        cellCenter(col) + (rand() - 0.5) * 2 * SHELL_SCATTER,
        cellCenter(row) + (rand() - 0.5) * 2 * SHELL_SCATTER,
        'ship',
        SHELL_SPEED
    );
}

function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
        const shot = shots[i];
        shot.t += dt;
        const k = Math.min(1, shot.t / shot.dur);
        shot.x = shot.x0 + (shot.tx - shot.x0) * k;
        shot.y = shot.y0 + (shot.ty - shot.y0) * k - Math.sin(Math.PI * k) * shot.arc;
        if (shot.t >= shot.dur) {
            shots.splice(i, 1);
            explode(shot.tx, shot.ty, shot.side);
        }
    }
}

// Distance from a point to an axis-aligned rectangle.
function pointRectDist(px, py, x, y, w, h) {
    const dx = Math.max(x - px, 0, px - (x + w));
    const dy = Math.max(y - py, 0, py - (y + h));
    return Math.hypot(dx, dy);
}

function explode(x, y, side) {
    blasts.push({ x, y, t: 0, life: 0.35, side });
    let breached = false;

    if (side === 'player') {
        for (let i = ships.length - 1; i >= 0; i--) {
            const ship = ships[i];
            if (pointRectDist(x, y, ship.x, ship.row * CELL, SHIP_W, SHIP_H) > BLAST_R) continue;
            ship.hp--;
            ship.flash = 1;
            if (ship.hp <= 0) {
                ships.splice(i, 1);
                addPoints(RAIDERS[ship.kind].points);
            }
        }
    }

    // Both sides knock stonework down: your own misses cost you wall too.
    const c0 = clamp(Math.floor((x - BLAST_R) / CELL), 0, COLS - 1);
    const c1 = clamp(Math.floor((x + BLAST_R) / CELL), 0, COLS - 1);
    const r0 = clamp(Math.floor((y - BLAST_R) / CELL), 0, ROWS - 1);
    const r1 = clamp(Math.floor((y + BLAST_R) / CELL), 0, ROWS - 1);
    for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
            if (Math.hypot(cellCenter(c) - x, cellCenter(r) - y) > BLAST_R + 2) continue;
            if (structures[r][c] === WALL) {
                structures[r][c] = EMPTY;
                rubble[r][c] = true;
                breached = true;
            } else if (side === 'ship' && structures[r][c] === CANNON) {
                // Only enemy fire is heavy enough to knock out a gun emplacement.
                destroyCannonAt(c, r);
            }
        }
    }
    if (breached) computeOutside(); // the towers show at once whether they are held
}

function updateBlasts(dt) {
    for (let i = blasts.length - 1; i >= 0; i--) {
        blasts[i].t += dt;
        if (blasts[i].t >= blasts[i].life) blasts.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Raiders
// ---------------------------------------------------------------------------

/** Which kind of raider comes next; new kinds join at later gates. */
function pickKind() {
    const gate = gateIndex(round);
    const roll = rand();
    if (roll < 0.25 && gate >= RAIDERS.scout.from) return 'scout';
    if (roll > 0.75 && gate >= RAIDERS.heavy.from) return 'heavy';
    return 'cart';
}

function spawnShip(row, kind = 'cart') {
    const ship = {
        row,
        kind,
        x: -SHIP_W,
        fire: shipFireInterval(round),
        hp: shipArmour(round) + RAIDERS[kind].armour,
        engaged: false,
        flash: 0,
        bob: rand() * Math.PI * 2,
    };
    ships.push(ship);
    return ship;
}

function shipAnchorX(row) {
    return shore[row] * CELL - SHIP_STOP_GAP - SHIP_W;
}

// Raiders aim at the stonework nearest their own row.
function pickShellTarget(ship) {
    const walls = [];
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (structures[r][c] === WALL || structures[r][c] === CANNON) walls.push({ c, r });
        }
    }
    if (!walls.length) return null;
    walls.sort((a, b) => Math.abs(a.r - ship.row) - Math.abs(b.r - ship.row));
    const pool = walls.slice(0, Math.min(20, walls.length));
    return pool[randInt(0, pool.length - 1)];
}

function updateShips(dt) {
    for (const ship of ships) {
        ship.bob += dt * 2.2;
        if (ship.flash > 0) ship.flash = Math.max(0, ship.flash - dt * 3);
        const anchor = shipAnchorX(ship.row);
        if (ship.x < anchor) ship.x = Math.min(anchor, ship.x + SHIP_SPEED * RAIDERS[ship.kind].speed * dt);

        // They hold their stones until the last stretch, so driving one off on
        // the way in costs you no wall at all.
        if (ship.x < anchor - SHIP_FIRING_RANGE) continue;
        if (!ship.engaged) {
            ship.engaged = true;
            ship.fire = Math.min(ship.fire, shipFireInterval(round) * 0.35);
        }

        ship.fire -= dt;
        if (ship.fire <= 0) {
            ship.fire = shipFireInterval(round);
            const target = pickShellTarget(ship);
            if (target) launchShell(ship, target.c, target.r);
        }
    }
}

function updateFleet(dt) {
    if (shipSpawnEnabled && shipsSpawned < shipsForRound(round) && ships.length < shipsAtOnce(round)) {
        shipTimer -= dt;
        if (shipTimer <= 0) {
            shipTimer = shipSpawnInterval(round);
            spawnShip(randInt(1, ROWS - 2), pickKind());
            shipsSpawned++;
        }
    }
    updateShips(dt);
}

// ---------------------------------------------------------------------------
// Repair pieces
// ---------------------------------------------------------------------------

const PIECE_SHAPES = {
    dot: [[0, 0]],
    I: [[0, 0], [1, 0], [2, 0], [3, 0]],
    O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    T: [[0, 0], [1, 0], [2, 0], [1, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    L: [[0, 0], [0, 1], [1, 1], [2, 1]],
    J: [[2, 0], [0, 1], [1, 1], [2, 1]],
};
const PIECE_NAMES = Object.keys(PIECE_SHAPES);

function normalize(cells) {
    const minC = Math.min(...cells.map((c) => c[0]));
    const minR = Math.min(...cells.map((c) => c[1]));
    return cells.map(([c, r]) => [c - minC, r - minR]);
}

function makePiece(name) {
    return { name, cells: normalize(PIECE_SHAPES[name].map((c) => [c[0], c[1]])) };
}

function drawPieceFromBag() {
    if (!pieceBag.length) {
        const bag = PIECE_NAMES.slice();
        for (let i = bag.length - 1; i > 0; i--) {
            const j = randInt(0, i);
            [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        pieceBag.push(...bag);
    }
    return makePiece(pieceBag.shift());
}

function dealPieces() {
    currentPiece = drawPieceFromBag();
    nextPiece = drawPieceFromBag();
}

function rotatePiece() {
    if (state !== 'running' || !currentPiece) return;
    currentPiece.cells = normalize(currentPiece.cells.map(([c, r]) => [-r, c]));
}

function canPlacePiece(col, row) {
    if (state !== 'running' || phase !== 'repair' || !currentPiece) return false;
    return currentPiece.cells.every(([dc, dr]) => {
        const c = col + dc;
        const r = row + dr;
        return inBounds(c, r) && terrain[r][c] === LAND && structures[r][c] === EMPTY;
    });
}

function placePiece(col, row) {
    if (!canPlacePiece(col, row)) return false;
    for (const [dc, dr] of currentPiece.cells) {
        structures[row + dr][col + dc] = WALL;
        rubble[row + dr][col + dc] = false;
    }
    currentPiece = nextPiece;
    nextPiece = drawPieceFromBag();
    computeOutside();
    return true;
}

// ---------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------

/** Adds to the score. The best is saved as it is made, so closing the page keeps it. */
function addPoints(n) {
    score += n;
    recordBest();
}

function recordBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, String(best));
}

/** Two, one for each tower held, and more to start the later gates with. */
function catapultGrant(r) {
    const head = watchOf(r) === 1 ? Math.floor(gateIndex(r) / 4) : 0;
    return 2 + heldCastles() + head;
}

function beginPlace() {
    phase = 'place';
    phaseTime = PLACE_TIME;
    computeOutside();
    cannonsLeft = catapultGrant(round);
    currentPiece = null;
    nextPiece = null;
    showBanner('SET YOUR CATAPULTS');
    updateHud();
}

function beginBattle() {
    phase = 'battle';
    phaseTime = BATTLE_TIME;
    cannonsLeft = 0;
    ships.length = 0;
    shots.length = 0;
    shipTimer = SHIP_FIRST_SPAWN;
    shipsSpawned = 0;
    for (const cannon of cannons) cannon.cool = 0;
    showBanner('RAIDERS IN THE VALLEY');
    updateHud();
}

function beginRepair() {
    phase = 'repair';
    phaseTime = repairTime(round);
    ships.length = 0;
    shots.length = 0;
    dealPieces();
    showBanner('REBUILD THE WALL');
    updateHud();
}

/** The end of a repair phase: which towers are still walled in? */
function checkpoint() {
    computeOutside();
    const held = heldCastles();
    if (held === 0) {
        gameOver();
        return;
    }
    const finished = watchOf(round) === WATCHES;
    addPoints(CASTLE_BONUS * held + (finished ? GATE_BONUS : 0));
    if (finished) {
        finishGate();
        return;
    }
    round++;
    beginPlace();
}

function endPhase() {
    if (state !== 'running') return;
    if (phase === 'place') beginBattle();
    else if (phase === 'battle') beginRepair();
    else checkpoint();
}

/** Whether the player may move on now: never into losing the city. */
function canReady() {
    if (state !== 'running') return false;
    return phase === 'place' || (phase === 'repair' && heldCastles() > 0);
}

function ready() {
    // A second press just after a repair belongs to the repair.
    if (phase === 'place' && watchOf(round) > 1 && phaseTime > PLACE_TIME - 0.4) return;
    if (canReady()) endPhase();
    else if (state === 'running' && phase === 'repair') showBanner('CLOSE A WALL FIRST');
}

const battleWon = () => shipsSpawned >= shipsForRound(round) && !ships.length && !shots.length;

/** Stops play and clears what was in the air. */
function stopPlay(next) {
    state = next;
    ships.length = 0;
    shots.length = 0;
    blasts.length = 0;
    recordBest();
    updateHud();
}

function finishGate() {
    const gate = gateIndex(round);
    if (gate + 1 < GATES.length && reached < gate + 2) {
        reached = gate + 2;
        store.set(REACHED_KEY, String(reached));
    }
    stopPlay(gate + 1 < GATES.length ? 'gate' : 'won');
    showScreen(state);
}

function gameOver() {
    stopPlay('over');
    showScreen('over');
}

function openGate(index) {
    loadGate(index);
    setSeed(runSeed + index); // the map is always the same; the battles are not
    state = 'running';
    round = index * WATCHES + 1;
    beginPlace();
    hideOverlay();
}

/** Starts a run at gate `index`, counted from 0. */
function startGame(index = 0, seed = DEFAULT_SEED) {
    keepUnsignedScore();
    runSeed = seed;
    score = 0;
    openGate(index);
}

function nextGate() {
    if (state === 'gate') openGate(gateIndex(round) + 1);
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showScreen('paused');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'running') return;

    phaseTime -= dt;

    for (const cannon of cannons) {
        if (cannon.cool > 0) cannon.cool = Math.max(0, cannon.cool - dt);
        if (cannon.recoil > 0) cannon.recoil = Math.max(0, cannon.recoil - dt * 4);
    }

    if (banner.t > 0) banner.t -= dt;
    updateShots(dt);
    updateBlasts(dt);
    if (phase === 'battle') updateFleet(dt);

    if (phaseTime <= 0 || (phase === 'battle' && battleWon())) endPhase();
}
