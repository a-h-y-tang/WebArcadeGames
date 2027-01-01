// On His Way Rejoicing: the picture. Reads what game.js keeps and never changes it.
// Everything is drawn in the units of the board, seen from straight above.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const INK = '#3b2a1c';
const ROW = 66;              // units of road between two things beside it
const TAU = Math.PI * 2;

/** A number from 0 to 1 that is always the same for the same whole a and b. */
function hash(a, b) {
    let t = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 0x9e37, 0x165667b1);
    t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
    return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

// --- shapes ------------------------------------------------------------------

function paint(fill, line = null, width = 1.2) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
}

function oval(x, y, rx, ry, fill, line) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    paint(fill, line);
}

function box(x, y, w, h, r, fill, line) {
    ctx.beginPath();
    if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, r);
    } else { // Safari before 16
        ctx.moveTo(x + w / 2, y);
        for (const [x1, y1, x2, y2] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) ctx.arcTo(x1, y1, x2, y2, r);
        ctx.closePath();
    }
    paint(fill, line);
}

function lines(points, colour, width = 1.5) {
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of points) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
    }
    ctx.lineCap = 'round';
    paint(null, colour, width);
}

/** Draws something around its own middle, turned half round if it comes the other way. */
function at(x, y, turn, draw, ...rest) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    draw(...rest);
    ctx.restore();
}

// --- those on the road, all facing up the board -------------------------------

/** Four legs that reach out in turn. `pace` goes up with the road. */
function legs(x, y, half, length, pace, colour) {
    const swing = Math.sin(pace) * 4;
    lines([
        [x - half, y - length, x - half - 1, y - length - 4 - swing],
        [x + half, y - length, x + half + 1, y - length - 4 + swing],
        [x - half, y + length, x - half - 1, y + length + 3 - swing],
        [x + half, y + length, x + half + 1, y + length + 3 + swing],
    ], colour, 3);
}

function horse(x, pace) {
    legs(x, -17, 4, 9, pace, '#b9a88f');
    lines([[x, -3, x + Math.sin(pace) * 2, 4]], '#8c7a63', 3.5);
    oval(x, -16, 7, 14, '#f4ecdd', INK);
    oval(x, -31.5, 4.2, 7, '#f4ecdd', INK);
    lines([[x, -36, x, -22]], '#8c7a63', 2.5);
}

function wheel(x, y, length, pace) {
    box(x - 3, y, 6, length, 2.5, '#6b4423', INK);
    const turn = ((pace * 5) % 8 + 8) % 8;
    for (let s = turn; s < length - 1; s += 8) lines([[x - 2, y + s, x + 2, y + s]], '#d9a441', 1.2);
}

function chariot(pace) {
    horse(-9.5, pace);
    horse(9.5, pace + 2);
    lines([[-15, -18, 15, -18]], '#7a4a22', 3.5);
    lines([[0, -18, 0, 10]], '#7a4a22', 3);
    lines([[-9, -30, -6, 16], [9, -30, -4, 16]], '#4c2f1a', 1);
    lines([[-20, 24, 20, 24]], '#4c2f1a', 3);
    wheel(-20, 12, 24, pace);
    wheel(20, 12, 24, pace);
    // The car: open behind, with a rounded rail in front.
    ctx.beginPath();
    ctx.moveTo(-15, 37);
    ctx.lineTo(-15, 16);
    ctx.quadraticCurveTo(-15, 5, 0, 5);
    ctx.quadraticCurveTo(15, 5, 15, 16);
    ctx.lineTo(15, 37);
    ctx.closePath();
    paint('#a8322a', '#f4b942', 2.5);
    // The driver, and the treasurer with the scroll of Isaiah open before him.
    oval(-7, 22, 6.5, 5, '#2f6a6b', INK);
    oval(-7, 21, 3.8, 4, '#5a3a24', INK);
    oval(7, 24, 7, 5.5, '#fbf3e2', INK);
    box(1.5, 12, 11, 6, 1, '#f3dfae', INK);
    oval(7, 23, 4, 4.2, '#4a2e1c', INK);
    ctx.beginPath();
    ctx.arc(7, 23, 4, Math.PI, 0, true);
    paint('#f4b942');
}

function ox(x, pace) {
    legs(x, -15, 5, 9, pace, '#5d3c22');
    oval(x, -14, 8.5, 14, '#a06a3c', INK);
    oval(x, -29, 5, 6, '#8d5a31', INK);
    lines([[x - 4, -30, x - 8, -35], [x + 4, -30, x + 8, -35]], '#f0e4c8', 2.2);
}

