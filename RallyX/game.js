// Rocks of the Wild Goats: the rules. Everything that moves does so in step(dt);
// draw.js shows it, ui.js runs the menus and the keys.

// ---------------------------------------------------------------------------
// Constants. Distances are in world units, times in seconds.
// ---------------------------------------------------------------------------

const TILE = 40;
const COLS = 21; // both odd, for the maze carver
const ROWS = 21;
const WORLD_W = COLS * TILE;
const WORLD_H = ROWS * TILE;

const RUNNER_SPEED = 130;
const TURN_SNAP = 7;         // how far off a corner's middle a turn still counts

const GRAIN_MAX = 100;
const GRAIN_EATEN = 1.7;     // a second
const LOW_GRAIN = 25;
const BREAD_GRAIN = 40;

const SCATTER_COST = 6;
const HERD_LIFE = 3;
const HERD_RADIUS = 18;
const HELD_TIME = 3;

const FRIEND_POINTS = 100;
const GRAIN_POINTS = 10;     // for each unit left when a place is cleared
const FRIEND_MIN_TILES = 4;  // from the start
const REACH = 20;            // to gather a friend or bread, or to be caught

const START_LIVES = 3;
const MAX_LIVES = 5;
const EXTRA_LIFE_EVERY = 4;  // places

const SCOUT_LOOKS = 4;       // tiles ahead of the runner a scout makes for
const MAX_STEP = 0.05;

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const STILL = { x: 0, y: 0 };

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state = 'idle';   // 'idle' | 'playing' | 'paused' | 'cleared' | 'over'
let won = false;      // over, and by clearing the last place
let gainedLife = false; // by clearing the place just left
let level = 1;        // the place, from 1
let score = 0;
let best = loadBest();
let reached = loadReached();
let lives = START_LIVES;
let grain = GRAIN_MAX;
let doubled = false;  // the singer has been found

let maze = [];        // maze[y][x]: 1 wall, 0 open
let runner = { x: 0, y: 0, dir: STILL, nextDir: STILL };
let searchers = [];   // { x, y, tx, ty, dir, held, kind }
let friends = [];     // { x, y, singer }
let herds = [];       // { x, y, life }
let caves = [];       // { x, y, cx, cy, out }; caves[i ^ 1] is the other end
let bread = null;     // { x, y }
let runnerStart = null;
let searcherStarts = [];
let atMouth = false;  // just out of a cave, so it does not lead straight back in

let clock = 0;        // time played, for the drawing
let floats = [];      // points rising from where they were won: { x, y, text, life }
let banner = { text: '', sub: '', life: 0 };

let viewW = 560;      // how much of the world shows; fitBoard() in ui.js sets it
let viewH = 420;
const camera = { x: 0, y: 0 };

const place = () => PLACES[level - 1];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Seeded random numbers (mulberry32), so a place is the same every time. */
function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// The maze
// ---------------------------------------------------------------------------

const isWall = (cx, cy) => cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || maze[cy][cx] === 1;
const tileCenter = (cx, cy) => ({ x: cx * TILE + TILE / 2, y: cy * TILE + TILE / 2 });
const tileOf = (thing) => ({ cx: Math.floor(thing.x / TILE), cy: Math.floor(thing.y / TILE) });
const waysOut = (cx, cy) => DIRS.filter((d) => !isWall(cx + d.x, cy + d.y));

/** A depth-first search carves the odd cells; then some walls go, to make loops. */
function carveMaze(random, loops) {
    maze = Array.from({ length: ROWS }, () => new Array(COLS).fill(1));
    const inside = (x, y) => x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1;
    const stack = [[1, 1]];
    maze[1][1] = 0;
    while (stack.length) {
        const [cx, cy] = stack[stack.length - 1];
        const options = DIRS.filter((d) => inside(cx + d.x * 2, cy + d.y * 2) && isWall(cx + d.x * 2, cy + d.y * 2));
        if (!options.length) {
            stack.pop();
            continue;
        }
        const d = options[Math.floor(random() * options.length)];
        maze[cy + d.y][cx + d.x] = 0;
        maze[cy + d.y * 2][cx + d.x * 2] = 0;
        stack.push([cx + d.x * 2, cy + d.y * 2]);
    }
    for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) {
            if (!isWall(x, y)) continue;
            const joins = (!isWall(x - 1, y) && !isWall(x + 1, y)) || (!isWall(x, y - 1) && !isWall(x, y + 1));
            if (joins && random() < loops) maze[y][x] = 0;
        }
    }
}

