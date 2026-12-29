// Hedge of Thorns: the picture. It reads the game and never changes it.
// Everything is measured in CSS pixels; the canvas is backed with real ones.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const INK = {
    soil: '#5d7a45', square: '#e6d5a8', shade: '#dcc896',
    home: ['#b9d3f0', '#f1c3cf'],
    side: ['#1f5fbf', '#b52f5c'], cloak: ['#5b93e0', '#e0698f'],
    hedge: ['#2c6a34', '#54964b'], old: ['#5f4a2c', '#8a7046'],
    yes: 'rgba(30, 110, 50, 0.75)', no: 'rgba(190, 40, 30, 0.7)', hint: '#e08a00',
};

const EDGE = 10;     // around the field
const GAP = 0.17;    // of a step, between squares
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

let viewSize = 560;  // the canvas, in CSS pixels
let aim = 'h';       // which way the next hedge will lie
let ghost = null;    // a hedge held out by finger or keyboard, { r, c }, until it is planted
let hover = null;    // what the mouse is over: { walk } or { slot }
let motion = null;   // the last move, while it is being shown

// ---------------------------------------------------------------------------
// Where things are
// ---------------------------------------------------------------------------

/** One step, from the middle of a square to the middle of the next. */
const pitch = () => (viewSize - 2 * EDGE) / (game.pos.size - GAP);

function squareCentre(r, c) {
    const p = pitch();
    const half = (p * (1 - GAP)) / 2;
    return { x: EDGE + c * p + half, y: EDGE + r * p + half };
}

/** The middle of a hedge: the corner below and to the right of a square. */
function slotCentre(r, c) {
    const { x, y } = squareCentre(r, c);
    return { x: x + pitch() / 2, y: y + pitch() / 2 };
}

/**
 * What a point on the field means: { walk } on the inner part of a square that
 * may be walked to, or else the nearest { slot }. `inside` is set in the middle
 * of any other square, where a mouse does nothing.
 */
function whatIsAt(x, y) {
    const { size } = game.pos;
    const p = pitch();
    const first = squareCentre(0, 0).x;
    const [r, c] = [(y - first) / p, (x - first) / p]; // whole numbers are middles
    const near = (v, most) => Math.max(0, Math.min(most, Math.round(v)));
    const square = [near(r, size - 1), near(c, size - 1)];
    const inside = Math.max(Math.abs(r - square[0]), Math.abs(c - square[1])) < 0.36;
    const cell = cellIndex(game.pos, ...square);
    if (inside && walksFor(game.pos, game.pos.turn).includes(cell)) return { walk: cell };
    return { slot: { r: near(r - 0.5, size - 2), c: near(c - 0.5, size - 2) }, inside };
}

// ---------------------------------------------------------------------------
// Moving
// ---------------------------------------------------------------------------

/** Shows a move being made. With no move, everything is put straight in place. */
function animate(side, from, move) {
    motion = move && !still.matches ? { side, from, move, start: performance.now() } : null;
    if (motion) requestAnimationFrame(nextFrame);
}

function nextFrame() {
    if (motion && performance.now() - motion.start > 260) motion = null;
    draw();
    if (motion) requestAnimationFrame(nextFrame);
}

/** How far through the last move we are, from 0 to 1, easing to a stop. */
function progress() {
    const t = Math.min(1, Math.max(0, (performance.now() - motion.start) / 260));
    return 1 - (1 - t) ** 3;
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function fillRound(x, y, w, h, radius, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
}

function drawSquares() {
    const { size } = game.pos;
    const w = pitch() * (1 - GAP);
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            const { x, y } = squareCentre(r, c);
            const plain = (r + c) % 2 ? INK.square : INK.shade;
            const home = r === 0 ? INK.home[YOU] : r === size - 1 ? INK.home[THEM] : plain;
            fillRound(x - w / 2, y - w / 2, w, w, w * 0.12, home);
        }
    }
}

/** Runs `paint` with the origin in the middle of a hedge and x along its length. */
function alongHedge({ r, c, o }, paint) {
    const { x, y } = slotCentre(r, c);
    ctx.save();
    ctx.translate(x, y);
    if (o === 'v') ctx.rotate(Math.PI / 2);
    paint(pitch() * (2 - GAP), pitch() * GAP);
    ctx.restore();
}

