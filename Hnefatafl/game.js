// Hnefatafl — a Norse tafl game on three boards, against three levels of play.
//
// The rule engine is a pure, deterministic core operating on module-scope
// globals so Playwright tests can drive it frame-independently. The human
// plays the Defenders (King side); a deterministic AI plays the Attackers,
// which move first (traditional tafl order).

// --- Pieces -----------------------------------------------------------------
const EMPTY = 0;
const ATTACKER = 1;
const DEFENDER = 2;
const KING = 3;

const DIRS = [
    { dc: 1, dr: 0 }, { dc: -1, dr: 0 },
    { dc: 0, dr: 1 }, { dc: 0, dr: -1 },
];

// --- Boards -----------------------------------------------------------------
// Each board lists the exact squares its pieces start on, as (col, row) with
// the origin at the top-left. The King always starts on the centre throne, and
// the four corners are always his refuges. See DESIGN.md for the diagrams.

/** Mirrors a quarter-board description into all four edges. */
function fourWays(size, cells) {
    const out = [];
    const n = size - 1;
    for (const [c, r] of cells) {
        out.push([c, r]);              // top
        out.push([c, n - r]);          // bottom
        out.push([r, c]);              // left
        out.push([n - r, c]);          // right
    }
    return out;
}

const VARIANTS = {
    brandub: {
        key: 'brandub',
        label: 'Brandub',
        option: 'Brandub 7×7',
        size: 7,
        // Two attackers inward from each edge midpoint; four guards around the King.
        attackers: fourWays(7, [[3, 0], [3, 1]]),
        defenders: [[3, 2], [3, 4], [2, 3], [4, 3]],
    },
    tablut: {
        key: 'tablut',
        label: 'Tablut',
        option: 'Tablut 9×9',
        size: 9,
        // Three along each edge plus one in front; a cross of eight guards.
        attackers: fourWays(9, [[3, 0], [4, 0], [5, 0], [4, 1]]),
        defenders: [[4, 2], [4, 3], [2, 4], [3, 4], [5, 4], [6, 4], [4, 5], [4, 6]],
    },
    hnefatafl: {
        key: 'hnefatafl',
        label: 'Great Hnefatafl',
        option: 'Great Hnefatafl 11×11',
        size: 11,
        // Five along each edge plus one in front; a diamond of twelve guards.
        attackers: fourWays(11, [[3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [5, 1]]),
        defenders: [
            [5, 3],
            [4, 4], [5, 4], [6, 4],
            [3, 5], [4, 5], [6, 5], [7, 5],
            [4, 6], [5, 6], [6, 6],
            [5, 7],
        ],
    },
};
const VARIANT_KEY = 'hnefatafl-board';
const DEFAULT_VARIANT = 'brandub';

// --- Levels -----------------------------------------------------------------
// Three levels over one evaluation function, each switching more of it on.
//   crowd     — how much an attacker beside the King is worth.
//   hem       — how much each square the King could move to costs them.
//   chase     — march towards the King rather than shuffling where they are.
//   guard     — watch the corners: reject a move that leaves the King a clear
//               run to one, and close the lines he would use to open one.
//   lookahead — play the Defenders' best answer and subtract what it wins.
const LEVELS = {
    thrall: { key: 'thrall', label: 'Thrall', crowd: 10, hem: 0, chase: false, guard: false, lookahead: false },
    huscarl: { key: 'huscarl', label: 'Huscarl', crowd: 50, hem: 6, chase: true, guard: true, lookahead: false },
    jarl: { key: 'jarl', label: 'Jarl', crowd: 50, hem: 6, chase: true, guard: true, lookahead: true },
};
const LEVEL_KEY = 'hnefatafl-level';
const DEFAULT_LEVEL = 'huscarl';
const LOOKAHEAD_WIDTH = 8;   // candidates Jarl searches a reply for

// --- Geometry (set by setVariant) -------------------------------------------
let SIZE = VARIANTS[DEFAULT_VARIANT].size;
let THRONE = { c: 3, r: 3 };
let CORNERS = [];
let CELL = 80;               // board cell in pixels; fitBoard() picks the size

const MIN_CELL = 22;         // still a target a finger can hit
const MAX_CELL = 80;         // the original desktop look

// --- DOM ---------------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('container');
const wrapper = document.getElementById('canvas-wrapper');
const statusEl = document.getElementById('status');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnNew = document.getElementById('btn-new');
const btnUndo = document.getElementById('btn-undo');
const variantSel = document.getElementById('variant');
const difficultySel = document.getElementById('difficulty');
const variantNameEl = document.getElementById('variant-name');
const levelNameEl = document.getElementById('level-name');
const lostAttackersEl = document.getElementById('lost-attackers');
const lostDefendersEl = document.getElementById('lost-defenders');
const rotateHint = document.getElementById('rotate-hint');

// --- Colours -----------------------------------------------------------------
const CLR = {
    light: '#2a1f12',
    dark: '#241a0f',
    throne: '#4a3a22',
    corner: '#3f2f1c',
    cornerMark: '#d4a24e',
    grid: '#3a2c1a',
    attacker: '#b33a3a',
    attackerEdge: '#7a2222',
    defender: '#e8e0d0',
    defenderEdge: '#b7ad98',
    king: '#d4a24e',
    kingEdge: '#8a6a2c',
    select: '#f2c46b',
    moveDot: '#f2c46b99',
};

// --- State --------------------------------------------------------------------
let board;               // board[row][col]
let turn;                // 'attackers' | 'defenders'
let state;               // 'playing' | 'attackers-win' | 'defenders-win'
let selected = null;     // { c, r } currently selected friendly piece
let highlight = [];      // legal destinations for the selection
let aiPending = false;   // guards against overlapping AI turns
let variant = DEFAULT_VARIANT;
let level = DEFAULT_LEVEL;
let history = [];        // snapshots, one per move played, for Undo
let started = false;     // true once the player has pressed New Game
let lost = { attackers: 0, defenders: 0 };

// --- Small helpers --------------------------------------------------------------
function inBounds(c, r) {
    return c >= 0 && c < SIZE && r >= 0 && r < SIZE;
}
function isThrone(c, r) {
    return c === THRONE.c && r === THRONE.r;
}
function isCorner(c, r) {
    return CORNERS.some(k => k.c === c && k.r === r);
}
function isRestricted(c, r) {
    return isThrone(c, r) || isCorner(c, r);
}
function sideOf(piece) {
    if (piece === ATTACKER) return 'attackers';
    if (piece === DEFENDER || piece === KING) return 'defenders';
    return null;
}
function pieceAt(c, r) {
    return board[r][c];
}
function kingPosBd(bd) {
    for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
            if (bd[r][c] === KING) return { c, r };
    return null;
}
function kingPos() {
    return kingPosBd(board);
}
function px(value) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
}

