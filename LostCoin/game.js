// Lost Coin - a side-scrolling platform game on the parable of the lost coin
// (Luke 15:8-10). Sweep each room of the house, gather every silver coin, and
// the coin that was lost appears in the alcove at the end of the room.
//
// All motion is in pixels per millisecond (gravity in px/ms2) so the simulation
// is frame-rate independent, matching the other games in this repository.
// step(dt) is the single entry point that advances the world, which is what the
// Playwright suite drives.

// --- Canvas and tiles -----------------------------------------------------
const WIDTH = 640;
const HEIGHT = 480;
const TILE = 32;
const ROWS = 15;                 // every room is exactly one screen tall

// --- Player ---------------------------------------------------------------
const PLAYER_W = 22;
const PLAYER_H = 30;

// --- Physics --------------------------------------------------------------
const GRAVITY = 0.0024;          // downward acceleration, px/ms2
const TERMINAL_VY = 1.0;         // fastest fall, px/ms
const MAX_RUN = 0.30;            // top running speed, px/ms
const RUN_ACCEL = 0.0022;        // how quickly she gets up to speed
const FRICTION = 0.0026;         // how quickly she stops when nothing is held
const JUMP_V = 0.72;             // launch speed of a full jump (apex ~108 px)
const JUMP_CUT = 0.35;           // rise kept when the jump key is let go early
const COYOTE_MS = 90;            // grace period for jumping after a ledge
const JUMP_BUFFER_MS = 120;      // grace period for pressing jump before landing
const SUBSTEP_MS = 8;            // physics is integrated in slices this small

// --- Sliding scaffolds ----------------------------------------------------
const SCAFFOLD_SPAN = 5;         // tiles of travel, measured from its start
const SCAFFOLD_W = TILE * 2;
const SCAFFOLD_H = 12;
const SCAFFOLD_SPEED = 0.05;

// --- Hazards --------------------------------------------------------------
const JAR_SPEED = 0.07;
const MOUSE_SPEED = 0.11;
const HAZARD_SIZES = {
    jar: { w: 26, h: 26 },
    mouse: { w: 22, h: 14 },
};

// --- The lamp -------------------------------------------------------------
const OIL_MAX = 100;
const OIL_SECONDS = 95;                      // a full lamp lasts this long
const OIL_DRAIN = OIL_MAX / (OIL_SECONDS * 1000);
const OIL_REFILL = 40;
const LIGHT_MIN = 130;           // lit radius on the last drop of oil
const LIGHT_MAX = 330;           // lit radius on a full lamp

// --- Scoring --------------------------------------------------------------
const COIN_POINTS = 100;
const OIL_POINTS = 25;
const ROOM_BONUS = 250;
const OIL_BONUS = 5;             // per unit of oil left when a room is finished
const START_LIVES = 3;
const BEST_KEY = 'lostcoin-best';

// --- Collectible sizes ----------------------------------------------------
const COIN_R = 9;
const JAR_W = 20;
const JAR_H = 24;

// -------------------------------------------------------------------------
// The rooms.
//
//   #  stone (solid)          c  silver coin        ~  rolling water jar
//   =  wooden beam (one-way)  o  oil jar            m  mouse
//   w  water channel          P  where she starts    H  sliding scaffold
//   .  open air               E  the alcove
// -------------------------------------------------------------------------
const LEVELS = [
    {
        name: 'The Swept House',
        rows: [
            '########################################',
            '#......................................#',
            '#......................................#',
            '#......................................#',
            '#......................................#',
            '#......................................#',
            '#......................................#',
            '#...................c..................#',
            '#..................====................#',
            '#.............c........................#',
            '#.......c...=====......................#',
            '#.............................c........#',
            '#.....####...................###.......#',
            '#.P.c.####.....o...m.......c.###..~.cE.#',
            '########################ww##############',
        ],
    },
    {
        name: 'The Courtyard',
        rows: [
            '################################################',
            '#..............................................#',
            '#..............................................#',
            '#..............................................#',
            '#..............................................#',
            '#..............................................#',
            '#..............................................#',
            '#..................c.....................c.....#',
            '#................====...................===....#',
            '#.............c.......H..............co........#',
            '#...........====....................===........#',
            '#........o......................c~.............#',
            '#.....c.###....................####.........c..#',
            '#.Pc.##.###......m.......c.....####.........##E#',
            '############################ww##################',
        ],
    },
    {
        name: 'The Storeroom',
        rows: [
            '####################################################',
            '#..................................................#',
            '#..................................................#',
            '#..................................................#',
            '#..................................................#',
            '#..........c.......................................#',
            '#.........====...........c.........................#',
            '#.....o.................====...........c~..........#',
            '#....====............cm...............====.........#',
            '#.........c.........====...........c...........c...#',
            '#........====....c........c.......===.........====.#',
            '#....c..........###......====..o............c......#',
            '#...====........###...........====.........###.....#',
            '#.P.............###......~.................###....E#',
            '##############################www###################',
        ],
    },
    {
        name: 'Beneath the Lampstand',
        rows: [
            '########################################################',
            '#......................................................#',
            '#......................................................#',
            '#......................................................#',
            '#......................................................#',
            '#.................................................c....#',
            '#...............................................====...#',
            '#............................c~.........H..............#',
            '#...........c..............====..........c.......===...#',
            '#..........===...................c......===............#',
            '#.......c...........H...........===.oc.................#',
            '#......===......c...........c.......###...........c....#',
            '#...c...........===........###......###..........###...#',
            '#.P.##..........o...m......###......###..........###..E#',
            '###########www#################www###########www########',
        ],
    },
];

