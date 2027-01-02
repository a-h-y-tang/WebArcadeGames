// Nonogram: the picture on the screen. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Everything is measured in squares, so the whole drawing scales together.
const CLUE_SIZE = 0.58;  // the height of a clue's figures
const DIGIT = 0.34;      // the width of one of them
const CLUE_GAP = 0.26;   // between the numbers of a row's clue
const CLUE_STEP = 0.62;  // between the numbers of a column's clue
const CLUE_PAD = 0.45;   // round a clue

const INK = '#eee6ff';
const INK_MET = '#8478a8';
const GOLD = '#ffd76a';

const clueFont = (cell) => `600 ${cell * CLUE_SIZE}px "Segoe UI", system-ui, sans-serif`;

/** The room the clues need to the left of the board and above it, in squares. */
function clueRoom({ rows, cols }) {
    const wide = (clue) => clue.join('').length * DIGIT + (clue.length - 1) * CLUE_GAP;
    return {
        left: Math.max(...rows.map(wide)) + CLUE_PAD,
        top: Math.max(...cols.map((clue) => clue.length)) * CLUE_STEP + CLUE_PAD,
    };
}

/** How wide a row's clue is drawn, in the font now set. */
const clueWidth = (clue, cell) => clue.reduce((sum, n) => sum + ctx.measureText(n).width, 0) + (clue.length - 1) * CLUE_GAP * cell;

function drawClues(cell) {
    ctx.font = clueFont(cell);
    ctx.textBaseline = 'middle';
    for (let n = 0; n < map.size; n++) {
        ctx.textAlign = 'right';
        ctx.fillStyle = lineMet(true, n) ? INK_MET : INK;
        let x = -CLUE_PAD * 0.5 * cell;
        for (const run of [...map.rows[n]].reverse()) {
            ctx.fillText(run, x, (n + 0.53) * cell);
            x -= ctx.measureText(run).width + CLUE_GAP * cell;
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = lineMet(false, n) ? INK_MET : INK;
        [...map.cols[n]].reverse().forEach((run, k) => {
            ctx.fillText(run, (n + 0.5) * cell, -(CLUE_PAD * 0.5 + (k + 0.45) * CLUE_STEP) * cell);
        });
    }
}

function drawSquare(i, cell, found) {
    const x = (i % map.size) * cell;
    const y = Math.floor(i / map.size) * cell;
    if (cells[i] === FILLED) {
        // A found picture's squares are a little over size, so that no seams show.
        const inset = found ? -0.3 : cell * 0.07;
        ctx.fillStyle = found ? GOLD : '#c9a6ff';
        ctx.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
    } else if (cells[i] === CROSSED && !found) {
        const inset = cell * 0.3;
        ctx.strokeStyle = '#9c8dc0';
        ctx.lineWidth = Math.max(1, cell * 0.08);
        ctx.beginPath();
        ctx.moveTo(x + inset, y + inset);
        ctx.lineTo(x + cell - inset, y + cell - inset);
        ctx.moveTo(x + cell - inset, y + inset);
        ctx.lineTo(x + inset, y + cell - inset);
        ctx.stroke();
    }
}

function drawLines(cell) {
    const side = map.size * cell;
    for (const heavy of [false, true]) {
        ctx.strokeStyle = heavy ? '#8a78c4' : '#423869';
        ctx.lineWidth = Math.max(1, cell * (heavy ? 0.06 : 0.03));
        ctx.beginPath();
        for (let n = 0; n <= map.size; n++) {
            if ((n % 5 === 0) !== heavy) continue;
            ctx.moveTo(n * cell, 0);
            ctx.lineTo(n * cell, side);
            ctx.moveTo(0, n * cell);
            ctx.lineTo(side, n * cell);
        }
        ctx.stroke();
    }
}

function ring(i, cell, colour) {
    const line = Math.max(2, cell * 0.1);
    ctx.strokeStyle = colour;
    ctx.lineWidth = line;
    ctx.strokeRect((i % map.size) * cell + line / 2, Math.floor(i / map.size) * cell + line / 2, cell - line, cell - line);
}

/**
 * Draws the board and its clues. `looking` is the square whose row and column are
 * lit, `marker` the keyboard's square, and `ringed` the squares a hint has set.
 */
function draw(looking, marker, ringed) {
    const cell = canvas.width / (map.size + map.left);
    const [left, top, side] = [map.left * cell, map.top * cell, map.size * cell];
    const found = isSolved();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(left, top);
    ctx.fillStyle = '#241f3d';
    ctx.fillRect(0, 0, side, side);
    if (looking !== null && !found) {
        ctx.fillStyle = 'rgba(160, 130, 255, 0.2)';
        ctx.fillRect(-left, Math.floor(looking / map.size) * cell, left + side, cell);
        ctx.fillRect((looking % map.size) * cell, -top, cell, top + side);
    }
    drawClues(cell);
    if (!found) drawLines(cell);
    for (let i = 0; i < cells.length; i++) drawSquare(i, cell, found);
    for (const i of ringed) ring(i, cell, '#ffffff');
    if (marker !== null && !found) ring(marker, cell, GOLD);
}

/** A small copy of a picture for the menus, or a question mark for one not found. */
function drawThumb(target, { rows }, found) {
    const small = target.getContext('2d');
    const side = target.width;
    const cell = side / (rows.length + 2);
    small.fillStyle = '#17132a';
    small.fillRect(0, 0, side, side);
    small.fillStyle = found ? GOLD : INK_MET;
    if (found) {
        // A little over size, so that no seams show between the squares.
        rows.forEach((row, r) => [...row].forEach((ch, c) => {
            if (ch === '#') small.fillRect((c + 1) * cell, (r + 1) * cell, cell + 0.6, cell + 0.6);
        }));
        return;
    }
    small.font = `600 ${side * 0.55}px "Segoe UI", system-ui, sans-serif`;
    small.textAlign = 'center';
    small.textBaseline = 'middle';
    small.fillText('?', side / 2, side * 0.53);
}
