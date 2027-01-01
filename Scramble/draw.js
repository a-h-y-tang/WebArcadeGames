// Ravens of Cherith: the picture. Reads the state and never changes it. Everything
// is drawn in ravine units, and scaled to the canvas once at the top of draw().

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const INK = '#23222e';

/** A number from 0 to 1 that is always the same for the same n: for scattered details. */
const scatterOf = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function shape(colour, points) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fill();
}

function oval(colour, x, y, rx, ry, tilt = 0) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, TAU);
    ctx.fill();
}

function stroke(colour, width, points) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// The ravine
// ---------------------------------------------------------------------------

function drawSky() {
    const [top, bottom] = flight().sky;
    const air = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    air.addColorStop(0, top);
    air.addColorStop(1, bottom);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, viewW, VIEW_H);
    ctx.globalAlpha = 0.5;
    oval('#fff3d0', viewW * 0.78, 90, 22, 22);
    ctx.globalAlpha = 1;
}

/** Two rows of cliffs a long way off, which go by more slowly than the ravine. */
function drawFarCliffs() {
    ctx.fillStyle = flight().rock[0];
    for (const [pace, height, alpha] of [[0.2, 170, 0.35], [0.45, 120, 0.6]]) {
        const from = camX * pace;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(0, VIEW_H);
        for (let i = Math.floor(from / 90); i <= (from + viewW) / 90 + 1; i++) {
            const top = VIEW_H - height - scatterOf(i + height) * 70;
            ctx.lineTo(i * 90 - from, top);
            ctx.lineTo(i * 90 + 62 - from, top + 6);
        }
        ctx.lineTo(viewW, VIEW_H);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

/** The columns in view, with one to spare on either side. */
function* columns() {
    const last = Math.min(flight().cols, Math.ceil((camX + viewW) / COL_W) + 1);
    for (let i = Math.max(0, Math.floor(camX / COL_W) - 1); i <= last; i++) yield i;
}

function drawRock(heightOf, outside) {
    const [, colour, edge] = flight().rock;
    const line = [...columns()].map((i) => [i * COL_W - camX, heightOf(i)]);
    // Past either end of the ravine the rock just goes on.
    line.unshift([Math.min(-20, line[0][0] - 1), line[0][1]]);
    line.push([Math.max(viewW + 20, line.at(-1)[0] + 1), line.at(-1)[1]]);
    ctx.fillStyle = colour;
    ctx.beginPath();
    line.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(line.at(-1)[0], outside);
    ctx.lineTo(line[0][0], outside);
    ctx.closePath();
    ctx.fill();

    // Layers in the stone, following the edge and fading as they go in.
    ctx.save();
    ctx.clip();
    const inward = Math.sign(outside - VIEW_H / 2);
    for (const [depth, alpha] of [[16, 0.3], [38, 0.2], [66, 0.12]]) {
        ctx.globalAlpha = alpha;
        stroke(edge, 5, line.map(([x, y], k) => [x, y + inward * (depth + (k % 3) * 2)]));
    }
    ctx.restore();
    stroke(edge, 3, line);
}

function drawFloor() {
    drawRock((i) => VIEW_H - ravine.floor[i], VIEW_H + 10);
    // The brook, along the foot of the ravine. It is lower on every flight.
    const deep = 5 + flight().brook * 20;
    ctx.fillStyle = '#4f9fc4';
    ctx.fillRect(0, VIEW_H - deep, viewW, deep);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (let i = Math.floor(camX / 46); i <= (camX + viewW) / 46; i++) {
        ctx.fillRect(i * 46 + scatterOf(i) * 20 - camX, VIEW_H - deep + 2 + scatterOf(i + 9) * (deep - 4), 16, 1.5);
    }
    // Grass, for as long as there is water.
    ctx.lineCap = 'round';
    for (const i of columns()) {
        if (scatterOf(i + 0.5) > flight().brook) continue;
        const x = (i + 0.5) * COL_W;
        const y = floorAt(x);
        for (const lean of [-3, 0, 3]) stroke('#7fa650', 1.5, [[x - camX, y], [x - camX + lean, y - 6]]);
    }
    ctx.lineCap = 'butt';
}

function drawRestingPlaces() {
    for (let k = 1; k * LEDGE_W < finishX() - 200; k++) {
        const x = k * LEDGE_W + RAVEN_W / 2;
        const y = floorAt(x);
        const at = x - camX;
        if (at < -30 || at > viewW + 30) continue;
        const passed = k <= ledge;
        for (const [dy, w] of [[4, 13], [11, 9], [17, 6]]) oval(passed ? '#fff3cf' : '#b7a48c', at, y - dy, w, 4.5);
        if (passed) stroke('#f0b95a', 2, [[at - 4, y - 25], [at, y - 21], [at + 6, y - 30]]);
    }
}

/** Elijah, sitting by the brook at the end of the way, with a hand held out. */
function drawElijah() {
    const at = finishX() + 45;
    if (at - camX > viewW + 60) return;
    ctx.save();
    ctx.translate(at - camX, floorAt(at));
    ctx.scale(1.35, 1.35);
    oval('#a08a72', 5, -5, 19, 8); // the stone he sits on
    stroke('#5a3a20', 2.5, [[20, 1], [15, -44], [18, -48]]); // his staff
    shape('#e9dcc0', [[-15, 0], [-12, -10], [-6, -12], [-7, -27], [7, -27], [12, -6], [9, 0]]); // robe
    shape('#a8482f', [[2, -27], [8, -27], [15, -2], [6, -2]]); // cloak
    stroke('#b98a4a', 2, [[-6, -13], [9, -13]]); // belt
    stroke('#e9dcc0', 5, [[-2, -23], [-15, -25]]);
    oval('#c98f62', -18, -25.5, 2.6, 2.4);
    oval('#c98f62', -1, -34, 5.5, 6.5);
    shape('#f4f1ea', [[-7, -34], [3, -31], [1, -23], [-5, -21]]); // beard
    oval(INK, -4, -35.5, 0.9, 1);
    ctx.fillStyle = '#a8482f';
    ctx.beginPath(); // head cloth
    ctx.arc(0, -36, 6.8, Math.PI, Math.PI * 2);
    ctx.lineTo(8, -26);
    ctx.lineTo(3, -30);
    ctx.lineTo(3, -36);
    ctx.fill();
    ctx.restore();
}

// ---------------------------------------------------------------------------
// What is in it
// ---------------------------------------------------------------------------

function drawFig({ x, y, w, h }) {
    const mid = x + w / 2;
    const foot = y + h;
    stroke('#6b4526', 4, [[mid, foot + 3], [mid, foot - 9]]);
    for (const [dx, dy, r] of [[-7, 9, 7], [7, 9, 7], [0, 5, 8.5]]) oval('#2f6b3c', mid + dx, y + dy, r, r * 0.85);
    for (const [dx, dy, r] of [[-6, 7, 4], [4, 4, 5]]) oval('#5c9a4e', mid + dx, y + dy, r, r * 0.6);
    for (const [dx, dy] of [[-9, 12], [-2, 11], [5, 13], [10, 9], [2, 5]]) {
        oval('#5a2466', mid + dx, y + dy, 2.4, 2.9);
        oval('#c690d8', mid + dx - 0.7, y + dy - 1, 0.8, 0.9);
    }
}

/** How far a wing is up, from -1 to 1. It stands still while the game does. */
const flap = (speed, phase = 0) => Math.sin(clock * speed + phase);

function drawPartridge({ x, y, w, h, up }) {
    const mid = x + w / 2;
    if (up) {
        const wing = flap(38, x) * 8;
        for (const side of [-1, 1]) shape('#8d6a48', [[mid, y + 5], [mid + side * 13, y + 6 - wing], [mid + side * 5, y + 12]]);
    } else {
        stroke('#b5432f', 1.5, [[mid - 2, y + h], [mid - 2, y + h - 4]]);
        stroke('#b5432f', 1.5, [[mid + 3, y + h], [mid + 3, y + h - 4]]);
    }
    oval('#b58d63', mid + 1, y + 9, 8, 5.5);
    for (const dx of [2, 5, 8]) stroke('#6a4630', 1.4, [[mid + dx - 1, y + 6], [mid + dx, y + 12]]);
    oval('#efe4d2', mid - 5, y + 4, 4, 4);
    stroke('#3a2a24', 1.4, [[mid - 8, y + 3], [mid - 3, y + 5], [mid - 2, y + 8]]);
    shape('#c9402c', [[mid - 9, y + 3], [mid - 13, y + 5], [mid - 8, y + 6]]);
}

function drawHawk({ x, y, w, h, phase = 0 }) {
    const mid = x + w / 2;
    const lift = flap(5, phase) * 5;
    const cy = y + h / 2;
    shape('#7a5232', [[mid - 2, cy - 2], [mid + 6, cy - 14 - lift], [mid + 15, cy - 11 - lift], [mid + 8, cy + 1]]);
    shape('#94683f', [[x + w - 7, cy - 2], [x + w + 5, cy - 4], [x + w + 5, cy + 4]]);
    oval('#a87b50', mid, cy, 11, 4.5);
    oval('#f0dfc0', mid - 3, cy + 1.5, 7, 2.5);
    oval('#7a5232', x + 3, cy - 1.5, 4.5, 3.8);
    shape('#f0b95a', [[x, cy - 2], [x - 5, cy + 1], [x + 1, cy + 1]]);
    oval('#fff', x + 2, cy - 2.4, 1.2, 1.2);
    shape('#5f3d24', [[mid - 1, cy], [mid + 9, cy + 9 + lift * 0.6], [mid + 14, cy + 6 + lift * 0.6], [mid + 9, cy]]);
}

const PICTURES = { fig: drawFig, partridge: drawPartridge, hawk: drawHawk };

function drawRaven() {
    const wing = flap(state === 'idle' ? 6 : 11) * 11;
    const y = raven.y + RAVEN_H / 2;
    const x = raven.x + RAVEN_W / 2;
    ctx.globalAlpha = raven.safe > 0 && Math.floor(raven.safe * 10) % 2 ? 0.45 : 1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 246, 224, 0.9)'; // a light edge, so it shows on dark rock
    ctx.lineWidth = 2.5;
    // Each part on its own: in one path, parts that overlap can cut holes in each other.
    const parts = [
        [[x - 6, y - 2], [x - 21, y - 5], [x - 22, y + 3], [x - 6, y + 3]], // tail
        [[x + 5, y - 3], [x - 2, y - 9 - wing], [x - 13, y - 8 - wing], [x - 6, y]], // far wing
    ].map((points) => new Path2D(`M${points.map((p) => p.join(' ')).join('L')}Z`));
    for (const [px, py, rx, ry] of [[x, y, 11, 5.5], [x + 10, y - 3, 5.5, 4.8]]) { // body, head
        const part = new Path2D();
        part.ellipse(px, py, rx, ry, 0, 0, TAU);
        parts.push(part);
    }
    for (const part of parts) ctx.stroke(part);
    ctx.fillStyle = INK;
    for (const part of parts) ctx.fill(part);
    shape('#4a4a5e', [[x + 14, y - 5], [x + 22, y - 2], [x + 14, y - 0.5]]); // beak
    shape('#3d3f5c', [[x + 4, y - 2], [x - 4, y - 4 - wing * 0.8], [x - 14, y - 2 - wing * 0.8], [x - 7, y + 3]]);
    oval('#fff', x + 11.5, y - 4, 1.4, 1.4);
    oval('#d9a35c', x + 2, y + 8.5, 7, 3.6); // the bread, in its feet
    oval('#f3cf92', x + 1, y + 7.4, 4.5, 1.5);
    ctx.globalAlpha = 1;
}

function drawCalls() {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fffbe0';
    for (const c of calls) {
        for (const [back, r, width] of [[0, 6, 3], [7, 4.5, 2.2], [13, 3, 1.6]]) {
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.arc(c.x - back - r, c.y, r, -0.9, 0.9);
            ctx.stroke();
        }
    }
    ctx.lineCap = 'butt';
}

function drawNotes() {
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(20, 18, 28, 0.85)';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    for (const n of notes) {
        ctx.globalAlpha = Math.min(1, n.life * 2.5);
        ctx.strokeText(n.text, n.x, n.y);
        ctx.fillStyle = n.meal ? '#b8f08a' : '#fff';
        ctx.fillText(n.text, n.x, n.y);
    }
    ctx.globalAlpha = 1;
}

