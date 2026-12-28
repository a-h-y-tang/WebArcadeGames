/*
 * Rally Chase — drive a cart through the wilderness, gather each tribe's
 * banners, and shake off the raiders with dust. See DESIGN.md for the design.
 *
 * The code keeps the plain names the game was first written with: `car` is the
 * cart, `fuel` the water, `smoke` the dust, `enemies` the raiders and `flags`
 * the banners.
 *
 * Everything here is declared at the top level on purpose: the Playwright specs
 * drive the simulation through `step(dt)` and read the world state directly off
 * `window`, so there is no module wrapper and no build step.
 */

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
var CELL = 40;
var COLS = 21;
var ROWS = 15;
var WORLD_W = COLS * CELL; // 840
var WORLD_H = ROWS * CELL; // 600
var VIEW_W = 560;
var VIEW_H = 480;
var RADAR_W = 160;
var STRIP_H = 104; // the map strip above the road in a tall window
// The board in game units: 720x480 with the map beside the road, or 560x584
// with the map above it. fitBoard() picks whichever comes out larger.
var CANVAS_W = VIEW_W + RADAR_W;
var CANVAS_H = VIEW_H;
var tall = false;
var viewScale = 1; // canvas pixels per game unit
var cssScale = 1; // CSS pixels per game unit

var START = { col: 12, row: 6 };
var ENEMY_STARTS = [
    [3, 3],
    [18, 3],
    [3, 12],
    [18, 12],
    [9, 12],
    [15, 3],
];

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------
var CAR_SPEED = 120; // px/s with fuel in the tank
var EMPTY_FACTOR = 0.55; // speed multiplier once the tank is dry
var ENEMY_BASE_SPEED = 84;
var ENEMY_LEVEL_SPEED = 2.4; // reaches the cap on the twelfth stage
var ENEMY_SPEED_CAP = CAR_SPEED * 0.92;

var FUEL_MAX = 100;
var FUEL_DRAIN = 2.2; // units per second
var SMOKE_COST = 6;
var SMOKE_LIFE = 4; // seconds
var SMOKE_RADIUS = 24;
var SPIN_TIME = 3; // seconds a raider is lost in the dust
var FLANK_CELLS = 3; // how far ahead of the cart a flanking raider aims

var FLAG_COUNT = 10;
var FLAG_VALUE = 100;
var SPIN_VALUE = 200;
var FUEL_FLAG_REFILL = 40;
var FUEL_BONUS_PER_UNIT = 10;
var MAX_MULTIPLIER = 4;

var CRASH_RADIUS = 28;
var GRACE_TIME = 1.5; // seconds the pursuers hold after a start or a respawn
var FIRST_RIDERS = 3; // this many raiders set off together
var RIDE_GAP = 5; // seconds between each raider after those
var HUNT_TIME = 9; // seconds the raiders follow the cart, then
var LOST_TIME = 4; // seconds they lose the trail and ride for home
var DEATH_TIME = 1.5; // seconds
var CLEAR_TIME = 2.0; // seconds
var START_LIVES = 3;
var RESULT_GRACE = 0.5; // seconds a result stays up before a key can leave it

var BEST_KEY = 'rallychase-best';
var UNLOCKED_KEY = 'rallychase-unlocked';

// ---------------------------------------------------------------------------
// The twelve stages: the tribes in the marching order of Numbers 2, three to
// each side of the camp. Each side has its own country and time of day.
// `raiders` is how many ride, `closed` how many roads are blocked off.
// `seed` picks a circuit other than the stage's own number would give; these were
// chosen by simulation so that the stages get harder steadily (see DESIGN.md).
// ---------------------------------------------------------------------------
var LANDS = {
    east: { ground: '#cfa46c', speck: '#b98d57', rock: '#7b5236', top: '#a27350', shade: '#573823' },
    south: { ground: '#dcbf90', speck: '#c5a673', rock: '#9c4f38', top: '#c67657', shade: '#6d3425' },
    west: { ground: '#b99a62', speck: '#a3854f', rock: '#4a6a3c', top: '#709455', shade: '#314a28' },
    north: { ground: '#5a6488', speck: '#4c5577', rock: '#232a47', top: '#3f4a75', shade: '#161b31' },
};
var STAGES = [
    { name: 'Judah', side: 'east', color: '#8e5bd6', raiders: 3, closed: 0, verse: 'Numbers 2:3' },
    { name: 'Issachar', side: 'east', color: '#5a62d8', raiders: 3, closed: 2, verse: 'Numbers 2:5' },
    { name: 'Zebulun', side: 'east', color: '#f4f1e6', raiders: 4, closed: 3, verse: 'Numbers 2:7', seed: 23 },
    { name: 'Reuben', side: 'south', color: '#d9447a', raiders: 4, closed: 3, verse: 'Numbers 2:10', seed: 84 },
    { name: 'Simeon', side: 'south', color: '#2f9e5b', raiders: 4, closed: 4, verse: 'Numbers 2:12' },
    { name: 'Gad', side: 'south', color: '#737d88', raiders: 4, closed: 5, verse: 'Numbers 2:14', seed: 46 },
    { name: 'Ephraim', side: 'west', color: '#e87a2c', raiders: 5, closed: 5, verse: 'Numbers 2:18', seed: 167 },
    { name: 'Manasseh', side: 'west', color: '#7d3f98', raiders: 5, closed: 6, verse: 'Numbers 2:20' },
    { name: 'Benjamin', side: 'west', color: '#c9a5f5', raiders: 5, closed: 6, verse: 'Numbers 2:22' },
    { name: 'Dan', side: 'north', color: '#25b5a8', raiders: 5, closed: 7, verse: 'Numbers 2:25', seed: 30 },
    { name: 'Asher', side: 'north', color: '#c8d94e', raiders: 6, closed: 7, verse: 'Numbers 2:27', seed: 91 },
    { name: 'Naphtali', side: 'north', color: '#f29cbc', raiders: 6, closed: 8, verse: 'Numbers 2:29', seed: 52 },
];

