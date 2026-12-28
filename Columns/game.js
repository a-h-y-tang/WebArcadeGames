// Twelve Foundations: a falling-jewel puzzle. The rules work on a plain grid;
// tick(ms) is the only thing that moves time on, and the page's size on screen
// is a rendering detail handled by fitWell() and draw().

// --- Board & cell dimensions (world units) ---
const COLS = 6;
const ROWS = 14;
const CELL = 40;
const WELL_W = COLS * CELL;
const PANEL_W = 80;              // next group and the twelve stones, right of the well
const WORLD_W = WELL_W + PANEL_W;
const WORLD_H = ROWS * CELL;

// The falling group always enters at the top of this column.
const SPAWN_COL = Math.floor((COLS - 1) / 2);

// Jewel palette. Each colour also has its own cut, so no two jewels are told
// apart by colour alone. A cut is a list of points around the cell's centre.
const COLORS = ['#ef3e4a', '#ffd02e', '#22b455', '#2f6bff', '#b04dff', '#5fe3f0'];
const NUM_COLORS = COLORS.length;
const polygon = (n, r, turn) => Array.from({ length: n }, (_, i) => {
    const a = turn + (i * 2 * Math.PI) / n;
    return [Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a))];
});
const CUTS = [
    polygon(8, 17, Math.PI / 8),                                     // round
    [[0, -18], [17, 0], [0, 18], [-17, 0]],                          // diamond
    [[-9, -17], [9, -17], [15, -11], [15, 11], [9, 17], [-9, 17], [-15, 11], [-15, -11]], // step cut
    polygon(6, 18, 0),                                               // hexagon
    [[-16, -15], [16, -15], [0, 17]],                                // trillion
    polygon(5, 18, -Math.PI / 2),                                    // pentagon
];

// Two things that are not jewels and never match.
const ROUGH = 6;                 // unhewn stone: breaks when a jewel beside it clears
const PEARL = 7;                 // clears every jewel of the colour it lands on
const PEARL_EVERY = 15;          // one group in this many is a pearl

// The endless game keeps the original curve: every 30 jewels is a level, and
// each level shortens the gravity interval (down to a floor).
const JEWELS_PER_LEVEL = 30;
const BASE_INTERVAL = 800;       // ms per gravity step at level 1
const LEVEL_STEP = 70;           // ms shaved off per level
const MIN_INTERVAL = 120;        // fastest the group can fall

const LOCK_MS = 450;             // a grounded group waits this long before it sets
const LOCK_MAX_MS = 1500;        // ...and never longer than this, however it is moved
const FLASH_MS = 260;            // matched jewels glow this long before they go
const RESULT_GRACE_MS = 500;     // keys are ignored this long after a result appears

// The stones of Revelation 21:19-20, in order. `rows` is the starting layout,
// bottom row last: # is rough stone, a digit is a jewel, . is empty.
const STAGES = [
    { name: 'Jasper',      stone: '#dcefe4', colors: 4, goal: 30, ms: 800, rows: [] },
    { name: 'Sapphire',    stone: '#3b6fe0', colors: 4, goal: 45, ms: 730, rows: [],
      tip: 'A pearl clears every jewel of the colour it lands on.' },
    { name: 'Chalcedony',  stone: '#a9c8d8', colors: 4, goal: 51, ms: 670, rows: ['##..##'],
      tip: 'Rough stones break when a jewel beside them clears.' },
    { name: 'Emerald',     stone: '#1fae62', colors: 5, goal: 48, ms: 620, rows: [] },
    { name: 'Sardonyx',    stone: '#c9785a', colors: 5, goal: 54, ms: 570, rows: ['#.##.#'] },
    { name: 'Sardius',     stone: '#cf3535', colors: 5, goal: 60, ms: 520, rows: ['#....#', '#....#', '#....#'] },
    { name: 'Chrysolite',  stone: '#cfc73c', colors: 5, goal: 66, ms: 470, rows: ['..##..', '..##..', '0.##.1'] },
    { name: 'Beryl',       stone: '#56d2c6', colors: 5, goal: 72, ms: 430, rows: ['#.#.#.', '######', '######'] },
    { name: 'Topaz',       stone: '#f3b73a', colors: 6, goal: 60, ms: 390, rows: ['.#..#.', '##..##'] },
    { name: 'Chrysoprase', stone: '#86cf5a', colors: 6, goal: 72, ms: 350, rows: ['##..##', '##..##', '##..##'] },
    { name: 'Jacinth',     stone: '#e8743a', colors: 6, goal: 84, ms: 315, rows: ['#....#', '#....#', '##..##', '######'] },
    { name: 'Amethyst',    stone: '#a06be8', colors: 6, goal: 99, ms: 280, rows: ['#.##.#', '#.##.#', '#.##.#', '######'] },
    { name: 'All Manner',  stone: '#f7dc8b', colors: 6, goal: Infinity, ms: BASE_INTERVAL, rows: [] },
];
const ENDLESS = STAGES.length - 1;
const LAST = ENDLESS - 1;
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth',
    'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const BEST_KEY = 'columns-best';
