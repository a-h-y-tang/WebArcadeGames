// Peg Blast: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Where the W × H board lies on the canvas, in CSS pixels. */
const view = { x: 0, y: 0, scale: 1, width: 0, height: 0, ratio: 1 };

const PEG_COLOURS = {
    silver: { light: '#f4f6ff', dark: '#7f88b5', glow: 'rgba(200, 212, 255, 0.45)' },
    gold: { light: '#fff3b8', dark: '#e0921a', glow: 'rgba(255, 205, 90, 0.55)' },
};
const HIT_MS = 800;
const BLAST_MS = 700;
const BANNER_MS = 1600;

let hitMarks = [];            // { x, y, type, points, born } of pegs just lit
let trail = [];               // where the ball has just been
let banner = null;            // { text, born }
let blastAt = -Infinity;      // when the horn last sounded
let scenery = null;           // the painted background, kept until the call or the size changes
let now = 0;                  // the time of this frame, in milliseconds

const showHits = (hits) => { for (const p of hits) hitMarks.push({ ...p, born: now }); };
const showBanner = (text) => { banner = { text, born: now }; };
const showBlast = () => { blastAt = now; };
function clearEffects() {
    hitMarks = [];
    trail = [];
    banner = null;
    blastAt = -Infinity;
}

/** Matches the canvas to its box and the screen's pixels, and fits the whole board inside. */
function fitCanvas() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    if (!width || !height || (width === view.width && height === view.height && ratio === view.ratio)) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const scale = Math.min(width / W, height / H);
    Object.assign(view, { width, height, ratio, scale, x: (width - W * scale) / 2, y: (height - H * scale) / 2 });
    scenery = null;
}

function toBoard(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return { x: (clientX - box.left - view.x) / view.scale, y: (clientY - box.top - view.y) / view.scale };
}

function disc(c, x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
}

// ---------------------------------------------------------------------------
// The background: sky, stars and mountains
// ---------------------------------------------------------------------------

function mountains(c, left, right, base, height, seed, fill) {
    c.beginPath();
    c.moveTo(left, H * 2);
    for (let x = left; x <= right + 10; x += 10) {
        const ridge = Math.abs(Math.sin(x / 130 + seed)) + 0.45 * Math.abs(Math.sin(x / 47 + seed * 2.3));
        c.lineTo(x, base - height * ridge);
    }
    c.lineTo(right + 10, H * 2);
    c.fillStyle = fill;
    c.fill();
}

function paintScenery(call) {
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const c = image.getContext('2d');
    const { x, y, scale, ratio, width, height } = view;
    c.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
    const left = -x / scale;
    const top = -y / scale;
    const right = left + width / scale;
    const bottom = top + height / scale;

    const [high, low] = CALLS[call].sky;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, high);
    sky.addColorStop(1, low);
    c.fillStyle = sky;
    c.fillRect(left, top, right - left, bottom - top);

    // The same scatter of stars each time, fading towards the horizon.
    for (let i = 0; i < 160; i++) {
        const sx = left + ((i * 0.618034) % 1) * (right - left);
        const sy = top + ((i * 0.754878) % 1) * (H * 0.55 - top);
        c.globalAlpha = 0.5 * (1 - sy / (H * 0.6));
        disc(c, sx, sy, i % 7 ? 1 : 1.7, '#fff');
    }
    c.globalAlpha = 1;

    mountains(c, left, right, 640, 120, call * 1.7, 'rgba(18, 10, 32, 0.25)');
    mountains(c, left, right, 700, 70, call * 2.9 + 4, 'rgba(18, 10, 32, 0.4)');

    // The board is a little darker than the country round it, so the pegs stand out.
    c.fillStyle = 'rgba(10, 6, 24, 0.42)';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255, 220, 150, 0.35)'; // the two walls and the ceiling; the floor is open
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(1, H);
    c.lineTo(1, 1);
    c.lineTo(W - 1, 1);
    c.lineTo(W - 1, H);
    c.stroke();
    return { image, call };
}

// ---------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------

/** Gold pegs carry a bell, so they are known by more than their colour. Lit ones glow. */
function drawPeg({ x, y, type, lit }) {
    const { light, dark, glow } = PEG_COLOURS[type];
    if (lit) disc(ctx, x, y, PEG_R + 7, glow);
    else disc(ctx, x + 1.5, y + 3, PEG_R, 'rgba(0, 0, 0, 0.4)');
    const shine = ctx.createRadialGradient(x - 3, y - 4, 1, x, y, PEG_R);
    shine.addColorStop(0, lit ? '#fff' : light);
    shine.addColorStop(1, lit ? light : dark);
    disc(ctx, x, y, PEG_R, shine);
    if (type !== 'gold') return;

    ctx.beginPath();
    ctx.arc(x, y - 1.5, 3.6, Math.PI, 0);
    ctx.lineTo(x + 5.5, y + 4);
    ctx.lineTo(x - 5.5, y + 4);
    ctx.closePath();
    ctx.fillStyle = '#6b3a06';
    ctx.fill();
    disc(ctx, x, y + 5.5, 1.7, '#6b3a06');
}

function drawHitMarks() {
    hitMarks = hitMarks.filter((p) => now - p.born < HIT_MS);
    ctx.textAlign = 'center';
    ctx.font = '600 17px system-ui, sans-serif';
    for (const p of hitMarks) {
        const k = calm.matches ? 0 : (now - p.born) / HIT_MS;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PEG_R + 4 + k * 26, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = PEG_COLOURS[p.type].light;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(`+${p.points}`, p.x, p.y - 18 - k * 22);
    }
    ctx.globalAlpha = 1;
}

