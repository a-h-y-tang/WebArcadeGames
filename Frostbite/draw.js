// Cedars to Joppa: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const SEA_TOP = 160;
const SEA_BOTTOM = 430;
const FLOAT_H = 42;
const HOP_MS = 160;
const POP_MS = 900;
const FONT = '"Segoe UI", system-ui, sans-serif';

function fill(colour, path) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    path();
    ctx.fill();
}
const box = (colour, x, y, w, h, r = 0) => fill(colour, () => ctx.roundRect(x, y, w, h, r));
const oval = (colour, x, y, rx, ry, turn = 0) => fill(colour, () => ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2));

function line(colour, width, points) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

/** The colour this far (0 to 1) along a list of [r, g, b]. */
function blend(colours, t) {
    const at = clamp(t, 0, 1) * (colours.length - 1);
    const i = Math.min(colours.length - 2, Math.floor(at));
    return `rgb(${colours[i].map((v, c) => Math.round(v + (colours[i + 1][c] - v) * (at - i))).join()})`;
}

// ---------------------------------------------------------------------------
// The house, seen from the side with the porch at the left. A part for each work,
// in the order they are painted. `area` is what fills from the ground up.
// ---------------------------------------------------------------------------

const CEDAR = '#a9683a';
const DARK_CEDAR = '#7d4825';
const FIR = '#d9ab6b';
const STONE = '#e9dcc0';
const GOLD = '#f3c74f';

function courtWall(x, w) {
    for (let r = 0; r < 3; r++) {
        for (let i = 0; i < w / 12; i++) box(i % 2 === r % 2 ? STONE : '#d6c6a4', x + i * 12, 92 + r * 5, 11.4, 4.4);
    }
    box(DARK_CEDAR, x - 1, 87, w + 2, 4.5);
}

const PARTS = [
    { work: 6, area: [234, 56, 54, 48], paint() { box(STONE, 236, 60, 50, 44); box(CEDAR, 234, 56, 54, 5); } },
    { work: 2, area: [128, 48, 108, 56], paint() { for (let i = 0; i < 9; i++) box(i % 2 ? '#b97845' : CEDAR, 128 + i * 12, 50, 12, 54); } },
    { work: 4, area: [122, 38, 120, 13], paint() { box(DARK_CEDAR, 122, 44, 120, 7); for (let i = 0; i < 10; i++) box(CEDAR, 126 + i * 12, 39, 6, 6); } },
    {
        work: 5,
        area: [128, 54, 108, 14],
        paint() {
            box(GOLD, 128, 53, 108, 2);
            for (let i = 0; i < 4; i++) { box(FIR, 152 + i * 14, 57, 8, 12, 4); box('#4a2c18', 154.5 + i * 14, 59, 3, 9, 1.5); }
        },
    },
    {
        work: 7,
        area: [128, 70, 108, 8],
        paint() {
            box(FIR, 128, 71, 108, 7);
            for (let i = 0; i < 9; i++) for (let p = 0; p < 4; p++) oval(DARK_CEDAR, 134 + i * 12 + Math.cos(p * 1.57) * 2, 74.5 + Math.sin(p * 1.57) * 2, 1.3, 1.3);
        },
    },
    // Inside the house, so the wall is drawn cut away.
    { work: 8, area: [212, 54, 20, 24], paint() { box('#4a2c18', 212, 54, 20, 24, 3); box(GOLD, 216, 65, 12, 13); box('#fbe39a', 214.5, 62, 15, 3.5); } },
    {
        work: 3,
        area: [152, 80, 136, 24],
        paint() {
            box(STONE, 152, 83, 136, 21);
            box(CEDAR, 150, 80, 140, 4);
            for (let i = 0; i < 9; i++) box('#5d3a20', 160 + i * 14.5, 89, 5, 9, 2.5);
        },
    },
    { work: 9, area: [130, 80, 18, 24], paint() { box(DARK_CEDAR, 129, 79, 20, 25); for (const x of [131, 135, 139.5, 143.5]) box(FIR, x, 81, 3.6, 23); } },
    { work: 11, area: [98, 22, 30, 82], paint() { box(STONE, 102, 26, 24, 78); box(DARK_CEDAR, 99, 22, 30, 5); box(CEDAR, 107, 74, 14, 30, 6); box(CEDAR, 102, 50, 24, 4); } },
    { work: 1, area: [92, 100, 204, 10], paint() { for (let i = 0; i < 12; i++) box(i % 2 ? FIR : '#b97f42', 92 + i * 17, 100, 17, 10); } },
    { work: 10, area: [34, 86, 332, 24], paint() { courtWall(34, 48); courtWall(306, 60); } },
    {
        work: 12,
        area: [84, 14, 212, 92],
        paint() {
            box(GOLD, 98, 19, 32, 3.5);
            box(GOLD, 122, 36, 120, 3);
            box(GOLD, 234, 53, 54, 3);
            for (const x of [86, 94]) { box('#b5792e', x, 58, 5, 46); box(GOLD, x - 1.5, 52, 8, 7, 2); }
        },
    },
];

