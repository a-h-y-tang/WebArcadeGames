// Led to Water: the picture. Everything is drawn from the state in game.js, and
// nothing here changes that state. Lengths are in cells; draw() sets the scale.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const EDGE = 0.25;   // the walls
const SHORE = 0.85;  // below the bottom row: the gate, and the water
const WIDE = COLS + 2 * EDGE;
const HIGH = ROWS + EDGE + SHORE;

const INK = {
    wall: '#5d4126', wallLight: '#7d5a37', floor: '#cfab72', seam: 'rgba(90, 60, 25, 0.16)', straw: '#e6cb8f',
    bank: '#a98a55', water: '#3f86ab', ripple: '#a9d8e8', gate: '#e8cf98',
    ox: '#b5502f', oxEdge: '#6d2914', rack: '#8a5a2c', rackEdge: '#4e2f13', hay: '#efc75e', hayDark: '#b98a25',
    manger: '#7b8590', mangerEdge: '#434c56', lamb: '#5b8a57', lambEdge: '#2f5230',
    picked: '#ffffff', hint: '#1b4f8f', outline: 'rgba(40, 22, 6, 0.85)',
};
const STEP_MS = 85; // to walk one cell

let cellSize = 80;   // CSS pixels
let dirty = true;
let shown = new Map(); // where each piece is seen: { r, c, path }, on its way along the path

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function redraw() { dirty = true; }

/** Puts every piece where it belongs, at once. */
function placePieces() {
    shown = new Map(piecesOf(board).map(({ id, r, c }) => [id, { r, c, path: [] }]));
    redraw();
}

/** Has a piece that has just moved walk to its new place. */
function walkTo(id) {
    const seen = shown.get(id);
    const { r, c } = piecesOf(board).find((p) => p.id === id);
    seen.path.push({ r, c });
    if (id === OX && isOut(board)) seen.path.push({ r: r + 0.4, c }); // and on to the water
    if (calm.matches) Object.assign(seen, seen.path.pop(), { path: [] });
    redraw();
}

/** Moves the pieces on for `ms`. Says whether any is still on its way. */
function walk(ms) {
    let going = false;
    for (const seen of shown.values()) {
        let left = (ms / STEP_MS) * Math.max(1, seen.path.length / 2); // hurry, if it is far behind
        while (left > 0 && seen.path.length) {
            const [to] = seen.path;
            const far = Math.hypot(to.r - seen.r, to.c - seen.c);
            if (far <= left) {
                Object.assign(seen, to);
                seen.path.shift();
                left -= far;
            } else {
                seen.r += ((to.r - seen.r) * left) / far;
                seen.c += ((to.c - seen.c) * left) / far;
                left = 0;
            }
        }
        if (seen.path.length) going = true;
    }
    return going;
}

let drawnAt = 0;

/** Draws only when there is something new to see. */
function drawIfNeeded(now) {
    const ms = Math.min(50, now - drawnAt);
    drawnAt = now;
    if (!dirty) return;
    dirty = walk(ms);
    draw();
}

function box(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

function blob(x, y, rx, ry = rx, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
}

function draw() {
    const scale = canvas.width / WIDE;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawStall();
    ctx.translate(EDGE, EDGE);
    [...board].forEach((mark, i) => { if (mark === POST) drawPost(i % COLS, Math.floor(i / COLS)); });
    if (picked && state === 'playing') drawChoices();
    for (const p of piecesOf(board)) {
        const { r, c } = shown.get(p.id);
        drawPiece(p, c, r);
    }
    if (hint) drawHint();
}

function drawStall() {
    ctx.fillStyle = INK.bank;
    ctx.fillRect(0, 0, WIDE, HIGH);
    ctx.fillStyle = INK.water;
    ctx.fillRect(0, ROWS + EDGE + 0.42, WIDE, 1);
    ctx.strokeStyle = INK.ripple;
    ctx.lineWidth = 0.025;
    for (const [x, y] of [[0.5, 0.56], [1.6, 0.7], [2.5, 0.54], [3.5, 0.68]]) {
        ctx.beginPath();
        ctx.moveTo(x, ROWS + EDGE + y);
        ctx.quadraticCurveTo(x + 0.15, ROWS + EDGE + y - 0.05, x + 0.3, ROWS + EDGE + y);
        ctx.stroke();
    }

    ctx.fillStyle = INK.wall;
    ctx.fillRect(0, 0, WIDE, ROWS + 2 * EDGE);
    ctx.fillStyle = INK.wallLight;
    ctx.fillRect(0, 0.08, WIDE, 0.05);
    ctx.fillStyle = INK.floor;
    ctx.fillRect(EDGE, EDGE, COLS, ROWS);
    ctx.fillStyle = INK.gate;
    ctx.fillRect(EDGE + GATE_COL, EDGE + ROWS, 2, EDGE);
    ctx.fillStyle = INK.outline;
    ctx.beginPath(); // the way out
    for (const x of [GATE_COL + 0.5, GATE_COL + 1.5]) {
        ctx.moveTo(EDGE + x - 0.13, EDGE + ROWS + 0.07);
        ctx.lineTo(EDGE + x + 0.13, EDGE + ROWS + 0.07);
        ctx.lineTo(EDGE + x, EDGE + ROWS + 0.19);
    }
    ctx.fill();

    ctx.strokeStyle = INK.seam;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) { ctx.moveTo(EDGE + c, EDGE); ctx.lineTo(EDGE + c, EDGE + ROWS); }
    for (let r = 1; r < ROWS; r++) { ctx.moveTo(EDGE, EDGE + r); ctx.lineTo(EDGE + COLS, EDGE + r); }
    ctx.stroke();
    ctx.strokeStyle = INK.straw;
    ctx.beginPath();
    for (let i = 0; i < 60; i++) { // scattered, but the same each time
        const x = EDGE + 0.1 + ((i * 0.7549) % 1) * (COLS - 0.3);
        const y = EDGE + 0.1 + ((i * 0.5698) % 1) * (ROWS - 0.2);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 0.13 * Math.cos(i), y + 0.08 * Math.sin(i));
    }
    ctx.stroke();
}