/** The sound going out from the horn. */
function drawBlast(aim) {
    const k = (now - blastAt) / BLAST_MS;
    if (k >= 1 || calm.matches) return;
    ctx.lineWidth = 4;
    for (const late of [0, 0.15, 0.3]) {
        const age = k - late;
        if (age <= 0) continue;
        ctx.beginPath();
        ctx.arc(HORN.x, HORN.y, 50 + age * 130, Math.PI / 2 - aim - 0.5, Math.PI / 2 - aim + 0.5);
        ctx.strokeStyle = `rgba(255, 226, 160, ${0.55 * (1 - k)})`;
        ctx.stroke();
    }
}

/** Dots along the first part of the ball's real path. */
function drawGuide(aim) {
    for (let i = 0; i < 9; i++) {
        const p = flight(aim, 0.16 + i * 0.04);
        disc(ctx, p.x, p.y, 3.2, `rgba(255, 226, 160, ${0.95 - i * 0.08})`);
    }
}

/** A ram's horn, its mouth towards the aim. Drawn pointing down, then turned. */
function drawHorn(aim) {
    ctx.save();
    ctx.translate(HORN.x, HORN.y);
    ctx.rotate(-aim);
    ctx.beginPath();
    ctx.moveTo(-17, 40);
    ctx.bezierCurveTo(-10, 14, -12, -4, 6, -20);
    ctx.bezierCurveTo(14, -27, 26, -28, 33, -20);
    ctx.lineTo(29, -14);
    ctx.bezierCurveTo(22, -18, 16, -14, 13, -6);
    ctx.bezierCurveTo(8, 8, 13, 22, 17, 40);
    ctx.closePath();
    const bone = ctx.createLinearGradient(-15, 0, 20, 0);
    bone.addColorStop(0, '#f6e3b8');
    bone.addColorStop(0.5, '#c99a5a');
    bone.addColorStop(1, '#7a4f26');
    ctx.fillStyle = bone;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#4a2c12';
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(74, 44, 18, 0.5)'; // ridges
    for (const [x1, y1, x2, y2] of [[-12, 24, 13, 24], [-10, 8, 10, 8], [-5, -7, 14, -4], [7, -20, 20, -13]]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, 40, 17, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a210d';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffd37a';
    ctx.stroke();
    ctx.restore();
}

function drawBucket({ x }) {
    const { y, w, h } = BUCKET;
    const left = x - w / 2;
    const glow = ctx.createLinearGradient(0, y - 50, 0, y);
    glow.addColorStop(0, 'rgba(255, 226, 150, 0)');
    glow.addColorStop(1, 'rgba(255, 226, 150, 0.28)');
    ctx.fillStyle = glow;
    ctx.fillRect(left, y - 50, w, 50);

    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + w, y);
    ctx.lineTo(left + w - 10, y + h);
    ctx.lineTo(left + 10, y + h);
    ctx.closePath();
    const copper = ctx.createLinearGradient(left, 0, left + w, 0);
    copper.addColorStop(0, '#8a4a22');
    copper.addColorStop(0.35, '#e39a5c');
    copper.addColorStop(1, '#7a3d1a');
    ctx.fillStyle = copper;
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 26, 8, 0.45)';
    ctx.fillRect(left + 7, y + 11, w - 14, 3);
    ctx.fillStyle = '#ffd9a6';
    ctx.fillRect(left - 2, y - 2, w + 4, 6);
}

function drawBall(ball) {
    if (!ball) {
        trail = [];
        return;
    }
    trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 12) trail.shift();
    trail.forEach((p, i) => {
        const k = (i + 1) / trail.length;
        disc(ctx, p.x, p.y, BALL_R * 0.8 * k, `rgba(255, 246, 224, ${0.25 * k})`);
    });
    disc(ctx, ball.x, ball.y, BALL_R, '#fffaf0');
    disc(ctx, ball.x + 2, ball.y + 2, BALL_R * 0.55, '#d9cfbf');
}

/** The balls in hand on the left of the horn, and what each peg is worth on the right. */
function drawTally(run) {
    for (let i = 0; i < run.balls; i++) disc(ctx, 24 + (i % 5) * 20, 28 + Math.floor(i / 5) * 20, 7, '#fff3da');
    const times = multiplier(run);
    if (times === 1) return;
    ctx.textAlign = 'right';
    ctx.font = '600 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd37a';
    ctx.fillText(`×${times}`, W - 18, 44);
}

function drawBanner() {
    if (!banner || now - banner.born > BANNER_MS) return;
    ctx.globalAlpha = Math.min(1, (BANNER_MS - (now - banner.born)) / 500);
    ctx.textAlign = 'center';
    ctx.font = '600 34px Georgia, serif';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 12, 34, 0.85)';
    ctx.strokeText(banner.text, W / 2, 140);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillText(banner.text, W / 2, 140);
    ctx.globalAlpha = 1;
}

function draw(run, playing) {
    if (!view.width) return;
    if (!scenery || scenery.call !== run.call) scenery = paintScenery(run.call);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scenery.image, 0, 0);
    const k = view.ratio * view.scale;
    ctx.setTransform(k, 0, 0, k, view.ratio * view.x, view.ratio * view.y);

    run.pegs.forEach(drawPeg);
    drawTally(run);
    if (playing && !run.ball && run.balls > 0) drawGuide(run.aim);
    drawBlast(run.aim);
    drawBall(run.ball);
    drawHorn(run.aim);
    drawBucket(run.bucket);
    drawHitMarks();
    drawBanner();
}
