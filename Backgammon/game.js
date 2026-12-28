// ---------------------------------------------------------------------------
// Backgammon
// ---------------------------------------------------------------------------
// pos.pts[i] holds the checkers standing on point i + 1. Positive is white
// (the player), negative is dark (the computer); the magnitude is the count.
// White runs 24 -> 1 and bears off past point 1; dark runs 1 -> 24 and bears
// off past point 24. White's home board is points 1-6, dark's is 19-24.
//
// The board is drawn at whatever size the window allows, in one of two
// layouts: the long one, with the bar upright and the tray on the right, and
// the upright one, with the bar lying across and the tray along the bottom.
// Both are the same board: see the (a, c) coordinates below.
// ---------------------------------------------------------------------------

const POINTS = 24;
const CHECKERS = 15;

const WHITE = 'white';
const BLACK = 'black';

// --- Geometry ---
// Every length on the board is a multiple of the checker radius, so the whole
// board scales as one piece. `L` holds the pixel layout in use; fitBoard()
// picks the radius and the orientation that suit the window.
const MAX_STACK = 5;
const MIN_R = 8;
const MAX_R = 26;
const DEFAULT_R = 24;
// Below this the checkers are under 26px across and the board is worth turning
// the phone for; it is only ever a hint, never a block.
const CRAMPED_R = 13;

// The board measured in checker radii: 37.5 along the twelve columns (margin,
// twelve columns, the bar and the tray) and 23.33 across them (margin, two
// stacks of five checkers and the gap down the middle).
const LONG_U = 2 * (2 / 3) + 12 * (8 / 3) + 1.5 + 8 / 3;
const ACROSS_U = 2 * (2 / 3) + 22;

/** The pixel layout of a board drawn with checkers of radius r. */
function layoutFor(r, portrait) {
    const margin = Math.round((r * 2) / 3);
    const colW = Math.round((r * 8) / 3);
    const barW = Math.round(r * 1.5);
    const trayW = colW;
    const long = 2 * margin + 12 * colW + barW + trayW;
    const across = 2 * margin + 22 * r;
    return {
        r, portrait, margin, colW, barW, trayW, long, across,
        barA: margin + 6 * colW,
        trayA: margin + 6 * colW + barW + 6 * colW,
        pointLen: Math.round(r * 9.9),
        w: portrait ? across : long,
        h: portrait ? long : across,
    };
}

let L = layoutFor(DEFAULT_R, false);

// The board's own coordinates: `a` runs along the twelve columns from the far
// edge to the tray, `c` runs across them from the far side to the near side.
// The long layout lays `a` across the screen; the upright layout lays it down
// the screen, which puts the tray along the bottom and keeps your home board
// in the bottom right corner either way.
const toXY = (a, c) => (L.portrait ? { x: c, y: a } : { x: a, y: c });
const toAC = (x, y) => (L.portrait ? { a: y, c: x } : { a: x, c: y });

// --- Pacing ---
const AI_ROLL_DELAY = 520;
const AI_MOVE_DELAY = 380;

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnRoll = document.getElementById('btn-roll');
const btnUndo = document.getElementById('btn-undo');
const btnNew = document.getElementById('btn-new');
const difficultySel = document.getElementById('difficulty');
const levelNameEl = document.getElementById('level-name');
const rotateHint = document.getElementById('rotate-hint');
const turnEl = document.getElementById('turn-indicator');
const messageEl = document.getElementById('message');
const hudEl = {
    whitePips: document.getElementById('white-pips'),
    blackPips: document.getElementById('black-pips'),
    whiteOff: document.getElementById('white-off'),
    blackOff: document.getElementById('black-off'),
    whiteBar: document.getElementById('white-bar'),
    blackBar: document.getElementById('black-bar'),
};

// --- Colours ---
const CLR = {
    frame: '#2a1a0e',
    felt: '#1d4e3f',
    feltEdge: '#143a2e',
    pointLight: '#e3cfa6',
    pointDark: '#a8572f',
    bar: '#3a2514',
    tray: '#241708',
    white: '#f4ead5',
    whiteEdge: '#b9a884',
    black: '#272f3b',
    blackEdge: '#121720',
    select: 'rgba(233, 196, 106, 0.85)',
    target: 'rgba(120, 230, 170, 0.95)',
    targetFill: 'rgba(120, 230, 170, 0.26)',
    offWhite: '#f4ead5',
    offBlack: '#5a657c',
    label: '#8aa39a',
    die: '#f8fafc',
    diePip: '#1f2937',
    dieSpent: '#7a8794',
};

// --- Levels ---
// Three levels of computer play, sharing one evaluation function. Gentle plays
// the race and nothing else, and now and then plays a loose sequence on
// purpose; Steady guards its blots and makes points of its own; Sharp plays
// Steady's game but looks a roll further before choosing between its best few.
const LEVELS = {
    gentle: { label: 'Gentle', blot: 0, point: 0, lookahead: false, slip: 0.45 },
    steady: { label: 'Steady', blot: 1, point: 1, lookahead: false, slip: 0 },
    sharp: { label: 'Sharp', blot: 1, point: 1, lookahead: true, slip: 0 },
};
const LEVEL_KEY = 'backgammon-level';

