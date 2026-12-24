// =========================================================================
// Chinese Checkers (Sternhalma)
//
// Two players on the classic six-pointed star of 121 holes: the player's ten
// green pegs start in the south point and race to the north point, the
// computer's ten amber pegs come the other way. Pegs are never captured; the
// game is won by filling the point opposite your own.
//
// One plain script with globals, like the other games in this collection, so
// the Playwright suite can reach the board model and the rules directly.
// =========================================================================

// ------------------------------------------------------------- the board
// Holes per row, top to bottom: the north point, the central hexagon with the
// four side points growing out of it, then the south point. 121 in all.
const ROW_COUNTS = [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1];

// The lattice is sized by fitBoard() to whatever screen the game is on, so
// STEP and everything derived from it are recomputed rather than fixed. The
// ratios below are the proportions the board was drawn with at STEP = 40.
const MAX_STEP = 40;                   // never bigger than the original board
const MIN_STEP = 14;                   // below this the holes stop being holes
const PEG_RATIO = 0.375;               // peg radius  ÷ STEP  (15 / 40)
const HOLE_RATIO = 0.225;              // hole radius ÷ STEP  ( 9 / 40)
const MARGIN = 6;                      // outermost peg to the canvas edge

// The star is 12 STEP across (u from -12 to 12, at STEP/2 per unit of u) and
// 16 rows tall, plus a peg's radius and the margin at each edge.
const W_UNITS = 12 + 2 * PEG_RATIO;
const H_UNITS = 16 * Math.sqrt(3) / 2 + 2 * PEG_RATIO;

let STEP = MAX_STEP;                   // distance between neighbouring holes
let ROW_H = STEP * Math.sqrt(3) / 2;   // row pitch of an equilateral lattice
let HOLE_R = Math.round(STEP * HOLE_RATIO);  // empty hole
let PEG_R = Math.round(STEP * PEG_RATIO);    // a peg sitting in one

// The six lattice directions as [dr, du]. Opposite directions are paired, so
// direction `d` and direction `d ^ 1` always point against each other.
const DIRS = [
    [0, 2], [0, -2],     // right, left
    [-1, 1], [1, -1],    // up-right, down-left
    [-1, -1], [1, 1],    // up-left, down-right
];

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
let CX = canvas.width / 2;
let CY = canvas.height / 2;

// Which point of the star a hole belongs to ('hex' for the middle).
function zoneOf(r, u) {
    const n = ROW_COUNTS[r];
    if (r <= 3) return 'north';
    if (r >= 13) return 'south';
    if (r >= 4 && r <= 7) {
        const k = 8 - r;                 // 4 holes wide at row 4, 1 at row 7
        if (u <= -(n - 1) + 2 * (k - 1)) return 'nw';
        if (u >= (n - 1) - 2 * (k - 1)) return 'ne';
    }
    if (r >= 9 && r <= 12) {
        const k = r - 8;
        if (u <= -(n - 1) + 2 * (k - 1)) return 'sw';
        if (u >= (n - 1) - 2 * (k - 1)) return 'se';
    }
    return 'hex';
}

const HOLES = [];
const INDEX = new Map();               // "r,u" -> hole id

ROW_COUNTS.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
        const u = -(n - 1) + 2 * i;
        const id = HOLES.length;
        HOLES.push({ id, r, u, x: 0, y: 0, zone: zoneOf(r, u) });
        INDEX.set(`${r},${u}`, id);
    }
});

function holeAt(r, u) {
    const id = INDEX.get(`${r},${u}`);
    return id === undefined ? -1 : id;
}

const holeCentre = (id) => ({ x: HOLES[id].x, y: HOLES[id].y });

// NEIGHBOURS[id][d] / JUMPS[id][d]: one and two holes away in direction d, or -1.
const NEIGHBOURS = HOLES.map((h) => DIRS.map(([dr, du]) => holeAt(h.r + dr, h.u + du)));
const JUMPS = HOLES.map((h) => DIRS.map(([dr, du]) => holeAt(h.r + 2 * dr, h.u + 2 * du)));

const ZONES = {};
for (const h of HOLES) (ZONES[h.zone] = ZONES[h.zone] || []).push(h.id);
const zoneHoles = (zone) => ZONES[zone].slice();

