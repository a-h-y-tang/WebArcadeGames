// Gomoku: the board, drawn on a canvas `viewSize` CSS pixels square.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const DROP_MS = 160;
const STARS = { 11: [2, 5, 8], 13: [3, 6, 9], 15: [3, 7, 11] }; // the dots, by board size

let viewSize = 400;
let marked = -1;       // the point the arrow keys or a finger have picked out
let hover = -1;        // the point under the mouse
let landing = null;    // { at, start }: the stone being put down

/** The distance between two lines. Half of it is left around the edge. */
const gap = () => viewSize / game.table.size;

function pointAt(i) {
    const { size } = game.table;
    return [(i % size + 0.5) * gap(), (Math.floor(i / size) + 0.5) * gap()];
}

/** The board point nearest to a place on the canvas, or -1 off the board. */
function pointNear(x, y) {
    const { size } = game.table;
    const [c, r] = [Math.floor(x / gap()), Math.floor(y / gap())];
    return c >= 0 && c < size && r >= 0 && r < size ? r * size + c : -1;
}

function unmark() {
    marked = -1;
    hover = -1;
    landing = null;
}

/** Shows a stone being put down. */
function drop(i) {
    if (calm.matches) return;
    landing = { at: i, start: performance.now() };
    requestAnimationFrame(land);
}

function land(now) {
    if (!landing) return;
    if (now - landing.start >= DROP_MS) landing = null;
    draw(now);
    if (landing) requestAnimationFrame(land);
}

// ---------------------------------------------------------------------------

function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function ring(x, y, r, colour, width) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
}

/** Lines from [x1, y1] to [x2, y2], in one go. */
function lines(list, colour, width) {
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of list) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
}

function drawWood(s) {
    const wood = ctx.createLinearGradient(0, 0, viewSize, viewSize);
    wood.addColorStop(0, '#e3b155');
    wood.addColorStop(1, '#cf9437');
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, viewSize, viewSize);

    const [from, to] = [s / 2, viewSize - s / 2];
    const grid = Array.from({ length: game.table.size }, (_, k) => (k + 0.5) * s)
        .flatMap((p) => [[from, p, to, p], [p, from, p, to]]);
    lines(grid, '#4a3410', Math.max(1, s * 0.03));
    const stars = STARS[game.table.size];
    for (const r of stars) for (const c of stars) circle((c + 0.5) * s, (r + 0.5) * s, s * 0.1, '#3a2a0c');
}

function drawStone(x, y, r, side) {
    const [edge, low, high] = side === BLACK ? ['#000000', '#161b22', '#4a5563'] : ['#8b95a3', '#e3e7ef', '#ffffff'];
    circle(x + r * 0.08, y + r * 0.14, r, 'rgba(50, 30, 5, 0.4)');
    circle(x, y, r, edge);
    const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    shine.addColorStop(0, high);
    shine.addColorStop(1, low);
    circle(x, y, r * 0.93, shine);
}

/** A ring that shows up on the wood and on stones of either colour. */
function halo(i, r, colour) {
    ring(...pointAt(i), r, '#2a1f0c', r * 0.3);
    ring(...pointAt(i), r, colour, r * 0.17);
}

/** The marked point: lines right across the board, as a finger hides the spot itself. */
function drawMark(s) {
    const [x, y] = pointAt(marked);
    lines([[x, 0, x, viewSize], [0, y, viewSize, y]], 'rgba(20, 80, 160, 0.55)', Math.max(2, s * 0.08));
    for (const [colour, width] of [['#12202e', 0.14], ['#ffffff', 0.07]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = s * width;
        ctx.strokeRect(x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.92);
    }
}

function draw(now = performance.now()) {
    const { cells, moves } = game.table;
    const s = gap();
    ctx.setTransform(canvas.width / viewSize, 0, 0, canvas.width / viewSize, 0, 0);
    drawWood(s);
    if (yourTurn() && marked >= 0) drawMark(s);

    cells.forEach((side, i) => {
        if (side === EMPTY) return;
        const late = landing && landing.at === i ? Math.max(0, 1 - (now - landing.start) / DROP_MS) : 0;
        drawStone(...pointAt(i), s * (0.43 + late * 0.2), side);
    });
    for (const i of game.line) halo(i, s * 0.36, '#ffd34d');
    if (moves.length && !game.line.length) ring(...pointAt(moves.at(-1)), s * 0.24, '#e0453a', s * 0.09);

    if (!yourTurn()) return;
    if (game.hint) halo(game.hint.at, s * 0.36, '#8fd8ff');
    const ghost = marked >= 0 ? marked : hover;
    if (ghost >= 0 && cells[ghost] === EMPTY) {
        ctx.globalAlpha = 0.55;
        drawStone(...pointAt(ghost), s * 0.43, BLACK);
        ctx.globalAlpha = 1;
    }
}
