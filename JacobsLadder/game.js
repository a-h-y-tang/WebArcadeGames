// ---------------------------------------------------------------------------
// Jacob's Ladder — race the computer to square 100, climbing the golden ladders
// of Jacob's dream (Genesis 28:12) and sliding down the serpents. Internally
// the serpents keep the classic name `SNAKES`.
// ---------------------------------------------------------------------------
// Squares 1..100 on a 10x10 boustrophedon board; square 0 is the start strip
// below it. Player 0 = You (blue), player 1 = Computer (red).
//
// Written as a single classic (non-module) script so state and logic are
// reachable as plain globals from the Playwright tests, matching the repo's
// other games. A turn is worked out at once by `takeTurn()`; the animation that
// follows only shows it. `forcedRolls` lets tests script exact games, and
// `advance(ms)` / `settle()` move the animation without waiting for frames.
// ---------------------------------------------------------------------------

const BOARD = 10;             // 10x10
const CELL = 50;              // world units per square (10 * 50 = 500)
const GOAL = 100;
const START_H = 36;           // the strip where tokens wait to set out
const WORLD_W = BOARD * CELL;
const WORLD_H = BOARD * CELL + START_H;

// Twelve boards that follow Jacob's life. The first is the classic layout.
// Landing on an `angels` square gives the same player another roll.
const STAGES = [
    {
        name: 'Bethel', ref: 'Genesis 28:12', note: 'Jacob dreams of a stairway reaching to heaven.',
        ladders: { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 },
        snakes: { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 },
        angels: [], cells: ['#1d2547', '#26305a'], snake: '#5f8f3a',
    },
    {
        name: 'The Well at Haran', ref: 'Genesis 29:10', note: 'He rolls away the stone and waters the flock.',
        ladders: { 8: 35, 10: 50, 20: 44, 51: 70, 54: 72, 59: 64, 80: 98, 87: 97 },
        snakes: { 24: 17, 41: 40, 84: 34, 89: 71, 91: 90 },
        angels: [], cells: ['#123a44', '#184a55'], snake: '#7fa83f',
    },
    {
        name: 'Seven Years', ref: 'Genesis 29:20', note: 'They seem like a few days, for love of Rachel.',
        ladders: { 4: 43, 22: 42, 31: 92, 32: 88, 40: 61, 46: 64, 75: 87, 84: 96 },
        snakes: { 26: 15, 44: 30, 54: 48, 78: 62, 82: 79, 95: 59 },
        angels: [], cells: ['#43243a', '#532e48'], snake: '#6fa053',
    },
    {
        name: 'Speckled Flocks', ref: 'Genesis 30:32', note: 'His wages are the speckled and spotted sheep.',
        ladders: { 2: 19, 6: 27, 8: 13, 33: 72, 39: 41, 44: 64, 59: 61, 70: 90 },
        snakes: { 32: 29, 40: 20, 45: 24, 51: 11, 76: 65, 94: 89 },
        angels: [9, 68, 82], cells: ['#23402b', '#2c4e35'], snake: '#a3a83c',
    },
    {
        name: 'The Heap of Stones', ref: 'Genesis 31:46', note: 'He and Laban pile up stones and make peace.',
        ladders: { 11: 73, 12: 28, 20: 22, 38: 43, 50: 90, 64: 94, 75: 91, 83: 96 },
        snakes: { 14: 4, 19: 2, 53: 47, 55: 45, 57: 24, 63: 39, 99: 80 },
        angels: [17, 34, 69], cells: ['#35363f', '#42434e'], snake: '#76a04a',
    },
    {
        name: 'Mahanaim', ref: 'Genesis 32:1', note: 'The angels of God meet him on the road.',
        ladders: { 8: 28, 10: 11, 19: 60, 47: 92, 56: 66, 67: 86, 71: 91 },
        snakes: { 49: 5, 52: 26, 59: 46, 70: 51, 81: 79, 82: 65 },
        angels: [14, 30, 43, 78, 95], cells: ['#2c2a5e', '#383673'], snake: '#6c9c45',
    },
    {
        name: 'Peniel', ref: 'Genesis 32:30', note: 'He wrestles till daybreak and is blessed.',
        ladders: { 6: 20, 10: 27, 24: 58, 25: 44, 49: 53, 50: 88, 80: 97 },
        snakes: { 21: 16, 32: 11, 35: 26, 48: 34, 62: 59, 78: 64, 86: 55, 94: 90 },
        angels: [17, 31, 61], cells: ['#4a2a35', '#5c3540'], snake: '#7d9c48',
    },
    {
        name: "Esau's Welcome", ref: 'Genesis 33:4', note: 'His brother runs to meet him and embraces him.',
        ladders: { 8: 19, 12: 48, 26: 58, 62: 83, 64: 75, 66: 74, 87: 95, 90: 92 },
        snakes: { 22: 15, 34: 14, 54: 47, 59: 37, 69: 49, 71: 70, 72: 68, 81: 21 },
        angels: [32, 45, 63, 76], cells: ['#4b3420', '#5b4129'], snake: '#8ba53d',
    },
    {
        name: 'Succoth', ref: 'Genesis 33:17', note: 'He builds a house, and shelters for his cattle.',
        ladders: { 11: 51, 14: 26, 37: 56, 43: 65, 55: 92, 66: 97, 86: 96 },
        snakes: { 21: 2, 25: 18, 41: 23, 46: 36, 53: 35, 80: 60, 91: 32, 98: 59 },
        angels: [10, 27, 40, 64], cells: ['#37401f', '#444f28'], snake: '#9b8f3a',
    },
    {
        name: 'Bethel Again', ref: 'Genesis 35:7', note: 'He builds an altar where God first met him.',
        ladders: { 6: 17, 18: 23, 22: 38, 28: 32, 43: 58, 51: 68, 61: 80 },
        snakes: { 21: 20, 26: 9, 46: 24, 55: 33, 56: 37, 59: 39, 60: 41, 73: 70, 77: 66 },
        angels: [48, 62, 71, 91], cells: ['#1f2b52', '#293865'], snake: '#6a9a50',
    },
    {
        name: 'Mamre', ref: 'Genesis 35:27', note: 'He comes home at last to his father Isaac.',
        ladders: { 3: 42, 8: 16, 26: 38, 71: 91, 74: 92, 75: 87 },
        snakes: { 30: 10, 33: 14, 41: 40, 54: 45, 72: 50, 76: 59, 89: 73, 94: 86, 95: 61 },
        angels: [28, 53, 64, 77, 93], cells: ['#17403a', '#1f4f48'], snake: '#93a13a',
    },
    {
        name: 'Goshen', ref: 'Genesis 46:29', note: 'Joseph comes to meet him, and they embrace.',
        ladders: { 9: 30, 21: 81, 23: 35, 37: 42, 46: 54, 63: 79, 74: 94 },
        snakes: { 14: 7, 15: 5, 47: 27, 49: 29, 62: 59, 72: 33, 76: 64, 86: 75, 89: 71, 95: 85 },
        angels: [16, 34, 44, 70, 83], cells: ['#4a3a16', '#5a481e'], snake: '#6f9440',
    },
];