function drawHedge(hedge, grown = 1) {
    const [dark, light] = hedge.by < 0 ? INK.old : INK.hedge;
    alongHedge(hedge, (length, width) => {
        ctx.scale(grown, 1);
        const leaves = 9;
        const each = length / leaves;
        // Thorns first, so that they stick out from behind the leaves.
        ctx.strokeStyle = dark;
        ctx.lineWidth = Math.max(1, width * 0.14);
        ctx.beginPath();
        for (let i = 0; i < leaves; i++) {
            const x = -length / 2 + each * (i + 0.5);
            const up = i % 2 ? 1 : -1;
            ctx.moveTo(x, 0);
            ctx.lineTo(x + each * 0.35, up * width * 1.05);
        }
        ctx.stroke();
        fillRound(-length / 2, -width / 2, length, width, width / 2, dark);
        ctx.fillStyle = dark;
        ctx.beginPath();
        for (let i = 0; i < leaves; i++) {
            const x = -length / 2 + each * (i + 0.5);
            ctx.moveTo(x + each * 0.55, 0);
            ctx.ellipse(x, 0, each * 0.55, width * 0.68, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.fillStyle = light;
        ctx.beginPath();
        for (let i = 0; i < leaves; i++) {
            const x = -length / 2 + each * (i + 0.4);
            const y = width * (i % 2 ? 0.16 : -0.2);
            ctx.moveTo(x + each * 0.26, y);
            ctx.ellipse(x, y, each * 0.26, width * 0.2, 0.5, 0, Math.PI * 2);
        }
        ctx.fill();
    });
}

/** A hedge not yet planted: a plain bar, dashed when it is not allowed, so that colour is not the only sign. */
function drawOutline(hedge, colour, allowed) {
    alongHedge(hedge, (length, width) => {
        const w = Math.max(6, width * 1.1);
        ctx.setLineDash(allowed ? [] : [w, w * 0.7]);
        ctx.lineWidth = w;
        ctx.strokeStyle = colour;
        ctx.beginPath();
        ctx.moveTo(-length / 2, 0);
        ctx.lineTo(length / 2, 0);
        ctx.stroke();
    });
}

/** A traveller seen from in front: a cloak, a head with a covering, and a staff. */
function drawTraveller(side) {
    const { pos } = game;
    let { x, y } = squareCentre(...cellPlace(pos, pos.at[side]));
    if (motion && motion.side === side && motion.move.walk !== undefined) {
        const from = squareCentre(...cellPlace(pos, motion.from));
        const t = progress();
        x = from.x + (x - from.x) * t;
        y = from.y + (y - from.y) * t;
    }
    const u = pitch() / 60;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(u, u);
    if (game.state === 'playing' && pos.turn === side) {
        ctx.strokeStyle = INK.side[side];
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 23, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.fillStyle = 'rgba(60, 40, 10, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 17, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#6b4a24';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -13);
    ctx.lineTo(14, 17);
    ctx.stroke();

    ctx.fillStyle = INK.side[side];
    ctx.beginPath();
    ctx.moveTo(-11, 17);
    ctx.quadraticCurveTo(-10, -4, 0, -6);
    ctx.quadraticCurveTo(10, -4, 11, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = INK.cloak[side];
    ctx.fillRect(-2, -4, 4, 21);
    ctx.beginPath();
    ctx.arc(0, -9, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c98f62';
    ctx.beginPath();
    ctx.arc(0, -7.5, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/** The squares that may be walked to. */
function drawWalks() {
    const { pos } = game;
    for (const cell of walksFor(pos, pos.turn)) {
        const { x, y } = squareCentre(...cellPlace(pos, cell));
        const over = hover && hover.walk === cell;
        ctx.fillStyle = INK.side[pos.turn];
        ctx.globalAlpha = over ? 0.75 : 0.45;
        ctx.beginPath();
        ctx.arc(x, y, pitch() * (over ? 0.21 : 0.16), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function drawHint() {
    const { hint, pos } = game;
    if (hint.walk === undefined) {
        drawOutline(hint, INK.hint, true);
        return;
    }
    const { x, y } = squareCentre(...cellPlace(pos, hint.walk));
    ctx.strokeStyle = INK.hint;
    ctx.lineWidth = Math.max(3, pitch() * 0.08);
    ctx.beginPath();
    ctx.arc(x, y, pitch() * 0.3, 0, Math.PI * 2);
    ctx.stroke();
}

function draw() {
    const scale = canvas.width / viewSize;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = INK.soil;
    ctx.fillRect(0, 0, viewSize, viewSize);
    drawSquares();

    const { pos } = game;
    const mine = yourTurn();
    if (mine) drawWalks();
    pos.hedges.forEach((hedge, i) => {
        const growing = motion && motion.move.walk === undefined && i === pos.hedges.length - 1;
        drawHedge(hedge, growing ? progress() : 1);
    });
    drawTraveller(THEM);
    drawTraveller(YOU);
    if (!mine) return;
    if (game.hint) drawHint();
    const slot = ghost || (hover && hover.slot);
    if (slot) {
        const hedge = { ...slot, o: aim };
        const allowed = canPlant(pos, hedge);
        drawOutline(hedge, allowed ? INK.yes : INK.no, allowed);
    }
}