// Every distinct roll of two dice, with how many of the 36 ways it comes up.
const ROLLS = (() => {
    const out = [];
    for (let a = 1; a <= 6; a++) {
        for (let b = a; b <= 6; b++) out.push([a, b, a === b ? 1 : 2]);
    }
    return out;
})();

// How many of its best sequences Sharp looks at the reply to. Six is enough to
// hold the real choices and keeps a turn to a few milliseconds.
const LOOKAHEAD_WIDTH = 6;

// --- State ---
let pos;
let currentPlayer = WHITE;
let state = 'ready';            // ready | rolling | moving | over
let winner = null;
let dice = [];                  // the two values last rolled
let moves = [];                 // pips still in hand
let spent = [];                 // pips already played this turn (for the dice art)
let selected = null;            // point index | 'bar' | null
let message = '';
let aiEnabled = true;
let diceQueue = [];             // forced die values, drained first (tests)
let timers = [];
let gameId = 0;
let difficulty = 'steady';
let history = [];               // your own moves this turn, for Undo

// ---------------------------------------------------------------------------
// Position helpers
// ---------------------------------------------------------------------------

function initialPosition() {
    const pts = new Array(POINTS).fill(0);
    pts[23] = 2;   // white on the 24-point
    pts[12] = 5;   // white on the 13-point
    pts[7] = 3;    // white on the 8-point
    pts[5] = 5;    // white on the 6-point
    pts[0] = -2;   // dark mirrored
    pts[11] = -5;
    pts[16] = -3;
    pts[18] = -5;
    return { pts, barW: 0, barB: 0, offW: 0, offB: 0 };
}

const clonePos = (p) => ({
    pts: p.pts.slice(),
    barW: p.barW,
    barB: p.barB,
    offW: p.offW,
    offB: p.offB,
});

const isWhite = (player) => player === WHITE;
const signOf = (player) => (isWhite(player) ? 1 : -1);
const other = (player) => (isWhite(player) ? BLACK : WHITE);
const barOf = (p, player) => (isWhite(player) ? p.barW : p.barB);
const offOf = (p, player) => (isWhite(player) ? p.offW : p.offB);

// Pips still to travel: a white checker on point n is n pips from home, a dark
// one is 25 - n. Checkers on the bar count a full 25.
function pipCountPos(p, player) {
    let total = 25 * barOf(p, player);
    for (let i = 0; i < POINTS; i++) {
        const v = p.pts[i];
        if (isWhite(player) ? v > 0 : v < 0) {
            total += Math.abs(v) * (isWhite(player) ? i + 1 : POINTS - i);
        }
    }
    return total;
}

function checkerCountPos(p, player) {
    let n = barOf(p, player) + offOf(p, player);
    for (let i = 0; i < POINTS; i++) {
        const v = p.pts[i];
        if (isWhite(player) ? v > 0 : v < 0) n += Math.abs(v);
    }
    return n;
}

const pipCount = (player) => pipCountPos(pos, player);
const checkerCount = (player) => checkerCountPos(pos, player);

// ---------------------------------------------------------------------------
// Move generation — the single source of truth for legality
// ---------------------------------------------------------------------------

// Where a checker coming off the bar lands for this die.
const entryTarget = (player, die) => (isWhite(player) ? POINTS - die : die - 1);

// May `player` put a checker on point index t?
function canLand(p, player, t) {
    const v = p.pts[t];
    return isWhite(player) ? v >= -1 : v <= 1;
}

// Bearing off needs every checker home and none on the bar.
function canBearOffPos(p, player) {
    if (barOf(p, player) > 0) return false;
    if (isWhite(player)) {
        for (let i = 6; i < POINTS; i++) if (p.pts[i] > 0) return false;
    } else {
        for (let i = 0; i < 18; i++) if (p.pts[i] < 0) return false;
    }
    return true;
}

// Is any of the player's checkers further from home than point index i?
function hasCheckerBehind(p, player, i) {
    if (isWhite(player)) {
        for (let k = i + 1; k < POINTS; k++) if (p.pts[k] > 0) return true;
    } else {
        for (let k = 0; k < i; k++) if (p.pts[k] < 0) return true;
    }
    return false;
}

