// Peg Pop: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** Where the W × H board lies on the canvas, in CSS pixels. */
const view = { x: 0, y: 0, scale: 1, width: 0, height: 0, ratio: 1 };

const PEG_COLOURS = {
    wood: ['#c79b6d', '#7d5432'],
    brass: ['#fff0b0', '#e2a21f'],
    blue: ['#a9d2ff', '#2f6fd0'],
};
const POP_SECONDS = 0.7;

let pops = [];                // { x, y, type, born } of pegs just popped
let trail = [];               // where the ball has just been
let banner = null;            // { text, born }
let scenery = null;           // the painted background, kept until the camp or the size changes
let now = 0;                  // the time of this frame, in milliseconds

const showPops = (hits) => { for (const p of hits) pops.push({ ...p, born: now }); };
const showBanner = (text) => { banner = { text, born: now }; };
function clearEffects() {
    pops = [];
    trail = [];
    banner = null;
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
// The background: sky, stars, hills and the tents of the camp
// ---------------------------------------------------------------------------

function hills(c, left, right, base, height, seed, fill) {
    c.beginPath();
    c.moveTo(left, H * 2);
    for (let x = left; x <= right + 12; x += 12) {
        c.lineTo(x, base - height * (Math.sin(x / 97 + seed) + 0.6 * Math.sin(x / 41 + seed * 2.3)));
    }
    c.lineTo(right + 12, H * 2);
    c.fillStyle = fill;
    c.fill();
}

function tent(c, x, y, s) {
    c.beginPath();
    c.moveTo(x - 26 * s, y);
    c.lineTo(x - 14 * s, y - 20 * s);
    c.lineTo(x + 14 * s, y - 20 * s);
    c.lineTo(x + 26 * s, y);
    c.fillStyle = 'rgba(20, 14, 22, 0.55)';
    c.fill();
    c.beginPath();
    c.moveTo(x - 5 * s, y);
    c.lineTo(x, y - 16 * s);
    c.lineTo(x + 5 * s, y);
    c.fillStyle = 'rgba(255, 205, 120, 0.4)';
    c.fill();
}

function paintScenery(camp) {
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

    const [high, low] = CAMPS[camp].sky;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, high);
    sky.addColorStop(1, low);
    c.fillStyle = sky;
    c.fillRect(left, top, right - left, bottom - top);

    // The same scatter of stars each time, fading towards the horizon.
    for (let i = 0; i < 140; i++) {
        const sx = left + ((i * 0.618034) % 1) * (right - left);
        const sy = top + ((i * 0.754878) % 1) * (H * 0.55 - top);
        c.globalAlpha = 0.5 * (1 - sy / (H * 0.6));
        disc(c, sx, sy, i % 7 ? 0.8 : 1.4, '#fff');
    }
    c.globalAlpha = 1;

    hills(c, left, right, 470, 22, camp * 1.7, 'rgba(24, 16, 30, 0.22)');
    hills(c, left, right, 560, 14, camp * 2.9 + 4, 'rgba(24, 16, 30, 0.35)');
    for (let i = Math.floor(left / 74); i * 74 < right; i++) tent(c, i * 74 + 30 + 11 * Math.sin(i * 5), 602 + 6 * Math.sin(i * 3), 1);

    // The board is a little darker than the country round it, so the pegs stand out.
    c.fillStyle = 'rgba(12, 10, 26, 0.38)';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255, 226, 170, 0.35)'; // the two walls and the ceiling; the floor is open
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(1, H);
    c.lineTo(1, 1);
    c.lineTo(W - 1, 1);
    c.lineTo(W - 1, H);
    c.stroke();
    return { image, camp };
}

// ---------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------

/** Each kind of peg has its own mark as well as its own colour. */
function drawPeg({ x, y, type }) {
    const [light, dark] = PEG_COLOURS[type];
    disc(ctx, x + 1.5, y + 2.5, PEG_R, 'rgba(0, 0, 0, 0.35)');
    const shine = ctx.createRadialGradient(x - 3, y - 4, 1, x, y, PEG_R);
    shine.addColorStop(0, light);
    shine.addColorStop(1, dark);
    disc(ctx, x, y, PEG_R, shine);

    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (type === 'wood') {
        ctx.arc(x, y, PEG_R * 0.45, 0, Math.PI * 2); // the grain
        ctx.strokeStyle = 'rgba(70, 40, 18, 0.55)';
    } else if (type === 'brass') {
        ctx.arc(x, y, PEG_R + 3, 0, Math.PI * 2);    // a bright ring
        ctx.strokeStyle = 'rgba(255, 214, 110, 0.8)';
    } else {
        ctx.moveTo(x - 4.5, y);                      // a plus: one more ball
        ctx.lineTo(x + 4.5, y);
        ctx.moveTo(x, y - 4.5);
        ctx.lineTo(x, y + 4.5);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#fff';
    }
    ctx.stroke();
}

