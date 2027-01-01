// Boar out of the Wood: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const LOOKS = {
    morning: { ground: '#c9a873', light: '#dcc08e', dark: '#b08f5c', grass: '#8d9a4e', shade: 'rgba(255, 226, 160, 0.10)' },
    day: { ground: '#d3b47c', light: '#e5cb97', dark: '#b99a62', grass: '#93a452', shade: 'rgba(255, 255, 255, 0)' },
    evening: { ground: '#c79a63', light: '#ddb47c', dark: '#a97d4a', grass: '#848a42', shade: 'rgba(255, 140, 50, 0.13)' },
    dusk: { ground: '#a98f79', light: '#bda38c', dark: '#8d745f', grass: '#6f7a4c', shade: 'rgba(60, 50, 130, 0.20)' },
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

function draw(run, time) {
    const scale = canvas.width / SIZE;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    for (const boar of run.boars) drawWalker(boar, paintBoar, time);
    const { keeper } = run;
    if (keeper.down === 0) {
        drawWalker(keeper, paintKeeper, time);
        if (keeper.shield > 0) drawShelter(keeper, time);
    }
    run.shots.forEach(drawShot);
    drawEffects(time);
    drawBanner(time);
}

// ---------------------------------------------------------------------------
// Ground, hedge, stone and vine: painted again only when one of them changes
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor({ field, grid, vine }) {
    const key = [field, vine, canvas.width, grid].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / SIZE, canvas.width / SIZE);
        c.lineCap = 'round';
        const look = LOOKS[FIELDS[field].look];
        paintGround(c, look);
        for (const paint of [paintShadow, paintTile]) {
            grid.forEach((row, cy) => row.forEach((tile, cx) => { if (tile !== OPEN) paint(c, tile, cx, cy); }));
        }
        paintVine(c, vine);
        c.fillStyle = look.shade;
        c.fillRect(0, 0, SIZE, SIZE);
    }
    return scenery;
}

function paintGround(c, { ground, light, dark, grass }) {
    c.fillStyle = ground;
    c.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 420; i++) {
        c.fillStyle = i % 2 ? light : dark;
        c.globalAlpha = 0.25 + speckle(i + 0.2) * 0.35;
        disc(c, speckle(i) * SIZE, speckle(i + 0.5) * SIZE, 1 + speckle(i + 0.7) * 5, 0.8 + speckle(i + 0.9) * 1.6);
    }
    c.globalAlpha = 1;
    c.strokeStyle = grass;
    c.lineWidth = 1.3;
    for (let i = 0; i < 90; i++) {
        const [x, y] = [speckle(i + 900) * SIZE, speckle(i + 900.5) * SIZE];
        for (const lean of [-3, 0, 3]) line(c, [x, y], [x + lean, y - 5]);
    }
    // The edge of the wood that the boars come out of.
    c.fillStyle = 'rgba(34, 52, 24, 0.35)';
    for (let i = 0; i < 26; i++) disc(c, i * 19.5, -2, 15 + speckle(i) * 5, 7 + speckle(i + 0.3) * 6);
}

function paintShadow(c, tile, cx, cy) {
    c.fillStyle = 'rgba(50, 32, 12, 0.28)';
    c.beginPath();
    c.roundRect(cx * CELL + 2, cy * CELL + 5, CELL, CELL - 1, 8);
    c.fill();
}

function paintTile(c, tile, cx, cy) {
    c.save();
    c.translate(cx * CELL, cy * CELL);
    (tile === HEDGE ? paintHedge : paintStone)(c, cy * COLS + cx);
    c.restore();
}

function paintHedge(c, n) {
    c.fillStyle = '#2f5426';
    c.beginPath();
    c.roundRect(0.5, 0.5, CELL - 1, CELL - 1, 9);
    c.fill();
    for (let i = 0; i < 26; i++) {
        const [x, y] = [4 + speckle(n * 31 + i) * 24, 4 + speckle(n * 31 + i + 0.5) * 24];
        c.fillStyle = ['#3f6f30', '#4f8539', '#67a047'][i % 3];
        disc(c, x, y, 4.2, 2.4, speckle(n + i) * Math.PI);
    }
    for (let i = 0; i < 3; i++) {
        c.fillStyle = '#f6ecd8';
        disc(c, 6 + speckle(n * 7 + i) * 20, 6 + speckle(n * 7 + i + 0.5) * 20, 1.5);
    }
}