// Every { from, to, die } the position allows, where `from` is a point index or
// 'bar' and `to` is a point index or 'off'.
function movesForPos(p, player, pips) {
    const out = [];
    const values = [...new Set(pips)];
    const onBar = barOf(p, player) > 0;
    const bearing = !onBar && canBearOffPos(p, player);

    for (const die of values) {
        if (onBar) {
            const t = entryTarget(player, die);
            if (canLand(p, player, t)) out.push({ from: 'bar', to: t, die });
            continue;
        }
        for (let i = 0; i < POINTS; i++) {
            const v = p.pts[i];
            if (isWhite(player) ? v <= 0 : v >= 0) continue;
            const t = isWhite(player) ? i - die : i + die;
            if (t >= 0 && t < POINTS) {
                if (canLand(p, player, t)) out.push({ from: i, to: t, die });
            } else if (bearing) {
                const exact = isWhite(player) ? t === -1 : t === POINTS;
                if (exact || !hasCheckerBehind(p, player, i)) {
                    out.push({ from: i, to: 'off', die });
                }
            }
        }
    }
    return out;
}

function applyMoveTo(p, player, mv) {
    const sign = signOf(player);
    if (mv.from === 'bar') {
        if (isWhite(player)) p.barW--;
        else p.barB--;
    } else {
        p.pts[mv.from] -= sign;
    }
    if (mv.to === 'off') {
        if (isWhite(player)) p.offW++;
        else p.offB++;
        return;
    }
    if (p.pts[mv.to] === -sign) {       // a lone enemy checker: hit it
        p.pts[mv.to] = 0;
        if (isWhite(player)) p.barB++;
        else p.barW++;
    }
    p.pts[mv.to] += sign;
}

const legalMoves = () => movesForPos(pos, currentPlayer, moves);
const canBearOff = (player) => canBearOffPos(pos, player);
const targetsFor = (from) => legalMoves().filter((m) => m.from === from);

// ---------------------------------------------------------------------------
// Dice
// ---------------------------------------------------------------------------

function rollDie() {
    if (diceQueue.length) return diceQueue.shift();
    return 1 + Math.floor(Math.random() * 6);
}

function rollDice() {
    if (state !== 'rolling') return false;
    const a = rollDie();
    const b = rollDie();
    dice = [a, b];
    moves = a === b ? [a, a, a, a] : [a, b];
    spent = [];
    selected = null;
    history = [];
    message = '';
    state = 'moving';
    sync();
    if (!legalMoves().length) {
        message = currentPlayer === WHITE
            ? `No legal move with ${a} and ${b} — your turn passes`
            : `The computer has no legal move with ${a} and ${b}`;
        moves = [];
        sync();
        endTurn();
        return true;
    }
    if (currentPlayer === BLACK && aiEnabled) scheduleAiMoves();
    return true;
}

// Drop pips that cannot be played, and close the turn when nothing is left.
function pruneDice() {
    const lost = [];
    while (moves.length && !movesForPos(pos, currentPlayer, moves).length) {
        const value = moves.shift();
        spent.push({ value, dead: true });
        lost.push(value);
    }
    if (lost.length) {
        const who = currentPlayer === WHITE ? 'You have' : 'The computer has';
        message = `${who} no move for the ${lost.join(' or the ')} — ${
            lost.length > 1 ? 'those dice are' : 'that die is'} lost`;
    }
    if (!moves.length && state === 'moving') endTurn();
}

// ---------------------------------------------------------------------------
// Turn flow
// ---------------------------------------------------------------------------

function clearTimers() {
    for (const t of timers) clearTimeout(t);
    timers = [];
}

function later(fn, ms) {
    const id = gameId;
    const t = setTimeout(() => {
        if (id === gameId) fn();
    }, ms);
    timers.push(t);
    return t;
}

function applyMove(mv) {
    if (state !== 'moving') return false;
    const legal = legalMoves().some(
        (m) => m.from === mv.from && m.to === mv.to && m.die === mv.die
    );
    if (!legal) return false;

    // Your own moves can be taken back until the turn ends; the computer's
    // cannot, so only yours are remembered.
    if (currentPlayer === WHITE) {
        history.push({
            pos: clonePos(pos),
            moves: moves.slice(),
            spent: spent.map((s) => ({ ...s })),
            message,
        });
    }

    applyMoveTo(pos, currentPlayer, mv);
    const at = moves.indexOf(mv.die);
    if (at >= 0) moves.splice(at, 1);
    spent.push({ value: mv.die, dead: false });
    selected = null;

    if (checkWin()) return true;
    pruneDice();
    sync();
    return true;
}

/** Can the move just played be taken back? */
function canUndo() {
    return state === 'moving' && currentPlayer === WHITE && history.length > 0;
}

/** Puts the board, the dice in hand and the message back as they were. */
function undoMove() {
    if (!canUndo()) return false;
    const snap = history.pop();
    pos = snap.pos;
    moves = snap.moves;
    spent = snap.spent;
    message = snap.message;
    selected = null;
    sync();
    return true;
}

function checkWin() {
    if (pos.offW < CHECKERS && pos.offB < CHECKERS) return false;
    winner = pos.offW >= CHECKERS ? WHITE : BLACK;
    state = 'over';
    moves = [];
    selected = null;
    history = [];
    clearTimers();
    overlayTitle.textContent = winner === WHITE ? 'You win!' : 'The computer wins';
    overlaySub.textContent = winMargin();
    btnStart.textContent = 'Play Again';
    overlay.classList.add('visible');
    sync();
    return true;
}

