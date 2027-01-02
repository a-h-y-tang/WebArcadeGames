// Doubting Castle: the state of a game, and step(), which moves it on.

const PLAYER_HALF = 9;
const PLAYER_SPEED = 145;       // pixels a second, like every speed here
const DOUBT_HALF = 10;
const DOUBT_TOP_SPEED = 125;
const GIANT_HALF = 11;
const SHOT_HALF = 2;
const PROMISE_SPEED = 340;
const DART_SPEED = 210;
const MAX_DARTS = 4;

const LIVES = 3;
const CLEAR_POINTS = 100;       // for leaving a chamber with no doubt left in it
const HOPE_POINTS = 200;        // for each hope left at the end
const GRACE = 1.5;              // seconds of safety on entering a chamber

const GIANT_SOON = 5;           // seconds until he comes once a chamber is empty
const GIANT_WARNING = 5;
const GIANT_SPEED = 70;         // slower than Christian at first...
const GIANT_GAIN = 22;          // ...but gaining this much each second...
const GIANT_TOP_SPEED = 175;    // ...until he is faster

const DOOR_ROWS = [6, 7, 8];    // in the left and right walls
const DOOR_COLS = [9, 10];      // in the top and bottom walls

// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state = 'idle';
let score = 0;
let lives = LIVES;
let room = 0;                   // the chamber, from 0
let entry = null;               // the side he left the last chamber by
let roomTime = 0;
let grace = 0;
let giantAt = Infinity;         // the roomTime at which Giant Despair comes
let emptied = false;            // the last doubt here has gone
let warned = false;
let speaking = false;           // the speak key is held
let best = loadBest();
let reached = loadReached();

const player = { x: WIDTH / 2, y: HEIGHT / 2, dx: 0, dy: 0, fx: 1, fy: 0 };
let walls = blankRoom();
let giant = null;
const doubts = [];
const shots = [];               // owner: 'promise' or 'dart'
const puffs = [];               // only for show

/** Random numbers from a seed, so a chamber is the same every time. */
function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
let random = randomFrom(1);

// ---------------------------------------------------------------------------
// Walls
// ---------------------------------------------------------------------------

function isDoor(col, row) {
    return ((col === 0 || col === COLS - 1) && DOOR_ROWS.includes(row))
        || ((row === 0 || row === ROWS - 1) && DOOR_COLS.includes(col));
}

function exitCells() {
    return [
        ...DOOR_ROWS.flatMap((row) => [[0, row], [COLS - 1, row]]),
        ...DOOR_COLS.flatMap((col) => [[col, 0], [col, ROWS - 1]]),
    ];
}

/** walls[row][col] of a chamber with outer walls and doorways only. */
function blankRoom() {
    return Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (__, c) => (
        (r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1) && !isDoor(c, r))));
}

/** The open cells that can be walked to from one, as a set of 'col,row'. */
function reachableFrom(grid, col, row) {
    const seen = new Set([`${col},${row}`]);
    const queue = [[col, row]];
    for (const [c, r] of queue) { // grows as it goes
        for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
            const key = `${nc},${nr}`;
            if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || seen.has(key) || grid[nr][nc]) continue;
            seen.add(key);
            queue.push([nc, nr]);
        }
    }
    return seen;
}

/**
 * Inner walls are three cells long and start on every third cell. A layout that
 * cuts off a doorway is thrown away and the next one tried.
 */
function buildWalls(number) {
    const midCol = COLS / 2;
    const midRow = Math.floor(ROWS / 2);
    const density = Math.min(0.6, 0.34 + number * 0.02);
    for (let attempt = 0; attempt < 40; attempt++) {
        const rand = randomFrom(Math.imul(number, 2654435761) + attempt * 7919);
        const grid = blankRoom();
        for (let c = 3; c <= COLS - 5; c += 3) {
            for (let r = 3; r <= ROWS - 4; r += 3) {
                if (rand() >= density) continue;
                const upright = rand() < 0.5;
                for (let i = 0; i < 3; i++) {
                    const wc = upright ? c : c + i;
                    const wr = upright ? r + i : r;
                    if (wc !== midCol || wr !== midRow) grid[wr][wc] = true; // the first chamber starts there
                }
            }
        }
        const open = reachableFrom(grid, midCol, midRow);
        if (exitCells().every((cell) => open.has(cell.join()))) return grid;
    }
    return blankRoom();
}

