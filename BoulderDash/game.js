// Place of Sapphires — dig through the earth, gather sapphires, and reach the
// way out without a falling stone landing on you. After the miners of Job 28.
//
// The world is a tile grid. The miner acts on key presses; stones and water
// advance on a fixed timer through a discrete `step()`. State lives in
// top-level (global-scope) variables and the simulation is separate from the
// rendering, so the Playwright tests can carve an exact grid, call `step()`,
// `movePlayer()` or `update(dt)` directly, and assert on the result.

// ---------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------
const EMPTY = 0;
const DIRT = 1;
const WALL = 2;
const BOULDER = 3;
const DIAMOND = 4;             // a sapphire
const EXIT = 5;
const WATER = 6;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const COLS = 20;
const ROWS = 14;
const TILE = 32;               // world units per cell; fitBoard() scales them
const WORLD_W = COLS * TILE;
const WORLD_H = ROWS * TILE;

const DIAMOND_POINTS = 25;
const EXTRA_POINTS = 50;       // each sapphire beyond the quota
const LAMP_POINTS = 2;         // per whole second of oil left
const START_LIVES = 3;
const STEP_S = 0.15;           // seconds between physics ticks
const FLOW_TICKS = 4;          // water moves once in this many ticks
const MOVE_S = 0.12;           // seconds per cell with a direction held
const FIRST_MOVE_S = 0.2;      // a little longer before the first repeat
const LOW_LAMP = 20;           // seconds left when the light starts closing in
const RESULT_GRACE_MS = 400;   // keys are ignored this long after a result
const BEST_KEY = 'boulderdash-best';
const UNLOCKED_KEY = 'boulderdash-unlocked';