const UNLOCKED_KEY = 'columns-unlocked';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const play = document.getElementById('play');
const hud = document.getElementById('hud');
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const levelLabel = document.getElementById('level-label');
const leftEl = document.getElementById('left');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const picker = document.getElementById('picker');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnStart = document.getElementById('btn-start');

// --- State ---
let board, piece, next, score, level, cleared, best;
let state = 'idle';              // idle | running | paused | clear | over | won
let chosen = 0;                  // the stage being played, or lined up
let unlocked = 0;                // the furthest stage reached (0 to LAST)
let dealt;                       // groups dealt, to time the pearls
let flash;                       // { cells, chain, t } while matched jewels glow
let dropInterval, dropTimer;     // ms
let groundMs, groundTotal;       // ms the group has been resting
let resultAt = -Infinity;        // when the last result screen appeared
let bestBefore;                  // the record when this run began
let popups = [];                 // { text, x, y, t }: cosmetic only
let viewScale = 1;               // CSS pixels per world unit
let lastTime = null;

/** Storage can be blocked altogether; the game then simply forgets. */
function readNumber(key, max) {
    let n = 0;
    try { n = Number(localStorage.getItem(key)); } catch (_) { /* blocked */ }
    return Number.isInteger(n) && n > 0 ? Math.min(n, max) : 0;
}
function writeNumber(key, n) {
    try { localStorage.setItem(key, n); } catch (_) { /* blocked */ }
}

