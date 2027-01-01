// Chain Reaction: the field, drawn on a canvas `view.size` CSS pixels to a plot.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const LONGEST_MS = 3000; // however many rounds of bursts there are
const SWELL = 0.3;       // the share of a round before the flowers fly

const view = { size: 60 };
let cursor = -1;         // the plot the arrow keys are on, once they are used
let motion = null;       // { start, ms, step, waves, stages }: the bursts being shown

const plotSize = () => view.size;

/** The middle of a plot, in CSS pixels on the canvas. */
function middleOf(i) {
    const [x, y] = game.board.plots[i];
    return [(x + 0.5) * view.size, (y + 0.5) * view.size];
}

/** The plot at a place on the canvas, or -1. */
function plotAt(x, y) {
    const [col, row] = [Math.floor(x / view.size), Math.floor(y / view.size)];
    return game.board.plots.findIndex((p) => p[0] === col && p[1] === row);
}

// ---------------------------------------------------------------------------
// Bursts. The rules have already played them out; this only shows them.
// ---------------------------------------------------------------------------

/** Shows the bursts set off by planting in plot i. Returns how many ms it will take. */
function animate(before, i, waves) {
    stopMotion();
    if (!waves.length || !pace.wave || calm.matches) return 0;
    const planted = before.slice();
    planted[i] += sideToMove(before);
    const ms = Math.min(pace.wave, LONGEST_MS / waves.length);
    motion = { start: performance.now(), ms, step: 0, waves, stages: [planted, ...waves.map((w) => w.pos)] };
    requestAnimationFrame(moveOn);
    return ms * waves.length;
}

/** How many ms of bursts are still to be shown. */
function motionLeft() {
    if (!motion) return 0;
    return Math.max(0, motion.start + motion.ms * motion.waves.length - performance.now());
}

function stopMotion() {
    motion = null;
}

function moveOn(now) {
    if (!motion) return;
    const step = Math.max(0, Math.floor((now - motion.start) / motion.ms));
    if (step >= motion.waves.length) {
        stopMotion();
        render();
        return;
    }
    if (step !== motion.step) {
        motion.step = step;
        renderCounts();
    }
    draw(now);
    requestAnimationFrame(moveOn);
}

/** The position on the screen, which during bursts is behind the real one. */
const shownPosition = () => (motion ? motion.stages[motion.step] : game.pos);

// ---------------------------------------------------------------------------

function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

/** A filled square with round corners, `inset` in from the edge of its cell. */
function patch(col, row, inset, fill) {
    const s = view.size;
    ctx.beginPath();
    ctx.roundRect(col * s + inset, row * s + inset, s - 2 * inset, s - 2 * inset, s * 0.16);
    ctx.fillStyle = fill;
    ctx.fill();
}

function outline(i, colour, inset) {
    const [col, row] = game.board.plots[i];
    const s = view.size;
    ctx.beginPath();
    ctx.roundRect(col * s + inset, row * s + inset, s - 2 * inset, s - 2 * inset, s * 0.14);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.stroke();
}

function petals(x, y, r, count, length, width, colour) {
    ctx.fillStyle = colour;
    for (let k = 0; k < count; k++) {
        const turn = (k * 2 * Math.PI) / count + Math.PI / 4;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(turn) * r * 0.5, y + Math.sin(turn) * r * 0.5, r * length, r * width, turn, 0, Math.PI * 2);
        ctx.fill();
    }
}

/** A red poppy or a blue cornflower. They differ in shape as well as colour. */
function drawFlower(x, y, r, side) {
    if (side === RED) {
        petals(x, y, r, 4, 0.54, 0.56, '#d9302c');
        petals(x, y, r, 4, 0.36, 0.34, '#ff6a55');
        circle(x, y, r * 0.3, '#2a1217');
        circle(x, y, r * 0.12, '#c9d489');
    } else {
        petals(x, y, r, 8, 0.52, 0.18, '#4f8dff');
        petals(x, y, r, 8, 0.34, 0.1, '#b9d6ff');
        circle(x, y, r * 0.28, '#3a2a8c');
        circle(x, y, r * 0.12, '#d9c7ff');
    }
}

const PLACES_IN_PLOT = [
    [[0, 0]],
    [[-0.2, 0], [0.2, 0]],
    [[0, -0.16], [-0.2, 0.15], [0.2, 0.15]],
    [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.15], [0.19, 0.15]],
];

function drawFlowers(i, count, side, swell) {
    if (!count) return;
    const [x, y] = middleOf(i);
    const s = view.size;
    const spots = PLACES_IN_PLOT[Math.min(count, PLACES_IN_PLOT.length) - 1];
    const r = s * (count === 1 ? 0.23 : 0.17) * swell;
    for (const [dx, dy] of spots) drawFlower(x + dx * s, y + (dy - 0.06) * s, r, side);
}