// The twelve shafts, one for each of the first twelve verses of Job 28 (KJV).
//   W rock wall   . earth   O stone   * sapphire   ~ water
//   P miner       E way out   (space) empty
// tests/solutions.json holds a proven way through each of them.
const LEVELS = [
    {
        name: 'A Vein for the Silver', ref: 'Job 28:1', need: 7, lamp: 120, hue: 25, sat: 35,
        verse: 'Surely there is a vein for the silver, and a place for gold where they fine it.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'WP.......O..*......W',
            'W..O....*....O.....W',
            'W.....*...O......O.W',
            'W..O......*.....O..W',
            'W......O.....*.....W',
            'W..*......O....O...W',
            'W.....O......*....OW',
            'W..O....*.....O....W',
            'W......*....O......W',
            'W...O......*....O..W',
            'W.....O....*...O...W',
            'W..........*.....E.W',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'Out of the Earth', ref: 'Job 28:2', need: 9, lamp: 120, hue: 14, sat: 30,
        verse: 'Iron is taken out of the earth, and brass is molten out of the stone.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'WP.....O*...O......W',
            'W.......O.........*W',
            'W..*...O...OOO..O..W',
            'WWWWWWWWWWWWWW.O...W',
            'W.*...O.......O...OW',
            'WO............*...*W',
            'W*...*O...O...O....W',
            'W.O...WWWWWWWWWWWWWW',
            'W.O..OO.......*..O.W',
            'W..*..O..*..O.....*W',
            'W....O.....O*...*..W',
            'WE..........O......W',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'An End to Darkness', ref: 'Job 28:3', need: 10, lamp: 130, hue: 260, sat: 14,
        verse: 'He setteth an end to darkness, and searcheth out all perfection.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W....*W..O...W.*.*.W',
            'W.*O..W.*..*.W....OW',
            'W...............*O.W',
            'W*...*W.....OW.....W',
            'WWW.WWWWW.OWWWWW.WWW',
            'W...*.W......W.O.O.W',
            'W.O...WO..P..W...*.W',
            'W.O.........*.O.O..W',
            'W..O..W..*OO.WOO...W',
            'WWW.WWWWW.OWWWWW.WWW',
            'WO....WO..O..W....OW',
            'W.*...O....OOWOO.*EW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'The Flood Breaketh Out', ref: 'Job 28:4', need: 9, lamp: 120, hue: 170, sat: 18,
        verse: 'The flood breaketh out from the inhabitant; even the waters forgotten of the foot.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'WP...*.O..........EW',
            'W...O......O*.W...WW',
            'WO...*.O...O.OW....W',
            'WO......O...O...O..W',
            'WWWWWW~~~WWWWW*....W',
            'W.......*.........WW',
            'W*....*.....O..*...W',
            'W.....WWO...O...O.OW',
            'W.O........*.....OOW',
            'W.*O..*O.*...WWW..*W',
            'W...........O....O.W',
            'W...........*.O.*..W',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'As It Were Fire', ref: 'Job 28:5', need: 11, lamp: 120, hue: 8, sat: 42,
        verse: 'As for the earth, out of it cometh bread: and under it is turned up as it were fire.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W......O........OO.W',
            'W.*O.....OOO...*...W',
            'W.O.WW...*.O*.WWO..W',
            'W....O...OO.......*W',
            'W..*..O..O....*.*O.W',
            'W..O...WW..WWO....*W',
            'WO.*...*.O.OOO.OO..W',
            'W..O.O.......O.....W',
            'W.*.WWO...O.O.WW..OW',
            'W........O.*....*O.W',
            'W.......OO..O...O..W',
            'WP...*.O.....O..*.EW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'The Place of Sapphires', ref: 'Job 28:6', need: 16, lamp: 140, hue: 215, sat: 24,
        verse: 'The stones of it are the place of sapphires: and it hath dust of gold.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W*O..O..*.....O....W',
            'W..*.*O..P.....*...W',
            'W.O.OWWW...*WWWO..OW',
            'W...W..O....O..W..*W',
            'W..W...*..*..O..W..W',
            'W.*W.OO..O..*...W..W',
            'WO.W....*.O..OO.W..W',
            'W..*W......*...W...W',
            'W*...WWW.*..WWWO.*.W',
            'W....O.....*.*.*.O.W',
            'W.*O...*...........W',
            'W.O..O...E..*O.O.*.W',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'A Path No Fowl Knoweth', ref: 'Job 28:7', need: 11, lamp: 110, hue: 95, sat: 18,
        verse: 'There is a path which no fowl knoweth, and which the vulture’s eye hath not seen.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'WP....W.OO...WO....W',
            'W.....WO...*.W..*..W',
            'W...O.W..WO..W.OWO.W',
            'W..W..WO.W...W.OWO.W',
            'W..W.*W..W.*....W..W',
            'W.*W..WO*WO..O*.W..W',
            'W..W*....WO*.W.OW.*W',
            'W..W...*OW...W..W.OW',
            'W..W..W..W.O*W..W..W',
            'W..WO.W.*W...W..W..W',
            'W.*..OW......W.O*..W',
            'W.OO..W..OO.*W....EW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'Where No Lion Passed', ref: 'Job 28:8', need: 12, lamp: 120, hue: 38, sat: 32,
        verse: 'The lion’s whelps have not trodden it, nor the fierce lion passed by it.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W.*....O.*....O.O..W',
            'W..O*O.O......*.O..W',
            'W..O...*.O.*..O...*W',
            'WO*WWWWWWWWWWWWWW..W',
            'W..W            W.OW',
            'WO.W            W..W',
            'W.........P.O......W',
            'W..WWWWWW..WWWWWW.OW',
            'W*.O.O..O*O......*OW',
            'WO..*...OOO....O...W',
            'W........O.OOOO..*.W',
            'WE*..*O.*....*...O.W',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'Mountains by the Roots', ref: 'Job 28:9', need: 13, lamp: 110, hue: 290, sat: 16,
        verse: 'He putteth forth his hand upon the rock; he overturneth the mountains by the roots.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W.P....O...O*.....EW',
            'W...*.O..*.O..*....W',
            'W.*.O.*O.OO.......OW',
            'WOO.O..OWWWW.*..OO.W',
            'W.....OO.*..O..*..*W',
            'W...OWW*....OWWO...W',
            'W*....O.O......*..OW',
            'W.OWO.....O*O...W.OW',
            'WO......OO.O.......W',
            'W..*..WW.*O.WW.O...W',
            'WO.O.*OOO....O.O..OW',
            'W..O..OO*.OOO.....OW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'Rivers Among the Rocks', ref: 'Job 28:10', need: 12, lamp: 110, hue: 190, sat: 20,
        verse: 'He cutteth out rivers among the rocks; and his eye seeth every precious thing.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W.*.O..O*.........OW',
            'W~W..*..O..*...O..~W',
            'WWW....*......*.OWWW',
            'WO*......O.*OO....*W',
            'W..O.*...........O.W',
            'WWWWW..O~~~~..OWWWWW',
            'W.......WWWW.O.*.O*W',
            'WO......*.O.O.O....W',
            'W..*.......*...*...W',
            'W...WWWO.O...WWW.*.W',
            'W...O..O.O....O*O..W',
            'WP..*....O..O.O...EW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'The Floods Bound', ref: 'Job 28:11', need: 13, lamp: 110, hue: 150, sat: 20,
        verse: 'He bindeth the floods from overflowing; and the thing that is hid bringeth he forth to light.',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'WP.*..~.*.O..~..*.~W',
            'W....WWW....WWW...WW',
            'WO.*...*..O..O*....W',
            'WO......O..OO...*..W',
            'W~.O....OWW.O..O..~W',
            'WWWO..*WWWWWW.O*.WWW',
            'W..*.OO.O..O....O..W',
            'W..O..*O.O.....*...W',
            'W...*.O..O*......*.W',
            'W~~W.O.W~~~W*..W~~~W',
            'WWWW..OWWWWWO.OWWWWW',
            'W*O..*.....*O.*...EW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
    {
        name: 'Where Shall Wisdom Be Found?', ref: 'Job 28:12', need: 15, lamp: 110, hue: 330, sat: 20,
        verse: 'But where shall wisdom be found? and where is the place of understanding?',
        map: [
            'WWWWWWWWWWWWWWWWWWWW',
            'W~OOO.......*......W',
            'WWWO*WWWWWWWWWW.OWWW',
            'W.O..O....*...*..*.W',
            'W...W.O.O....O.W..OW',
            'W*.OWOOOWWWWO.*W*O*W',
            'W....*..WE..*O.....W',
            'W.*OWO..WWWW..OW.*.W',
            'W.O.W...OO...*.WOO.W',
            'W*O..*...O...O....*W',
            'WWWOOWWWW.OWWWW.OWWW',
            'W..*.*...*O.O.OO.O~W',
            'WP..OOO.....*O...*WW',
            'WWWWWWWWWWWWWWWWWWWW',
        ],
    },
];

const LAST_VERSE = 'Behold, the fear of the LORD, that is wisdom; and to depart from evil is understanding.';

const CHAR_TO_TILE = {
    'W': WALL, '.': DIRT, 'O': BOULDER, '*': DIAMOND, 'E': EXIT, ' ': EMPTY, 'P': EMPTY, '~': WATER,
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
// 'ready' | 'running' | 'paused' | 'lost' (a life) | 'cleared' (a shaft)
// | 'won' (all twelve) | 'over'
let state = 'ready';
let level = 0;                 // the shaft on screen
let chosen = 0;                // the shaft the next run starts in
let unlocked = 0;              // the furthest shaft reached, saved
let grid = [];                 // grid[y][x]
let player = { x: 1, y: 1 };
let score = 0;
let levelScore = 0;            // the score this shaft was entered with
let collected = 0;
let required = LEVELS[0].need;
let lives = START_LIVES;
let lamp = LEVELS[0].lamp;     // seconds of oil left
let best = 0;
let falling = new Set();       // keys of cells whose object is currently falling
let ticks = 0;                 // physics ticks since the shaft began
let acc = 0;
let held = [];                 // directions held down, newest last
let moveTimer = 0;             // seconds until a held direction moves again
let resultAt = -Infinity;      // when the last result screen came up

// Only for drawing: where things slid from, in cells.
let slides = new Map();        // cell key -> { dx, dy }
let playerSlide = { dx: 0, dy: 0, t: 0 };
let facing = 1;

function key(x, y) { return y * COLS + x; }

// ---------------------------------------------------------------------------
// Saved progress. Storage can be blocked, so every access is guarded.
// ---------------------------------------------------------------------------
function readNumber(name, max) {
    let n = 0;
    try { n = parseInt(localStorage.getItem(name), 10); } catch (e) { /* blocked */ }
    return n > 0 ? Math.min(n, max) : 0;
}

function save(name, value) {
    try { localStorage.setItem(name, String(value)); } catch (e) { /* blocked */ }
}

// ---------------------------------------------------------------------------
// Level setup
// ---------------------------------------------------------------------------
function loadLevel(i) {
    level = i;
    const spec = LEVELS[i];
    grid = spec.map.map((line, y) => [...line].map((ch, x) => {
        if (ch === 'P') player = { x, y };
        return CHAR_TO_TILE[ch];
    }));
    required = spec.need;
    lamp = spec.lamp;
    collected = 0;
    falling = new Set();
    ticks = 0;
    acc = 0;
    moveTimer = FIRST_MOVE_S;
    slides = new Map();
    playerSlide.t = 0;
}

// ---------------------------------------------------------------------------
// Player action
// ---------------------------------------------------------------------------
function movePlayer(dx, dy) {
    if (state !== 'running') return;
    const nx = player.x + dx, ny = player.y + dy;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return;
    if (dx) facing = dx;

    const t = grid[ny][nx];
    if (t === WALL || t === WATER) return;

    if (t === EXIT) {
        if (exitOpen()) win();
        return;                               // a closed way out is a wall
    }

    if (t === BOULDER) {
        if (dy !== 0) return;                 // stones only shove sideways
        const bx = nx + dx;
        if (bx < 0 || bx >= COLS) return;
        const beyond = grid[ny][bx];
        if (beyond !== EMPTY && beyond !== WATER) return;
        grid[ny][bx] = BOULDER;
        slides.set(key(bx, ny), { dx: -dx, dy: 0 });
    }

    if (t === DIAMOND) {
        score += collected >= required ? EXTRA_POINTS : DIAMOND_POINTS;
        collected++;
    }
    grid[ny][nx] = EMPTY;
    player.x = nx; player.y = ny;
    playerSlide = { dx: -dx, dy: -dy, t: 1 };
    syncHud();
}

function exitOpen() {
    return collected >= required;
}

// ---------------------------------------------------------------------------
// Physics — one discrete tick. Stones and sapphires fall into open space (or
// sink through water) and roll off rounded objects. One that is already
// falling when it reaches the miner costs a life. Processed bottom-up so each
// object settles before the one above it.
// ---------------------------------------------------------------------------
function roundable(t) { return t === BOULDER || t === DIAMOND; }
function sinksInto(t) { return t === EMPTY || t === WATER; }

function step() {
    const g = grid;
    const next = new Set();
    let hit = '';
    slides = new Map();
    ticks++;

    const clear = (x, y) => g[y][x] === EMPTY && !(player.x === x && player.y === y);
    const move = (x, y, dx, dy) => {
        g[y + dy][x + dx] = g[y][x];
        g[y][x] = EMPTY;
        next.add(key(x + dx, y + dy));
        slides.set(key(x + dx, y + dy), { dx: -dx, dy: -dy });
    };

    for (let y = ROWS - 2; y >= 0; y--) {
        for (let x = 0; x < COLS; x++) {
            if (!roundable(g[y][x])) continue;
            if (next.has(key(x, y))) continue;      // rolled here in this very tick

            const below = g[y + 1][x];
            if (player.x === x && player.y === y + 1) {
                // Resting overhead it is held up; already falling, it lands.
                if (falling.has(key(x, y))) hit = 'A falling stone struck you';
            } else if (sinksInto(below)) {
                move(x, y, 0, 1);
            } else if (roundable(below)) {
                if (x > 0 && clear(x - 1, y) && clear(x - 1, y + 1)) move(x, y, -1, 0);
                else if (x < COLS - 1 && clear(x + 1, y) && clear(x + 1, y + 1)) move(x, y, 1, 0);
            }
        }
    }
    falling = next;

    if (ticks % FLOW_TICKS === 0 && flow() && !hit) hit = 'The flood swept you away';
    if (hit) loseLife(hit);
}

/**
 * Water runs down if it can and sideways if it cannot; it never rises, and
 * earth holds it back. Returns true if it reached the miner.
 */
function flow() {
    const wet = [];
    for (let y = 0; y < ROWS - 1; y++) {
        for (let x = 1; x < COLS - 1; x++) {
            if (grid[y][x] !== WATER) continue;
            if (grid[y + 1][x] === EMPTY) { wet.push([x, y + 1]); continue; }
            for (const nx of [x - 1, x + 1]) if (grid[y][nx] === EMPTY) wet.push([nx, y]);
        }
    }
    let swept = false;
    for (const [x, y] of wet) {
        if (player.x === x && player.y === y) swept = true;
        else grid[y][x] = WATER;
    }
    return swept;
}

/** Moves the running game on by `dt` seconds: held keys, the lamp, the stones. */
function update(dt) {
    if (state !== 'running') return;
    playerSlide.t = Math.max(0, playerSlide.t - dt / MOVE_S);

    if (held.length) {
        moveTimer -= dt;
        while (moveTimer <= 0 && state === 'running') {
            moveTimer += MOVE_S;
            movePlayer(...held[held.length - 1]);
        }
    }

    acc += dt;
    while (acc >= STEP_S && state === 'running') {
        acc -= STEP_S;
        step();
    }
    if (state !== 'running') return;

    lamp = Math.max(0, lamp - dt);
    if (lamp === 0) loseLife('Your lamp went out');
    syncHud();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function enterLevel(i) {
    loadLevel(i);
    levelScore = score;
    state = 'running';
    overlay.classList.remove('visible');
    syncHud();
}

/** A new run, with three lives, from the chosen shaft. */
function startGame() {
    score = 0;
    lives = START_LIVES;
    enterLevel(chosen);
}

/** What the big button does, whatever screen is up. */
function proceed() {
    if (state === 'paused') resumeGame();
    else if (state === 'cleared') enterLevel(level + 1);
    else if (state === 'lost') { score = levelScore; enterLevel(level); }
    else if (state !== 'running') startGame();
}

function win() {
    const oil = Math.floor(lamp) * LAMP_POINTS;
    score += oil;
    recordBest();
    if (level === LEVELS.length - 1) {
        state = 'won';
        chosen = 0;
        showOverlay('Where Wisdom Is Found', 'Score: ' + score,
            'All twelve shafts are behind you. “' + LAST_VERSE + '” — Job 28:28', 'Play Again');
        return;
    }
    state = 'cleared';
    chosen = level + 1;
    if (chosen > unlocked) {
        unlocked = chosen;
        save(UNLOCKED_KEY, unlocked);
    }
    showOverlay('Shaft ' + (level + 1) + ' Cleared', 'Score: ' + score + ' (lamp oil +' + oil + ')',
        'Next: ' + LEVELS[chosen].name, 'Next Shaft');
}

function loseLife(reason) {
    lives--;
    if (lives <= 0) { gameOver(reason); return; }
    state = 'lost';
    recordBest();
    showOverlay(reason, lives + (lives === 1 ? ' life left' : ' lives left'),
        reason.includes('lamp') ? 'Watch the lamp: each shaft has only so much oil' :
            'The shaft starts again as you found it', 'Try Again');
}

function gameOver(reason) {
    state = 'over';
    chosen = level;
    recordBest();
    showOverlay('Game Over', 'Score: ' + score,
        (reason ? reason + '. ' : '') + 'Press Space to dig again', 'Play Again');
}

function recordBest() {
    if (score > best) {
        best = score;
        save(BEST_KEY, best);
    }
    syncHud();
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Paused', '', 'Walled in? Restarting the shaft costs a life', 'Resume');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    overlay.classList.remove('visible');
}

/** The way out when a fallen stone has sealed the last path. Pause screen only. */
function restartShaft() {
    if (state !== 'paused') return;
    loseLife('You climbed back out');
    if (state === 'lost') proceed();
}

function chooseShaft(i) {
    if (!pickerOpen() || i < 0 || i > unlocked) return;
    chosen = i;
    loadLevel(i);
    syncHud();
    updatePicker();
}

function pickerOpen() { return state === 'ready' || state === 'over' || state === 'won'; }

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const overlay = $('overlay');
const btnStart = $('btn-start');
const gameEl = document.querySelector('.game');
const boardWrap = $('canvas-wrapper');

function setText(id, text) {
    const el = $(id);
    if (el.dataset.shown === text) return;      // the touch layer may reword what is shown
    el.dataset.shown = text;
    el.textContent = text;
}

function syncHud() {
    const spec = LEVELS[level];
    setText('shaft', (level + 1) + '/' + LEVELS.length);
    setText('collected', String(collected));
    setText('required', String(required));
    setText('lamp', String(Math.ceil(lamp)));
    setText('lives', String(lives));
    setText('score', String(score));
    setText('best', String(best));
    setText('caption-name', spec.name);
    setText('caption-verse', '“' + spec.verse + '” — ' + spec.ref);
    $('stat-lamp').classList.toggle('low', lamp <= LOW_LAMP);
    $('stat-gems').classList.toggle('done', exitOpen());
}

function showOverlay(title, scoreText, sub, button) {
    $('overlay-title').textContent = title;
    $('overlay-score').textContent = scoreText;
    $('overlay-sub').textContent = sub;
    btnStart.textContent = button;
    $('btn-restart').hidden = state !== 'paused';
    updatePicker();
    overlay.classList.add('visible');
    if (state !== 'paused') resultAt = performance.now();
    syncHud();
}

function updatePicker() {
    $('picker').hidden = !pickerOpen() || unlocked === 0 && state !== 'ready';
    $('pick-name').textContent = (chosen + 1) + '. ' + LEVELS[chosen].name;
    $('pick-note').textContent = LEVELS[chosen].ref;
    $('btn-prev').disabled = chosen === 0;
    $('btn-next').disabled = chosen >= unlocked;
}

// ---------------------------------------------------------------------------
// Fitting the screen: the largest 10:7 board the window has room for.
// ---------------------------------------------------------------------------
const MAX_VIEW_W = 1000;
const MIN_VIEW_W = 200;
let viewScale = 1;             // canvas pixels per world unit

function fitBoard() {
    const bar = $('tc-bar');
    const wide = window.innerWidth > window.innerHeight;
    const pad = document.body.style;
    pad.paddingLeft = pad.paddingRight = pad.paddingBottom = '';
    if (bar && wide) {
        // Sideways, the pad and the pause button each get their own margin.
        const l = bar.querySelector('.tc-left').getBoundingClientRect();
        const r = bar.querySelector('.tc-right').getBoundingClientRect();
        pad.paddingLeft = Math.ceil(l.right + 4) + 'px';
        pad.paddingRight = Math.ceil(window.innerWidth - r.left + 4) + 'px';
    } else if (bar) {
        pad.paddingBottom = Math.ceil(bar.getBoundingClientRect().height) + 'px';
    }

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    // The text wraps differently at different widths, so its height depends on
    // the answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const chromeW = gameEl.offsetWidth - boardWrap.offsetWidth;
        const chromeH = gameEl.offsetHeight - boardWrap.offsetHeight;
        w = Math.max(MIN_VIEW_W, Math.floor(Math.min(w, roomW - chromeW, (roomH - chromeH) * COLS / ROWS)));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.floor(w * ROWS / COLS) + 'px';
    }
    boardWrap.style.setProperty('--view-w', w + 'px');

    // Whole device pixels per cell, so there are no seams between tiles.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cell = Math.max(8, Math.round(w * dpr / COLS));
    if (canvas.width !== cell * COLS) canvas.width = cell * COLS;
    if (canvas.height !== cell * ROWS) canvas.height = cell * ROWS;
    viewScale = cell / TILE;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = $('tc-bar');
    const now = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0, level,
        $('hud').offsetHeight].join();              // it wraps as the score grows
    if (now === fitKey) return;
    fitKey = now;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const VOID = '#0c0a0d';

function render(time) {
    const { hue, sat } = LEVELS[level];
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.fillStyle = VOID;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            const t = grid[y][x];
            if (t === DIRT) drawDirt(x, y, hue, sat);
            else if (t === WALL) drawWall(x, y, hue, sat);
            else if (t === EXIT) drawExit(x, y, time);
            else if (t === WATER) drawWater(x, y, time);
        }
    }

    // Stones glide between cells: the logic has already moved them, so draw
    // them part of the way back to where they came from.
    const back = 1 - Math.min(1, acc / STEP_S);
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            const t = grid[y][x];
            if (!roundable(t)) continue;
            const s = slides.get(key(x, y));
            const px = (x + (s ? s.dx * back : 0)) * TILE;
            const py = (y + (s ? s.dy * back : 0)) * TILE;
            if (t === BOULDER) drawBoulder(px, py, x * 7 + y * 3);
            else drawSapphire(px, py, x * 5 + y * 11, time);
        }
    }

    const px = (player.x + playerSlide.dx * playerSlide.t) * TILE;
    const py = (player.y + playerSlide.dy * playerSlide.t) * TILE;
    drawPlayer(px, py, time);
    drawLamplight(px + TILE / 2, py + TILE / 2, time);
}