function drawHouse() {
    for (const part of PARTS) {
        if (part.work > level) continue;
        const built = part.work < level || won ? 1 : timber / work.need;
        if (built < 1) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            part.paint();
            ctx.restore();
        }
        if (!built) continue;
        const [x, y, w, h] = part.area;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x - 4, y + h * (1 - built) - (built === 1 ? 4 : 0), w + 8, h + 8);
        ctx.clip();
        part.paint();
        ctx.restore();
    }
}

// ---------------------------------------------------------------------------
// Sky, shores and sea
// ---------------------------------------------------------------------------

const SKY = [[126, 196, 232], [142, 203, 226], [246, 196, 122], [214, 112, 86], [58, 48, 92]];
const SEA = [[31, 111, 143], [31, 111, 143], [38, 104, 134], [52, 82, 118], [26, 44, 78]];

function drawLand(gone) {
    box(blend(SKY, gone), 0, 0, W, 112);
    oval(blend([[255, 240, 190], [255, 226, 130], [255, 150, 80]], gone), 24 + gone * 352, 34 + gone * gone * 62, 13, 13);
    fill('#93a27a', () => { ctx.moveTo(0, 84); ctx.quadraticCurveTo(70, 58, 160, 84); ctx.quadraticCurveTo(290, 52, W, 80); ctx.lineTo(W, 120); ctx.lineTo(0, 120); });
    box('#b9b27f', 0, 98, W, 62);
    drawHouse();
    box('#dcc692', 0, 110, W, SEA_TOP - 110);
    box('#c4ab74', 0, SEA_TOP - 7, W, 7);
    if (timber >= work.need && state !== 'idle') { // the way in
        ctx.globalAlpha = calm.matches ? 0.5 : 0.35 + 0.2 * Math.sin(clock / 150);
        box('#fff3b0', 0, 110, W, SEA_TOP - 117);
        ctx.globalAlpha = 1;
    }
    box('#dcc692', 0, SEA_BOTTOM, W, H - SEA_BOTTOM);
    box('#f3ead0', 0, SEA_BOTTOM, W, 5);
    // Cedar logs stacked at the ends of the near shore.
    for (const x of [6, W - 62]) {
        for (const [dx, dy] of [[0, 78], [0, 67], [4, 56]]) {
            box('#8a5630', x + dx, SEA_BOTTOM + dy - 6, 56 - dx * 2, 10, 5);
            oval('#dcae74', x + 51 - dx, SEA_BOTTOM + dy - 1, 4, 4);
        }
    }
}

function drawSea(gone) {
    box(blend(SEA, gone), 0, SEA_TOP, W, SEA_BOTTOM - SEA_TOP);
    ctx.lineCap = 'round';
    for (let i = 0; i < lanes.length; i++) {
        const { dir, offset } = lanes[i];
        // Ripples go with the floats, and point the way they drift.
        for (let k = -1; k < 6; k++) {
            const x = ((((offset + k * 80 + i * 31) % 480) + 480) % 480) - 40;
            const y = ROW_Y[i + 1];
            line('rgba(255, 255, 255, 0.28)', 2, [[x - dir * 6, y - 6], [x, y], [x - dir * 6, y + 6]]);
        }
    }
}