function drawPost(c, r) {
    ctx.fillStyle = INK.wall;
    box(c, r, 1, 1, 0.06);
    ctx.fill();
    for (const [size, colour] of [[0.36, INK.wallLight], [0.24, '#96714a'], [0.1, INK.wallLight]]) {
        ctx.fillStyle = colour;
        blob(c + 0.5, r + 0.5, size);
        ctx.fill();
    }
}

/** Rings on the clear floor that a press would send the piece in hand to. */
function drawChoices() {
    const cells = new Set();
    for (const place of reach(board, picked)) {
        [...place.board].forEach((mark, i) => { if (mark === picked && board[i] === EMPTY) cells.add(i); });
    }
    ctx.strokeStyle = INK.outline;
    ctx.fillStyle = INK.picked;
    ctx.lineWidth = 0.03;
    for (const i of cells) {
        blob((i % COLS) + 0.5, Math.floor(i / COLS) + 0.5, 0.11);
        ctx.fill();
        ctx.stroke();
    }
}

const PAD = 0.045;

function drawPiece({ id, w, h }, x, y) {
    ctx.save();
    ctx.translate(x, y);
    const kind = kindOf({ id, w, h });
    ctx.fillStyle = 'rgba(50, 28, 8, 0.35)';
    box(PAD + 0.03, PAD + 0.05, w - 2 * PAD, h - 2 * PAD, 0.12);
    ctx.fill();
    ctx.fillStyle = INK[kind];
    ctx.strokeStyle = INK[`${kind}Edge`];
    ctx.lineWidth = 0.04;
    box(PAD, PAD, w - 2 * PAD, h - 2 * PAD, 0.12);
    ctx.fill();
    ctx.stroke();
    ({ ox: drawOx, rack: drawRack, manger: drawManger, lamb: drawLamb })[kind]();
    if (id === picked && state !== 'cleared') {
        ctx.strokeStyle = INK.outline;
        ctx.lineWidth = 0.13;
        box(PAD + 0.03, PAD + 0.03, w - 2 * PAD - 0.06, h - 2 * PAD - 0.06, 0.1);
        ctx.stroke();
        ctx.strokeStyle = INK.picked;
        ctx.lineWidth = 0.075;
        ctx.stroke();
    }
    ctx.restore();
}

function drawOx() {
    ctx.lineJoin = ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(1, 1);
        ctx.scale(side, 1);
        ctx.fillStyle = '#f2e6cc'; // a horn
        ctx.strokeStyle = '#6b5233';
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        ctx.moveTo(0.25, -0.42);
        ctx.quadraticCurveTo(0.74, -0.42, 0.7, -0.8);
        ctx.quadraticCurveTo(0.56, -0.62, 0.22, -0.62);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8b3a20'; // an ear
        blob(0.56, -0.22, 0.21, 0.1, 0.25);
        ctx.fill();
        ctx.restore();
    }
    ctx.fillStyle = '#d97c52';
    ctx.strokeStyle = INK.oxEdge;
    ctx.lineWidth = 0.035;
    ctx.beginPath(); // the head
    ctx.moveTo(0.6, 0.45);
    ctx.quadraticCurveTo(1, 0.25, 1.4, 0.45);
    ctx.quadraticCurveTo(1.5, 0.95, 1.3, 1.35);
    ctx.lineTo(0.7, 1.35);
    ctx.quadraticCurveTo(0.5, 0.95, 0.6, 0.45);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3e3cf';
    ctx.beginPath(); // the blaze on his forehead
    ctx.moveTo(1, 0.42);
    ctx.lineTo(1.1, 0.72);
    ctx.lineTo(1, 1.05);
    ctx.lineTo(0.9, 0.72);
    ctx.fill();
    ctx.fillStyle = '#f0cdb0';
    blob(1, 1.42, 0.42, 0.27); // the muzzle
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a1a0d';
    for (const x of [0.76, 1.24]) { blob(x, 0.86, 0.07, 0.085); ctx.fill(); }
    for (const x of [0.86, 1.14]) { blob(x, 1.38, 0.05, 0.07); ctx.fill(); }
    ctx.strokeStyle = '#3a1a0d';
    ctx.beginPath();
    ctx.arc(1, 1.42, 0.16, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const x of [0.78, 1.26]) { blob(x, 0.83, 0.022); ctx.fill(); }
}