function solidAt(x, y) {
    const row = walls[Math.floor(y / CELL)];
    return Boolean(row && row[Math.floor(x / CELL)]); // beyond the edge is a doorway
}

/** Everyone is smaller than a cell, so their four corners are enough. */
function boxHitsWall(x, y, half) {
    return solidAt(x - half, y - half) || solidAt(x + half, y - half)
        || solidAt(x - half, y + half) || solidAt(x + half, y + half);
}

/** Moves along one axis, 'x' or 'y', as far as the walls allow. False if stopped. */
function moveAlong(who, axis, by, half) {
    if (!by) return false;
    const clear = (at) => (axis === 'x' ? !boxHitsWall(at, who.y, half) : !boxHitsWall(who.x, at, half));
    const to = who[axis] + by;
    if (clear(to)) {
        who[axis] = to;
        return true;
    }
    const beside = by > 0
        ? Math.floor((to + half) / CELL) * CELL - half - 0.01
        : (Math.floor((to - half) / CELL) + 1) * CELL + half + 0.01;
    if (clear(beside)) who[axis] = beside;
    return false;
}

function touches(a, aHalf, b, bHalf) {
    return Math.abs(a.x - b.x) <= aHalf + bHalf && Math.abs(a.y - b.y) <= aHalf + bHalf;
}

// ---------------------------------------------------------------------------
// Chambers
// ---------------------------------------------------------------------------

const speedFor = (index) => 52 + index * 4;

/** He comes in by the doorway across from the one he left by. */
function placePlayer(side) {
    const across = { left: [WIDTH - CELL * 1.5, HEIGHT / 2], right: [CELL * 1.5, HEIGHT / 2],
        top: [WIDTH / 2 - CELL / 2, HEIGHT - CELL * 1.5], bottom: [WIDTH / 2 - CELL / 2, CELL * 1.5] };
    [player.x, player.y] = across[side] || [WIDTH / 2, HEIGHT / 2];
}

function nextDart(kind) {
    const { wait } = DOUBTS[kind];
    return wait ? wait[0] + random() * (wait[1] - wait[0]) : Infinity;
}

function spawnDoubt(kind, x, y) {
    const pace = speedFor(room) * DOUBTS[kind].speed * (0.85 + random() * 0.3);
    const doubt = { kind, x, y, speed: Math.min(DOUBT_TOP_SPEED, pace), hits: DOUBTS[kind].hits, fireIn: nextDart(kind) };
    doubts.push(doubt);
    return doubt;
}

/** Puts the chamber's doubts in open cells at least five away from Christian. */
function spawnDoubts() {
    const col = Math.floor(player.x / CELL);
    const row = Math.floor(player.y / CELL);
    const spots = [...reachableFrom(walls, col, row)]
        .map((key) => key.split(',').map(Number))
        .filter(([c, r]) => c > 0 && r > 0 && c < COLS - 1 && r < ROWS - 1
            && Math.max(Math.abs(c - col), Math.abs(r - row)) >= 5);
    for (const [kind, count] of Object.entries(CHAMBERS[room].doubts)) {
        for (let i = 0; i < count; i++) {
            const [[c, r]] = spots.splice(Math.floor(random() * spots.length), 1);
            spawnDoubt(kind, (c + 0.5) * CELL, (r + 0.5) * CELL);
        }
    }
}

function enterRoom(index, side) {
    room = index;
    entry = side;
    random = randomFrom(Math.imul(index + 1, 22695477) + 1013904223);
    walls = buildWalls(index + 1);
    doubts.length = 0;
    shots.length = 0;
    giant = null;
    roomTime = 0;
    giantAt = CHAMBERS[index].giant;
    emptied = false;
    warned = false;
    grace = GRACE;
    placePlayer(side);
    spawnDoubts();
    showChamber();
    updateHud();
}