const COLORS = {
    you: '#3d8bff',
    cpu: '#ff5a5a',
    ladder: '#f5c542',   // golden ladders of Jacob's dream
    text: '#c3cdea',
    strip: '#0f1428',
};

// --- Timing (ms) ---
const ROLL_MS = 420;          // the die tumbles
const HOP_MS = 130;           // one square
const JUMP_MS = 650;          // up a ladder or down a serpent
const REST_MS = 150;          // a beat at the end of a turn
const CPU_DELAY = 450;        // before the computer rolls
const RESULT_GRACE_MS = 500;  // keys are ignored this long after a result

// --- Size on screen ---
const MIN_VIEW_W = 200;
const MAX_VIEW_W = 900;
const SIDE_RATIO = 1.2;       // wider than this: controls go beside the board

// --- DOM ---
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const posYouEl = $('pos-you');
const posCpuEl = $('pos-cpu');
const stageEl = $('stage');
const bestEl = $('best');
const statusEl = $('status');
const overlay = $('overlay');
const overlayTitle = $('overlay-title');
const overlayScore = $('overlay-score');
const overlaySub = $('overlay-sub');
const pickName = $('pick-name');
const pickNote = $('pick-note');
const btnPrev = $('btn-prev');
const btnNext = $('btn-next');
const btnStart = $('btn-start');
const btnRoll = $('btn-roll');
const btnMenu = $('btn-menu');
const pips = [...$('die').children];
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');

