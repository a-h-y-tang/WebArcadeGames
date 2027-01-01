// Promised Land: the rules. Claim the land by fencing off fields while the
// whirlwind, the little foxes and a brushfire try to stop you.
//
// Two coordinate systems do all the work: CELLS (60x60, one byte of `claimed`
// apiece) and the LATTICE POINTS between them, which is where the marker, the foxes
// and every corner of the fence live. A lattice edge is flanked by exactly two cells,
// and that pair decides what may happen on it: see DESIGN.md.
//
// Everything moves through stepGame(), a fixed step at a time, and the state is kept
// at the top level on purpose: the tests drive the game through these names. Nothing
// here draws or touches the page, but for updateHud(), say(), showScreen() and
// hideOverlay() in ui.js.

const CELL = 10;                     // units; draw.js scales them to the screen
const GRID_W = 60;
const GRID_H = 60;
const TOTAL_CELLS = GRID_W * GRID_H;
const DT = 1 / 120;                  // fixed simulation timestep, seconds

const TARGET_PERCENT = 75;           // claimed share that clears a level
const POINTS_PER_CELL = 10;
const LEVEL_BONUS = 1000;
const START_LIVES = 3;

const BOUNDARY_SPEED = 16;           // lattice cells per second
const DRAW_FAST = 16;                // drawing at x1 points
const DRAW_SLOW = 8;                 // drawing at x2 points

const FIRE_DELAY = 0.35;             // seconds of standing still before it lights
const FIRE_SPEED = 6;                // cells per second along the fence
const FIRE_BITE = 0.35;              // cells of reach when it catches up

const WIND_LEN = 56;                 // units, the longest it stretches
const WIND_MIN = WIND_LEN * 0.35;
const WIND_BASE_SPEED = 70;          // units/s at level 1
const WIND_LEVEL_SPEED = 8;          // units/s added per level
const WIND_TRAIL = 28;               // remembered segments, cosmetic only

const FOX_BASE = 2;                  // at level 1
const FOX_MAX = 5;
const FOX_SPEED = 11;                // cells per second
const FOX_TOUCH = 0.7;               // cells of reach
const FOX_STRAIGHT = 0.75;           // chance of ignoring the marker at a junction

// --- state -----------------------------------------------------------------

let state = 'idle';                  // idle | running | paused | levelclear | gameover
let score = 0;
let level = 1;                       // which land, from 1
let lives = START_LIVES;
let best = loadBest();
let reached = loadReached();         // the last land that may be chosen on the menu
let won = false;                     // the game ended with every land claimed
let claimed = new Uint8Array(TOTAL_CELLS);
let natural = new Uint8Array(TOTAL_CELLS); // water and rock: claimed from the start, and not counted
let claimedCells = 0;
let naturalCells = 0;
let groundVersion = 0;               // goes up when the ground changes: draw.js keeps a picture of it
let fence = [];                      // lattice points of the line being drawn
let drawing = false;
let drawMultiplier = 1;              // 2 while the whole fence so far was drawn slowly
let autoRun = true;                  // the animation loop only simulates while true
let deathFlash = 0;                  // seconds of screen flash left, cosmetic
let claimFlash = [];                 // { cells, life } highlights, cosmetic

const player = { px: 0, py: 0, dirx: 0, diry: 0, t: 0, moving: false, slow: false };
// A rigid segment: centre, heading, spin, breathing length, plus the two
// endpoints kept in sync for collision tests and drawing.
const whirlwind = {
    x: 0, y: 0, vx: 0, vy: 0,
    angle: 0, spin: 0, len: WIND_LEN, phase: 0, breath: 0,
    p1: { x: 0, y: 0 },
    p2: { x: 0, y: 0 },
    trail: [],
};
const foxes = [];
const fire = { active: false, idx: 0, t: 0, idle: 0 };

// What the player asks for. `held` has the newest way last. `tap` is a way pressed
// since the marker was last at a lattice point: without it, a tap shorter than one
// cell would be lost.
const steer = { held: [], tap: null, slow: false };
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// A seeded generator, so that a land starts the same way each time.
const RNG_SEED = 20251024;
let rngState = RNG_SEED;
function rand() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
}