// Flavour text for the win screen: a plain game, a gammon (the loser bore off
// nothing) or a backgammon (and still had a checker on the bar or in the
// winner's home board).
function winMargin() {
    const loser = other(winner);
    const bornOff = offOf(pos, loser);
    if (bornOff > 0) {
        return `All fifteen checkers home — ${bornOff} borne off on the other side.`;
    }
    let stranded = barOf(pos, loser) > 0;
    if (!stranded) {
        const range = winner === WHITE ? [0, 6] : [18, POINTS];
        for (let i = range[0]; i < range[1]; i++) {
            if (winner === WHITE ? pos.pts[i] < 0 : pos.pts[i] > 0) stranded = true;
        }
    }
    return stranded
        ? 'A backgammon — the loser was still stuck in the home board, and bore off nothing.'
        : 'A gammon — the loser bore off nothing at all.';
}

function endTurn() {
    if (state === 'over') return;
    currentPlayer = other(currentPlayer);
    moves = [];
    selected = null;
    history = [];
    state = 'rolling';
    sync();
    if (currentPlayer === BLACK && aiEnabled) later(() => rollDice(), AI_ROLL_DELAY);
}

// ---------------------------------------------------------------------------
// The computer opponent
// ---------------------------------------------------------------------------

function evaluate(p, player) {
    const lv = LEVELS[difficulty] || LEVELS.steady;
    const opp = other(player);
    let score = pipCountPos(p, opp) - pipCountPos(p, player);
    score += 14 * offOf(p, player);
    score += 12 * barOf(p, opp);
    score -= 24 * barOf(p, player);

    for (let i = 0; i < POINTS; i++) {
        const v = p.pts[i];
        const mine = player === WHITE ? v : -v;
        if (mine === 1) {
            // A blot deep in the enemy home board is the easiest to pick off.
            const deep = player === WHITE ? i >= 18 : i <= 5;
            score -= lv.blot * (deep ? 9 : 4);
        } else if (mine >= 2) {
            const useful = player === WHITE ? i <= 11 : i >= 12;
            score += lv.point * (useful ? 4 : 2);
        }
    }
    return score;
}

/**
 * Every order in which the dice in hand could be played, each with the position
 * it leads to and what `evaluate` makes of it, best first. The walk is
 * exhaustive, memoised on (position + pips still in hand).
 */
function rankedSequences(p, player, pips) {
    const leaves = [];
    const seen = new Set();

    const walk = (cur, remaining, seq) => {
        const key = `${cur.pts.join(',')}|${cur.barW},${cur.barB},${cur.offW},${cur.offB}|${[...remaining].sort().join('')}`;
        if (seen.has(key)) return;
        seen.add(key);

        const options = movesForPos(cur, player, remaining);
        if (!options.length || !remaining.length) {
            // Playing more dice is worth a nudge, so a sequence that uses them
            // all wins a tie against one that throws a die away.
            leaves.push({ score: evaluate(cur, player) + seq.length * 0.5, seq: seq.slice(), pos: cur });
            return;
        }
        for (const mv of options) {
            const next = clonePos(cur);
            applyMoveTo(next, player, mv);
            const rest = remaining.slice();
            rest.splice(rest.indexOf(mv.die), 1);
            seq.push(mv);
            walk(next, rest, seq);
            seq.pop();
        }
    };

    walk(clonePos(p), pips.slice(), []);
    leaves.sort((a, b) => b.score - a.score);
    return leaves;
}

// The best order in which to play the dice in hand, on the position alone.
function bestSequence(p, player, pips) {
    const ranked = rankedSequences(p, player, pips);
    return ranked.length ? ranked[0].seq : [];
}

/**
 * What the other side could make of a position: its best reply to each of the
 * 21 distinct rolls, scored back from `player`'s side of the table and weighted
 * by how often each roll comes up. This is where being hit costs real points,
 * because the hit is in the position that comes back.
 */
function replyScore(p, player) {
    // A sequence that bears the last checker off ends the game. There is no
    // reply to weigh, and nothing else can be worth more, so say so plainly
    // rather than let an impossible reply water the win down.
    if (offOf(p, player) >= CHECKERS) return Infinity;
    const opp = other(player);
    let total = 0;
    for (const [a, b, weight] of ROLLS) {
        const after = clonePos(p);
        const pips = a === b ? [a, a, a, a] : [a, b];
        for (const mv of bestSequence(after, opp, pips)) applyMoveTo(after, opp, mv);
        total += weight * evaluate(after, player);
    }
    return total / 36;
}

// Sharp's choice: take the best few sequences on the position alone, then pick
// between them by what comes back across the table.
function lookaheadSequence(p, player, pips) {
    const ranked = rankedSequences(p, player, pips).slice(0, LOOKAHEAD_WIDTH);
    if (ranked.length < 2) return ranked.length ? ranked[0].seq : [];
    let best = null;
    for (const cand of ranked) {
        const score = replyScore(cand.pos, player);
        if (!best || score > best.score) best = { score, seq: cand.seq };
    }
    return best.seq;
}