// -------------------------------------------------------------------------
// DOM
// -------------------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const roomEl = document.getElementById('room');
const coinsEl = document.getElementById('coins');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const bestEl = document.getElementById('best');
const oilBarEl = document.getElementById('oil-bar');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// -------------------------------------------------------------------------
// State
// -------------------------------------------------------------------------
let state = 'idle';              // idle | running | paused | cleared | over | won
let levelIndex = 0;
let level = null;                // { name, rows, cols, pxWidth }
let player = null;
let coins = [];
let oilJars = [];
let hazards = [];
let scaffolds = [];
let alcove = null;
let alcoveOpen = false;
let coinsTaken = 0;
let oil = OIL_MAX;
let lives = START_LIVES;
let score = 0;
let best = 0;
let cameraX = 0;
let clock = 0;                   // milliseconds of play, for timed effects
let sparkles = [];               // little bursts where a coin was gathered
let flashUntil = 0;              // red flash after a life is lost
let alcoveOpenedAt = -1;         // when the lost coin appeared

const keys = {};
let jumpHeld = false;
let jumpLatched = false;         // true while a press has already been counted
let jumpBuffer = 0;
let jumping = false;             // true while a jump is still climbing
let jumpCutApplied = false;

let loopEnabled = true;          // the tests switch the animation loop off
let animId = 0;
let lastTime = null;

// -------------------------------------------------------------------------
// Tile helpers
// -------------------------------------------------------------------------
function tileChar(col, row) {
    if (!level) return '#';
    if (row < 0 || row >= ROWS || col < 0 || col >= level.cols) return '#';
    return level.rows[row][col];
}

function isSolid(col, row) {
    return tileChar(col, row) === '#';
}

function isBeam(col, row) {
    return tileChar(col, row) === '=';
}

// Anything a foot can rest on.
function isSupport(col, row) {
    const ch = tileChar(col, row);
    return ch === '#' || ch === '=';
}

function isWater(col, row) {
    return tileChar(col, row) === 'w';
}

function overlaps(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// -------------------------------------------------------------------------
// Loading a room
// -------------------------------------------------------------------------
function loadLevel(index) {
    levelIndex = index;
    const data = LEVELS[index];
    level = {
        name: data.name,
        rows: data.rows,
        cols: data.rows[0].length,
        pxWidth: data.rows[0].length * TILE,
    };

    coins = [];
    oilJars = [];
    hazards = [];
    scaffolds = [];
    alcove = null;
    alcoveOpen = false;
    coinsTaken = 0;
    oil = OIL_MAX;
    sparkles = [];
    alcoveOpenedAt = -1;

    let spawn = { col: 1, row: ROWS - 2 };
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < level.cols; col++) {
            const ch = level.rows[row][col];
            const cx = col * TILE + TILE / 2;
            const cy = row * TILE + TILE / 2;
            if (ch === 'P') {
                spawn = { col, row };
            } else if (ch === 'c') {
                coins.push({ col, row, x: cx, y: cy, taken: false });
            } else if (ch === 'o') {
                oilJars.push({ col, row, x: cx, y: cy, taken: false });
            } else if (ch === 'E') {
                alcove = { col, row, x: col * TILE, y: row * TILE, w: TILE, h: TILE };
            } else if (ch === '~' || ch === 'm') {
                const kind = ch === '~' ? 'jar' : 'mouse';
                const size = HAZARD_SIZES[kind];
                hazards.push({
                    kind,
                    w: size.w,
                    h: size.h,
                    x: col * TILE + (TILE - size.w) / 2,
                    y: (row + 1) * TILE - size.h,
                    vx: (kind === 'jar' ? JAR_SPEED : MOUSE_SPEED) * (col % 2 ? -1 : 1),
                    spin: 0,
                });
            } else if (ch === 'H') {
                const x = col * TILE;
                scaffolds.push({
                    x,
                    y: row * TILE,
                    w: SCAFFOLD_W,
                    h: SCAFFOLD_H,
                    vx: SCAFFOLD_SPEED,
                    minX: x,
                    maxX: x + SCAFFOLD_SPAN * TILE,
                    dx: 0,
                });
            }
        }
    }

    player = {
        x: spawn.col * TILE + (TILE - PLAYER_W) / 2,
        y: (spawn.row + 1) * TILE - PLAYER_H,
        w: PLAYER_W,
        h: PLAYER_H,
        vx: 0,
        vy: 0,
        onGround: true,
        facing: 1,
        coyote: COYOTE_MS,
        riding: null,
        walk: 0,                 // walk-cycle phase, for the drawing
    };

    jumpHeld = false;
    jumpLatched = false;
    jumpBuffer = 0;
    jumping = false;
    jumpCutApplied = false;
    for (const k of Object.keys(keys)) keys[k] = false;

    updateCamera();
    updateHud();
}

// -------------------------------------------------------------------------
// Game lifecycle
// -------------------------------------------------------------------------
function startGame() {
    score = 0;
    lives = START_LIVES;
    clock = 0;
    flashUntil = 0;
    loadLevel(0);
    state = 'running';
    overlay.classList.remove('visible');
    runLoop();
}

function nextRoom() {
    loadLevel(levelIndex + 1);
    state = 'running';
    overlay.classList.remove('visible');
    runLoop();
}