// ---------------------------------------------------------------------------
// World state
// ---------------------------------------------------------------------------
var canvas = document.getElementById('canvas');
var ctx = canvas.getContext('2d');

var maze = [];
var flags = [];
var enemies = [];
var smokes = [];
var car = null;
var camera = { x: 0, y: 0 };

var state = 'idle'; // idle | running | paused | dying | levelclear | over | won
var score = 0;
var lives = START_LIVES;
var level = 1;
var fuel = FUEL_MAX;
var flagMultiplier = 1;
var best = 0;
var unlocked = 1; // the furthest tribe opened, saved between visits
var chosen = 1; // the tribe the next game starts with
var deathTimer = 0;
var clearTimer = 0;
var graceTimer = 0;
var huntClock = 0; // seconds the raiders have been riding, on this life
var resultTimer = 0;
var elapsed = 0; // drives the cosmetic animation only
var popups = []; // rising score text, cosmetic

var el = {
    score: document.getElementById('score'),
    level: document.getElementById('level'),
    lives: document.getElementById('lives'),
    flags: document.getElementById('flags'),
    fuel: document.getElementById('fuel'),
    best: document.getElementById('best'),
    overlay: document.getElementById('overlay'),
    title: document.getElementById('overlay-title'),
    overlayScore: document.getElementById('overlay-score'),
    sub: document.getElementById('overlay-sub'),
    start: document.getElementById('btn-start'),
    picker: document.getElementById('picker'),
    prev: document.getElementById('btn-prev'),
    next: document.getElementById('btn-next'),
    pickName: document.getElementById('pick-name'),
    pickNote: document.getElementById('pick-note'),
    game: document.querySelector('.game'),
    wrap: document.querySelector('.board-wrap'),
};

// ---------------------------------------------------------------------------
// Grid helpers
// ---------------------------------------------------------------------------
function cellCenterX(col) {
    return col * CELL + CELL / 2;
}

function cellCenterY(row) {
    return row * CELL + CELL / 2;
}

function isOpen(col, row) {
    if (col < 0 || row < 0 || col >= COLS || row >= ROWS) return false;
    return maze[row][col];
}

// Small deterministic PRNG so a level's circuit and flag layout are identical
// on every run — which is what makes the specs able to assert on them.
function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Level construction
// ---------------------------------------------------------------------------
function buildMaze(rnd) {
    maze = [];
    for (var r = 0; r < ROWS; r++) {
        var line = [];
        for (var c = 0; c < COLS; c++) {
            var border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
            // Corridors run along every third column and every third row, which
            // leaves 2x2 blocks between them and keeps the whole grid connected.
            line.push(!border && (c % 3 === 0 || r % 3 === 0));
        }
        maze.push(line);
    }
    // Opening extra cells can never disconnect the grid, so the alcoves and
    // dead ends below are safe to carve at random.
    for (var r2 = 1; r2 < ROWS - 1; r2++) {
        for (var c2 = 1; c2 < COLS - 1; c2++) {
            if (!maze[r2][c2] && rnd() < 0.12) maze[r2][c2] = true;
        }
    }
}

// Later stages block some of the roads between crossings. A road is only
// blocked if every crossing keeps two ways out and all of them stay joined up,
// so there is never a crossing where the cart can be cornered.
function closeRoads(rnd, count) {
    var links = [];
    for (var c = 3; c <= 18; c += 3) {
        for (var r = 3; r <= 12; r += 3) {
            if (c < 18) links.push({ c: c, r: r, dx: 1, dy: 0 });
            if (r < 12) links.push({ c: c, r: r, dx: 0, dy: 1 });
        }
    }
    shuffle(links, rnd);
    var closed = 0;
    for (var i = 0; i < links.length && closed < count; i++) {
        links[i].closed = true;
        if (crossingsAreFine(links)) closed++;
        else links[i].closed = false;
    }
    links.forEach(function (l) {
        if (!l.closed) return;
        maze[l.r + l.dy][l.c + l.dx] = false;
        maze[l.r + 2 * l.dy][l.c + 2 * l.dx] = false;
    });
    // An alcove between blocked roads may now be cut off: fill it in.
    var seen = reachable();
    for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
            if (!seen[x + ',' + y]) maze[y][x] = false;
        }
    }
}

function crossingsAreFine(links) {
    var joined = {};
    links.forEach(function (l) {
        if (l.closed) return;
        var a = l.c + ',' + l.r;
        var b = l.c + 3 * l.dx + ',' + (l.r + 3 * l.dy);
        (joined[a] = joined[a] || []).push(b);
        (joined[b] = joined[b] || []).push(a);
    });
    var names = Object.keys(joined);
    if (names.length < 24) return false;
    var seen = { '3,3': true };
    var queue = ['3,3'];
    while (queue.length) {
        joined[queue.pop()].forEach(function (n) {
            if (!seen[n]) {
                seen[n] = true;
                queue.push(n);
            }
        });
    }
    return names.every(function (n) {
        return seen[n] && joined[n].length >= 2;
    });
}

function reachable() {
    var seen = {};
    seen[START.col + ',' + START.row] = true;
    var queue = [[START.col, START.row]];
    while (queue.length) {
        var at = queue.pop();
        for (var i = 0; i < DIR_ORDER.length; i++) {
            var c = at[0] + DIR_ORDER[i].x;
            var r = at[1] + DIR_ORDER[i].y;
            if (!isOpen(c, r) || seen[c + ',' + r]) continue;
            seen[c + ',' + r] = true;
            queue.push([c, r]);
        }
    }
    return seen;
}

// Fisher-Yates with the seeded generator.
function shuffle(list, rnd) {
    for (var i = list.length - 1; i > 0; i--) {
        var j = Math.floor(rnd() * (i + 1));
        var tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
    }
}

