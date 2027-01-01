// Count the Cost: the picture. Reads a run; never changes one.
//
// The canvas fills whatever box the page gives it. `view` maps world units on
// to it: the 480 units between the walls always fit across, and at least
// MIN_VIEW_H units fit down, so a wide window sees more country on either side
// and a tall one sees more of the tower.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const MIN_VIEW_H = 400;
const RISE_MS = 140;      // the view climbs one course
const FALL_MS = 1100;     // cut stone falls away
const NOTE_MS = 900;      // "+15"
const BANNER_MS = 1800;   // a storey's name

const view = { scale: 1, left: 0, width: WIDTH, height: MIN_VIEW_H };

/** Matches the canvas to its box and the screen's own pixels. */
function fitCanvas() {
    const { clientWidth: w, clientHeight: h } = canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (canvas.width === pw && canvas.height === ph) return;
    canvas.width = pw;
    canvas.height = ph;
    view.scale = Math.min(pw / WIDTH, ph / MIN_VIEW_H);
    view.width = pw / view.scale;
    view.height = ph / view.scale;
    view.left = (view.width - WIDTH) / 2;
}

// ---------------------------------------------------------------------------
// Things that happen on the board and fade: `now` is the frame's timestamp
// ---------------------------------------------------------------------------

let now = 0;
let landedAt = -Infinity;
let wasTrue = false;
let note = null;      // { text, x, at }
let banner = null;    // { text, at }
let pieces = [];      // { x, w, row, at }

function clearEffects() {
    landedAt = -Infinity;
    note = banner = null;
    pieces = [];
}

/** Shows what a drop did. `row` is where the block was, counted from the ground. */
function showDrop(result, row, top) {
    pieces.push(...result.cut.map((c) => ({ ...c, row, at: now })));
    wasTrue = result.kind === 'true';
    if (result.kind !== 'missed') landedAt = now;
    note = { text: { true: `True! +${result.points}`, cut: `+${result.points}`, missed: 'Missed' }[result.kind], x: top.x + top.w / 2, at: now };
}

function showBanner(text) {
    banner = { text, at: now };
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

// The climb takes a day: [height from 0 to 1, sky above, sky below, stars].
const SKIES = [
    [0, [120, 176, 214], [252, 224, 186], 0],     // early morning
    [0.3, [74, 148, 214], [198, 228, 244], 0],    // noon
    [0.65, [84, 88, 150], [246, 166, 104], 0.1],  // sunset
    [0.85, [26, 32, 74], [120, 84, 124], 0.7],    // dusk
    [1, [9, 14, 40], [40, 52, 98], 1],            // night
];
const STONE = [[214, 188, 146], [203, 171, 128], [222, 200, 164], [196, 164, 134]];

/** A fixed number from 0 to 1 for each i, with no pattern to the eye. */
const scatter = (i) => Math.abs(Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1;

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c) => `rgb(${c.map(Math.round).join(' ')})`;

function skyAt(height) {
    const i = Math.max(1, SKIES.findIndex(([at]) => at >= height));
    const [a, b] = [SKIES[i - 1], SKIES[i]];
    const t = (height - a[0]) / (b[0] - a[0]);
    return { above: mix(a[1], b[1], t), below: mix(a[2], b[2], t), stars: a[3] + (b[3] - a[3]) * t };
}

// The storey and the place within it of every course; the ground block is the
// foundation's own.
const COURSE_AT = [{ stage: 0, step: 0 }, ...STOREYS.flatMap((s, stage) => Array.from({ length: s.courses }, (_, step) => ({ stage, step })))];

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** Draws a run. `sliding` is false when there is no block to show, once play has ended. */
function draw(run, sliding) {
    const { left, width, height } = view;
    const n = run.tower.length;
    const age = calm.matches ? Infinity : now - landedAt;
    const rise = age < RISE_MS ? BLOCK_H * (1 - age / RISE_MS) ** 2 : 0;
    const activeY = Math.max(height * 0.34, height - 440); // tall views: more sky, less ground
    const rowY = (row) => activeY + (n - row) * BLOCK_H - rise;

    ctx.setTransform(view.scale, 0, 0, view.scale, left * view.scale, 0);
    drawSky((n - 1 - rise / BLOCK_H) / COURSES, rowY(-1));
    drawLand(rowY(-1));

    for (let row = n - 1; row >= 0 && rowY(row) < height; row--) {
        drawBlock(run.tower[row], rowY(row), row);
    }
    if (wasTrue && age < 260) {
        const top = run.tower[n - 1];
        ctx.strokeStyle = `rgb(255 246 200 / ${1 - age / 260})`;
        ctx.lineWidth = 4;
        ctx.strokeRect(top.x, rowY(n - 1), top.w, BLOCK_H);
    }

    pieces = pieces.filter((p) => now - p.at < FALL_MS && !calm.matches);
    for (const p of pieces) {
        const t = (now - p.at) / 1000;
        drawBlock(p, rowY(p.row) + 900 * t * t, p.row);
    }

    if (sliding) {
        drawHoist(run.active, activeY);
        drawBlock(run.active, activeY, n);
        ctx.strokeStyle = '#fff6d8';
        ctx.lineWidth = 2;
        ctx.strokeRect(run.active.x + 1, activeY + 1, run.active.w - 2, BLOCK_H - 2);
    }
    drawWords(activeY);
}

function drawSky(climbed, ground) {
    const { left, width, height } = view;
    const sky = skyAt(Math.max(0, Math.min(1, climbed)));
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, rgb(sky.above));
    g.addColorStop(1, rgb(sky.below));
    ctx.fillStyle = g;
    ctx.fillRect(-left, 0, width, height);
    if (sky.stars > 0) {
        ctx.fillStyle = `rgb(255 255 255 / ${sky.stars * 0.8})`;
        for (let i = 0; i < 90; i++) {
            const size = 1 + (i % 3) * 0.7;
            ctx.fillRect(-left + scatter(i) * width, scatter(i + 500) * height * 0.8, size, size);
        }
    }
    // Far hills, sinking slowly as the tower climbs.
    const base = Math.min(height * (0.72 + climbed * 0.4), ground - 10);
    ctx.fillStyle = rgb(mix(sky.below, [58, 74, 82], 0.45));
    ctx.beginPath();
    ctx.moveTo(-left, height);
    for (let x = 0; x <= width + 20; x += 20) {
        ctx.lineTo(x - left, base - 26 * Math.sin(x / 95) - 16 * Math.sin(x / 41 + 2));
    }
    ctx.lineTo(width - left, height);
    ctx.fill();
}