function openTiles() {
    const list = [];
    for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) if (!isWall(x, y)) list.push({ cx: x, cy: y });
    }
    return list;
}

/** Steps to every tile from this one, on foot; Infinity where there is no way. */
function distanceField(fromCx, fromCy) {
    const dist = Array.from({ length: ROWS }, () => new Array(COLS).fill(Infinity));
    if (isWall(fromCx, fromCy)) return dist;
    dist[fromCy][fromCx] = 0;
    const queue = [[fromCx, fromCy]];
    for (const [cx, cy] of queue) {
        for (const d of waysOut(cx, cy)) {
            if (dist[cy + d.y][cx + d.x] !== Infinity) continue;
            dist[cy + d.y][cx + d.x] = dist[cy][cx] + 1;
            queue.push([cx + d.x, cy + d.y]);
        }
    }
    return dist;
}

// ---------------------------------------------------------------------------
// Laying out a place
// ---------------------------------------------------------------------------

function loadPlace(n) {
    level = n;
    const p = place();
    const random = seeded(p.seed);
    carveMaze(random, p.loops);

    const gap = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
    /** Takes from `from` the tile furthest from everything in `others`. */
    const furthest = (from, others) => from.reduce((a, b) => {
        const room = (t) => Math.min(...others.map((o) => gap(t, o)));
        return room(b) > room(a) ? b : a;
    });

    let free = openTiles();
    const take = (t) => { free = free.filter((o) => o !== t); return t; };
    const middle = { cx: (COLS - 1) / 2, cy: (ROWS - 1) / 2 };
    runnerStart = take(free.reduce((a, b) => (gap(b, middle) < gap(a, middle) ? b : a)));

    // Caves are dead ends, so nobody has to go through one to get past. Where the
    // maze has too few, one can be hollowed out of a wall that touches one tile.
    const mouths = [];
    const hollows = [];
    for (let y = 1; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) if (isWall(x, y)) hollows.push({ cx: x, cy: y });
    }
    for (let i = 0; i < p.caves * 2; i++) {
        const besideCave = (t) => mouths.some((m) => gap(t, m) === 1);
        const deadEnds = [...free, ...hollows].filter((t) => waysOut(t.cx, t.cy).length === 1 && !mouths.includes(t) && !besideCave(t));
        const t = take(furthest(deadEnds, [runnerStart, ...mouths]));
        maze[t.cy][t.cx] = 0;
        mouths.push(t);
    }
    caves = mouths.map((t) => ({ ...t, ...tileCenter(t.cx, t.cy), out: waysOut(t.cx, t.cy)[0] }));

    searcherStarts = [];
    for (let i = 0; i < p.searchers; i++) {
        searcherStarts.push(take(furthest(free, [runnerStart, ...searcherStarts])));
    }

    const spots = free.filter((t) => gap(t, runnerStart) >= FRIEND_MIN_TILES);
    const pick = () => spots.splice(Math.floor(random() * spots.length), 1)[0];
    friends = Array.from({ length: p.friends }, () => {
        const t = pick();
        return { ...tileCenter(t.cx, t.cy), singer: false };
    });
    friends[Math.floor(random() * friends.length)].singer = true;
    bread = null;
    if (p.bread) {
        const t = pick();
        bread = tileCenter(t.cx, t.cy);
    }

    doubled = false;
    grain = GRAIN_MAX;
    toTheStart();
}

