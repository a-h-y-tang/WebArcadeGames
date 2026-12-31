// Thorns and Thistles: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const VIEW_H = H + 24;        // the field and a strip of ground below it

const LOOKS = {
    morning: { sky: ['#7ea6cf', '#fbe3bd'], sun: [110, 210, '#fff4d0'], hills: ['#a7a9b4', '#a9a27c'] },
    day: { sky: ['#4f97cf', '#d5ecef'], sun: [540, 70, '#fffbe0'], hills: ['#9dbbb4', '#9fae74'] },
    evening: { sky: ['#5f86b4', '#ffd793'], sun: [530, 230, '#fff0b8'], hills: ['#a89a94', '#b09a5e'] },
    dusk: { sky: ['#54568f', '#f3a987'], sun: [120, 290, '#ffe0a6'], hills: ['#7f6b8e', '#8d7360'] },
};

/** The same "random" number for the same n, so that scenery stays where it is. */
const speckle = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function draw(run, time) {
    const scale = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run.field), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    run.walls.forEach(drawWall);
    drawBanner(run, time);
    if (run.cord) drawCord(run.cord);
    drawHand(run, time);
    for (const t of run.thistles) drawThistle(t);
    drawEffects(time);
}

function disc(c, x, y, rx, ry = rx, turn = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
}

function line(c, ...points) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
}

// ---------------------------------------------------------------------------
// Scenery: painted once for each field and size
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor(field) {
    const { look } = FIELDS[field];
    const key = [look, canvas.width, canvas.height].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / W, canvas.width / W);
        paintScenery(c, LOOKS[look]);
    }
    return scenery;
}

function paintScenery(c, { sky, sun: [sunX, sunY, light], hills }) {
    const fade = c.createLinearGradient(0, 0, 0, H - 60);
    fade.addColorStop(0, sky[0]);
    fade.addColorStop(1, sky[1]);
    c.fillStyle = fade;
    c.fillRect(0, 0, W, VIEW_H);
    c.fillStyle = light;
    for (const [r, alpha] of [[70, 0.15], [46, 0.2], [26, 1]]) {
        c.globalAlpha = alpha;
        disc(c, sunX, sunY, r);
    }
    c.globalAlpha = 1;
    hills.forEach((colour, i) => {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(0, VIEW_H);
        for (let x = 0; x <= W; x += 10) c.lineTo(x, 345 + i * 35 + Math.sin(x / 95 + i * 2) * 20 + Math.sin(x / 37 + i) * 6);
        c.lineTo(W, VIEW_H);
        c.fill();
    });

    // Standing corn, row before row, then the stubble the hand walks on.
    c.lineCap = 'round';
    for (let row = 0; row < 4; row++) {
        const y = 442 + row * 11;
        c.fillStyle = ['#c79b45', '#d0a44b', '#d9ae52', '#c89a42'][row];
        c.fillRect(0, y - 8, W, 40);
        for (let i = 0; i < 110; i++) {
            const n = row * 200 + i;
            const x = i * 5.9 + speckle(n) * 5;
            const top = y - 20 - speckle(n + 0.5) * 9;
            const lean = (speckle(n + 0.3) - 0.5) * 7;
            c.strokeStyle = speckle(n + 0.7) > 0.5 ? '#e8c46c' : '#ad8236';
            c.lineWidth = 1.2;
            line(c, [x, y], [x + lean, top]);
            c.fillStyle = '#eccb77';
            disc(c, x + lean, top - 3, 1.7, 4.2, lean / 12);
        }
    }
    c.fillStyle = '#8a6535';
    c.fillRect(0, H, W, VIEW_H - H);
    c.fillStyle = '#a67c42';
    c.fillRect(0, H, W, 4);
    c.strokeStyle = '#6d4e28';
    for (let i = 0; i < 60; i++) line(c, [speckle(i) * W, H + 9 + speckle(i + 0.4) * 12], [speckle(i) * W + 6, H + 9 + speckle(i + 0.4) * 12]);
}

