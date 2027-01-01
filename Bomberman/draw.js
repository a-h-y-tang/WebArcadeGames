// Fallow Ground: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const CELL = 40;              // the picture is thought of as 520 by 440, whatever its real size
const WIDTH = COLS * CELL;
const HEIGHT = ROWS * CELL;
const middle = (cell) => cell * CELL + CELL / 2;

const LOOKS = {
    morning: { ground: '#b98a5a', light: '#cfa170', dark: '#9c7146', shade: 'rgba(255, 226, 160, 0.12)' },
    day: { ground: '#c49a62', light: '#d8b17a', dark: '#a77f4b', shade: 'rgba(255, 255, 255, 0)' },
    evening: { ground: '#b67f4e', light: '#cc9762', dark: '#98663b', shade: 'rgba(255, 130, 40, 0.13)' },
    dusk: { ground: '#9b7a66', light: '#b08d77', dark: '#7f614f', shade: 'rgba(60, 50, 130, 0.18)' },
    rain: { ground: '#8d7c69', light: '#a2907b', dark: '#716252', shade: 'rgba(40, 70, 110, 0.18)' },
};

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** The same "random" number for the same n, so that scenery stays where it is. */
const speckle = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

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

/** Paints something with the middle of a cell as its origin. */
function at(x, y, paint) {
    ctx.save();
    ctx.translate(middle(x), middle(y));
    paint(ctx);
    ctx.restore();
}

function draw(run, time) {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    for (const [cell, kind] of run.gifts) {
        const [x, y] = cell.split(',').map(Number);
        if (run.grid[y][x] === OPEN) at(x, y, (c) => paintGift(c, kind));
    }
    for (const { col, row, fuse } of run.bundles) at(col, row, (c) => paintBundle(c, fuse, time));
    for (const { col, row, left } of run.flames) at(col, row, (c) => paintFlame(c, left / FLAME, time, col * 7 + row));
    for (const serpent of run.serpents) {
        const { x, y } = place(serpent);
        at(x, y, (c) => paintSerpent(c, serpent, time));
    }
    drawFarmer(run.farmer, time);
    drawStock(run);
    drawEffects(time);
    drawBanner(time);
}

// ---------------------------------------------------------------------------
// Ground, stone and thorns: painted again only when one of them changes
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor({ field, grid }) {
    const key = [field, canvas.width, grid].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / WIDTH, canvas.width / WIDTH);
        c.lineCap = 'round';
        const look = LOOKS[FIELDS[field].look];
        paintGround(c, look);
        for (const paint of [paintShadow, paintTile]) {
            grid.forEach((row, y) => row.forEach((tile, x) => { if (tile !== OPEN) paint(c, tile, x, y); }));
        }
        c.fillStyle = look.shade;
        c.fillRect(0, 0, WIDTH, HEIGHT);
    }
    return scenery;
}

function paintGround(c, { ground, light, dark }) {
    c.fillStyle = ground;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 420; i++) {
        c.fillStyle = i % 2 ? light : dark;
        c.globalAlpha = 0.25 + speckle(i + 0.2) * 0.35;
        disc(c, speckle(i) * WIDTH, speckle(i + 0.5) * HEIGHT, 1 + speckle(i + 0.7) * 5, 0.8 + speckle(i + 0.9) * 1.6);
    }
    c.globalAlpha = 1;
}

function paintShadow(c, tile, x, y) {
    c.fillStyle = 'rgba(40, 22, 8, 0.28)';
    c.beginPath();
    c.roundRect(x * CELL + 3, y * CELL + 6, CELL - 1, CELL - 2, 9);
    c.fill();
}

function paintTile(c, tile, x, y) {
    c.save();
    c.translate(x * CELL, y * CELL);
    (tile === THORNS ? paintThorns : paintStone)(c, y * COLS + x);
    c.restore();
}

/** A tangle of briers, with spines and here and there a red hip. */
function paintThorns(c, n) {
    c.fillStyle = '#39421f';
    c.beginPath();
    c.roundRect(2, 2, CELL - 4, CELL - 4, 12);
    c.fill();
    for (let i = 0; i < 9; i++) {
        const turn = speckle(n * 13 + i) * Math.PI;
        const [x, y] = [9 + speckle(n * 17 + i) * 22, 9 + speckle(n * 19 + i) * 22];
        const [dx, dy] = [Math.cos(turn) * 10, Math.sin(turn) * 10];
        c.strokeStyle = ['#6f7a36', '#8a8f4a', '#5b6530'][i % 3];
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(x - dx, y - dy);
        c.quadraticCurveTo(x + dy * 0.5, y - dx * 0.5, x + dx, y + dy);
        c.stroke();
        c.strokeStyle = '#d6cf9a';
        c.lineWidth = 1.1;
        for (const k of [-0.5, 0.1, 0.6]) line(c, [x + dx * k, y + dy * k], [x + dx * k - dy * 0.35, y + dy * k + dx * 0.35]);
    }
    c.fillStyle = '#c8452f';
    for (let i = 0; i < 2; i++) disc(c, 9 + speckle(n * 7 + i) * 22, 9 + speckle(n * 7 + i + 0.5) * 22, 1.9);
}