// --------------------------------------------------------- board geometry
// Everything on screen comes out of STEP: the row pitch, the peg and hole
// radii, the canvas size and every hole's centre. Holes keep their id, row and
// half-column, so the rules and the saved position do not know or care that
// the board has been resized.
function layoutHoles() {
    ROW_H = STEP * Math.sqrt(3) / 2;
    PEG_R = Math.round(STEP * PEG_RATIO);
    HOLE_R = Math.max(2, Math.round(STEP * HOLE_RATIO));

    const w = Math.ceil(12 * STEP + 2 * (PEG_R + MARGIN));
    const h = Math.ceil(16 * ROW_H + 2 * (PEG_R + MARGIN));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    // The CSS size is the pixel size, so a click or a tap lands on the hole it
    // looks like without any scaling in between.
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    CX = w / 2;
    CY = h / 2;
    for (const hole of HOLES) {
        hole.x = CX + hole.u * STEP / 2;
        hole.y = CY + (hole.r - 8) * ROW_H;
    }
}

layoutHoles();

const HOME = { player: 'south', cpu: 'north' };    // where each side starts
const TARGET = { player: 'north', cpu: 'south' };  // and where it is heading
const PEGS_PER_SIDE = 10;

// The outline of the star: the six tips and the six inner corners, in order.
const OUTLINE = [[0, 0], [4, 4], [4, 12], [8, 8], [12, 12], [12, 4],
                 [16, 0], [12, -4], [12, -12], [8, -8], [4, -12], [4, -4]]
    .map(([r, u]) => HOLES[holeAt(r, u)]);

// ------------------------------------------------------------------ state
let board = new Array(HOLES.length).fill(null);  // null | 'player' | 'cpu'
let turn = 'player';
let selected = null;        // hole id of the peg in hand
let chain = [];             // holes visited this turn: [start, ...landings]
let winner = null;
let moves = 0;              // completed player turns
let history = [];           // positions before each of the player's turns
let difficulty = 'gentle';  // a key of LEVELS
let cursor = holeAt(16, 0); // keyboard cursor
let keyboardActive = false; // the cursor ring only shows once keys are used
let cpuTimer = null;
let cpuDelayMs = 400;       // thinking pause, so a move can be followed by eye

// Three levels of computer play over one set of heuristics. `slack` is how far
// below the best move the computer will still pick at random, so Gentle wanders
// and Steady does not; `reply` is the share of the player's best answer it
// subtracts, so only Keen looks at what a move gives away.
const LEVELS = {
    gentle: { label: 'Gentle', slack: 2.5, reply: 0 },
    steady: { label: 'Steady', slack: 0.6, reply: 0 },
    keen: { label: 'Keen', slack: 0, reply: 0.5 },
};
const LEVEL_KEY = 'chinese-checkers-level';

// Tie-breaking randomness, seeded so a test can replay a game exactly.
let rngSeed = (Date.now() ^ 0x5f3759df) & 0x7fffffff;
let rngState = rngSeed;
function rng() {
    rngState = (rngState * 1103515245 + 12345) & 0x7fffffff;
    return rngState / 0x7fffffff;
}

// ------------------------------------------------------------------ rules
const other = (side) => (side === 'player' ? 'cpu' : 'player');

function pegsIn(zone, side) {
    return ZONES[zone].reduce((n, id) => n + (board[id] === side ? 1 : 0), 0);
}

const zoneFull = (zone) => ZONES[zone].every((id) => board[id] !== null);

// All the holes the peg on `id` may move to right now. Mid-chain that is jumps
// only, and never a hole the chain has already touched.
function legalDestinations(id) {
    if (winner || id < 0 || id >= HOLES.length || board[id] === null) return [];
    const midChain = chain.length > 1 && selected === id;
    const out = [];
    if (!midChain) {
        for (const n of NEIGHBOURS[id]) if (n >= 0 && board[n] === null) out.push(n);
    }
    for (const j of jumpTargets(id, midChain ? chain : [])) out.push(j);
    return out;
}