function drawWall({ kind, x, y, w, h }) {
    if (kind === 'stone') {
        ctx.fillStyle = '#6e6353';
        ctx.fillRect(x, y, w, h);
        const count = Math.round(w / 24);
        for (let row = 0; row < 2; row++) {
            for (let i = 0; i < count; i++) {
                const each = w / count;
                const shift = row && i < count - 1 ? each / 3 : 0;
                ctx.fillStyle = ['#a99b84', '#b8ab93', '#9c8f79'][(i + row) % 3];
                ctx.fillRect(x + i * each + shift + 1, y + (row * h) / 2 + 1, each - shift - 2, h / 2 - 2);
            }
        }
        return;
    }
    ctx.fillStyle = '#5b4222';
    ctx.fillRect(x, y + 3, w, h - 6);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (let i = 0; i * 7 < w - 10; i++) {
        ctx.strokeStyle = ['#8c6a3a', '#6f8a3f', '#a37f48'][i % 3];
        line(ctx, [x + 3 + i * 7, y + 2 + speckle(i) * 4], [x + 9 + i * 7, y + h - 2 - speckle(i + 0.5) * 4]);
    }
    ctx.strokeStyle = '#e3cf9e'; // the bindings show that it can come down
    for (const at of [0.2, 0.8]) line(ctx, [x + w * at, y], [x + w * at, y + h]);
}

// ---------------------------------------------------------------------------
// The hand, the cord and the thistles
// ---------------------------------------------------------------------------