// -----------------------------------------------------------------------
// Seeded RNG (mulberry32) — keeps colour generation self-contained and
// reseedable, matching the other games in this repo.
// -----------------------------------------------------------------------
let rngState = 0x9e3779b9;
function seedRng(s) {
    rngState = s >>> 0;
}
function rand() {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randColor() {
    return Math.floor(rand() * STAGES[chosen].colors);
}
/** The three jewels of a new group, top to bottom; now and then, a pearl. */
function dealGroup() {
    dealt += 1;
    if (dealt % PEARL_EVERY === 0) return [PEARL, PEARL, PEARL];
    return [randColor(), randColor(), randColor()];
}

// -----------------------------------------------------------------------
// Board helpers
// -----------------------------------------------------------------------
function makeBoard() {
    const b = [];
    for (let r = 0; r < ROWS; r++) {
        b.push(new Array(COLS).fill(null));
    }
    return b;
}

function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

// The group occupies cells (row, col), (row+1, col), (row+2, col). It can fall
// when the cell just below the bottom jewel is on the board and empty.
function canFall() {
    if (!piece) return false;
    const below = piece.row + 3;
    return below <= ROWS - 1 && board[below][piece.col] === null;
}

// -----------------------------------------------------------------------
// Group actions
// -----------------------------------------------------------------------
function spawnPiece() {
    const col = SPAWN_COL;
    // If the entrance cells are occupied, the group cannot enter — game over.
    if (board[0][col] !== null || board[1][col] !== null || board[2][col] !== null) {
        piece = null;
        endGame();
        return false;
    }
    piece = { col, row: 0, cells: next };
    next = dealGroup();
    dropTimer = 0;
    groundMs = 0;
    groundTotal = 0;
    return true;
}

function movePiece(dir) {
    if (!piece) return false;
    const nc = piece.col + dir;
    if (nc < 0 || nc >= COLS) return false;
    if (board[piece.row][nc] !== null ||
        board[piece.row + 1][nc] !== null ||
        board[piece.row + 2][nc] !== null) {
        return false;
    }
    piece.col = nc;
    groundMs = 0; // a moved group gets a fresh moment to settle, up to LOCK_MAX_MS
    return true;
}

function cyclePiece() {
    if (!piece) return;
    const [a, b, c] = piece.cells;
    piece.cells = [c, a, b]; // bottom jewel wraps to the top
}

function softDrop() {
    if (!piece || !canFall()) return false;
    piece.row += 1;
    dropTimer = 0;
    return true;
}

/** The row the group would come to rest on if dropped now. */
function landingRow() {
    let row = piece.row;
    while (row + 3 < ROWS && board[row + 3][piece.col] === null) row += 1;
    return row;
}

function hardDrop() {
    if (!piece) return false;
    piece.row = landingRow();
    settle();
    return true;
}

function lockPiece() {
    board[piece.row][piece.col] = piece.cells[0];
    board[piece.row + 1][piece.col] = piece.cells[1];
    board[piece.row + 2][piece.col] = piece.cells[2];
    piece = null;
}

// -----------------------------------------------------------------------
// Matching, clearing, collapsing
// -----------------------------------------------------------------------
const MATCH_DIRS = [
    [0, 1],   // horizontal
    [1, 0],   // vertical
    [1, 1],   // diagonal ↘
    [1, -1],  // diagonal ↙
];

// Return every cell that belongs to a run of three or more same-colour jewels
// in any of the four directions, de-duplicated.
function findMatches() {
    const marked = new Set();
    for (const [dr, dc] of MATCH_DIRS) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const color = board[r][c];
                if (color === null || color >= NUM_COLORS) continue;
                // Only start counting at the beginning of a run.
                const pr = r - dr, pc = c - dc;
                if (inBounds(pr, pc) && board[pr][pc] === color) continue;
                // Measure the run forward.
                let len = 0, rr = r, cc = c;
                while (inBounds(rr, cc) && board[rr][cc] === color) {
                    len++; rr += dr; cc += dc;
                }
                if (len >= 3) {
                    rr = r; cc = c;
                    for (let k = 0; k < len; k++) {
                        marked.add(rr + ',' + cc);
                        rr += dr; cc += dc;
                    }
                }
            }
        }
    }
    return [...marked].map(s => {
        const [r, c] = s.split(',').map(Number);
        return { r, c };
    });
}

// Settle every column: surviving jewels fall to the bottom, gaps close.
function collapse() {
    for (let c = 0; c < COLS; c++) {
        const stack = [];
        for (let r = ROWS - 1; r >= 0; r--) {
            if (board[r][c] !== null) stack.push(board[r][c]);
        }
        for (let r = ROWS - 1; r >= 0; r--) {
            const idx = ROWS - 1 - r;
            board[r][c] = idx < stack.length ? stack[idx] : null;
        }
    }
}

/** What a landed pearl clears: itself, and every jewel of the colour below it. */
function pearlHit() {
    const cells = [0, 1, 2].map(i => ({ r: piece.row + i, c: piece.col }));
    const below = piece.row + 3 < ROWS ? board[piece.row + 3][piece.col] : null;
    if (below !== null) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) if (board[r][c] === below) cells.push({ r, c });
        }
    }
    return cells;
}

/** Adds the rough stones that touch a cleared cell. */
function withRough(cells) {
    const all = cells.slice();
    const seen = new Set(cells.map(({ r, c }) => r * COLS + c));
    for (const { r, c } of cells) {
        if (board[r][c] === ROUGH || board[r][c] === PEARL) continue;
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
            const rr = r + dr, cc = c + dc;
            if (!inBounds(rr, cc) || board[rr][cc] !== ROUGH || seen.has(rr * COLS + cc)) continue;
            seen.add(rr * COLS + cc);
            all.push({ r: rr, c: cc });
        }
    }
    return all;
}

