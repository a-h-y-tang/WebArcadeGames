// Dew of Hermon: drawing. The board is drawn in units of 40 to a cell and
// scaled to however many pixels the canvas has. Each colour also has its own
// sign, so that nobody has to tell the colours apart: flower, sun, leaf, moon.

const CELL = 40;
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');

const PAINT = [
    null, // colours count from 1
    { light: '#ffc2d0', main: '#ee5a7f', dark: '#8c1f40' }, // rose
    { light: '#fff0b0', main: '#f2bb35', dark: '#8a5f08' }, // gold
    { light: '#b9f5c4', main: '#37b86b', dark: '#125a31' }, // green
    { light: '#bfe0ff', main: '#4a93ea', dark: '#1b4688' }, // blue
];
const EARTH = '#d9b98a';

const BANNER_TIME = 1.8;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let particles = [];
let labels = [];   // points floating up from where they were won
const banner = { text: '', left: 0 };

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

function clearEffects() {
    particles = [];
    labels = [];
}

function sparkle(r, c, value) {
    if (calm.matches) return;
    for (let i = 0; i < 6; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 25 + Math.random() * 75;
        particles.push({
            x: middle(c), y: middle(r),
            vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 45,
            color: value === GROUND ? EARTH : PAINT[value].light,
            left: 0.4 + Math.random() * 0.4,
        });
    }
}

function showPoints(cells, points, links) {
    const mean = (key) => cells.reduce((sum, cell) => sum + cell[key], 0) / cells.length;
    labels.push({
        x: Math.min(BOARD_W - 62, Math.max(62, middle(mean('c')))),
        y: middle(mean('r')),
        text: links > 1 ? `+${points}  chain ×${links}` : `+${points}`,
        left: 1.1,
    });
}

function updateEffects(dt) {
    banner.left -= dt;
    for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 120 * dt;
        p.left -= dt;
    }
    for (const label of labels) {
        label.y -= 30 * dt;
        label.left -= dt;
    }
    particles = particles.filter((p) => p.left > 0);
    labels = labels.filter((label) => label.left > 0);
}

// ---------------------------------------------------------------------------
// Pieces: each is drawn round (x, y), the middle of its cell
// ---------------------------------------------------------------------------

const middle = (n) => (n + 0.5) * CELL;

/** Traces the sign of a colour, about size across each way from the middle. */
function signPath(g, color, x, y, size) {
    g.beginPath();
    if (color === 1) { // flower: five petals
        for (let i = 0; i < 5; i++) {
            const angle = -Math.PI / 2 + (i * Math.PI * 2) / 5;
            const px = x + Math.cos(angle) * size * 0.55;
            const py = y + Math.sin(angle) * size * 0.55;
            g.moveTo(px + size * 0.46, py);
            g.arc(px, py, size * 0.46, 0, Math.PI * 2);
        }
    } else if (color === 2) { // sun: eight points
        for (let i = 0; i < 16; i++) {
            const radius = i % 2 ? size * 0.62 : size * 1.1;
            const angle = -Math.PI / 2 + (i * Math.PI) / 8;
            g.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        }
    } else if (color === 3) { // leaf, leaning
        g.moveTo(x - size * 0.9, y + size * 0.9);
        g.quadraticCurveTo(x - size * 1.1, y - size * 0.8, x + size * 0.95, y - size * 0.95);
        g.quadraticCurveTo(x + size * 0.8, y + size * 1.1, x - size * 0.9, y + size * 0.9);
    } else { // crescent moon
        g.arc(x, y, size, Math.PI * 0.25, Math.PI * 1.75);
        g.arc(x + size * 0.52, y, size * 0.72, Math.PI * 1.66, Math.PI * 0.34, true);
    }
    g.closePath();
}

function drawDrop(g, x, y, color) {
    const { light, main, dark } = PAINT[color];
    const radius = CELL / 2 - 2.5;
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    const fill = g.createRadialGradient(x - 6, y - 8, 2, x, y, radius);
    fill.addColorStop(0, light);
    fill.addColorStop(0.55, main);
    fill.addColorStop(1, main);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = dark;
    g.stroke();
    signPath(g, color, x, y + 1, 8.5);
    g.fillStyle = 'rgba(255, 255, 255, 0.9)';
    g.fill();
    g.beginPath(); // the light on the water
    g.ellipse(x - 7, y - 11, 4.5, 2.2, -0.6, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.75)';
    g.fill();
}

function drawGroundPatch(x, y) {
    const half = CELL / 2 - 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - half, y - half, 2 * half, 2 * half, [9, 7, 5, 8]);
    else ctx.rect(x - half, y - half, 2 * half, 2 * half); // Safari before 16
    ctx.fillStyle = '#a37e52';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#5b4023';
    ctx.stroke();
    ctx.beginPath(); // cracks
    ctx.moveTo(x - half, y - 5);
    ctx.lineTo(x - 6, y - 1);
    ctx.lineTo(x + 3, y - 8);
    ctx.lineTo(x + 6, y - half);
    ctx.moveTo(x - 6, y - 1);
    ctx.lineTo(x - 3, y + 8);
    ctx.lineTo(x - 9, y + half);
    ctx.moveTo(x - 3, y + 8);
    ctx.lineTo(x + half, y + 5);
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------