/** A fixed pseudo-random number for a cell, so textures do not shimmer. */
function noise(x, y, n) {
    const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
    return v - Math.floor(v);
}

function drawDirt(x, y, hue, sat) {
    const px = x * TILE, py = y * TILE;
    ctx.fillStyle = `hsl(${hue} ${sat}% ${24 + noise(x, y, 0) * 3}%)`;
    ctx.fillRect(px, py, TILE, TILE);
    for (let i = 1; i <= 6; i++) {
        ctx.fillStyle = i % 2 ? `hsl(${hue} ${sat}% 17%)` : `hsl(${hue} ${sat}% 34%)`;
        const size = 2 + noise(x, y, i) * 3;
        ctx.fillRect(px + noise(x, y, i + 10) * (TILE - size), py + noise(x, y, i + 20) * (TILE - size), size, size);
    }
}

function drawWall(x, y, hue, sat) {
    const px = x * TILE, py = y * TILE;
    ctx.fillStyle = `hsl(${hue} ${sat / 3}% 30%)`;
    ctx.fillRect(px, py, TILE, TILE);
    const course = TILE / 2;
    for (let row = 0; row < 2; row++) {
        const shift = (row + y) % 2 ? -course / 2 : 0;
        for (let i = 0; i < 3; i++) {
            const left = Math.max(0, shift + i * course + 1);
            const right = Math.min(TILE, shift + (i + 1) * course - 1);
            if (right <= left) continue;
            ctx.fillStyle = `hsl(${hue} ${sat / 3}% ${44 + noise(x * 3 + i, y * 2 + row, 1) * 9}%)`;
            ctx.fillRect(px + left, py + row * course + 1, right - left, course - 2);
        }
    }
}