/** Removes the cells, scores the jewels among them and settles the board. */
function clearCells(cells, chain) {
    let jewels = 0, x = 0, y = 0;
    for (const { r, c } of cells) {
        if (board[r][c] < NUM_COLORS) {
            jewels += 1;
            x += c;
            y += r;
        }
        board[r][c] = null;
    }
    collapse();
    if (jewels > 0) {
        const points = jewels * 10 * chain;
        score += points;
        cleared += jewels;
        popups.push({
            text: chain > 1 ? `+${points}  ×${chain}` : `+${points}`,
            x: Math.max(1.2, Math.min(COLS - 1.2, x / jewels + 0.5)) * CELL,
            y: (y / jewels + 0.5) * CELL, t: 0,
        });
        updateLevel();
        saveBest();
    }
    return jewels;
}

// Clear matches, score them, collapse, and repeat, all at once. Each repeat is
// one cascade link, worth progressively more. Play itself goes through settle()
// and tick(), which do the same with a glow before each link.
function resolveBoard() {
    let total = 0;
    for (let chain = 1; ; chain++) {
        const matches = findMatches();
        if (matches.length === 0) return total;
        total += clearCells(withRough(matches), chain);
    }
}

/** Sets the resting group into the board and starts whatever follows. */
function settle() {
    const pearl = piece.cells[0] === PEARL ? pearlHit() : null;
    if (downHeld) downSpent = true;
    lockPiece();
    follow(pearl || findMatches(), 1);
}

/** Glow the matches if there are any; otherwise finish the stage or carry on. */
function follow(matches, chain) {
    if (matches.length > 0) flash = { cells: withRough(matches), chain, t: 0 };
    else if (cleared >= STAGES[chosen].goal) stageClear();
    else spawnPiece();
}

// -----------------------------------------------------------------------
// Levels
// -----------------------------------------------------------------------
function dropIntervalFor(lvl) {
    return Math.max(MIN_INTERVAL, BASE_INTERVAL - (lvl - 1) * LEVEL_STEP);
}

function updateLevel() {
    const endless = chosen === ENDLESS;
    level = endless ? 1 + Math.floor(cleared / JEWELS_PER_LEVEL) : chosen + 1;
    dropInterval = endless ? dropIntervalFor(level) : STAGES[chosen].ms;
    levelLabel.textContent = endless ? 'Level' : 'Stage';
    levelEl.textContent = level;
    leftEl.textContent = endless ? '∞' : Math.max(0, STAGES[chosen].goal - cleared);
    scoreEl.textContent = score;
}

function saveBest() {
    if (score <= best) return;
    best = score;
    bestEl.textContent = best;
    writeNumber(BEST_KEY, best);
}

// -----------------------------------------------------------------------
// Gravity — one discrete step
// -----------------------------------------------------------------------
function gravityDrop() {
    if (state !== 'running') return;
    if (!piece) {
        if (!flash) spawnPiece();
        return;
    }
    if (canFall()) piece.row += 1;
    else settle();
}

/** Moves the game on by `ms`. */
function tick(ms) {
    if (state !== 'running') return;
    if (flash) {
        flash.t += ms;
        if (flash.t < FLASH_MS) return;
        const { cells, chain } = flash;
        flash = null;
        clearCells(cells, chain);
        follow(findMatches(), chain + 1);
        return;
    }
    if (piece && !canFall()) {
        dropTimer = 0;
        groundMs += ms;
        groundTotal += ms;
        if (groundMs >= LOCK_MS || groundTotal >= LOCK_MAX_MS) settle();
        return;
    }
    groundMs = 0;
    dropTimer += ms;
    while (state === 'running' && dropTimer >= dropInterval && (!piece || canFall())) {
        dropTimer -= dropInterval;
        gravityDrop();
    }
}

