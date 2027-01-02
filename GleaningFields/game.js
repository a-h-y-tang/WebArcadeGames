// Gleaning Fields: the rules. Everything is measured in tiles and seconds. A walker's
// `col, row` is the last tile it reached, `dir` the way out of it, and `t` how far
// along it is to the next one, from 0 to 1.

const COLS = 19;
const ROWS = 21;
const RUTH_SPEED = 6.4;
const JAR_BOOST = 1.33;
const HOME_SPEED = 12;       // a fox running back to the den
const AFRAID_SPEED = 0.55;   // times its usual speed
const TOUCH = 0.6;           // how close counts as meeting
const SLICE = 1 / 120;       // the longest step the rules take at once

const START_LIVES = 3;
const EXTRA_LIFE_AT = 10000;
const POINTS = { grain: 10, lamp: 50, jar: 50, fox: 200, handful: 100, life: 1000 };

const READY_TIME = 1.6;
const CAUGHT_TIME = 1;
const HANDFUL_TIME = 9;
const JAR_TIME = 5;
const DEN_GAP = 2.5;         // between one fox leaving the den and the next
const DEN_REST = 1.5;        // after a fox has been sent home
const SCATTER_TIME = 4;      // foxes go to their corners for this long,
const CHASE_TIME = 16;       // and then chase for this long
const SHY_DISTANCE = 6;
const CUT_AHEAD = 4;

const GRAIN = 1;
const LAMP = 2;
const WAYS = [[0, -1], [-1, 0], [0, 1], [1, 0]];
const CORNERS = [{ col: 17, row: 1 }, { col: 1, row: 1 }, { col: 17, row: 19 }, { col: 1, row: 19 }];

let state = 'idle'; // 'idle' | 'running' | 'paused' | 'cleared' | 'over' | 'won'
let field = 0;
let score = 0;
let lives = START_LIVES;
let extraGiven = false;
let reached = loadReached();
let best = loadBest();

let maze = FIELDS[0].maze;
let grain = [];              // [row][col]: 0, GRAIN or LAMP
let grainLeft = 0;
let grainTotal = 0;
let jarsLeft = [];
let den = { col: 0, row: 0 };
let homeWay = [];            // [row][col]: steps to the den
let ruth = {};
let foxes = [];
let handful = { col: 0, row: 0, time: 0, fallen: 0 };

let hold = 0;                // nobody moves while this counts down
let caught = false;          // and the reason is that a fox caught her
let lampTime = 0;
let jarTime = 0;
let chain = 0;               // foxes sent home under this lamp
let chaseClock = 0;
let scatter = true;
let clock = 0;               // for the drawing only
let popups = [];

// A small seeded generator, so that a test can play the same game twice.
let rngState = 1;
function seedRng(seed) { rngState = (seed >>> 0) || 1; }
function random() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
}

// ---------------------------------------------------------------------------
// The maze
// ---------------------------------------------------------------------------

const wrapCol = (col) => (col + COLS) % COLS;
const tileAt = (col, row) => (maze[row] ? maze[row][wrapCol(col)] : '#');
/** Whether Ruth can stand here. Foxes can also use the den and its mouth. */
const isOpen = (col, row) => !'#D-'.includes(tileAt(col, row));

function loadField(index) {
    field = index;
    maze = FIELDS[index].maze;
    grain = maze.map((row) => [...row].map((ch) => (ch === 'o' ? LAMP : '.h'.includes(ch) ? GRAIN : 0)));
    grainTotal = grain.flat().filter(Boolean).length;
    grainLeft = grainTotal;
    jarsLeft = [];
    handful = { col: 0, row: 0, time: 0, fallen: 0 };
    let start = null;
    maze.forEach((line, row) => [...line].forEach((ch, col) => {
        if (ch === 'w') jarsLeft.push({ col, row });
        else if (ch === 'D') den = { col, row };
        else if (ch === 'h') Object.assign(handful, { col, row });
        else if (ch === 'P') start = { col, row };
    }));
    homeWay = stepsTo(den);
    ruth = { start };
    popups = [];
    resetPlaces();
}

/** How many steps every tile is from this one, by ways a fox can take. */
function stepsTo(goal) {
    const steps = maze.map(() => new Array(COLS).fill(Infinity));
    steps[goal.row][goal.col] = 0;
    const queue = [goal];
    for (const { col, row } of queue) {
        for (const [dx, dy] of WAYS) {
            const next = { col: wrapCol(col + dx), row: row + dy };
            if (tileAt(next.col, next.row) === '#' || steps[next.row][next.col] < Infinity) continue;
            steps[next.row][next.col] = steps[row][col] + 1;
            queue.push(next);
        }
    }
    return steps;
}