// --- Board construction ----------------------------------------------------------
function emptyBoard() {
    const bd = [];
    for (let r = 0; r < SIZE; r++) bd.push(new Array(SIZE).fill(EMPTY));
    return bd;
}
function cloneBoard(bd) {
    return bd.map(row => row.slice());
}

/** Rebuilds SIZE, THRONE and CORNERS for the board in play. */
function applyGeometry(key) {
    const v = VARIANTS[key];
    SIZE = v.size;
    const mid = (SIZE - 1) / 2;
    THRONE = { c: mid, r: mid };
    CORNERS = [
        { c: 0, r: 0 }, { c: SIZE - 1, r: 0 },
        { c: 0, r: SIZE - 1 }, { c: SIZE - 1, r: SIZE - 1 },
    ];
}

function newGame() {
    applyGeometry(variant);
    const v = VARIANTS[variant];
    board = emptyBoard();
    board[THRONE.r][THRONE.c] = KING;
    for (const [c, r] of v.defenders) board[r][c] = DEFENDER;
    for (const [c, r] of v.attackers) board[r][c] = ATTACKER;

    turn = 'attackers';
    state = 'playing';
    selected = null;
    highlight = [];
    history = [];
    lost = { attackers: 0, defenders: 0 };
}

// --- Test helpers (also handy for setup) -----------------------------------------
function clearBoard() {
    board = emptyBoard();
    selected = null;
    highlight = [];
    history = [];
    lost = { attackers: 0, defenders: 0 };
}
function place(c, r, piece) {
    board[r][c] = piece;
}