function drawExit(x, y, time) {
    const px = x * TILE, py = y * TILE;
    const open = exitOpen();
    ctx.fillStyle = '#4a3a2a';
    ctx.fillRect(px, py, TILE, TILE);
    // A timbered doorway: barred until the quota is met, then full of daylight.
    if (open) {
        const g = ctx.createLinearGradient(px, py, px, py + TILE);
        g.addColorStop(0, '#fffbe0');
        g.addColorStop(1, '#ffcf5c');
        ctx.globalAlpha = 0.8 + 0.2 * Math.sin(time * 5);
        ctx.fillStyle = g;
    } else ctx.fillStyle = '#17110c';
    ctx.fillRect(px + 6, py + 6, TILE - 12, TILE - 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#9a7245';
    ctx.fillRect(px + 2, py + 2, TILE - 4, 5);
    ctx.fillRect(px + 2, py + 2, 5, TILE - 2);
    ctx.fillRect(px + TILE - 7, py + 2, 5, TILE - 2);
    if (!open) {
        ctx.fillRect(px + 6, py + 13, TILE - 12, 3);
        ctx.fillRect(px + 6, py + 22, TILE - 12, 3);
    }
}

function drawWater(x, y, time) {
    const px = x * TILE, py = y * TILE;
    ctx.fillStyle = '#1f6fa8';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(190, 232, 255, 0.45)';
    for (let i = 0; i < 2; i++) {
        const drift = (noise(x, y, i) * TILE + time * 9) % (TILE - 10);
        ctx.fillRect(px + drift, py + 9 + i * 13, 10, 2);
    }
    if (y > 0 && grid[y - 1][x] !== WATER) {
        ctx.fillStyle = '#8fd0f5';
        ctx.fillRect(px, py, TILE, 3);
    }
}

function drawBoulder(px, py, seed) {
    const cx = px + TILE / 2, cy = py + TILE / 2, r = TILE / 2 - 1.5;
    const g = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, r);
    g.addColorStop(0, '#e4ded2');
    g.addColorStop(0.55, '#a59d90');
    g.addColorStop(1, '#5d564d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(50, 44, 38, 0.55)';
    ctx.lineWidth = 1.5;
    const a = seed % 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
    ctx.lineTo(cx + Math.cos(a + 0.7) * 5, cy + Math.sin(a + 0.7) * 5);
    ctx.lineTo(cx + Math.cos(a + 1.6) * 7, cy + Math.sin(a + 1.6) * 7);
    ctx.stroke();
}

function drawSapphire(px, py, seed, time) {
    const cx = px + TILE / 2, cy = py + TILE / 2;
    const tri = (color, ...pts) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x, cy + y) : ctx.moveTo(cx + x, cy + y)));
        ctx.closePath();
        ctx.fill();
    };
    tri('#2f6bff', [-12, -3], [-7, -10], [7, -10], [12, -3], [0, 12]);
    tri('#7fb0ff', [-7, -10], [7, -10], [5, -3], [-5, -3]);
    tri('#5a92ff', [-5, -3], [5, -3], [0, 12]);
    tri('#bcd6ff', [-12, -3], [-7, -10], [-5, -3]);
    const glint = Math.sin(time * 2.2 + seed);
    if (glint > 0.85) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(cx - 7, cy - 8, 8, 2);
        ctx.fillRect(cx - 4, cy - 11, 2, 8);
    }
}

