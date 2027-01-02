// Good Tidings: the picture. It is drawn in the valley's own units; fitBoard()
// in ui.js decides how many real pixels that comes to. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const SKIN = '#a9714a';
const WOOD = '#855a34';
const DARK_WOOD = '#5a3a1e';
const WOOL = '#f5efe0';
const CLIFF = 22; // how wide the face of the rock is drawn, outside the path

const screenY = (y) => viewH - RUNNER_FOOT - (y - distance);

const box = (x, y, w, h, colour) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
};

const shape = (colour, ...points) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();
};

const oval = (x, y, rx, ry, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
};

const line = (colour, width, ...points) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
};

function label(text, x, y, size, colour) {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(40, 24, 12, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

/** Runs a drawing with x, y as its middle. */
function at(x, y, paint) {
    ctx.save();
    ctx.translate(x, y);
    paint();
    ctx.restore();
}

/** Always the same number from 0 to 1 for the same row, so that plants stay put. */
function scatter(n, salt) {
    const v = Math.sin(n * 127.1 + salt * 311.7 + level * 74.7) * 43758.5453;
    return v - Math.floor(v);
}

// ---------------------------------------------------------------------------
// The rock and the path
// ---------------------------------------------------------------------------

const PLANTS = {
    cedar() {
        box(-2, 8, 4, 7, DARK_WOOD);
        for (const [y, r] of [[8, 14], [1, 11], [-6, 7]]) shape('#3c5f43', [-r, y], [0, y - 11], [r, y]);
        shape('#527a55', [-7, -6], [0, -17], [1, -6]);
    },
    bush() {
        oval(-6, 2, 8, 7, '#556f38');
        oval(6, 3, 9, 7, '#637f40');
        oval(0, -3, 9, 8, '#73914b');
    },
    vine() {
        line(DARK_WOOD, 3, [0, 10], [-2, 0], [3, -8]);
        for (const [x, y] of [[-8, -3], [8, -2], [0, -10]]) oval(x, y, 7, 5, '#5f8a42');
        for (const [x, y] of [[-6, 4], [-3, 4], [-4.5, 7], [6, 5], [9, 5], [7.5, 8]]) oval(x, y, 2.1, 2.1, '#6c3f78');
    },
    thorn() {
        for (const a of [-2.7, -2.1, -1.5, -0.9, -0.4]) line('#6f6b3f', 2, [0, 8], [Math.cos(a) * 14, 6 + Math.sin(a) * 15]);
        line('#8b8650', 1.5, [-6, -2], [6, -5]);
    },
};

/** Fills everything between the walls, moved outward by `out`. */
function fillPath(out, colour) {
    ctx.beginPath();
    const edge = (side, sy) => pathAt(distance + viewH - RUNNER_FOOT - sy)[side];
    for (let sy = -10; sy <= viewH + 10; sy += 10) ctx.lineTo(edge('left', sy) - out, sy);
    for (let sy = viewH + 10; sy >= -10; sy -= 10) ctx.lineTo(edge('right', sy) + out, sy);
    ctx.fillStyle = colour;
    ctx.fill();
}

function drawValley() {
    const { look } = valley();
    box(0, 0, VIEW_W, viewH, look.rock);
    const first = Math.max(0, Math.floor((distance - RUNNER_FOOT) / ROW_H) - 2);
    const last = Math.min(rows.length - 1, first + Math.ceil(viewH / ROW_H) + 4);

    // Ledges step down to the edge, then the face of the rock falls to the path.
    fillPath(CLIFF + 46, 'rgba(0, 0, 0, 0.06)');
    fillPath(CLIFF + 20, 'rgba(0, 0, 0, 0.08)');
    fillPath(CLIFF + 2, 'rgba(255, 255, 255, 0.3)');
    fillPath(CLIFF, look.rock);
    fillPath(CLIFF, 'rgba(45, 22, 8, 0.42)');
    for (let n = first; n <= last; n++) {
        for (const side of [-1, 1]) {
            const wall = side < 0 ? rows[n].left : rows[n].right;
            const y = screenY((n + 0.3 + scatter(n, side + 20) * 0.6) * ROW_H);
            line('rgba(30, 14, 4, 0.28)', 2, [wall + side * 2, y + 2], [wall + side * CLIFF, y - 3]); // cracks
            const size = 5 + scatter(n, side + 8) * 8;
            if (scatter(n, side + 30) < 0.5) { // a knob of rock at the foot
                shape(look.rock, [wall, y + size], [wall + side * size, y + size * 0.5], [wall + side * size * 0.8, y - size * 0.4], [wall, y - size * 0.6]);
            }
        }
    }
    fillPath(1.5, 'rgba(40, 20, 8, 0.45)');
    fillPath(0, look.path);

    // The left wall shades the path; feet before yours have worn its middle.
    ctx.save();
    ctx.beginPath();
    for (let sy = -10; sy <= viewH + 10; sy += 10) ctx.lineTo(pathAt(distance + viewH - RUNNER_FOOT - sy).left, sy);
    for (let sy = viewH + 10; sy >= -10; sy -= 10) ctx.lineTo(pathAt(distance + viewH - RUNNER_FOOT - sy).left + 16, sy);
    ctx.fillStyle = 'rgba(60, 30, 10, 0.17)';
    ctx.fill();
    ctx.restore();
    for (let n = first; n <= last; n++) {
        const { left, right } = rows[n];
        const width = right - left;
        for (const k of [1, 2]) {
            const x = left + 14 + scatter(n, k) * (width - 28);
            const y = screenY((n + scatter(n, k + 4)) * ROW_H);
            const r = 1.5 + scatter(n, k + 6) * 3;
            oval(x, y + 1, r, r * 0.6, 'rgba(70, 40, 15, 0.3)');
            oval(x, y, r, r * 0.6, 'rgba(255, 255, 255, 0.28)');
        }
        const mid = (left + right) / 2;
        oval(mid + (scatter(n, 12) - 0.5) * width * 0.25, screenY((n + 0.5) * ROW_H), width * 0.17, 5, 'rgba(255, 255, 255, 0.09)');
    }

    // What grows on top, from far to near.
    for (let n = last; n >= first; n--) {
        for (const side of [0, 1]) {
            const edge = side ? rows[n].right + CLIFF + 14 : rows[n].left - CLIFF - 14;
            const room = side ? VIEW_W - edge : edge;
            const pick = scatter(n, side + 40);
            if (room < 4) continue;
            const x = edge + (side ? 1 : -1) * scatter(n, side + 42) * room;
            const y = screenY((n + 0.5) * ROW_H);
            if (pick < 0.22) at(x, y, PLANTS[look.plant]);
            else if (pick < 0.5) oval(x, y, 4 + pick * 14, 3 + pick * 5, 'rgba(0, 0, 0, 0.11)');
            else if (pick < 0.66) oval(x, y, pick * 11, pick * 6, 'rgba(255, 255, 255, 0.12)');
        }
    }
}

// ---------------------------------------------------------------------------
// Who and what is in it
// ---------------------------------------------------------------------------

const shadow = (rx, y = 8) => oval(2, y, rx, 5, 'rgba(50, 25, 8, 0.25)');

/** Someone standing, seen from a little above. Glad ones have both arms up. */
function person(x, y, robe, glad = false) {
    if (glad) {
        line(SKIN, 2.5, [x - 4, y + 1], [x - 8, y - 9]);
        line(SKIN, 2.5, [x + 4, y + 1], [x + 8, y - 9]);
    }
    shape(robe, [x - 4, y - 2], [x + 4, y - 2], [x + 6, y + 11], [x - 6, y + 11]);
    oval(x, y - 5, 4, 4.4, SKIN);
    shape('#efe3c8', [x - 4.6, y - 4], [x - 3, y - 9.5], [x + 3, y - 9.5], [x + 4.6, y - 4], [x, y - 6.5]);
}

const PICTURES = {
    flock({ vx }, glad) {
        shadow(28);
        const step = Math.sin(clock * 9) * 1.2;
        const way = vx < 0 ? -1 : 1;
        for (const [i, [x, y]] of [[-20, 3], [-9, -4], [-6, 6], [5, 0]].entries()) {
            const hop = i % 2 ? step : -step;
            line('#4b3a2c', 2, [way * x - 3, y + 2], [way * x - 3, y + 8]);
            line('#4b3a2c', 2, [way * x + 3, y + 2], [way * x + 3, y + 8]);
            oval(way * x, y + hop, 7.5, 5.5, WOOL);
            oval(way * (x + 7), y - 1 + hop, 3, 2.7, '#5b4636');
        }
        person(way * 20, 0, '#5d7fae', glad);
        line(WOOD, 2, [way * 27, 11], [way * 27, -9], [way * 24, -12]);
    },
    rider({ w, vx }, glad) {
        shadow(20);
        ctx.scale(vx < 0 ? -1 : 1, 1);
        const step = Math.sin(clock * 16) * 3;
        for (const [x, d] of [[-10, step], [-7, -step], [7, -step], [10, step]]) line('#6a5a50', 2.5, [x, 4], [x + d, 12]);
        oval(0, 1, 14, 6.5, '#8d7b6e');
        shape('#8d7b6e', [9, 0], [15, -10], [w / 2 + 1, -6], [14, 2]); // neck and head
        line('#6a5a50', 2, [14, -9], [13, -14]);
        line('#6a5a50', 2, [-13, 0], [-17, 6]);
        box(-6, -5, 12, 8, '#b6473a');
        person(0, -9, '#7d5a98', glad);
    },
    well({ w, h, x, y, left }) {
        shadow(w / 2 + 3, h / 2 - 4);
        oval(0, 5, w / 2 + 1, 13, '#85786a');
        oval(0, 2, w / 2 + 1, 12, '#b9ab98');
        for (let a = 0; a < 6.2; a += 0.7) line('#85786a', 1.5, [Math.cos(a) * 11, 2 + Math.sin(a) * 8], [Math.cos(a) * 17, 2 + Math.sin(a) * 12]);
        oval(0, 2, 11, 8, '#1f5d7c');
        oval(-2, 1, 7, 4, '#3f93b5');
        line('#d9f1f7', 1.5, [-6, 0], [-1, -1]);
        line(WOOD, 3, [-13, 2], [-13, -19]);
        line(WOOD, 3, [13, 2], [13, -19]);
        line(DARK_WOOD, 3.5, [-16, -19], [16, -19]);
        line('#d9c9a0', 1.5, [0, -19], [0, -8]);
        shape('#a7683b', [-5, -9], [5, -9], [3.5, 0], [-3.5, 0]);
        if (!left) person(-nearSide(x, y) * 21, -6, '#c07a3e'); // whoever draws the water
    },
    stone({ w, h, x }) {
        shadow(w / 2 + 1, h / 2 - 1);
        ctx.rotate(x / (w / 2)); // so that it rolls as far as it goes
        shape('#6f665e', [-15, 3], [-11, -10], [0, -14], [11, -9], [15, 2], [9, 12], [-5, 14]);
        shape('#948a80', [-11, -10], [0, -14], [11, -9], [6, 0], [-7, 1]);
        line('#564e47', 1.5, [-7, 1], [-4, 9]);
        line('#564e47', 1.5, [6, 0], [10, 6]);
    },
};

function drawGate({ w, h, open }) {
    const half = w / 2;
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * half, 0);
        ctx.scale(side, 1);
        if (open) {
            // Swung back against the wall, up the valley.
            box(-10, -62, 9, 52, WOOD);
            box(-10, -46, 9, 3, DARK_WOOD);
            box(-10, -26, 9, 3, DARK_WOOD);
        } else {
            box(-half, -h / 2, half, h + 3, 'rgba(50, 25, 8, 0.3)');
            box(-half, -h / 2, half, h, WOOD);
            for (let x = 13; x < half; x += 13) box(-x, -h / 2, 2, h, DARK_WOOD);
            box(-half, -h / 2 + 4, half, 3, '#33302d');
            box(-half, h / 2 - 7, half, 3, '#33302d');
        }
        box(-6, -24, 36, 44, '#8b7c66'); // the tower
        box(-6, -24, 36, 33, '#c2b393');
        for (let y = -16; y < 8; y += 8) line('#a39475', 1, [-6, y], [30, y]);
        for (let x = -6; x < 30; x += 13) box(x, -31, 8, 8, '#c2b393');
        ctx.restore();
    }
    // The watchman lifts up his voice from the tower.
    at(half + 12, -28, () => person(0, 0, '#3f7f77', open));
}