function exitRoom(side) {
    if (!doubts.length) score += CLEAR_POINTS;
    if (room === CHAMBERS.length - 1) {
        score += lives * HOPE_POINTS;
        endGame('won');
        return;
    }
    if (room + 2 > reached) {
        reached = room + 2;
        saveReached(reached);
    }
    enterRoom(room + 1, side);
    announce(`${CHAMBERS[room].name}. ${quote(CHAMBERS[room])}`);
}

// ---------------------------------------------------------------------------
// Christian
// ---------------------------------------------------------------------------

function setDir(dx, dy) {
    player.dx = dx;
    player.dy = dy;
    if (!dx && !dy) return; // he goes on facing the way he last walked
    const length = Math.hypot(dx, dy);
    player.fx = dx / length;
    player.fy = dy / length;
}

/** Sends a promise the way he faces, unless one is still on its way. */
function speak() {
    if (state !== 'running' || shots.some((s) => s.owner === 'promise')) return null;
    const shot = {
        x: player.x + player.fx * (PLAYER_HALF + 3),
        y: player.y + player.fy * (PLAYER_HALF + 3),
        vx: player.fx * PROMISE_SPEED,
        vy: player.fy * PROMISE_SPEED,
        owner: 'promise',
    };
    shots.push(shot);
    return shot;
}

function loseHope() {
    if (state !== 'running') return;
    puff(player.x, player.y, '#f0d9a0');
    lives -= 1;
    if (!lives) {
        endGame('over');
        return;
    }
    enterRoom(room, entry); // the same chamber, with all its doubts back
    announce(`Caught. Hope left: ${lives}.`);
}

// ---------------------------------------------------------------------------
// Moving on. Each part returns false if the chamber changed or the game ended
// under it, so that nothing goes on with lists that are no longer true.
// ---------------------------------------------------------------------------

function movePlayer(h) {
    if (player.dx || player.dy) {
        const by = (PLAYER_SPEED * h) / Math.hypot(player.dx, player.dy);
        moveAlong(player, 'x', player.dx * by, PLAYER_HALF);
        moveAlong(player, 'y', player.dy * by, PLAYER_HALF);
    }
    let side = null;
    if (player.x + PLAYER_HALF >= WIDTH) side = 'right';
    else if (player.x - PLAYER_HALF <= 0) side = 'left';
    else if (player.y + PLAYER_HALF >= HEIGHT) side = 'bottom';
    else if (player.y - PLAYER_HALF <= 0) side = 'top';
    if (side) exitRoom(side);
    return !side;
}

/** Throws at Christian, along the nearest of eight directions. */
function throwDart(from) {
    if (shots.filter((s) => s.owner === 'dart').length >= MAX_DARTS) return;
    const dx = player.x - from.x;
    const dy = player.y - from.y;
    let ux = Math.abs(dy) > Math.abs(dx) * 2 ? 0 : Math.sign(dx);
    const uy = Math.abs(dx) > Math.abs(dy) * 2 ? 0 : Math.sign(dy);
    if (!ux && !uy) ux = 1;
    const clear = DOUBT_HALF + SHOT_HALF + 1; // or on a slant it would hit its own thrower
    const speed = DART_SPEED / Math.hypot(ux, uy);
    shots.push({
        x: from.x + ux * clear,
        y: from.y + uy * clear,
        vx: ux * speed,
        vy: uy * speed,
        owner: 'dart',
    });
}

function moveDoubts(h) {
    for (const d of doubts) {
        const dx = player.x - d.x;
        const dy = player.y - d.y;
        const by = { x: Math.sign(dx) * d.speed * h, y: Math.sign(dy) * d.speed * h };
        // Along the longer way first, and the other if a wall is there.
        const [first, second] = Math.abs(dx) >= Math.abs(dy) ? ['x', 'y'] : ['y', 'x'];
        if (!moveAlong(d, first, by[first], DOUBT_HALF)) moveAlong(d, second, by[second], DOUBT_HALF);
        d.fireIn -= h;
        if (d.fireIn <= 0) {
            throwDart(d);
            d.fireIn = nextDart(d.kind);
        }
    }
    if (grace <= 0 && doubts.some((d) => touches(d, DOUBT_HALF, player, PLAYER_HALF))) {
        loseHope();
        return false;
    }
    return true;
}