// -----------------------------------------------------------------------
// Lifecycle
// -----------------------------------------------------------------------
/** A fresh board for the chosen stage. The score is left alone. */
function resetWorld() {
    board = makeBoard();
    const rows = STAGES[chosen].rows;
    rows.forEach((row, i) => {
        [...row].forEach((ch, c) => {
            if (ch !== '.') board[ROWS - rows.length + i][c] = ch === '#' ? ROUGH : Number(ch);
        });
    });
    piece = null;
    flash = null;
    popups = [];
    cleared = 0;
    dealt = 0;
    next = dealGroup();
    dropTimer = 0;
    groundMs = 0;
    groundTotal = 0;
    updateLevel();
}

function beginStage() {
    seedRng((0x9e3779b9 ^ (performance.now() * 1000)) >>> 0);
    resetWorld();
    state = 'running';
    hideOverlay();
    spawnPiece();
}

/** Starts a new run, with no points, at the chosen stage. */
function startGame() {
    score = 0;
    bestBefore = best;
    beginStage();
}

/** Lines a stage up. Only opened stages can be chosen, unless forced. */
function chooseStage(i, force) {
    if (!force && i !== ENDLESS && !(i >= 0 && i <= unlocked)) return;
    chosen = i;
    updatePicker();
    if (state === 'idle') resetWorld(); // show its layout behind the menu
}

/** The previous or next choice: the opened stages, then the endless game. */
function stepStage(dir) {
    const count = unlocked + 2;
    const at = chosen === ENDLESS ? count - 1 : chosen;
    const to = (at + dir + count) % count;
    chooseStage(to === count - 1 ? ENDLESS : to);
}

function updatePicker() {
    const s = STAGES[chosen];
    if (chosen === ENDLESS) {
        pickName.textContent = s.name;
        pickNote.textContent = 'endless game';
    } else {
        pickName.textContent = `${chosen + 1}. ${s.name}`;
        pickNote.textContent = `clear ${s.goal} · ${s.colors} colours`;
    }
}

function showOverlay(title, points, sub, button, withPicker) {
    overlayTitle.textContent = title;
    overlayScore.textContent = points;
    overlaySub.textContent = sub;
    btnStart.textContent = button;
    picker.hidden = !withPicker;
    overlay.classList.add('visible');
}

function hideOverlay() {
    // A button left with the focus would be pressed again by Space.
    if (overlay.contains(document.activeElement)) document.activeElement.blur();
    overlay.classList.remove('visible');
}

function stageClear() {
    const done = chosen;
    piece = null;
    flash = null;
    score += 50 * (done + 1);
    updateLevel();
    leftEl.textContent = 0;
    saveBest();
    resultAt = performance.now();
    if (done >= LAST) {
        state = 'won';
        chosen = 0;
        updatePicker();
        showOverlay('All Twelve Stones', `${score} pts`,
            '“And the foundations of the wall of the city were garnished with all manner of precious stones.” Revelation 21:19',
            'Play Again', false);
        return;
    }
    state = 'clear';
    chosen = done + 1;
    if (chosen > unlocked) {
        unlocked = chosen;
        writeNumber(UNLOCKED_KEY, unlocked);
    }
    updatePicker();
    const s = STAGES[chosen];
    showOverlay(`${STAGES[done].name} set`, `${score} pts`,
        `The ${ORDINALS[chosen]} stone is ${s.name.toLowerCase()}. ${s.tip || `Clear ${s.goal} jewels of ${s.colors} colours.`}`,
        'Next Stone', false);
}

