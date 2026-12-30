// Balm in Gilead: drawing. The board is drawn in units of 30 to a cell and
// scaled to however many pixels the canvas has. Each colour also has its own
// sign, so that nobody has to tell the colours apart: heart, drop and star.

const CELL = 30;
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');

const PAINT = [
    { light: '#ffa3a0', main: '#e5484d', dark: '#8f1f27' }, // rose
    { light: '#a9d4ff', main: '#3b82e0', dark: '#17417f' }, // hyssop
    { light: '#ffeaa0', main: '#eab22c', dark: '#87600c' }, // olive oil
];

const BANNER_TIME = 1.8;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let particles = [];
let labels = [];   // points floating up from where they were won
const banner = { text: '', left: 0 };
let clock = 0;     // seconds, for the hurts' slow breathing

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

function clearEffects() {
    particles = [];
    labels = [];
}

function sparkle(r, c, color, hurt) {
    if (calm.matches) return;
    for (let i = 0; i < (hurt ? 9 : 4); i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 20 + Math.random() * 60;
        particles.push({
            x: (c + 0.5) * CELL, y: (r + 0.5) * CELL,
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40,
            color: PAINT[color].light, left: 0.5 + Math.random() * 0.4,
        });
    }
}

function showPoints(cells, points, links) {
    const mean = (key) => cells.reduce((sum, cell) => sum + cell[key], 0) / cells.length;
    labels.push({
        x: Math.min(BOARD_W - 45, Math.max(45, (mean('c') + 0.5) * CELL)),
        y: (mean('r') + 0.5) * CELL,
        text: links > 1 ? `+${points}  chain ×${links}` : `+${points}`,
        left: 1.1,
    });
}

function updateEffects(dt) {
    clock += dt;
    banner.left -= dt;
    for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
        p.left -= dt;
    }
    for (const label of labels) {
        label.y -= 24 * dt;
        label.left -= dt;
    }
    particles = particles.filter((p) => p.left > 0);
    labels = labels.filter((label) => label.left > 0);
}

// ---------------------------------------------------------------------------
// Pieces: each is drawn round (x, y), the middle of its cell
// ---------------------------------------------------------------------------

/** Traces the sign of a colour, about size across each way from the middle. */
function signPath(g, color, x, y, size) {
    g.beginPath();
    if (color === 0) { // heart
        g.moveTo(x, y + size);
        g.bezierCurveTo(x - size * 1.9, y - size * 0.25, x - size * 0.9, y - size * 1.4, x, y - size * 0.45);
        g.bezierCurveTo(x + size * 0.9, y - size * 1.4, x + size * 1.9, y - size * 0.25, x, y + size);
    } else if (color === 1) { // drop
        g.moveTo(x, y - size * 1.15);
        g.bezierCurveTo(x + size * 0.5, y - size * 0.4, x + size * 0.85, y, x + size * 0.85, y + size * 0.3);
        g.arc(x, y + size * 0.3, size * 0.85, 0, Math.PI);
        g.bezierCurveTo(x - size * 0.85, y, x - size * 0.5, y - size * 0.4, x, y - size * 1.15);
    } else { // star
        for (let i = 0; i < 10; i++) {
            const radius = i % 2 ? size * 0.55 : size * 1.15;
            const angle = -Math.PI / 2 + (i * Math.PI) / 5;
            g.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        }
    }
    g.closePath();
}

/** One half of a pair; join is the [dx, dy] of its other half, if still joined. */
function drawBalm(g, x, y, color, join = null) {
    const { light, main, dark } = PAINT[color];
    const half = CELL / 2 - 1.5;
    const [dx, dy] = join || [0, 0];
    // Round on every corner but the two that meet the other half.
    const round = 11;
    const flat = 2;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
        .map(([sx, sy]) => ((dx && sx === dx) || (dy && sy === dy) ? flat : round));
    const left = x - half - (dx < 0 ? 1.5 : 0);
    const top = y - half - (dy < 0 ? 1.5 : 0);
    g.beginPath();
    g.roundRect(left, top, 2 * half + (dx ? 1.5 : 0), 2 * half + (dy ? 1.5 : 0), corners);
    const fill = g.createLinearGradient(x, y - half, x, y + half);
    fill.addColorStop(0, light);
    fill.addColorStop(0.35, main);
    fill.addColorStop(1, main);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = dark;
    g.stroke();
    signPath(g, color, x, y + 0.5, 6.5);
    g.fillStyle = 'rgba(255, 255, 255, 0.88)';
    g.fill();
}

/** A hurt: the sign itself, dark, with a sad face that smiles as it is soothed. */
function drawHurt(g, x, y, cell, soothed) {
    const { light, main, dark } = PAINT[cell.color];
    const breath = calm.matches ? 0 : Math.sin(clock * 2.4 + x * 0.07 + y * 0.05) * 0.5;
    signPath(g, cell.color, x, y + (cell.color === 0 ? 1 : 0), 11.2 + breath);
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = soothed ? light : main;
    g.stroke();
    g.fillStyle = soothed ? main : dark;
    g.fill();

    const faceY = y + (cell.color === 1 ? 3 : 0);
    g.fillStyle = '#fff';
    for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(x + side * 3.6, faceY - 1.5, 1.7, 0, Math.PI * 2);
        g.fill();
    }
    g.beginPath();
    if (soothed) g.arc(x, faceY + 1.5, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
    else g.arc(x, faceY + 6.2, 3, 1.2 * Math.PI, 1.8 * Math.PI);
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.strokeStyle = '#fff';
    g.stroke();

    if (cell.deep) { // bandaged: it will need soothing twice
        g.save();
        g.translate(x, y - 7);
        g.rotate(-0.2);
        g.beginPath();
        g.roundRect(-12, -3, 24, 6, 3);
        g.fillStyle = '#f7ead2';
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = '#8c7a5b';
        g.stroke();
        g.beginPath();
        g.moveTo(-2, 0); g.lineTo(2, 0);
        g.moveTo(0, -2); g.lineTo(0, 2);
        g.lineWidth = 1.4;
        g.strokeStyle = '#b3473f';
        g.stroke();
        g.restore();
    }
}