function drawRunner() {
    if (runner.safe > 0 && state === 'playing' && Math.floor(runner.safe * 10) % 2) return;
    const lean = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 0.16;
    const stride = Math.sin(distance / 11);
    at(runner.x, viewH - RUNNER_FOOT, () => {
        oval(2, 15, 13, 5, 'rgba(50, 25, 8, 0.3)');
        ctx.rotate(lean);
        // Seen from behind: beautiful feet, a flying cloak, a raised scroll.
        for (const side of [-1, 1]) {
            const lift = side * stride * 5;
            line(SKIN, 4, [side * 4, 6], [side * 4.5, 14 + lift]);
            oval(side * 4.5, 16 + lift, 3.2, 2.4, DARK_WOOD);
        }
        line(SKIN, 3.5, [-7, -4], [-12, 3 - stride * 4]);
        line(SKIN, 3.5, [7, -5], [12, -13], [11, -19]);
        box(6, -23, 11, 5, '#fff6da');
        box(5, -24, 2, 7, WOOD);
        box(16, -24, 2, 7, WOOD);
        shape('#f8f1df', [-7, -8], [7, -8], [9, 9], [-9, 9]);
        shape('#c9473b', [-7, -9], [7, -9], [10 + stride * 3, 11], [1 + stride * 4, 14], [-9 + stride * 3, 10]);
        shape('#a63530', [-2, -8], [2, -8], [3 + stride * 4, 13], [-2 + stride * 3, 12]);
        oval(0, -14, 6, 6.4, '#4a2f1e');
        line('#f3c65d', 2.5, [-5.6, -14], [5.6, -14]);
    });
}