function endGame() {
    state = 'over';
    resultAt = performance.now();
    const record = score > bestBefore;
    saveBest();
    showOverlay('Game Over', `${score} pts`,
        record ? 'A new best! Press Space to play again' : 'Press Space to play again', 'Play Again', true);
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Paused', '', 'Press P to resume', 'Resume', false);
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

/** What Space, Enter and the big button do, whichever screen is up. */
function confirmOverlay() {
    if (state === 'paused') resumeGame();
    else if (state === 'idle') startGame();
    else if (state !== 'running' && performance.now() - resultAt >= RESULT_GRACE_MS) {
        if (state === 'clear') beginStage();
        else startGame();
    }
}

// -----------------------------------------------------------------------
// Fitting the screen
// -----------------------------------------------------------------------
const px = v => parseFloat(v) || 0;

/** Room the touch buttons need: a strip below when upright, the corners when sideways. */
function touchRoom() {
    const bar = document.getElementById('tc-bar');
    if (!bar) return { side: 0, bottom: 0 };
    if (window.innerHeight >= window.innerWidth) return { side: 0, bottom: bar.offsetHeight };
    let side = 0;
    for (const g of bar.children) side = Math.max(side, g.offsetWidth);
    return { side: side + 20, bottom: 0 };
}

/** Sizes the canvas to the biggest well the window has room for. */
function fitWell() {
    const room = touchRoom();
    document.body.style.setProperty('--bar-h', room.bottom + 'px');

    const bs = getComputedStyle(document.body);
    let availH = window.innerHeight - px(bs.paddingTop) - px(bs.paddingBottom);
    for (const el of container.children) {
        if (el !== play && el.offsetHeight) availH -= el.offsetHeight + px(getComputedStyle(container).rowGap);
    }
    const availW = window.innerWidth - px(bs.paddingLeft) - px(bs.paddingRight) - 2 * room.side
        - hud.offsetWidth - px(getComputedStyle(play).columnGap);

    const scale = Math.max(0.3, Math.min(2, availW / WORLD_W, availH / WORLD_H));
    const w = Math.floor(WORLD_W * scale);
    const h = Math.floor(WORLD_H * scale);
    const dpr = window.devicePixelRatio || 1;
    viewScale = w / WORLD_W;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    overlay.style.setProperty('--view-w', w + 'px');
}

// The touch buttons appearing, and a phone's address bar sliding away, do not
// reliably send a resize event, so a small key is compared every frame instead.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitWell();
}

// -----------------------------------------------------------------------
// Main loop: one ticker, always running, so pausing can never leave two.
// -----------------------------------------------------------------------
function loop(timestamp) {
    const elapsed = lastTime === null ? 0 : Math.min(100, timestamp - lastTime); // clamp big gaps
    lastTime = timestamp;
    maybeFit();
    tick(elapsed);
    if (state !== 'paused') {
        for (const p of popups) p.t += elapsed;
        popups = popups.filter(p => p.t < 900);
    }
    draw();
    requestAnimationFrame(loop);
}

