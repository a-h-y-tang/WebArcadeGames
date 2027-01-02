// Scribe's Crossword: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';
const MIN_CELL = 30; // CSS pixels: below this a finger misses, so the grid is shown in part
const MAX_CELL = 60;

/** The part of the grid that is on show: its first row and column, how many, and the size of a cell. */
let view = { top: 0, left: 0, rows: 1, cols: 1, cell: MIN_CELL };

/** Fits the scroll to a space of this many CSS pixels, in whole cells. */
function fitView(width, height) {
    const { bounds } = puzzle;
    const whole = Math.floor(Math.min(width / bounds.width, height / bounds.height));
    const cell = Math.min(MAX_CELL, Math.max(MIN_CELL, whole));
    const cols = Math.min(bounds.width, Math.max(1, Math.floor(width / cell)));
    const rows = Math.min(bounds.height, Math.max(1, Math.floor(height / cell)));
    view = { top: view.top, left: view.left, rows, cols, cell };
    panTo(view.top, view.left);
}

/** Moves the view, but never off the scroll. */
function panTo(top, left) {
    const { bounds } = puzzle;
    view.top = Math.min(Math.max(top, bounds.top), bounds.top + bounds.height - view.rows);
    view.left = Math.min(Math.max(left, bounds.left), bounds.left + bounds.width - view.cols);
}

/** Brings the chosen word into view, or as much of it as there is room for about the chosen cell. */
function follow() {
    const { cells } = currentEntry();
    const near = (from, to, at, start, count) => {
        if (to - from + 1 > count) [from, to] = [Math.max(from, at - 1), Math.min(to, at + 1)];
        return Math.min(Math.max(start, to - count + 1), from);
    };
    panTo(
        near(cells[0].r, cells.at(-1).r, selection.r, view.top, view.rows),
        near(cells[0].c, cells.at(-1).c, selection.c, view.left, view.cols),
    );
}

/** The middle of a cell, in CSS pixels from the corner of the canvas. */
function cellCentre(r, c) {
    return { x: (c - view.left + 0.5) * view.cell, y: (r - view.top + 0.5) * view.cell };
}

function cellFromPoint(x, y) {
    return { r: view.top + Math.floor(y / view.cell), c: view.left + Math.floor(x / view.cell) };
}

function drawCell(r, c, side, inWord) {
    const [x, y] = [(c - view.left) * side, (r - view.top) * side];
    const key = keyOf(r, c);
    const bad = wrong.has(key);
    const revealed = fixed.has(key);

    ctx.fillStyle = bad ? '#f6c9bd' : inWord ? '#ffe08a' : '#efe3c4';
    ctx.fillRect(x, y, side, side);
    ctx.strokeStyle = '#6d5526';
    ctx.lineWidth = Math.max(1, side * 0.03);
    ctx.strokeRect(x, y, side, side);

    if (puzzle.numbers[r][c]) {
        ctx.fillStyle = '#5b4718';
        ctx.font = `600 ${side * 0.28}px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillText(puzzle.numbers[r][c], x + side * 0.12, y + side * 0.23);
    }
    if (letters[r][c]) {
        ctx.fillStyle = bad ? '#9c1f0c' : revealed ? '#4b3a94' : '#241b0c';
        ctx.font = `700 ${side * 0.56}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(letters[r][c], x + side * 0.54, y + side * 0.6);
    }
    if (bad) { // said by shape as well as by colour
        ctx.strokeStyle = '#9c1f0c';
        ctx.lineWidth = side * 0.06;
        ctx.beginPath();
        ctx.moveTo(x + side * 0.16, y + side * 0.88);
        ctx.lineTo(x + side * 0.88, y + side * 0.16);
        ctx.stroke();
    }
    if (revealed) {
        ctx.fillStyle = '#4b3a94';
        ctx.fillRect(x + side * 0.28, y + side * 0.87, side * 0.52, side * 0.06);
    }
}

function drawChosen(side) {
    const inset = side * 0.05;
    ctx.strokeStyle = '#b04a00';
    ctx.lineWidth = side * 0.1;
    ctx.strokeRect((selection.c - view.left) * side + inset, (selection.r - view.top) * side + inset, side - 2 * inset, side - 2 * inset);
}

/** Darkens the edges that the scroll goes on beyond. */
function drawMore(side) {
    const { bounds } = puzzle;
    const [w, h, deep] = [canvas.width, canvas.height, side * 0.45];
    const edges = [
        [view.top > bounds.top, [0, 0, 0, deep], [0, 0, w, deep]],
        [view.top + view.rows < bounds.top + bounds.height, [0, h, 0, h - deep], [0, h - deep, w, deep]],
        [view.left > bounds.left, [0, 0, deep, 0], [0, 0, deep, h]],
        [view.left + view.cols < bounds.left + bounds.width, [w, 0, w - deep, 0], [w - deep, 0, deep, h]],
    ];
    for (const [more, line, box] of edges) {
        if (!more) continue;
        const shade = ctx.createLinearGradient(...line);
        shade.addColorStop(0, 'rgba(232, 183, 74, 0.75)');
        shade.addColorStop(1, 'rgba(232, 183, 74, 0)');
        ctx.fillStyle = shade;
        ctx.fillRect(...box);
    }
}

function draw() {
    const side = canvas.width / view.cols;
    const word = currentEntry();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#241b0c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let r = view.top; r < view.top + view.rows; r++) {
        for (let c = view.left; c < view.left + view.cols; c++) {
            if (puzzle.grid[r][c]) drawCell(r, c, side, state === 'playing' && word.cells.some((cell) => cell.r === r && cell.c === c));
        }
    }
    if (state === 'playing') drawChosen(side);
    drawMore(side);
}