// --- State ---
let stage = 0;                // index into STAGES
let LADDERS, SNAKES, JUMPS, ANGELS;   // the current board, set by loadStage()
let unlocked;                 // the furthest board opened so far (persisted)
let wins;                     // total games won by the human (persisted)
let positions;                // [yourSquare, cpuSquare]
let currentPlayer;            // 0 = you, 1 = cpu
let phase;                    // 'idle' | 'playing' | 'over'
let winner;                   // null | 0 | 1
let lastRoll;                 // last die value rolled
let message;                  // what the last turn did
let anim = null;              // the turn being shown: { p, segs, i, t }
let cpuWait = 0;              // ms until the computer rolls (0 = not waiting)
let resultAt = -Infinity;     // when the last result appeared

// Test/determinism seam: when non-empty, rollDie() shifts from this queue.
let forcedRolls = [];

// ---------------------------------------------------------------------------
// Storage: some browsers block it, and the game must still work
// ---------------------------------------------------------------------------
const WINS_KEY = 'snakes-and-ladders-wins';
const UNLOCKED_KEY = 'jacobs-ladder-unlocked';

function loadNumber(key) {
    try {
        return Math.max(0, parseInt(localStorage.getItem(key), 10) || 0);
    } catch (_) {
        return 0;
    }
}

function saveNumber(key, value) {
    try { localStorage.setItem(key, value); } catch (_) { /* not saved */ }
}

// ---------------------------------------------------------------------------
// Pure game logic
// ---------------------------------------------------------------------------
function applyJump(pos) {
    return JUMPS[pos] !== undefined ? JUMPS[pos] : pos;
}

// Final square after moving `roll` from `pos`. You must land exactly on 100;
// overshooting forfeits the move. A ladder/snake on the landing square is
// then applied once.
function computeMove(pos, roll) {
    const raw = pos + roll;
    if (raw > GOAL) return pos;      // overshoot — stay put
    if (raw === GOAL) return GOAL;   // exact win (no jump on 100)
    return applyJump(raw);
}

function rollDie() {
    if (forcedRolls.length) return forcedRolls.shift();
    return 1 + Math.floor(Math.random() * 6);
}

// One full turn for the current player: works out the outcome at once, then
// starts showing it (the die, one hop per square, any ladder or serpent).
function takeTurn() {
    if (phase !== 'playing') return;
    if (anim) settle();              // never two turns on screen at once
    cpuWait = 0;

    const p = currentPlayer;
    const from = positions[p];
    const roll = rollDie();
    const to = computeMove(from, roll);
    const moved = from + roll <= GOAL;
    const again = moved && ANGELS.includes(to);
    lastRoll = roll;
    positions[p] = to;
    message = describe(p, from, roll, to, again);

    if (to === GOAL) {
        winner = p;
        phase = 'over';
        if (p === 0) recordWin();
    } else if (!again) {
        currentPlayer = 1 - p;
    }

    const segs = [{ from, to: from, ms: ROLL_MS, rolling: true }];
    if (moved && reducedMotion()) {
        segs[0].from = segs[0].to = to;
    } else if (moved) {
        for (let n = from; n < from + roll; n++) segs.push({ from: n, to: n + 1, ms: HOP_MS, hop: true });
        if (to !== from + roll) segs.push({ from: from + roll, to, ms: JUMP_MS });
    }
    const end = segs[segs.length - 1].to;
    segs.push({ from: end, to: end, ms: REST_MS });
    anim = { p, segs, i: 0, t: 0 };
    updateHud();
    draw();
    wake();
}