function loseLife() {
    lives -= 1;
    flashUntil = clock + 700;
    if (lives <= 0) {
        lives = 0;
        updateHud();
        gameOver();
        return;
    }
    loadLevel(levelIndex);
    updateHud();
}

function rememberBest() {
    if (score > best) {
        best = score;
        try {
            localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {
            /* private browsing - the score just will not persist */
        }
    }
    updateHud();
}

function gameOver() {
    state = 'over';
    rememberBest();
    overlayTitle.textContent = 'Game Over';
    overlayScore.textContent = `${score} pts`;
    overlaySub.textContent = 'The lamp is out. Press Space to search again.';
    btnStart.textContent = 'Play Again';
    overlay.classList.add('visible');
}

function completeRoom() {
    score += ROOM_BONUS + Math.floor(oil) * OIL_BONUS;
    rememberBest();
    if (levelIndex >= LEVELS.length - 1) {
        state = 'won';
        overlayTitle.textContent = 'Rejoice with me!';
        overlayScore.textContent = `${score} pts`;
        overlaySub.textContent =
            '"Rejoice with me, for I have found the piece which I had lost." - Luke 15:9. ' +
            'Every room is swept. Press Space to play again.';
        btnStart.textContent = 'Play Again';
    } else {
        state = 'cleared';
        overlayTitle.textContent = 'Found it!';
        overlayScore.textContent = `${score} pts`;
        overlaySub.textContent = `${level.name} is swept. Press Space for ${
            LEVELS[levelIndex + 1].name
        }.`;
        btnStart.textContent = 'Next Room';
    }
    overlay.classList.add('visible');
    updateHud();
}

function pauseGame() {
    state = 'paused';
    overlayTitle.textContent = 'Paused';
    overlayScore.textContent = '';
    overlaySub.textContent = 'Press P to carry on searching.';
    btnStart.textContent = 'Resume';
    overlay.classList.add('visible');
}

function resumeGame() {
    state = 'running';
    overlay.classList.remove('visible');
    runLoop();
}

// -------------------------------------------------------------------------
// Physics
// -------------------------------------------------------------------------
function moveX(dx) {
    if (dx === 0) return;
    player.x += dx;
    const rowTop = Math.floor(player.y / TILE);
    const rowBottom = Math.floor((player.y + player.h - 1) / TILE);
    if (dx > 0) {
        const col = Math.floor((player.x + player.w - 1) / TILE);
        for (let row = rowTop; row <= rowBottom; row++) {
            if (isSolid(col, row)) {
                player.x = col * TILE - player.w;
                player.vx = 0;
                return;
            }
        }
    } else {
        const col = Math.floor(player.x / TILE);
        for (let row = rowTop; row <= rowBottom; row++) {
            if (isSolid(col, row)) {
                player.x = (col + 1) * TILE;
                player.vx = 0;
                return;
            }
        }
    }
}

function moveY(dy) {
    const prevFeet = player.y + player.h;
    player.y += dy;
    player.onGround = false;
    player.riding = null;
    const colLeft = Math.floor(player.x / TILE);
    const colRight = Math.floor((player.x + player.w - 1) / TILE);

    if (dy >= 0) {
        const feet = player.y + player.h;
        const row = Math.floor(feet / TILE);
        let landed = false;
        for (let col = colLeft; col <= colRight && !landed; col++) {
            // Stone stops her from any direction; a beam only catches feet that
            // were above it before the move, so she can jump up through it.
            if (isSolid(col, row) || (isBeam(col, row) && prevFeet <= row * TILE + 1)) {
                landed = true;
            }
        }
        if (landed) {
            player.y = row * TILE - player.h;
            player.vy = 0;
            player.onGround = true;
            jumping = false;
        } else {
            // Sliding scaffolds catch her the same one-way way.
            for (const s of scaffolds) {
                const over = player.x < s.x + s.w && player.x + player.w > s.x;
                const caught = prevFeet <= s.y + 1 && player.y + player.h >= s.y;
                if (over && caught) {
                    player.y = s.y - player.h;
                    player.vy = 0;
                    player.onGround = true;
                    player.riding = s;
                    jumping = false;
                    break;
                }
            }
        }
    } else {
        const row = Math.floor(player.y / TILE);
        for (let col = colLeft; col <= colRight; col++) {
            if (isSolid(col, row)) {
                player.y = (row + 1) * TILE;
                player.vy = 0;
                break;
            }
        }
    }
}

function doJump() {
    player.vy = -JUMP_V;
    player.onGround = false;
    player.coyote = 0;
    player.riding = null;
    jumping = true;
    jumpCutApplied = false;
}

function moveScaffolds(dt) {
    for (const s of scaffolds) {
        const before = s.x;
        s.x += s.vx * dt;
        if (s.x <= s.minX) {
            s.x = s.minX;
            s.vx = Math.abs(s.vx);
        } else if (s.x >= s.maxX) {
            s.x = s.maxX;
            s.vx = -Math.abs(s.vx);
        }
        s.dx = s.x - before;
    }
}

function moveHazards(dt) {
    for (const h of hazards) {
        const before = h.x;
        h.x += h.vx * dt;
        const footRow = Math.floor((h.y + h.h) / TILE);
        const bodyRow = Math.floor((h.y + h.h / 2) / TILE);
        const aheadCol = Math.floor((h.vx > 0 ? h.x + h.w : h.x - 1) / TILE);
        if (isSolid(aheadCol, bodyRow) || !isSupport(aheadCol, footRow)) {
            h.x = before;
            h.vx = -h.vx;
        }
        h.spin += (h.x - before) / 13;
    }
}

function touchedHazard() {
    for (const h of hazards) {
        if (overlaps(player.x + 2, player.y + 2, player.w - 4, player.h - 4, h.x, h.y, h.w, h.h)) {
            return true;
        }
    }
    return false;
}

function inWater() {
    if (player.y > ROWS * TILE) return true;
    const colLeft = Math.floor((player.x + 3) / TILE);
    const colRight = Math.floor((player.x + player.w - 4) / TILE);
    const rowTop = Math.floor((player.y + player.h / 2) / TILE);
    const rowBottom = Math.floor((player.y + player.h - 1) / TILE);
    for (let row = rowTop; row <= rowBottom; row++) {
        for (let col = colLeft; col <= colRight; col++) {
            if (isWater(col, row)) return true;
        }
    }
    return false;
}

function collectPickups() {
    for (const coin of coins) {
        if (coin.taken) continue;
        if (
            overlaps(
                player.x, player.y, player.w, player.h,
                coin.x - COIN_R, coin.y - COIN_R, COIN_R * 2, COIN_R * 2
            )
        ) {
            coin.taken = true;
            coinsTaken += 1;
            score += COIN_POINTS;
            sparkles.push({ x: coin.x, y: coin.y, born: clock });
        }
    }
    for (const jar of oilJars) {
        if (jar.taken) continue;
        if (
            overlaps(
                player.x, player.y, player.w, player.h,
                jar.x - JAR_W / 2, jar.y - JAR_H / 2, JAR_W, JAR_H
            )
        ) {
            jar.taken = true;
            score += OIL_POINTS;
            sparkles.push({ x: jar.x, y: jar.y, born: clock });
            oil = Math.min(OIL_MAX, oil + OIL_REFILL);
        }
    }
}

function updateCamera() {
    const centre = player.x + player.w / 2;
    const maxX = Math.max(0, level.pxWidth - WIDTH);
    cameraX = Math.max(0, Math.min(maxX, centre - WIDTH / 2));
}

// One slice of simulation. step() below carves dt into slices this size so a
// fast fall can never tunnel through a beam.
function stepOnce(dt) {
    clock += dt;
    if (sparkles.length) sparkles = sparkles.filter(s => clock - s.born < 600);

    // The lamp is the clock: when it runs dry the room is lost.
    oil -= OIL_DRAIN * dt;
    if (oil <= 0) {
        oil = 0;
        loseLife();
        return;
    }

    moveScaffolds(dt);

    // Jump bookkeeping: coyote time after a ledge, and a buffered press.
    if (player.onGround) {
        player.coyote = COYOTE_MS;
    } else {
        player.coyote = Math.max(0, player.coyote - dt);
    }
    if (jumpHeld && !jumpLatched) {
        jumpLatched = true;
        jumpBuffer = JUMP_BUFFER_MS;
    }
    if (!jumpHeld) {
        jumpLatched = false;
    }
    if (jumpBuffer > 0) {
        if (player.onGround || player.coyote > 0) {
            doJump();
            jumpBuffer = 0;
        } else {
            jumpBuffer = Math.max(0, jumpBuffer - dt);
        }
    }
    // Letting go early cuts the climb, so a tap is a small hop.
    if (jumping && !jumpHeld && !jumpCutApplied && player.vy < 0) {
        player.vy *= JUMP_CUT;
        jumpCutApplied = true;
    }

    // Running.
    const left = keys['ArrowLeft'] || keys['a'] || keys['A'];
    const right = keys['ArrowRight'] || keys['d'] || keys['D'];
    if (left && !right) {
        player.vx = Math.max(-MAX_RUN, player.vx - RUN_ACCEL * dt);
        player.facing = -1;
    } else if (right && !left) {
        player.vx = Math.min(MAX_RUN, player.vx + RUN_ACCEL * dt);
        player.facing = 1;
    } else {
        const drop = FRICTION * dt;
        player.vx = Math.abs(player.vx) <= drop ? 0 : player.vx - Math.sign(player.vx) * drop;
    }
    player.walk += Math.abs(player.vx) * dt;

    // Falling.
    player.vy = Math.min(TERMINAL_VY, player.vy + GRAVITY * dt);

    const carry = player.riding ? player.riding.dx : 0;
    moveX(player.vx * dt + carry);
    moveY(player.vy * dt);

    moveHazards(dt);

    if (touchedHazard() || inWater()) {
        loseLife();
        return;
    }

    collectPickups();

    const wasOpen = alcoveOpen;
    alcoveOpen = coins.length > 0 && coinsTaken >= coins.length;
    if (alcoveOpen && !wasOpen) alcoveOpenedAt = clock;
    if (
        alcoveOpen &&
        overlaps(player.x, player.y, player.w, player.h, alcove.x, alcove.y, alcove.w, alcove.h)
    ) {
        completeRoom();
        return;
    }

    updateCamera();
}

function step(dt) {
    if (state !== 'running') return;
    let remaining = Math.min(100, Math.max(0, dt));
    while (remaining > 0 && state === 'running') {
        const slice = Math.min(SUBSTEP_MS, remaining);
        stepOnce(slice);
        remaining -= slice;
    }
}

// -------------------------------------------------------------------------
// HUD
// -------------------------------------------------------------------------
function updateHud() {
    roomEl.textContent = level ? level.name : '';
    coinsEl.textContent = `${coinsTaken} / ${coins.length}`;
    scoreEl.textContent = score;
    livesEl.textContent = lives;
    bestEl.textContent = best;
    oilBarEl.style.width = `${Math.max(0, Math.min(100, (oil / OIL_MAX) * 100))}%`;
}

// -------------------------------------------------------------------------
// The animation loop
// -------------------------------------------------------------------------
function loop(timestamp) {
    if (!loopEnabled) {
        draw();
        return;
    }
    if (lastTime === null) lastTime = timestamp;
    const elapsed = Math.min(50, timestamp - lastTime);
    lastTime = timestamp;

    if (state === 'running') step(elapsed);
    draw();

    if (state === 'running') {
        animId = requestAnimationFrame(loop);
    }
}

function runLoop() {
    if (!loopEnabled) return;
    lastTime = null;
    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(loop);
}

// -------------------------------------------------------------------------
// Rendering
// -------------------------------------------------------------------------
function lightRadius() {
    return LIGHT_MIN + (LIGHT_MAX - LIGHT_MIN) * (oil / OIL_MAX);
}

// A cheap, stable per-tile variation so the stonework is not perfectly flat.
function tileNoise(col, row) {
    const n = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
    return n - Math.floor(n);
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function drawBackground(now) {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#2d211c');
    sky.addColorStop(0.55, '#231a19');
    sky.addColorStop(1, '#191213');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Plastered back wall, drifting slowly for a touch of parallax.
    const shift = -(cameraX * 0.3) % 96;
    ctx.save();
    ctx.translate(shift, 0);
    ctx.fillStyle = 'rgba(255, 226, 180, 0.05)';
    for (let x = -96; x < WIDTH + 192; x += 96) {
        ctx.fillRect(x, 40, 48, HEIGHT - 80);
    }
    ctx.restore();

    // A warm pool of light where the lamp hangs in every room.
    const glow = ctx.createRadialGradient(WIDTH * 0.5, 0, 10, WIDTH * 0.5, 0, 320);
    glow.addColorStop(0, 'rgba(255, 196, 92, 0.1)');
    glow.addColorStop(1, 'rgba(255, 196, 92, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, 320);

    // Dust in the air, stirred up by the sweeping.
    ctx.fillStyle = 'rgba(255, 232, 190, 0.22)';
    for (let i = 0; i < 26; i++) {
        const seed = i * 97.13;
        const x = ((seed * 7.7 + now * 0.012 + cameraX * 0.5) % (WIDTH + 40)) - 20;
        const y = ((seed * 13.3 + now * 0.018) % (HEIGHT - 60)) + 30;
        ctx.fillRect(x, y, 2, 2);
    }
}

function drawStone(x, y, col, row) {
    const n = tileNoise(col, row);
    ctx.fillStyle = n > 0.6 ? '#604b38' : n > 0.3 ? '#57422f' : '#4e3c2b';
    ctx.fillRect(x, y, TILE, TILE);
    // Mortar, and a lit top edge where the tile is exposed.
    ctx.strokeStyle = 'rgba(28, 20, 16, 0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
    if (!isSolid(col, row - 1)) {
        ctx.fillStyle = 'rgba(255, 214, 150, 0.22)';
        ctx.fillRect(x + 1, y + 1, TILE - 2, 3);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(x + 4 + n * 10, y + 12 + n * 8, 5, 4);
}

function drawBeam(x, y) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x, y + 11, TILE, 5);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(x, y, TILE, 11);
    ctx.fillStyle = '#a06c35';
    ctx.fillRect(x, y, TILE, 3);
    ctx.strokeStyle = 'rgba(80, 48, 20, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 7, y + 6);
    ctx.lineTo(x + 25, y + 6);
    ctx.stroke();
}

function drawWater(x, y, now) {
    const water = ctx.createLinearGradient(0, y, 0, y + TILE);
    water.addColorStop(0, '#2b6f96');
    water.addColorStop(1, '#0e3550');
    ctx.fillStyle = water;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(190, 236, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= TILE; i += 4) {
        const wy = y + 5 + Math.sin((x + i) * 0.18 + now * 0.004) * 2.2;
        if (i === 0) ctx.moveTo(x + i, wy);
        else ctx.lineTo(x + i, wy);
    }
    ctx.stroke();
}

function drawTiles(now) {
    const first = Math.max(0, Math.floor(cameraX / TILE) - 1);
    const last = Math.min(level.cols - 1, Math.ceil((cameraX + WIDTH) / TILE) + 1);
    for (let row = 0; row < ROWS; row++) {
        for (let col = first; col <= last; col++) {
            const ch = level.rows[row][col];
            const x = col * TILE;
            const y = row * TILE;
            if (ch === '#') drawStone(x, y, col, row);
            else if (ch === '=') drawBeam(x, y);
            else if (ch === 'w') drawWater(x, y, now);
        }
    }
}

function drawAlcove(now) {
    const x = alcove.x;
    const y = alcove.y;
    // A niche cut into the wall.
    ctx.fillStyle = '#14100f';
    ctx.beginPath();
    ctx.moveTo(x + 3, y + TILE);
    ctx.lineTo(x + 3, y + 13);
    ctx.quadraticCurveTo(x + TILE / 2, y - 3, x + TILE - 3, y + 13);
    ctx.lineTo(x + TILE - 3, y + TILE);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6b5744';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (!alcoveOpen) {
        ctx.fillStyle = 'rgba(232, 185, 49, 0.18)';
        ctx.fillRect(x + 10, y + TILE - 7, 12, 3);
        return;
    }

    // The coin that was lost, shining in the niche.
    const bob = Math.sin(now * 0.004) * 2;
    const cx = x + TILE / 2;
    const cy = y + TILE / 2 + 2 + bob;
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
    halo.addColorStop(0, 'rgba(255, 240, 190, 0.75)');
    halo.addColorStop(1, 'rgba(255, 240, 190, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    drawCoinFace(cx, cy, 10, now, true);
}

function drawCoinFace(cx, cy, r, now, bright) {
    const face = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    face.addColorStop(0, bright ? '#fffdf2' : '#f2f5f8');
    face.addColorStop(0.5, bright ? '#f3dc9a' : '#c9ced6');
    face.addColorStop(1, bright ? '#c89b3c' : '#8d949e');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 66, 30, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // A struck mark in the middle, and a moving glint.
    ctx.fillStyle = 'rgba(90, 74, 36, 0.5)';
    ctx.fillRect(cx - 1.4, cy - r * 0.45, 2.8, r * 0.9);
    ctx.fillRect(cx - r * 0.45, cy - 1.4, r * 0.9, 2.8);
    const glint = (Math.sin(now * 0.003 + cx * 0.05) + 1) / 2;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + glint * 0.4})`;
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.4, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
}

function drawCoins(now) {
    for (const coin of coins) {
        if (coin.taken) continue;
        const bob = Math.sin(now * 0.004 + coin.col * 0.7) * 2.5;
        drawCoinFace(coin.x, coin.y + bob, COIN_R, now, false);
    }
}

function drawOilJars() {
    for (const jar of oilJars) {
        if (jar.taken) continue;
        const x = jar.x;
        const y = jar.y;
        ctx.fillStyle = '#c98a3c';
        ctx.beginPath();
        ctx.ellipse(x, y + 3, 9, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#a56a28';
        roundRect(x - 4, y - 12, 8, 7, 2);
        ctx.strokeStyle = '#a56a28';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + 10, y + 1, 4, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 236, 190, 0.5)';
        ctx.beginPath();
        ctx.ellipse(x - 3, y, 2.4, 4, 0.3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawScaffolds() {
    for (const s of scaffolds) {
        // Ropes going up into the dark.
        ctx.strokeStyle = 'rgba(190, 160, 110, 0.5)';
        ctx.lineWidth = 2;
        for (const rx of [s.x + 7, s.x + s.w - 7]) {
            ctx.beginPath();
            ctx.moveTo(rx, s.y);
            ctx.lineTo(rx, s.y - 22);
            ctx.stroke();
        }
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(s.x, s.y + s.h - 3, s.w, 4);
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = '#a06c35';
        ctx.fillRect(s.x, s.y, s.w, 3);
        ctx.strokeStyle = 'rgba(70, 42, 18, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s.x + 4, s.y + 7);
        ctx.lineTo(s.x + s.w - 4, s.y + 7);
        ctx.stroke();
    }
}

function drawHazards(now) {
    for (const h of hazards) {
        if (h.kind === 'jar') {
            const cx = h.x + h.w / 2;
            const cy = h.y + h.h / 2;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(h.spin);
            ctx.fillStyle = '#a8572f';
            ctx.beginPath();
            ctx.arc(0, 0, h.w / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#c2703d';
            ctx.beginPath();
            ctx.arc(0, 0, h.w / 2 - 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(60, 28, 12, 0.7)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-h.w / 2 + 2, 0);
            ctx.lineTo(h.w / 2 - 2, 0);
            ctx.stroke();
            ctx.restore();
        } else {
            const flip = h.vx < 0 ? -1 : 1;
            ctx.save();
            ctx.translate(h.x + h.w / 2, h.y + h.h);
            ctx.scale(flip, 1);
            ctx.fillStyle = '#9aa0a6';
            ctx.beginPath();
            ctx.ellipse(0, -h.h / 2, h.w / 2, h.h / 2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#c3b0b3';
            ctx.beginPath();
            ctx.arc(-h.w / 2 + 2, -h.h / 2 - 1, 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#9aa0a6';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(h.w / 2 - 2, -h.h / 2);
            ctx.quadraticCurveTo(h.w / 2 + 8, -h.h / 2 - 4, h.w / 2 + 9, -2);
            ctx.stroke();
            ctx.fillStyle = '#0d0a0a';
            ctx.beginPath();
            ctx.arc(-h.w / 2 + 4, -h.h / 2 + 1, 1.2, 0, Math.PI * 2);
            ctx.fill();
            // Little legs, trotting along.
            const trot = Math.sin(now * 0.02) * 2;
            ctx.strokeStyle = '#7d8388';
            ctx.lineWidth = 1.6;
            for (const lx of [-4, 4]) {
                ctx.beginPath();
                ctx.moveTo(lx, -2);
                ctx.lineTo(lx + trot, 0);
                ctx.stroke();
            }
            ctx.restore();
        }
    }
}

function drawPlayer(now) {
    const x = player.x;
    const y = player.y;
    const w = player.w;
    const h = player.h;
    const cx = x + w / 2;
    const facing = player.facing;
    const moving = Math.abs(player.vx) > 0.02 && player.onGround;
    const swing = moving ? Math.sin(player.walk * 0.09) : 0;
    const bob = moving ? Math.abs(Math.sin(player.walk * 0.09)) * 1.2 : Math.sin(now * 0.003) * 0.6;

    ctx.save();
    ctx.translate(0, -bob);

    // Her shadow on the ground she stands on.
    if (player.onGround) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(cx, y + h + 2 + bob, w * 0.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Broom, carried in the trailing hand.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 2.4;
    const broomX = cx - facing * (w * 0.55);
    ctx.beginPath();
    ctx.moveTo(broomX, y + h * 0.3);
    ctx.lineTo(broomX - facing * 4, y + h);
    ctx.stroke();
    ctx.fillStyle = '#c8a24a';
    ctx.beginPath();
    ctx.moveTo(broomX - facing * 4, y + h - 7);
    ctx.lineTo(broomX - facing * 11, y + h + 1);
    ctx.lineTo(broomX + facing * 1, y + h + 1);
    ctx.closePath();
    ctx.fill();

    // Legs under the robe.
    ctx.strokeStyle = '#2b3660';
    ctx.lineWidth = 4;
    if (player.onGround) {
        ctx.beginPath();
        ctx.moveTo(cx - 3, y + h * 0.74);
        ctx.lineTo(cx - 3 + swing * 4, y + h);
        ctx.moveTo(cx + 3, y + h * 0.74);
        ctx.lineTo(cx + 3 - swing * 4, y + h);
        ctx.stroke();
    } else {
        ctx.beginPath();
        ctx.moveTo(cx - 3, y + h * 0.74);
        ctx.lineTo(cx - 5, y + h - 3);
        ctx.moveTo(cx + 3, y + h * 0.74);
        ctx.lineTo(cx + 6, y + h - 5);
        ctx.stroke();
    }

    // Robe, outlined so she reads clearly against a dim room.
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.44, y + h * 0.84);
    ctx.lineTo(cx - w * 0.32, y + h * 0.29);
    ctx.lineTo(cx + w * 0.32, y + h * 0.29);
    ctx.lineTo(cx + w * 0.44, y + h * 0.84);
    ctx.closePath();
    ctx.fillStyle = '#4259a0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 8, 14, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // A lit edge on the lamp side, and the sash at her waist.
    ctx.fillStyle = 'rgba(255, 214, 150, 0.22)';
    ctx.fillRect(cx + facing * w * 0.26, y + h * 0.3, 3, h * 0.5);
    ctx.fillStyle = '#c2603f';
    ctx.fillRect(cx - w * 0.35, y + h * 0.52, w * 0.7, 3.6);

    // Head: face, then the cloth drawn over it.
    const headX = cx + facing * 1.5;
    const headY = y + h * 0.19;
    ctx.fillStyle = '#edbe91';
    ctx.beginPath();
    ctx.arc(headX, headY, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e7cc';
    ctx.beginPath();
    ctx.arc(headX, headY - 0.6, 6.6, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(headX - facing * 6.4, headY + 6.5);
    ctx.lineTo(headX - facing * 2.5, headY + 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 8, 14, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#2a2320';
    ctx.beginPath();
    ctx.arc(headX + facing * 2.6, headY + 0.6, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 35, 32, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(headX + facing * 1.6, headY + 2.2, 2.1, 0.1 * Math.PI, 0.7 * Math.PI);
    ctx.stroke();

    // The lamp she lit, held out in front.
    const lampX = cx + facing * (w * 0.6);
    const lampY = y + h * 0.42;
    ctx.strokeStyle = '#e9b98c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + facing * w * 0.25, y + h * 0.38);
    ctx.lineTo(lampX, lampY);
    ctx.stroke();
    ctx.fillStyle = '#b07a33';
    ctx.beginPath();
    ctx.ellipse(lampX, lampY + 2, 6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const flicker = 1 + Math.sin(now * 0.02) * 0.18;
    const flameH = 7 * flicker * (0.5 + 0.5 * (oil / OIL_MAX));
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.ellipse(lampX + facing * 4, lampY - 2, 2.6, flameH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.ellipse(lampX + facing * 4, lampY - 1, 1.3, flameH * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return { x: lampX + facing * 4, y: lampY - 2 - bob };
}

// Everything outside the lamplight falls away into the dark.
function drawDarkness(lamp, now) {
    const flicker = 1 + Math.sin(now * 0.006) * 0.015 + Math.sin(now * 0.021) * 0.008;
    const r = lightRadius() * flicker;
    const lx = lamp.x - cameraX;
    const ly = lamp.y;

    const dark = ctx.createRadialGradient(lx, ly, r * 0.3, lx, ly, r);
    dark.addColorStop(0, 'rgba(8, 6, 8, 0)');
    dark.addColorStop(0.55, 'rgba(8, 6, 8, 0.14)');
    dark.addColorStop(1, 'rgba(6, 4, 6, 0.72)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // The warm cast of the flame itself.
    ctx.globalCompositeOperation = 'lighter';
    const warm = ctx.createRadialGradient(lx, ly, 2, lx, ly, r * 0.65);
    warm.addColorStop(0, 'rgba(255, 196, 96, 0.3)');
    warm.addColorStop(0.5, 'rgba(255, 170, 70, 0.1)');
    warm.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalCompositeOperation = 'source-over';

    // When the oil is nearly gone, the edges close in and redden.
    if (oil < OIL_MAX * 0.25) {
        const alarm = (1 - oil / (OIL_MAX * 0.25)) * (0.1 + 0.06 * Math.sin(now * 0.012));
        ctx.fillStyle = `rgba(120, 30, 12, ${Math.max(0, alarm)})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
}