/** Words at the top of the board while there is something to say. */
function drawWarning() {
    let words = '';
    if (state === 'down') words = lives > 0 ? 'Another raven sets out…' : '';
    else if (state === 'playing' && strength <= LOW) words = 'Hungry! Drop a pebble on a fig tree';
    if (!words) return;
    ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20, 18, 28, 0.85)';
    ctx.strokeText(words, viewW / 2, 28);
    ctx.fillStyle = '#ffd98a';
    ctx.fillText(words, viewW / 2, 28);
}

// ---------------------------------------------------------------------------

let clock = 0;     // seconds of wing beats
let drawnAt = 0;

function draw() {
    const now = performance.now() / 1000;
    if (state !== 'paused') clock += Math.min(0.05, now - drawnAt);
    drawnAt = now;

    const scale = canvas.height / VIEW_H;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    drawFarCliffs();
    ctx.save();
    ctx.translate(-camX, 0);
    for (const b of leaving) {
        ctx.globalAlpha = Math.min(1, b.life);
        PICTURES[b.type]({ ...b, up: true });
    }
    ctx.globalAlpha = 1;
    const inView = things.filter((t) => !t.gone && t.x > camX - 40 && t.x < camX + viewW + 40);
    for (const t of inView) PICTURES[t.type](t);
    ctx.restore();

    // In front of the birds: a partridge goes up behind the overhanging rock.
    drawRock((i) => ravine.roof[i] - (ravine.roof[i] < 1 ? 4 : 0), -10);
    drawFloor();
    drawRestingPlaces();
    drawElijah();

    ctx.save();
    ctx.translate(-camX, 0);
    drawCalls();
    for (const p of pebbles) oval('#f4ead6', p.x, p.y, 4, 4);
    if (state !== 'down') drawRaven();
    for (const m of motes) {
        ctx.globalAlpha = clamp(m.life * 2, 0, 1);
        oval(m.colour, m.x, m.y, 2.4, 1.6, m.life * 9);
    }
    drawNotes();
    ctx.restore();
    drawWarning();
}