function drawFloat(x, y, fresh) {
    const w = work.width;
    const top = y - FLOAT_H / 2;
    box('rgba(5, 25, 40, 0.3)', x + 2, top + 5, w, FLOAT_H, 6);
    for (let i = 0; i < 4; i++) {
        const ly = top + i * 10.5;
        const inset = i % 2 ? 0 : 3;
        box(fresh ? '#9a6238' : '#6f5140', x + inset, ly, w - 3, 10, 5);
        box(fresh ? '#b67c4c' : '#80614d', x + inset + 4, ly + 2, w - 14, 2, 1);
        oval(fresh ? '#e2b67c' : '#9d7d64', x + inset + w - 8, ly + 5, 3.6, 3.9);
    }
    for (const rx of [0.14, 0.82]) box(fresh ? '#ead9ac' : '#a89a7c', x + w * rx, top - 1, 3.5, FLOAT_H + 2, 1.5);
    if (!fresh) return;
    // A timber ready to lift, with the green still on it.
    for (let i = 0; i < 3; i++) box(i === 1 ? '#f6dca4' : '#ecc885', x + w * 0.24, y - 11 + i * 7.5, w * 0.5, 6.5, 2);
    for (const [dx, dy] of [[0.23, -8], [0.21, 1], [0.24, 9]]) oval('#3f7d4c', x + w * dx, y + dy, 6, 3.6, 0.5);
}

function drawBasket(x, y) {
    for (let i = -2; i <= 2; i++) {
        line('#d9a92f', 2, [[x + i * 3, y], [x + i * 5, y - 13]]);
        oval('#ffd95e', x + i * 5, y - 14, 2.4, 4.5, i * 0.25);
    }
    box('#fff', x - 12, y - 4, 24, 15, 5);
    box('#c0843c', x - 10.5, y - 2.5, 21, 12, 4);
    for (let i = 0; i < 3; i++) box('#8d5a22', x - 10.5, y + i * 4, 21, 1.2);
}

function drawFloats() {
    lanes.forEach((lane, i) => {
        const y = ROW_Y[i + 1];
        for (let k = floatNear(lane, -work.width); floatLeft(lane, k) < W; k++) drawFloat(floatLeft(lane, k), y, lane.fresh && timber < work.need);
        if (basket && basket.lane === i) drawBasket(floatLeft(lane, basket.k) + work.width / 2, y);
    });
}

function drawSwell(now) {
    if (!swell) return;
    const y = ROW_Y[swell.lane + 1];
    if (swell.wait > 0) {
        const edge = swell.dir > 0 ? 0 : W;
        const beat = calm.matches ? 1 : 0.8 + 0.2 * Math.sin(now / 90);
        for (const [dy, r] of [[-20, 9], [-8, 13], [6, 13], [19, 9]]) oval('#fff', edge, y + dy, r * 1.5 * beat, r);
        const x = edge + swell.dir * 34;
        box('#c8372d', x - 11, y - 14, 22, 28, 6);
        write('!', x, y + 1, 22, '#fff');
        return;
    }
    const { x, dir } = swell;
    const at = (dx) => x + dir * dx;
    fill('#7fd0e2', () => {
        ctx.moveTo(at(-48), y + 30);
        ctx.quadraticCurveTo(at(-26), y - 24, at(6), y - 32);
        ctx.quadraticCurveTo(at(20), y - 12, at(4), y);
        ctx.quadraticCurveTo(at(0), y + 18, at(14), y + 30);
    });
    for (const from of [-34, -22, -11]) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(at(from), y + 27);
        ctx.quadraticCurveTo(at(from + 12), y - 12, at(from + 30), y - 24);
        ctx.stroke();
    }
    for (const [dx, dy, r] of [[-6, -30, 7], [5, -32, 8], [13, -23, 8], [14, -11, 7], [8, -1, 5], [12, 27, 7], [0, 29, 7], [-14, 30, 6], [-28, 31, 5]]) oval('#fff', at(dx), y + dy, r, r);
}

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

