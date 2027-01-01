// Stork in the Heaven: the picture. Reads the state and never changes it. Everything
// is drawn on a sky 600 by 500, and scaled to the canvas once.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const INK = '#20242c';

/** A number from 0 to 1 that is always the same for the same n: for scattered details. */
const scatterOf = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function shape(g, colour, points) {
    g.fillStyle = colour;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.fill();
}

function oval(g, colour, x, y, rx, ry, tilt = 0) {
    g.fillStyle = colour;
    g.beginPath();
    g.ellipse(x, y, rx, ry, tilt, 0, TAU);
    g.fill();
}

function stroke(g, colour, width, points) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
}

// ---------------------------------------------------------------------------
// The place, which is painted once and kept
// ---------------------------------------------------------------------------

function paintSky(g, [top, bottom, hills]) {
    const air = g.createLinearGradient(0, 0, 0, HEIGHT);
    air.addColorStop(0, top);
    air.addColorStop(1, bottom);
    g.fillStyle = air;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.globalAlpha = 0.25;
    oval(g, '#fff6dc', 480, 90, 44, 44);
    g.globalAlpha = 0.9;
    oval(g, '#fff6dc', 480, 90, 26, 26);
    for (let i = 0; i < 4; i++) {
        g.globalAlpha = 0.35;
        const [x, y] = [40 + i * 160 + scatterOf(i + level) * 60, 50 + scatterOf(i + level * 3) * 90];
        for (const [dx, dy, r] of [[-26, 4, 14], [0, 0, 20], [24, 5, 15]]) oval(g, '#ffffff', x + dx, y + dy, r * 1.5, r * 0.6);
    }
    for (const [height, alpha, k] of [[330, 0.4, 1], [375, 0.7, 7]]) {
        g.globalAlpha = alpha;
        const line = [[0, HEIGHT]];
        for (let x = 0; x <= WIDTH; x += 50) line.push([x, height - scatterOf(x + k + level) * 60]);
        shape(g, hills, [...line, [WIDTH, HEIGHT]]);
    }
    g.globalAlpha = 1;
}

/** Rock or earth inside this outline, in layers, with a light edge along `edge`. */
function paintEarth(g, colour, edge, outside) {
    const outline = [...edge, [edge.at(-1)[0], outside], [edge[0][0], outside]];
    shape(g, colour, outline);
    g.save();
    g.clip();
    const inward = outside > HEIGHT / 2 ? 1 : -1;
    for (const [depth, alpha] of [[18, 0.14], [44, 0.11], [80, 0.08], [125, 0.06]]) {
        g.globalAlpha = alpha;
        stroke(g, INK, 7, edge.map(([x, y], i) => [x, y + inward * (depth + (i % 3) * 5)]));
    }
    g.globalAlpha = 0.5;
    stroke(g, '#fff4d6', 6, edge);
    g.restore();
}

function paintLand(g, [, , , colour]) {
    if (field.roof.length) paintEarth(g, colour, field.roof, -10);
    paintEarth(g, colour, field.land, HEIGHT + 10);
    for (const [from, to] of field.water) {
        const y = landAt((from + to) / 2);
        const deep = g.createLinearGradient(0, y, 0, HEIGHT);
        deep.addColorStop(0, '#4f9cc2');
        deep.addColorStop(1, '#1f5878');
        g.fillStyle = deep;
        g.fillRect(from, y, to - from, HEIGHT - y);
        for (let i = 0; i < (to - from) / 14; i++) {
            const x = from + scatterOf(i + 3) * (to - from - 26);
            stroke(g, 'rgba(255, 255, 255, 0.4)', 1.5, [[x, y + 6 + scatterOf(i) * 36], [x + 22, y + 6 + scatterOf(i) * 36]]);
        }
    }
    const isWater = (x) => field.water.some(([from, to]) => x > from - 4 && x < to + 4);
    // Grass wherever it is level enough to grow.
    for (let i = 0; i < 80; i++) {
        const x = 6 + scatterOf(i + level * 11) * (WIDTH - 12);
        const y = landAt(x);
        if (isWater(x) || Math.abs(landAt(x + 5) - y) > 4) continue;
        for (const lean of [-3, 0, 3]) stroke(g, 'rgba(70, 104, 48, 0.8)', 1.4, [[x, y + 1], [x + lean, y - 5]]);
    }
}