// --- Movement geometry ------------------------------------------------------------
function pathClear(bd, fc, fr, tc, tr) {
    if (fc === tc && fr === tr) return false;
    if (fc !== tc && fr !== tr) return false;      // must be a straight line
    if (bd[tr][tc] !== EMPTY) return false;         // destination occupied
    const piece = bd[fr][fc];
    if (piece !== KING && isRestricted(tc, tr)) return false; // only King stops here

    const dc = Math.sign(tc - fc);
    const dr = Math.sign(tr - fr);
    let c = fc + dc, r = fr + dr;
    while (c !== tc || r !== tr) {
        if (bd[r][c] !== EMPTY) return false;       // cannot jump
        c += dc; r += dr;
    }
    return true;
}

function legalMovesFrom(c, r) {
    const piece = board[r][c];
    if (piece === EMPTY) return [];
    const moves = [];
    for (const { dc, dr } of DIRS) {
        let c2 = c + dc, r2 = r + dr;
        while (inBounds(c2, r2) && board[r2][c2] === EMPTY) {
            if (piece === KING || !isRestricted(c2, r2)) {
                moves.push({ c: c2, r: r2 });
            }
            // A non-King may pass through the empty throne but not stop there,
            // so keep scanning either way.
            c2 += dc; r2 += dr;
        }
    }
    return moves;
}

function allMovesForSide(bd, side) {
    const list = [];
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            if (sideOf(bd[r][c]) !== side) continue;
            const p = bd[r][c];
            for (const { dc, dr } of DIRS) {
                let c2 = c + dc, r2 = r + dr;
                while (inBounds(c2, r2) && bd[r2][c2] === EMPTY) {
                    if (p === KING || !isRestricted(c2, r2)) {
                        list.push({ fc: c, fr: r, tc: c2, tr: r2 });
                    }
                    c2 += dc; r2 += dr;
                }
            }
        }
    }
    return list;
}

// --- Applying a move + captures (pure over a given board) --------------------------
// Returns { captured: [{ c, r, piece }], side }.
function applyMove(bd, fc, fr, tc, tr) {
    const piece = bd[fr][fc];
    const side = sideOf(piece);
    bd[fr][fc] = EMPTY;
    bd[tr][tc] = piece;

    const captured = [];
    for (const { dc, dr } of DIRS) {
        const n1c = tc + dc, n1r = tr + dr;
        if (!inBounds(n1c, n1r)) continue;
        const mid = bd[n1r][n1c];
        // Only enemy *soldiers* are captured custodially; the King is immune.
        if (mid === EMPTY || sideOf(mid) === side || mid === KING) continue;

        const n2c = n1c + dc, n2r = n1r + dr;
        let anchored = false;
        if (inBounds(n2c, n2r)) {
            const far = bd[n2r][n2c];
            if ((far !== EMPTY && sideOf(far) === side) || isCorner(n2c, n2r) || isThrone(n2c, n2r)) {
                anchored = true;
            }
        }
        if (anchored) {
            bd[n1r][n1c] = EMPTY;
            captured.push({ c: n1c, r: n1r, piece: mid });
        }
    }
    return { captured, side };
}

// The King is captured when every on-board orthogonal neighbour is an attacker
// or the throne square. (The board edge does not need to be filled.)
function kingSurrounded(bd) {
    const kp = kingPosBd(bd);
    if (!kp) return false;
    let blockers = 0;
    for (const { dc, dr } of DIRS) {
        const c = kp.c + dc, r = kp.r + dr;
        if (!inBounds(c, r)) continue;              // edge — ignored
        if (bd[r][c] === ATTACKER || isThrone(c, r)) { blockers++; continue; }
        return false;                               // an open / friendly side
    }
    return blockers > 0;
}