// A legal sequence picked at random: what Gentle plays when it slips.
function randomSequence(p, player, pips) {
    const cur = clonePos(p);
    const remaining = pips.slice();
    const seq = [];
    while (remaining.length) {
        const options = movesForPos(cur, player, remaining);
        if (!options.length) break;
        const mv = options[Math.floor(Math.random() * options.length)];
        applyMoveTo(cur, player, mv);
        remaining.splice(remaining.indexOf(mv.die), 1);
        seq.push(mv);
    }
    return seq;
}

/** The sequence the computer plays, at the level now chosen. */
function aiSequence(p, player, pips) {
    const lv = LEVELS[difficulty] || LEVELS.steady;
    if (lv.slip > 0 && Math.random() < lv.slip) {
        const loose = randomSequence(p, player, pips);
        if (loose.length) return loose;
    }
    return lv.lookahead
        ? lookaheadSequence(p, player, pips)
        : bestSequence(p, player, pips);
}

function scheduleAiMoves() {
    const plan = aiSequence(pos, BLACK, moves);
    plan.forEach((mv, i) => {
        later(() => {
            if (currentPlayer !== BLACK || state !== 'moving') return;
            applyMove(mv);
            if (i === plan.length - 1 && state === 'moving') pruneDice();
        }, AI_MOVE_DELAY * (i + 1));
    });
    if (!plan.length) later(() => pruneDice(), AI_MOVE_DELAY);
}

// ---------------------------------------------------------------------------
// Clicks
// ---------------------------------------------------------------------------

// Point index, 'bar', 'off' or null for a canvas coordinate.
function pointAt(x, y) {
    const { a, c } = toAC(x, y);
    if (c < L.margin || c > L.across - L.margin || a < L.margin) return null;
    if (a >= L.trayA) return a <= L.trayA + L.trayW ? 'off' : null;
    if (a >= L.barA && a < L.barA + L.barW) return 'bar';
    const col = a < L.barA
        ? Math.floor((a - L.margin) / L.colW)
        : 6 + Math.floor((a - L.barA - L.barW) / L.colW);
    if (col < 0 || col > 11) return null;
    const far = c < L.across / 2;
    const pointNumber = far ? col + 13 : 12 - col;
    return pointNumber - 1;
}

function clickPoint(where) {
    if (state !== 'moving' || !moves.length) return;
    if (currentPlayer === BLACK && aiEnabled) return;
    if (where === null) return;

    // Picking a checker up.
    const mine = (i) =>
        i !== 'bar' && i !== 'off' && (currentPlayer === WHITE ? pos.pts[i] > 0 : pos.pts[i] < 0);

    if (selected === null) {
        if (barOf(pos, currentPlayer) > 0) {
            // Nothing else may move, so clicking an entry point is enough.
            const entry = targetsFor('bar').filter((m) => m.to === where);
            if (entry.length) {
                entry.sort((a, b) => a.die - b.die);
                applyMove(entry[0]);
            } else if (where === 'bar') {
                selected = 'bar';
            }
            return;
        }
        if (where === 'bar' || where === 'off') return;
        if (mine(where) && targetsFor(where).length) selected = where;
        return;
    }

    if (where === selected) {            // click again to cancel
        selected = null;
        return;
    }

    const options = targetsFor(selected);
    const target = where === 'off' ? 'off' : where;
    const match = options.filter((m) => m.to === target);
    if (match.length) {
        // Prefer the smallest die that reaches the point, so the bigger one
        // stays available for a longer move.
        match.sort((a, b) => a.die - b.die);
        applyMove(match[0]);
        return;
    }
    // Not a destination — treat it as picking up a different checker instead.
    if (mine(where) && targetsFor(where).length) selected = where;
    else selected = null;
}

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    clickPoint(pointAt(x, y));
    sync();
});

btnRoll.addEventListener('click', () => {
    if (state === 'rolling' && currentPlayer === WHITE) rollDice();
});

btnUndo.addEventListener('click', () => undoMove());

btnNew.addEventListener('click', () => startGame());

btnStart.addEventListener('click', () => startGame());

difficultySel.addEventListener('change', () => setDifficulty(difficultySel.value));

window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'r') {
        startGame();
        return;
    }
    if (k === 'u') {
        undoMove();
        return;
    }
    if (k === ' ' || k === 'enter') {
        e.preventDefault();
        if (state === 'ready' || state === 'over') startGame();
        else if (state === 'rolling' && currentPlayer === WHITE) rollDice();
    }
});

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

function setDifficulty(name) {
    if (!LEVELS[name]) return;
    difficulty = name;
    try {
        localStorage.setItem(LEVEL_KEY, name);
    } catch (e) {
        /* private mode: the choice just lasts for this visit */
    }
    if (difficultySel.value !== name) difficultySel.value = name;
    levelNameEl.textContent = LEVELS[name].label;
}