function describe(p, from, roll, to, again) {
    const who = p === 0 ? 'You' : 'Computer';
    const landed = from + roll;
    let what;
    if (landed > GOAL) what = `, but ${p === 0 ? 'need' : 'needs'} exactly ${GOAL - from} to finish.`;
    else if (to > landed) what = `: up the golden ladder to ${to}!`;
    else if (to < landed) what = `: a serpent! Down to ${to}.`;
    else if (again) what = `: angels on ${to}. ${p === 0 ? 'Roll' : 'It rolls'} again!`;
    else what = `: on to ${to}.`;
    return `${who} rolled ${roll}${what}`;
}

function recordWin() {
    wins++;
    saveNumber(WINS_KEY, wins);
    if (stage === unlocked && unlocked < STAGES.length - 1) {
        unlocked++;
        saveNumber(UNLOCKED_KEY, unlocked);
    }
}

function reducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ---------------------------------------------------------------------------
// Time: everything that waits goes through advance()
// ---------------------------------------------------------------------------
function advance(ms) {
    if (anim) {
        anim.t += ms;
        while (anim.i < anim.segs.length && anim.t >= anim.segs[anim.i].ms) {
            anim.t -= anim.segs[anim.i].ms;
            anim.i++;
        }
        if (anim.i >= anim.segs.length) turnShown();
        updateHud();
        draw();
    } else if (cpuWait > 0) {
        cpuWait -= ms;
        if (cpuWait <= 0) takeTurn();
    }
}

// Shows the rest of the current turn at once.
function settle() {
    if (anim) advance(Infinity);
}

function turnShown() {
    anim = null;
    if (phase === 'over') showResult();
    else if (currentPlayer === 1) cpuWait = CPU_DELAY;
}

let lastFrame = null;         // null = no frames are being asked for

// Frames run only while something is moving, and stop in a hidden tab, so a
// game left in the background waits where it was.
function wake() {
    if (lastFrame !== null) return;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
}

