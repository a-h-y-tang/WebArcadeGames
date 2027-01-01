// Two Great Lights: the board, drawn on a canvas `viewSize` CSS pixels square.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const FLIP_MS = 320;   // one disc turning over
const RIPPLE_MS = 70;  // how much later each disc further along the line starts

let viewSize = 400;
let cursor = null;     // [r, c] once the arrow keys are used
let turning = null;    // { start, side, delay: Map(cell -> ms), end }

const margin = () => viewSize * 0.012;
const squareSize = () => (viewSize - margin() * 2) / game.size;

function squareCentre(r, c) {
    const s = squareSize();
    return { x: margin() + (c + 0.5) * s, y: margin() + (r + 0.5) * s };
}

function squareAt(x, y) {
    const r = Math.floor((y - margin()) / squareSize()), c = Math.floor((x - margin()) / squareSize());
    return onBoard(r, c) ? [r, c] : null;
}

/** Turns the flipped discs over one after another, outward from the disc played at i. */
function animate(i, flips, side) {
    turning = null;
    if (!flips.length || calm.matches) return;
    const [r, c] = cellPlace(i);
    const delay = new Map(flips.map((j) => {
        const [fr, fc] = cellPlace(j);
        return [j, Math.max(Math.abs(fr - r), Math.abs(fc - c)) * RIPPLE_MS];
    }));
    const start = performance.now();
    turning = { start, side, delay, end: start + Math.max(...delay.values()) + FLIP_MS };
    requestAnimationFrame(turnOver);
}

function turnOver(now) {
    if (!turning) return;
    if (now >= turning.end) turning = null;
    draw(now);
    if (turning) requestAnimationFrame(turnOver);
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

function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, viewSize, viewSize);
    sky.addColorStop(0, '#8cc4ea');
    sky.addColorStop(1, '#4a7dbb');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewSize, viewSize);
    ctx.strokeStyle = 'rgba(22, 52, 100, 0.45)';
    ctx.lineWidth = Math.max(1, viewSize / 400);
    for (let k = 0; k <= game.size; k++) {
        const at = margin() + k * squareSize(), end = viewSize - margin();
        ctx.beginPath();
        ctx.moveTo(at, margin());
        ctx.lineTo(at, end);
        ctx.moveTo(margin(), at);
        ctx.lineTo(end, at);
        ctx.stroke();
    }
}

function drawCloud(x, y, s) {
    ctx.fillStyle = 'rgba(28, 58, 108, 0.35)';
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    for (const [dy, colour] of [[0.05, '#b9cbe0'], [0, '#ffffff']]) {
        for (const [px, py, r] of [[-0.23, 0.1, 0.17], [0.23, 0.1, 0.16], [0, 0.12, 0.17], [-0.08, -0.08, 0.2], [0.13, -0.02, 0.16]]) {
            circle(x + px * s, y + (py + dy) * s, r * s, colour);
        }
    }
}

function drawSun(r) {
    circle(0, 0, r, '#e08a12');
    circle(0, 0, r * 0.94, '#ffd65c');
    ctx.fillStyle = '#f0981c';
    for (let k = 0; k < 12; k++) {
        ctx.rotate(Math.PI / 6);
        ctx.beginPath();
        ctx.moveTo(-r * 0.13, -r * 0.56);
        ctx.lineTo(0, -r * 0.86);
        ctx.lineTo(r * 0.13, -r * 0.56);
        ctx.fill();
    }
    circle(0, 0, r * 0.5, '#fff3bf');
}

function drawMoon(r) {
    circle(0, 0, r, '#0a1230');
    circle(0, 0, r * 0.94, '#1d2a5c');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, Math.PI * 0.32, Math.PI * 1.68);
    ctx.arc(r * 0.26, 0, r * 0.52, Math.PI * 1.62, Math.PI * 0.38, true);
    ctx.fillStyle = '#eef2ff';
    ctx.fill();
    circle(r * 0.42, -r * 0.2, r * 0.07, '#eef2ff');
    circle(r * 0.3, r * 0.24, r * 0.05, '#eef2ff');
}

/** A disc. `width` runs from 1, face on, through 0, edge on, as it turns over. */
function drawDisc(x, y, r, side, width) {
    circle(x, y + r * 0.1, r * 0.98, 'rgba(12, 28, 64, 0.35)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(0.04, width), 1);
    if (side === SUN) drawSun(r); else drawMoon(r);
    ctx.restore();
}

function drawCell(i, now, s) {
    const { x, y } = squareCentre(...cellPlace(i));
    const value = game.cells[i];
    if (value === CLOUD) drawCloud(x, y, s);
    if (value !== SUN && value !== MOON) return;
    let side = value, width = 1;
    if (turning && turning.delay.has(i)) {
        const t = Math.min(1, Math.max(0, (now - turning.start - turning.delay.get(i)) / FLIP_MS));
        if (t < 0.5) side = other(turning.side);
        width = Math.abs(Math.cos(t * Math.PI));
    }
    drawDisc(x, y, s * 0.42, side, width);
}

function draw(now = performance.now()) {
    const s = squareSize();
    ctx.setTransform(canvas.width / viewSize, 0, 0, canvas.width / viewSize, 0, 0);
    drawSky();
    for (let r = 0; r < game.size; r++) {
        for (let c = 0; c < game.size; c++) drawCell(cellIndex(r, c), now, s);
    }
    if (game.last >= 0) {
        const { x, y } = squareCentre(...cellPlace(game.last));
        ring(x, y, s * 0.44, '#ffffff', s * 0.05);
    }
    if (!yourTurn()) return;
    for (const [r, c] of game.legalMoves(game.currentPlayer)) {
        const { x, y } = squareCentre(r, c);
        circle(x, y, s * 0.13, '#ffffff');
        ring(x, y, s * 0.13, '#17356b', s * 0.03);
    }
    if (game.hint) {
        const { x, y } = squareCentre(...game.hint);
        ring(x, y, s * 0.36, '#17356b', s * 0.12);
        ring(x, y, s * 0.36, '#ffe27a', s * 0.07);
    }
    if (cursor) {
        const { x, y } = squareCentre(...cursor);
        for (const [colour, width] of [['#17356b', 0.1], ['#ffffff', 0.05]]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = s * width;
            ctx.strokeRect(x - s * 0.44, y - s * 0.44, s * 0.88, s * 0.88);
        }
    }
}