function loadDifficulty() {
    let saved = null;
    try {
        saved = localStorage.getItem(LEVEL_KEY);
    } catch (e) {
        /* private mode */
    }
    setDifficulty(LEVELS[saved] ? saved : 'steady');
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function sync() {
    hudEl.whitePips.textContent = String(pipCount(WHITE));
    hudEl.blackPips.textContent = String(pipCount(BLACK));
    hudEl.whiteOff.textContent = String(pos.offW);
    hudEl.blackOff.textContent = String(pos.offB);
    hudEl.whiteBar.textContent = String(pos.barW);
    hudEl.blackBar.textContent = String(pos.barB);
    messageEl.textContent = message;

    if (state === 'over') {
        turnEl.textContent = winner === WHITE ? 'You won' : 'Computer won';
    } else if (state === 'ready') {
        turnEl.textContent = 'Your roll';
    } else if (currentPlayer === WHITE) {
        turnEl.textContent = state === 'rolling' ? 'Your roll' : 'Your move';
    } else {
        turnEl.textContent = state === 'rolling' ? "Computer's roll" : "Computer's move";
    }
    turnEl.classList.toggle('ai', currentPlayer === BLACK && state !== 'over');
    btnRoll.disabled = !(state === 'rolling' && currentPlayer === WHITE);
    btnUndo.disabled = !canUndo();
}

// ---------------------------------------------------------------------------
// Fitting the board to the window
// ---------------------------------------------------------------------------

function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

/** Everything in the page that is not the board itself, measured not guessed. */
function chromeHeight() {
    const bodyStyle = getComputedStyle(document.body);
    let total = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom);
    for (const el of container.children) {
        if (el === wrapper) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        total += el.offsetHeight + px(cs.marginTop) + px(cs.marginBottom);
    }
    // A fixed bar of on-screen buttons sits over the page rather than in it.
    const bar = document.getElementById('tc-bar');
    if (bar) total += bar.offsetHeight + 10;
    return total;
}

/**
 * Picks the orientation and the checker radius that make the biggest board the
 * window can hold, and resizes the canvas to match.
 *
 * Width is taken from the window, never from the container: the container is
 * only as wide as the board already is, so measuring it would hand back the
 * width the board has and the board could never grow again.
 */
function fitBoard() {
    const bodyStyle = getComputedStyle(document.body);
    const availW = window.innerWidth - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - 2;
    const availH = window.innerHeight - chromeHeight() - 4;

    const radiusFor = (portrait) => Math.floor(Math.min(
        availW / (portrait ? ACROSS_U : LONG_U),
        availH / (portrait ? LONG_U : ACROSS_U)
    ));
    const upright = radiusFor(true);
    const along = radiusFor(false);
    const portrait = upright > along;
    let r = Math.min(MAX_R, Math.max(MIN_R, portrait ? upright : along));

    // The margins are rounded, so check the real numbers and give a pixel back
    // if the rounding pushed the board over the edge.
    let next = layoutFor(r, portrait);
    while (r > MIN_R && (next.w > availW || next.h > availH)) {
        r -= 1;
        next = layoutFor(r, portrait);
    }
    L = next;

    if (canvas.width !== L.w) canvas.width = L.w;
    if (canvas.height !== L.h) canvas.height = L.h;
    canvas.style.width = L.w + 'px';
    canvas.style.height = L.h + 'px';
    // The overlay sizes its text from the board, so it never spills out of it.
    wrapper.style.setProperty('--board-w', L.w + 'px');

    // Sideways a phone has little height to give, and the same screen upright
    // makes a bigger board, so say so. It is a hint only: the game plays
    // perfectly well either way round.
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    rotateHint.hidden = !(touch && window.innerWidth > window.innerHeight && L.r < CRAMPED_R);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

// Which column a point stands in, how far along the board it is, and which way
// it points. `far` is the top half in the long layout, the left when upright.
function pointGeom(i) {
    const pointNumber = i + 1;
    const far = pointNumber >= 13;
    const col = far ? pointNumber - 13 : 12 - pointNumber;
    const a = L.margin + col * L.colW + (col >= 6 ? L.barW : 0) + L.colW / 2;
    const cBase = far ? L.margin : L.across - L.margin;
    return { col, far, a, cBase, dir: far ? 1 : -1 };
}

// Centre of the nth checker (0 = outermost) stacked on a point.
function stackPos(i, n) {
    const g = pointGeom(i);
    const slot = Math.min(n, MAX_STACK - 1);
    return toXY(g.a, g.cBase + g.dir * (L.r + slot * L.r * 2));
}

// Where a player's checkers wait on the bar.
function barSpot(player, n = 0) {
    const off = L.r * 2.5 + n * L.r * 0.92;
    const c = L.across / 2 + (isWhite(player) ? off : -off);
    return toXY(L.barA + L.barW / 2, c);
}

/** The middle of the tray, where borne-off checkers are stacked. */
function traySpot() {
    return toXY(L.trayA + L.trayW / 2, L.across / 2);
}

// A rectangle given in board coordinates, as the canvas wants it.
function rectAC(a0, a1, c0, c1) {
    const p = toXY(a0, c0);
    const q = toXY(a1, c1);
    return {
        x: Math.min(p.x, q.x), y: Math.min(p.y, q.y),
        w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y),
    };
}