// Little bursts of light where a coin or a jar was picked up.
function drawSparkles() {
    for (const s of sparkles) {
        const age = (clock - s.born) / 600;
        if (age < 0 || age > 1) continue;
        const fade = 1 - age;
        ctx.strokeStyle = `rgba(255, 234, 170, ${fade})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + age * 1.2;
            const r0 = 5 + age * 12;
            ctx.beginPath();
            ctx.moveTo(s.x + Math.cos(a) * r0, s.y + Math.sin(a) * r0);
            ctx.lineTo(s.x + Math.cos(a) * (r0 + 5 * fade), s.y + Math.sin(a) * (r0 + 5 * fade));
            ctx.stroke();
        }
    }
}

// Once the lost coin appears, say so, and point the way if it is off screen.
function drawAlcoveHint(now) {
    if (!alcoveOpen || !alcove) return;

    const offLeft = alcove.x + TILE < cameraX;
    const offRight = alcove.x > cameraX + WIDTH;
    if (offLeft || offRight) {
        const dir = offRight ? 1 : -1;
        const x = offRight ? WIDTH - 22 : 22;
        const y = Math.min(HEIGHT - 40, alcove.y + TILE / 2);
        const nudge = Math.sin(now * 0.006) * 3 * dir;
        ctx.save();
        ctx.globalAlpha = 0.9;
        drawCoinFace(x - dir * 16 + nudge, y, 7, now, true);
        ctx.fillStyle = '#f5cf5a';
        ctx.beginPath();
        ctx.moveTo(x + 10 * dir + nudge, y);
        ctx.lineTo(x - 4 * dir + nudge, y - 9);
        ctx.lineTo(x - 4 * dir + nudge, y + 9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    if (alcoveOpenedAt >= 0 && clock - alcoveOpenedAt < 2800) {
        const fade = Math.min(1, (2800 - (clock - alcoveOpenedAt)) / 500);
        const text = 'The coin that was lost is shining in the alcove!';
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const w = ctx.measureText(text).width + 32;
        ctx.fillStyle = 'rgba(12, 9, 10, 0.78)';
        roundRect(WIDTH / 2 - w / 2, 18, w, 34, 8);
        ctx.fillStyle = '#f5cf5a';
        ctx.fillText(text, WIDTH / 2, 36);
        ctx.restore();
    }
}

// A red wash and a word of encouragement when a life has just gone.
function drawLifeLost() {
    if (clock >= flashUntil) return;
    const fade = (flashUntil - clock) / 700;
    ctx.fillStyle = `rgba(150, 36, 20, ${fade * 0.4})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (lives <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, fade * 1.6);
    ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(
        `Seek again - ${lives} ${lives === 1 ? 'life' : 'lives'} left`,
        WIDTH / 2,
        HEIGHT / 2 - 40
    );
    ctx.restore();
}

function draw() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    drawBackground(now);

    ctx.save();
    ctx.translate(-cameraX, 0);
    drawTiles(now);
    if (alcove) drawAlcove(now);
    drawScaffolds();
    drawOilJars();
    drawCoins(now);
    drawHazards(now);
    const lamp = drawPlayer(now);
    drawSparkles();
    ctx.restore();

    drawDarkness(lamp, now);
    drawAlcoveHint(now);
    drawLifeLost();
    updateHud();
}