function frame(now) {
    advance(Math.max(0, Math.min(100, now - lastFrame)));
    if (anim || cpuWait > 0) {
        lastFrame = now;
        requestAnimationFrame(frame);
    } else {
        lastFrame = null;
    }
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
function resetTokens(newPhase) {
    positions = [0, 0];
    currentPlayer = 0;
    winner = null;
    lastRoll = 0;
    message = '';
    anim = null;
    cpuWait = 0;
    phase = newPhase;
}

function loadStage(i) {
    stage = i;
    ({ ladders: LADDERS, snakes: SNAKES, angels: ANGELS } = STAGES[i]);
    JUMPS = Object.assign({}, LADDERS, SNAKES);
    boardArt = null;
}

function startGame() {
    // After a win, Start means the board just opened.
    if (phase === 'over' && winner === 0 && stage < STAGES.length - 1) loadStage(stage + 1);
    resetTokens('playing');
    overlay.classList.remove('visible');
    updateHud();
    draw();
}

function humanRoll() {
    if (phase !== 'playing' || currentPlayer !== 0 || anim) return;
    takeTurn();
}

function showMenu(i = stage) {
    loadStage(i);
    resetTokens('idle');
    overlayTitle.textContent = "Jacob's Ladder";
    overlayScore.textContent = '';
    overlaySub.textContent = 'Race the computer to square 100. Climb the golden ladders and mind the serpents!'
        + (ANGELS.length ? ' Angel squares give another roll.' : '');
    btnStart.textContent = 'Start Game';
    showPick(stage);
    overlay.classList.add('visible');
    updateHud();
    draw();
}

// The board the Start button leads to. The arrows move from there.
let picked = 0;

function showPick(i) {
    picked = i;
    const s = STAGES[i];
    pickName.textContent = `${i + 1}. ${s.name}`;
    pickNote.textContent = `${s.note} (${s.ref})`;
    btnPrev.disabled = i <= 0;
    btnNext.disabled = i >= unlocked;
}

function pickBoard(step) {
    const i = picked + step;
    if (phase === 'playing' || anim || i < 0 || i > unlocked) return;
    showMenu(i);
}

function showResult() {
    const won = winner === 0;
    const last = stage === STAGES.length - 1;
    overlayTitle.textContent = won ? 'You win! 🎉' : 'Computer wins';
    if (!won) overlayScore.textContent = 'The computer reached square 100 first.';
    else if (last) overlayScore.textContent = "You have finished Jacob's journey!";
    else overlayScore.textContent = 'You reached square 100 first.';
    overlaySub.textContent = won ? '' : 'Every game is a new roll of the die.';
    btnStart.textContent = !won ? 'Try Again' : last ? 'Play Again' : 'Next Board';
    showPick(won && !last ? stage + 1 : stage);
    overlay.classList.add('visible');
    resultAt = performance.now();
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

// The square to show for a player: while its token walks, where it has got to.
function shownSquare(p) {
    return anim && anim.p === p ? anim.segs[anim.i].from : positions[p];
}

function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    const rolling = anim && anim.segs[anim.i].rolling;
    setText(posYouEl, String(shownSquare(0)));
    setText(posCpuEl, String(shownSquare(1)));
    setText(stageEl, `${stage + 1}/${STAGES.length}`);
    setText(bestEl, String(wins));

    // While a turn is being shown, it is still that player's turn.
    const mover = anim ? anim.p : currentPlayer;
    const active = phase === 'playing' || anim;
    $('stat-you').classList.toggle('turn', !!active && mover === 0);
    $('stat-cpu').classList.toggle('turn', !!active && mover === 1);
    btnRoll.setAttribute('aria-disabled', String(!!anim || (phase === 'playing' && currentPlayer !== 0)));

    const face = rolling ? 1 + Math.floor(anim.t / 60) % 6 : lastRoll;
    pips.forEach((el, i) => el.classList.toggle('on', PIPS[face].includes(i)));

    if (anim) setText(statusEl, anim.p === 0 ? 'You roll…' : 'The computer rolls…');
    else if (phase === 'playing' && !message) setText(statusEl, 'Your turn. Roll the die to set out.');
    else if (phase === 'playing' && currentPlayer === 0 && message.startsWith('Computer')) setText(statusEl, `${message} Your turn.`);
    else if (phase === 'idle') setText(statusEl, 'Choose a board and start.');
    else setText(statusEl, message);
}

// ---------------------------------------------------------------------------
// Size on screen
// ---------------------------------------------------------------------------
let boardArt = null;          // the still parts of the board, drawn once per size

function fitBoard() {
    // Not innerWidth: on a phone that grows with whatever overflows the screen,
    // such as a board still sized for the other way up.
    const { clientWidth: screenW, clientHeight: screenH } = document.documentElement;
    const side = screenW > screenH * SIDE_RATIO;
    gameEl.classList.toggle('side', side);
    const num = (v) => parseFloat(v) || 0;
    const body = getComputedStyle(document.body);
    const roomW = screenW - num(body.paddingLeft) - num(body.paddingRight);
    const roomH = screenH - num(body.paddingTop) - num(body.paddingBottom);
    // Text wraps differently at different widths, so its height depends on the
    // answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const style = getComputedStyle(gameEl);
        const besideW = side ? 236 + num(style.columnGap) : 0;
        const aboveH = side ? 0 : gameEl.offsetHeight - boardWrap.offsetHeight;
        const fits = Math.min(w, roomW - besideW, (roomH - aboveH) * WORLD_W / WORLD_H);
        w = Math.max(MIN_VIEW_W, Math.floor(fits));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.floor(w * WORLD_H / WORLD_W) + 'px';
    }
    boardWrap.style.setProperty('--view-w', w + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr * WORLD_H / WORLD_W);
    boardArt = null;
    draw();
}

// ---------------------------------------------------------------------------
// Rendering (in a fixed WORLD_W x WORLD_H world; draw() applies the scale)
// ---------------------------------------------------------------------------
// Boustrophedon: square 1 bottom-left, first row left→right, next right→left.
function cellCenter(n) {
    if (n <= 0) return { x: CELL / 2, y: BOARD * CELL + START_H / 2 - 3 };  // the start strip
    const idx = n - 1;
    const row = Math.floor(idx / BOARD);          // 0 at bottom
    let col = idx % BOARD;
    if (row % 2 === 1) col = BOARD - 1 - col;      // reverse odd rows
    return { x: col * CELL + CELL / 2, y: (BOARD - 1 - row) * CELL + CELL / 2 };
}