// --- the grid --------------------------------------------------------------

function inGrid(cx, cy) {
    return cx >= 0 && cy >= 0 && cx < GRID_W && cy < GRID_H;
}

// Everything outside the grid counts as claimed, which removes the bounds
// checks from movement, flood filling and the whirlwind's bounces.
function isClaimed(cx, cy) {
    return !inGrid(cx, cy) || claimed[cy * GRID_W + cx] === 1;
}

function setClaimed(cx, cy, value) {
    if (!inGrid(cx, cy)) return;
    claimed[cy * GRID_W + cx] = value ? 1 : 0;
    groundVersion++;
}

function recountClaimed() {
    let n = 0;
    for (let i = 0; i < TOTAL_CELLS; i++) if (claimed[i] === 1) n++;
    claimedCells = n;
    groundVersion++;
    return n;
}

/** The share of the land that is yours. Water and rock are left out of the sum. */
function claimedPercent() {
    return ((claimedCells - naturalCells) / (TOTAL_CELLS - naturalCells)) * 100;
}

function cellOf(point) {
    return { cx: Math.floor(point.x / CELL), cy: Math.floor(point.y / CELL) };
}

function cellOpenAt(x, y) {
    return !isClaimed(Math.floor(x / CELL), Math.floor(y / CELL));
}

// The two cells either side of the lattice edge leaving (px, py) in (dx, dy).
function flankCells(px, py, dx, dy) {
    if (dx !== 0) {
        const x = Math.min(px, px + dx);
        return [[x, py - 1], [x, py]];
    }
    const y = Math.min(py, py + dy);
    return [[px - 1, y], [px, y]];
}

function flankClaimed(px, py, dx, dy) {
    const [a, b] = flankCells(px, py, dx, dy);
    return [isClaimed(a[0], a[1]), isClaimed(b[0], b[1])];
}

// A lattice point sits on the edge of our territory when any cell around it is
// claimed. Arriving at one while drawing closes the loop.
function isBoundaryPoint(px, py) {
    return (
        isClaimed(px - 1, py - 1) ||
        isClaimed(px, py - 1) ||
        isClaimed(px - 1, py) ||
        isClaimed(px, py)
    );
}

// An edge with claimed ground on exactly one side: walkable, and the only kind
// of edge a fox ever travels.
function isBorderEdge(px, py, dx, dy) {
    const nx = px + dx;
    const ny = py + dy;
    if (nx < 0 || ny < 0 || nx > GRID_W || ny > GRID_H) return false;
    const [a, b] = flankClaimed(px, py, dx, dy);
    return a !== b;
}

