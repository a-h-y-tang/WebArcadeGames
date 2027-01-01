// Ark Loading: the picture. Everything is drawn from the state in game.js, and
// nothing here changes that state. Lengths are in cells; draw() sets the scale.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TRIM = 0.5; // of the outer walls, left out of the picture to give the floor more room
const STEP_MS = 95;

const INK = {
    hull: '#4a2d16', hullEdge: '#2f1b0b', beam: '#6d4524', beamLight: '#8a5b33',
    deck: ['#b98a55', '#b3834e', '#c09159'], seam: 'rgba(60, 34, 12, 0.35)', shade: 'rgba(30, 16, 5, 0.28)',
    mark: '#fff0c4', markFill: 'rgba(255, 240, 196, 0.22)',
    crate: '#d9a45b', crateDark: '#7a4a1d', crateDone: '#7fae5a', crateDoneDark: '#2d5524', done: '#1f4a1a',
    robe: '#2f5d9b', robeDark: '#1d3c68', skin: '#e9bd94', beard: '#f7f5ef', sash: '#e8c25a', outline: 'rgba(35, 18, 6, 0.85)',
    hint: '#ffffff', hintEdge: '#1b4f8f',
};
const FOOD = [
    ['#f0cf5e', '#b98a1f'], // wheat
    ['#c8402f', '#7d1f16'], // pomegranates
    ['#7b4b94', '#47275a'], // grapes and figs
    ['#8fb04a', '#4f6a1f'], // herbs and lentils
];

let cellSize = 60;    // CSS pixels
let dirty = true;
let seen = null;      // the position in the picture, which runs a little behind the game
let coming = [];      // the positions still to be shown, in order
let along = 0;        // how far on the way to the first of them, from 0 to 1
let facing = 'down';
let kinds = new Map(); // which food is in the crate on each cell of `seen`

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function redraw() { dirty = true; }

/** Puts everything where it belongs, at once. */
function placeAll() {
    seen = position;
    coming = [];
    along = 0;
    kinds = new Map(position.crates.map((cell, i) => [cell, i]));
    redraw();
}

/** Has Noah, and a crate if one moved, go to the new position. Undo leaves him facing as he was. */
function showStep(dir = null) {
    coming.push({ position, dir });
    if (calm.matches) while (coming.length) arrive();
    redraw();
}

/** The crate that differs between what is seen and the next position: [from, to], or null. */
function crateOnTheWay() {
    const { crates } = coming[0].position;
    const from = seen.crates.find((cell) => !crates.includes(cell));
    return from === undefined ? null : [from, crates.find((cell) => !seen.crates.includes(cell))];
}

function arrive() {
    const shift = crateOnTheWay();
    if (shift) {
        kinds.set(shift[1], kinds.get(shift[0]));
        kinds.delete(shift[0]);
    }
    const next = coming.shift();
    seen = next.position;
    facing = next.dir || facing;
    along = 0;
}

let drawnAt = 0;

/** Draws only when there is something new to see. */
function drawIfNeeded(now) {
    const ms = Math.min(50, now - drawnAt);
    drawnAt = now;
    if (!dirty) return;
    if (coming.length) {
        along += (ms / STEP_MS) * Math.max(1, coming.length / 2); // hurry, if it is far behind
        while (coming.length && along >= 1) {
            const over = along - 1;
            arrive();
            along = coming.length ? over : 0;
        }
    }
    draw();
    dirty = coming.length > 0;
}