// Where a ladder or serpent runs at t (0 = `from`, 1 = `to`).
function pathPoint(from, to, t) {
    const a = cellCenter(from), b = cellCenter(to);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const wobble = to < from ? Math.sin(t * Math.PI * 3) * 9 : 0;   // serpents curve
    return { x: a.x + dx * t - dy / len * wobble, y: a.y + dy * t + dx / len * wobble };
}

// The middle of the square a token is over, part-way through a move.
function tokenPoint(p) {
    if (!anim || anim.p !== p) return cellCenter(positions[p]);
    const s = anim.segs[anim.i];
    if (s.from === s.to) return cellCenter(s.to);
    let t = anim.t / s.ms;
    if (s.hop) {
        const a = cellCenter(s.from), b = cellCenter(s.to);
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 10 };
    }
    t = t * t * (3 - 2 * t);
    return pathPoint(s.from, s.to, t);
}

function drawSquares(c) {
    const s = STAGES[stage];
    c.fillStyle = COLORS.strip;
    c.fillRect(0, BOARD * CELL, WORLD_W, START_H);
    c.fillStyle = COLORS.text;
    c.font = '600 14px "Segoe UI", system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('Start', 58, BOARD * CELL + START_H / 2);
    c.textAlign = 'right';
    c.fillText(s.name, WORLD_W - 12, BOARD * CELL + START_H / 2);
    for (let n = 1; n <= GOAL; n++) {
        const { x, y } = cellCenter(n);
        const left = x - CELL / 2, top = y - CELL / 2;
        c.fillStyle = s.cells[(left + top) / CELL % 2];
        c.fillRect(left, top, CELL, CELL);
        if (n === GOAL) {
            c.fillStyle = 'rgba(255, 215, 106, 0.4)';
            c.fillRect(left, top, CELL, CELL);
        }
        if (ANGELS.includes(n)) {
            c.fillStyle = 'rgba(214, 232, 255, 0.24)';
            c.fillRect(left, top, CELL, CELL);
        }
    }
}

// A pair of wings under a halo, drawn over any serpent that crosses the square.
function drawAngel(c, x, y) {
    c.fillStyle = '#f2f7ff';
    for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(x + side * 2, y + 15);
        c.quadraticCurveTo(x + side * 4, y - 1, x + side * 20, y - 3);
        c.quadraticCurveTo(x + side * 18, y + 11, x + side * 2, y + 15);
        c.fill();
    }
    c.strokeStyle = COLORS.ladder;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(x, y - 7, 7, 2.6, 0, 0, Math.PI * 2);
    c.stroke();
}

// On top of the ladders and serpents, so every number can be read.
function drawNumbers(c) {
    c.font = '600 13px "Segoe UI", system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(10, 13, 26, 0.75)';
    c.fillStyle = COLORS.text;
    for (let n = 1; n <= GOAL; n++) {
        const { x, y } = cellCenter(n);
        c.strokeText(String(n), x - CELL / 2 + 4, y - CELL / 2 + 4);
        c.fillText(String(n), x - CELL / 2 + 4, y - CELL / 2 + 4);
    }
}

function drawLadder(c, from, to) {
    const a = cellCenter(from), b = cellCenter(to);
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;   // unit normal
    const w = 7;                            // half rail spacing
    c.strokeStyle = COLORS.ladder;
    c.lineCap = 'round';
    c.lineWidth = 3;
    for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(a.x + nx * w * s, a.y + ny * w * s);
        c.lineTo(b.x + nx * w * s, b.y + ny * w * s);
        c.stroke();
    }
    const rungs = Math.max(2, Math.round(len / 18));
    c.lineWidth = 2;
    for (let i = 1; i < rungs; i++) {
        const cx = a.x + dx * i / rungs, cy = a.y + dy * i / rungs;
        c.beginPath();
        c.moveTo(cx + nx * w, cy + ny * w);
        c.lineTo(cx - nx * w, cy - ny * w);
        c.stroke();
    }
}