/** Everybody back to where they began. Friends already gathered stay gathered. */
function toTheStart() {
    placeRunnerAt(runnerStart.cx, runnerStart.cy);
    runner.dir = STILL;
    runner.nextDir = STILL;
    atMouth = false;
    herds = [];
    floats = [];
    searchers = searcherStarts.map((t, i) => {
        const { x, y } = tileCenter(t.cx, t.cy);
        return { x, y, tx: x, ty: y, dir: STILL, held: 0, kind: i < place().scouts ? 'scout' : 'tracker' };
    });
    updateCamera();
}

function placeRunnerAt(cx, cy) {
    Object.assign(runner, tileCenter(cx, cy));
}

function updateCamera() {
    camera.x = clamp(runner.x - viewW / 2, 0, Math.max(0, WORLD_W - viewW));
    camera.y = clamp(runner.y - viewH / 2, 0, Math.max(0, WORLD_H - viewH));
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function announce(text, sub, seconds) {
    banner = { text, sub, life: seconds };
}

function startGame(n = 1) {
    score = 0;
    lives = START_LIVES;
    won = false;
    enterPlace(n);
}

function enterPlace(n) {
    loadPlace(n);
    state = 'playing';
    announce(place().name, place().tip, 4);
    hideOverlay();
    updateHud();
}

function nextPlace() {
    enterPlace(level + 1);
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    hideOverlay();
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function endGame() {
    state = 'over';
    keepBest();
    updateHud();
    showScreen(won ? 'won' : 'over');
}

const grainBonus = () => Math.round(grain) * GRAIN_POINTS;

function clearPlace() {
    score += grainBonus();
    gainedLife = level % EXTRA_LIFE_EVERY === 0 && lives < MAX_LIVES;
    if (gainedLife) lives++;
    if (level === PLACES.length) {
        won = true;
        endGame();
        return;
    }
    if (level + 1 > reached) {
        reached = level + 1;
        store.set(REACHED_KEY, reached);
    }
    state = 'cleared';
    keepBest();
    updateHud();
    showScreen('cleared');
}

function caught(why) {
    lives--;
    if (lives <= 0) {
        lives = 0;
        endGame();
        return;
    }
    grain = GRAIN_MAX;
    toTheStart();
    announce(why, 'Your friends stay with you. Try again.', 2.5);
}

// ---------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------

function setDirection(x, y) {
    runner.nextDir = { x, y };
}

function scatterGrain() {
    if (state !== 'playing' || grain < SCATTER_COST) return;
    grain -= SCATTER_COST;
    // Behind the runner, so a searcher straight ahead cannot be stopped.
    herds.push({ x: runner.x - (runner.dir.x * TILE) / 3, y: runner.y - (runner.dir.y * TILE) / 3, life: HERD_LIFE });
    updateHud();
}

function moveRunner(dt) {
    const { cx, cy } = tileOf(runner);
    const c = tileCenter(cx, cy);
    const next = runner.nextDir;

    if ((next.x || next.y) && (next.x !== runner.dir.x || next.y !== runner.dir.y)) {
        const lined = Math.abs(next.x ? runner.y - c.y : runner.x - c.x) <= TURN_SNAP;
        if (lined && !isWall(cx + next.x, cy + next.y)) {
            runner.dir = { ...next };
            if (next.x) runner.y = c.y;
            else runner.x = c.x;
        }
    }
    const { dir } = runner;
    if (!dir.x && !dir.y) return;

    runner.x += dir.x * RUNNER_SPEED * dt;
    runner.y += dir.y * RUNNER_SPEED * dt;
    if (isWall(cx + dir.x, cy + dir.y)) { // no way on: stop in the middle of the tile
        if ((runner.x - c.x) * dir.x > 0) runner.x = c.x;
        if ((runner.y - c.y) * dir.y > 0) runner.y = c.y;
    }
}

function useCave() {
    const { cx, cy } = tileOf(runner);
    const i = caves.findIndex((c) => c.cx === cx && c.cy === cy);
    if (i < 0) atMouth = false;
    if (i < 0 || atMouth || between(runner, caves[i]) > TURN_SNAP) return;
    const twin = caves[i ^ 1];
    runner.x = twin.x;
    runner.y = twin.y;
    runner.dir = twin.out;
    runner.nextDir = twin.out;
    atMouth = true;
}

function gather() {
    friends = friends.filter((f) => {
        if (between(f, runner) > REACH) return true;
        const points = doubled ? FRIEND_POINTS * 2 : FRIEND_POINTS;
        score += points;
        floats.push({ x: f.x, y: f.y, text: `+${points}`, life: 1 });
        if (f.singer) {
            doubled = true;
            announce('A new song!', 'Every friend after him counts double.', 2.5);
        }
        return false;
    });
    if (bread && between(bread, runner) <= REACH) {
        grain = Math.min(GRAIN_MAX, grain + BREAD_GRAIN);
        floats.push({ x: bread.x, y: bread.y, text: 'Bread', life: 1 });
        bread = null;
    }
}

// ---------------------------------------------------------------------------
// The searchers
// ---------------------------------------------------------------------------

/** The tile a searcher makes for. A scout, until he is near, goes for the road ahead. */
function quarry(searcher) {
    const at = tileOf(runner);
    if (searcher.kind !== 'scout' || between(searcher, runner) < SCOUT_LOOKS * TILE) return at;
    const { dir } = runner;
    for (let i = 0; i < SCOUT_LOOKS && (dir.x || dir.y) && !isWall(at.cx + dir.x, at.cy + dir.y); i++) {
        at.cx += dir.x;
        at.cy += dir.y;
    }
    return at;
}

function moveSearchers(dt) {
    const fields = new Map(); // most searchers share a quarry
    const fieldFor = (s) => {
        const { cx, cy } = quarry(s);
        const key = cy * COLS + cx;
        if (!fields.has(key)) fields.set(key, distanceField(cx, cy));
        return fields.get(key);
    };
    for (const s of searchers) {
        if (s.held > 0) {
            s.held = Math.max(0, s.held - dt);
            continue;
        }
        if (herds.some((h) => between(h, s) <= HERD_RADIUS)) {
            s.held = HELD_TIME;
            continue;
        }
        let left = place().speed * dt;
        while (left > 0) {
            const gap = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y); // always along one axis
            if (gap > left) {
                s.x += Math.sign(s.tx - s.x) * left;
                s.y += Math.sign(s.ty - s.y) * left;
                break;
            }
            s.x = s.tx;
            s.y = s.ty;
            left -= gap;
            chooseWay(s, fieldFor(s));
        }
    }
}

/** At the middle of a tile: the way that is nearest the quarry, never straight back. */
function chooseWay(s, field) {
    const { cx, cy } = tileOf(s);
    const ways = waysOut(cx, cy);
    const onward = ways.filter((d) => d.x !== -s.dir.x || d.y !== -s.dir.y);
    s.dir = (onward.length ? onward : ways)
        .reduce((a, b) => (field[cy + b.y][cx + b.x] < field[cy + a.y][cx + a.x] ? b : a));
    s.tx = s.x + s.dir.x * TILE;
    s.ty = s.y + s.dir.y * TILE;
}

// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'playing') return;
    dt = Math.min(dt, MAX_STEP);
    clock += dt;
    banner.life = Math.max(0, banner.life - dt);
    for (const f of floats) { f.life -= dt; f.y -= 24 * dt; }
    floats = floats.filter((f) => f.life > 0);

    moveRunner(dt);
    useCave();
    for (const h of herds) h.life -= dt;
    herds = herds.filter((h) => h.life > 0);
    moveSearchers(dt);
    grain = Math.max(0, grain - GRAIN_EATEN * dt);
    gather();

    // Gathering comes first: the last friend, reached just in time, counts.
    if (!friends.length) clearPlace();
    else if (searchers.some((s) => s.held <= 0 && between(s, runner) < REACH)) caught('Turned back!');
    else if (grain <= 0) caught('The bag is empty');

    updateCamera();
    updateHud();
}

loadPlace(reached); // something to look at behind the menu