/** Hay heaped inside x, y, w, h. */
function drawHay(x, y, w, h) {
    ctx.fillStyle = INK.hay;
    box(x, y, w, h, 0.1);
    ctx.fill();
    ctx.strokeStyle = INK.hayDark;
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    for (let i = 0; i < 26; i++) {
        const px = x + 0.08 + ((i * 0.7549) % 1) * (w - 0.16);
        const py = y + 0.08 + ((i * 0.5698) % 1) * (h - 0.16);
        ctx.moveTo(px - 0.05 * Math.cos(i * 2), py - 0.05 * Math.sin(i * 2));
        ctx.lineTo(px + 0.05 * Math.cos(i * 2), py + 0.05 * Math.sin(i * 2));
    }
    ctx.stroke();
}

function drawRack() {
    drawHay(0.17, 0.17, 0.66, 1.66);
    ctx.strokeStyle = INK.rackEdge;
    ctx.lineWidth = 0.07;
    ctx.beginPath(); // the bars
    for (const y of [0.5, 1, 1.5]) { ctx.moveTo(0.1, y); ctx.lineTo(0.9, y); }
    ctx.stroke();
}

function drawManger() {
    ctx.fillStyle = '#59636e'; // hollowed out of stone
    box(0.17, 0.2, 1.66, 0.6, 0.12);
    ctx.fill();
    drawHay(0.27, 0.29, 1.46, 0.42);
}

function drawLamb() {
    ctx.fillStyle = '#fbf7ec';
    ctx.strokeStyle = '#8f9a86';
    ctx.lineWidth = 0.025;
    for (const pass of ['stroke', 'fill']) { // the outline goes round the whole fleece
        for (const [x, y, r] of [[0.5, 0.28, 0.15], [0.32, 0.38, 0.14], [0.68, 0.38, 0.14], [0.28, 0.56, 0.14], [0.72, 0.56, 0.14], [0.5, 0.62, 0.22]]) {
            blob(x, y, r);
            ctx[pass]();
        }
    }
    ctx.fillStyle = '#5a4636';
    for (const side of [-1, 1]) { blob(0.5 + side * 0.23, 0.49, 0.1, 0.05, side * 0.4); ctx.fill(); }
    blob(0.5, 0.56, 0.15, 0.2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const x of [0.44, 0.56]) { blob(x, 0.51, 0.032); ctx.fill(); }
    ctx.fillStyle = '#1d130c';
    for (const x of [0.44, 0.56]) { blob(x, 0.515, 0.016); ctx.fill(); }
}

/** The move just asked for: an arrow from the piece to an outline of where it goes. */
function drawHint() {
    const from = piecesOf(board).find((p) => p.id === hint.id);
    const to = piecesOf(hint.board).find((p) => p.id === hint.id);
    ctx.lineJoin = 'round';
    ctx.setLineDash([0.16, 0.1]);
    for (const [colour, wide] of [['#ffffff', 0.12], [INK.hint, 0.07]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = wide;
        box(to.c + 0.07, to.r + 0.07, to.w - 0.14, to.h - 0.14, 0.1);
        ctx.stroke();
    }
    ctx.setLineDash([]);

    const x = from.c + from.w / 2;
    const y = from.r + from.h / 2;
    const dx = to.c - from.c;
    const dy = to.r - from.r;
    const long = Math.hypot(dx, dy);
    if (!long) return; // back where it began; the outline says enough
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.beginPath();
    ctx.moveTo(0, -0.06);
    ctx.lineTo(long - 0.22, -0.06);
    ctx.lineTo(long - 0.22, -0.2);
    ctx.lineTo(long + 0.1, 0);
    ctx.lineTo(long - 0.22, 0.2);
    ctx.lineTo(long - 0.22, 0.06);
    ctx.lineTo(0, 0.06);
    ctx.closePath();
    ctx.fillStyle = INK.hint;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
}
