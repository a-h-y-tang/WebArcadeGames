// Dots and Boxes: the field, drawn on a canvas `view.size` CSS pixels to a box.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const PAD = 0.22;        // the margin round the outermost dots, in boxes
const DRAW_MS = 220;     // how long a line, and then the boxes it closes, take to appear
const REACH = 0.52;      // how far from a line a press may land, in boxes

const COLOURS = { [BLUE]: ['#1d4fa8', '#7db4ff'], [RED]: ['#8f1f1a', '#ff8674'] };
const GROUND = { [BLUE]: '#3f6f8f', [RED]: '#8a4a33' };

const view = { size: 60 };
let hover = -1;          // the line under the mouse or finger
let cursor = -1;         // the line the arrow keys are on, once they are used
let motion = null;       // { line, start }: the line being drawn

/** Where a dot is, in CSS pixels on the canvas. */
const placeOf = (x, y) => [(x + PAD) * view.size, (y + PAD) * view.size];

/** The two ends of a line. */
function endsOf({ across, x, y }) {
    return [placeOf(x, y), across ? placeOf(x + 1, y) : placeOf(x, y + 1)];
}

function middleOf(i) {
    const [[x1, y1], [x2, y2]] = endsOf(game.board.lines[i]);
    return [(x1 + x2) / 2, (y1 + y2) / 2];
}

/** The line nearest to a place on the canvas, drawn or not, or -1 if none is near. */
function lineAt(x, y) {
    let best = -1;
    let least = REACH * view.size;
    game.board.lines.forEach((line, i) => {
        const [[x1, y1], [x2, y2]] = endsOf(line);
        const aside = Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(y1 - y, 0, y - y2));
        if (aside < least) { best = i; least = aside; }
    });
    return best;
}

// ---------------------------------------------------------------------------
// A line growing from dot to dot. The rules have already moved on, and nobody waits
// for it.
// ---------------------------------------------------------------------------

function animate(line) {
    if (calm.matches) return;
    motion = { line, start: performance.now() };
    requestAnimationFrame(moveOn);
}

function stopMotion() {
    motion = null;
}

function moveOn(now) {
    if (!motion) return;
    if (now - motion.start >= 2 * DRAW_MS) stopMotion();
    else requestAnimationFrame(moveOn);
    draw(now);
}

// ---------------------------------------------------------------------------

function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function oval(x, y, rx, ry, fill, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function stroke([x1, y1], [x2, y2], width, colour) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = width;
    ctx.strokeStyle = colour;
    ctx.stroke();
}

/** Blue's boxes hold a sheep and red's an ox, so that colour alone does not tell them apart. */
const ANIMALS = {
    [BLUE](x, y, r) {
        for (let k = 0; k < 9; k++) {
            const turn = (k * 2 * Math.PI) / 9;
            circle(x + Math.cos(turn) * r * 0.62, y + Math.sin(turn) * r * 0.55, r * 0.36, '#f7f3e8');
        }
        circle(x, y, r * 0.6, '#f7f3e8');
        for (const side of [-1, 1]) oval(x + side * r * 0.52, y + r * 0.02, r * 0.24, r * 0.12, '#4a4038', side * 0.35);
        oval(x, y + r * 0.2, r * 0.36, r * 0.48, '#5b5047');
        for (const side of [-1, 1]) circle(x + side * r * 0.15, y + r * 0.08, r * 0.07, '#ffffff');
        oval(x, y + r * 0.5, r * 0.12, r * 0.06, '#2b241f');
    },
    [RED](x, y, r) {
        ctx.lineWidth = r * 0.2;
        ctx.strokeStyle = '#f2e3bd';
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(x + side * r * 0.3, y - r * 0.5);
            ctx.quadraticCurveTo(x + side * r * 0.95, y - r * 0.5, x + side * r * 0.82, y - r * 0.98);
            ctx.stroke();
            oval(x + side * r * 0.68, y - r * 0.16, r * 0.3, r * 0.15, '#6e3417', side * 0.3);
        }
        oval(x, y - r * 0.05, r * 0.52, r * 0.68, '#a3552a');
        oval(x, y - r * 0.3, r * 0.14, r * 0.26, '#f2e3bd');
        oval(x, y + r * 0.52, r * 0.46, r * 0.32, '#e7bf9d');
        for (const side of [-1, 1]) {
            circle(x + side * r * 0.27, y - r * 0.06, r * 0.08, '#24130a');
            oval(x + side * r * 0.17, y + r * 0.5, r * 0.07, r * 0.1, '#6e3417');
        }
    },
};