function moveShots(h) {
    for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.x += s.vx * h;
        s.y += s.vy * h;
        if (s.x < 0 || s.y < 0 || s.x > WIDTH || s.y > HEIGHT || solidAt(s.x, s.y)) {
            shots.splice(i, 1);
            continue;
        }
        const met = doubts.findIndex((d) => touches(s, SHOT_HALF, d, DOUBT_HALF));
        if (met >= 0) {
            shots.splice(i, 1);
            answer(met, s.owner === 'promise');
        } else if (s.owner === 'dart' && grace <= 0 && touches(s, SHOT_HALF, player, PLAYER_HALF)) {
            loseHope();
            return false;
        }
    }
    return true;
}

/** A shot has met a doubt. Only a promise earns points; a stray dart earns none. */
function answer(index, byPromise) {
    const d = doubts[index];
    puff(d.x, d.y, '#b9aecb');
    d.hits -= 1;
    if (d.hits > 0) return;
    doubts.splice(index, 1);
    if (byPromise) score += DOUBTS[d.kind].points;
}

/** He comes in at the corner farthest from Christian. */
function spawnGiant() {
    const far = CELL * 1.5;
    giant = {
        x: player.x < WIDTH / 2 ? WIDTH - far : far,
        y: player.y < HEIGHT / 2 ? HEIGHT - far : far,
        speed: GIANT_SPEED,
    };
}

function moveGiant(h) {
    roomTime += h;
    if (!giant) {
        if (!emptied && !doubts.length) {
            emptied = true;
            giantAt = Math.min(giantAt, roomTime + GIANT_SOON);
        }
        if (!warned && roomTime >= giantAt - GIANT_WARNING) {
            warned = true;
            announce('Giant Despair is coming.');
        }
        if (roomTime >= giantAt) spawnGiant();
        return true;
    }
    giant.speed = Math.min(GIANT_TOP_SPEED, giant.speed + GIANT_GAIN * h);
    const dx = player.x - giant.x;
    const dy = player.y - giant.y;
    const by = (giant.speed * h) / (Math.hypot(dx, dy) || 1);
    giant.x += dx * by; // walls do not stop him
    giant.y += dy * by;
    if (grace > 0 || !touches(giant, GIANT_HALF, player, PLAYER_HALF)) return true;
    loseHope();
    return false;
}

const SLICE = 1 / 240; // short enough that no shot jumps over a wall or a doubt

/** Moves the game on by `seconds`. */
function step(seconds) {
    for (let left = seconds; left > 1e-6 && state === 'running'; left -= SLICE) {
        const h = Math.min(SLICE, left);
        grace = Math.max(0, grace - h);
        if (speaking) speak();
        if (!(movePlayer(h) && moveDoubts(h) && moveShots(h) && moveGiant(h))) break;
    }
    movePuffs(seconds);
    updateHud();
}

function puff(x, y, color) {
    for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const speed = 40 + (i % 3) * 25;
        puffs.push({ x, y, color, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, left: 0.5 });
    }
}

function movePuffs(seconds) {
    for (const p of puffs) {
        p.x += p.vx * seconds;
        p.y += p.vy * seconds;
        p.left -= seconds;
    }
    for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].left <= 0) puffs.splice(i, 1);
}

// ---------------------------------------------------------------------------
// The course of a game
// ---------------------------------------------------------------------------

function startGame(index = 0) {
    state = 'running';
    score = 0;
    lives = LIVES;
    puffs.length = 0;
    hideOverlay();
    enterRoom(index, null);
    announce(`${CHAMBERS[room].name}. ${quote(CHAMBERS[room])}`);
}

function endGame(how = 'over') {
    state = how;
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
