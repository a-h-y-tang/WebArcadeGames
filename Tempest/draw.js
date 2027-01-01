// Spring Up, O Well: drawing only. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const COURSES = 9;          // rows of stones from the bottom of the well to the rim
const TIP_MS = 4500;       // how long the name and tip of a well are shown
const SIZE = 17;            // half the width of a creature at the rim, in px

/** A colour between two, each [r, g, b]. */
const blend = (a, b, p) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * p)).join()})`;
/** The same number from 0 to 1 every time for the same place. */
const speckle = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };

/** The outline of a lane from one depth to another. */
function lanePath(c, lane, from, to) {
    const corners = [cornerAt(lane, from), cornerAt(lane, to), cornerAt(lane + 1, to), cornerAt(lane + 1, from)];
    c.beginPath();
    for (const { x, y } of corners) c.lineTo(x, y);
    c.closePath();
}

function rimPath(c, depth) {
    const { rim, open } = WELLS[well];
    c.beginPath();
    for (let i = 0; i < rim.length; i++) {
        const { x, y } = cornerAt(i, depth);
        c.lineTo(x, y);
    }
    if (!open) c.closePath();
}

// ---------------------------------------------------------------------------
// The sand and the stones do not change within a well, so they are drawn once
// and kept.
// ---------------------------------------------------------------------------

const backdrop = document.createElement('canvas');
let backdropKey = '';

function drawBackdrop() {
    const key = `${well} ${canvas.width}`;
    if (key === backdropKey) return;
    backdropKey = key;
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const c = backdrop.getContext('2d');
    c.scale(canvas.width / WIDTH, canvas.height / HEIGHT);

    c.fillStyle = '#c9a66b';
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 260; i++) {
        c.fillStyle = speckle(i, 1) < 0.5 ? 'rgba(110, 78, 38, 0.22)' : 'rgba(255, 238, 200, 0.3)';
        c.beginPath();
        c.ellipse(speckle(i, 2) * WIDTH, speckle(i, 3) * HEIGHT, 1 + 3 * speckle(i, 4), 1 + speckle(i, 5), 0, 0, 7);
        c.fill();
    }
    for (const [x, y] of [[34, 40], [562, 48], [40, 566], [560, 560]]) tuft(c, x, y);

    // A rim of flat stones under the keeper's feet.
    c.lineJoin = 'round';
    c.lineCap = 'round';
    rimPath(c, 1);
    c.lineWidth = 26;
    c.strokeStyle = 'rgba(70, 45, 18, 0.35)';
    c.stroke();
    c.lineWidth = 18;
    c.strokeStyle = '#e4d3ae';
    c.stroke();

    for (let lane = 0; lane < laneCount(); lane++) {
        for (let row = 0; row < COURSES; row++) {
            const light = (row / COURSES) ** 1.1 * 0.85 + 0.15 * speckle(lane + 1, row + well);
            lanePath(c, lane, row / COURSES, (row + 1) / COURSES);
            c.fillStyle = blend([26, 27, 32], [158, 134, 98], light);
            c.fill();
            c.lineWidth = 1;
            c.strokeStyle = 'rgba(16, 13, 10, 0.55)';
            c.stroke();
        }
        c.lineWidth = 1.5;
        c.strokeStyle = 'rgba(245, 226, 186, 0.28)';
        for (const i of [lane, lane + 1]) {
            const [a, b] = [cornerAt(i, 0), cornerAt(i, 1)];
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.stroke();
        }
    }

    // Water at the bottom.
    if (WELLS[well].open) {
        for (let lane = 0; lane < laneCount(); lane++) {
            lanePath(c, lane, 0, 0.1);
            c.fillStyle = '#2f7fa8';
            c.fill();
        }
    } else {
        rimPath(c, 0);
        c.fillStyle = '#2f7fa8';
        c.fill();
    }
}

function tuft(c, x, y) {
    c.strokeStyle = '#6f7f3a';
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.moveTo(x + i, y);
        c.quadraticCurveTo(x + i * 2, y - 9, x + i * 5, y - 15 + Math.abs(i) * 2);
        c.stroke();
    }
}

// ---------------------------------------------------------------------------
// Everything that moves
// ---------------------------------------------------------------------------

let shownPlace = null;      // where the keeper is drawn, a moment behind the lane
let shownWell = -1;

function draw(now = 0) {
    if (shownWell !== well) { shownWell = well; shownPlace = keeper.lane; }
    drawBackdrop();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);

    lanePath(ctx, keeper.lane, 0, 1);
    ctx.fillStyle = 'rgba(190, 232, 255, 0.24)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(214, 241, 255, 0.75)';
    ctx.stroke();

    thorns.forEach((height, lane) => { if (height > 0) drawThorns(lane, height); });
    // Deep ones first, so that nearer ones lie over them.
    for (const c of [...creatures].sort((a, b) => a.depth - b.depth)) drawCreature(c, now);
    if (water !== null) drawWater();
    for (const s of splashes) drawSplash(s);
    for (const d of drops) drawDrops(d);
    drawKeeper(now);
    drawNotes();
    if (state === 'running' && clock < TIP_MS) drawTip();
}

/** Runs `paint` with the origin on a lane at a depth, up being toward the rim. */
function on(place, depth, scale, paint) {
    const { x, y } = pointAt(place, depth);
    const outer = pointAt(place, depth + 0.05);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(outer.y - y, outer.x - x) + Math.PI / 2);
    ctx.scale(scale, scale);
    paint();
    ctx.restore();
}

const dot = (x, y, rx, ry = rx, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, 2 * Math.PI);
    ctx.fill();
};

const line = (points) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
};

/** How large a creature is drawn: by depth, but never much wider than its lane. */
function sizeAt(place, depth) {
    const lane = Math.floor(place);
    const [a, b] = [cornerAt(lane, 1), cornerAt(lane + 1, 1)];
    const width = Math.min(1.15, Math.hypot(a.x - b.x, a.y - b.y) / (2 * SIZE));
    return Math.max(0.3, scaleAt(depth) * Math.max(0.8, width));
}

function drawCreature(c, now) {
    const place = placeOf(c);
    const wiggle = Math.sin(now / 90 + c.lane) * 2;
    on(place, c.depth, sizeAt(place, c.depth), () => {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // A pale ring at the rim: it is worth double, and can strike.
        if (c.atRim) {
            ctx.fillStyle = 'rgba(255, 120, 80, 0.45)';
            dot(0, 0, 21);
        }
        PAINT[c.kind](wiggle, c);
    });
}

const PAINT = {
    beetle(wiggle) {
        ctx.strokeStyle = '#170d10';
        ctx.lineWidth = 2.5;
        for (const y of [-6, 0, 6]) {
            line([[-15, y + wiggle], [-7, y], [7, y], [15, y - wiggle]]);
        }
        ctx.fillStyle = '#d8452e';
        dot(0, 1, 10, 12);
        ctx.fillStyle = '#2a1416';
        dot(0, -10, 6, 5);
        ctx.lineWidth = 1.5;
        line([[0, -8], [0, 13]]);
        for (const [x, y] of [[-5, -2], [5, -2], [-4, 6], [4, 6]]) dot(x, y, 1.8);
    },
    clod() {
        ctx.fillStyle = '#6b4322';
        ctx.strokeStyle = '#f0c088';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 9; i++) {
            const a = (i / 9) * 2 * Math.PI;
            const r = 13 + 4 * speckle(i, 9);
            ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d8452e'; // what is inside it shows
        dot(-5, 0, 4, 5);
        dot(5, 0, 4, 5);
    },
    gecko(wiggle) {
        ctx.strokeStyle = '#8fd14f';
        ctx.lineWidth = 4;
        line([[-12, -9 + wiggle], [0, -4], [12, -9 - wiggle]]);
        line([[-12, 9 - wiggle], [0, 4], [12, 9 + wiggle]]);
        ctx.lineWidth = 5;
        line([[0, 6], [wiggle, 13], [-wiggle * 2, 20]]);
        ctx.fillStyle = '#8fd14f';
        dot(0, 0, 6.5, 10);
        dot(0, -12, 6, 7);
        ctx.fillStyle = '#17230a';
        dot(-3, -14, 1.6);
        dot(3, -14, 1.6);
    },
    frog(_, c) {
        const reach = c.leap > 0 ? 8 : 0; // legs out behind it in a leap
        ctx.strokeStyle = '#2f9c78';
        ctx.lineWidth = 5;
        line([[-6, 4], [-14, 2 + reach], [-11, 12 + reach]]);
        line([[6, 4], [14, 2 + reach], [11, 12 + reach]]);
        ctx.fillStyle = '#4cc79b';
        dot(0, 0, 11, 11);
        dot(-6, -9, 4.5);
        dot(6, -9, 4.5);
        ctx.fillStyle = '#0d2a20';
        dot(-6, -10, 2);
        dot(6, -10, 2);
    },
    brier() {
        ctx.fillStyle = '#5f8a2e';
        dot(-7, 1, 8, 4, -0.7);
        dot(7, 1, 8, 4, 0.7);
        ctx.fillStyle = '#e58fc3';
        for (let i = 0; i < 5; i++) dot(6 * Math.cos(i * 1.257), -7 + 6 * Math.sin(i * 1.257), 4.5);
        ctx.fillStyle = '#ffe08a';
        dot(0, -7, 3.5);
    },
};

function drawThorns(lane, height) {
    const steps = 14;
    ctx.lineCap = 'round';
    const at = (i) => {
        const depth = (i / steps) * height;
        const p = pointAt(lane, depth);
        const side = cornerAt(lane, depth);
        const sway = 0.28 * Math.sin(i * 1.9);
        return { x: p.x + (side.x - p.x) * sway, y: p.y + (side.y - p.y) * sway, s: scaleAt(depth), side, p };
    };
    for (let i = 0; i < steps; i++) {
        const [a, b] = [at(i), at(i + 1)];
        ctx.strokeStyle = '#86a33c';
        ctx.lineWidth = 1.5 + 5 * b.s;
        line([[a.x, a.y], [b.x, b.y]]);
        ctx.strokeStyle = '#e9e0b0';
        ctx.lineWidth = 0.8 + 2 * b.s;
        const way = i % 2 ? 0.5 : -0.5;
        line([[b.x, b.y], [b.x + (b.side.x - b.p.x) * way, b.y + (b.side.y - b.p.y) * way]]);
    }
}

function drawSplash({ lane, depth }) {
    on(lane, depth, Math.max(0.35, scaleAt(depth)), () => {
        ctx.fillStyle = '#d9f3ff';
        dot(0, 2, 7, 9);
        ctx.fillStyle = '#58b8e8';
        dot(0, 3, 4.5, 6);
        dot(-7, -7, 2.5);
        dot(6, -10, 3);
        dot(1, -15, 2);
    });
}

function drawDrops({ lane, depth, t }) {
    const p = t / 250;
    on(lane, depth, scaleAt(depth), () => {
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = '#bfe8fb';
        for (let i = 0; i < 8; i++) dot((8 + 20 * p) * Math.cos(i * 0.785), (8 + 20 * p) * Math.sin(i * 0.785), 3.5);
        ctx.globalAlpha = 1;
    });
}

function drawWater() {
    ctx.fillStyle = 'rgba(88, 184, 232, 0.72)';
    ctx.strokeStyle = '#e4f7ff';
    ctx.lineWidth = 5;
    if (WELLS[well].open) {
        for (let lane = 0; lane < laneCount(); lane++) {
            lanePath(ctx, lane, 0, water);
            ctx.fill();
        }
        rimPath(ctx, water);
    } else {
        rimPath(ctx, water);
        ctx.fill();
    }
    ctx.stroke();
}

/** The keeper from above, standing outside the rim with a jar held over it. */
function drawKeeper(now) {
    const way = gap(shownPlace, keeper.lane);
    shownPlace = Math.abs(way) < 0.05 || Math.abs(way) > 3 ? keeper.lane : shownPlace + way * 0.45;
    if (grace > 0 && Math.floor(now / 110) % 2) ctx.globalAlpha = 0.45;
    on(shownPlace, 1, 1, () => {
        ctx.translate(0, -17);
        ctx.fillStyle = 'rgba(60, 38, 14, 0.35)';
        dot(3, 3, 19, 12);
        ctx.fillStyle = '#2f5fa8';      // robe
        dot(0, 0, 18, 11);
        ctx.strokeStyle = '#2f5fa8';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        line([[-13, 2], [-5, 13]]);
        line([[13, 2], [5, 13]]);
        ctx.fillStyle = '#b5602f';      // jar
        dot(0, 15, 8, 10);
        ctx.fillStyle = '#7cc7ea';
        dot(0, 21, 4.5, 3);
        ctx.fillStyle = '#f7efdc';      // head covering, and its band
        dot(0, -2, 9.5);
        ctx.strokeStyle = '#a8452e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -2, 6, 0, 2 * Math.PI);
        ctx.stroke();
    });
    ctx.globalAlpha = 1;
}

function drawNotes() {
    ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    for (const { text, x, y, t } of notes) {
        ctx.globalAlpha = 1 - t / 700;
        ctx.strokeStyle = '#1b1409';
        ctx.strokeText(text, x, y);
        ctx.fillStyle = '#fff3cf';
        ctx.fillText(text, x, y);
    }
    ctx.globalAlpha = 1;
}

/** Splits a text into lines no wider than `room`, in the font now set. */
function wrap(text, room) {
    const lines = [''];
    for (const word of text.split(' ')) {
        const longer = `${lines[lines.length - 1]} ${word}`.trim();
        if (ctx.measureText(longer).width <= room) lines[lines.length - 1] = longer;
        else lines.push(word);
    }
    return lines;
}

/** The name and tip of a well as it begins, on the side away from the keeper. */
function drawTip() {
    const { name, tip, open } = WELLS[well];
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const lines = [name, ...wrap(tip, 500)];
    const height = lines.length * 28 + 16;
    const top = open ? 8 : HEIGHT - height - 8;
    ctx.globalAlpha = Math.min(1, (TIP_MS - clock) / 600);
    ctx.fillStyle = 'rgba(42, 32, 24, 0.88)';
    ctx.fillRect(24, top, WIDTH - 48, height);
    lines.forEach((text, i) => {
        ctx.fillStyle = i ? '#f8f1e2' : '#7cc7ea';
        ctx.fillText(text, WIDTH / 2, top + 30 + i * 28);
    });
    ctx.globalAlpha = 1;
}