function drawPlayer(px, py, time) {
    const cx = px + TILE / 2;
    const stride = playerSlide.t > 0 ? Math.sin(time * 30) * 3 : 0;
    ctx.fillStyle = '#3b2a1c';                               // feet
    ctx.fillRect(cx - 7 + stride, py + 27, 6, 4);
    ctx.fillRect(cx + 1 - stride, py + 27, 6, 4);
    ctx.fillStyle = '#d9793f';                               // tunic and belt
    ctx.beginPath();
    ctx.moveTo(cx - 6, py + 14);
    ctx.lineTo(cx + 6, py + 14);
    ctx.lineTo(cx + 9, py + 28);
    ctx.lineTo(cx - 9, py + 28);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3e3c3';
    ctx.fillRect(cx - 7.5, py + 20, 15, 2.5);
    ctx.fillStyle = '#e0ac7e';                               // face, beard, headcloth
    ctx.beginPath();
    ctx.arc(cx, py + 9, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3b24';
    ctx.fillRect(cx - 4 + facing, py + 11, 8, 5);
    ctx.fillStyle = '#f7f0df';
    ctx.beginPath();
    ctx.arc(cx, py + 7.5, 7, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(facing > 0 ? cx - 7 : cx + 4, py + 7, 3, 8);
    ctx.fillStyle = '#1c130c';                               // eyes
    ctx.fillRect(cx - 3 + facing * 1.5, py + 8.5, 2, 2);
    ctx.fillRect(cx + 1 + facing * 1.5, py + 8.5, 2, 2);
    ctx.fillStyle = '#8a5a24';                               // clay lamp and flame
    ctx.fillRect(cx + facing * 11 - 4, py + 19, 8, 4);
    ctx.fillStyle = '#ffd65a';
    ctx.beginPath();
    ctx.ellipse(cx + facing * 11, py + 16 + Math.sin(time * 14) * 0.6, 2, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
}

/** A pool of light round the miner that draws in as the oil runs low. */
function drawLamplight(cx, cy, time) {
    const low = Math.max(0, 1 - lamp / LOW_LAMP);
    const reach = 520 - low * 300 + Math.sin(time * 9) * 3;
    const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, reach);
    g.addColorStop(0, 'rgba(255, 214, 120, 0.12)');
    g.addColorStop(0.3, 'rgba(255, 214, 120, 0)');
    g.addColorStop(1, `rgba(5, 3, 8, ${0.35 + low * 0.35})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
let lastTime = 0;
function loop(t) {
    const dt = lastTime ? Math.min(0.1, (t - lastTime) / 1000) : 0;
    lastTime = t;
    maybeFit();
    update(dt);
    render(t / 1000);
    requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const LEFT = [-1, 0], RIGHT = [1, 0], UP = [0, -1], DOWN = [0, 1];
const DIRECTIONS = {
    arrowleft: LEFT, a: LEFT, arrowright: RIGHT, d: RIGHT,
    arrowup: UP, w: UP, arrowdown: DOWN, s: DOWN,
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const dir = DIRECTIONS[k];
    if (dir) {
        e.preventDefault();
        if (e.repeat || held.includes(dir)) return;    // update() does the repeating
        held.push(dir);
        moveTimer = FIRST_MOVE_S;
        if (pickerOpen()) { if (dir[0]) chooseShaft(chosen + dir[0]); }
        else movePlayer(...dir);
    } else if (k === ' ' || k === 'spacebar' || k === 'enter') {
        // Let a focused button other than the main one do its own job.
        const el = document.activeElement;
        if (el && el.tagName === 'BUTTON' && el !== btnStart && el.offsetParent) return;
        e.preventDefault();
        if (e.repeat || state === 'running') return;
        if (state === 'paused' ? el !== btnStart : performance.now() - resultAt < RESULT_GRACE_MS) return;
        proceed();
    } else if (k === 'p' || k === 'escape') {
        if (e.repeat) return;
        if (state === 'running') pauseGame();
        else resumeGame();
    } else if (k === 'r' && !e.repeat) restartShaft();
});

document.addEventListener('keyup', (e) => {
    const dir = DIRECTIONS[e.key.toLowerCase()];
    if (dir) held = held.filter((d) => d !== dir);
});

window.addEventListener('blur', () => { held = []; });
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    held = [];
    pauseGame();
});

btnStart.addEventListener('click', proceed);
$('btn-restart').addEventListener('click', restartShaft);
for (const [id, by] of [['btn-prev', -1], ['btn-next', 1]]) {
    $(id).addEventListener('click', (e) => {
        chooseShaft(chosen + by);
        if (e.detail) e.currentTarget.blur();   // after a mouse click, Space should start the game
    });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
best = readNumber(BEST_KEY, Infinity);
unlocked = readNumber(UNLOCKED_KEY, LEVELS.length - 1);
chosen = unlocked;
loadLevel(chosen);             // show the shaft behind the start screen
syncHud();
updatePicker();
requestAnimationFrame(loop);

// Every binding above is a top-level let/const/function, so the Playwright
// suite drives the game directly by name (`grid`, `player`, `step`, …), the
// convention the other games in this repo follow.