/**
 * How many of the four rays from (c0, r0) reach a corner over empty squares.
 * (skipC, skipR) is treated as empty, so a square the King is about to leave
 * does not block his own run.
 */
function cornerRuns(bd, c0, r0, skipC, skipR) {
    let n = 0;
    for (const { dc, dr } of DIRS) {
        let c = c0 + dc, r = r0 + dr;
        while (inBounds(c, r) && (bd[r][c] === EMPTY || (c === skipC && r === skipR))) {
            if (isCorner(c, r)) { n++; break; }
            c += dc; r += dr;
        }
    }
    return n;
}

/** True when the King stands on, or has a clear run to, a corner refuge. */
function kingCanEscape(bd) {
    const kp = kingPosBd(bd);
    if (!kp) return false;
    if (isCorner(kp.c, kp.r)) return true;
    return cornerRuns(bd, kp.c, kp.r, -1, -1) > 0;
}

/**
 * The squares the King can reach from which he would then have a clear run to
 * a corner — the escapes that are one move away from being unstoppable. An
 * attacker who only answers escapes already open is always a move too late,
 * because two open runs cannot both be blocked.
 */
function escapeThreats(bd) {
    const kp = kingPosBd(bd);
    if (!kp) return 0;
    let threats = 0;
    for (const { dc, dr } of DIRS) {
        let c = kp.c + dc, r = kp.r + dr;
        while (inBounds(c, r) && bd[r][c] === EMPTY) {
            if (!isRestricted(c, r) || isCorner(c, r)) {
                if (cornerRuns(bd, c, r, kp.c, kp.r) > 0) threats++;
            }
            c += dc; r += dr;
        }
    }
    return threats;
}

/** How many squares the King could move to. */
function kingMobility(bd) {
    const kp = kingPosBd(bd);
    if (!kp) return 0;
    let n = 0;
    for (const { dc, dr } of DIRS) {
        let c = kp.c + dc, r = kp.r + dr;
        while (inBounds(c, r) && bd[r][c] === EMPTY) { n++; c += dc; r += dr; }
    }
    return n;
}

// --- History / undo ----------------------------------------------------------------
function snapshot() {
    return {
        board: cloneBoard(board),
        turn,
        state,
        lost: { attackers: lost.attackers, defenders: lost.defenders },
    };
}

function restore(snap) {
    board = cloneBoard(snap.board);
    turn = snap.turn;
    state = snap.state;
    lost = { attackers: snap.lost.attackers, defenders: snap.lost.defenders };
}

/** True when rewinding would hand the move back to the player. */
function canUndo() {
    return history.some(s => s.turn === 'defenders' && s.state === 'playing');
}

/**
 * Rewinds a whole exchange: the Attackers' reply and the move that drew it, so
 * one press puts the player back where they were deciding.
 */
function undo() {
    if (!history.length) return false;
    restore(history.pop());
    while (history.length && (turn !== 'defenders' || state !== 'playing')) {
        restore(history.pop());
    }
    selected = null;
    highlight = [];
    return true;
}

// --- Public move ---------------------------------------------------------------------
function move(fc, fr, tc, tr) {
    if (state !== 'playing') return false;
    if (!inBounds(fc, fr) || !inBounds(tc, tr)) return false;
    const piece = board[fr][fc];
    if (piece === EMPTY || sideOf(piece) !== turn) return false;
    if (!pathClear(board, fc, fr, tc, tr)) return false;

    const movedSide = turn;
    history.push(snapshot());
    const { captured } = applyMove(board, fc, fr, tc, tr);
    for (const cap of captured) {
        if (cap.piece === ATTACKER) lost.attackers++;
        else lost.defenders++;
    }

    // Victory checks.
    if (piece === KING && isCorner(tc, tr)) {
        state = 'defenders-win';
    } else if (movedSide === 'attackers' && kingSurrounded(board)) {
        state = 'attackers-win';
    }

    if (state === 'playing') {
        turn = movedSide === 'attackers' ? 'defenders' : 'attackers';
        // A side with no legal move loses — this also settles a side being
        // wiped out, which the larger boards make reachable.
        if (allMovesForSide(board, turn).length === 0) {
            state = turn === 'attackers' ? 'defenders-win' : 'attackers-win';
        }
    }
    return true;
}