function paintPalm(g, { x, w, y }, foot) {
    stroke(g, '#7a5836', 9, [[x, y + 8], [x, foot]]);
    for (let at = y + 24; at < foot - 4; at += 9) stroke(g, '#5c4027', 1.5, [[x - 4, at], [x + 4, at + 2]]);
    for (const side of [-1, 1]) {
        for (const [out, drop, colour] of [[0.98, 24, '#3f7a3a'], [0.8, 34, '#4d8f42'], [1, 10, '#5aa04c']]) {
            const tip = x + (side * out * w) / 2;
            g.fillStyle = colour;
            g.beginPath();
            g.moveTo(x, y + 4);
            g.quadraticCurveTo((x + tip) / 2, y - 2, tip, y + drop);
            g.quadraticCurveTo((x + tip) / 2, y + 13, x, y + 13);
            g.fill();
        }
    }
    for (const dx of [-7, 0, 7]) oval(g, '#8a4a22', x + dx, y + 18, 4, 5);
}

/** A round tree, or a cedar, whose branches lie in flat layers. */
function paintBroadTree(g, { kind, x, w, y }, foot) {
    stroke(g, '#5f4630', 11, [[x, y + 20], [x, foot]]);
    if (kind === 'cedar') {
        for (const [down, part, colour] of [[50, 1, '#2f5a3a'], [30, 0.86, '#3a6d45'], [11, 1, '#46804f']]) {
            oval(g, colour, x, y + down, (w / 2) * part, 10);
        }
        return;
    }
    for (const [dx, dy, r, colour] of [[0, 26, 0.5, '#47763a'], [-0.24, 23, 0.27, '#558a44'], [0.24, 23, 0.27, '#558a44'], [0, 15, 0.42, '#659b4e']]) {
        oval(g, colour, x + dx * w, y + dy, r * w, Math.min(18, r * w));
    }
}

function paintFir(g, stand, foot) {
    const { x, y } = stand;
    stroke(g, '#5a4230', 10, [[x, y + 20], [x, foot]]);
    const bottom = foot - 12;
    const layers = Math.max(3, Math.round((bottom - y) / 26));
    for (let i = layers - 1; i >= 0; i--) {
        const top = y + ((bottom - y) * i) / layers;
        const end = y + ((bottom - y) * (i + 1)) / layers;
        const [narrow, wide] = [reachAt(stand, top - y) * (i ? 0.7 : 1), reachAt(stand, end - y)];
        shape(g, i % 2 ? '#2f6040' : '#38704a', [[x - narrow, top], [x + narrow, top], [x + wide, end + 5], [x, end], [x - wide, end + 5]]);
    }
}

function paintTower(g, { x, w, y }, foot) {
    g.fillStyle = '#d8c094';
    g.fillRect(x - w / 2, y, w, foot - y + 14);
    g.fillStyle = 'rgba(80, 56, 28, 0.22)';
    g.fillRect(x + w / 4, y, w / 4, foot - y + 14);
    for (let row = 0; y + 14 + row * 14 < foot + 10; row++) {
        const at = y + 14 + row * 14;
        stroke(g, 'rgba(90, 66, 36, 0.35)', 1, [[x - w / 2, at], [x + w / 2, at]]);
        for (let bx = x - w / 2 + (row % 2 ? 9 : 18); bx < x + w / 2; bx += 18) stroke(g, 'rgba(90, 66, 36, 0.35)', 1, [[bx, at], [bx, at + 13]]);
    }
    g.fillStyle = '#5b4630';
    g.beginPath();
    g.arc(x, y + 40, 5, Math.PI, 0);
    g.rect(x - 5, y + 40, 10, 14);
    g.fill();
}

