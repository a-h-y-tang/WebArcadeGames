// Ski Slalom: the picture. It reads the state and never changes it. The hill is 600 units
// across, whatever the size of the canvas, and a taller canvas shows more of what is ahead.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const SKIER_Y = 120;          // the skier rides this far from the top of the picture
const INK = '#1b2a3a';
const RED = '#e23b3b';
const BLUE = '#2f6fe0';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let unit = 1;                 // canvas pixels to one unit of the hill
let viewH = 400;              // how many units of hill are in the picture

const onScreen = (y, margin) => y > -margin && y < viewH + margin;

/** The size of lettering, in units: never under 12 CSS pixels, however small the board. */
const textSize = (size) => Math.max(size, (12 * COURSE_W) / (canvas.clientWidth || COURSE_W));

function words(text, x, y, size, color) {
    ctx.font = `600 ${textSize(size)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = textSize(size) / 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function line(color, width, ...points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function shape(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
}

function oval(color, x, y, rx, ry) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

/** A number from 0 to 1 that is always the same for the same place, so the snow stays put. */
function hash(i, j) {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    return (Math.imul(h, 1274126177) >>> 0) / 4294967296;
}

// --- the ground -----------------------------------------------------------------

function drawSnow(top, [upper, lower]) {
    const ground = ctx.createLinearGradient(0, 0, 0, viewH);
    ground.addColorStop(0, upper);
    ground.addColorStop(1, lower);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, COURSE_W, viewH);

    const cell = 46;
    const first = Math.floor(top / cell) - 1;
    for (let j = first; j < first + viewH / cell + 3; j++) {
        for (let i = 0; i < COURSE_W / cell + 1; i++) {
            const r = hash(i, j);
            oval(r > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(120,160,200,0.2)',
                (i + r) * cell, (j + hash(j, i)) * cell - top, 9 + r * 8, 3 + r * 2);
        }
    }
}

function drawNetting(top) {
    const part = 30;
    for (let j = Math.floor(top / part); j * part < top + viewH; j++) {
        ctx.fillStyle = j % 2 ? '#ffd7bb' : '#ff8a3d';
        ctx.fillRect(0, j * part - top, 6, part - 4);
        ctx.fillRect(COURSE_W - 6, j * part - top, 6, part - 4);
    }
}

function drawTracks(top) {
    if (tracks.length < 2) return;
    for (const side of [-6, 6]) {
        line('rgba(90,130,170,0.4)', 2, ...tracks.map((p) => [p.x + side, p.y - top + 14]), [skier.x + side, SKIER_Y + 14]);
    }
}

function drawFinish(top) {
    const y = course.length - top;
    if (!onScreen(y, 60)) return;
    const square = 15;
    for (let i = 0; i < COURSE_W / square; i++) {
        for (const row of [0, 1]) {
            ctx.fillStyle = (i + row) % 2 ? '#ffffff' : INK;
            ctx.fillRect(i * square, y + (row - 1) * square, square, square);
        }
    }
    words('FINISH', COURSE_W / 2, y - 26, 18, INK);
}

// --- what stands on it --------------------------------------------------------------

function drawGate(g, y) {
    const color = { passed: '#22874a', missed: '#8a8f96', ahead: g.color === 'red' ? RED : BLUE }[g.state];
    if (g.state === 'ahead') {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(g.x - g.half, y - 5, g.half * 2, 10);
        ctx.setLineDash([7, 7]);
        line('rgba(60,110,160,0.7)', 2, [g.x - g.half, y], [g.x + g.half, y]);
        ctx.setLineDash([]);
    }
    for (const side of [-1, 1]) {
        const x = g.x + side * g.half;
        oval('rgba(30,60,90,0.2)', x + 3, y + 1, 6, 2.5);
        ctx.fillStyle = color;
        ctx.fillRect(x - 2, y - 36, 4, 38);
        shape(color, [x, y - 36], [x - side * 22, y - 29], [x, y - 16]); // the flag is on the inside
    }
    if (g.state === 'missed') {
        line(RED, 4, [g.x - 10, y - 28], [g.x + 10, y - 8]);
        line(RED, 4, [g.x + 10, y - 28], [g.x - 10, y - 8]);
    }
}

function drawTree(t, y) {
    ctx.save();
    ctx.translate(t.x, y);
    ctx.scale(t.size, t.size);
    oval('rgba(40,70,100,0.2)', 3, 7, 15, 5);
    if (t.hit) ctx.rotate(0.35);
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(-3, 0, 6, 9);
    for (const layer of [0, 1, 2]) {
        const w = 16 - layer * 3.5;
        const low = 2 - layer * 11;
        shape(layer === 2 ? '#1f6b45' : '#22794f', [0, low - 16], [-w, low], [w, low]);
        if (!t.hit) shape('rgba(255,255,255,0.8)', [0, low - 16], [-w / 2, low - 8], [0, low - 5], [w / 2, low - 8]); // its snow is off
    }
    ctx.restore();
}

function drawSkier() {
    ctx.save();
    ctx.translate(skier.x, SKIER_Y);
    if (skier.down > 0) {
        oval('rgba(255,255,255,0.95)', 0, 4, 22, 12);
        ctx.rotate(1.2);
    } else {
        // See-through while the trees do no harm.
        if (skier.grace > 0) ctx.globalAlpha = 0.55;
        oval('rgba(40,70,100,0.2)', 3, 14, 14, 4);
        ctx.rotate(-skier.lean * 0.45); // skis point the way they go
    }
    const low = tucking() ? 4 : 0;
    line(INK, 3.5, [-6, -6], [-6, 24]);
    line(INK, 3.5, [6, -6], [6, 24]);
    // Poles: out to the sides, or back under the arms in a tuck.
    for (const side of [-1, 1]) {
        line('#5b6b7b', 2, [side * 7, low], low ? [side * 12, -18] : [side * 16, 13]);
    }
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.roundRect(-8, -8 + low, 16, 18 - low, 5);
    ctx.fill();
    oval('#ffd9a8', 0, -11 + low * 2, 6, 6);
    ctx.fillStyle = BLUE;
    ctx.beginPath();
    ctx.arc(0, -13 + low * 2, 6.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (skier.speed > BASE_MAX) {
        for (const i of [-1.5, -0.5, 0.5, 1.5]) {
            const y = SKIER_Y - 40 - Math.abs(i) * 14;
            line('rgba(255,255,255,0.9)', 2, [skier.x + i * 18, y], [skier.x + i * 18, y - 22]);
        }
    }
}

// --- over it all -----------------------------------------------------------------------

/** Falling snow, by where the skier is, so that it stops when the game does. */
function drawFlakes(count) {
    if (calm.matches) return;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (let i = 0; i < count; i++) {
        const speed = 0.3 + hash(i, 7) * 0.5;
        const y = viewH - ((skier.y * speed + hash(i, 3) * viewH) % viewH);
        const x = (hash(i, 5) * COURSE_W + Math.sin(skier.y / 90 + i) * 14 + COURSE_W) % COURSE_W;
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + hash(i, 9) * 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawProgress() {
    const x = COURSE_W - 20;
    const length = viewH - 60;
    const at = 30 + length * Math.min(1, skier.y / course.length);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(x, 30, 7, length);
    ctx.fillStyle = BLUE;
    ctx.fillRect(x, 30, 7, at - 30);
    ctx.fillStyle = INK;
    ctx.fillRect(x - 3, at - 1.5, 13, 3);
}

function drawWords(ink) {
    if (banner > 0) {
        ctx.globalAlpha = Math.min(1, banner * 2);
        words(`${level}. ${hill().name}`, COURSE_W / 2, 46, 26, ink);
        words(`Par ${course.par.toFixed(1)} s`, COURSE_W / 2, 46 + textSize(26) * 1.1, 17, ink);
        ctx.globalAlpha = 1;
    }
    if (skier.down > 0) words('Into a tree!', clamp(skier.x, 110, COURSE_W - 110), SKIER_Y - 34, 18, '#b3261e');
    else if (note) words(note.text, COURSE_W / 2, SKIER_Y - 76, 18, '#b3261e');
}

function draw() {
    unit = canvas.width / COURSE_W;
    viewH = canvas.height / unit;
    const top = skier.y - SKIER_Y;
    const look = hill();
    ctx.setTransform(unit, 0, 0, unit, 0, 0);
    ctx.lineCap = 'round';

    drawSnow(top, look.snow);
    drawNetting(top);
    drawTracks(top);
    drawFinish(top);
    for (const g of course.gates) if (onScreen(g.y - top, 60)) drawGate(g, g.y - top);
    // What is further up the hill is behind what is further down.
    for (const t of course.trees) if (t.y <= skier.y && onScreen(t.y - top, 50)) drawTree(t, t.y - top);
    if (state !== 'idle') drawSkier();
    for (const t of course.trees) if (t.y > skier.y && onScreen(t.y - top, 50)) drawTree(t, t.y - top);
    for (const p of spray) {
        ctx.globalAlpha = Math.min(1, p.t * 2);
        oval('#ffffff', p.x, p.y - top, 2.8, 2.8);
    }
    ctx.globalAlpha = 1;
    drawFlakes(look.flakes);
    if (state === 'idle') return;
    drawProgress();
    drawWords(look.ink);
}
