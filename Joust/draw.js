// As Birds Flying: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The view is always the whole height of the sky. fitBoard() in ui.js sets how much
// of its width shows; when that is not all of it, the camera follows the swallow.
const VIEW_H = 500;
const MIN_VIEW_W = 440;
let viewW = W;
let camX = W / 2;

const LIGHTS = {
    dawn: { sky: ['#5b7fb8', '#f7c9ac'], sun: [150, 250, '#fff0cf'], hills: ['#9c94b4', '#c9a58f'], city: '#dcb692', water: ['#5e8cab', '#2d4f74'] },
    day: { sky: ['#3f86c6', '#c4e4f0'], sun: [560, 70, '#fff8d8'], hills: ['#93b3b8', '#a9b98c'], city: '#e0cda6', water: ['#4c9cbb', '#1f5d86'] },
    gold: { sky: ['#5583b5', '#ffdc9a'], sun: [540, 230, '#fff3c0'], hills: ['#a99a9c', '#c2a670'], city: '#e6bf7c', water: ['#6a97a0', '#2f5a72'] },
    dusk: { sky: ['#5a5a9c', '#f7a981'], sun: [130, 300, '#ffdca0'], hills: ['#8b719a', '#a87a7c'], city: '#cf957c', water: ['#6c6f9e', '#34406e'] },
    storm: { sky: ['#6c8096', '#cdd7d8'], sun: null, hills: ['#8d9ba2', '#93a08c'], city: '#b9b29c', water: ['#5f8088', '#2f4d58'] },
};

function draw() {
    const scale = canvas.width / viewW;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    drawCity();
    drawWater(0.55, 8);
    ledges.forEach(drawLedge);
    drawNest();
    eggs.forEach(drawEgg);
    birds.forEach(drawBird);
    drawSwallow();
    drawWater(1, 0);
    effects.forEach(drawEffect);
    drawPointers();
}

/** Turns the view smoothly towards the swallow, looking a little ahead of it. */
function moveCamera(ms) {
    if (viewW >= W) {
        camX = W / 2;
        return;
    }
    const off = acrossTo(camX, swallow.x + swallow.vx * 180);
    camX = acrossWrap(camX + off * Math.min(1, ms * 0.006));
}

/** Runs paint() with x, y as the origin, wherever that shows: the sky joins up at the sides. */
function wrapped(x, half, y, paint) {
    const left = camX - viewW / 2;
    for (const turn of [-W, 0, W]) {
        const at = x + turn - left;
        if (at < -half || at > viewW + half) continue;
        ctx.save();
        ctx.translate(at, y);
        paint();
        ctx.restore();
    }
}

function blob(x, y, rx, ry = rx, tilt = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
    ctx.fill();
}

function shape(points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

// ---------------------------------------------------------------------------
// The city
// ---------------------------------------------------------------------------

const light = () => LIGHTS[place().light];

function drawSky() {
    const { sky, sun, hills } = light();
    const fade = ctx.createLinearGradient(0, 0, 0, WATER_Y);
    fade.addColorStop(0, sky[0]);
    fade.addColorStop(1, sky[1]);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, viewW, VIEW_H);
    if (sun) {
        const [x, y, colour] = sun;
        wrapped(x, 70, y, () => {
            ctx.fillStyle = colour;
            for (const [r, alpha] of [[64, 0.14], [42, 0.2], [24, 1]]) {
                ctx.globalAlpha = alpha;
                blob(0, 0, r);
            }
        });
    }
    // Whole waves only, so that the hills meet at the seam.
    hills.forEach((colour, i) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, VIEW_H);
        for (let x = 0; x <= viewW + 10; x += 10) {
            const turn = ((x + camX - viewW / 2) / W) * Math.PI * 2;
            ctx.lineTo(x, 330 + i * 45 + Math.sin(turn * 2 + i * 2) * 18 + Math.sin(turn * 5 + i) * 7);
        }
        ctx.lineTo(viewW, VIEW_H);
        ctx.fill();
    });
}

// Houses, towers and the temple along the skyline: [x, width, height, roof].
const CITY = [
    [35, 54, 46], [82, 40, 66, 'wall'], [130, 60, 38], [180, 44, 58, 'dome'], [226, 50, 44], [272, 36, 78, 'wall'],
    [350, 108, 92, 'temple'], [428, 36, 78, 'wall'], [474, 50, 42], [520, 44, 54, 'dome'], [566, 52, 36], [612, 40, 70, 'wall'], [662, 58, 48],
];