function placeFlags(rnd) {
    var cells = [];
    for (var r = 1; r < ROWS - 1; r++) {
        for (var c = 1; c < COLS - 1; c++) {
            if (!maze[r][c]) continue;
            var nearStart = Math.abs(c - START.col) <= 2 && Math.abs(r - START.row) <= 2;
            if (nearStart) continue;
            cells.push({ col: c, row: r });
        }
    }
    shuffle(cells, rnd);
    flags = cells.slice(0, FLAG_COUNT).map(function (cell, idx) {
        var kind = 'flag';
        if (idx === 2) kind = 'special';
        else if (idx === 5) kind = 'fuel';
        return { col: cell.col, row: cell.row, kind: kind, taken: false };
    });
}

// The table row for a stage; numbers past either end use the nearest one.
function stageAt(lvl) {
    return STAGES[Math.max(1, Math.min(STAGES.length, lvl)) - 1];
}

function buildLevel(lvl) {
    level = lvl;
    var rnd = mulberry32((stageAt(lvl).seed || lvl) * 7919 + 13);
    buildMaze(rnd);
    if (stageAt(lvl).closed) closeRoads(rnd, stageAt(lvl).closed);
    placeFlags(rnd);
    flagMultiplier = 1;
    smokes = [];
    popups = [];
}

function flagsLeft() {
    return flags.filter(function (f) {
        return !f.taken;
    }).length;
}

// ---------------------------------------------------------------------------
// Entities
// ---------------------------------------------------------------------------
function makeEntity(col, row) {
    return {
        col: col,
        row: row,
        x: cellCenterX(col),
        y: cellCenterY(row),
        dir: { x: 0, y: 0 },
        want: { x: 0, y: 0 },
        target: null,
        moving: false,
        facing: 0,
    };
}

function placeCar(col, row) {
    car.col = col;
    car.row = row;
    car.x = cellCenterX(col);
    car.y = cellCenterY(row);
    car.dir = { x: 0, y: 0 };
    car.want = { x: 0, y: 0 };
    car.target = null;
    car.moving = false;
    return car;
}

function spawnEnemy(col, row) {
    var e = makeEntity(col, row);
    e.state = 'active';
    e.spin = 0;
    e.wait = 0;
    e.home = { x: e.x, y: e.y };
    e.tint = enemies.length % 3;
    enemies.push(e);
    return e;
}

function spawnEnemies() {
    enemies = [];
    var n = enemyCount(level);
    for (var i = 0; i < n; i++) {
        var start = ENEMY_STARTS[i % ENEMY_STARTS.length];
        var e = spawnEnemy(start[0], start[1]);
        e.wait = Math.max(0, i - FIRST_RIDERS + 1) * RIDE_GAP;
    }
}

function enemyCount(lvl) {
    return stageAt(lvl === undefined ? level : lvl).raiders;
}

function enemySpeed() {
    return Math.min(ENEMY_SPEED_CAP, ENEMY_BASE_SPEED + (level - 1) * ENEMY_LEVEL_SPEED);
}

function carSpeed() {
    return fuel > 0 ? CAR_SPEED : CAR_SPEED * EMPTY_FACTOR;
}

// ---------------------------------------------------------------------------
// Corridor movement
//
// Entities live on cell centres: they pick a neighbouring cell as a target and
// slide to it, and only at a centre can they change direction. Reversing is the
// one exception — it just swaps the target back to the cell behind them.
// ---------------------------------------------------------------------------
function applyWant(e) {
    var w = e.want;
    if ((w.x || w.y) && isOpen(e.col + w.x, e.row + w.y)) {
        e.dir = { x: w.x, y: w.y };
    }
}

function tryReverse(e) {
    if (!e.target) return;
    var w = e.want;
    if ((w.x || w.y) && w.x === -e.dir.x && w.y === -e.dir.y) {
        // e.col/e.row is the cell last left. Heading away from it, turning round
        // means going back there; already heading back, it means the next cell on.
        var goingBack = e.target.c === e.col && e.target.r === e.row;
        e.dir = { x: w.x, y: w.y };
        e.target = goingBack ? { c: e.col + w.x, r: e.row + w.y } : { c: e.col, r: e.row };
    }
}

function moveEntity(e, dist, choose) {
    tryReverse(e);
    var guard = 0;
    while (dist > 1e-9 && guard++ < 64) {
        if (!e.target) {
            if (choose) choose(e);
            applyWant(e);
            if ((e.dir.x || e.dir.y) && isOpen(e.col + e.dir.x, e.row + e.dir.y)) {
                e.target = { c: e.col + e.dir.x, r: e.row + e.dir.y };
            } else {
                e.moving = false;
                return;
            }
        }
        var tx = cellCenterX(e.target.c);
        var ty = cellCenterY(e.target.r);
        var d = Math.abs(tx - e.x) + Math.abs(ty - e.y);
        if (d <= dist) {
            e.x = tx;
            e.y = ty;
            e.col = e.target.c;
            e.row = e.target.r;
            e.target = null;
            dist -= d;
        } else {
            e.x += e.dir.x * dist;
            e.y += e.dir.y * dist;
            dist = 0;
        }
        e.moving = true;
        if (e.dir.x || e.dir.y) e.facing = Math.atan2(e.dir.y, e.dir.x);
    }
}

// Pursuit: of the open directions out of this cell (never a reverse unless the
// cell is a dead end) take the one that most reduces the distance to the car.
var DIR_ORDER = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
];

// Most raiders make for the cart itself. From the fourth stage on, one in three
// makes for the road ahead of it instead, so they do not all ride in one line.
// Now and then they all lose the trail and head back where they came from,
// which gives the player room to breathe.
function raidersLost() {
    return huntClock % (HUNT_TIME + LOST_TIME) >= HUNT_TIME;
}

function chaseTarget(e) {
    if (raidersLost()) return e.home;
    if (e.tint !== 1 || level < 4 || !car.moving) return { x: car.x, y: car.y };
    return { x: car.x + car.dir.x * FLANK_CELLS * CELL, y: car.y + car.dir.y * FLANK_CELLS * CELL };
}

