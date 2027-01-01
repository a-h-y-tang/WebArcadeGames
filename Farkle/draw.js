// Handfuls of Purpose: the scene above the dice. The sun crosses the sky as
// the days go by, and twelve sheaves fill up toward the goal.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const SHEAVES = 12;
const SKIES = [ // morning, noon and evening: the top and the bottom of the sky
    [[120, 160, 205], [252, 214, 170]],
    [[92, 160, 218], [214, 236, 244]],
    [[92, 84, 142], [250, 168, 108]],
];

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c.join(',')})`;

/** From 0 on the first day to 1 on the last. The race has no last day: its sun goes round every ten. */
function sunAt(day, days) {
    return days === Infinity ? ((day - 1) % 10) / 9 : (day - 1) / (days - 1);
}

/** Fits the drawing to the canvas on the page, in real device pixels so that it is sharp. */
function draw() {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(w * scale), py = Math.round(h * scale);
    if (canvas.width !== px || canvas.height !== py) Object.assign(canvas, { width: px, height: py });
    ctx.setTransform(px / w, 0, 0, py / h, 0, 0);

    const r = shownRun();
    const { goal, days } = placeOf(r);
    const t = sunAt(r.day, days);
    drawSky(w, h, t);
    drawLand(w, h, t);
    drawSheaves(w, h, (r.home / goal) * SHEAVES, ((r.home + loadWith(r)) / goal) * SHEAVES);
}

function drawSky(w, h, t) {
    const [from, to, part] = t < 0.5 ? [SKIES[0], SKIES[1], t * 2] : [SKIES[1], SKIES[2], t * 2 - 1];
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, rgb(mix(from[0], to[0], part)));
    sky.addColorStop(1, rgb(mix(from[1], to[1], part)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const size = Math.min(w, h) * 0.085;
    const x = w * (0.1 + 0.8 * t), y = h * (0.42 - 0.26 * Math.sin(Math.PI * t));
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

function drawLand(w, h, t) {
    hill(w, h, 0.44, 0.06, '#93a27c');
    // Bethlehem, on its hill.
    const unit = Math.min(w * 0.03, h * 0.07);
    for (const [x, wide, tall] of [[0.79, 1.6, 1.3], [0.83, 1.3, 1.9], [0.865, 1.8, 1.2], [0.91, 1.2, 1.6], [0.945, 1.7, 1.1]]) {
        const base = h * 0.5;
        ctx.fillStyle = '#ead9b5';
        ctx.fillRect(w * x, base - tall * unit, wide * unit, tall * unit + h * 0.06);
        ctx.fillStyle = '#6b5740';
        ctx.fillRect(w * x + wide * unit * 0.4, base - tall * unit * 0.65, unit * 0.3, unit * 0.45);
    }
    hill(w, h, 0.52, 0.04, '#b9a653');
    hill(w, h, 0.6, 0.02, '#dcb65a');
    // Stubble, in rows that draw together in the distance.
    ctx.strokeStyle = 'rgba(138,98,34,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -12; i <= 12; i++) {
        ctx.moveTo(w * (0.5 + i * 0.045), h * 0.66);
        ctx.lineTo(w * (0.5 + i * 0.13), h);
    }
    ctx.stroke();
    if (t > 0.6) {
        ctx.fillStyle = `rgba(74,42,80,${(t - 0.6) * 0.4})`;
        ctx.fillRect(0, h * 0.4, w, h * 0.6);
    }
}

/** Two rows of six. `home` and `hoped` count sheaves, and may be parts of one. */
function drawSheaves(w, h, home, hoped) {
    const tall = Math.min(h * 0.27, w * 0.15);
    for (let i = 0; i < SHEAVES; i++) {
        const back = i < SHEAVES / 2;
        const x = w * (back ? 0.14 + i * 0.144 : 0.1 + (i - 6) * 0.16);
        const foot = h * (back ? 0.77 : 0.97);
        sheaf(x, foot, tall * (back ? 0.85 : 1), home >= i + 1 ? 'home' : hoped >= i + 1 ? 'hoped' : 'empty');
    }
}

const SHEAF_LOOK = {
    home: { straw: '#f6d268', band: '#a8492f', alpha: 1 },
    hoped: { straw: '#fff4cf', band: '#c98a5a', alpha: 0.75 },
    empty: { straw: '#7d5b22', band: '#7d5b22', alpha: 0.22 },
};

function sheaf(x, foot, tall, look) {
    const { straw, band, alpha } = SHEAF_LOOK[look];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, foot);
    ctx.scale(tall, tall);
    ctx.fillStyle = straw;
    ctx.beginPath(); // wide at the foot, tied in the middle, open at the top
    ctx.moveTo(-0.26, 0);
    ctx.quadraticCurveTo(-0.1, -0.3, -0.11, -0.46);
    ctx.quadraticCurveTo(-0.16, -0.7, -0.34, -0.86);
    ctx.quadraticCurveTo(0, -1.1, 0.34, -0.86);
    ctx.quadraticCurveTo(0.16, -0.7, 0.11, -0.46);
    ctx.quadraticCurveTo(0.1, -0.3, 0.26, 0);
    ctx.fill();
    if (look !== 'empty') {
        ctx.strokeStyle = 'rgba(132,88,20,0.6)';
        ctx.lineWidth = 0.025;
        ctx.beginPath();
        for (const k of [-0.22, -0.11, 0, 0.11, 0.22]) {
            ctx.moveTo(k * 0.8, -0.03);
            ctx.quadraticCurveTo(k * 0.3, -0.4, k * 1.1, -0.92);
        }
        ctx.stroke();
        ctx.fillStyle = band;
        ctx.fillRect(-0.13, -0.5, 0.26, 0.09);
    }
    ctx.restore();
}