function paintStone(c, n) {
    c.fillStyle = '#57534e';
    c.beginPath();
    c.roundRect(0.5, 0.5, CELL - 1, CELL - 1, 7);
    c.fill();
    c.fillStyle = ['#a39d92', '#aea89c', '#989287'][Math.floor(speckle(n) * 3)];
    c.beginPath();
    c.roundRect(2, 2, CELL - 5, CELL - 7, 7);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.beginPath();
    c.roundRect(5, 4, CELL - 13, 6, 3);
    c.fill();
    c.strokeStyle = 'rgba(60, 54, 46, 0.45)';
    c.lineWidth = 1.2;
    const [x, y] = [10 + speckle(n + 0.3) * 16, 14 + speckle(n + 0.6) * 8];
    line(c, [x, y], [x + 5, y + 5], [x + 2, y + 11]);
}

// ---------------------------------------------------------------------------
// Things and walkers
// ---------------------------------------------------------------------------

function paintSticks(c) {
    for (const [colour, width] of [['#3b2210', 6], ['#9a6a38', 3.4]]) {
        c.strokeStyle = colour;
        c.lineWidth = width;
        for (const [x1, y1, x2, y2] of [[-11, 6, 10, -4], [-11, -3, 11, 5], [-10, 1.5, 11, 0.5]]) line(c, [x1, y1], [x2, y2]);
    }
    c.strokeStyle = '#ead9a8';
    c.lineWidth = 2.6;
    line(c, [-1, -5.5], [0, 6.5]);
}

function paintJar(c) {
    c.fillStyle = '#5a2a12';
    disc(c, 0, 3.5, 9.5, 10);
    c.fillRect(-4.5, -12, 9, 8);
    c.fillStyle = '#d3763a';
    disc(c, 0, 3.5, 7.8, 8.3);
    c.fillRect(-3, -9, 6, 6);
    c.fillStyle = '#ffd66b';
    disc(c, 0, -10.5, 4.6, 2);
    c.fillStyle = 'rgba(255, 255, 255, 0.45)';
    disc(c, -3, 1.5, 1.6, 3.4, 0.3);
}

function paintGift(c, kind) {
    c.fillStyle = 'rgba(255, 246, 214, 0.9)';
    disc(c, 0, 0, 17);
    c.strokeStyle = '#f5b94a';
    c.lineWidth = 2;
    c.stroke();
    if (kind === 'oil') paintJar(c);
    else paintSticks(c);
}

/** The flame on a bundle grows as its time runs out. */
function paintBundle(c, fuse, time) {
    const near = 1 - clamp(fuse / FUSE, 0, 1);
    c.fillStyle = 'rgba(40, 22, 8, 0.3)';
    disc(c, 1, 8, 15, 6);
    c.save();
    c.translate(0, 4);
    c.scale(1.15, 1.15);
    paintSticks(c);
    c.restore();
    const flicker = calm.matches ? 0 : Math.sin(time / (90 - near * 50)) * (1 + near * 2);
    tongue(c, 0, 4, 5 + near * 8, 9 + near * 14 + flicker, '#e2531b');
    tongue(c, 0, 4, 3 + near * 4, 5 + near * 8 + flicker, '#ffd75e');
}

/** One tongue of flame, standing at (x, y). */
function tongue(c, x, y, wide, high, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(x - wide / 2, y - high * 0.2);
    c.quadraticCurveTo(x - wide * 0.45, y - high * 0.6, x, y - high);
    c.quadraticCurveTo(x + wide * 0.45, y - high * 0.6, x + wide / 2, y - high * 0.2);
    c.quadraticCurveTo(x, y + high * 0.3, x - wide / 2, y - high * 0.2);
    c.fill();
}