function drawCity() {
    for (const [x, w, h, roof] of CITY) {
        wrapped(x, w, WATER_Y, () => {
            ctx.globalAlpha = 0.75;
            ctx.fillStyle = light().city;
            ctx.fillRect(-w / 2, -h, w, h + 30);
            if (roof === 'dome') blob(0, -h, w / 3, w / 4);
            if (roof === 'wall') for (let i = 0; i < 4; i++) ctx.fillRect(-w / 2 + i * (w / 3.6), -h - 6, w / 7, 7);
            if (roof === 'temple') {
                ctx.fillRect(-26, -h - 34, 52, 36);
                ctx.fillStyle = '#f3d37c';
                ctx.fillRect(-28, -h - 38, 56, 5);
            }
            ctx.fillStyle = 'rgba(60, 40, 50, 0.28)';
            ctx.fillRect(w / 2 - 7, -h, 7, h);
            for (let i = 0; i < Math.floor(w / 18); i++) ctx.fillRect(-w / 2 + 8 + i * 16, -h + 14, 5, 9);
        });
    }
}

function drawWater(alpha, rise) {
    const [top, deep] = light().water;
    const y = water - rise;
    const fade = ctx.createLinearGradient(0, y, 0, VIEW_H + 10);
    fade.addColorStop(0, top);
    fade.addColorStop(1, deep);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let x = 0; x <= viewW + 8; x += 8) {
        const turn = ((x + camX - viewW / 2) / W) * Math.PI * 2;
        ctx.lineTo(x, y + Math.sin(turn * 14 + clock / 500 + rise) * 2.5);
    }
    ctx.lineTo(viewW, VIEW_H);
    ctx.fill();
    ctx.globalAlpha = 1;
}

function drawLedge(l) {
    wrapped(l.x + l.w / 2, l.w, l.y, () => {
        const half = l.w / 2;
        if (l.swing) { // timber
            ctx.fillStyle = '#7a5230';
            ctx.fillRect(-half, 0, l.w, LEDGE_H);
            ctx.fillStyle = '#a87546';
            ctx.fillRect(-half, 0, l.w, 5);
            ctx.fillStyle = '#d8c7a0';
            for (const x of [-half + 10, half - 16]) ctx.fillRect(x, -1, 6, LEDGE_H + 2);
            return;
        }
        ctx.fillStyle = '#8d7558';
        ctx.fillRect(-half, 0, l.w, LEDGE_H);
        ctx.fillStyle = '#f3e4bd';
        ctx.fillRect(-half, 0, l.w, 5);
        ctx.fillStyle = '#6d5841';
        for (let x = -half + 24; x < half; x += 28) ctx.fillRect(x, 5, 1.5, LEDGE_H - 5);
        shape([[-half + 8, LEDGE_H], [-half + 24, LEDGE_H], [-half + 8, LEDGE_H + 12]]);
        shape([[half - 8, LEDGE_H], [half - 24, LEDGE_H], [half - 8, LEDGE_H + 12]]);
    });
}

/** The nest, at one end of its ledge, with the eggs brought home so far. */
function drawNest() {
    const l = nestLedge();
    wrapped(l.x + 24, 30, l.y, () => {
        for (let i = 0; i < Math.min(gathered, 5); i++) {
            ctx.fillStyle = '#fffaf0';
            blob(-10 + i * 5, -10, 4, 5.5);
        }
        ctx.fillStyle = '#6b4a2b';
        shape([[-20, -10], [20, -10], [13, 0], [-13, 0]]);
        ctx.strokeStyle = '#b48a55';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = -16; i < 16; i += 6) { ctx.moveTo(i, -9); ctx.lineTo(i + 8, -2); }
        ctx.stroke();
    });
}

// ---------------------------------------------------------------------------
// Birds and eggs. Each is painted facing right, about its own middle.
// ---------------------------------------------------------------------------

const PLUMAGE = {
    swallow: { body: '#1d3f86', wing: '#13285c', belly: '#fff6e6', beak: '#2b2b33', mark: '#c4512f' },
    raven: { body: '#23222c', wing: '#0f0f16', belly: '#383747', beak: '#6d6a78', mark: '#23222c' },
    kite: { body: '#a5502c', wing: '#6b2f1b', belly: '#d58a55', beak: '#f0c04a', mark: '#e6d9c8' },
    hawk: { body: '#6f7a86', wing: '#454e59', belly: '#f1ead9', beak: '#f0c04a', mark: '#434b55' },
};

/** A robber, a little larger than the swallow, with the egg it took in its claws. */
function drawBird(b) {
    wrapped(b.x, 45, b.y, () => {
        ctx.fillStyle = '#fffaf0';
        blob(-b.facing * 2, 10, 4.5, 5.5);
        ctx.scale(b.w / 30, b.w / 30);
        paintBird(b.kind, b.facing, wingOf(b));
    });
}

/** Where the wings are, from 1 (up) to -1 (down). */
function wingOf(o) {
    if (o.ledge) return -0.7;
    return o.flapped < 220 ? Math.cos((o.flapped / 220) * Math.PI * 2) : 0.35;
}