function drawPops() {
    pops = pops.filter((p) => now - p.born < POP_SECONDS * 1000);
    ctx.textAlign = 'center';
    ctx.font = '600 13px system-ui, sans-serif';
    for (const p of pops) {
        const k = (now - p.born) / 1000 / POP_SECONDS;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, PEG_R + k * 18, 0, Math.PI * 2);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = PEG_COLOURS[p.type][0];
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText(p.type === 'blue' ? '+1 ball' : `+${POINTS[p.type]}`, p.x, p.y - 8 - k * 18);
    }
    ctx.globalAlpha = 1;
}

function drawLauncher(run, aiming) {
    if (aiming) {
        // Dots along the first part of the ball's real path.
        for (let i = 1; i <= 8; i++) {
            const p = flight(run.aim, i * 0.055);
            disc(ctx, p.x, p.y, 2.4, `rgba(255, 236, 190, ${0.95 - i * 0.08})`);
        }
    }
    const tip = flight(run.aim, 0);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(LAUNCHER.x, LAUNCHER.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineWidth = 13;
    ctx.strokeStyle = '#6b4526';
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#c79b6d';
    ctx.stroke();
    ctx.lineCap = 'butt';
    disc(ctx, LAUNCHER.x, LAUNCHER.y, 14, '#6b4526');
    disc(ctx, LAUNCHER.x, LAUNCHER.y, 11, '#e2a21f');
    disc(ctx, LAUNCHER.x, LAUNCHER.y, 4, '#6b4526');
}

function drawBasket({ x }) {
    const { y, w, h } = BASKET;
    const glow = ctx.createLinearGradient(0, y - 40, 0, y);
    glow.addColorStop(0, 'rgba(255, 226, 150, 0)');
    glow.addColorStop(1, 'rgba(255, 226, 150, 0.28)');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y - 40, w, 40);

    const outline = () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y);
        ctx.lineTo(x + w - 8, y + h);
        ctx.lineTo(x + 8, y + h);
        ctx.closePath();
    };
    outline();
    ctx.fillStyle = '#a9743c';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(70, 38, 12, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = -h; i < w; i += 7) {
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + h, y + h);
        ctx.moveTo(x + i + h, y);
        ctx.lineTo(x + i, y + h);
    }
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#f0c987';
    ctx.fillRect(x - 2, y - 2, w + 4, 5);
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
    disc(ctx, ball.x + 1.5, ball.y + 1.5, BALL_R * 0.55, '#d9cfbf');
}

/** The balls in hand, in rows of five beside the launcher. */
function drawBalls(n) {
    for (let i = 0; i < Math.min(n, 20); i++) {
        disc(ctx, 18 + (i % 5) * 15, 22 + Math.floor(i / 5) * 15, 5, '#fff3da');
    }
}

const BANNER_MS = 1600;
function drawBanner() {
    if (!banner || now - banner.born > BANNER_MS) return;
    ctx.globalAlpha = Math.min(1, (BANNER_MS - (now - banner.born)) / 500);
    ctx.textAlign = 'center';
    ctx.font = '600 26px Georgia, serif';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 14, 30, 0.8)';
    ctx.strokeText(banner.text, W / 2, 126);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillText(banner.text, W / 2, 126);
    ctx.globalAlpha = 1;
}

function draw(run, playing) {
    if (!view.width) return;
    if (!scenery || scenery.camp !== run.camp) scenery = paintScenery(run.camp);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scenery.image, 0, 0);
    const k = view.ratio * view.scale;
    ctx.setTransform(k, 0, 0, k, view.ratio * view.x, view.ratio * view.y);

    run.pegs.forEach(drawPeg);
    drawBasket(run.basket);
    drawBalls(run.balls);
    drawLauncher(run, playing && !run.ball && run.balls > 0);
    drawBall(run.ball);
    drawPops();
    drawBanner();
}