// -----------------------------------------------------------------------
// Rendering
// -----------------------------------------------------------------------
function draw() {
    const k = canvas.width / WORLD_W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    drawWell();

    const glowing = new Set(flash ? flash.cells.map(({ r, c }) => r * COLS + c) : []);
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (board[r][c] === null) continue;
            drawStone((c + 0.5) * CELL, (r + 0.5) * CELL, board[r][c]);
            if (glowing.has(r * COLS + c)) {
                ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.6 * (flash.t / FLASH_MS)})`;
                roundRect(ctx, c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4, 8);
            }
        }
    }

    if (piece) {
        const x = (piece.col + 0.5) * CELL;
        const land = landingRow();
        for (let i = 0; i < 3; i++) {
            if (land + i >= piece.row + 3) drawLanding(x, (land + i + 0.5) * CELL, piece.cells[i]);
        }
        for (let i = 0; i < 3; i++) drawStone(x, (piece.row + i + 0.5) * CELL, piece.cells[i]);
    }

    drawPanel();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 22px Georgia, serif';
    for (const p of popups) {
        ctx.globalAlpha = Math.min(1, (900 - p.t) / 400);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0b1020';
        ctx.fillStyle = '#ffe9a8';
        ctx.strokeText(p.text, p.x, p.y - p.t * 0.03);
        ctx.fillText(p.text, p.x, p.y - p.t * 0.03);
    }
    ctx.globalAlpha = 1;
}

function drawWell() {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#141b36');
    sky.addColorStop(1, '#0d1226');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WELL_W, WORLD_H);

    // Alternate columns are a shade lighter, which helps line a group up.
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let c = 0; c < COLS; c += 2) ctx.fillRect(c * CELL, 0, CELL, WORLD_H);

    // The stage's own stone tints the foot of the well.
    ctx.globalAlpha = 0.16;
    const tint = ctx.createLinearGradient(0, WORLD_H * 0.55, 0, WORLD_H);
    tint.addColorStop(0, 'rgba(0,0,0,0)');
    tint.addColorStop(1, STAGES[chosen].stone);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, WELL_W, WORLD_H);
    ctx.globalAlpha = 1;
}

/** The next group above, and the twelve stones, first at the bottom, below. */
function drawPanel() {
    ctx.fillStyle = '#1b2447';
    ctx.fillRect(WELL_W, 0, PANEL_W, WORLD_H);
    const x = WELL_W + PANEL_W / 2;
    ctx.fillStyle = '#c5cee8';
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Next', x, 18);
    if (state === 'running' || state === 'paused') {
        next.forEach((v, i) => drawStone(x, 52 + i * CELL, v));
    }

    const h = 28;
    const now = state === 'clear' ? chosen - 1 : chosen;
    for (let i = 0; i < 12; i++) {
        const y = WORLD_H - 10 - (i + 1) * h;
        const laid = state === 'won' || chosen === ENDLESS || i < now || (state === 'clear' && i === now);
        const part = laid ? 1 : i === now ? Math.min(1, cleared / STAGES[i].goal) : 0;
        ctx.fillStyle = '#0d1226';
        roundRect(ctx, WELL_W + 10, y, PANEL_W - 20, h - 4, 4);
        if (part > 0) {
            ctx.fillStyle = STAGES[i].stone;
            roundRect(ctx, WELL_W + 10, y, (PANEL_W - 20) * part, h - 4, 4);
        }
        if (i === now) {
            ctx.strokeStyle = '#f7dc8b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(WELL_W + 10, y, PANEL_W - 20, h - 4, 4);
            ctx.stroke();
        }
    }
}

function trace(points, x, y, k) {
    ctx.beginPath();
    points.forEach(([px_, py], i) => (i ? ctx.lineTo(x + px_ * k, y + py * k) : ctx.moveTo(x + px_ * k, y + py * k)));
    ctx.closePath();
}

/** Draws one jewel, pearl or rough stone centred on (x, y). */
function drawStone(x, y, v) {
    if (v === ROUGH) {
        ctx.fillStyle = '#6f7690';
        roundRect(ctx, x - 18, y - 18, 36, 36, 5);
        ctx.fillStyle = '#8a91ab';
        roundRect(ctx, x - 18, y - 18, 36, 7, 4);
        ctx.strokeStyle = '#4c536c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 6); ctx.lineTo(x - 2, y + 2); ctx.lineTo(x - 7, y + 12);
        ctx.moveTo(x + 6, y - 5); ctx.lineTo(x + 11, y + 6);
        ctx.stroke();
        return;
    }
    if (v === PEARL) {
        const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, 17);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.6, '#f3e9ee');
        g.addColorStop(1, '#b9a9c4');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fill();
        return;
    }
    const cut = CUTS[v];
    ctx.lineJoin = 'round';
    trace(cut, x, y, 1);
    ctx.fillStyle = COLORS[v];
    ctx.fill();
    // Facets: light from the upper left.
    ctx.save();
    ctx.clip();
    for (let i = 0; i < cut.length; i++) {
        const [ax, ay] = cut[i];
        const [bx, by] = cut[(i + 1) % cut.length];
        const light = -(ax + bx) - (ay + by);
        ctx.fillStyle = light > 0 ? `rgba(255,255,255,${light / 130})` : `rgba(0,0,0,${-light / 150})`;
        ctx.beginPath();
        ctx.moveTo(x + ax, y + ay);
        ctx.lineTo(x + bx, y + by);
        ctx.lineTo(x + bx * 0.55, y + by * 0.55);
        ctx.lineTo(x + ax * 0.55, y + ay * 0.55);
        ctx.fill();
    }
    ctx.restore();
}

/** The outline of where a jewel would land. */
function drawLanding(x, y, v) {
    if (v === PEARL) {
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
    } else {
        trace(CUTS[v], x, y, 0.85);
    }
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = v === PEARL ? '#ffffff' : COLORS[v];
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function roundRect(cx, x, y, w, h, r) {
    cx.beginPath();
    cx.roundRect(x, y, w, h, r);
    cx.fill();
}

// -----------------------------------------------------------------------
// Input
// -----------------------------------------------------------------------
let downHeld = false;            // the lower key is down
let downSpent = false;           // ...and the group it was lowering has landed

const KEYS = {
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
    arrowup: 'cycle', w: 'cycle', arrowdown: 'down', s: 'down',
    ' ': 'drop', enter: 'enter', p: 'pause',
};

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = KEYS[e.key.toLowerCase()];
    if (!act) return;
    // A button reached with Tab answers Space and Enter itself.
    if (e.target.tagName === 'BUTTON' && (act === 'drop' || act === 'enter')) return;
    e.preventDefault();

    if (act === 'pause') {
        if (e.repeat) return;
        if (state === 'running') pauseGame();
        else resumeGame();
        return;
    }

    if (state === 'running') {
        if (act === 'left') movePiece(-1);
        else if (act === 'right') movePiece(1);
        else if (act === 'cycle') { if (!e.repeat) cyclePiece(); }
        else if (act === 'drop') { if (!e.repeat) hardDrop(); }
        else if (act === 'down') lower();
        return;
    }

    if (e.repeat) return;
    const canPick = !picker.hidden && (state === 'idle' || state === 'over');
    if (act === 'left' || act === 'right') {
        if (canPick) stepStage(act === 'left' ? -1 : 1);
    } else if (act === 'down') {
        downHeld = true;
        downSpent = true; // the press that starts the game does not also lower
        confirmOverlay();
    } else {
        confirmOverlay();
    }
});

/** One press, or repeat, of the lower key. A fresh press on the ground sets the group. */
function lower() {
    const fresh = !downHeld;
    downHeld = true;
    if (downSpent && !fresh) return;
    downSpent = false;
    if (!softDrop() && fresh && piece) settle();
}

function releaseDown() {
    downHeld = false;
    downSpent = false;
}

document.addEventListener('keyup', e => {
    if (KEYS[e.key.toLowerCase()] === 'down') releaseDown();
});
window.addEventListener('blur', releaseDown);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
});

btnStart.addEventListener('click', confirmOverlay);
btnPrev.addEventListener('click', () => stepStage(-1));
btnNext.addEventListener('click', () => stepStage(1));

// Finger or mouse on the well: drag to move and lower, flick down to drop, tap
// to cycle. A drag keeps to the direction it began in, and to one group.
let drag = null;

canvas.addEventListener('pointerdown', e => {
    if (state !== 'running' || drag || e.button > 0) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), piece, axis: null };
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
});

canvas.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const cell = CELL * viewScale;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(8, cell * 0.4)) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (state !== 'running' || drag.piece !== piece) return;
    if (drag.axis === 'x') {
        for (let n = Math.round(dx / cell); n !== 0; n -= Math.sign(n)) {
            movePiece(Math.sign(n));
            drag.x += Math.sign(n) * cell;
        }
    } else {
        for (let n = Math.floor(dy / cell); n > 0; n--) {
            softDrop();
            drag.y += cell;
        }
    }
});

canvas.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (state !== 'running') return;
    const dy = e.clientY - d.y0;
    if (!d.axis) cyclePiece();
    else if (d.axis === 'y' && d.piece === piece) {
        if (dy < 0) cyclePiece();
        else if (dy > 40 && performance.now() - d.t < 300) hardDrop();
    }
});
canvas.addEventListener('pointercancel', () => { drag = null; });

// -----------------------------------------------------------------------
// Init (idle screen)
// -----------------------------------------------------------------------
score = 0;
best = readNumber(BEST_KEY, Number.MAX_SAFE_INTEGER);
bestBefore = best;
bestEl.textContent = best;
unlocked = readNumber(UNLOCKED_KEY, LAST);
chooseStage(unlocked);
requestAnimationFrame(loop);