// --- Attacker AI (deterministic) ------------------------------------------------------
/**
 * What the Defenders' best answer to this position is worth to them: a King in
 * a corner, a King left with two open runs (which cannot both be blocked), one
 * open run, or a soldier taken.
 */
function defenderReplyValue(bd) {
    let best = 0;
    for (const m of allMovesForSide(bd, 'defenders')) {
        const piece = bd[m.fr][m.fc];
        const nb = cloneBoard(bd);
        const { captured } = applyMove(nb, m.fc, m.fr, m.tc, m.tr);
        let v = captured.length * 900;
        if (piece === KING && isCorner(m.tc, m.tr)) {
            v = 100000;
        } else {
            const kp = kingPosBd(nb);
            const runs = kp ? cornerRuns(nb, kp.c, kp.r, -1, -1) : 0;
            if (runs >= 2) v = Math.max(v, 40000);      // both cannot be shut
            else if (runs === 1) v = Math.max(v, 3000);
        }
        if (v > best) best = v;
        if (best >= 100000) break;                      // nothing beats a refuge
    }
    return best;
}

function scoreAttackerMove(m, lv) {
    const bd = cloneBoard(board);
    const { captured } = applyMove(bd, m.fc, m.fr, m.tc, m.tr);
    let s = 0;
    if (kingSurrounded(bd)) return 100000;          // immediate win, nothing beats it
    s += captured.length * 1000;                    // material

    const kp = kingPosBd(bd);
    if (kp) {
        // Reward crowding the King and pinning it against the throne.
        for (const { dc, dr } of DIRS) {
            const c = kp.c + dc, r = kp.r + dr;
            if (!inBounds(c, r)) continue;
            if (bd[r][c] === ATTACKER) s += lv.crowd;
            else if (isThrone(c, r)) s += 25;
        }
        // Encourage closing the distance to the King.
        if (lv.chase) s -= Math.abs(m.tc - kp.c) + Math.abs(m.tr - kp.r);
    }
    if (lv.guard) {
        // Never leave the King a clear run to a refuge, and close the lines he
        // would use to make one before he gets there.
        if (kingCanEscape(bd)) s -= 50000;
        s -= escapeThreats(bd) * 1200;
        s -= kingMobility(bd) * lv.hem;
    }
    return s;
}

function aiMove() {
    if (state !== 'playing' || turn !== 'attackers') return null;
    const lv = LEVELS[level] || LEVELS[DEFAULT_LEVEL];
    const moves = allMovesForSide(board, 'attackers');
    if (moves.length === 0) return null;

    // Stable scan, strict comparison → the same position always gives the same
    // move, which is what makes the AI itself unit-testable.
    const scored = moves.map(m => ({ m, s: scoreAttackerMove(m, lv) }));
    let bestScore = -Infinity;
    for (const e of scored) if (e.s > bestScore) bestScore = e.s;

    let best = null;
    if (lv.lookahead && bestScore < 100000) {
        // Search a reply only for the strongest candidates, so the 11×11 board
        // stays responsive. Ties keep their scan order.
        const order = scored
            .map((e, i) => ({ ...e, i }))
            .sort((a, b) => (b.s - a.s) || (a.i - b.i))
            .slice(0, LOOKAHEAD_WIDTH);
        let bestDeep = -Infinity;
        for (const e of order) {
            const bd = cloneBoard(board);
            applyMove(bd, e.m.fc, e.m.fr, e.m.tc, e.m.tr);
            const deep = e.s - defenderReplyValue(bd);
            if (deep > bestDeep) { bestDeep = deep; best = e.m; }
        }
    } else {
        for (const e of scored) {
            if (e.s === bestScore) { best = e.m; break; }
        }
    }
    move(best.fc, best.fr, best.tc, best.tr);
    return best;
}