function drawCord({ x, top }) {
    for (const [colour, width, dash] of [['#4a3216', 5, []], ['#f3dfaa', 2.5, [6, 3]]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.lineCap = 'butt';
        ctx.setLineDash(dash);
        line(ctx, [x, H - 30], [x, top + 6]);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = '#4a3216';
    ctx.strokeStyle = '#4a3216';
    ctx.lineWidth = 3;
    ctx.beginPath(); // a grapple of three hooks
    ctx.arc(x - 5, top + 6, 5, 0, Math.PI);
    ctx.moveTo(x + 10, top + 6);
    ctx.arc(x + 5, top + 6, 5, 0, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, top - 2);
    ctx.lineTo(x - 4, top + 8);
    ctx.lineTo(x + 4, top + 8);
    ctx.fill();
}

function drawHand(run, time) {
    const { x, move, facing } = run.hand;
    const stride = move && !run.stung ? Math.sin(time / 55) * 7 : 0;
    ctx.save();
    ctx.translate(x, H);
    if (run.stung > 0 && !calm.matches) ctx.translate(Math.sin(time / 25) * 2, 0);
    ctx.scale(facing, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 5;
    line(ctx, [-3, -12], [-4 - stride, -2]);
    line(ctx, [3, -12], [4 + stride, -2]);
    ctx.fillStyle = '#f4ead2'; // the tunic
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, -31);
    ctx.lineTo(7, -31);
    ctx.lineTo(11, -9);
    ctx.lineTo(-11, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a5402d';
    ctx.fillRect(-9, -21, 18, 4);
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 4.5;
    line(ctx, [6, -28], run.cord ? [9, -40] : [12, -19]);
    line(ctx, [-6, -28], [-11, -19]);
    ctx.fillStyle = '#9b683e';
    disc(ctx, 0, -38, 7);
    ctx.fillStyle = '#2f6f8f'; // the headcloth
    ctx.beginPath();
    ctx.arc(0, -39, 8, Math.PI, 0);
    ctx.lineTo(8, -37);
    ctx.lineTo(-5, -37);
    ctx.lineTo(-10, -27);
    ctx.lineTo(-8, -39);
    ctx.fill();
    ctx.fillStyle = '#20140a';
    disc(ctx, 4, -36.5, 1.2);
    ctx.restore();
}

const TUFTS = ['#d763b4', '#c653c0', '#a950cf', '#8d56d8'];

/** A ball of thistle. It fills its circle, so what is seen is what stings. */
function drawThistle(t) {
    const r = RADII[t.tier];
    const spikes = 12 + t.tier * 4;
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.x / r / 1.5); // it rolls the way it drifts
    ctx.fillStyle = '#2c3a1a';
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
        const angle = (i / spikes) * Math.PI;
        const reach = i % 2 ? r * 0.78 : r;
        ctx.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
    }
    ctx.fill();
    ctx.fillStyle = '#5f7f35';
    disc(ctx, 0, 0, r * 0.76);
    ctx.strokeStyle = '#a9c46c';
    ctx.lineWidth = Math.max(1, r / 20);
    ctx.beginPath();
    for (let i = 0; i < spikes; i++) {
        const angle = (i / spikes) * Math.PI * 2;
        const near = r * (i % 2 ? 0.45 : 0.3);
        ctx.moveTo(Math.cos(angle) * near, Math.sin(angle) * near);
        ctx.lineTo(Math.cos(angle + 0.2) * r * 0.7, Math.sin(angle + 0.2) * r * 0.7);
    }
    ctx.stroke();
    ctx.fillStyle = TUFTS[t.tier];
    const heads = t.tier + 2;
    for (let i = 0; i < heads; i++) {
        const angle = (i / heads) * Math.PI * 2;
        disc(ctx, Math.cos(angle) * r * 0.42, Math.sin(angle) * r * 0.42, r * 0.22);
    }
    ctx.restore();
}

// ---------------------------------------------------------------------------
// Passing things
// ---------------------------------------------------------------------------

const EFFECT_MS = 900;
let effects = [];             // { kind, x, y, r, text, since }
let banner = null;            // { text, since }

/** Shows what a step of the game brought about. */
function showStep(now, time) {
    for (const p of now.popped) effects.push({ kind: 'down', x: p.x, y: p.y, r: RADII[p.tier], text: `+${p.points}`, since: time });
    for (const w of now.cut) effects.push({ kind: 'twigs', x: w.x + w.w / 2, y: w.y, r: w.w / 2, text: '', since: time });
}

function clearEffects() {
    effects = [];
    banner = null;
}

function showBanner(text, time) {
    banner = { text, since: time };
}

function drawEffects(time) {
    effects = effects.filter((e) => time - e.since < EFFECT_MS);
    for (const e of effects) {
        const t = clamp((time - e.since) / EFFECT_MS, 0, 1);
        ctx.globalAlpha = 1 - t;
        if (!calm.matches) for (let i = 0; i < 12; i++) {
            const angle = i * 2.4;
            if (e.kind === 'down') {
                const far = e.r * (0.4 + t * 1.5);
                const x = e.x + Math.cos(angle) * far + t * 14;
                const y = e.y + Math.sin(angle) * far - t * 10;
                ctx.strokeStyle = '#fffaf0';
                ctx.lineWidth = 1.2;
                line(ctx, [x, y], [x + 3, y + 6]);
                ctx.fillStyle = '#fffaf0';
                disc(ctx, x, y, 2.6);
            } else {
                ctx.strokeStyle = '#8c6a3a';
                ctx.lineWidth = 3;
                const x = e.x + (i / 5.5 - 1) * e.r;
                const y = e.y + t * t * 150 + (i % 3) * 5;
                line(ctx, [x, y], [x + Math.cos(angle + t * 5) * 11, y + Math.sin(angle + t * 5) * 11]);
            }
        }
        if (e.text) write(e.text, clamp(e.x, 24, W - 24), Math.max(20, e.y - t * 26), 17, '#fff3b8');
        ctx.globalAlpha = 1;
    }
}

function write(text, x, y, size, colour) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = '#3a2810';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

const BANNER_MS = 1800;

function drawBanner(run, time) {
    if (run.lives === 0) return; // the card says it
    if (run.stung > 0) {
        write(run.lives === 1 ? 'Stung! One life left' : `Stung! ${run.lives} lives left`, W / 2, 352, 30, '#ffd9c2');
        return;
    }
    if (!banner) return;
    const age = time - banner.since;
    if (age > BANNER_MS) {
        banner = null;
        return;
    }
    ctx.globalAlpha = clamp((BANNER_MS - age) / 500, 0, 1);
    write(banner.text, W / 2, 352, 30, '#fff3b8');
    ctx.globalAlpha = 1;
}