function chooseChaseDir(e) {
    var goal = chaseTarget(e);
    var options = [];
    for (var i = 0; i < DIR_ORDER.length; i++) {
        var d = DIR_ORDER[i];
        if (!isOpen(e.col + d.x, e.row + d.y)) continue;
        var reverse = d.x === -e.dir.x && d.y === -e.dir.y && (e.dir.x || e.dir.y);
        options.push({ dir: d, reverse: reverse });
    }
    if (!options.length) return;
    var forward = options.filter(function (o) {
        return !o.reverse;
    });
    var pool = forward.length ? forward : options;
    var bestOption = null;
    var bestDist = Infinity;
    for (var j = 0; j < pool.length; j++) {
        var dir = pool[j].dir;
        var nx = cellCenterX(e.col + dir.x);
        var ny = cellCenterY(e.row + dir.y);
        var dist = Math.hypot(nx - goal.x, ny - goal.y);
        if (dist < bestDist - 1e-9) {
            bestDist = dist;
            bestOption = dir;
        }
    }
    if (bestOption) e.want = { x: bestOption.x, y: bestOption.y };
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function updateCamera() {
    camera.x = Math.max(0, Math.min(WORLD_W - VIEW_W, car.x - VIEW_W / 2));
    camera.y = Math.max(0, Math.min(WORLD_H - VIEW_H, car.y - VIEW_H / 2));
}

function updateSmoke(dt) {
    for (var i = smokes.length - 1; i >= 0; i--) {
        smokes[i].life -= dt;
        if (smokes[i].life <= 0) smokes.splice(i, 1);
    }
}

function checkSmokeHits() {
    for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state !== 'active') continue;
        for (var j = 0; j < smokes.length; j++) {
            var s = smokes[j];
            if (Math.hypot(e.x - s.x, e.y - s.y) <= SMOKE_RADIUS) {
                if (s.caught.indexOf(e) >= 0) continue; // this cloud has had its turn
                s.caught.push(e);
                // e.target is kept: the raider may be between two cells, and
                // must finish that move before it can turn.
                e.state = 'spun';
                e.spin = SPIN_TIME;
                score += SPIN_VALUE;
                addPopup(e.x, e.y, '+' + SPIN_VALUE);
                break;
            }
        }
    }
}

function updateEnemies(dt) {
    // A short hold after every start and respawn, so the player gets a moment
    // to read the circuit instead of being converged on immediately.
    var held = graceTimer > 0;
    if (held) graceTimer = Math.max(0, graceTimer - dt);
    else huntClock += dt;
    var speed = enemySpeed();
    for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state === 'spun') {
            e.spin -= dt;
            if (e.spin <= 0) {
                e.state = 'active';
                e.spin = 0;
            }
            continue;
        }
        if (!held && huntClock >= e.wait) moveEntity(e, speed * dt, chooseChaseDir);
    }
}

function checkFlags() {
    for (var i = 0; i < flags.length; i++) {
        var f = flags[i];
        if (f.taken) continue;
        if (Math.hypot(car.x - cellCenterX(f.col), car.y - cellCenterY(f.row)) > CELL * 0.6) {
            continue;
        }
        f.taken = true;
        var note = '+' + FLAG_VALUE * flagMultiplier;
        score += FLAG_VALUE * flagMultiplier;
        if (f.kind === 'special') {
            flagMultiplier = Math.min(MAX_MULTIPLIER, flagMultiplier * 2);
            note += '  now ×' + flagMultiplier;
        } else if (f.kind === 'fuel') {
            fuel = Math.min(FUEL_MAX, fuel + FUEL_FLAG_REFILL);
            note += '  water';
        }
        addPopup(car.x, car.y, note);
    }
}

function checkCrash() {
    if (state !== 'running') return;
    for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state !== 'active') continue;
        if (Math.hypot(e.x - car.x, e.y - car.y) <= CRASH_RADIUS) {
            crash();
            return;
        }
    }
}

function crash() {
    lives = Math.max(0, lives - 1);
    state = 'dying';
    deathTimer = DEATH_TIME;
    car.want = heldDir();
    bankBest();
    syncHud();
}

function resetPositions() {
    var want = car.want; // chosen while waiting to set off
    placeCar(START.col, START.row);
    car.want = want;
    spawnEnemies();
    smokes = [];
    fuel = FUEL_MAX;
    graceTimer = GRACE_TIME;
    huntClock = 0;
    updateCamera();
}

function checkLevelClear() {
    if (state !== 'running') return;
    var done = flags.every(function (f) {
        return f.taken;
    });
    if (!done) return;
    var bonus = Math.round(fuel) * FUEL_BONUS_PER_UNIT;
    score += bonus;
    state = 'levelclear';
    clearTimer = CLEAR_TIME;
    car.want = heldDir();
    bankBest();
    if (level < STAGES.length && level + 1 > unlocked) {
        unlocked = level + 1;
        store(UNLOCKED_KEY, unlocked);
    }
    syncHud();
    showOverlay(
        stageAt(level).name.toUpperCase() + ' IS GATHERED',
        'Water bonus ' + bonus,
        level < STAGES.length ? 'Next: the tribe of ' + stageAt(level + 1).name : 'The last banner is raised',
        ''
    );
}

function nextLevel() {
    if (level >= STAGES.length) {
        winJourney();
        return;
    }
    buildLevel(level + 1);
    resetPositions();
    state = 'running';
    hideOverlay();
    syncHud();
}

function finish(result, lineUp, title, sub, button) {
    state = result;
    resultTimer = RESULT_GRACE;
    bankBest();
    selectStage(lineUp);
    syncHud();
    showOverlay(title, 'Score ' + score + ' · Best ' + best, sub, button);
}

function gameOver() {
    finish('over', level, 'GAME OVER', 'Press Space to try again', 'Try Again');
}

function winJourney() {
    finish('won', 1, 'ALL TWELVE GATHERED', 'Every tribe camped by its own banner. Numbers 2:34', 'Journey Again');
}