/** The rock the tower stands on, until the climb leaves it behind. */
function drawLand(y) {
    const { left, width, height } = view;
    if (y >= height) return;
    ctx.fillStyle = '#7d8a55';
    ctx.fillRect(-left, y, width, height - y);
    ctx.fillStyle = '#6a7548';
    ctx.fillRect(-left, y, width, 6);
    ctx.fillStyle = '#8b7a66';
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 150, y - 4, 300, 34, 14);
    ctx.fill();
}

function drawBlock({ x, w }, y, row) {
    const { stage, step } = COURSE_AT[Math.min(row, COURSES)];
    const base = STONE[stage % STONE.length];
    ctx.fillStyle = rgb(base);
    ctx.fillRect(x, y, w, BLOCK_H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, BLOCK_H);
    ctx.clip();
    // Joints keep their place on the wall, so cut stones still line up.
    ctx.fillStyle = 'rgb(70 48 26 / 0.3)';
    for (const [i, h] of [[0, 0], [1, BLOCK_H / 2]]) {
        for (let jx = ((row + i) % 2) * 22 + (stage * 7) % 11; jx < x + w; jx += 44) ctx.fillRect(jx, y + h, 1.5, BLOCK_H / 2);
        ctx.fillRect(x, y + h + BLOCK_H / 2 - 1.5, w, 1.5);
    }
    ctx.fillStyle = 'rgb(255 255 255 / 0.28)';
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = 'rgb(60 40 20 / 0.18)';
    ctx.fillRect(x + w - 6, y, 6, BLOCK_H);
    if (row > 0 && step === 0) { // a band of darker stone marks each new storey
        ctx.fillStyle = 'rgb(120 72 40 / 0.45)';
        ctx.fillRect(x, y + BLOCK_H - 9, w, 9);
    }
    ctx.restore();

    if (step === 2 && w > 46) drawWindow(x + w / 2, y);
}

function drawWindow(cx, y) {
    ctx.fillStyle = '#5b4026';
    ctx.beginPath();
    ctx.roundRect(cx - 9, y + 7, 18, 27, [9, 9, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.roundRect(cx - 6, y + 10, 12, 24, [6, 6, 0, 0]);
    ctx.fill();
}

/** The beam and ropes that carry the sliding block. */
function drawHoist({ x, w }, y) {
    ctx.fillStyle = '#94693f';
    ctx.fillRect(-view.left, y - 62, view.width, 7);
    ctx.fillStyle = '#7a5533';
    ctx.fillRect(x + w / 2 - 13, y - 66, 26, 15);
    ctx.strokeStyle = '#7a5533';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const end of [x + 3, x + w - 3]) {
        ctx.moveTo(x + w / 2, y - 52);
        ctx.lineTo(end, y);
    }
    ctx.stroke();
}

function drawWords(activeY) {
    if (note && now - note.at < NOTE_MS) {
        const t = (now - note.at) / NOTE_MS;
        label(note.text, note.x, activeY + BLOCK_H * 2.6 - (calm.matches ? 0 : t * 16), 18, 1 - t ** 3);
    }
    if (banner && now - banner.at < BANNER_MS) {
        const t = (now - banner.at) / BANNER_MS;
        label(banner.text, WIDTH / 2, activeY - 90, 24, Math.min(1, (1 - t) * 4));
    }
}

/** Words on a dark plate, so they can be read against any sky or stone. */
function label(text, cx, y, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + size;
    const x = Math.max(w / 2, Math.min(WIDTH - w / 2, cx));
    ctx.fillStyle = 'rgb(27 36 48 / 0.82)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.5);
    ctx.fill();
    ctx.fillStyle = '#fff3d2';
    ctx.fillText(text, x, y + 1);
    ctx.globalAlpha = 1;
}