function paintRock(g, stand, foot) {
    const { x, y } = stand;
    const low = foot + 6;
    const [top, base] = [reachAt(stand, 0), reachAt(stand, low - y)];
    shape(g, '#8d8274', [[x - top, y], [x + top, y], [x + base, low], [x - base, low]]);
    shape(g, 'rgba(255, 246, 224, 0.28)', [[x - top, y], [x - top * 0.2, y], [x - base * 0.45, low], [x - base, low]]);
    stroke(g, 'rgba(255, 255, 255, 0.6)', 3, [[x - base - 4, foot + 2], [x + base + 4, foot + 2]]);
}

function paintNest(g, { x, w, y, worth }) {
    const half = w / 2;
    g.fillStyle = '#7d5a34';
    g.beginPath();
    g.moveTo(x - half, y);
    g.lineTo(x + half, y);
    g.quadraticCurveTo(x + half * 0.7, y + 12, x, y + 12);
    g.quadraticCurveTo(x - half * 0.7, y + 12, x - half, y);
    g.fill();
    for (let i = 0; i < w / 5; i++) {
        const at = x - half + 4 + scatterOf(i + x) * (w - 8);
        stroke(g, i % 2 ? '#b08850' : '#5b3f22', 1.4, [[at - 5, y + 2 + scatterOf(i) * 5], [at + 5, y + 1 + scatterOf(i + 5) * 6]]);
    }
    stroke(g, '#e8c98a', 2.5, [[x - half, y], [x + half, y]]); // where her feet go
    if (worth === 1) return;
    g.font = '700 15px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(20, 30, 44, 0.85)';
    g.strokeText(`×${worth}`, x, y + 30);
    g.fillStyle = '#ffe9b0';
    g.fillText(`×${worth}`, x, y + 30);
}

const PAINTERS = { palm: paintPalm, oak: paintBroadTree, cedar: paintBroadTree, fir: paintFir, tower: paintTower, rock: paintRock };

const backdrop = document.createElement('canvas');
let painted = null; // the field and size on the backdrop

function paintBackdrop() {
    if (painted && painted.field === field && painted.width === canvas.width) return;
    painted = { field, width: canvas.width };
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const g = backdrop.getContext('2d');
    g.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    const { look } = place();
    paintSky(g, look);
    paintLand(g, look);
    for (const stand of field.stands) {
        if (PAINTERS[stand.kind]) PAINTERS[stand.kind](g, stand, landAt(stand.x));
        paintNest(g, stand);
    }
}

// ---------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------

/** Rising lines in the warm air. */
function drawWarmAir(now) {
    ctx.lineCap = 'round';
    for (const { x, w } of field.warm) {
        const foot = landAt(x);
        ctx.fillStyle = 'rgba(255, 236, 190, 0.16)';
        ctx.fillRect(x - w / 2, 0, w, foot);
        for (let i = 0; i < 10; i++) {
            const up = (now / 22 + scatterOf(i) * foot) % foot;
            const y = foot - up;
            const at = x + (scatterOf(i + 20) - 0.5) * (w - 16);
            ctx.globalAlpha = 0.75 * Math.min(1, up / 60, y / 60);
            stroke(ctx, '#fffaf0', 2, [0, 6, 12, 18, 24].map((d) => [at + Math.sin((y + d) / 7) * 3, y + d]));
        }
        ctx.globalAlpha = 1;
    }
}

/** Streaks and leaves that go the way of the wind, longer as it is stronger. */
function drawWind(now) {
    const wind = windNow() * 1e6;
    if (Math.abs(wind) < 0.5) return;
    const span = WIDTH + 120;
    for (let i = 0; i < 9; i++) {
        // Gusts turn about, so the streaks are carried by what has blown so far.
        const carried = field.wind * 1e6 * now * 0.03 - field.gust * 1e6 * 27 * Math.cos(airTime / 900);
        const x = ((((scatterOf(i + 40) * span + carried * (0.7 + scatterOf(i) * 0.6)) % span) + span) % span) - 60;
        const y = 40 + scatterOf(i + 60) * 330;
        if (solidAt(Math.min(WIDTH, Math.max(0, x)), y)) continue;
        stroke(ctx, 'rgba(255, 255, 255, 0.6)', 1.6, [[x, y], [x - wind * 5, y + 1]]);
        if (i % 3 === 0) oval(ctx, '#7f9a3e', x, y + 7, 4, 2, now / 300 + i);
    }
}