// Holes reachable by a single jump from `id`, skipping anything in `visited`.
function jumpTargets(id, visited = []) {
    const out = [];
    for (let d = 0; d < DIRS.length; d++) {
        const mid = NEIGHBOURS[id][d];
        const land = JUMPS[id][d];
        if (mid < 0 || land < 0) continue;
        if (board[mid] === null || board[land] !== null) continue;
        if (visited.includes(land)) continue;
        out.push(land);
    }
    return out;
}

const isJumpMove = (from, to) => JUMPS[from].includes(to);

function whoWins() {
    for (const side of ['player', 'cpu']) {
        const home = pegsIn(TARGET[side], side);
        // All ten home, or as many as can fit because the other side is squatting.
        if (home === PEGS_PER_SIDE) return side;
        if (home >= PEGS_PER_SIDE - 1 && zoneFull(TARGET[side])) return side;
    }
    return null;
}

// ------------------------------------------------------------ making moves
function snapshotState() {
    return { board: board.slice(), moves, rngState };
}

function restoreState(s) {
    board = s.board.slice();
    moves = s.moves;
    rngState = s.rngState;
}

function select(id) {
    selected = id;
    chain = [id];
    cursor = id;
    setStatus('Click a ringed hole to move there.');
    draw();
}

function deselect() {
    selected = null;
    chain = [];
    setStatus(statusForTurn());
    draw();
}

// Move the peg in hand to `to`. Returns true when the whole turn is over.
function movePeg(from, to) {
    const side = board[from];
    if (side === null) return false;
    if (chain.length === 0) chain = [from];
    if (chain.length === 1 && side === 'player') history.push(snapshotState());

    const jumped = isJumpMove(from, to);
    board[to] = side;
    board[from] = null;
    chain.push(to);
    selected = to;
    cursor = to;

    // A chain may carry on only after a jump, and only if another jump exists.
    if (jumped && jumpTargets(to, chain).length > 0) {
        if (side === 'player') setStatus('Jump again, or press Esc to stop here.');
        draw();
        return false;
    }
    finishTurn(side);
    return true;
}

function finishTurn(side) {
    if (side === 'player') moves += 1;
    selected = null;
    chain = [];
    winner = whoWins();
    updateHud();
    if (winner) {
        showOverlay();
        setStatus(winner === 'player' ? 'You filled the far point — you win!' : 'The computer got home first.');
        draw();
        return;
    }
    turn = other(side);
    setStatus(statusForTurn());
    draw();
    if (turn === 'cpu') scheduleCpu();
}

// End the turn where the peg stands, part-way through a chain of jumps.
function stopChain() {
    if (chain.length > 1) finishTurn(board[selected]);
    else deselect();
}

// ------------------------------------------------------- the computer player
// Every move the side can make, as { from, to, path }.
function allMoves(side) {
    const out = [];
    for (const h of HOLES) {
        if (board[h.id] !== side) continue;
        for (const n of NEIGHBOURS[h.id]) {
            if (n >= 0 && board[n] === null) out.push({ from: h.id, to: n, path: [h.id, n] });
        }
        // Jump chains: walk the jump graph with the peg lifted off its hole.
        board[h.id] = null;
        const seen = new Set([h.id]);
        const queue = [[h.id]];
        while (queue.length) {
            const path = queue.shift();
            const here = path[path.length - 1];
            for (const land of jumpTargets(here, path)) {
                if (seen.has(land)) continue;
                seen.add(land);
                const next = [...path, land];
                out.push({ from: h.id, to: land, path: next });
                queue.push(next);
            }
        }
        board[h.id] = side;
    }
    return out;
}

// How well `side` stands: forward progress first, then hugging the open middle
// of the board, then settling into the deep holes of the target point.
function scorePosition(side) {
    const target = TARGET[side];
    let score = 0;
    for (const h of HOLES) {
        if (board[h.id] !== side) continue;
        const forward = side === 'cpu' ? h.r : 16 - h.r;
        score += forward * 10;
        score -= Math.abs(h.u) * 0.6;
        if (h.zone === target) score += 25 + forward;
        else if (h.zone === HOME[side]) score -= 8;   // don't dawdle at home
    }
    return score;
}