function oxcart(pace) {
    ox(-10.5, pace);
    ox(10.5, pace + 2);
    lines([[-17, -21, 17, -21]], '#6b4423', 3.5);
    lines([[0, -21, 0, 6]], '#6b4423', 3);
    wheel(-20, 9, 24, pace);
    wheel(20, 9, 24, pace);
    box(-16, 3, 32, 35, 3, '#8d5f34', INK);
    for (const [x, y] of [[-7.5, 12], [7.5, 12], [-7.5, 28], [7.5, 28]]) {
        oval(x, y, 7, 7, '#d8a65a', INK);
        oval(x, y, 2.6, 2.6, '#9a6a32', INK);
    }
}

function camel(pace) {
    legs(0, 6, 7, 17, pace, '#a87f4c');
    oval(0, 8, 11, 25, '#d3a869', INK);
    lines([[0, -14, 0, -26]], INK, 9.5);
    lines([[0, -14, 0, -26]], '#d3a869', 7);
    oval(0, -32, 4.6, 7, '#d3a869', INK);
    lines([[-4, -28, -6, -26], [4, -28, 6, -26]], '#a87f4c', 2.5);
    box(-22, -6, 13, 28, 5, '#7d3f5c', INK);
    box(9, -6, 13, 28, 5, '#7d3f5c', INK);
    lines([[-22, 2, -9, 2], [-22, 14, -9, 14], [9, 2, 22, 2], [9, 14, 22, 14]], '#f4b942', 2);
    box(-10, -5, 20, 26, 5, '#2f7f86', INK);
    oval(0, 8, 6, 8, '#e4c184', INK);
}

function donkey(pace) {
    legs(0, 0, 5, 16, pace, '#6f675f');
    oval(0, 2, 9, 24, '#a39a90', INK);
    oval(0, -29, 5, 8.5, '#a39a90', INK);
    lines([[-3, -25, -9, -20], [3, -25, 9, -20]], '#6f675f', 3.5);
    lines([[0, 24, 0, 35]], '#6f675f', 2.5);
    box(-9, -12, 18, 26, 3, '#c9473a', INK);
    for (const x of [-14.5, 14.5]) {
        oval(x, 1, 8, 15, '#c08a45', INK);
        for (const [dx, dy, c] of [[-2, -7, '#7a2d4b'], [2, -2, '#8fa83a'], [-2, 3, '#7a2d4b'], [2, 8, '#8fa83a']]) oval(x + dx, 1 + dy, 3.2, 3.2, c);
    }
}

const TRAVELLERS = { oxcart, camel, donkey };

function shadow(x, y) {
    oval(x + CAR_W / 2 + 4, y + CAR_H / 2 + 4, CAR_W / 2, CAR_H / 2 - 2, 'rgba(50, 30, 10, 0.2)');
}

// --- what stands beside the road ----------------------------------------------

function palm() {
    for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * TAU) / 8);
        oval(9, 0, 9, 3, i % 2 ? '#4e8438' : '#629a45', '#31572a');
        ctx.restore();
    }
    oval(0, 0, 3, 3, '#8a5c2e');
}

function stone() {
    oval(-3, 2, 11, 8, '#a88e6d', '#7d6649');
    oval(-5, -1, 6, 4, '#c0a785');
    oval(9, 9, 5, 4, '#a88e6d', '#7d6649');
}

function scrub() {
    for (const [x, y] of [[-6, 0], [4, -5], [3, 6]]) oval(x, y, 6, 5, '#8c9150', '#666b35');
}

function reeds() {
    const blades = [];
    for (let i = -3; i <= 3; i++) blades.push([i * 2, 10, i * 4, -10 - 2 * (i % 2)]);
    lines(blades, '#5c8a3f', 2);
    lines([[-4, -9, -5, -13], [4, -9, 5, -13], [0, -9, 0, -14]], '#a8743c', 3);
}

function pool() {
    oval(0, 0, 15, 12, '#c9b787');
    oval(0, 0, 12, 9, '#4f9fb0', '#3a7f90');
    oval(-3, -2, 5, 2.5, '#8cc8d2');
}

function house() {
    box(-15, -14, 30, 28, 2, '#e6cfa0', '#96774a');
    box(-11, -10, 22, 20, 1, '#d5b981');
    box(2, -7, 7, 7, 1, '#6b4a2b');
}