/** A cell on fire. It fills the cell, because all of the cell burns. */
function paintFlame(c, left, time, n) {
    const strength = Math.min(1, left * 2.5);
    c.globalAlpha = strength;
    c.fillStyle = 'rgba(244, 110, 30, 0.75)';
    c.beginPath();
    c.roundRect(-19, -19, 38, 38, 9);
    c.fill();
    for (const [x, y, size, i] of [[-10, 2, 0.9, 0], [10, 0, 0.9, 1], [-6, 16, 1, 2], [8, 17, 1, 3], [0, 10, 1.2, 4]]) {
        const wave = calm.matches ? 0 : Math.sin(time / 60 + n + i * 2) * 3;
        tongue(c, x, y, 15 * size, 24 * size + wave, '#ffb52e');
        tongue(c, x, y, 8 * size, 14 * size + wave, '#fff3b0');
    }
}

const TURNS = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

function paintSerpent(c, { dir, col, row }, time) {
    c.rotate(TURNS[dir ?? 'right']);
    const phase = calm.matches ? 0 : time / 110 + col + row;
    const spine = [];
    for (let i = 0; i <= 14; i++) spine.push([-17 + i * 2, Math.sin(phase - i * 0.62) * 5 * (1 - i / 22)]);
    c.lineJoin = 'round';
    for (const [colour, width, shift] of [['rgba(40, 22, 8, 0.3)', 9, 3], ['#3d0d1c', 10, 0], ['#b92f4c', 7, 0]]) {
        c.strokeStyle = colour;
        c.lineWidth = width;
        c.beginPath();
        spine.forEach(([x, y], i) => (i ? c.lineTo(x, y + shift) : c.moveTo(x, y + shift)));
        c.stroke();
    }
    c.fillStyle = '#ffd27a';
    for (let i = 1; i < 13; i += 3) disc(c, ...spine[i], 1.9);
    const [x, y] = spine[14];
    c.strokeStyle = '#ffe9e0';
    c.lineWidth = 1.2;
    line(c, [x + 6, y], [x + 9, y]);
    c.fillStyle = '#3d0d1c';
    disc(c, x + 1, y, 8, 6.6);
    c.fillStyle = '#cf3f5d';
    disc(c, x + 1, y, 6.4, 5);
    for (const side of [-1, 1]) {
        c.fillStyle = '#fff';
        disc(c, x + 3, y + side * 2.9, 1.9);
        c.fillStyle = '#1c060c';
        disc(c, x + 3.6, y + side * 2.9, 1);
    }
}