// --- Fitting the board to the screen -----------------------------------------------
/**
 * Picks the largest whole-pixel cell for which SIZE × cell still fits the
 * window both ways, and resizes the canvas to match. Everything that is not the
 * board — body and container padding, the heading, HUD, status, pickers,
 * buttons, hints and the room the shared touch layer reserves — is measured,
 * not guessed.
 */
/**
 * The screen, in CSS pixels. Not `innerWidth`: when the page overflows, the
 * browser widens the layout viewport to suit, and a board measured against
 * that would keep chasing its own overflow.
 */
function screenSize() {
    const vv = window.visualViewport;
    if (vv && vv.width) return { w: vv.width * vv.scale, h: vv.height * vv.scale };
    return { w: window.innerWidth, h: window.innerHeight };
}

/**
 * Everything on the page except the board: body and container padding, the
 * heading, HUD, status, buttons, pickers and hints, plus the gaps between
 * them and whatever room the shared touch layer has reserved. Added up from
 * the real boxes rather than taken from the container's own height, which is
 * stretched to the window and would not shrink with its contents.
 */
function chromeHeight() {
    const bodyStyle = getComputedStyle(document.body);
    const contStyle = getComputedStyle(container);
    let h = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom)
        + px(contStyle.paddingTop) + px(contStyle.paddingBottom);
    const gap = px(contStyle.rowGap) || px(contStyle.gap);
    let boxes = 0;
    for (const el of container.children) {
        if (el !== wrapper) h += el.offsetHeight;   // a hidden line measures 0
        boxes++;
    }
    return h + gap * Math.max(0, boxes - 1);
}

/** The largest cell that leaves room for everything else on the page. */
function measureCell() {
    const screen = screenSize();
    const bodyStyle = getComputedStyle(document.body);
    const contStyle = getComputedStyle(container);
    const border = 4; // the wrapper's 2px frame on each side

    const availW = screen.w
        - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight)
        - px(contStyle.paddingLeft) - px(contStyle.paddingRight)
        - border - 2; // slack for rounding

    const availH = screen.h - chromeHeight() - border - 4;

    const fitted = Math.floor(Math.min(availW, availH) / SIZE);
    return Math.max(MIN_CELL, Math.min(MAX_CELL, fitted || MIN_CELL));
}

function applyCell(cell) {
    CELL = cell;
    const side = SIZE * cell;
    if (canvas.width !== side) canvas.width = side;
    if (canvas.height !== side) canvas.height = side;
    // The CSS size is the pixel size, so a click maps straight onto a cell.
    canvas.style.width = side + 'px';
    canvas.style.height = side + 'px';
}

function fitBoard() {
    // Decided before anything is measured: the hint takes up room of its own,
    // so toggling it after measuring would leave the board too tall.
    const screen = screenSize();
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    rotateHint.hidden = !(touch && SIZE >= 9 && screen.w > screen.h);

    applyCell(measureCell());
    // Resizing the board can re-wrap the lines around it; if that leaves less
    // room, take the smaller cell. Only ever shrinking keeps this from
    // oscillating.
    const again = measureCell();
    if (again < CELL) applyCell(again);
    render();
}

// --- Rendering -------------------------------------------------------------------------
function cellRect(c, r) {
    return { x: c * CELL, y: r * CELL };
}