function hut() {
    oval(0, 0, 15, 15, '#bb8f4c', '#7d5a2a');
    lines([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0, 0, 13 * Math.cos((i * TAU) / 8), 13 * Math.sin((i * TAU) / 8)]), '#94692f', 1.2);
    oval(0, 0, 3, 3, '#7d5a2a');
}

function tent() {
    box(-15, -12, 30, 24, 3, '#5a4338', INK);
    lines([[0, -12, 0, 12]], '#8d705d', 2);
    lines([[-15, -12, -18, -15], [15, -12, 18, -15], [-15, 12, -18, 15], [15, 12, 18, 15]], '#cbb48d', 1.2);
}

function jars() {
    for (const [x, y] of [[-7, -5], [6, -7], [0, 7]]) {
        oval(x, y, 6.5, 6.5, '#b9683b', '#79401f');
        oval(x, y, 2.5, 2.5, '#4a2817');
    }
}

function field() {
    box(-16, -22, 32, 44, 2, '#c9a53f', '#9a7b27');
    lines([-10, -3, 4, 11].map((x) => [x, -19, x, 19]), '#a88630', 2);
}

function sheep() {
    for (const [x, y] of [[-6, -9], [6, 0], [-5, 10]]) {
        oval(x, y - 6, 2.6, 3.5, '#4f4238');
        oval(x, y, 5.5, 6.5, '#fbf6ea', '#b7ab95');
    }
}

function pillar() {
    box(-10, -10, 20, 20, 1, '#cdb88c', '#8f7a50');
    oval(0, 0, 8, 8, '#eaddbb', '#8f7a50');
    oval(0, 0, 4, 4, '#d9c79c');
}

function pyramid() {
    box(-17, -17, 34, 34, 0, '#e0c283', '#93743d');
    ctx.beginPath();
    ctx.moveTo(17, -17);
    ctx.lineTo(0, 0);
    ctx.lineTo(17, 17);
    ctx.closePath();
    paint('#b8965a');
    lines([[-17, -17, 17, 17], [-17, 17, 17, -17]], '#93743d', 1);
}

function tower() {
    box(-15, -15, 30, 30, 1, '#c69a75', '#7c5336');
    box(-9, -9, 18, 18, 1, '#8d6142', '#7c5336');
    for (const x of [-15, -4, 7]) for (const y of [-17, 10]) box(x, y, 7, 7, 1, '#dbb692', '#7c5336');
}

function boat() {
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(9, -4, 0, 20);
    ctx.quadraticCurveTo(-9, -4, 0, -20);
    paint('#8d5f34', INK);
    ctx.beginPath();
    ctx.moveTo(-11, -3);
    ctx.quadraticCurveTo(0, -11, 11, -3);
    ctx.quadraticCurveTo(0, 0, -11, -3);
    paint('#f6ecd4', '#a5957a');
}

const SCENERY = {
    palm, stone, scrub, reeds, pool, house, hut, tent, jars, field, sheep, pillar, pyramid, tower,
};

// --- the road ------------------------------------------------------------------
// A point of the road is known by how far along the drive it is. The top of the
// board is at `distance`, and the bottom H units before it.

/** The ground of one stretch, between two heights on the board. */
function drawGround(p, top, bottom) {
    ctx.fillStyle = p.ground;
    ctx.fillRect(0, top, W, bottom - top);
    if (p.river) {
        ctx.fillStyle = '#3f8fa3';
        ctx.fillRect(ROAD_RIGHT + 6, top, W, bottom - top);
        ctx.fillStyle = '#8fa552';
        ctx.fillRect(ROAD_RIGHT + 3, top, 5, bottom - top);
    }
    ctx.fillStyle = p.rut;
    ctx.fillRect(ROAD_LEFT - 3, top, ROAD_RIGHT - ROAD_LEFT + 6, bottom - top);
    ctx.fillStyle = p.road;
    ctx.fillRect(ROAD_LEFT, top, ROAD_RIGHT - ROAD_LEFT, bottom - top);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = p.rut;
    for (let lane = 0; lane < LANES; lane++) {
        const middle = ROAD_LEFT + LANE_W * (lane + 0.5);
        for (const side of [-20, 16]) ctx.fillRect(middle + side, top, 4, bottom - top);
    }
    ctx.globalAlpha = 1;
}