function bankBest() {
    if (score <= best) return;
    best = score;
    store(BEST_KEY, best);
}

function addPopup(x, y, text) {
    popups.push({ x: x, y: y, text: text, life: 1 });
}

function updatePopups(dt) {
    popups.forEach(function (p) {
        p.life -= dt;
    });
    popups = popups.filter(function (p) {
        return p.life > 0;
    });
}

function step(dt) {
    if (state === 'running') {
        elapsed += dt;
        moveEntity(car, carSpeed() * dt, null);
        updateSmoke(dt);
        checkSmokeHits();
        updateEnemies(dt);
        updatePopups(dt);
        checkFlags();
        checkLevelClear(); // before checkCrash(): the last banner wins a dead heat
        checkCrash();
        if (state === 'running') fuel = Math.max(0, fuel - FUEL_DRAIN * dt);
        updateCamera();
        syncHud();
    } else if (state === 'dying') {
        elapsed += dt;
        deathTimer -= dt;
        if (deathTimer <= 0) {
            if (lives <= 0) {
                gameOver();
            } else {
                resetPositions();
                state = 'running';
                syncHud();
            }
        }
    } else if (state === 'levelclear') {
        elapsed += dt;
        clearTimer -= dt;
        if (clearTimer <= 0) nextLevel();
    } else if (state === 'over' || state === 'won') {
        resultTimer = Math.max(0, resultTimer - dt);
    }
}

// ---------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------
function dropSmoke() {
    if (state !== 'running') return;
    if (fuel < SMOKE_COST) return;
    fuel -= SMOKE_COST;
    smokes.push({ x: car.x, y: car.y, life: SMOKE_LIFE, caught: [] });
    syncHud();
}

function steerCar(dx, dy) {
    car.want = { x: dx, y: dy };
}

function startGame() {
    score = 0;
    lives = START_LIVES;
    buildLevel(chosen);
    car.want = { x: 0, y: 0 };
    resetPositions();
    state = 'running';
    hideOverlay();
    syncHud();
}