/** One dot for each flower the plot needs to burst, filled for those it has. */
function drawDots(i, count) {
    const [x, y] = middleOf(i);
    const s = view.size;
    const needs = game.board.near[i].length;
    for (let k = 0; k < needs; k++) {
        circle(x + (k - (needs - 1) / 2) * s * 0.13, y + s * 0.36, s * 0.036, k < count ? '#ffe9a8' : 'rgba(255, 255, 255, 0.22)');
    }
}

const GAPS = {
    water(x, y, s) {
        ctx.fillStyle = '#3f8fae';
        ctx.fillRect(x - s / 2 - 0.5, y - s / 2 - 0.5, s + 1, s + 1);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = s * 0.035;
        for (const [dx, dy] of [[-0.12, -0.15], [0.14, 0.16]]) {
            ctx.beginPath();
            ctx.arc(x + dx * s, y + dy * s, s * 0.14, 0.2 * Math.PI, 0.8 * Math.PI);
            ctx.stroke();
        }
    },
    tree(x, y, s) {
        circle(x + s * 0.03, y + s * 0.06, s * 0.36, 'rgba(0, 0, 0, 0.25)');
        for (const [dx, dy] of [[-0.14, 0.06], [0.14, 0.06], [0, -0.12]]) circle(x + dx * s, y + dy * s, s * 0.22, '#4d6b3c');
        for (const [dx, dy] of [[-0.17, 0], [0.1, 0], [-0.03, -0.17]]) circle(x + dx * s, y + dy * s, s * 0.11, '#8aa66b');
    },
    grass(x, y, s) {
        ctx.strokeStyle = '#7fae58';
        ctx.lineWidth = s * 0.04;
        for (const [dx, dy] of [[-0.22, -0.08], [0.16, -0.2], [0.02, 0.24]]) {
            ctx.beginPath();
            for (const lean of [-0.08, 0, 0.08]) {
                ctx.moveTo(x + dx * s, y + dy * s);
                ctx.lineTo(x + (dx + lean) * s, y + (dy - 0.14) * s);
            }
            ctx.stroke();
        }
    },
    stone(x, y, s) {
        for (const [dx, dy, r, colour] of [[0.04, 0.08, 0.34, 'rgba(0, 0, 0, 0.3)'], [0, 0, 0.33, '#8b8b84'], [-0.06, -0.07, 0.22, '#b4b3aa']]) {
            circle(x + dx * s, y + dy * s, r * s, colour);
        }
    },
};

function drawGround(pos) {
    const { board } = game;
    const s = view.size;
    ctx.fillStyle = '#4f7d3a';
    ctx.fillRect(0, 0, board.cols * s, board.rows * s);
    ctx.lineCap = 'round';
    for (let row = 0; row < board.rows; row++) {
        for (let col = 0; col < board.cols; col++) {
            const i = board.plots.findIndex((p) => p[0] === col && p[1] === row);
            if (i < 0) {
                GAPS[game.gap]((col + 0.5) * s, (row + 0.5) * s, s);
                continue;
            }
            patch(col, row, s * 0.045, '#33210f');
            patch(col, row, s * 0.075, Math.abs(pos[i]) === board.near[i].length - 1 ? '#7a5426' : '#4c3219');
        }
    }
}

function draw(now = performance.now()) {
    const scale = canvas.width / (view.size * game.board.cols);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const pos = shownPosition();
    const s = view.size;
    const burst = motion ? motion.waves[motion.step].burst : [];
    const t = motion ? Math.min(1, Math.max(0, (now - motion.start) / motion.ms - motion.step)) : 0;
    const flying = t > SWELL;

    drawGround(pos);
    pos.forEach((v, i) => {
        const bursting = burst.includes(i);
        const count = Math.abs(v) - (bursting && flying ? game.board.near[i].length : 0);
        drawFlowers(i, count, Math.sign(v), bursting && !flying ? 1 + t : 1);
        drawDots(i, count);
    });
    if (flying) {
        const way = (t - SWELL) / (1 - SWELL);
        for (const b of burst) {
            const [bx, by] = middleOf(b);
            for (const n of game.board.near[b]) {
                const [nx, ny] = middleOf(n);
                drawFlower(bx + (nx - bx) * way, by + (ny - by) * way, s * 0.19, Math.sign(pos[b]));
            }
        }
    }

    if (game.last >= 0) outline(game.last, '#f3e6c4', s * 0.075);
    if (!yourTurn()) return;
    if (game.hint >= 0) outline(game.hint, '#ffd23f', s * 0.05);
    if (cursor >= 0) outline(cursor, '#9fe8ff', s * 0.12);
}