function withMove(move, fn) {
    const side = board[move.from];
    board[move.from] = null;
    board[move.to] = side;
    const result = fn();
    board[move.to] = null;
    board[move.from] = side;
    return result;
}

function chooseMove(side) {
    const moveList = allMoves(side);
    if (!moveList.length) return null;
    const level = LEVELS[difficulty] || LEVELS.gentle;

    const base = scorePosition(side);
    const scored = moveList.map((move) => ({
        move,
        value: withMove(move, () => scorePosition(side)) - base + rng() * 0.4,
    }));
    scored.sort((a, b) => b.value - a.value);

    if (!level.reply) {
        // Gentle and Steady play by the one-ply score alone. Gentle's wide
        // slack lets it wander; Steady's narrow one keeps it on the best move
        // unless two are all but equal.
        if (level.slack <= 0) return scored[0].move;
        const cut = scored[0].value - level.slack;
        const good = scored.filter((s) => s.value >= cut);
        return good[Math.floor(rng() * good.length)].move;
    }

    // Keen: of the strongest candidates, prefer the one that leaves the other
    // side the least to work with.
    const foe = other(side);
    let best = scored[0];
    let bestValue = -Infinity;
    for (const candidate of scored.slice(0, 8)) {
        const reply = withMove(candidate.move, () => {
            const foeBase = scorePosition(foe);
            return allMoves(foe).reduce(
                (max, m) => Math.max(max, withMove(m, () => scorePosition(foe)) - foeBase),
                0
            );
        });
        const value = candidate.value - reply * level.reply;
        if (value > bestValue) {
            bestValue = value;
            best = candidate;
        }
    }
    return best.move;
}

function scheduleCpu() {
    clearTimeout(cpuTimer);
    cpuTimer = setTimeout(playCpuTurn, cpuDelayMs);
}

function playCpuTurn() {
    cpuTimer = null;
    if (winner || turn !== 'cpu') return;
    const move = chooseMove('cpu');
    if (!move) {               // cannot happen on a 121-hole board, but be safe
        finishTurn('cpu');
        return;
    }
    // Replay the chosen path so the board passes through every landing hole.
    chain = [move.from];
    selected = move.from;
    for (let i = 1; i < move.path.length; i++) {
        const from = move.path[i - 1];
        const to = move.path[i];
        board[to] = 'cpu';
        board[from] = null;
        chain.push(to);
        selected = to;
    }
    const hops = move.path.length - 1;
    finishTurn('cpu');
    if (!winner) {
        setStatus(hops > 1
            ? `The computer rode a chain of ${hops} jumps — your move.`
            : 'The computer moved — your move.');
    }
}

