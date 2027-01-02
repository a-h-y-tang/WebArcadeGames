// Hex: the board, drawn on a canvas `view.w` by `view.h` CSS pixels.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const DROP_MS = 160;
const ROOT3 = Math.sqrt(3);
const MARGIN = 0.5;    // around the board, for its coloured sides

const PAINT = {
    ground: '#0d1117', cell: '#1a2740', rim: '#3a4d70', win: '#ffd34d',
    [RED]: { side: '#f0506a', low: '#d92f4f', high: '#ff9dae' },
    [BLUE]: { side: '#3aa8f0', low: '#1c86d1', high: '#a9ddff' },
};

const view = { w: 400, h: 250, r: 15 }; // `r` is from the middle of a cell to a corner
let marked = -1;       // the cell the arrow keys or a finger have picked out
let hover = -1;        // the cell under the mouse
let landing = null;    // { at, start }: the stone being put down

/** The size of a whole board, for cells of radius 1. Each row lies half a cell right of the one above. */
const boardWidth = (size) => ROOT3 * (1.5 * (size - 1) + 1) + 2 * MARGIN;
const boardHeight = (size) => 1.5 * (size - 1) + 2 + 2 * MARGIN;

/** The middle of a cell. */
function cellAt(i) {
    const { size } = game.table;
    const [r, c] = [Math.floor(i / size), i % size];
    return [view.r * (MARGIN + ROOT3 * (c + r / 2 + 0.5)), view.r * (MARGIN + 1 + 1.5 * r)];
}

/** The cell under a place on the canvas, or -1 off the board. */
function cellNear(x, y) {
    let [best, least] = [-1, view.r ** 2]; // a cell is nowhere wider than this from its middle
    game.table.cells.forEach((_, i) => {
        const [cx, cy] = cellAt(i);
        const far = (x - cx) ** 2 + (y - cy) ** 2;
        if (far <= least) [best, least] = [i, far];
    });
    return best;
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

/** A corner of a cell, clockwise from the top. Halves lie midway between two. */
function corner(i, k, reach = 1) {
    const [x, y] = cellAt(i);
    if (k % 1) {
        const [[ax, ay], [bx, by]] = [corner(i, Math.floor(k), reach), corner(i, Math.ceil(k), reach)];
        return [(ax + bx) / 2, (ay + by) / 2];
    }
    const turn = Math.PI * (k / 3 - 0.5);
    return [x + view.r * reach * Math.cos(turn), y + view.r * reach * Math.sin(turn)];
}

function trace(points) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p);
}

function stroke(colour, width) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
}

const hexagon = (i, reach) => {
    trace([0, 1, 2, 3, 4, 5].map((k) => corner(i, k, reach)));
    ctx.closePath();
};

/** The four coloured sides. Two corners of the board belong to both colours, so they are shared. */
function drawSides() {
    const { size } = game.table;
    const last = size - 1;
    const along = [...Array(size).keys()];
    const sides = [
        [RED, along.flatMap((c) => [[c, 5], [c, 0], [c, c === last ? 0.5 : 1]])],
        [RED, along.flatMap((c) => [[last * size + c, c ? 4 : 3.5], [last * size + c, 3], [last * size + c, 2]])],
        [BLUE, along.flatMap((r) => [[r * size, 5], [r * size, 4], [r * size, r === last ? 3.5 : 3]])],
        [BLUE, along.flatMap((r) => [[r * size + last, r ? 0 : 0.5], [r * size + last, 1], [r * size + last, 2]])],
    ];
    ctx.lineJoin = 'round';
    for (const [side, points] of sides) {
        trace(points.map(([i, k]) => corner(i, k)));
        stroke(PAINT[side].side, view.r * 0.7);
    }
}

/** A stone, with a bar that runs the way its side is going: a help to those who cannot tell the colours apart. */
function drawStone(i, side, scale = 1) {
    const [x, y] = cellAt(i);
    const r = view.r * 0.66 * scale;
    const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    shine.addColorStop(0, PAINT[side].high);
    shine.addColorStop(1, PAINT[side].low);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = shine;
    ctx.fill();
    const [dx, dy] = side === RED ? [0, r * 0.45] : [r * 0.45, 0];
    trace([[x - dx, y - dy], [x + dx, y + dy]]);
    ctx.lineCap = 'round';
    stroke('rgba(8, 14, 28, 0.6)', r * 0.24);
    ctx.lineCap = 'butt';
}

/** A bright outline just inside a cell. */
function outline(i, colour, width = 0.16) {
    hexagon(i, 0.84);
    stroke(colour, view.r * width);
}

/** The marked cell: lines right across the board, as a finger hides the spot itself. */
function drawMark() {
    const [x, y] = cellAt(marked);
    for (const points of [[[x, 0], [x, view.h]], [[0, y], [view.w, y]]]) {
        trace(points);
        stroke('rgba(255, 255, 255, 0.35)', Math.max(2, view.r * 0.12));
    }
    outline(marked, '#ffffff');
}

function draw(now = performance.now()) {
    const { table, hint, line } = game;
    const { cells } = table;
    const scale = canvas.width / view.w;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = PAINT.ground;
    ctx.fillRect(0, 0, view.w, view.h);
    drawSides();
    cells.forEach((side, i) => {
        hexagon(i, 1);
        ctx.fillStyle = PAINT.cell;
        ctx.fill();
        stroke(PAINT.rim, Math.max(1, view.r * 0.06));
    });

    cells.forEach((side, i) => {
        if (side === EMPTY) return;
        const late = landing && landing.at === i ? Math.max(0, 1 - (now - landing.start) / DROP_MS) : 0;
        drawStone(i, side, 1 + late * 0.35);
    });
    if (line.length) {
        for (const i of line) outline(i, PAINT.win, 0.2);
    } else if (table.last >= 0) {
        outline(table.last, 'rgba(255, 255, 255, 0.55)', 0.1);
    }

    if (!yourTurn()) return;
    if (hint) outline(hint.at === SWAP ? table.last : hint.at, PAINT.win, 0.22);
    if (marked >= 0) drawMark();
    const ghost = marked >= 0 ? marked : hover;
    if (ghost >= 0 && cells[ghost] === EMPTY) {
        ctx.globalAlpha = 0.5;
        drawStone(ghost, table.turn);
        ctx.globalAlpha = 1;
    }
}