// -------------------------------------------------------------------------
// Input
// -------------------------------------------------------------------------
const JUMP_KEYS = [' ', 'Spacebar', 'ArrowUp', 'w', 'W'];
const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'];

document.addEventListener('keydown', e => {
    const k = e.key;

    if (k === 'p' || k === 'P') {
        if (state === 'running') pauseGame();
        else if (state === 'paused') resumeGame();
        e.preventDefault();
        return;
    }

    if ((k === 'r' || k === 'R') && (state === 'running' || state === 'paused')) {
        loseLife();
        if (state === 'running') {
            overlay.classList.remove('visible');
            runLoop();
        }
        e.preventDefault();
        return;
    }

    if (JUMP_KEYS.includes(k)) {
        e.preventDefault();
        if (state === 'idle' || state === 'over' || state === 'won') {
            startGame();
            return;
        }
        if (state === 'cleared') {
            nextRoom();
            return;
        }
        if (state === 'running') jumpHeld = true;
        return;
    }

    if (MOVE_KEYS.includes(k)) {
        if (state === 'idle') {
            startGame();
            e.preventDefault();
            return;
        }
        keys[k] = true;
        e.preventDefault();
    }
});

document.addEventListener('keyup', e => {
    const k = e.key;
    if (JUMP_KEYS.includes(k)) jumpHeld = false;
    if (MOVE_KEYS.includes(k)) keys[k] = false;
});

// Losing the window should not leave her running into a hazard.
window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    jumpHeld = false;
    if (state === 'running') pauseGame();
});

btnStart.addEventListener('click', () => {
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') nextRoom();
    else startGame();
});

// -------------------------------------------------------------------------
// Init - the title screen shows the first room, unlit and waiting
// -------------------------------------------------------------------------
try {
    best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
} catch (e) {
    best = 0; // private browsing - nothing was remembered
}
loadLevel(0);
state = 'idle';
updateHud();
draw();