/** A ridge of hills across the board; the place sets their shape. */
function drawHills(base, height, seed, color) {
    ctx.beginPath();
    ctx.moveTo(0, BOARD_H);
    for (let x = 0; x <= BOARD_W; x += 8) {
        const wave = Math.sin(x * 0.021 + seed) + 0.45 * Math.sin(x * 0.047 + seed * 2.3);
        ctx.lineTo(x, base - wave * height);
    }
    ctx.lineTo(BOARD_W, BOARD_H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function drawPlace() {
    const [top, bottom, hills] = placeAt(level).sky;
    const sky = ctx.createLinearGradient(0, 0, 0, BOARD_H);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    for (let i = 0; i < 26; i++) { // stars, in different places each night
        const x = (i * 97 + level * 53) % BOARD_W;
        const y = (i * 61 + level * 29) % (BOARD_H * 0.55);
        ctx.fillRect(x, y, i % 4 ? 1.2 : 2, i % 4 ? 1.2 : 2);
    }
    ctx.globalAlpha = 0.6;
    drawHills(BOARD_H * 0.66, 34, level * 1.7, hills);
    ctx.globalAlpha = 1;
    drawHills(BOARD_H * 0.82, 22, level * 2.9 + 1, hills);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
    for (let c = 1; c < COLS; c += 2) ctx.fillRect(c * CELL, 0, CELL, BOARD_H);
}

/** Drops alike and touching run together, as dew does. */
function drawJoins() {
    ctx.lineCap = 'butt';
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const color = grid[r][c];
            if (!color || color === GROUND) continue;
            for (const [dr, dc] of [[0, 1], [1, 0]]) {
                if (grid[r + dr]?.[c + dc] !== color) continue;
                for (const [width, paint] of [[23, PAINT[color].dark], [20, PAINT[color].main]]) {
                    ctx.beginPath();
                    ctx.moveTo(middle(c), middle(r));
                    ctx.lineTo(middle(c + dc), middle(r + dr));
                    ctx.lineWidth = width;
                    ctx.strokeStyle = paint;
                    ctx.stroke();
                }
            }
        }
    }
}

function drawCells() {
    const going = new Set(gathering.map(({ r, c }) => r * COLS + c));
    const progress = phase === 'gathering' ? 1 - Math.max(0, phaseTimer) / GATHER_TIME : 0;
    drawJoins();
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const value = grid[r][c];
            if (!value) continue;
            if (value === GROUND) drawGroundPatch(middle(c), middle(r));
            else drawDrop(ctx, middle(c), middle(r), value);
            if (!going.has(r * COLS + c)) continue;
            ctx.beginPath();
            ctx.arc(middle(c), middle(r), CELL / 2 - 1, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${0.2 + 0.6 * progress})`;
            ctx.fill();
        }
    }
}

/** An outline where each drop will come to rest. */
function drawLanding() {
    const now = pairCells();
    landingCells().forEach(({ r, c, color }, i) => {
        if (r === now[i].r) return;
        ctx.beginPath();
        ctx.arc(middle(c), middle(r), CELL / 2 - 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = PAINT[color].light;
        ctx.stroke();
        signPath(ctx, color, middle(c), middle(r), 6);
        ctx.fillStyle = PAINT[color].main;
        ctx.fill();
    });
}

/** Text with a dark edge, shrunk if need be to stay on the board. */
function drawText(text, x, y, size, color) {
    const font = (px) => `700 ${px}px "Segoe UI", system-ui, sans-serif`;
    const room = BOARD_W - 12;
    ctx.font = font(size);
    const { width } = ctx.measureText(text);
    if (width > room) ctx.font = font((size * room) / width);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(8, 12, 32, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawEffects() {
    for (const p of particles) {
        ctx.globalAlpha = Math.min(1, p.left * 2.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const label of labels) {
        ctx.globalAlpha = Math.min(1, label.left * 2);
        drawText(label.text, label.x, label.y, 17, '#fff3c4');
    }
    if (banner.left > 0) {
        ctx.globalAlpha = Math.min(1, banner.left * 2);
        drawText(banner.text, BOARD_W / 2, BOARD_H * 0.3, 22, '#fff0c0');
    }
    ctx.globalAlpha = 1;
}

let nextDrawn = '';

/** The next pair, standing as it will come in: the first drop below. */
function drawNext() {
    const [a, b] = nextColors;
    const show = state !== 'idle';
    const key = [show, a, b, nextCanvas.width].join();
    if (key === nextDrawn) return; // it changes once a pair, not once a frame
    nextDrawn = key;
    const scale = nextCanvas.width / CELL;
    nextCtx.setTransform(scale, 0, 0, scale, 0, 0);
    nextCtx.clearRect(0, 0, CELL, 2 * CELL);
    if (!show) return;
    drawDrop(nextCtx, middle(0), middle(0), b);
    drawDrop(nextCtx, middle(0), middle(1), a);
}

function draw() {
    const scale = canvas.width / BOARD_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawPlace();
    drawCells();
    if (pair) {
        drawLanding();
        for (const { r, c, color } of pairCells()) drawDrop(ctx, middle(c), middle(r), color);
    }
    drawEffects();
    drawNext();
}