function drawCall({ x, y }) {
    // A voice, widening a little as it goes.
    const far = clamp((y - distance) / CALL_RANGE, 0, 1);
    for (const [i, r] of [7, 13, 19].entries()) {
        ctx.beginPath();
        ctx.arc(x, screenY(y) + 8, r * (0.8 + far * 0.4), -Math.PI * 0.78, -Math.PI * 0.22);
        for (const [width, colour] of [[5.5, '150, 52, 20'], [2.5, '255, 246, 205']]) { // edged, to show on a pale path
            ctx.lineWidth = width;
            ctx.strokeStyle = `rgba(${colour}, ${1 - far * 0.45 - i * 0.18})`;
            ctx.stroke();
        }
    }
}

function drawEffect(e) {
    const t = e.age / e.life;
    const y = screenY(e.y);
    ctx.globalAlpha = 1 - t * t;
    if (e.kind === 'text') {
        label(e.text, clamp(e.x, 30, VIEW_W - 30), y - 18 - t * 26, 17, '#fff0b8');
    } else if (e.kind === 'told') {
        const aside = e.x + e.side * t * 50;
        const hop = y - Math.abs(Math.sin(t * 12)) * 5;
        if (e.type === 'well') {
            at(e.x, y, () => PICTURES.well({ ...KINDS.well, left: true })); // it stays; whoever drew the water goes
            person(e.x - e.side * (21 + t * 50), hop - 6, '#c07a3e', true);
        } else {
            at(aside, hop, () => PICTURES[e.type]({ ...KINDS[e.type], vx: e.side }, true));
        }
    } else {
        for (let i = 0; i < 9; i++) {
            const a = i * 0.7;
            oval(e.x + Math.cos(a) * t * 40, y + 8 + Math.sin(a) * t * 22, 10 * (1 - t * 0.5), 7 * (1 - t * 0.5), '#e9d6ad');
        }
    }
    ctx.globalAlpha = 1;
}

function draw() {
    const scale = canvas.width / VIEW_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    drawValley();
    // From far to near, so that what is nearer is drawn over what is behind it.
    for (const o of [...things].sort((a, b) => b.y - a.y)) {
        const y = screenY(o.y);
        if (y < -70 || y > viewH + 90) continue;
        at(o.x, y, () => (o.type === 'gate' ? drawGate(o) : PICTURES[o.type](o)));
    }
    calls.forEach(drawCall);
    drawRunner();
    effects.forEach(drawEffect);
    if (state === 'playing' && strength <= LOW) {
        label(drinking ? 'Drinking' : 'Find a well!', VIEW_W / 2, 30, 18, '#ffd9a8');
    }
}