function hasBorderEdge(px, py) {
    return DIRS.some(([dx, dy]) => isBorderEdge(px, py, dx, dy));
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// --- the marker ------------------------------------------------------------

function fenceHas(x, y) {
    return fence.some((p) => p.x === x && p.y === y);
}

// Would leaving in this direction put the marker into open space, i.e. begin a
// line? False on a boundary walk, which is why a frame corner cannot be used to
// start one.
function startsLine(dx, dy) {
    const [a, b] = flankClaimed(player.px, player.py, dx, dy);
    return !a && !b;
}

function canMove(dx, dy) {
    const nx = player.px + dx;
    const ny = player.py + dy;
    if (nx < 0 || ny < 0 || nx > GRID_W || ny > GRID_H) return false;
    const [a, b] = flankClaimed(player.px, player.py, dx, dy);
    if (a && b) return false;                   // solid ground, never passable
    if (drawing) {
        if (fenceHas(nx, ny)) return false;      // no crossing or doubling back
        return !a && !b;                        // a line only runs through open space
    }
    return true;                                // boundary walk, or a new line
}

function beginMove(dx, dy) {
    if (!canMove(dx, dy)) return false;
    if (!drawing && startsLine(dx, dy)) {
        drawing = true;
        fence = [{ x: player.px, y: player.py }];
        drawMultiplier = 2;
        resetFire();
    }
    // Settled a cell at a time, so that it does not matter which key comes up first.
    player.slow = steer.slow;
    if (!player.slow) drawMultiplier = 1;
    player.dirx = dx;
    player.diry = dy;
    player.t = 0;
    player.moving = true;
    return true;
}

// Land on the lattice point the marker was heading for.
function arrive() {
    player.px += player.dirx;
    player.py += player.diry;
    player.t = 0;
    player.moving = false;
    if (drawing) {
        fence.push({ x: player.px, y: player.py });
        if (isBoundaryPoint(player.px, player.py)) closeLoop();
    }
}

// One instantaneous lattice step. The tests drive the marker with this.
function tryStep(dx, dy) {
    if (!beginMove(dx, dy)) return false;
    arrive();
    return true;
}

function setPlayerAt(px, py) {
    player.px = px;
    player.py = py;
    player.dirx = 0;
    player.diry = 0;
    player.t = 0;
    player.moving = false;
    drawing = false;
    fence = [];
    resetFire();
}

function playerLattice() {
    return { x: player.px + player.dirx * player.t, y: player.py + player.diry * player.t };
}

function playerPos() {
    const l = playerLattice();
    return { x: l.x * CELL, y: l.y * CELL };
}

// The walkable boundary point furthest from everything in `avoid`, which is
// how both the marker and a stranded fox find somewhere fair to reappear.
function farthestBoundaryPoint(avoid) {
    let bestPoint = { px: 1, py: 1 };
    let bestScore = -1;
    for (let py = 0; py <= GRID_H; py++) {
        for (let px = 0; px <= GRID_W; px++) {
            if (!hasBorderEdge(px, py)) continue;
            let near = GRID_W + GRID_H;
            for (const a of avoid) near = Math.min(near, Math.hypot(a.x - px, a.y - py));
            if (near > bestScore) {
                bestScore = near;
                bestPoint = { px, py };
            }
        }
    }
    return bestPoint;
}

// Where the marker reappears after a death, and where it is nudged to when a
// claim fills in the ground it was standing on.
function findSafePoint() {
    return farthestBoundaryPoint(foxes.map(foxLattice));
}

function ensurePlayerFree() {
    if (hasBorderEdge(player.px, player.py)) return;
    const p = findSafePoint();
    setPlayerAt(p.px, p.py);
}

// --- claiming --------------------------------------------------------------

// Key for the lattice edge between two neighbouring cells, used to make the
// fence a wall that the flood fill cannot step through.
function edgeKeyBetween(cx, cy, nx, ny) {
    if (cy === ny) return 'v:' + Math.max(cx, nx) + ',' + cy;
    return 'h:' + cx + ',' + Math.max(cy, ny);
}

function fenceEdgeKeys() {
    const keysOut = new Set();
    for (let i = 0; i < fence.length - 1; i++) {
        const a = fence[i];
        const b = fence[i + 1];
        if (a.y === b.y) keysOut.add('h:' + Math.min(a.x, b.x) + ',' + a.y);
        else keysOut.add('v:' + a.x + ',' + Math.min(a.y, b.y));
    }
    return keysOut;
}

// Flood fill the open cells with the fence acting as a wall, then claim every
// region that does not hold the whirlwind.
function closeLoop() {
    const walls = fenceEdgeKeys();
    const seen = new Int8Array(TOTAL_CELLS);
    const spared = new Set();
    for (const p of [whirlwind.p1, whirlwind.p2, { x: (whirlwind.p1.x + whirlwind.p2.x) / 2, y: (whirlwind.p1.y + whirlwind.p2.y) / 2 }]) {
        const c = cellOf(p);
        if (inGrid(c.cx, c.cy)) spared.add(c.cy * GRID_W + c.cx);
    }

    let gained = 0;
    const gainedCells = [];
    for (let start = 0; start < TOTAL_CELLS; start++) {
        if (seen[start] || claimed[start] === 1) continue;
        const region = [];
        const queue = [start];
        seen[start] = 1;
        let holdsWhirlwind = false;
        while (queue.length) {
            const at = queue.pop();
            region.push(at);
            if (spared.has(at)) holdsWhirlwind = true;
            const cx = at % GRID_W;
            const cy = (at - cx) / GRID_W;
            for (const [dx, dy] of DIRS) {
                const nx = cx + dx;
                const ny = cy + dy;
                if (!inGrid(nx, ny)) continue;
                const ni = ny * GRID_W + nx;
                if (seen[ni] || claimed[ni] === 1) continue;
                if (walls.has(edgeKeyBetween(cx, cy, nx, ny))) continue;
                seen[ni] = 1;
                queue.push(ni);
            }
        }
        if (!holdsWhirlwind) {
            for (const i of region) claimed[i] = 1;
            gained += region.length;
            gainedCells.push(...region);
        }
    }

    fence = [];
    drawing = false;
    resetFire();

    if (gained > 0) {
        const points = gained * POINTS_PER_CELL * drawMultiplier;
        claimedCells += gained;
        groundVersion++;
        score += points;
        claimFlash.push({ cells: gainedCells, life: 0.45 });
        say(`${points} points${drawMultiplier > 1 ? ', doubled for a slow fence' : ''}`);
    }
    ensurePlayerFree();

    if (claimedPercent() >= TARGET_PERCENT) clearLevel();
    updateHud();
}

// --- the whirlwind ---------------------------------------------------------------

// The whirlwind is a rigid segment: a drifting centre, a spin and a breathing
// length. Keeping it rigid means a single test — are both ends on open ground? —
// decides whether a frame is allowed, so it can never end up inside claimed
// territory and can never stretch past WIND_LEN.

function whirlwindSpeed() {
    return WIND_BASE_SPEED + (level - 1) * WIND_LEVEL_SPEED;
}

function whirlwindEnd(cx, cy, angle, len, side) {
    return { x: cx + Math.cos(angle) * len * 0.5 * side, y: cy + Math.sin(angle) * len * 0.5 * side };
}

function syncWhirlwindEnds() {
    const a = whirlwindEnd(whirlwind.x, whirlwind.y, whirlwind.angle, whirlwind.len, -1);
    const b = whirlwindEnd(whirlwind.x, whirlwind.y, whirlwind.angle, whirlwind.len, 1);
    whirlwind.p1.x = a.x;
    whirlwind.p1.y = a.y;
    whirlwind.p2.x = b.x;
    whirlwind.p2.y = b.y;
}

function endsOpen(cx, cy, angle, len) {
    const a = whirlwindEnd(cx, cy, angle, len, -1);
    const b = whirlwindEnd(cx, cy, angle, len, 1);
    return cellOpenAt(a.x, a.y) && cellOpenAt(b.x, b.y);
}

// Place it across two points and leave it completely still, which is
// what the tests use to put it somewhere known.
function setWhirlwind(x1, y1, x2, y2) {
    whirlwind.x = (x1 + x2) / 2;
    whirlwind.y = (y1 + y2) / 2;
    whirlwind.len = Math.hypot(x2 - x1, y2 - y1);
    whirlwind.angle = Math.atan2(y2 - y1, x2 - x1);
    whirlwind.vx = 0;
    whirlwind.vy = 0;
    whirlwind.spin = 0;
    whirlwind.breath = 0;
    whirlwind.phase = 0;
    whirlwind.trail.length = 0;
    syncWhirlwindEnds();
}

function stepWhirlwind(dt) {
    let len = whirlwind.len;
    if (whirlwind.breath !== 0) {
        whirlwind.phase += whirlwind.breath * dt;
        len = WIND_MIN + (WIND_LEN - WIND_MIN) * (0.5 + 0.5 * Math.sin(whirlwind.phase));
    }
    const nx = whirlwind.x + whirlwind.vx * dt;
    const ny = whirlwind.y + whirlwind.vy * dt;
    const na = whirlwind.angle + whirlwind.spin * dt;

    if (endsOpen(nx, ny, na, len)) {
        whirlwind.x = nx;
        whirlwind.y = ny;
        whirlwind.angle = na;
        whirlwind.len = len;
    } else if (endsOpen(nx, ny, whirlwind.angle, whirlwind.len)) {
        whirlwind.x = nx;                     // the drift is fine, the turn was not
        whirlwind.y = ny;
    } else {
        // Turn back the way it came with a small random kick, so it never
        // settles into an orbit and never grinds against a wall.
        const speed = Math.hypot(whirlwind.vx, whirlwind.vy) || whirlwindSpeed();
        const away = Math.atan2(whirlwind.y - ny, whirlwind.x - nx) + (rand() - 0.5) * 1.2;
        whirlwind.vx = Math.cos(away) * speed;
        whirlwind.vy = Math.sin(away) * speed;
        whirlwind.spin = -whirlwind.spin;
    }

    syncWhirlwindEnds();
    whirlwind.trail.push({ x1: whirlwind.p1.x, y1: whirlwind.p1.y, x2: whirlwind.p2.x, y2: whirlwind.p2.y });
    if (whirlwind.trail.length > WIND_TRAIL) whirlwind.trail.shift();
}

function orient(a, b, c) {
    return Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
}

function onSegment(a, b, c) {
    return (
        Math.min(a.x, b.x) - 0.0001 <= c.x && c.x <= Math.max(a.x, b.x) + 0.0001 &&
        Math.min(a.y, b.y) - 0.0001 <= c.y && c.y <= Math.max(a.y, b.y) + 0.0001
    );
}

function segIntersect(a, b, c, d) {
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    if (o1 !== o2 && o3 !== o4) return true;
    return (
        (o1 === 0 && onSegment(a, b, c)) ||
        (o2 === 0 && onSegment(a, b, d)) ||
        (o3 === 0 && onSegment(c, d, a)) ||
        (o4 === 0 && onSegment(c, d, b))
    );
}

// Pixel-space points of the line being drawn, including the part under the
// marker as it moves.
function fencePixels() {
    const pts = fence.map((p) => ({ x: p.x * CELL, y: p.y * CELL }));
    if (player.moving) pts.push(playerPos());
    return pts;
}

function whirlwindHitsFence() {
    if (!drawing || fence.length === 0) return false;
    const pts = fencePixels();
    for (let i = 0; i < pts.length - 1; i++) {
        if (segIntersect(whirlwind.p1, whirlwind.p2, pts[i], pts[i + 1])) return true;
    }
    // A stationary marker is a zero-length segment, so check the point itself.
    return pointNearSegment(playerPos(), whirlwind.p1, whirlwind.p2) < CELL * 0.5;
}

function pointNearSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

// --- foxes -----------------------------------------------------------------

function makeFox(px, py, dirx, diry) {
    return { px, py, dirx, diry, t: 0, speed: FOX_SPEED };
}

function foxLattice(s) {
    return { x: s.px + s.dirx * s.t, y: s.py + s.diry * s.t };
}

function foxPos(s) {
    const l = foxLattice(s);
    return { x: l.x * CELL, y: l.y * CELL };
}

// Picks the next edge at a lattice point: keep going straight most of the time,
// otherwise close on the marker. Claiming land rewrites the boundary under a
// fox's feet, so a stranded one is moved somewhere legal.
function steerFox(s) {
    const open = DIRS.filter(([dx, dy]) => isBorderEdge(s.px, s.py, dx, dy));
    let choices = open.filter(([dx, dy]) => !(dx === -s.dirx && dy === -s.diry));
    if (!choices.length) choices = open;
    if (!choices.length) {
        const p = farthestBoundaryPoint([playerLattice()]);
        s.px = p.px;
        s.py = p.py;
        s.t = 0;
        const first = DIRS.find(([dx, dy]) => isBorderEdge(s.px, s.py, dx, dy)) || [0, 0];
        s.dirx = first[0];
        s.diry = first[1];
        return;
    }
    const straight = choices.find(([dx, dy]) => dx === s.dirx && dy === s.diry);
    let pick;
    if (straight && rand() < FOX_STRAIGHT) {
        pick = straight;
    } else {
        const goal = playerLattice();
        pick = choices[0];
        let bestDist = Infinity;
        for (const [dx, dy] of choices) {
            const d = Math.hypot(s.px + dx - goal.x, s.py + dy - goal.y);
            if (d < bestDist) {
                bestDist = d;
                pick = [dx, dy];
            }
        }
    }
    s.dirx = pick[0];
    s.diry = pick[1];
}

function stepFox(s, dt) {
    if (!isBorderEdge(s.px, s.py, s.dirx, s.diry)) {
        s.t = 0;
        steerFox(s);
        if (!isBorderEdge(s.px, s.py, s.dirx, s.diry)) return;
    }
    s.t += s.speed * dt;
    while (s.t >= 1) {
        s.t -= 1;
        s.px += s.dirx;
        s.py += s.diry;
        steerFox(s);
        if (!isBorderEdge(s.px, s.py, s.dirx, s.diry)) {
            s.t = 0;
            break;
        }
    }
}

function foxTouchesPlayer() {
    const p = playerLattice();
    return foxes.some((s) => {
        const l = foxLattice(s);
        return Math.hypot(l.x - p.x, l.y - p.y) <= FOX_TOUCH;
    });
}

// --- the brushfire --------------------------------------------------------------

function resetFire() {
    fire.active = false;
    fire.idx = 0;
    fire.t = 0;
    fire.idle = 0;
}

function fireLattice() {
    if (!fence.length) return playerLattice();
    if (fire.idx >= fence.length - 1) {
        const a = fence[fence.length - 1];
        const b = playerLattice();
        const k = Math.min(1, fire.t);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    const a = fence[fire.idx];
    const b = fence[fire.idx + 1];
    return { x: a.x + (b.x - a.x) * fire.t, y: a.y + (b.y - a.y) * fire.t };
}

function stepFire(dt) {
    if (!drawing) {
        resetFire();
        return false;
    }
    if (player.moving) {
        fire.idle = 0;
        return false;
    }
    fire.idle += dt;
    if (!fire.active) {
        if (fire.idle < FIRE_DELAY) return false;
        fire.active = true;
    }
    fire.t += FIRE_SPEED * dt;
    while (fire.t >= 1 && fire.idx < fence.length - 1) {
        fire.t -= 1;
        fire.idx++;
    }
    if (fire.idx >= fence.length - 1 && fire.t >= 1) return true;
    const f = fireLattice();
    const p = playerLattice();
    return Math.hypot(f.x - p.x, f.y - p.y) <= FIRE_BITE;
}

// --- level life cycle ------------------------------------------------------

const FOX_SPAWNS = [
    [1, 1, 1, 0],
    [GRID_W - 1, GRID_H - 1, -1, 0],
    [GRID_W - 1, 1, 0, 1],
    [1, GRID_H - 1, 0, -1],
    [1, Math.floor(GRID_H / 2), 0, 1],
];

const foxCount = () => Math.min(FOX_BASE + level - 1, FOX_MAX);

/** The point of the edge nearest to (px, py), which water or rock may have covered. */
function nearestBorderPoint(px, py) {
    let found = null;
    let gap = Infinity;
    for (let y = 0; y <= GRID_H; y++) {
        for (let x = 0; x <= GRID_W; x++) {
            const d = Math.hypot(x - px, y - py);
            if (d < gap && hasBorderEdge(x, y)) {
                gap = d;
                found = { px: x, py: y };
            }
        }
    }
    return found;
}

/** Owns the border, and takes the land's water and rock out of play. */
function layGround() {
    claimed = new Uint8Array(TOTAL_CELLS);
    natural = new Uint8Array(TOTAL_CELLS);
    for (const { rect: [x0, x1, y0, y1] } of LANDS[level - 1].ground) {
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) natural[y * GRID_W + x] = 1;
        }
    }
    naturalCells = natural.reduce((sum, n) => sum + n, 0);
    for (let y = 0; y < GRID_H; y++) {
        for (let x = 0; x < GRID_W; x++) {
            const border = x === 0 || y === 0 || x === GRID_W - 1 || y === GRID_H - 1;
            if (border || natural[y * GRID_W + x]) setClaimed(x, y, true);
        }
    }
    recountClaimed();
}

