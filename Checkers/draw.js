// Checkers: the board, drawn on a canvas `viewSize` CSS pixels square.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const CLR = {
    red: ['#7f1414', '#c52a2a', '#f26d5f'],
    black: ['#05070a', '#1d222c', '#566073'],
    crown: '#ffd75e',
    chosen: '#ffe08a',
    target: '#8cf0a4',
    hint: '#8fd8ff',
    must: '#ffb15c',
};

let viewSize = 400;
let cursor = -1;       // the square the arrow keys are on, once they are used
let motion = null;     // the turn being drawn: { start, piece, stops, gone }

const gap = () => viewSize / SIZE;
const centreOf = (i) => [(colOf(i) + 0.5) * gap(), (rowOf(i) + 0.5) * gap()];

/** The dark square at a place on the canvas, or -1. */
const squareNear = (x, y) => squareAt(Math.floor(y / gap()), Math.floor(x / gap()));

/**
 * Moves a piece along a turn just played, from the square `done` steps into it,
 * and lifts each piece it jumps as it goes over. Null stops any motion.
 */
function animate(turn, done = 0) {
    motion = null;
    if (!turn || calm.matches || !pace.hop) return;
    const before = game.past.length && !game.draft ? game.past.at(-1).cells : game.pos.cells;
    motion = {
        start: performance.now(),
        piece: before[turn.from],
        stops: [turn.from, ...turn.path].slice(done),
        gone: turn.takes.slice(done).map((i) => [i, before[i]]),
    };
    requestAnimationFrame(moveOn);
}

function moveOn(now) {
    if (!motion) return;
    if (now - motion.start >= pace.hop * (motion.stops.length - 1)) motion = null;
    draw(now);
    if (motion) requestAnimationFrame(moveOn);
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

/** A ring that shows up on the board and on pieces of either colour. */
function mark(i, colour) {
    const s = gap();
    ring(...centreOf(i), s * 0.43, '#1b120a', s * 0.1);
    ring(...centreOf(i), s * 0.43, colour, s * 0.055);
}

function drawBoard(s) {
    const [light, dark] = TABLES[shownTable() - 1].wood;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, viewSize, viewSize);
    ctx.fillStyle = dark;
    for (let i = 0; i < SQUARES; i++) ctx.fillRect(colOf(i) * s, rowOf(i) * s, s, s);
    // Where the last piece came from and went to.
    if (!game.last) return;
    ctx.fillStyle = 'rgba(255, 226, 130, 0.28)';
    for (const i of [game.last.from, game.last.path.at(-1)]) ctx.fillRect(colOf(i) * s, rowOf(i) * s, s, s);
}

function drawPiece(x, y, piece, alpha = 1) {
    const r = gap() * 0.37;
    const [edge, low, high] = sideOf(piece) === RED ? CLR.red : CLR.black;
    ctx.globalAlpha = alpha;
    circle(x + r * 0.06, y + r * 0.14, r, 'rgba(0, 0, 0, 0.4)');
    circle(x, y, r, edge);
    const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    shine.addColorStop(0, high);
    shine.addColorStop(1, low);
    circle(x, y, r * 0.93, shine);
    ring(x, y, r * 0.93, 'rgba(255, 255, 255, 0.22)', r * 0.05);
    if (isKing(piece)) drawCrown(x, y, r * 0.58);
    else ring(x, y, r * 0.6, 'rgba(255, 255, 255, 0.22)', r * 0.09);
    ctx.globalAlpha = 1;
}

/** Drawn rather than written, as not every phone has a crown in its fonts. */
function drawCrown(x, y, w) {
    const points = [[-1, 0.62], [-1, -0.42], [-0.48, 0.05], [0, -0.72], [0.48, 0.05], [1, -0.42], [1, 0.62]];
    ctx.beginPath();
    for (const [dx, dy] of points) ctx.lineTo(x + dx * w, y + dy * w);
    ctx.closePath();
    ctx.fillStyle = CLR.crown;
    ctx.fill();
}

function drawPieces(now) {
    const moving = motion && motion.stops.at(-1);
    shownCells().forEach((piece, i) => {
        if (piece !== EMPTY && !(motion && i === moving)) drawPiece(...centreOf(i), piece);
    });
    if (!motion) return;

    const { start, piece, stops, gone } = motion;
    const t = Math.min(stops.length - 1, Math.max(0, (now - start) / pace.hop));
    const step = Math.min(stops.length - 2, Math.floor(t)), part = t - step;
    gone.forEach(([i, victim], k) => {
        const alpha = k < step ? 0 : k === step ? 1 - part : 1;
        if (alpha > 0) drawPiece(...centreOf(i), victim, alpha);
    });
    const [ax, ay] = centreOf(stops[step]), [bx, by] = centreOf(stops[step + 1]);
    const ease = part * part * (3 - 2 * part);
    const lift = gone.length ? Math.sin(part * Math.PI) * gap() * 0.14 : 0;
    drawPiece(ax + (bx - ax) * ease, ay + (by - ay) * ease - lift, piece);
}

function draw(now = performance.now()) {
    const s = gap();
    ctx.setTransform(canvas.width / viewSize, 0, 0, canvas.width / viewSize, 0, 0);
    drawBoard(s);
    drawPieces(now);
    if (!yourTurn() || motion) return;

    const at = game.draft ? game.draft.path.at(-1) : game.selected;
    if (at < 0) {
        for (const i of jumpers()) mark(i, CLR.must);
    } else {
        mark(at, CLR.chosen);
        const next = new Set(openTurns().map((t) => t.path[stepsDone()]));
        for (const i of targets()) {
            const r = s * (next.has(i) ? 0.17 : 0.1); // small further along a jump
            circle(...centreOf(i), r + s * 0.03, '#1b120a');
            circle(...centreOf(i), r, CLR.target);
        }
    }
    if (game.hint) {
        for (const i of [game.hint.from, ...game.hint.path].slice(stepsDone())) mark(i, CLR.hint);
    }
    if (cursor >= 0) {
        const [x, y] = centreOf(cursor);
        for (const [colour, width] of [['#1b120a', 0.1], ['#ffffff', 0.05]]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = s * width;
            ctx.strokeRect(x - s * 0.45, y - s * 0.45, s * 0.9, s * 0.9);
        }
    }
}