// Between games: no run is on, so a tribe can be chosen and a game started.
function betweenGames() {
    return state === 'idle' || state === 'over' || state === 'won';
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('PAUSED', '', 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// The big button, and Space or Enter when no game is being played.
function pressStart() {
    if (state === 'paused') togglePause();
    else if (betweenGames() && resultTimer <= 0) startGame();
}

function selectStage(n) {
    chosen = Math.max(1, Math.min(unlocked, n));
    var s = stageAt(chosen);
    el.pickName.textContent = s.name;
    el.pickNote.textContent = chosen + ' of ' + STAGES.length + ' · ' + s.side + ' camp · ' + s.verse;
    el.prev.disabled = chosen <= 1;
    el.next.disabled = chosen >= unlocked;
}

// ---------------------------------------------------------------------------
// HUD / overlay
// ---------------------------------------------------------------------------
function syncHud() {
    el.score.textContent = String(score);
    el.level.textContent = String(level);
    el.lives.textContent = String(lives);
    el.flags.textContent = String(flagsLeft());
    el.fuel.textContent = String(Math.ceil(fuel));
    el.best.textContent = String(best);
}

// `button` is the label of the big button, or '' for none.
function showOverlay(title, scoreLine, sub, button) {
    el.title.textContent = title;
    el.overlayScore.textContent = scoreLine;
    el.sub.textContent = sub;
    el.start.textContent = button;
    el.start.hidden = !button;
    el.picker.hidden = !betweenGames();
    el.overlay.classList.add('visible');
}

function hideOverlay() {
    el.overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Rendering. Everything is drawn in game units; draw() scales it to the canvas.
// ---------------------------------------------------------------------------
var FONT = '"Segoe UI", system-ui, sans-serif';

function drawMaze() {
    var land = LANDS[stageAt(level).side];
    ctx.fillStyle = land.ground;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    var c0 = Math.max(0, Math.floor(camera.x / CELL));
    var c1 = Math.min(COLS - 1, Math.ceil((camera.x + VIEW_W) / CELL));
    var r0 = Math.max(0, Math.floor(camera.y / CELL));
    var r1 = Math.min(ROWS - 1, Math.ceil((camera.y + VIEW_H) / CELL));
    for (var r = r0; r <= r1; r++) {
        for (var c = c0; c <= c1; c++) {
            var x = c * CELL - camera.x;
            var y = r * CELL - camera.y;
            if (maze[r][c]) {
                // Sand: a few pebbles, so the scrolling is easy to follow.
                ctx.fillStyle = land.speck;
                for (var i = 0; i < 3; i++) {
                    var h = (c * 73 + r * 151 + i * 57) % 1021;
                    ctx.fillRect(x + (h * 7) % 36, y + (h * 13) % 36, 3, 2);
                }
                continue;
            }
            // Rock: neighbouring cells join up, with a lit edge above and a
            // dark one below wherever it meets the road.
            ctx.fillStyle = land.rock;
            ctx.fillRect(x, y, CELL + 0.5, CELL + 0.5);
            ctx.fillStyle = land.shade;
            if (isOpen(c, r + 1)) ctx.fillRect(x, y + CELL - 6, CELL + 0.5, 6);
            ctx.fillStyle = land.top;
            if (isOpen(c, r - 1)) ctx.fillRect(x, y, CELL + 0.5, 5);
            if (isOpen(c - 1, r)) ctx.fillRect(x, y, 2, CELL);
            if ((c * 5 + r * 3) % 4 === 0) {
                ctx.beginPath();
                ctx.ellipse(x + 20, y + 21, 9, 5, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}

function flagColor(kind) {
    if (kind === 'special') return '#ffd447';
    if (kind === 'fuel') return '#4fd0ff';
    return stageAt(level).color;
}

// The three kinds differ in shape as well as colour.
function drawFlag(f) {
    var x = cellCenterX(f.col) - camera.x;
    var y = cellCenterY(f.row) - camera.y;
    if (x < -CELL || x > VIEW_W + CELL || y < -CELL || y > VIEW_H + CELL) return;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x - 5, y + 14, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    drawBanner(x, y, f.kind, flagColor(f.kind), Math.sin(elapsed * 4 + f.col + f.row) * 1.5, '#3b2616');
}

function drawBanner(x, y, kind, color, wave, pole) {
    ctx.lineJoin = 'round';
    ctx.fillStyle = pole;
    ctx.fillRect(x - 10, y - 16, 3, 31);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (kind === 'fuel') {
        // A drop of water.
        ctx.moveTo(x + 4, y - 16);
        ctx.quadraticCurveTo(x + 15, y - 2, x + 11, y + 4);
        ctx.quadraticCurveTo(x + 4, y + 10, x - 3, y + 4);
        ctx.quadraticCurveTo(x - 7, y - 2, x + 4, y - 16);
    } else {
        // Cloth with a swallow tail.
        ctx.moveTo(x - 7, y - 15);
        ctx.lineTo(x + 15, y - 13 + wave);
        ctx.lineTo(x + 9, y - 6 + wave);
        ctx.lineTo(x + 15, y + 1 + wave);
        ctx.lineTo(x - 7, y + 1);
        ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    if (kind === 'special') {
        ctx.fillStyle = '#4a2f00';
        ctx.font = 'bold 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('×2', x + 1, y - 3 + wave / 2);
    }
}

// An animal's body, legs and head, seen from above and facing right.
function drawAnimal(x, hide, length, stride) {
    ctx.fillStyle = '#2f2018';
    for (var i = 0; i < 4; i++) {
        var swing = Math.sin(stride + (i % 3 ? Math.PI : 0)) * 3;
        ctx.fillRect(x + (i < 2 ? -length * 0.3 : length * 0.22) + swing, i % 2 ? 4 : -7, 4, 3);
    }
    ctx.fillStyle = hide;
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, 0, length / 2, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x + length * 0.62, 0, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

function drawCart(x, y, facing, dry) {
    var stride = car.moving ? elapsed * 14 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facing);
    ctx.fillStyle = '#2a1a10'; // wheels
    ctx.fillRect(-15, -13, 13, 4);
    ctx.fillRect(-15, 9, 13, 4);
    ctx.fillStyle = '#5d3a1e'; // shafts
    ctx.fillRect(-2, -6, 14, 2);
    ctx.fillRect(-2, 4, 14, 2);
    drawAnimal(9, '#8d8379', 15, stride);
    ctx.fillStyle = '#8a5a2e';
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-18, -9, 19, 18);
    ctx.strokeRect(-18, -9, 19, 18);
    ctx.fillStyle = dry ? '#b9b3a6' : '#fff6de'; // the cover, dull when out of water
    ctx.fillRect(-16, -7, 15, 14);
    ctx.fillStyle = stageAt(level).color;
    ctx.fillRect(-10, -7, 4, 14);
    ctx.restore();
}

var RAIDER_CLOAKS = ['#a81f2b', '#1d1a26', '#7a2413'];

function drawRaider(x, y, facing, e) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(facing);
    drawAnimal(-2, '#d9a35e', 27, e.moving && graceTimer <= 0 ? elapsed * 13 : 0);
    ctx.fillStyle = RAIDER_CLOAKS[e.tint % RAIDER_CLOAKS.length];
    ctx.strokeStyle = '#fff1d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-4, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3dcb8';
    ctx.beginPath();
    ctx.arc(-3, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawSmoke() {
    for (var i = 0; i < smokes.length; i++) {
        var s = smokes[i];
        var x = s.x - camera.x;
        var y = s.y - camera.y;
        var t = s.life / SMOKE_LIFE;
        var radius = SMOKE_RADIUS * (1.15 - 0.25 * t);
        for (var k = 0; k < 6; k++) {
            var a = k * 1.047 + elapsed * 0.5 + i;
            ctx.fillStyle = (k % 2 ? 'rgba(255, 246, 224, ' : 'rgba(226, 204, 166, ') + (0.15 + 0.4 * t).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * radius * 0.45, y + Math.sin(a) * radius * 0.45, radius * 0.6, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawEnemies() {
    for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        var x = e.x - camera.x;
        var y = e.y - camera.y;
        if (x < -CELL || x > VIEW_W + CELL || y < -CELL || y > VIEW_H + CELL) continue;
        if (e.state === 'spun') {
            // Faded while harmless; it trembles just before it rides again.
            var waking = e.spin < 0.6;
            ctx.globalAlpha = waking ? 0.85 : 0.55;
            drawRaider(x + (waking ? Math.sin(elapsed * 60) * 1.5 : 0), y, waking ? e.facing : elapsed * 5, e);
            ctx.globalAlpha = 1;
        } else {
            drawRaider(x, y, e.facing, e);
        }
    }
}

function drawPlayer() {
    var x = car.x - camera.x;
    var y = car.y - camera.y;
    if (state === 'dying') {
        var t = 1 - deathTimer / DEATH_TIME;
        ctx.globalAlpha = Math.max(0, 1 - t);
        drawCart(x, y, car.facing, true);
        ctx.strokeStyle = '#fff1d8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 18 + t * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
    }
    drawCart(x, y, car.facing, fuel <= 0);
}

// Text with a dark outline, readable over any ground.
function outlined(text, x, y, size, color) {
    ctx.font = 'bold ' + size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(30, 18, 10, 0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawMessages() {
    popups.forEach(function (p) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        var x = Math.max(60, Math.min(VIEW_W - 60, p.x - camera.x));
        outlined(p.text, x, Math.max(20, p.y - camera.y - 24 - (1 - p.life) * 22), 16, '#fff6de');
    });
    ctx.globalAlpha = 1;
    if (state === 'running' && graceTimer > 0) {
        outlined('The tribe of ' + stageAt(level).name, VIEW_W / 2, 60, 30, '#fff6de');
        outlined('GET READY', VIEW_W / 2, 92, 20, '#ffd447');
    } else if (state === 'dying') {
        outlined('CAUGHT!', VIEW_W / 2, 60, 30, '#fff6de');
    } else if (state === 'running' && fuel <= 0) {
        outlined('OUT OF WATER', VIEW_W / 2, 40, 20, '#4fd0ff');
    } else if (state === 'running' && raidersLost()) {
        outlined('The raiders have lost your trail', VIEW_W / 2, 40, 18, '#fff6de');
    }
}

function drawMap(x0, y0, w) {
    var scale = w / WORLD_W;
    ctx.fillStyle = '#17100b';
    ctx.fillRect(x0 - 2, y0 - 2, w + 4, WORLD_H * scale + 4);
    ctx.fillStyle = '#75604a';
    for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
            if (!maze[r][c]) continue;
            ctx.fillRect(x0 + c * CELL * scale, y0 + r * CELL * scale, CELL * scale + 0.3, CELL * scale + 0.3);
        }
    }

    // The part of the circuit currently on screen.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 + camera.x * scale, y0 + camera.y * scale, VIEW_W * scale, VIEW_H * scale);

    for (var i = 0; i < flags.length; i++) {
        var f = flags[i];
        if (f.taken) continue;
        mapMark(x0 + cellCenterX(f.col) * scale, y0 + cellCenterY(f.row) * scale, f.kind === 'flag' ? 'banner' : f.kind);
    }
    for (var j = 0; j < enemies.length; j++) {
        var e = enemies[j];
        mapMark(x0 + e.x * scale, y0 + e.y * scale, e.state === 'spun' ? 'lost' : 'raider');
    }
    mapMark(x0 + car.x * scale, y0 + car.y * scale, 'you');
}

// One mark on the map or in its key. Every kind has its own shape.
function mapMark(x, y, kind) {
    var size = 3.6;
    ctx.beginPath();
    if (kind === 'raider' || kind === 'lost') {
        ctx.moveTo(x, y - size - 1);
        ctx.lineTo(x + size + 0.5, y + size);
        ctx.lineTo(x - size - 0.5, y + size);
        ctx.closePath();
        ctx.fillStyle = kind === 'lost' ? '#a59887' : '#ff4a3a';
    } else if (kind === 'special') {
        ctx.moveTo(x, y - size - 1.5);
        ctx.lineTo(x + size + 1.5, y);
        ctx.lineTo(x, y + size + 1.5);
        ctx.lineTo(x - size - 1.5, y);
        ctx.closePath();
        ctx.fillStyle = flagColor('special');
    } else if (kind === 'banner') {
        ctx.rect(x - size + 0.6, y - size + 0.6, 2 * size - 1.2, 2 * size - 1.2);
        ctx.fillStyle = flagColor('flag');
    } else {
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = kind === 'you' ? '#ffffff' : flagColor('fuel');
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#17100b';
    ctx.stroke();
    ctx.fill();
}

function drawGauge(x, y, w, h) {
    ctx.fillStyle = '#17100b';
    ctx.fillRect(x, y, w, h);
    var ratio = Math.max(0, Math.min(1, fuel / FUEL_MAX));
    ctx.fillStyle = ratio > 0.25 ? '#4fd0ff' : '#ff6a4d';
    ctx.fillRect(x, y, w * ratio, h);
}

var LEGEND = [
    ['you', 'your cart'],
    ['raider', 'raider'],
    ['banner', 'banner'],
    ['special', 'gold: ×2'],
    ['fuel', 'water'],
];

function panelText(text, x, y, size, color, align) {
    ctx.font = size + 'px ' + FONT;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawRadar() {
    var ink = '#f3e6d0';
    var soft = '#c4ae90';
    // Panel text grows as the board shrinks, as far as there is room.
    var small = Math.max(13, Math.min(17, 11 / cssScale));
    var pad = 12;
    ctx.fillStyle = '#33241a';
    if (tall) {
        ctx.fillRect(0, 0, CANVAS_W, STRIP_H);
        var mapW = (STRIP_H - 12) * WORLD_W / WORLD_H;
        drawMap(6, 6, mapW);
        var x = mapW + 22;
        panelText(stageAt(level).name + (flagMultiplier > 1 ? '  ×' + flagMultiplier : ''), x, 24, 21, ink, 'left');
        drawGauge(x, 34, CANVAS_W - x - 10, 14);
        for (var i = 0; i < LEGEND.length; i++) {
            var lx = x + (i % 3) * 132 + 6;
            var ly = 66 + Math.floor(i / 3) * 24;
            mapMark(lx, ly, LEGEND[i][0]);
            panelText(LEGEND[i][1], lx + 12, ly + small * 0.35, small, soft, 'left');
        }
        ctx.textAlign = 'left';
        return;
    }
    var mid = VIEW_W + RADAR_W / 2;
    var x0 = VIEW_W + pad;
    var w = RADAR_W - pad * 2;
    ctx.fillRect(VIEW_W, 0, RADAR_W, CANVAS_H);
    drawBanner(mid, 42, 'flag', stageAt(level).color, 0, '#c4ae90');
    panelText(stageAt(level).name, mid, 82, 22, ink, 'center');
    panelText(level + ' of ' + STAGES.length, mid, 104, small, soft, 'center');
    drawMap(x0, 122, w);
    drawGauge(x0, 238, w, 12);
    panelText('WATER', mid, 268, small, soft, 'center');
    for (var k = 0; k < LEGEND.length; k++) {
        mapMark(x0 + 12, 300 + k * 26, LEGEND[k][0]);
        panelText(LEGEND[k][1], x0 + 28, 300 + k * 26 + small * 0.35, small, soft, 'left');
    }
    if (flagMultiplier > 1) panelText('banners ×' + flagMultiplier, mid, 456, 18, '#ffd447', 'center');
    ctx.textAlign = 'left';
}

function draw() {
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.fillStyle = '#17100b';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.save();
    ctx.translate(0, tall ? STRIP_H : 0);
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();
    drawMaze();
    for (var i = 0; i < flags.length; i++) {
        if (!flags[i].taken) drawFlag(flags[i]);
    }
    drawEnemies();
    drawSmoke();
    drawPlayer();
    drawMessages();
    ctx.restore();

    drawRadar();
}

// ---------------------------------------------------------------------------
// Fitting the window
// ---------------------------------------------------------------------------
var MAX_BOARD_W = 1200;

function fitBoard() {
    var bar = document.getElementById('tc-bar');
    var body = document.body.style;
    var winW = window.innerWidth;
    var winH = window.innerHeight;
    body.padding = '';
    if (bar) {
        if (winW > winH) {
            // Sideways: the board goes between the two groups of buttons.
            var l = bar.querySelector('.tc-left').getBoundingClientRect();
            var r = bar.querySelector('.tc-right').getBoundingClientRect();
            body.paddingLeft = Math.ceil(l.right) + 4 + 'px';
            body.paddingRight = Math.ceil(winW - r.left) + 4 + 'px';
        } else {
            body.paddingBottom = Math.ceil(bar.getBoundingClientRect().height) + 'px';
        }
    }
    var cs = window.getComputedStyle(document.body);
    var roomW = winW - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var roomH = winH - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);

    // The heading wraps differently at different widths, so the room left for
    // the board depends on the answer: settle in a few passes, only shrinking.
    var side = { w: VIEW_W + RADAR_W, h: VIEW_H };
    var above = { w: VIEW_W, h: VIEW_H + STRIP_H };
    var width = MAX_BOARD_W;
    for (var pass = 0; pass < 4; pass++) {
        var availW = roomW - (el.game.offsetWidth - el.wrap.offsetWidth);
        var availH = roomH - (el.game.offsetHeight - el.wrap.offsetHeight);
        var sideScale = Math.min(availW / side.w, availH / side.h);
        var aboveScale = Math.min(availW / above.w, availH / above.h);
        if (pass === 0) {
            tall = aboveScale > sideScale;
            CANVAS_W = tall ? above.w : side.w;
            CANVAS_H = tall ? above.h : side.h;
        }
        width = Math.max(180, Math.min(width, Math.floor(CANVAS_W * (tall ? aboveScale : sideScale))));
        el.wrap.style.width = width + 'px';
        el.wrap.style.height = Math.floor((width * CANVAS_H) / CANVAS_W) + 'px';
    }
    cssScale = width / CANVAS_W;
    el.wrap.style.setProperty('--board-w', width + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    viewScale = cssScale * Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(CANVAS_W * viewScale);
    canvas.height = Math.round(CANVAS_H * viewScale);
}

// The touch buttons appear, and a phone's address bar slides away, without a
// dependable resize event, so the size is checked every frame.
var fitKey = '';
function maybeFit() {
    var bar = document.getElementById('tc-bar');
    var key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
var KEY_DIRS = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    a: [-1, 0],
    d: [1, 0],
    w: [0, -1],
    s: [0, 1],
};
var heldKeys = []; // direction keys that are down, oldest first

// Letters in lower case, so Shift and Caps Lock make no difference.
function keyName(ev) {
    return ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
}

function heldDir() {
    var dir = KEY_DIRS[heldKeys[heldKeys.length - 1]];
    return dir ? { x: dir[0], y: dir[1] } : { x: 0, y: 0 };
}

document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return; // the browser's shortcuts
    var key = keyName(ev);
    var dir = KEY_DIRS[key];
    if (dir) {
        ev.preventDefault();
        if (betweenGames()) {
            if (dir[0]) selectStage(chosen + dir[0]);
            return;
        }
        if (heldKeys.indexOf(key) < 0) heldKeys.push(key);
        steerCar(dir[0], dir[1]);
        return;
    }
    if (ev.code === 'Space' || key === 'Enter') {
        // A picker button reached with Tab is pressed in the usual way.
        if (ev.target === el.prev || ev.target === el.next) return;
        ev.preventDefault();
        if (ev.repeat) return;
        if (state !== 'running') pressStart();
        else if (ev.code === 'Space') dropSmoke();
        return;
    }
    if (key === 'p' && !ev.repeat) togglePause();
});

document.addEventListener('keyup', function (ev) {
    var at = heldKeys.indexOf(keyName(ev));
    if (at >= 0) heldKeys.splice(at, 1);
});

window.addEventListener('blur', function () {
    heldKeys = [];
});

document.addEventListener('visibilitychange', function () {
    if (!document.hidden) return;
    heldKeys = [];
    if (state === 'running') togglePause();
});

el.start.addEventListener('click', function () {
    el.start.blur();
    pressStart();
});

[[el.prev, -1], [el.next, 1]].forEach(function (pair) {
    pair[0].addEventListener('click', function (ev) {
        if (ev.detail > 0) pair[0].blur(); // clicked, not pressed: Space starts the game again
        selectStage(chosen + pair[1]);
    });
});

// ---------------------------------------------------------------------------
// Storage, which may be blocked
// ---------------------------------------------------------------------------
function store(key, value) {
    try {
        window.localStorage.setItem(key, String(value));
    } catch (err) {
        /* storage unavailable — keep the in-memory value */
    }
}

function recall(key) {
    try {
        return parseInt(window.localStorage.getItem(key), 10) || 0;
    } catch (err) {
        return 0;
    }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function collectAllFlagsForTest() {
    for (var i = 0; i < flags.length; i++) flags[i].taken = true;
}

best = Math.max(0, recall(BEST_KEY));
unlocked = Math.max(1, Math.min(STAGES.length, recall(UNLOCKED_KEY)));
buildLevel(1);
car = makeEntity(START.col, START.row);
selectStage(unlocked);
updateCamera();
syncHud();
maybeFit();
draw();

var lastFrame = null;
function frame(now) {
    if (lastFrame === null) lastFrame = now;
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    maybeFit();
    step(dt);
    draw();
    window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