function drawStone(g, x, y) {
    const half = CELL / 2 - 1;
    g.beginPath();
    g.roundRect(x - half, y - half, 2 * half, 2 * half, [8, 6, 5, 7]);
    g.fillStyle = '#7d7568';
    g.fill();
    g.beginPath();
    g.roundRect(x - half + 3, y - half + 2, 2 * half - 8, 8, 5);
    g.fillStyle = 'rgba(255, 255, 255, 0.2)';
    g.fill();
    g.beginPath();
    g.moveTo(x - 6, y + 4); g.lineTo(x, y + 1); g.lineTo(x + 5, y + 6);
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    g.stroke();
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

const middle = (n) => (n + 0.5) * CELL;

/** Which way the other half of the balm at (r, c) lies, if it is still joined. */
function joinOf(r, c) {
    const cell = grid[r][c];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const other = grid[r + dy]?.[c + dx];
        if (other && other.kind === 'balm' && other.pair === cell.pair) return [dx, dy];
    }
    return null;
}

/** Draws both halves of a pair that is not on the grid. */
function drawPair(g, cells) {
    const [a, b] = cells;
    drawBalm(g, middle(a.c), middle(a.r), a.color, [b.c - a.c, b.r - a.r]);
    drawBalm(g, middle(b.c), middle(b.r), b.color, [a.c - b.c, a.r - b.r]);
}

function drawGround() {
    const ground = ctx.createLinearGradient(0, 0, 0, BOARD_H);
    ground.addColorStop(0, '#0d2027');
    ground.addColorStop(1, '#17332c');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.028)';
    for (let c = 1; c < COLS; c += 2) ctx.fillRect(c * CELL, 0, CELL, BOARD_H);
}

function drawLanding() {
    const cells = landingCells();
    if (cells[0].r === pairCells()[0].r) return;
    for (const { r, c, color } of cells) {
        ctx.beginPath();
        ctx.roundRect(c * CELL + 3, r * CELL + 3, CELL - 6, CELL - 6, 9);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = PAINT[color].main;
        ctx.stroke();
        signPath(ctx, color, middle(c), middle(r), 4.5);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = PAINT[color].main;
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function drawCells() {
    const going = new Set(clearing.map(({ r, c }) => r * COLS + c));
    const progress = phase === 'clearing' ? 1 - Math.max(0, phaseTimer) / CLEAR_TIME : 0;
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const cell = grid[r][c];
            if (!cell) continue;
            const x = middle(c);
            const y = middle(r);
            const clears = going.has(r * COLS + c);
            if (clears) {
                ctx.beginPath();
                ctx.roundRect(x - CELL / 2, y - CELL / 2, CELL, CELL, 9);
                ctx.fillStyle = `rgba(255, 250, 225, ${0.25 + 0.5 * progress})`;
                ctx.fill();
            }
            if (cell.kind === 'stone') drawStone(ctx, x, y);
            else if (cell.kind === 'hurt') drawHurt(ctx, x, y, cell, clears);
            else drawBalm(ctx, x, y, cell.color, joinOf(r, c));
        }
    }
}

/** Text with a dark edge, shrunk if need be to stay on the board. */
function drawText(text, x, y, size, color) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    const room = BOARD_W - 12;
    const width = ctx.measureText(text).width;
    if (width > room) ctx.font = `700 ${(size * room) / width}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(5, 16, 16, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawEffects() {
    for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.left * 2.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const label of labels) {
        ctx.globalAlpha = Math.min(1, label.left * 2);
        drawText(label.text, label.x, label.y, 15, '#fff3c4');
    }
    if (banner.left > 0) {
        ctx.globalAlpha = Math.min(1, banner.left * 2);
        drawText(banner.text, BOARD_W / 2, BOARD_H * 0.24, 22, '#ffe7a3');
    }
    ctx.globalAlpha = 1;
}

let nextDrawn = '';

function drawNext() {
    const [a, b] = nextColors;
    const show = state !== 'idle';
    const key = [show, a, b, nextCanvas.width].join();
    if (key === nextDrawn) return; // it changes once a pair, not once a frame
    nextDrawn = key;
    const scale = nextCanvas.width / (2 * CELL);
    nextCtx.setTransform(scale, 0, 0, scale, 0, 0);
    nextCtx.clearRect(0, 0, 2 * CELL, CELL);
    if (show) drawPair(nextCtx, [{ r: 0, c: 0, color: a }, { r: 0, c: 1, color: b }]);
}

function draw() {
    const scale = canvas.width / BOARD_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawGround();
    drawCells();
    if (pair) {
        drawLanding();
        drawPair(ctx, pairCells());
    }
    drawEffects();
    drawNext();
}