function resetPlaces() {
    const { start } = ruth;
    ruth = { start, col: start.col, row: start.row, t: 0, dir: [-1, 0], want: [-1, 0], moving: false };
    foxes = FIELDS[field].foxes.map((kind, i) => ({
        kind, col: den.col, row: den.row, t: 0, dir: [0, -1], corner: CORNERS[i],
        mode: 'den', // 'den' | 'leaving' | 'roam' | 'home'
        wait: 0.5 + i * DEN_GAP,
        afraid: false,
    }));
    lampTime = 0;
    jarTime = 0;
    chain = 0;
    chaseClock = 0;
    scatter = true;
    caught = false;
    hold = READY_TIME;
}

// ---------------------------------------------------------------------------
// From start to end
// ---------------------------------------------------------------------------

function startGame(index = 0, seed = Date.now()) {
    seedRng(seed);
    score = 0;
    lives = START_LIVES;
    extraGiven = false;
    loadField(index);
    state = 'running';
    hideOverlay();
    updateHud();
}

function keepBest() {
    if (score <= best) return;
    best = score;
    store.set(BEST_KEY, best);
}

function clearField() {
    const last = field === FIELDS.length - 1;
    if (last) {
        score += lives * POINTS.life; // not addPoints(): too late to earn a life
    } else if (reached < field + 2) {
        reached = field + 2;
        store.set(REACHED_KEY, reached);
    }
    stop(last ? 'won' : 'cleared');
}

function nextField() {
    loadField(field + 1);
    state = 'running';
    hideOverlay();
    updateHud();
}

function endGame() { stop('over'); }

