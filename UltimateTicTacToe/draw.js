// Ultimate Tic-Tac-Toe: the board, drawn on a canvas `viewSize` CSS pixels square.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const COLOURS = {
    gap: '#55617e', board: '#1a2232', open: '#28406b', done: '#0e1420', grid: '#3b4965', gridOpen: '#5a78b0', hatch: '#2c374d',
    [X]: '#5aacff', [O]: '#ff7b7b', gold: '#f5c518',
};
const DRAW_MS = 180;   // a new mark growing to its size

let viewSize = 400;
let cursor = null;     // [b, c] once the arrow keys are used
let pointed = null;    // [b, c] under the mouse
let drawnAt = -Infinity; // when the last mark was made

const boardSize = () => viewSize / 3;
const edge = () => viewSize * 0.015;                     // from a board's side to its cells
const cellSize = () => (boardSize() - edge() * 2) / 3;

const boardCorner = (b) => ({ x: (b % 3) * boardSize(), y: Math.floor(b / 3) * boardSize() });
const boardCentre = (b) => ({ x: ((b % 3) + 0.5) * boardSize(), y: (Math.floor(b / 3) + 0.5) * boardSize() });

function cellCentre(b, c) {
    const { x, y } = boardCorner(b);
    return { x: x + edge() + ((c % 3) + 0.5) * cellSize(), y: y + edge() + (Math.floor(c / 3) + 0.5) * cellSize() };
}

/** The cell at a point, or null off the board. A board's rim belongs to the cell beside it. */
function cellAt(x, y) {
    if (x < 0 || y < 0 || x >= viewSize || y >= viewSize) return null;
    const col = Math.floor(x / boardSize()), row = Math.floor(y / boardSize());
    const within = (v) => Math.max(0, Math.min(2, Math.floor((v - edge()) / cellSize())));
    return [row * 3 + col, within(y - row * boardSize()) * 3 + within(x - col * boardSize())];
}

/** The boards O (or the other player) could play in after a move at the cell being pointed at. */
function sendsTo() {
    const at = cursor || pointed;
    if (!at || !yourTurn() || !canPlay(game.pos, ...at)) return [];
    const next = copyPosition(game.pos);
    playMove(next, cellIndex(...at));
    if (outcome(next)) return [];
    return next.active === ANY ? PLACES.map((_, b) => b).filter((b) => next.boards[b] === EMPTY) : [next.active];
}

/** Draws the last mark growing, or, with false, everything at rest. */
function animate(moving = true) {
    drawnAt = moving && !calm.matches ? performance.now() : -Infinity;
    if (moving && !calm.matches) requestAnimationFrame(grow);
}

function grow(now) {
    draw(now);
    if (now < drawnAt + DRAW_MS) requestAnimationFrame(grow);
}

// ---------------------------------------------------------------------------

function strokeLine(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

function drawMark({ x, y }, r, side) {
    ctx.strokeStyle = COLOURS[side];
    ctx.lineWidth = Math.max(1.5, r * 0.26);
    ctx.lineCap = 'round';
    if (side === X) {
        strokeLine(x - r, y - r, x + r, y + r);
        strokeLine(x + r, y - r, x - r, y + r);
    } else {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function outline(centre, size, colour, width, dash = []) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.strokeRect(centre.x - size / 2, centre.y - size / 2, size, size);
    ctx.setLineDash([]);
}

/** Stripes over a board that is out of the game: closed from the start, or drawn. */
function hatch({ x, y }, size) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();
    ctx.strokeStyle = COLOURS.hatch;
    ctx.lineWidth = size * 0.03;
    for (let k = -size; k < size; k += size / 7) strokeLine(x + k, y + size, x + k + size, y);
    ctx.restore();
}

function drawBoard(b, now) {
    const { x, y } = boardCorner(b), size = boardSize(), s = cellSize(), e = edge();
    const status = game.pos.boards[b];
    const open = yourTurn() && !status && (game.pos.active === ANY || game.pos.active === b);
    const rim = Math.max(1, viewSize * 0.005);
    ctx.fillStyle = status ? COLOURS.done : open ? COLOURS.open : COLOURS.board;
    ctx.fillRect(x + rim, y + rim, size - rim * 2, size - rim * 2);
    if (status === DRAW) hatch({ x: x + rim, y: y + rim }, size - rim * 2);

    ctx.globalAlpha = status ? 0.3 : 1;
    ctx.strokeStyle = open ? COLOURS.gridOpen : COLOURS.grid;
    ctx.lineWidth = Math.max(1, viewSize / 400);
    ctx.lineCap = 'butt';
    for (const k of [1, 2]) {
        strokeLine(x + e + k * s, y + e, x + e + k * s, y + size - e);
        strokeLine(x + e, y + e + k * s, x + size - e, y + e + k * s);
    }
    for (let c = 0; c < 9; c++) {
        const i = cellIndex(b, c);
        const side = game.pos.cells[i];
        if (!side) continue;
        const grown = i === game.last ? Math.min(1, Math.max(0.1, (now - drawnAt) / DRAW_MS)) : 1;
        drawMark(cellCentre(b, c), s * 0.27 * grown, side);
    }
    ctx.globalAlpha = 1;

    if (status === X || status === O) drawMark(boardCentre(b), size * 0.29, status);
    if (open) outline(boardCentre(b), size - rim * 3, COLOURS.gold, rim);
}

function draw(now = performance.now()) {
    const scale = canvas.width / viewSize, s = cellSize();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = COLOURS.gap;
    ctx.fillRect(0, 0, viewSize, viewSize);
    for (let b = 0; b < 9; b++) drawBoard(b, now);

    if (game.last >= 0) outline(cellCentre(...cellPlace(game.last)), s * 0.86, '#e8ecf4', s * 0.04);

    const line = winningLine(game.pos);
    if (line) {
        const from = boardCentre(line[0]), to = boardCentre(line[2]);
        ctx.strokeStyle = COLOURS.gold;
        ctx.lineWidth = viewSize * 0.016;
        ctx.lineCap = 'round';
        strokeLine(from.x, from.y, to.x, to.y);
    }
    if (!yourTurn()) return;

    const next = other(game.pos.turn);
    for (const b of sendsTo()) {
        outline(boardCentre(b), boardSize() * 0.92, COLOURS[next], viewSize * 0.006, [viewSize * 0.02, viewSize * 0.014]);
    }
    if (game.hint) outline(cellCentre(...game.hint), s * 0.72, COLOURS.gold, s * 0.1);
    if (cursor) outline(cellCentre(...cursor), s * 0.9, '#ffffff', s * 0.07);
    else if (pointed && canPlay(game.pos, ...pointed)) {
        ctx.globalAlpha = 0.35;
        drawMark(cellCentre(...pointed), s * 0.27, game.pos.turn);
        ctx.globalAlpha = 1;
    }
}