function paintStone(c, n) {
    c.fillStyle = '#5f5b55';
    c.beginPath();
    c.roundRect(0, 0, CELL, CELL, 3);
    c.fill();
    for (let row = 0; row < 3; row++) {
        const split = 9 + speckle(n * 3 + row) * 13;
        for (const [x, w] of [[1, split - 1.5], [split + 1, CELL - split - 2]]) {
            const y = 1 + row * 10.3;
            c.fillStyle = ['#a39d92', '#b3ada2', '#918b81'][Math.floor(speckle(n + row + x) * 3)];
            c.beginPath();
            c.roundRect(x, y, w, 9.3, 2.5);
            c.fill();
            c.fillStyle = 'rgba(255, 255, 255, 0.28)';
            c.fillRect(x + 2, y + 1, w - 4, 1.6);
        }
    }
}

function paintVine(c, whole) {
    c.save();
    c.translate(VINE[0] * CELL, VINE[1] * CELL);
    c.fillStyle = '#7b5a35';
    c.beginPath();
    c.roundRect(1, 1, 30, 30, 5);
    c.fill();
    if (whole) {
        c.strokeStyle = '#d8b67c';
        c.lineWidth = 2;
        line(c, [5, 29], [5, 7]);
        line(c, [27, 29], [27, 7]);
        line(c, [3, 9], [29, 9]);
        c.strokeStyle = '#4a2f17';
        c.lineWidth = 3;
        line(c, [16, 30], [14, 22], [17, 15], [16, 9]);
        for (let i = 0; i < 12; i++) {
            c.fillStyle = i % 2 ? '#5fa03f' : '#7dbd52';
            disc(c, 4 + i * 2.2, 7 + speckle(i) * 6, 3.4, 2.6, i);
        }
        for (const [x, y] of [[9, 15], [23, 15], [16, 19]]) {
            for (const [dx, dy] of [[-2.2, 0], [2.2, 0], [0, 0.5], [-1.2, 3], [1.2, 3], [0, 5.6]]) {
                c.fillStyle = '#6a2c86';
                disc(c, x + dx, y + dy, 2.1);
                c.fillStyle = '#b77fd0';
                disc(c, x + dx - 0.6, y + dy - 0.6, 0.7);
            }
        }
    } else {
        c.strokeStyle = '#4a2f17';
        c.lineWidth = 3;
        line(c, [16, 30], [14, 24], [20, 20]);
        line(c, [5, 26], [13, 18]);
        line(c, [18, 12], [28, 22]);
        c.fillStyle = '#8a8a4a';
        for (let i = 0; i < 9; i++) disc(c, 5 + speckle(i) * 22, 8 + speckle(i + 0.5) * 20, 3, 1.8, i);
    }
    c.restore();
}

// ---------------------------------------------------------------------------
// Keeper and boars, seen from above. They are painted facing up and turned.
// ---------------------------------------------------------------------------

const TURNS = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

// Lining up with a lane happens in one step. On the screen it is a quick glide.
const shown = new WeakMap(); // walker -> where it was last drawn

function drawWalker(walker, paint, time) {
    const was = shown.get(walker) || { x: walker.x, y: walker.y };
    const gap = Math.hypot(walker.x - was.x, walker.y - was.y);
    const ease = gap > CELL ? 1 : 0.45;
    const at = { x: was.x + (walker.x - was.x) * ease, y: was.y + (walker.y - was.y) * ease };
    shown.set(walker, at);
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.fillStyle = 'rgba(50, 32, 12, 0.28)';
    disc(ctx, 1.5, 3, 12, 12);
    ctx.rotate(TURNS[walker.dir]);
    paint(ctx, gap > 0.2 && !calm.matches ? Math.sin(time / 55) : 0);
    ctx.restore();
}

function paintBoar(c, stride) {
    c.fillStyle = '#2c1c12';
    for (const [x, y, s] of [[-7, -5, 1], [7, -5, -1], [-7, 8, -1], [7, 8, 1]]) disc(c, x, y + s * stride * 2.5, 2.6, 3.6);
    c.strokeStyle = '#2c1c12';
    c.lineWidth = 1.6;
    line(c, [0, 12], [2 + stride * 2, 16]);
    c.fillStyle = '#5a3c28';
    disc(c, 0, 2, 9.5, 12);
    c.fillStyle = '#6f4d34';
    disc(c, 0, -9, 6.5, 6.5);
    c.fillStyle = '#4a2f1e';
    disc(c, -5.5, -6.5, 2.4, 3.4, -0.6);
    disc(c, 5.5, -6.5, 2.4, 3.4, 0.6);
    c.strokeStyle = '#2c1c12';
    c.lineWidth = 2.6;
    line(c, [0, -5], [0, 11]);
    c.fillStyle = '#c48d78';
    disc(c, 0, -14.5, 3.6, 2.4);
    c.strokeStyle = '#fff6e0';
    c.lineWidth = 1.8;
    line(c, [-4, -12], [-6, -16]);
    line(c, [4, -12], [6, -16]);
    c.fillStyle = '#fff';
    disc(c, -3, -10, 1.1);
    disc(c, 3, -10, 1.1);
}