function resetLevel() {
    rngState = RNG_SEED + (level - 1) * 7919;
    layGround();

    const from = nearestBorderPoint(GRID_W / 2, 1);
    setPlayerAt(from.px, from.py);
    drawMultiplier = 1;
    claimFlash = [];
    deathFlash = 0;

    const cx = (GRID_W / 2) * CELL;
    const cy = (GRID_H / 2) * CELL;
    setWhirlwind(cx - WIND_LEN / 2, cy, cx + WIND_LEN / 2, cy);
    const heading = rand() * Math.PI * 2;
    whirlwind.vx = Math.cos(heading) * whirlwindSpeed();
    whirlwind.vy = Math.sin(heading) * whirlwindSpeed();
    whirlwind.spin = (rand() < 0.5 ? -1 : 1) * 1.4;
    whirlwind.breath = 0.9;
    whirlwind.phase = rand() * Math.PI * 2;

    foxes.length = 0;
    for (const [px, py, dx, dy] of FOX_SPAWNS.slice(0, foxCount())) {
        const at = nearestBorderPoint(px, py);
        foxes.push(makeFox(at.px, at.py, dx, dy));
    }
    updateHud();
}

function enterLevel(n) {
    level = n;
    resetLevel();
    steerClear();
    state = 'running';
    hideOverlay();
    say(`${LANDS[level - 1].name}: claim ${TARGET_PERCENT}% of the land`);
}