const fillAC = (a0, a1, c0, c1, colour) => {
    const r = rectAC(a0, a1, c0, c1);
    ctx.fillStyle = colour;
    ctx.fillRect(r.x, r.y, r.w, r.h);
};

const strokeAC = (a0, a1, c0, c1, colour, width) => {
    const r = rectAC(a0, a1, c0, c1);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
};

function drawChecker(x, y, player, label) {
    const R = L.r;
    const [main, edge] = player === WHITE
        ? [CLR.white, CLR.whiteEdge]
        : [CLR.black, CLR.blackEdge];
    const grad = ctx.createRadialGradient(x - R * 0.29, y - R * 0.33, R * 0.12, x, y, R);
    grad.addColorStop(0, main);
    grad.addColorStop(1, edge);
    ctx.beginPath();
    ctx.arc(x, y, R - 2, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.104);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, (R - 2) * 0.6, 0, Math.PI * 2);
    ctx.strokeStyle = player === WHITE ? 'rgba(120,100,60,0.3)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = Math.max(1, R * 0.083);
    ctx.stroke();
    if (label) {
        ctx.fillStyle = player === WHITE ? '#3b2f17' : '#e6edf3';
        ctx.font = `bold ${Math.max(9, Math.round(R * 0.71))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x, y + 1);
    }
}

function trianglePath(i) {
    const g = pointGeom(i);
    const half = L.colW / 2 - Math.max(2, L.r / 8);
    const base0 = toXY(g.a - half, g.cBase);
    const base1 = toXY(g.a + half, g.cBase);
    const tip = toXY(g.a, g.cBase + g.dir * L.pointLen);
    ctx.beginPath();
    ctx.moveTo(base0.x, base0.y);
    ctx.lineTo(base1.x, base1.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.closePath();
}

function drawTriangle(i) {
    const { col, far } = pointGeom(i);
    trianglePath(i);
    ctx.fillStyle = (col + (far ? 0 : 1)) % 2 === 0 ? CLR.pointDark : CLR.pointLight;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawDie(x, y, value, dead) {
    const s = Math.max(14, Math.round(L.r * 1.58));
    ctx.beginPath();
    ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.18);
    ctx.fillStyle = dead ? CLR.dieSpent : CLR.die;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const o = s * 0.24;
    const spots = {
        1: [[0, 0]],
        2: [[-o, -o], [o, o]],
        3: [[-o, -o], [0, 0], [o, o]],
        4: [[-o, -o], [o, -o], [-o, o], [o, o]],
        5: [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
        6: [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]],
    }[value] || [];
    ctx.fillStyle = CLR.diePip;
    for (const [dx, dy] of spots) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, Math.max(1.6, s * 0.09), 0, Math.PI * 2);
        ctx.fill();
    }
}

// The dice sit in the half of the board belonging to whoever is on roll.
function drawDiceTray() {
    if (!dice.length) return;
    const shown = [
        ...moves.map((v) => ({ value: v, dead: false })),
        ...spent.map((s) => ({ value: s.value, dead: true })),
    ].slice(0, 4);
    if (!shown.length) return;

    const step = Math.max(17, Math.round(L.r * 1.92));
    const half = Math.max(11, Math.round(L.r * 1.17));
    const side = currentPlayer === WHITE
        ? L.barA + L.barW + 3 * L.colW
        : L.margin + 3 * L.colW;
    const plate = shown.length * step + 10;
    const box = rectAC(side - plate / 2, side + plate / 2, L.across / 2 - half, L.across / 2 + half);
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 10);
    ctx.fillStyle = 'rgba(10, 26, 21, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const startA = side - ((shown.length - 1) * step) / 2;
    for (let i = 0; i < shown.length; i++) {
        const p = toXY(startA + i * step, L.across / 2);
        drawDie(p.x, p.y, shown[i].value, shown[i].dead);
    }
}

function drawHalo(x, y, colour) {
    ctx.beginPath();
    ctx.arc(x, y, L.r + 3, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, L.r * 0.17);
    ctx.stroke();
}

// The nth borne-off checker, drawn as a slab lying flat in the tray: yours
// stack up from your own end, the computer's from the other.
function offSlab(player, n) {
    const thick = Math.max(4, Math.round(L.r * 0.42));
    const step = thick + Math.max(2, Math.round(L.r * 0.12));
    const inset = Math.max(4, Math.round(L.r * 0.42));
    const near = isWhite(player);
    const c0 = near
        ? L.across - L.margin - thick - 4 - n * step
        : L.margin + 4 + n * step;
    return rectAC(L.trayA + inset, L.trayA + L.trayW - inset, c0, c0 + thick);
}

function render() {
    const { w, h } = L;

    // Frame and felt.
    ctx.fillStyle = CLR.frame;
    ctx.fillRect(0, 0, w, h);
    fillAC(L.margin, L.trayA, L.margin, L.across - L.margin, CLR.felt);
    fillAC(L.barA, L.barA + L.barW, L.margin, L.across - L.margin, CLR.bar);
    fillAC(L.trayA, L.trayA + L.trayW, L.margin, L.across - L.margin, CLR.tray);
    strokeAC(L.margin, L.trayA, L.margin, L.across - L.margin, CLR.feltEdge, 2);
    strokeAC(L.trayA, L.trayA + L.trayW, L.margin, L.across - L.margin, CLR.feltEdge, 2);

    for (let i = 0; i < POINTS; i++) drawTriangle(i);

    // Point numbers along the middle.
    ctx.fillStyle = CLR.label;
    ctx.font = `${Math.max(8, Math.round(L.r * 0.46))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < POINTS; i++) {
        const g = pointGeom(i);
        const p = toXY(g.a, L.across / 2 + g.dir * -L.r * 0.58);
        ctx.fillText(String(i + 1), p.x, p.y);
    }

    // Tray label.
    const label = traySpot();
    ctx.font = `${Math.max(7, Math.round(L.r * 0.42))}px system-ui, sans-serif`;
    ctx.fillText('OFF', label.x, label.y);

    if (!pos) return requestAnimationFrame(render);

    const targets = selected === null ? [] : targetsFor(selected);
    const targetPoints = new Set(targets.map((m) => m.to));

    // Legal destinations.
    for (const t of targetPoints) {
        if (t === 'off') continue;
        trianglePath(t);
        ctx.fillStyle = CLR.targetFill;
        ctx.fill();
        ctx.strokeStyle = CLR.target;
        ctx.lineWidth = Math.max(1.5, L.r * 0.104);
        ctx.stroke();
        const g = pointGeom(t);
        const p = toXY(g.a, L.across / 2 + g.dir * -L.r * 1.67);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(4, L.r / 3), 0, Math.PI * 2);
        ctx.fillStyle = CLR.target;
        ctx.fill();
    }

    // Checkers on the points.
    for (let i = 0; i < POINTS; i++) {
        const v = pos.pts[i];
        if (!v) continue;
        const player = v > 0 ? WHITE : BLACK;
        const count = Math.abs(v);
        const shown = Math.min(count, MAX_STACK);
        for (let n = 0; n < shown; n++) {
            const { x, y } = stackPos(i, n);
            const text = n === shown - 1 && count > MAX_STACK ? String(count) : '';
            drawChecker(x, y, player, text);
        }
        if (selected === i) {
            const { x, y } = stackPos(i, shown - 1);
            drawHalo(x, y, CLR.select);
        }
    }

    if (targetPoints.has('off')) {
        const r = rectAC(L.trayA + 6, L.trayA + L.trayW - 6, L.margin + 6, L.across - L.margin - 6);
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 8);
        ctx.strokeStyle = CLR.target;
        ctx.lineWidth = 3;
        ctx.stroke();
    }

    // The bar.
    for (let n = 0; n < pos.barW; n++) {
        const p = barSpot(WHITE, n);
        drawChecker(p.x, p.y, WHITE, '');
    }
    for (let n = 0; n < pos.barB; n++) {
        const p = barSpot(BLACK, n);
        drawChecker(p.x, p.y, BLACK, '');
    }
    if (selected === 'bar') {
        const p = barSpot(currentPlayer);
        drawHalo(p.x, p.y, CLR.select);
    }

    // Borne-off checkers in the tray.
    for (let n = 0; n < pos.offW; n++) {
        const r = offSlab(WHITE, n);
        ctx.fillStyle = CLR.offWhite;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = CLR.whiteEdge;
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
    for (let n = 0; n < pos.offB; n++) {
        const r = offSlab(BLACK, n);
        ctx.fillStyle = CLR.offBlack;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = '#8b95a8';
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
    }

    drawDiceTray();
    requestAnimationFrame(render);
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function startGame() {
    gameId++;
    clearTimers();
    pos = initialPosition();
    currentPlayer = WHITE;
    state = 'rolling';
    winner = null;
    dice = [];
    moves = [];
    spent = [];
    selected = null;
    history = [];
    message = 'Roll to begin.';
    diceQueue = [];
    overlay.classList.remove('visible');
    sync();
}

function init() {
    pos = initialPosition();
    currentPlayer = WHITE;
    state = 'ready';
    winner = null;
    dice = [];
    moves = [];
    spent = [];
    selected = null;
    history = [];
    message = '';
    loadDifficulty();
    fitBoard();
    sync();
    window.addEventListener('resize', fitBoard);
    window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
    requestAnimationFrame(render);
}

init();