function drawSnake(c, from, to) {
    const colour = STAGES[stage].snake;
    const line = (width, style) => {
        c.lineWidth = width;
        c.strokeStyle = style;
        c.beginPath();
        for (let i = 0; i <= 32; i++) {
            const q = pathPoint(from, to, i / 32);
            c.lineTo(q.x, q.y);
        }
        c.stroke();
    };
    c.lineCap = 'round';
    c.lineJoin = 'round';
    line(10, 'rgba(10, 13, 26, 0.6)');
    line(7, colour);
    c.setLineDash([1, 9]);
    line(3, 'rgba(255, 255, 220, 0.45)');
    c.setLineDash([]);
    // The head, on the high square, tells you which end to avoid.
    const a = cellCenter(from);
    c.fillStyle = colour;
    c.strokeStyle = 'rgba(10, 13, 26, 0.6)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(a.x, a.y, 10, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    for (const s of [-1, 1]) {
        c.fillStyle = '#fff';
        c.beginPath();
        c.arc(a.x + s * 4, a.y - 2, 2.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#12172a';
        c.beginPath();
        c.arc(a.x + s * 4, a.y - 1.6, 1.4, 0, Math.PI * 2);
        c.fill();
    }
}

function drawToken(p) {
    const q = tokenPoint(p);
    const x = q.x + (p === 0 ? -9 : 9);
    const y = q.y + 7;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p === 0 ? COLORS.you : COLORS.cpu;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A mark as well as a colour, for anyone who cannot tell them apart.
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    if (p === 0) ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    else ctx.rect(x - 3.5, y - 3.5, 7, 7);
    ctx.fill();
}

function paintBoard() {
    boardArt = document.createElement('canvas');
    boardArt.width = canvas.width;
    boardArt.height = canvas.height;
    const c = boardArt.getContext('2d');
    c.scale(canvas.width / WORLD_W, canvas.height / WORLD_H);
    drawSquares(c);
    for (const [from, to] of Object.entries(LADDERS)) drawLadder(c, +from, to);
    for (const [from, to] of Object.entries(SNAKES)) drawSnake(c, +from, to);
    for (const n of ANGELS) drawAngel(c, cellCenter(n).x, cellCenter(n).y);
    drawNumbers(c);
}

function draw() {
    if (!boardArt) paintBoard();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(boardArt, 0, 0);
    ctx.scale(canvas.width / WORLD_W, canvas.height / WORLD_H);
    // Whoever is moving goes on top.
    const top = anim ? anim.p : 0;
    drawToken(1 - top);
    drawToken(top);
}

// ---------------------------------------------------------------------------
// Input wiring
// ---------------------------------------------------------------------------
btnRoll.addEventListener('click', act);
btnStart.addEventListener('click', startGame);
btnMenu.addEventListener('click', () => showMenu());
btnPrev.addEventListener('click', () => pickBoard(-1));
btnNext.addEventListener('click', () => pickBoard(1));

// Roll, or start: whichever makes sense now. A winning turn still being shown,
// and a result that has only just appeared, are not to be skipped.
function act() {
    if (anim) return;
    if (phase === 'playing') humanRoll();
    else if (performance.now() - resultAt > RESULT_GRACE_MS) startGame();
}

document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'Enter') {
        // A focused menu button takes its own key press.
        if ([btnMenu, btnPrev, btnNext].includes(e.target)) return;
        e.preventDefault();
        if (!e.repeat) act();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (phase === 'playing') return;
        e.preventDefault();
        pickBoard(e.key === 'ArrowLeft' ? -1 : 1);
    }
});

window.addEventListener('resize', fitBoard);
window.addEventListener('load', fitBoard);

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
wins = loadNumber(WINS_KEY);
unlocked = Math.min(loadNumber(UNLOCKED_KEY), STAGES.length - 1);
showMenu(unlocked);
fitBoard();