function paintKeeper(c, stride) {
    c.fillStyle = '#6b4526';
    disc(c, -4.5, -2 + stride * 5, 3, 4.5);
    disc(c, 4.5, -2 - stride * 5, 3, 4.5);
    c.strokeStyle = '#d9a374';
    c.lineWidth = 4;
    line(c, [9, 1], [9, -8]);
    line(c, [-9, 1], [-7, -6]);
    c.strokeStyle = '#3a2413';
    c.lineWidth = 1.4;
    line(c, [9, -8], [7, -15], [10, -15], [9, -8]);
    c.fillStyle = '#1f5fa8';
    disc(c, 0, 2.5, 12.5, 8);
    c.fillStyle = '#3c82d0';
    disc(c, 0, 1.5, 10.5, 6);
    // Face to the front, and a headcloth that hangs down behind.
    c.fillStyle = '#d9a374';
    disc(c, 0, -6, 4.6, 4.2);
    c.fillStyle = '#fff4d6';
    c.beginPath();
    c.moveTo(-6.5, -3);
    c.quadraticCurveTo(0, -11, 6.5, -3);
    c.lineTo(8, 11);
    c.quadraticCurveTo(0, 14, -8, 11);
    c.fill();
    c.strokeStyle = '#c23b2e';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6.6, -1.5);
    c.quadraticCurveTo(0, -6.5, 6.6, -1.5);
    c.stroke();
    c.strokeStyle = '#dcc89c';
    c.lineWidth = 1.2;
    line(c, [-2.5, 2], [-3.2, 10]);
    line(c, [2.5, 2], [3.2, 10]);
}

function drawShelter({ x, y, shield }, time) {
    const pulse = calm.matches ? 0 : Math.sin(time / 90) * 1.5;
    ctx.globalAlpha = Math.min(1, shield * 2);
    ctx.strokeStyle = '#fffbe4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 18 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function drawShot({ x, y, dir, mine }) {
    const [dx, dy] = WAYS[dir];
    ctx.fillStyle = mine ? 'rgba(255, 255, 255, 0.45)' : 'rgba(70, 35, 12, 0.35)';
    disc(ctx, x - dx * 7, y - dy * 7, 2.6);
    ctx.fillStyle = mine ? '#3d4652' : '#3a1c08';
    disc(ctx, x, y, mine ? 4.2 : 5.4);
    ctx.fillStyle = mine ? '#f4f7fb' : '#8c4a1e';
    disc(ctx, x - 0.4, y - 0.4, mine ? 2.9 : 3.8);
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
function showStep(now, run, time) {
    const add = (last, paint) => effects.push({ from: time, last, paint });
    for (const [cx, cy] of now.broke) add(450, (t) => scatter(middle(cx), middle(cy), t, 26, ['#4f8539', '#67a047', '#2f5426']));
    for (const { x, y } of now.stopped) add(250, (t) => scatter(x, y, t, 12, ['#e6e0d4', '#a39d92']));
    for (const boar of now.hit) {
        const { x, y } = boar;
        const points = `+${boarPoints(run.field)}`;
        add(800, (t) => {
            flee(x, y, t);
            label(points, x, y - 14 - t * 16, t);
        });
    }
    if (now.hurt) {
        const { x, y } = run.keeper;
        add(700, (t) => scatter(x, y, t, 30, ['#8c4a1e', '#3a1c08', '#3c82d0']));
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

function scatter(x, y, t, reach, colours) {
    const spread = calm.matches ? 0.5 : 1 - (1 - t) ** 2;
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 12; i++) {
        const turn = i * 0.5236 + speckle(i);
        const far = reach * spread * (0.5 + speckle(i + 0.5) * 0.6);
        ctx.fillStyle = colours[i % colours.length];
        disc(ctx, x + Math.cos(turn) * far, y + Math.sin(turn) * far, 3.2 * (1 - t * 0.5), 2.2, turn);
    }
}

/** A boar that was hit turns tail for the wood. */
function flee(x, y, t) {
    ctx.globalAlpha = 1 - t;
    ctx.translate(x, calm.matches ? y : y - t * t * 90);
    paintBoar(ctx, calm.matches ? 0 : Math.sin(t * 40));
}

function label(text, x, y, t) {
    ctx.setTransform(canvas.width / SIZE, 0, 0, canvas.width / SIZE, 0, 0);
    ctx.globalAlpha = Math.min(1, 2 - t * 2);
    lettering(text, clamp(x, 24, SIZE - 24), Math.max(14, y), 14);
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
    lettering(banner.text, SIZE / 2, SIZE / 2, 26);
    ctx.globalAlpha = 1;
}