function stop(how) {
    state = how;
    keepBest();
    updateHud();
    showScreen(how);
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

function addPoints(points) {
    score += points;
    if (!extraGiven && score >= EXTRA_LIFE_AT) {
        extraGiven = true;
        lives++;
        addPopup(ruth.col, ruth.row - 1, '+1 life');
    }
    updateHud();
}

function addPopup(col, row, text) { popups.push({ col, row, text, age: 0 }); }

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------

const position = (w) => ({ x: w.col + w.dir[0] * w.t, y: w.row + w.dir[1] * w.t });

/** The distance between two walkers, the short way round if they are at a gap. */
function apart(a, b) {
    const p = position(a);
    const q = position(b);
    const dx = Math.abs(p.x - q.x);
    return Math.hypot(Math.min(dx, COLS - dx), p.y - q.y);
}

function turnBack(w) {
    if (w.t > 0) {
        w.col = wrapCol(w.col + w.dir[0]);
        w.row += w.dir[1];
        w.t = 1 - w.t;
    }
    w.dir = [-w.dir[0], -w.dir[1]];
}

/**
 * Moves a walker this far. On each tile `choose` sets the way on, or returns false
 * to stay; `arrive` is told of each new tile, and returns false to stop there.
 */
function walk(w, distance, choose, arrive) {
    let left = distance;
    while (left > 1e-9) {
        if (w.t === 0 && !choose(w)) return false;
        const go = Math.min(left, 1 - w.t);
        w.t += go;
        left -= go;
        if (w.t > 1 - 1e-9) {
            w.col = wrapCol(w.col + w.dir[0]);
            w.row += w.dir[1];
            w.t = 0;
            if (arrive(w) === false) return true;
        }
    }
    return true;
}

const ruthSpeed = () => RUTH_SPEED * (jarTime > 0 ? JAR_BOOST : 1);

function setDirection(dx, dy) {
    ruth.want = [dx, dy];
    const back = ruth.dir[0] === -dx && ruth.dir[1] === -dy;
    if (back && ruth.t > 0 && hold <= 0) turnBack(ruth);
}

function chooseRuth(w) {
    if (isOpen(w.col + w.want[0], w.row + w.want[1])) w.dir = [...w.want];
    return isOpen(w.col + w.dir[0], w.row + w.dir[1]);
}

// ---------------------------------------------------------------------------
// Gathering
// ---------------------------------------------------------------------------

const gathered = () => 1 - grainLeft / grainTotal;

/** Takes what lies on a tile. Returns false when that was the last of the field. */
function gather(col, row) {
    const what = grain[row][col];
    if (!what) return true;
    grain[row][col] = 0;
    grainLeft--;
    if (what === LAMP) lightLamp();
    addPoints(what === LAMP ? POINTS.lamp : POINTS.grain);
    if (handful.fallen < 2 && gathered() >= (handful.fallen + 1) / 3) {
        handful.fallen++;
        handful.time = HANDFUL_TIME;
    }
    if (grainLeft > 0) return true;
    clearField();
    return false;
}

function lightLamp() {
    lampTime = FIELDS[field].lamp;
    chain = 0;
    for (const f of foxes) {
        if (f.mode === 'home') continue;
        f.afraid = true;
        if (f.mode === 'roam') turnBack(f);
    }
}

function pickUp() {
    const near = (thing) => apart(ruth, { ...thing, t: 0, dir: [0, 0] }) < TOUCH;
    if (handful.time > 0 && near(handful)) {
        const points = POINTS.handful * (field + 1);
        handful.time = 0;
        addPopup(handful.col, handful.row, points);
        addPoints(points);
    }
    const jar = jarsLeft.find(near);
    if (jar) {
        jarsLeft = jarsLeft.filter((j) => j !== jar);
        jarTime = JAR_TIME;
        addPopup(jar.col, jar.row, POINTS.jar);
        addPoints(POINTS.jar);
    }
}

// ---------------------------------------------------------------------------
// Foxes
// ---------------------------------------------------------------------------

/** The tile a fox is making for, or null for one that wanders. */
function quarry(fox) {
    if (scatter) return fox.corner;
    switch (fox.kind) {
    case 'cutter': return { col: ruth.col + ruth.dir[0] * CUT_AHEAD, row: ruth.row + ruth.dir[1] * CUT_AHEAD };
    case 'shy': return Math.hypot(fox.col - ruth.col, fox.row - ruth.row) < SHY_DISTANCE ? fox.corner : ruth;
    case 'wanderer': return null;
    default: return ruth;
    }
}

function chooseFox(fox) {
    const { col, row, mode, dir } = fox;
    if (mode === 'leaving' && isOpen(col, row)) fox.mode = 'roam';
    if (fox.mode === 'leaving') {
        fox.dir = [0, -1]; // every den opens upwards
        return true;
    }
    if (mode === 'home') {
        fox.dir = WAYS.find(([dx, dy]) => homeWay[row + dy][wrapCol(col + dx)] < homeWay[row][col]);
        return true;
    }
    const open = WAYS.filter(([dx, dy]) => isOpen(col + dx, row + dy));
    const onward = open.filter(([dx, dy]) => dx !== -dir[0] || dy !== -dir[1]);
    const ways = onward.length ? onward : open;
    const goal = fox.afraid ? ruth : quarry(fox);
    if (!goal) {
        fox.dir = ways[Math.floor(random() * ways.length)];
        return true;
    }
    const cost = ([dx, dy]) => (fox.afraid ? -1 : 1) * Math.hypot(col + dx - goal.col, row + dy - goal.row);
    fox.dir = ways.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    return true;
}

function arriveFox(fox) {
    if (fox.mode !== 'home' || fox.col !== den.col || fox.row !== den.row) return true;
    fox.mode = 'den';
    fox.wait = DEN_REST;
    return false;
}

function moveFox(fox, dt) {
    if (fox.mode === 'den') {
        fox.wait -= dt;
        if (fox.wait <= 0) fox.mode = 'leaving';
        return;
    }
    let speed = FIELDS[field].speed;
    if (fox.mode === 'home') speed = HOME_SPEED;
    else if (fox.afraid) speed *= AFRAID_SPEED;
    walk(fox, speed * dt, chooseFox, arriveFox);
}

function sendHome(fox) {
    fox.mode = 'home';
    fox.afraid = false;
}

/** Ruth and any foxes who have met. */
function meetFoxes() {
    for (const fox of foxes) {
        if (fox.mode === 'home' || fox.mode === 'den' || apart(ruth, fox) >= TOUCH) continue;
        if (fox.afraid) {
            const points = POINTS.fox * 2 ** chain++;
            sendHome(fox);
            addPopup(fox.col, fox.row, points);
            addPoints(points);
        } else {
            lives--;
            caught = true;
            hold = CAUGHT_TIME;
            updateHud();
            return;
        }
    }
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

function step(dt) {
    for (let left = dt; left > 1e-9 && state === 'running'; left -= SLICE) tick(Math.min(left, SLICE));
}

function tick(dt) {
    clock += dt;
    for (const p of popups) p.age += dt;
    popups = popups.filter((p) => p.age < 1);

    if (hold > 0) {
        hold = Math.max(0, hold - dt);
        if (hold > 0 || !caught) return;
        if (lives > 0) resetPlaces();
        else endGame();
        return;
    }

    jarTime = Math.max(0, jarTime - dt);
    handful.time = Math.max(0, handful.time - dt);
    if (lampTime > 0) { // the chase waits while a lamp burns
        lampTime = Math.max(0, lampTime - dt);
        if (!lampTime) for (const f of foxes) f.afraid = false;
    } else {
        chaseClock += dt;
        scatter = chaseClock % (SCATTER_TIME + CHASE_TIME) < SCATTER_TIME;
    }

    ruth.moving = walk(ruth, ruthSpeed() * dt, chooseRuth, (w) => gather(w.col, w.row));
    if (state !== 'running') return;
    pickUp();
    for (const fox of foxes) moveFox(fox, dt);
    meetFoxes();
}