function drawPlayer(now) {
    const hopT = clamp((clock - player.hoppedAt) / HOP_MS, 0, 1);
    const { x } = player;
    const from = ROW_Y[player.from];
    const y = from + (ROW_Y[player.row] - from) * hopT;
    const wet = sunk && sunkBy !== 'night' && hopT === 1;
    if (wet) {
        const t = 1 - sunk / SUNK_MS;
        ctx.strokeStyle = `rgba(255, 255, 255, ${1 - t})`;
        ctx.lineWidth = 3;
        for (const r of [10, 20]) {
            ctx.beginPath();
            ctx.ellipse(x, y + 6, r + t * 24, (r + t * 24) * 0.45, 0, 0, Math.PI * 2);
            ctx.stroke();
        }
        if (t > 0.75) return;
        drawHead(x, y - 2);
        line('#c98d5e', 4, [[x - 8, y + 5], [x - 14, y - 9]]);
        line('#c98d5e', 4, [[x + 8, y + 5], [x + 14, y - 9]]);
        return;
    }
    const up = Math.sin(hopT * Math.PI) * 16;
    const stride = walking && !calm.matches ? Math.sin(now / 60) * 3 : 0;
    oval('rgba(20, 15, 10, 0.3)', x, y + 14, 11 - up / 4, 4);
    const py = y - up;
    box('#c98d5e', x - 5.5 + stride, py + 5, 4, 9, 2);
    box('#c98d5e', x + 1.5 - stride, py + 5, 4, 9, 2);
    box('#fff', x - 10, py - 12, 20, 22, 6);
    box('#b53a2e', x - 8.5, py - 10.5, 17, 19, 5);
    box('#f3d26b', x - 8.5, py - 1, 17, 3);
    drawHead(x, py - 17);
    if (timber) { // one on the shoulder
        box('#7d4825', x - 21, py - 12, 42, 7, 3.5);
        box('#ecc885', x - 20, py - 11, 40, 5, 2.5);
        oval('#c98d5e', x + 7, py - 6, 3, 3);
    }
}

function drawHead(x, y) {
    oval('#3b2415', x, y - 1, 8, 8);
    oval('#c98d5e', x, y + 1.5, 6.4, 6.4);
    box('#fff', x - 7.5, y - 5, 15, 3.4, 1.5);
    oval('#2b1a10', x - 2.4, y + 1.5, 1, 1.3);
    oval('#2b1a10', x + 2.4, y + 1.5, 1, 1.3);
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

function write(text, x, y, size, colour) {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

function banner() {
    if (state === 'idle') return '';
    if (sunk) return { water: 'Into the water!', swell: 'Swept off by a swell!', night: 'Night has fallen' }[sunkBy];
    if (work.tide && tideIn < TIDE_WARN) return 'The tide is turning';
    if (timber >= work.need) return 'A full load: go ashore!';
    if (daylight < 10000) return 'Night is near';
    return '';
}

function drawWords() {
    const text = banner();
    if (text) {
        box('rgba(20, 32, 40, 0.85)', W / 2 - 104, 488, 208, 26, 13);
        write(text, W / 2, 501.5, 15, '#fff');
    }
    for (const p of pops) {
        const t = (clock - p.at) / POP_MS;
        if (t >= 1) continue;
        const y = ROW_Y[p.row] - 38 - (calm.matches ? 0 : t * 14);
        const x = clamp(p.x, 26, W - 26);
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#10303f';
        ctx.font = `700 16px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(p.text, x, y);
        write(p.text, x, y, 16, '#ffe48a');
    }
}

/** What is left of the day, along the top. */
function drawDaylight() {
    const left = daylight / (work.day * 1000);
    box('rgba(20, 32, 40, 0.6)', 8, 6, W - 16, 10, 5);
    if (left > 0.01) box(left > 0.25 ? '#ffe27a' : '#ff8a5c', 9.5, 7.5, Math.max(7, (W - 19) * left), 7, 3.5);
}

function draw(now = 0) {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const gone = 1 - daylight / (work.day * 1000);
    drawLand(gone);
    drawSea(gone);
    drawFloats();
    drawPlayer(now);
    drawSwell(now);
    const dark = Math.max(0, gone - 0.75) * 1.4;
    if (dark) box(`rgba(12, 14, 50, ${dark})`, 0, 0, W, H);
    drawDaylight();
    drawWords();
}
