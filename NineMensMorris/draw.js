// Nine Men's Morris: the board, drawn on a canvas `viewSize` CSS pixels square.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const SLIDE_MS = 260;

let viewSize = 400;
let cursor = -1;       // the point the arrow keys are on, once they are used
let motion = null;     // { start, from, to, take }: the turn being drawn

/** The distance between two grid steps. Half a step is left around the edge. */
const gap = () => viewSize / (game.board.span + 1);

function pointAt(i) {
    const [x, y] = game.board.points[i];
    return [(x + 0.5) * gap(), (y + 0.5) * gap()];
}

/** The board point drawn nearest to a place on the canvas, or -1. */
function pointNear(x, y) {
    const [gx, gy] = [Math.floor(x / gap()), Math.floor(y / gap())];
    return game.board.points.findIndex((p) => p[0] === gx && p[1] === gy);
}

/** Slides a stone in and fades out the one it takes. Null stops any motion. */
function animate(turn) {
    motion = null;
    if (!turn || calm.matches) return;
    motion = { ...turn, start: performance.now() };
    requestAnimationFrame(moveOn);
}

function moveOn(now) {
    if (!motion) return;
    if (now - motion.start >= SLIDE_MS) motion = null;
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

function ring(x, y, r, colour, width, dash = []) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.setLineDash(dash);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
}

/** The stone slab, with the lines cut into it. */
function drawSlab(s) {
    const slab = ctx.createLinearGradient(0, 0, viewSize, viewSize);
    slab.addColorStop(0, '#dccfae');
    slab.addColorStop(1, '#b9a67d');
    ctx.fillStyle = slab;
    ctx.fillRect(0, 0, viewSize, viewSize);

    ctx.lineCap = 'round';
    // A light edge just below each dark line makes it look cut in.
    for (const [shift, colour, width] of [[0.03, 'rgba(255, 250, 230, 0.75)', 0.08], [0, '#5d4c30', 0.07]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = s * width;
        for (const line of game.board.lines) {
            const [ax, ay] = pointAt(line[0]), [bx, by] = pointAt(line.at(-1));
            ctx.beginPath();
            ctx.moveTo(ax + shift * s, ay + shift * s);
            ctx.lineTo(bx + shift * s, by + shift * s);
            ctx.stroke();
        }
    }
    game.board.points.forEach((_, i) => circle(...pointAt(i), s * 0.1, '#5d4c30'));
}

function drawStone(x, y, r, side) {
    const [edge, low, high] = side === WHITE ? ['#8d8064', '#e2dac5', '#fffdf5'] : ['#0b0d12', '#1d222c', '#566073'];
    circle(x + r * 0.08, y + r * 0.14, r, 'rgba(50, 36, 14, 0.4)');
    circle(x, y, r, edge);
    const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    shine.addColorStop(0, high);
    shine.addColorStop(1, low);
    circle(x, y, r * 0.93, shine);
}

/** A ring that shows up on the slab and on stones of either colour. */
function mark(i, r, colour) {
    ring(...pointAt(i), r, '#2a1f0c', r * 0.24);
    ring(...pointAt(i), r, colour, r * 0.13);
}

function drawStones(now, s) {
    const t = motion ? Math.min(1, Math.max(0, (now - motion.start) / SLIDE_MS)) : 1;
    const r = s * 0.36;
    shownCells().forEach((side, i) => {
        if (side === EMPTY) return;
        const [x, y] = pointAt(i);
        if (motion && i === motion.to && motion.from >= 0) {
            const [fx, fy] = pointAt(motion.from);
            const ease = 1 - (1 - t) ** 3;
            drawStone(fx + (x - fx) * ease, fy + (y - fy) * ease, r, side);
        } else {
            drawStone(x, y, r, side);
        }
    });
    if (motion && motion.take >= 0) {
        ctx.globalAlpha = 1 - t;
        drawStone(...pointAt(motion.take), r, game.pos.turn); // the side that lost it plays next
        ctx.globalAlpha = 1;
    }
}

function draw(now = performance.now()) {
    const s = gap();
    ctx.setTransform(canvas.width / viewSize, 0, 0, canvas.width / viewSize, 0, 0);
    drawSlab(s);
    drawStones(now, s);

    if (game.last) {
        circle(...pointAt(game.last.to), s * 0.08, '#d9862b');
        if (game.last.take >= 0) ring(...pointAt(game.last.take), s * 0.3, '#a3341f', s * 0.05, [s * 0.1, s * 0.1]);
    }
    if (!yourTurn()) return;

    if (game.draft) {
        for (const i of targets()) mark(i, s * 0.4, '#ff8f70');
    } else if (game.selected >= 0) {
        mark(game.selected, s * 0.4, '#ffe08a');
        for (const i of targets()) circle(...pointAt(i), s * 0.17, '#2e6b46');
    }
    if (game.hint) {
        const { from, to, take } = game.hint;
        for (const i of game.draft ? [take] : from < 0 ? [to] : [from, to]) mark(i, s * 0.43, '#8fd8ff');
    }
    if (cursor >= 0 && cursor < game.board.points.length) {
        const [x, y] = pointAt(cursor);
        for (const [colour, width] of [['#2a1f0c', 0.09], ['#ffffff', 0.045]]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = s * width;
            ctx.strokeRect(x - s * 0.46, y - s * 0.46, s * 0.92, s * 0.92);
        }
    }
}