function paintBird(kind, facing, wing) {
    const c = PLUMAGE[kind];
    ctx.scale(facing, 1);
    ctx.fillStyle = c.wing; // the far wing
    shape([[2, -2], [-8, -2], [-14, -20 * wing - 2]]);
    ctx.fillStyle = c.body;
    if (kind === 'swallow' || kind === 'kite') shape([[-8, -3], [-24, -7], [-17, 0], [-24, 6], [-8, 4]]); // forked
    else shape([[-8, -3], [-21, -4], [-21, 5], [-8, 5]]);
    blob(0, 0, 13, 8);
    ctx.fillStyle = c.belly;
    blob(1, 3.5, 10, 4.5);
    ctx.fillStyle = c.body;
    blob(11, -5, 6.5);
    ctx.fillStyle = c.mark;
    blob(13, -2, 3.5, 2.5);
    ctx.fillStyle = c.beak;
    shape([[16, -7], [kind === 'raven' ? 25 : 22, -3.5], [16, -2]]);
    ctx.fillStyle = '#fff';
    blob(13, -6.5, 1.9);
    ctx.fillStyle = '#111';
    blob(13.6, -6.5, 1);
    ctx.fillStyle = c.wing;
    shape([[6, -1], [-7, 1], [-18, -22 * wing + 2], [-6, -13 * wing]]);
}

function drawSwallow() {
    if (state === 'over' && !won) return;
    wrapped(swallow.x, 45, swallow.y, () => {
        if (swallow.shelter > 0) { // under his wings: a light that fades as it runs out
            ctx.fillStyle = `rgba(255, 246, 200, ${0.15 + 0.45 * (swallow.shelter / SHELTER_MS)})`;
            blob(0, 0, 27);
            ctx.strokeStyle = '#fff3b8';
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        paintBird('swallow', swallow.facing, wingOf(swallow));
    });
}

function drawEgg(e) {
    const left = place().snatch - e.lain;
    wrapped(e.x, 20, e.y, () => {
        if (left < 2500) ctx.rotate(Math.sin(e.lain / 45) * 0.16); // hurry
        ctx.fillStyle = '#fffaf0';
        blob(0, 0, 9, 12);
        ctx.strokeStyle = '#5b4a3a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#b58a68';
        for (const [x, y] of [[-3, -4], [3, 0], [-2, 5], [4, 6]]) blob(x, y, 1.4);
    });
    // The raven that is coming for it.
    if (left < 1500) {
        const far = left / 1500;
        wrapped(e.x - far * 130, 40, e.y - far * 220, () => {
            ctx.globalAlpha = 1 - far * 0.7;
            paintBird('raven', 1, Math.cos(e.lain / 40));
        });
    }
}

// ---------------------------------------------------------------------------
// Passing things
// ---------------------------------------------------------------------------

const paintEffect = {
    points(e, t) {
        ctx.globalAlpha = 1 - t * t;
        ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#1b2a44';
        ctx.strokeText(e.text, 0, -t * 26);
        ctx.fillStyle = '#ffe48a';
        ctx.fillText(e.text, 0, -t * 26);
    },
    leaving(e, t) {
        ctx.translate(e.facing * t * 180, -t * t * 420);
        ctx.globalAlpha = 1 - t * 0.6;
        paintBird(e.kind, e.facing, Math.cos(e.age / 45));
    },
    splash(e, t) {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = '#eaf8ff';
        for (let i = -3; i <= 3; i++) blob(i * 7 * (0.6 + t), -70 * t * (1 - t) * (4 - Math.abs(i)) * 0.5, 3);
    },
    feathers(e, t) {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = PLUMAGE.swallow.body;
        for (let i = 0; i < 6; i++) blob(Math.sin(i * 2 + t * 5) * 12 + (i - 2.5) * 9, t * 70 - (i % 3) * 10, 6, 2, i + t * 3);
    },
};

function drawEffect(e) {
    wrapped(e.x, 60, e.y, () => paintEffect[e.type](e, e.age / 1200));
}

/** At the edges of a narrow view, where the birds and eggs out of sight are. */
function drawPointers() {
    if (viewW >= W || state === 'idle') return;
    for (const o of [...birds, ...eggs]) {
        const off = acrossTo(camX, o.x);
        if (Math.abs(off) < viewW / 2 + 8) continue;
        const side = Math.sign(off);
        const edge = viewW / 2 + side * (viewW / 2 - 5);
        const y = clamp(o.y, 14, VIEW_H - 14);
        ctx.fillStyle = o.kind ? PLUMAGE[o.kind].body : '#fffaf0';
        ctx.strokeStyle = o.kind ? '#fff' : '#5b4a3a';
        ctx.lineWidth = 1.5;
        shape([[edge, y], [edge - side * 14, y - 9], [edge - side * 14, y + 9]]);
        ctx.stroke();
    }
}