/** One wing, from her shoulder. `lift` is from -1, at the bottom of a beat, to 1, at the top. */
function drawWing(lift, far) {
    const [white, black] = far ? ['#d3d9e0', '#3d4657'] : ['#ffffff', INK];
    const out = 1 - Math.abs(lift) * 0.35; // it looks longest when it is level
    const elbow = [-4, -3 - lift * 12];
    const tip = [-9 - out * 17, -3 - lift * 25];
    shape(ctx, black, [[1, 0], elbow, tip, [tip[0] - 1, tip[1] + 5], [tip[0] + 5, tip[1] + 8], [-12, 4 - lift * 5], [-7, 3]]);
    shape(ctx, white, [[6, -2], [elbow[0] + 5, elbow[1] - 2], [elbow[0] - 7, elbow[1] - lift * 3], [-8, 1], [2, 2]]);
    if (!far) stroke(ctx, 'rgba(60, 74, 96, 0.55)', 0.8, [[6, -2], [elbow[0] + 5, elbow[1] - 2], [elbow[0] - 7, elbow[1] - lift * 3]]);
}

/** She is drawn facing right, and turned over for left. Her feet are at (0, FOOT). */
function drawStork(now) {
    const home = phase === 'home';
    const down = home || phase === 'tumble';
    ctx.save();
    ctx.translate(stork.x, stork.y);
    ctx.rotate(home ? 0 : stork.angle);
    if (facing() < 0) ctx.scale(-1, 1);

    const lift = stork.beating && stork.strength > 0 ? Math.sin(now / 45) : 0.6;
    if (!down) {
        ctx.save();
        ctx.translate(5, -1);
        drawWing(lift * 0.85 + 0.1, true);
        ctx.restore();
    }
    for (const dx of [-1.5, 2]) stroke(ctx, '#d8432e', 1.8, [[dx, 4], [dx, FOOT - 0.5], [dx + 3, FOOT - 0.5]]);
    shape(ctx, INK, [[-9, -2], [-17, 2], [-9, 4]]);           // tail
    oval(ctx, '#ffffff', 0, 0, 11, 6, home ? -0.35 : -0.08);  // body
    stroke(ctx, '#ffffff', 4, [[8, -2], [11, -8], [14, -11]]); // neck
    oval(ctx, '#ffffff', 14.5, -11.5, 3.6, 3.2);
    shape(ctx, '#d8432e', [[17, -13], [28, -9.5], [17, -10]]); // bill
    oval(ctx, INK, 15.5, -12, 0.9, 0.9);
    if (down) shape(ctx, INK, [[5, -4], [-15, 3], [-6, 5], [3, 2]]); // folded wing
    else drawWing(lift, false);
    ctx.restore();
}

/** Which way she looks: the way she leans, or else the way she is going. */
let lastFacing = 1;
function facing() {
    const way = Math.abs(stork.angle) > 0.06 ? stork.angle : stork.vx * 10;
    if (Math.abs(way) > 0.06) lastFacing = Math.sign(way);
    return lastFacing;
}

/** Feathers come loose at a mishap. She is not hurt: she tries again. */
function drawFeathers() {
    if (phase !== 'tumble') return;
    const t = clock / TUMBLE_MS;
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 8; i++) {
        const x = stork.x + (scatterOf(i) - 0.5) * 90 * Math.sqrt(t) + Math.sin(clock / 150 + i) * 5;
        oval(ctx, i % 3 ? '#ffffff' : INK, x, stork.y - 8 - scatterOf(i + 9) * 34 * Math.sqrt(t) + t * t * 30, 5, 1.8, Math.sin(clock / 200 + i));
    }
    ctx.globalAlpha = 1;
}

function draw(now = 0) {
    paintBackdrop();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    drawWarmAir(now);
    drawWind(now);
    drawStork(now);
    drawFeathers();
}