function drawBoard() {
    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const { x, y } = cellRect(c, r);
            let fill = (c + r) % 2 === 0 ? CLR.light : CLR.dark;
            if (isThrone(c, r)) fill = CLR.throne;
            else if (isCorner(c, r)) fill = CLR.corner;
            ctx.fillStyle = fill;
            ctx.fillRect(x, y, CELL, CELL);
            ctx.strokeStyle = CLR.grid;
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
        }
    }
    const inset = Math.max(4, Math.round(CELL * 0.18));
    const line = Math.max(1.5, CELL * 0.03);
    // Corner refuge diamonds.
    for (const { c, r } of CORNERS) {
        const { x, y } = cellRect(c, r);
        ctx.strokeStyle = CLR.cornerMark;
        ctx.lineWidth = line;
        ctx.beginPath();
        ctx.moveTo(x + CELL / 2, y + inset);
        ctx.lineTo(x + CELL - inset, y + CELL / 2);
        ctx.lineTo(x + CELL / 2, y + CELL - inset);
        ctx.lineTo(x + inset, y + CELL / 2);
        ctx.closePath();
        ctx.stroke();
    }
    // Throne marker.
    const th = cellRect(THRONE.c, THRONE.r);
    const ti = Math.max(4, Math.round(CELL * 0.2));
    ctx.strokeStyle = CLR.cornerMark;
    ctx.lineWidth = line;
    ctx.strokeRect(th.x + ti, th.y + ti, CELL - ti * 2, CELL - ti * 2);
}