/** What stands where there is no box. */
const GAPS = {
    water(x, y, s) {
        ctx.fillStyle = '#3f8fae';
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = s * 0.035;
        for (const [dx, dy] of [[-0.12, -0.15], [0.14, 0.14]]) {
            ctx.beginPath();
            ctx.arc(x + dx * s, y + dy * s, s * 0.14, 0.2 * Math.PI, 0.8 * Math.PI);
            ctx.stroke();
        }
    },
    tree(x, y, s) {
        circle(x + s * 0.03, y + s * 0.05, s * 0.32, 'rgba(0, 0, 0, 0.25)');
        for (const [dx, dy] of [[-0.12, 0.05], [0.12, 0.05], [0, -0.1]]) circle(x + dx * s, y + dy * s, s * 0.19, '#2f5426');
        for (const [dx, dy] of [[-0.14, 0], [0.08, 0], [-0.03, -0.14]]) circle(x + dx * s, y + dy * s, s * 0.09, '#6b9a50');
    },
    stone(x, y, s) {
        for (const [dx, dy, r, colour] of [[0.03, 0.06, 0.3, 'rgba(0, 0, 0, 0.3)'], [0, 0, 0.29, '#8b8b84'], [-0.05, -0.06, 0.19, '#b4b3aa']]) {
            circle(x + dx * s, y + dy * s, r * s, colour);
        }
    },
    well(x, y, s) {
        circle(x + s * 0.03, y + s * 0.05, s * 0.32, 'rgba(0, 0, 0, 0.3)');
        circle(x, y, s * 0.31, '#a39a87');
        for (let k = 0; k < 8; k++) {
            const turn = (k * Math.PI) / 4;
            stroke([x + Math.cos(turn) * s * 0.2, y + Math.sin(turn) * s * 0.2],
                [x + Math.cos(turn) * s * 0.3, y + Math.sin(turn) * s * 0.3], s * 0.02, '#6d6555');
        }
        circle(x, y, s * 0.2, '#22566b');
        circle(x - s * 0.05, y - s * 0.06, s * 0.05, '#7cc0d6');
    },
    tent(x, y, s) {
        const shape = (fill, ...points) => {
            ctx.beginPath();
            for (const [dx, dy] of points) ctx.lineTo(x + dx * s, y + dy * s);
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
        };
        shape('rgba(0, 0, 0, 0.25)', [-0.28, 0.24], [0.36, 0.3], [0.36, 0.24], [0, -0.1]);
        shape('#c9a36b', [0, -0.28], [-0.32, 0.24], [0.32, 0.24]);
        shape('#a37c48', [0, -0.28], [0.12, 0.24], [0.32, 0.24]);
        shape('#4a3218', [0, -0.05], [-0.1, 0.24], [0.1, 0.24]);
    },
};

/** Grass, with a tint and an animal in each box that is closed. `shown` grows boxes just closed from 0 to 1. */
function drawGround(shown) {
    const { board, pos } = game;
    const s = view.size;
    ctx.fillStyle = '#49773a';
    ctx.fillRect(0, 0, (board.cols + 2 * PAD) * s, (board.rows + 2 * PAD) * s);
    const gaps = new Set(Array.from({ length: board.rows * board.cols }, (_, n) => n));
    board.boxes.forEach(([x, y], b) => {
        gaps.delete(y * board.cols + x);
        const [left, top] = placeOf(x, y);
        ctx.fillStyle = (x + y) % 2 ? '#578a45' : '#5f954b';
        ctx.fillRect(left, top, s, s);
        const owner = pos.boxes[b];
        const grown = motion && board.lines[motion.line].boxes.includes(b) ? shown : 1;
        if (!owner || !grown) return;
        const half = (s / 2) * grown;
        ctx.fillStyle = GROUND[owner];
        ctx.fillRect(left + s / 2 - half, top + s / 2 - half, 2 * half, 2 * half);
        ANIMALS[owner](left + s / 2, top + s / 2, s * 0.3 * grown);
    });
    for (const n of gaps) {
        const [left, top] = placeOf(n % board.cols, Math.floor(n / board.cols));
        GAPS[game.gap](left + s / 2, top + s / 2, s);
    }
}

/** A fence between two dots: a dark rail with a light one along it, and a glow if it is the last one drawn. */
function drawFence(i, grown) {
    const s = view.size;
    const [from, to] = endsOf(game.board.lines[i]);
    const end = from.map((v, k) => v + (to[k] - v) * grown);
    const [dark, light] = COLOURS[game.pos.lines[i]];
    if (i === game.last) stroke(from, end, s * 0.24, 'rgba(255, 244, 204, 0.75)');
    stroke(from, end, s * 0.15, dark);
    stroke(from, end, s * 0.07, light);
}

function draw(now = performance.now()) {
    const { board, pos } = game;
    const s = view.size;
    const scale = canvas.width / ((board.cols + 2 * PAD) * s);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    const age = motion ? (now - motion.start) / DRAW_MS : 2;
    const part = (from) => Math.min(1, Math.max(0, age - from));

    drawGround(part(1));
    ctx.setLineDash([s * 0.001, s * 0.125]);
    board.lines.forEach((line, i) => {
        if (!pos.lines[i]) stroke(...endsOf(line), s * 0.045, 'rgba(255, 255, 255, 0.5)');
    });
    ctx.setLineDash([]);

    const ready = yourTurn();
    const mark = (i, width, colour) => stroke(...endsOf(board.lines[i]), s * width, colour);
    if (ready && game.hint >= 0) mark(game.hint, 0.17, '#ffd23f');
    pos.lines.forEach((owner, i) => {
        if (owner) drawFence(i, motion && motion.line === i ? part(0) : 1);
    });
    if (ready && hover >= 0 && !pos.lines[hover]) mark(hover, 0.13, COLOURS[pos.turn][1]);
    if (ready && cursor >= 0) {
        mark(cursor, 0.2, '#ffffff');
        mark(cursor, 0.1, '#1b2b14');
    }
    for (const line of board.lines) for (const [x, y] of endsOf(line)) circle(x, y, s * 0.1, '#3a2a18');
    for (const line of board.lines) for (const [x, y] of endsOf(line)) circle(x, y, s * 0.065, '#fff6dc');
}