function drawFarmer(farmer, time) {
    const { x, y } = place(farmer);
    const stride = farmer.left > 0 && !calm.matches ? Math.sin(time / 45) : 0;
    at(x, y, (c) => paintFarmer(c, farmer.dir, stride));
    if (farmer.shield > 0) {
        const pulse = calm.matches ? 0 : Math.sin(time / 90) * 1.5;
        ctx.globalAlpha = Math.min(1, farmer.shield * 2);
        ctx.strokeStyle = '#fffbe4';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(middle(x), middle(y), 19 + pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

function paintFarmer(c, dir, stride) {
    c.fillStyle = 'rgba(40, 22, 8, 0.3)';
    disc(c, 0, 16, 11, 4);
    c.fillStyle = '#6b4526';
    disc(c, -4.5, 14 + stride * 2, 3.6, 3);
    disc(c, 4.5, 14 - stride * 2, 3.6, 3);
    // A long tunic with a belt.
    c.fillStyle = '#17477f';
    c.beginPath();
    c.moveTo(-7.5, -4);
    c.lineTo(7.5, -4);
    c.lineTo(11, 13);
    c.quadraticCurveTo(0, 16, -11, 13);
    c.fill();
    c.fillStyle = '#3f86d6';
    c.beginPath();
    c.moveTo(-6, -4);
    c.lineTo(6, -4);
    c.lineTo(9, 11.5);
    c.quadraticCurveTo(0, 14, -9, 11.5);
    c.fill();
    c.strokeStyle = '#f0d9a2';
    c.lineWidth = 2;
    line(c, [-7, 4], [7, 4]);
    const look = WAYS[dir][0];
    c.fillStyle = '#d9a374';
    disc(c, -8.5, 3 + stride * 2, 2.6);
    disc(c, 8.5, 3 - stride * 2, 2.6);
    disc(c, 0, -9, 7, 7.2);
    // A headcloth, and a face when it is not turned away.
    c.fillStyle = '#fff4d6';
    c.beginPath();
    if (dir === 'up') {
        c.ellipse(0, -9.5, 8.2, 8.4, 0, 0, Math.PI * 2);
    } else {
        c.ellipse(0, -10.5, 8.2, 8, 0, Math.PI, 0);
        c.lineTo(8.6, -1.5);
        c.lineTo(5 + look * 1.5, -9);
        c.lineTo(-5 + look * 1.5, -9);
        c.lineTo(-8.6, -1.5);
    }
    c.fill();
    c.strokeStyle = '#c23b2e';
    c.lineWidth = 2.2;
    line(c, [-7.6, -12], [7.6, -12]);
    if (dir === 'up') return;
    c.fillStyle = '#2c1a0e';
    disc(c, -2.5 + look * 2.5, -7.5, 1.2);
    disc(c, 2.5 + look * 2.5, -7.5, 1.2);
    c.fillStyle = '#5b3a20';
    disc(c, look * 2, -3.6, 4, 2.2);
}

/** What the farmer has gathered, on the wall at the foot of the field. */
function drawStock({ most, reach }) {
    const y = HEIGHT - CELL / 2;
    ctx.fillStyle = 'rgba(33, 22, 13, 0.82)';
    ctx.beginPath();
    ctx.roundRect(6, y - 15, 138, 30, 15);
    ctx.fill();
    [[24, paintSticks, most], [94, paintJar, reach]].forEach(([x, paint, count]) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(0.85, 0.85);
        paint(ctx);
        ctx.restore();
        lettering(`×${count}`, x + 27, y + 1, 17);
    });
}

// ---------------------------------------------------------------------------
// What just happened, shown for a moment
// ---------------------------------------------------------------------------

let effects = [];             // { from, last, paint(t), t going from 0 to 1 }
let banner = null;            // the name of the field as it begins

function clearEffects() {
    effects = [];
    banner = null;
}

const showBanner = (text, time) => { banner = { text, from: time }; };

/** Turns what a step returned into things to see. */
function showStep(now, time) {
    const add = (last, paint) => effects.push({ from: time, last, paint });
    for (const [x, y] of now.burnt) add(600, (t) => scatter(x, y, t, 24, ['#3a2a1a', '#8a8f4a', '#f08a2c']));
    for (const { x, y } of now.caught) {
        add(900, (t) => {
            slipAway(x, y, t);
            label(`+${SERPENT_POINTS}`, x, y, t);
        });
    }
    for (const { kind, x, y } of now.found) add(1100, (t) => label(kind === 'oil' ? 'Fire reaches further' : 'One more bundle', x, y, t));
    if (now.hurt) {
        const { x, y } = now.hurt;
        add(700, (t) => scatter(x, y, t, 32, ['#3f86d6', '#fff4d6', '#f08a2c']));
    }
}

function drawEffects(time) {
    effects = effects.filter((e) => time - e.from < e.last);
    for (const e of effects) {
        ctx.save();
        e.paint(clamp((time - e.from) / e.last, 0, 1));
        ctx.restore();
    }
}

function scatter(x, y, t, far, colours) {
    const spread = calm.matches ? 0.5 : 1 - (1 - t) ** 2;
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 12; i++) {
        const turn = i * 0.5236 + speckle(i);
        const out = far * spread * (0.5 + speckle(i + 0.5) * 0.6);
        ctx.fillStyle = colours[i % colours.length];
        disc(ctx, middle(x) + Math.cos(turn) * out, middle(y) + Math.sin(turn) * out, 3.2 * (1 - t * 0.5), 2.2, turn);
    }
}

/** A serpent goes down its hole from the fire. */
function slipAway(x, y, t) {
    ctx.save();
    ctx.translate(middle(x), middle(y));
    ctx.globalAlpha = Math.min(1, 2 - t * 2);
    ctx.fillStyle = '#2b170a';
    disc(ctx, 0, 5, 14, 9);
    ctx.beginPath();
    ctx.rect(-25, -40, 50, 47);
    ctx.clip();
    ctx.translate(0, calm.matches ? 12 : t * 40);
    paintSerpent(ctx, { dir: 'down', col: 0, row: 0 }, 0);
    ctx.restore();
}

function label(text, x, y, t) {
    const edge = text.length * 4 + 6; // about half as wide as the words
    ctx.globalAlpha = Math.min(1, 2 - t * 2);
    lettering(text, clamp(middle(x), edge, WIDTH - edge), Math.max(14, middle(y) - 18 - t * 16), 15);
}

function lettering(text, x, y, size) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(40, 24, 8, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(text, x, y);
}

function drawBanner(time) {
    if (!banner) return;
    const t = (time - banner.from) / 2000;
    if (t >= 1) {
        banner = null;
        return;
    }
    ctx.globalAlpha = Math.min(1, 3 - t * 3);
    lettering(banner.text, WIDTH / 2, HEIGHT / 2, 28);
    ctx.globalAlpha = 1;
}