// ------------------------------------------------------------------ drawing
function outlinePath() {
    ctx.beginPath();
    OUTLINE.forEach((h, i) => {
        const dx = h.x - CX;
        const dy = h.y - CY;
        const len = Math.hypot(dx, dy) || 1;
        const grow = PEG_R + 4;
        const x = h.x + (dx / len) * grow;
        const y = h.y + (dy / len) * grow;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
}

const ZONE_TINT = {
    north: 'rgba(214, 158, 74, 0.14)',
    south: 'rgba(96, 196, 136, 0.14)',
};

// The triangle of a home point, as a path grown a little past its holes so the
// pegs sitting in them stay inside the tint.
const ZONE_CORNERS = {
    north: [[0, 0], [3, -3], [3, 3]],
    south: [[16, 0], [13, -3], [13, 3]],
};

function zoneTrianglePath(zone) {
    const pts = ZONE_CORNERS[zone].map(([r, u]) => HOLES[holeAt(r, u)]);
    const mx = pts.reduce((s, h) => s + h.x, 0) / 3;
    const my = pts.reduce((s, h) => s + h.y, 0) / 3;
    ctx.beginPath();
    pts.forEach((h, i) => {
        const len = Math.hypot(h.x - mx, h.y - my) || 1;
        const x = h.x + ((h.x - mx) / len) * (PEG_R + Math.round(STEP * 0.15));
        const y = h.y + ((h.y - my) / len) * (PEG_R + Math.round(STEP * 0.15));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
}

function drawPeg(h, side, lifted) {
    const colours = side === 'player'
        ? { light: '#9fe8bd', mid: '#4cbb83', dark: '#237a52' }
        : { light: '#f6d79a', mid: '#dca245', dark: '#9a6a1c' };
    const off = PEG_R * 0.3;
    const grad = ctx.createRadialGradient(h.x - off, h.y - off * 1.2, Math.max(1, PEG_R * 0.13), h.x, h.y, PEG_R);
    grad.addColorStop(0, colours.light);
    grad.addColorStop(0.6, colours.mid);
    grad.addColorStop(1, colours.dark);

    ctx.beginPath();
    ctx.arc(h.x, h.y + Math.max(1, Math.round(PEG_R * 0.13)), PEG_R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(h.x, h.y, PEG_R, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = lifted ? Math.max(2, PEG_R * 0.2) : 1.5;
    ctx.strokeStyle = lifted ? '#ffffff' : 'rgba(10, 16, 24, 0.55)';
    ctx.stroke();
}

function draw() {
    updateStopButton();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // the board plate
    outlinePath();
    ctx.fillStyle = '#20293a';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#38465f';
    ctx.stroke();

    // the two home points, tinted
    for (const zone of ['north', 'south']) {
        zoneTrianglePath(zone);
        ctx.fillStyle = ZONE_TINT[zone];
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = zone === 'north' ? 'rgba(214, 158, 74, 0.4)' : 'rgba(96, 196, 136, 0.4)';
        ctx.stroke();
    }

    // the lattice: every line a peg can travel along. Three of the six
    // directions is enough, since the other three draw the same lines.
    ctx.beginPath();
    for (const h of HOLES) {
        for (const d of [0, 2, 5]) {
            const n = NEIGHBOURS[h.id][d];
            if (n < 0) continue;
            ctx.moveTo(h.x, h.y);
            ctx.lineTo(HOLES[n].x, HOLES[n].y);
        }
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(120, 145, 180, 0.18)';
    ctx.stroke();

    // every hole
    for (const h of HOLES) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, HOLE_R, 0, Math.PI * 2);
        ctx.fillStyle = '#161d29';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(120, 140, 170, 0.35)';
        ctx.stroke();
    }

    // the path a chain of jumps has taken this turn
    if (chain.length > 1) {
        ctx.beginPath();
        chain.forEach((id, i) => {
            const h = HOLES[id];
            if (i === 0) ctx.moveTo(h.x, h.y);
            else ctx.lineTo(h.x, h.y);
        });
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // the pegs
    for (const h of HOLES) {
        if (board[h.id]) drawPeg(h, board[h.id], h.id === selected);
    }

    // where the peg in hand may go
    if (selected !== null && !winner) {
        for (const id of legalDestinations(selected)) {
            const h = HOLES[id];
            ctx.beginPath();
            ctx.arc(h.x, h.y, Math.max(3, PEG_R - 2), 0, Math.PI * 2);
            ctx.lineWidth = Math.max(2, PEG_R * 0.17);
            ctx.strokeStyle = 'rgba(145, 226, 180, 0.9)';
            ctx.stroke();
        }
    }

    // the keyboard cursor
    if (keyboardActive && !winner) {
        const h = HOLES[cursor];
        ctx.beginPath();
        ctx.arc(h.x, h.y, PEG_R + 4, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

// --------------------------------------------------------------- the chrome
const statusEl = document.getElementById('status');
const overlayEl = document.getElementById('overlay');
const containerEl = document.getElementById('container');
const wrapperEl = document.getElementById('canvas-wrapper');
const controlsEl = document.getElementById('controls');
const rotateHintEl = document.getElementById('rotate-hint');
const levelSel = document.getElementById('difficulty');
const btnStop = document.getElementById('btn-stop');

const px = (value) => {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : 0;
};

/**
 * Picks the largest whole-pixel lattice the window can hold both ways and
 * lays the star out at that size.
 *
 * Everything that is not the board — the page padding, the heading, the
 * tagline, the HUD, the status line, the buttons and the rotate hint — is
 * measured rather than guessed, so the star stays right whatever the shared
 * touch layer hides or rewrites. The rules panel below is deliberately left
 * out: it is there to be scrolled to, not to squeeze the board.
 */
function fitBoard() {
    const touch = !!(window.TouchControls && window.TouchControls.enabled);
    // Decided before anything is measured: the hint is a row of its own, so
    // showing it after measuring would leave the star a row too tall.
    rotateHintEl.hidden = !(touch && window.innerWidth > window.innerHeight);

    const bodyStyle = getComputedStyle(document.body);
    const border = 2;  // the canvas's own 1px frame on each side

    const availW = Math.max(120, (wrapperEl.clientWidth || containerEl.clientWidth) - border - 2);

    // The top of the board, which depends only on the rows above it — the
    // rotate hint among them, which is why it is shown or hidden first.
    const docTop = document.documentElement.getBoundingClientRect().top;
    const aboveH = wrapperEl.getBoundingClientRect().top - docTop;
    const belowH = controlsEl.offsetHeight + px(getComputedStyle(controlsEl).marginTop)
        + px(bodyStyle.paddingBottom);
    const availH = Math.max(120, window.innerHeight - aboveH - belowH - border - 6);

    const fitted = Math.floor(Math.min(
        (availW - 2 * MARGIN) / W_UNITS,
        (availH - 2 * MARGIN) / H_UNITS));
    STEP = Math.max(MIN_STEP, Math.min(MAX_STEP, fitted || MIN_STEP));

    layoutHoles();
    draw();
}

// The star is measured against the window, so it is laid out again whenever
// the window changes shape — including the slow ones a phone does on rotation
// and when the browser's own chrome slides in or out.
window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
window.addEventListener('load', fitBoard);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);

function statusForTurn() {
    if (winner) return winner === 'player' ? 'You win!' : 'The computer wins.';
    return turn === 'player' ? 'Your move — pick a green peg.' : 'The computer is thinking…';
}

function setStatus(text) {
    statusEl.textContent = text;
}

// "Stop here" only means anything part-way through a chain of jumps, so it is
// shown exactly then. Without it a chain could only be ended with Esc or by
// tapping the peg again, neither of which a phone makes obvious.
function updateStopButton() {
    btnStop.hidden = !(chain.length > 1 && selected !== null && !winner && turn === 'player');
}

function updateHud() {
    document.getElementById('home-player').textContent = `${pegsIn('north', 'player')} / 10`;
    document.getElementById('home-cpu').textContent = `${pegsIn('south', 'cpu')} / 10`;
    document.getElementById('moves').textContent = String(moves);
}

function showOverlay() {
    document.getElementById('overlay-title').textContent =
        winner === 'player' ? 'You win!' : 'The computer wins';
    document.getElementById('overlay-sub').textContent =
        winner === 'player'
            ? `All ten pegs home in ${moves} moves.`
            : 'Its amber pegs filled your point first — try again?';
    overlayEl.classList.add('show');
}

function hideOverlay() {
    overlayEl.classList.remove('show');
}

// ------------------------------------------------------------------- setup
function newGame() {
    clearTimeout(cpuTimer);
    cpuTimer = null;
    rngState = rngSeed;
    rngSeed = (rngSeed * 1103515245 + 12345) & 0x7fffffff;  // the next game differs
    board = new Array(HOLES.length).fill(null);
    for (const id of ZONES.south) board[id] = 'player';
    for (const id of ZONES.north) board[id] = 'cpu';
    turn = 'player';
    selected = null;
    chain = [];
    history = [];
    winner = null;
    moves = 0;
    cursor = holeAt(16, 0);
    hideOverlay();
    updateHud();
    setStatus(statusForTurn());
    draw();
}

// Put an exact position on the board. Used by the tests to reach late-game
// positions without playing a hundred moves first.
function setupPosition({ player = [], cpu = [], turn: whose = 'player' } = {}) {
    clearTimeout(cpuTimer);
    cpuTimer = null;
    board = new Array(HOLES.length).fill(null);
    for (const id of player) board[id] = 'player';
    for (const id of cpu) board[id] = 'cpu';
    turn = whose;
    selected = null;
    chain = [];
    history = [];
    winner = null;
    moves = 0;
    hideOverlay();
    updateHud();
    setStatus(statusForTurn());
    draw();
    if (turn === 'cpu') scheduleCpu();
}

function undo() {
    if (!history.length) return;
    clearTimeout(cpuTimer);
    cpuTimer = null;
    restoreState(history.pop());
    turn = 'player';
    selected = null;
    chain = [];
    winner = null;
    hideOverlay();
    updateHud();
    setStatus(statusForTurn());
    draw();
}

// Changing the level only changes how the computer picks its next move, so the
// position, the move count and whose turn it is are all left exactly as they
// are — a level can be changed in the middle of a game.
function setLevel(name) {
    difficulty = LEVELS[name] ? name : 'gentle';
    if (levelSel) levelSel.value = difficulty;
    try {
        localStorage.setItem(LEVEL_KEY, difficulty);
    } catch (err) {
        /* storage turned off (private browsing, file:// in some browsers) */
    }
}

function cycleLevel() {
    const names = Object.keys(LEVELS);
    setLevel(names[(names.indexOf(difficulty) + 1) % names.length]);
}

function loadLevel() {
    let saved = null;
    try {
        saved = localStorage.getItem(LEVEL_KEY);
    } catch (err) {
        saved = null;
    }
    setLevel(saved || 'gentle');
}

// ------------------------------------------------------------------- input
function holeAtPoint(x, y) {
    let best = -1;
    // Half a lattice cell: every point of the board belongs to its nearest
    // hole, which is what gives a fingertip a target the size of a hole's own
    // patch rather than the size of the peg drawn in it.
    let bestDist = Math.max(PEG_R + 6, STEP * 0.5);
    for (const h of HOLES) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < bestDist) {
            bestDist = d;
            best = h.id;
        }
    }
    return best;
}

function activate(id) {
    if (winner || turn !== 'player' || id < 0) return;
    if (selected !== null) {
        if (id === selected) {
            stopChain();
            return;
        }
        if (legalDestinations(selected).includes(id)) {
            movePeg(selected, id);
            return;
        }
        if (chain.length <= 1 && board[id] === 'player') select(id);
        return;
    }
    if (board[id] === 'player') select(id);
}

canvas.addEventListener('click', (event) => {
    keyboardActive = false;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    activate(holeAtPoint((event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY));
});

function setCursor(id) {
    if (id < 0) return;
    cursor = id;
    keyboardActive = true;
    draw();
}

// The neighbouring hole whose direction best matches the arrow key, so the
// cursor always walks the lattice one hole at a time.
function moveCursor(dx, dy) {
    const from = HOLES[cursor];
    let best = -1;
    let bestAlong = 0.01;
    for (const n of NEIGHBOURS[cursor]) {
        if (n < 0) continue;
        const along = ((HOLES[n].x - from.x) * dx + (HOLES[n].y - from.y) * dy) / STEP;
        if (along < bestAlong - 0.001) continue;
        if (along > bestAlong + 0.001 || best < 0 || HOLES[n].u < HOLES[best].u) {
            bestAlong = Math.max(bestAlong, along);
            best = n;
        }
    }
    keyboardActive = true;
    if (best >= 0) setCursor(best);
    else draw();
}

const ARROWS = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
};

document.addEventListener('keydown', (event) => {
    const key = event.key;
    // Let a focused button keep its own Space / Enter.
    if ((key === ' ' || key === 'Enter') && event.target && event.target.tagName === 'BUTTON') return;
    if (ARROWS[key]) {
        event.preventDefault();
        moveCursor(...ARROWS[key]);
        return;
    }
    if (key === ' ' || key === 'Enter') {
        event.preventDefault();
        keyboardActive = true;
        activate(cursor);
        draw();
        return;
    }
    if (key === 'Escape') {
        if (selected !== null) stopChain();
        return;
    }
    const lower = key.toLowerCase();
    if (lower === 'n') newGame();
    else if (lower === 'u') undo();
    else if (lower === 'd') cycleLevel();
});

document.getElementById('btn-new').addEventListener('click', newGame);
document.getElementById('btn-undo').addEventListener('click', undo);
btnStop.addEventListener('click', () => {
    if (selected !== null) stopChain();
});
levelSel.addEventListener('change', () => setLevel(levelSel.value));
document.getElementById('btn-again').addEventListener('click', newGame);

loadLevel();
newGame();
fitBoard();