function box(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

function blob(x, y, rx, ry = rx) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

const xOf = (cell) => cell % room.w;
const yOf = (cell) => Math.floor(cell / room.w);

function draw() {
    const scale = canvas.width / (room.w - 2 * TRIM);
    ctx.setTransform(scale, 0, 0, scale, -TRIM * scale, -TRIM * scale);
    ctx.lineJoin = ctx.lineCap = 'round';
    room.wall.forEach((wall, cell) => { if (!wall) drawDeck(xOf(cell), yOf(cell)); });
    room.wall.forEach((wall, cell) => { if (wall) drawWall(cell); });
    for (const cell of room.marks) drawMark(xOf(cell), yOf(cell));

    const next = coming.length ? coming[0].position : seen;
    const part = (from, to, axis) => axis(from) + (axis(to) - axis(from)) * along;
    const shift = coming.length ? crateOnTheWay() : null;
    for (const cell of seen.crates) {
        const to = shift && shift[0] === cell ? shift[1] : cell;
        drawCrate(part(cell, to, xOf), part(cell, to, yOf), kinds.get(cell), room.marks.includes(along > 0.5 ? to : cell));
    }
    if (hint) drawHint();
    drawNoah(part(seen.noah, next.noah, xOf), part(seen.noah, next.noah, yOf), coming.length ? coming[0].dir || facing : facing);
}

function drawDeck(x, y) {
    ctx.fillStyle = INK.deck[(x + 2 * y) % 3];
    ctx.fillRect(x, y, 1.01, 1.01);
    ctx.strokeStyle = INK.seam;
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    for (const at of [0.01, 0.34, 0.67]) {
        ctx.moveTo(x, y + at);
        ctx.lineTo(x + 1, y + at);
    }
    const joint = (x * 3 + y) % 3; // the ends of the planks, not all in one line
    ctx.moveTo(x + 0.5, y + joint * 0.33);
    ctx.lineTo(x + 0.5, y + joint * 0.33 + 0.33);
    ctx.stroke();
}

/** The gopher-wood timbers, with a lighter face where they meet the floor. */
function drawWall(cell) {
    const [x, y] = [xOf(cell), yOf(cell)];
    ctx.fillStyle = INK.hull;
    ctx.fillRect(x, y, 1.01, 1.01);
    ctx.strokeStyle = INK.hullEdge;
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    for (const at of [0.25, 0.75]) {
        ctx.moveTo(x + 0.1, y + at);
        ctx.lineTo(x + 0.9, y + at);
    }
    ctx.stroke();
    if (room.wall[cell + room.w] === false) { // floor below: the face of the wall, and its shadow
        ctx.fillStyle = INK.beam;
        ctx.fillRect(x, y + 0.7, 1.01, 0.3);
        ctx.fillStyle = INK.beamLight;
        ctx.fillRect(x, y + 0.7, 1.01, 0.07);
        ctx.fillStyle = INK.shade;
        ctx.fillRect(x, y + 1, 1.01, 0.12);
    }
}

function drawMark(x, y) {
    box(x + 0.12, y + 0.12, 0.76, 0.76, 0.1);
    ctx.fillStyle = INK.markFill;
    ctx.fill();
    ctx.strokeStyle = INK.mark;
    ctx.lineWidth = 0.05;
    ctx.setLineDash([0.14, 0.11]);
    ctx.stroke();
    ctx.setLineDash([]);
    blob(x + 0.5, y + 0.5, 0.09);
    ctx.fillStyle = INK.mark;
    ctx.fill();
}

function drawCrate(x, y, kind, done) {
    ctx.fillStyle = INK.shade;
    box(x + 0.1, y + 0.16, 0.84, 0.8, 0.08);
    ctx.fill();
    ctx.fillStyle = done ? INK.crateDone : INK.crate;
    ctx.strokeStyle = done ? INK.crateDoneDark : INK.crateDark;
    ctx.lineWidth = 0.05;
    box(x + 0.08, y + 0.08, 0.84, 0.82, 0.07);
    ctx.fill();
    ctx.stroke();
    box(x + 0.2, y + 0.19, 0.6, 0.4, 0.04);
    ctx.fillStyle = done ? INK.crateDoneDark : INK.crateDark;
    ctx.fill();
    drawFood(x, y, FOOD[kind % FOOD.length]);
    ctx.beginPath(); // the slats in front
    ctx.moveTo(x + 0.1, y + 0.69);
    ctx.lineTo(x + 0.9, y + 0.69);
    ctx.lineWidth = 0.03;
    ctx.stroke();
    if (!done) return;
    blob(x + 0.76, y + 0.74, 0.17); // a tick, so that it does not take colour to see
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = INK.done;
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(x + 0.68, y + 0.74);
    ctx.lineTo(x + 0.74, y + 0.81);
    ctx.lineTo(x + 0.85, y + 0.67);
    ctx.stroke();
}

function drawFood(x, y, [light, dark]) {
    ctx.strokeStyle = dark;
    ctx.lineWidth = 0.02;
    ctx.fillStyle = light;
    for (const [dx, dy] of [[0.32, 0.31], [0.5, 0.28], [0.68, 0.31], [0.41, 0.43], [0.6, 0.43]]) {
        blob(x + dx, y + dy, 0.095);
        ctx.fill();
        ctx.stroke();
    }
    ctx.strokeStyle = INK.crateDark;
}

/** An arrow over the crate, the way it should be pushed. */
function drawHint() {
    ctx.save();
    ctx.translate(xOf(hint.crate) + 0.5, yOf(hint.crate) + 0.5);
    ctx.rotate(DIRS.indexOf(hint.dir) * (Math.PI / 2));
    ctx.beginPath();
    for (const [x, y] of [[0, -0.62], [0.3, -0.22], [0.12, -0.22], [0.12, 0.3], [-0.12, 0.3], [-0.12, -0.22], [-0.3, -0.22]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = INK.hint;
    ctx.strokeStyle = INK.hintEdge;
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
}

function drawNoah(x, y, dir) {
    const swing = Math.sin(along * Math.PI) * 0.05;
    const side = { left: -1, right: 1 }[dir] || 0;
    ctx.save();
    ctx.translate(x + 0.5, y + 0.5 - swing);
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 0.035;

    ctx.fillStyle = INK.shade;
    blob(0, 0.38 + swing, 0.27, 0.08);
    ctx.fill();
    ctx.fillStyle = INK.robe;
    ctx.beginPath();
    ctx.moveTo(-0.15, -0.12);
    ctx.quadraticCurveTo(-0.3, 0.2, -0.27, 0.38);
    ctx.quadraticCurveTo(0, 0.46, 0.27, 0.38);
    ctx.quadraticCurveTo(0.3, 0.2, 0.15, -0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK.sash;
    ctx.fillRect(-0.235, 0.12, 0.47, 0.06);

    ctx.fillStyle = INK.skin; // hands, held out the way he faces
    for (const hand of [-1, 1]) {
        const reachOut = side ? side * 0.27 : hand * 0.27;
        const up = dir === 'up' ? -0.12 : 0.06;
        blob(reachOut, side ? 0.02 + hand * 0.05 : up, 0.06);
        ctx.fill();
        ctx.stroke();
    }

    ctx.fillStyle = dir === 'up' ? INK.beard : INK.skin; // from behind, his white hair
    blob(side * 0.03, -0.21, 0.17, 0.18);
    ctx.fill();
    ctx.stroke();
    if (dir !== 'up') {
        ctx.fillStyle = INK.beard;
        ctx.beginPath();
        ctx.moveTo(side * 0.03 - 0.16, -0.2);
        ctx.quadraticCurveTo(side * 0.08, -0.12, side * 0.03 + 0.16, -0.2);
        ctx.quadraticCurveTo(side * 0.06 + 0.13, 0.08, side * 0.06, 0.1);
        ctx.quadraticCurveTo(side * 0.06 - 0.13, 0.08, side * 0.03 - 0.16, -0.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK.outline;
        for (const eye of side ? [side * 0.1] : [-0.06, 0.06]) {
            blob(eye, -0.23, 0.021);
            ctx.fill();
        }
    }
    ctx.fillStyle = INK.robeDark; // his head cloth
    ctx.beginPath();
    ctx.ellipse(side * 0.03, -0.27, 0.185, 0.14, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}