/** Calls `each(row, y)` for every row of things, this far apart, now on the board. */
function rows(apart, margin, each) {
    for (let r = Math.floor((distance - H - margin) / apart); r * apart < distance + margin; r++) {
        each(r, distance - r * apart);
    }
}

function drawRoad() {
    const border = gone;    // the height at which this stretch meets the one before
    const before = level > startedAt ? PLACES[level - 2] : place();
    const placeAt = (y) => (y <= border ? place() : before);
    drawGround(place(), 0, Math.min(H, border));
    if (border < H) drawGround(before, border, H);

    rows(50, 20, (r, y) => {
        // Small stones between the lanes, and pebbles anywhere.
        for (let lane = 1; lane < LANES; lane++) oval(ROAD_LEFT + LANE_W * lane, y, 3, 6 + 3 * hash(r, lane), 'rgba(120, 90, 50, 0.45)');
        for (let i = 0; i < 4; i++) oval(W * hash(r, 20 + i), y + 50 * hash(r, 30 + i), 1.6, 1.6, 'rgba(90, 65, 35, 0.28)');
    });

    rows(ROW, 30, (r, y) => {
        const p = placeAt(y);
        for (const side of [0, 1]) {
            const x = side ? W - 18 : 18;
            if (side && p.river) {
                if (hash(r, 7) < 0.25) at(x + 2, y, 0, boat);
                else lines([[x - 8, y, x - 2, y - 2], [x - 2, y - 2, x + 4, y], [x + 2, y + 22, x + 10, y + 20]], '#8cc8d2', 1.6);
            } else if (hash(r, side) < 0.85) {
                at(x + 3 * hash(r, 4 + side) - 1.5, y, 0, SCENERY[p.sides[Math.floor(hash(r, 2 + side) * p.sides.length)]]);
            }
        }
    });

    if (border < H && before !== place()) {
        lines([[ROAD_LEFT, border, ROAD_RIGHT, border]], 'rgba(120, 90, 50, 0.6)', 3);
        for (const x of [ROAD_LEFT - 8, ROAD_RIGHT + 8]) box(x - 7, border - 11, 14, 20, 6, '#efe6d2', '#7d6649');
    }
}

/** Dust behind the wheels. */
function drawDust() {
    for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
            const age = ((distance / 26 + i) % 4) / 4;
            oval(player.x + CAR_W / 2 + side * (19 + 5 * age), player.y + CAR_H + 20 * age - 2, 3 + 5 * age, 3 + 4 * age, `rgba(250, 235, 200, ${0.55 * (1 - age)})`);
        }
    }
}

function drawCart(c) {
    at(c.x + c.w / 2, c.y + c.h / 2, Math.PI, TRAVELLERS[c.kind], distance / 30 + c.x);
}

// --- words ---------------------------------------------------------------------

/** How many units of the board a CSS pixel is. */
const unit = () => W / (canvas.clientWidth || W);

function drawNote() {
    if (!note) return;
    ctx.save();
    ctx.globalAlpha = clamp(note.t / 400, 0, 1);
    ctx.font = `600 ${Math.max(20, 13 * unit())}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = Math.min(W - 40, ctx.measureText(note.text).width) + 32;
    box((W - width) / 2, 66, width, 46, 10, 'rgba(16, 35, 42, 0.86)', '#f4b942');
    ctx.fillStyle = '#fbf3e2';
    ctx.fillText(note.text, W / 2, 90, W - 40);
    ctx.restore();
}

/** How much of this stretch is behind, along the top. */
function drawProgress() {
    ctx.fillStyle = 'rgba(16, 35, 42, 0.55)';
    ctx.fillRect(0, 0, W, 7);
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(0, 0, W * Math.min(1, gone / place().dist), 7);
}

function draw() {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawRoad();
    for (const c of aside) {
        const left = c.t / ASIDE_MS;
        ctx.globalAlpha = left;
        const out = c.x + c.w / 2 < W / 2 ? -1 : 1;
        drawCart({ ...c, x: c.x + out * 50 * (1 - left) });
        ctx.globalAlpha = 1;
    }
    for (const c of carts) shadow(c.x, c.y);
    for (const c of carts) drawCart(c);
    if (playing()) drawDust();
    shadow(player.x, player.y);
    ctx.globalAlpha = invuln > 0 && playing() && Math.floor(invuln / 160) % 2 ? 0.45 : 1;
    at(player.x + CAR_W / 2, player.y + CAR_H / 2, 0, chariot, distance / 24);
    ctx.globalAlpha = 1;
    drawProgress();
    drawNote();
}