function drawHighlights() {
    if (selected) {
        const { x, y } = cellRect(selected.c, selected.r);
        const i = Math.max(2, Math.round(CELL * 0.05));
        ctx.strokeStyle = CLR.select;
        ctx.lineWidth = Math.max(2, CELL * 0.05);
        ctx.strokeRect(x + i, y + i, CELL - i * 2, CELL - i * 2);
    }
    for (const m of highlight) {
        const { x, y } = cellRect(m.c, m.r);
        ctx.fillStyle = CLR.moveDot;
        ctx.beginPath();
        ctx.arc(x + CELL / 2, y + CELL / 2, Math.max(3, CELL * 0.13), 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawPiece(c, r, piece) {
    const { x, y } = cellRect(c, r);
    const cx = x + CELL / 2, cy = y + CELL / 2, rad = CELL * 0.32;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    if (piece === ATTACKER) {
        ctx.fillStyle = CLR.attacker;
        ctx.strokeStyle = CLR.attackerEdge;
    } else if (piece === DEFENDER) {
        ctx.fillStyle = CLR.defender;
        ctx.strokeStyle = CLR.defenderEdge;
    } else {
        ctx.fillStyle = CLR.king;
        ctx.strokeStyle = CLR.kingEdge;
    }
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, CELL * 0.045);
    ctx.stroke();
    if (piece === KING) {
        // A small crown ring so the King reads at a glance.
        ctx.strokeStyle = CLR.kingEdge;
        ctx.lineWidth = Math.max(1.5, CELL * 0.03);
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBoard();
    drawHighlights();
    if (board) {
        for (let r = 0; r < SIZE; r++)
            for (let c = 0; c < SIZE; c++)
                if (board[r][c] !== EMPTY) drawPiece(c, r, board[r][c]);
    }
}

// --- Status / overlay --------------------------------------------------------------------
function syncStatus() {
    if (!started && state === 'playing' && !history.length) {
        statusEl.textContent = 'Attackers move first';
    } else if (state === 'defenders-win') {
        statusEl.innerHTML = '<strong>The King escapes — Defenders win!</strong>';
    } else if (state === 'attackers-win') {
        statusEl.innerHTML = '<strong>The King is taken — Attackers win!</strong>';
    } else if (turn === 'attackers') {
        statusEl.textContent = 'Attackers are thinking…';
    } else {
        statusEl.textContent = 'Your move — Defenders';
    }
    variantNameEl.textContent = VARIANTS[variant].label;
    levelNameEl.textContent = LEVELS[level].label;
    lostAttackersEl.textContent = String(lost.attackers);
    lostDefendersEl.textContent = String(lost.defenders);
    btnUndo.disabled = !canUndo();
}

function showOverlay(title, sub) {
    overlayTitle.textContent = title;
    overlaySub.textContent = sub;
    overlay.classList.add('visible');
}
function hideOverlay() {
    overlay.classList.remove('visible');
}

// --- Turn orchestration (UI) ------------------------------------------------------------
function refresh() {
    render();
    syncStatus();
    if (state === 'defenders-win') {
        showOverlay('Victory!', 'Your King reached a corner refuge. Play again?');
    } else if (state === 'attackers-win') {
        showOverlay('Defeat', 'The Attackers took your King. Try again?');
    }
}

function runAiTurn() {
    if (state !== 'playing' || turn !== 'attackers' || aiPending) return;
    aiPending = true;
    syncStatus();
    setTimeout(() => {
        aiMove();
        aiPending = false;
        refresh();
    }, 350);
}

function startGame() {
    started = true;
    restart();
}

/**
 * Starts the position over on the board in play. A game already under way
 * carries straight on — the Attackers open, as always — while one that has not
 * begun keeps its title overlay.
 */
function restart() {
    newGame();
    fitBoard();
    if (started) hideOverlay();
    refresh();
    if (started) runAiTurn(); // attackers move first
}

function doUndo() {
    if (!canUndo()) return;
    undo();
    hideOverlay();
    refresh();
}

// --- Board and level choice ----------------------------------------------------------------
function setVariant(key) {
    if (!VARIANTS[key]) return;
    variant = key;
    try {
        localStorage.setItem(VARIANT_KEY, key);
    } catch (err) {
        // A browser with storage switched off still plays; it just forgets.
    }
    if (variantSel.value !== key) variantSel.value = key;
    restart();
}

function setLevel(key) {
    if (!LEVELS[key]) return;
    level = key;
    try {
        localStorage.setItem(LEVEL_KEY, key);
    } catch (err) {
        // As above: storage is a convenience, never a requirement.
    }
    if (difficultySel.value !== key) difficultySel.value = key;
    restart();
}

function loadChoices() {
    let savedVariant = null, savedLevel = null;
    try {
        savedVariant = localStorage.getItem(VARIANT_KEY);
        savedLevel = localStorage.getItem(LEVEL_KEY);
    } catch (err) {
        savedVariant = savedLevel = null;
    }
    variant = VARIANTS[savedVariant] ? savedVariant : DEFAULT_VARIANT;
    level = LEVELS[savedLevel] ? savedLevel : DEFAULT_LEVEL;
    variantSel.value = variant;
    difficultySel.value = level;
}

// --- Input -----------------------------------------------------------------------------------
function onCanvasClick(e) {
    if (state !== 'playing' || turn !== 'defenders' || aiPending) return;
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left) / (rect.width / SIZE));
    const r = Math.floor((e.clientY - rect.top) / (rect.height / SIZE));
    if (!inBounds(c, r)) return;

    // Clicking a highlighted destination moves the selected piece.
    if (selected && highlight.some(m => m.c === c && m.r === r)) {
        move(selected.c, selected.r, c, r);
        selected = null;
        highlight = [];
        refresh();
        runAiTurn();
        return;
    }

    // Otherwise (re)select one of our own pieces.
    if (sideOf(board[r][c]) === 'defenders') {
        selected = { c, r };
        highlight = legalMovesFrom(c, r);
    } else {
        selected = null;
        highlight = [];
    }
    render();
    syncStatus();
}

canvas.addEventListener('click', onCanvasClick);
btnStart.addEventListener('click', startGame);
btnNew.addEventListener('click', startGame);
btnUndo.addEventListener('click', doUndo);
variantSel.addEventListener('change', () => setVariant(variantSel.value));
difficultySel.addEventListener('change', () => setLevel(difficultySel.value));

document.addEventListener('keydown', (e) => {
    if (e.target && /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const key = e.key.toLowerCase();
    if (key === 'n') { startGame(); e.preventDefault(); }
    else if (key === 'u') { doUndo(); e.preventDefault(); }
});

// Keep the board fitted to whatever room the page has.
window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', fitBoard);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);
// The shared touch layer reserves room for its bar by setting the body's
// padding; re-fit when it does (no resize event is fired for that).
new MutationObserver(() => fitBoard())
    .observe(document.body, { attributes: true, attributeFilter: ['style'] });
setTimeout(fitBoard, 150);
setTimeout(fitBoard, 450);

// --- Boot -------------------------------------------------------------------------------------
loadChoices();
newGame();
fitBoard();
syncStatus();