function startGame(from = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterLevel(from);
}

function nextLevel() {
    enterLevel(level + 1);
}

function clearLevel() {
    score += LEVEL_BONUS;
    if (level === LANDS.length) {
        endGame(true);
        return;
    }
    reached = Math.max(reached, level + 1);
    saveReached(reached);
    state = 'levelclear';
    showScreen('clear');
}

const CAUSES = {
    whirlwind: 'The whirlwind crossed your fence',
    fox: 'A fox caught you',
    fire: 'The brushfire reached you: keep moving while you fence',
};

/** Loses a life and the fence in hand. `cause` is one of CAUSES. */
function killPlayer(cause) {
    lives--;
    drawing = false;
    fence = [];
    resetFire();
    deathFlash = 0.5;
    if (lives <= 0) {
        lives = 0;
        endGame(false, CAUSES[cause]);
    } else {
        const p = findSafePoint();
        setPlayerAt(p.px, p.py);
        say(CAUSES[cause]);
    }
    updateHud();
}

function endGame(victory, why = '') {
    state = 'gameover';
    won = victory;
    showScreen(victory ? 'won' : 'over', why);
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

// --- steering --------------------------------------------------------------

function press(way) {
    if (!steer.held.includes(way)) steer.held.push(way);
    steer.tap = way;
}

function release(way) {
    steer.held = steer.held.filter((w) => w !== way);
}

/** Forgets every way asked for. Slow is left alone: its key may still be down. */
function steerClear() {
    steer.held = [];
    steer.tap = null;
}

/** The way to leave the lattice point the marker is on: the newest asked for that is open. */
function nextWay() {
    const tries = [steer.tap, ...steer.held.slice().reverse()];
    steer.tap = null;
    const way = tries.find((w) => w && canMove(...WAYS[w]));
    return way ? WAYS[way] : null;
}

// --- the simulation --------------------------------------------------------

function stepPlayer(dt) {
    if (!player.moving) {
        const way = nextWay();
        if (!way) return;
        beginMove(...way);
    }
    const speed = drawing ? (player.slow ? DRAW_SLOW : DRAW_FAST) : BOUNDARY_SPEED;
    player.t += speed * dt;
    if (player.t < 1) return;
    const over = player.t - 1;
    arrive();
    if (state !== 'running') return;
    const way = nextWay();
    if (way) {
        beginMove(...way);
        player.t = over;
    }
}

function stepGame(dt) {
    if (state !== 'running') return;

    stepPlayer(dt);
    if (state !== 'running') return;

    if (stepFire(dt)) {
        killPlayer('fire');
        return;
    }

    stepWhirlwind(dt);
    if (whirlwindHitsFence()) {
        killPlayer('whirlwind');
        return;
    }

    for (const f of foxes) stepFox(f, dt);
    if (foxTouchesPlayer()) {
        killPlayer('fox');
        return;
    }

    for (const f of claimFlash) f.life -= dt;
    claimFlash = claimFlash.filter((f) => f.life > 0);
    deathFlash = Math.max(0, deathFlash - dt);
}
