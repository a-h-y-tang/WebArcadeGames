// Twelve Baskets: the scene above the dice. Twelve baskets stand on the green
// grass above a lake. One fills at each place, and the sun moves on with them.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const BASKETS = 12;
const SKIES = [ // morning, noon and evening: the top and the bottom of the sky
    [[126, 164, 206], [253, 219, 180]],
    [[86, 156, 216], [212, 236, 246]],
    [[98, 88, 148], [251, 176, 116]],
];

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c.join(',')})`;

/** How many baskets are full, with the one being filled as a part of 1. */
function basketsFull(r) {
    if (r.mode === 'card') return (BASKETS * Object.keys(r.card).length) / ALL_ROWS.length;
    return r.place - 1 + Math.min(1, cardTotal(r.card) / placeOf(r).goal);
}

/** Fits the drawing to the canvas on the page, in real device pixels so that it is sharp. */
function draw() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return; // a small window leaves the scene out
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(w * scale), py = Math.round(h * scale);
    if (canvas.width !== px || canvas.height !== py) Object.assign(canvas, { width: px, height: py });
    ctx.setTransform(px / w, 0, 0, py / h, 0, 0);

    const full = basketsFull(shownRun());
    const t = full / BASKETS;
    drawSky(w, h, t);
    drawLand(w, h);
    if (t > 0.6) { // dusk
        ctx.fillStyle = `rgba(74,42,80,${(t - 0.6) * 0.35})`;
        ctx.fillRect(0, h * 0.34, w, h);
    }
    drawBaskets(w, h, full);
}

function drawSky(w, h, t) {
    const [from, to, part] = t < 0.5 ? [SKIES[0], SKIES[1], t * 2] : [SKIES[1], SKIES[2], t * 2 - 1];
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    sky.addColorStop(0, rgb(mix(from[0], to[0], part)));
    sky.addColorStop(1, rgb(mix(from[1], to[1], part)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const size = Math.min(w, h) * 0.07;
    const x = w * (0.55 + 0.38 * t), y = h * (0.26 - 0.12 * Math.sin(Math.PI * t));
    const glow = ctx.createRadialGradient(x, y, size * 0.5, x, y, size * 4);
    glow.addColorStop(0, 'rgba(255,240,190,0.7)');
    glow.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
}

/** A hill from the left edge to the right, `top` and `bend` as parts of the height. */
function hill(w, h, top, bend, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * (top + bend));
    ctx.bezierCurveTo(w * 0.3, h * (top - bend), w * 0.6, h * (top + bend * 2), w, h * top);
    ctx.lineTo(w, h);
    ctx.fill();
}

function drawLand(w, h) {
    hill(w, h, 0.34, 0.05, '#9aa6a8'); // the far shore
    const lake = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.56);
    lake.addColorStop(0, '#a9cfdc');
    lake.addColorStop(1, '#4f8fae');
    ctx.fillStyle = lake;
    ctx.fillRect(0, h * 0.41, w, h * 0.2);
    drawBoat(w * 0.2, h * 0.47, Math.min(w * 0.05, h * 0.1));
    hill(w, h, 0.53, 0.02, '#8fb257');
    hill(w, h, 0.68, 0.03, '#79a047');
}

function drawBoat(x, y, size) {
    ctx.fillStyle = '#5b4028';
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.quadraticCurveTo(x, y + size * 0.7, x + size, y);
    ctx.fill();
    ctx.fillStyle = '#f5ead0';
    ctx.beginPath();
    ctx.moveTo(x - size * 0.1, y - size * 0.1);
    ctx.lineTo(x - size * 0.1, y - size * 1.5);
    ctx.lineTo(x + size * 0.75, y - size * 0.25);
    ctx.fill();
}

/** In two rows, or one where the scene is a wide strip. */
function drawBaskets(w, h, full) {
    const rows = w > h * 4 ? 1 : 2;
    const inRow = BASKETS / rows;
    const gap = w / (inRow + 0.4);
    const size = Math.min(gap * 0.4, h * (rows === 1 ? 0.24 : 0.14));
    for (let i = 0; i < BASKETS; i++) {
        const line = Math.floor(i / inRow);
        const x = gap * ((i % inRow) + 0.7);
        const foot = h * (rows === 1 ? 0.92 : 0.7 + line * 0.25);
        drawBasket(x, foot, size, Math.max(0, Math.min(1, full - i)));
    }
}

const LOAVES = [[-0.5, 0], [0.5, 0], [0, 0.12], [-0.28, 0.42], [0.3, 0.44]];

/** A basket with up to five loaves in it. `size` is half its width, `part` is from 0 to 1. */
function drawBasket(x, foot, size, part) {
    ctx.save();
    ctx.translate(x, foot);
    ctx.scale(size, size);

    ctx.fillStyle = 'rgba(40,60,20,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.95, 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5c3c1c'; // the inside
    ctx.beginPath();
    ctx.ellipse(0, -1, 1, 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    LOAVES.slice(0, part === 1 ? LOAVES.length : Math.floor(part * LOAVES.length)).forEach(([lx, up]) => {
        ctx.fillStyle = '#d9974a';
        ctx.beginPath();
        ctx.ellipse(lx, -1.06 - up, 0.42, 0.27, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f3c67e';
        ctx.beginPath();
        ctx.ellipse(lx - 0.05, -1.13 - up, 0.27, 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
    });

    const body = new Path2D();
    body.moveTo(-1, -1);
    body.quadraticCurveTo(-0.95, 0.05, -0.6, 0.05);
    body.lineTo(0.6, 0.05);
    body.quadraticCurveTo(0.95, 0.05, 1, -1);
    body.ellipse(0, -1, 1, 0.26, 0, 0, Math.PI);
    ctx.fillStyle = '#b98243';
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    ctx.strokeStyle = 'rgba(88,54,20,0.55)'; // the weave
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    for (let i = -4; i <= 4; i++) {
        ctx.moveTo(i * 0.25, -1);
        ctx.lineTo(i * 0.17, 0.05);
    }
    for (const y of [-0.52, -0.26, 0]) {
        ctx.moveTo(-1, y - 0.1);
        ctx.quadraticCurveTo(0, y + 0.16, 1, y - 0.1);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#dcae6c'; // the rim, in front
    ctx.lineWidth = 0.13;
    ctx.beginPath();
    ctx.ellipse(0, -1, 1, 0.26, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
}
