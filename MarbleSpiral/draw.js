// Threefold Cord: the picture. It reads the state and never changes it.
//
// Everything is drawn in board units. begin() scales them to the real pixels, and
// turns them when the board is on its side.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const GROOVE = 36;
const GOLD = '#ffd75e';
const DYES = ['#2f78e0', '#a63fc9', '#e03a35']; // the border: blue, purple and scarlet

/** Scales a canvas the size of the board's to board units. Returns pixels for each unit. */
function begin(g) {
    const k = g.canvas.width / (turned ? VIEW_H : VIEW_W);
    if (turned) g.setTransform(0, k, -k, 0, VIEW_H * k, 0);
    else g.setTransform(k, 0, 0, k, 0, 0);
    return k;
}

/** Draws at a place with "up" as it is on the screen, however the board lies. */
function upright(g, x, y, paint) {
    g.save();
    g.translate(x, y);
    if (turned) g.rotate(-Math.PI / 2);
    paint();
    g.restore();
}

function circle(g, x, y, r) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
}

/** A colour made lighter (more than 0) or darker (less), up to 1 and -1. */
function shade(hex, by) {
    const parts = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${parts.map((v) => Math.round(by > 0 ? v + (255 - v) * by : v * (1 + by))).join()})`;
}

// ---------------------------------------------------------------------------
// The cloth and the track: painted once for each work and size
// ---------------------------------------------------------------------------

const cloth = document.createElement('canvas');
let clothKey = '';

function traceTrack(g) {
    g.beginPath();
    g.moveTo(track[0].x, track[0].y);
    for (let d = 4; d <= LEN; d += 4) g.lineTo(track[d].x, track[d].y);
    g.lineTo(track[LEN].x, track[LEN].y);
}

function paintCloth() {
    const key = [level, canvas.width, canvas.height, turned].join();
    if (key === clothKey) return;
    clothKey = key;
    [cloth.width, cloth.height] = [canvas.width, canvas.height];
    const g = cloth.getContext('2d');
    begin(g);
    const base = work().cloth;
    const light = g.createRadialGradient(CENTER.x, CENTER.y, 40, CENTER.x, CENTER.y, 400);
    light.addColorStop(0, shade(base, 0.16));
    light.addColorStop(1, shade(base, -0.35));
    g.fillStyle = light;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // The weave.
    g.lineWidth = 1;
    for (const [style, across] of [['rgba(255, 255, 255, 0.035)', true], ['rgba(0, 0, 0, 0.09)', false]]) {
        g.strokeStyle = style;
        g.beginPath();
        for (let i = 2; i < (across ? VIEW_H : VIEW_W); i += 4) {
            g.moveTo(across ? 0 : i, across ? i : 0);
            g.lineTo(across ? VIEW_W : i, across ? i : VIEW_H);
        }
        g.stroke();
    }

    // A border of blue, purple and scarlet.
    DYES.forEach((dye, i) => {
        g.strokeStyle = dye;
        g.globalAlpha = 0.75;
        g.lineWidth = 2;
        g.strokeRect(2 + i * 3, 2 + i * 3, VIEW_W - 4 - i * 6, VIEW_H - 4 - i * 6);
    });
    g.globalAlpha = 1;

    // The groove, hemmed with stitches of linen.
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    for (const [width, style, dash] of [
        [GROOVE + 3, shade(base, -0.65), []],
        [GROOVE, '#e9dcc0', [5, 5]],
        [GROOVE - 3, shade(base, -0.5), []],
        [GROOVE - 14, shade(base, -0.42), []],
    ]) {
        traceTrack(g);
        g.setLineDash(dash);
        g.lineWidth = width;
        g.strokeStyle = style;
        g.stroke();
    }
    g.setLineDash([]);

    // Marks that point the way.
    g.strokeStyle = 'rgba(233, 220, 192, 0.28)';
    g.lineWidth = 2;
    for (let d = 90; d < LEN - 60; d += 90) {
        const p = pathPoint(d);
        const dir = pathDir(d);
        g.beginPath();
        g.moveTo(p.x - dir.x * 4 - dir.y * 6, p.y - dir.y * 4 + dir.x * 6);
        g.lineTo(p.x + dir.x * 3, p.y + dir.y * 3);
        g.lineTo(p.x - dir.x * 4 + dir.y * 6, p.y - dir.y * 4 - dir.x * 6);
        g.stroke();
    }
}

// ---------------------------------------------------------------------------
// Yarn: each kind of ball is painted once for each size
// ---------------------------------------------------------------------------

const SIGNS = {
    ring(g) { circle(g, 0, 0, 4); g.stroke(); },
    triangle(g) { g.beginPath(); g.moveTo(0, -5.5); g.lineTo(5.5, 4); g.lineTo(-5.5, 4); g.closePath(); g.fill(); },
    square(g) { g.fillRect(-4, -4, 8, 8); },
    diamond(g) { g.beginPath(); g.moveTo(0, -6.5); g.lineTo(5, 0); g.lineTo(0, 6.5); g.lineTo(-5, 0); g.closePath(); g.fill(); },
    bars(g) { g.fillRect(-5, -4.5, 10, 3); g.fillRect(-5, 1.5, 10, 3); },
    dot(g) { circle(g, 0, 0, 3.5); g.fill(); },
};
const DARK_SIGNS = ['linen', 'saffron'];

const sprites = new Map();
const SPRITE = 36; // room for a ball and its gold ring, in board units

function yarnSprite(color, gold, k) {
    const key = [color, gold, k].join();
    if (sprites.has(key)) return sprites.get(key);
    if (sprites.size > 40) sprites.clear(); // left from other sizes of window
    const c = document.createElement('canvas');
    c.width = c.height = Math.ceil(SPRITE * k);
    const g = c.getContext('2d');
    g.scale(k, k);
    g.translate(SPRITE / 2, SPRITE / 2);
    const { name, color: dye, sign } = YARNS[color];

    g.save();
    circle(g, 0, 0, R - 0.3);
    g.clip();
    const body = g.createRadialGradient(-4, -5, 1, 0, 0, R + 1);
    body.addColorStop(0, shade(dye, 0.35));
    body.addColorStop(0.55, dye);
    body.addColorStop(1, shade(dye, -0.5));
    g.fillStyle = body;
    g.fillRect(-R, -R, D, D);
    // Strands, wound three ways.
    g.lineWidth = 1;
    [[0.5, shade(dye, -0.35)], [2.6, shade(dye, 0.4)], [4.7, shade(dye, -0.35)]].forEach(([turn, style]) => {
        g.save();
        g.rotate(turn);
        g.strokeStyle = style;
        g.globalAlpha = 0.65;
        for (let i = 0; i < 4; i++) {
            g.beginPath();
            g.ellipse(0, R + 3, R * 1.1, 5 + i * 2.6, 0, 0, TAU);
            g.stroke();
        }
        g.restore();
    });
    g.restore();

    const dark = DARK_SIGNS.includes(name);
    g.fillStyle = g.strokeStyle = dark ? '#3a2a14' : '#fff';
    g.lineWidth = 2.6;
    g.shadowColor = dark ? 'rgba(255, 255, 255, 0.7)' : 'rgba(0, 0, 0, 0.7)';
    g.shadowBlur = 2 * k;
    SIGNS[sign](g);
    g.shadowBlur = 0;

    circle(g, 0, 0, R - 0.5);
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    g.stroke();
    if (gold) {
        circle(g, 0, 0, R - 1.2);
        g.lineWidth = 4;
        g.strokeStyle = '#4a2f00';
        g.stroke();
        g.lineWidth = 2.6;
        g.setLineDash([5, 1.6]);
        g.strokeStyle = GOLD;
        g.stroke();
    }
    sprites.set(key, c);
    return c;
}

function drawYarn(x, y, color, k, { gold = false, size = 1 } = {}) {
    const side = SPRITE * size;
    upright(ctx, x, y, () => ctx.drawImage(yarnSprite(color, gold, k), -side / 2, -side / 2, side, side));
}

// ---------------------------------------------------------------------------
// The basket, the spindle and the line
// ---------------------------------------------------------------------------

const DANGER = 330; // the basket begins to glow when the leader is this near

function drawBasket() {
    const p = pathPoint(LEN);
    const near = line.length ? clamp(1 - (LEN - line[0].dist) / DANGER, 0, 1) : 0;
    if (near > 0) {
        const beat = 0.5 + 0.5 * Math.sin(spent * 8);
        circle(ctx, p.x, p.y, 25 + beat * 3);
        ctx.strokeStyle = `rgba(255, 96, 70, ${0.35 + near * 0.6})`;
        ctx.lineWidth = 3;
        ctx.stroke();
    }
    circle(ctx, p.x, p.y, 21);
    ctx.fillStyle = '#8a5a2c';
    ctx.fill();
    ctx.strokeStyle = '#d9a766';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 3]);
    circle(ctx, p.x, p.y, 18.5);
    ctx.stroke();
    ctx.setLineDash([]);
    circle(ctx, p.x, p.y, 15);
    ctx.fillStyle = '#1c0f08';
    ctx.fill();
}

function drawSight() {
    const sight = castRay(spindle.angle);
    const [cos, sin] = [Math.cos(spindle.angle), Math.sin(spindle.angle)];
    ctx.strokeStyle = 'rgba(255, 246, 220, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 7]);
    ctx.beginPath();
    ctx.moveTo(CENTER.x + cos * 34, CENTER.y + sin * 34);
    ctx.lineTo(sight.x, sight.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (sight.hit < 0) return;
    circle(ctx, sight.x, sight.y, R - 1);
    ctx.stroke();
}

function drawSpindle(k) {
    ctx.save();
    ctx.translate(CENTER.x, CENTER.y);
    ctx.rotate(spindle.angle);
    ctx.fillStyle = '#d9a766';
    ctx.strokeStyle = '#4b2d12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(12, -13);
    ctx.lineTo(34, 0);
    ctx.lineTo(12, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    circle(ctx, CENTER.x, CENTER.y, 21);
    ctx.fillStyle = '#7a4c22';
    ctx.fill();
    ctx.strokeStyle = '#d9a766';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.globalAlpha = reload > 0 ? 0.55 : 1; // not ready yet
    drawYarn(CENTER.x, CENTER.y, spindle.now, k, { size: 1.1 });
    ctx.globalAlpha = 1;
    // The next, always behind the way it points.
    const back = 33;
    drawYarn(CENTER.x - Math.cos(spindle.angle) * back, CENTER.y - Math.sin(spindle.angle) * back, spindle.next, k, { size: 0.7 });
}

function drawLine(k) {
    if (restFor > 0 && line.length) { // a thread of gold while the line rests
        ctx.beginPath();
        line.filter(onTrack).forEach((b) => { const p = pathPoint(b.dist); ctx.lineTo(p.x, p.y); });
        ctx.strokeStyle = GOLD;
        ctx.globalAlpha = Math.min(0.8, restFor);
        ctx.lineWidth = GROOVE - 6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    for (let i = line.length - 1; i >= 0; i--) {
        const b = line[i];
        if (!onTrack(b)) continue;
        const p = pathPoint(b.dist);
        drawYarn(p.x, p.y, b.color, k, { gold: b.gold });
    }
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

/** Three strands that twist together where the balls were, and draw tight. */
function drawCord({ color, points, age, life }) {
    const t = age / life;
    const wide = 7 * (1 - t);
    ctx.globalAlpha = 1 - t * t;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    for (let strand = 0; strand < 3; strand++) {
        ctx.strokeStyle = shade(YARNS[color].color, [-0.3, 0, 0.35][strand]);
        ctx.beginPath();
        for (let i = 0; i < points.length - 1; i++) {
            const [a, b] = [points[i], points[i + 1]];
            const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            for (let j = 0; j < 6; j++) {
                const f = j / 6;
                const off = Math.sin((i + f) * 2.6 + (strand * TAU) / 3 + age * 10) * wide;
                ctx.lineTo(a.x + (b.x - a.x) * f - ((b.y - a.y) / length) * off, a.y + (b.y - a.y) * f + ((b.x - a.x) / length) * off);
            }
        }
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

function drawText({ text, gold, x, y, age, life }) {
    upright(ctx, x, y, () => {
        ctx.globalAlpha = clamp((life - age) * 3, 0, 1);
        ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20, 10, 30, 0.85)';
        ctx.fillStyle = gold ? GOLD : '#fff';
        ctx.strokeText(text, 0, -age * 22);
        ctx.fillText(text, 0, -age * 22);
    });
}

const DRAW_EFFECT = { cord: drawCord, text: drawText };

function draw() {
    paintCloth();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cloth, 0, 0);
    const k = begin(ctx);

    drawBasket();
    drawLine(k);
    if (state === 'running' && fallFor <= 0) drawSight();
    for (const shot of shots) drawYarn(shot.x, shot.y, shot.color, k);
    drawSpindle(k);
    for (const e of effects) DRAW_EFFECT[e.kind](e);
}
