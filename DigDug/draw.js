// Founded upon a Rock: the picture. It reads the game and changes none of its rules.

const CELL = 30;
const SKY = 50;                    // above the surface row
const BED = 20;                    // the rock under everything
const W = COLS * CELL;             // 390
const H = SKY + ROWS * CELL + BED; // 520
const TURF = SKY + CELL;           // the line of the surface

const canvas = document.getElementById('canvas');
const screenCtx = canvas.getContext('2d');
let ctx = screenCtx; // what the helpers below paint on
const stillness = window.matchMedia('(prefers-reduced-motion: reduce)');

const left = (c) => c * CELL;
const topY = (r) => SKY + r * CELL;
const midX = (c) => left(c) + CELL / 2;
const midY = (r) => topY(r) + CELL / 2;

/** A fixed number from 0 to 1 for a cell, so that the earth looks rough but never flickers. */
function grain(r, c, k = 0) {
    const n = Math.sin(r * 127.1 + c * 311.7 + k * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

function shape(fill, path) {
    ctx.beginPath();
    path();
    ctx.fillStyle = fill;
    ctx.fill();
}
const box = (fill, x, y, w, h, r = 0) => shape(fill, () => ctx.roundRect(x, y, w, h, r));
const dot = (fill, x, y, rx, ry = rx) => shape(fill, () => ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
const poly = (fill, ...pts) => shape(fill, () => pts.forEach(([x, y]) => ctx.lineTo(x, y)));

function line(color, width, ...pts) {
    ctx.beginPath();
    pts.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// Sky, house and earth
// ---------------------------------------------------------------------------

// [top of the sky, bottom of the sky, hills], one for every four grounds: the storm draws near.
const WEATHER = [
    ['#6fb7dc', '#d9eef2', '#8fae74'],
    ['#7596ad', '#e3cfae', '#83935f'],
    ['#3f4d60', '#8b97a0', '#5a6a55'],
];
// Four bands of earth, from the top down, for the same.
const EARTH = [
    ['#a9713d', '#97612f', '#845226', '#70431f'],
    ['#a5603f', '#925233', '#7e4429', '#693721'],
    ['#7d6a5c', '#6c5a4e', '#5c4b41', '#4d3e36'],
];

function drawSky(now, stage, fair) {
    const [high, low, hills] = WEATHER[fair ? 0 : stage];
    const sky = ctx.createLinearGradient(0, 0, 0, TURF);
    sky.addColorStop(0, high);
    sky.addColorStop(1, low);
    box(sky, 0, 0, W, TURF);
    if (stage < 2 || fair) dot('#ffe9a8', 40, 24, 11);
    shape(hills, () => {
        ctx.moveTo(0, TURF);
        ctx.lineTo(0, 58);
        ctx.quadraticCurveTo(70, 34, 150, 62);
        ctx.quadraticCurveTo(260, 38, W, 60);
        ctx.lineTo(W, TURF);
    });
    const cloud = stage === 2 && !fair ? '#2f3a49' : 'rgba(255, 255, 255, 0.75)';
    for (const [x, y, s] of [[110, 18, 1], [205, 12, 0.8]].concat(stage && !fair ? [[30, 14, 1.2], [345, 10, 1.1]] : [])) {
        dot(cloud, x, y, 20 * s, 6 * s);
        dot(cloud, x - 6 * s, y - 4 * s, 9 * s, 6 * s);
        dot(cloud, x + 7 * s, y - 3 * s, 8 * s, 5 * s);
    }
    if (level === GROUNDS.length && !fair) { // the rain descended
        const fall = stillness.matches ? 0 : now / 5;
        for (let i = 0; i < 46; i++) {
            const y = (grain(i, 1) * TURF + fall) % TURF;
            const x = grain(i, 2) * W - y * 0.15;
            line('rgba(214, 230, 242, 0.55)', 1, [x, y], [x - 1.2, y + 8]);
        }
    }
}

const HX = 266; // the left side of the house

/** The house: each part is [ground after which it is there, how it is drawn], back to front. */
const HOUSE = [
    [6, () => box('#e2cba0', HX + 6, 38, 78, 18)],                     // the walls go up
    [9, () => { box('#ead7b0', HX + 40, 20, 40, 18); box('#4b3520', HX + 55, 25, 9, 9, 4); }], // the upper chamber
    [10, () => { box('#8a5a30', HX + 37, 16, 46, 5, 1); }],            // and its roof
    [2, () => box('#d9bf92', HX + 6, 56, 38, 20)],                     // the walls
    [3, () => box('#d9bf92', HX + 44, 56, 40, 20)],
    [2, () => { for (let i = 0; i < 4; i++) line('#b99b6c', 1, [HX + 9 + i * 9, 62 + (i % 2) * 7], [HX + 14 + i * 9, 62 + (i % 2) * 7]); }],
    [4, () => { box('#5d3b1c', HX + 37, 57, 15, 19, [7, 7, 0, 0]); line('#a87a45', 1, [HX + 44.5, 60], [HX + 44.5, 75]); }], // the door
    [5, () => { box('#4b3520', HX + 16, 59, 9, 9, 4); box('#4b3520', HX + 64, 59, 9, 9, 4); }], // the windows
    [7, () => { for (let i = 0; i < 8; i++) dot('#8a5a30', HX + 11 + i * 9.8, 42, 2.2); }], // the beams
    [8, () => { box('#8a5a30', HX + 2, 34, 86, 5, 1); for (let i = 0; i < 7; i++) box('#e2cba0', HX + 4 + i * 12.6, 30, 7, 5); }], // the roof
    [11, () => { for (let i = 0; i < 6; i++) box('#c4a878', HX + 84 + i * 4, 40 + i * 6, 5, 36 - i * 6); }], // the stairs
    [1, () => { for (let i = 0; i < 6; i++) box(i % 2 ? '#9d9588' : '#b1a99b', HX + i * 15, 72, 14, 9, 2); }], // the foundation
    [12, () => { dot('#ffd66b', HX + 20.5, 64, 3.6); dot('#ffd66b', HX + 68.5, 64, 3.6); dot('#ffd66b', HX + 59.5, 30, 3.6); }], // lamps in the windows
];

function drawHouse(built) {
    for (const [after, paint] of HOUSE) if (built >= after) paint();
    if (built < 1) for (const [x, y] of [[0, 74], [16, 74], [8, 66]]) box('#b1a99b', HX + 30 + x, y, 14, 7, 2); // stones, waiting
}

function drawEarth(stage) {
    const bands = EARTH[stage];
    for (let r = 1; r < ROWS; r++) {
        const color = bands[Math.min(3, Math.floor((r - 1) / 3.6))];
        box(color, 0, topY(r), W, CELL + 1);
        for (let c = 0; c < COLS; c++) {
            for (let k = 0; k < 3; k++) {
                const light = grain(r, c, k) > 0.5;
                dot(light ? 'rgba(255, 230, 190, 0.13)' : 'rgba(30, 14, 4, 0.18)',
                    left(c) + 4 + grain(r, c, k + 3) * 22, topY(r) + 4 + grain(r, c, k + 6) * 22, 1.5 + grain(r, c, k + 9) * 1.6);
            }
        }
    }
    // The rock.
    box('#6f7680', 0, H - BED - 2, W, BED + 2);
    for (let i = 0; i < 9; i++) {
        const x = i * 46 - 12;
        poly(i % 2 ? '#7d858f' : '#8b939c', [x, H], [x + 6, H - BED - 4 - grain(i, 4) * 5], [x + 34, H - BED - 2 - grain(i, 5) * 6], [x + 46, H]);
    }
    // The turf.
    box('#6f8f3c', 0, TURF - 3, W, 7);
    for (let i = 0; i < 40; i++) poly('#87a84b', [i * 10, TURF - 2], [i * 10 + 2 + grain(i, 7) * 4, TURF - 8 - grain(i, 8) * 4], [i * 10 + 6, TURF - 2]);
}

// The earth is some six hundred specks that never change on a ground, so it is painted
// once for each size of board and kind of earth, and copied from then on.
const earth = document.createElement('canvas');
let earthKey = '';

function copyEarth(stage) {
    const key = [stage, canvas.width, canvas.height].join();
    if (key !== earthKey) {
        earthKey = key;
        earth.width = canvas.width; // this also wipes it
        earth.height = canvas.height;
        ctx = earth.getContext('2d');
        ctx.setTransform(earth.width / W, 0, 0, earth.height / H, 0, 0);
        drawEarth(stage);
        ctx = screenCtx;
    }
    ctx.drawImage(earth, 0, 0, W, H);
}

function drawTunnels() {
    const cells = [];
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (grid[r][c]) cells.push([r, c]);
    const dig = (color, pad) => shape(color, () => {
        for (const [r, c] of cells) {
            ctx.roundRect(left(c) + pad, topY(r) + pad, CELL - pad * 2, CELL - pad * 2, 9 - pad);
            // Joined to the next cell where that is open too.
            if (isDug(r, c + 1)) ctx.rect(midX(c), topY(r) + pad, CELL, CELL - pad * 2);
            if (isDug(r + 1, c)) ctx.rect(left(c) + pad, midY(r), CELL - pad * 2, CELL);
            if (isDug(r, c + 1) && isDug(r + 1, c) && isDug(r + 1, c + 1)) ctx.rect(midX(c), midY(r), CELL, CELL);
            if (r === 1) ctx.rect(left(c) + pad, TURF - 4, CELL - pad * 2, CELL / 2);
        }
    });
    dig('rgba(20, 8, 2, 0.35)', 0);
    dig('#2b180d', 2);
}

// ---------------------------------------------------------------------------
// Rocks, moles and the digger
// ---------------------------------------------------------------------------

function drawRock(rock, x, y, now) {
    const shake = rock.loose && !rock.falling ? Math.sin(now / 22) * 1.8 : 0;
    ctx.save();
    ctx.translate(x + shake, y);
    poly('#565d66', [-13, 6], [-10, -8], [-2, -13], [9, -10], [13, 1], [10, 12], [-8, 13]);
    poly('#9aa2ab', [-11, 4], [-8, -8], [-2, -11], [8, -8], [11, 0], [7, 8], [-7, 9]);
    poly('#c3c9cf', [-8, -2], [-6, -8], [-1, -10], [5, -7], [0, -3]);
    line('rgba(40, 46, 54, 0.5)', 1, [2, -1], [5, 3], [3, 7]);
    ctx.restore();
}

function drawMole(x, y, puff, now, { dizzy = false, alpha = 1, look = 1 } = {}) {
    const size = 1 + puff * 0.17;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (puff > 0) ctx.rotate(Math.sin(now / 90) * 0.06);
    ctx.scale(size * look, size);
    const fur = puff > 0 ? '#8d7fa6' : '#6c5f83';
    for (const s of [-1, 1]) dot('#f0b7a4', s * 8, 9 - (puff ? 3 : 0), 4, 3); // paws
    dot(fur, 0, 0, 11, 10.5);
    dot('#b7abc9', 1, 4, 7, 5.5);
    dot('#f0b7a4', 8, 1, 4.2, 3.2); // snout
    dot('#d2705f', 11, 0.4, 1.9);
    if (dizzy) {
        for (const ex of [-1, 5]) { line('#1d1626', 1.4, [ex - 1.7, -5.7], [ex + 1.7, -2.3]); line('#1d1626', 1.4, [ex + 1.7, -5.7], [ex - 1.7, -2.3]); }
    } else {
        for (const ex of [-1, 5]) { dot('#fff', ex, -4, 2.9 + puff * 0.25); dot('#1d1626', ex + 0.8, -4, 1.4); }
    }
    line('rgba(255, 255, 255, 0.55)', 0.8, [6, 3], [2, 4.5]);
    line('rgba(255, 255, 255, 0.55)', 0.8, [6, 4], [3, 6.5]);
    ctx.restore();
}

function drawDigger(x, y, now, walkingNow) {
    const { dr, dc } = DIRS[player.dir];
    const side = dc || 1;
    const down = caught > 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side, 1);
    if (down) ctx.rotate(Math.min(1, (CAUGHT_MS - caught) / 200) * -1.35);
    const stride = walkingNow ? Math.sin(now / 45) * 3 : 0;
    line('#c98d5c', 3.4, [-3, 7], [-3 - stride, 12.5]);
    line('#c98d5c', 3.4, [3, 7], [3 + stride, 12.5]);
    poly('#f3ead6', [-5, -3], [5, -3], [7, 9], [-7, 9]); // his coat
    box('#b5452f', -6.2, 2, 12.4, 2.8, 1); // and girdle
    dot('#d59a68', 0, -7, 5.4); // head
    shape('#fff', () => ctx.arc(0, -8, 5.8, Math.PI, 0)); // headcloth
    poly('#fff', [-5.8, -8], [-2, -8], [-4, 0], [-7.5, -1]);
    box('#2f6f9f', -5.9, -9.6, 11.8, 2, 1);
    if (down) line('#3a2414', 1.2, [1.5, -6], [4, -6]);
    else dot('#3a2414', 3, -6.2, 1.1);
    // The bellows, pointed the way he faces.
    ctx.translate(3, 2);
    ctx.rotate(dr * Math.PI / 2);
    const squeeze = gust ? 2.2 : 4.4;
    poly('#8b4e24', [0, -squeeze], [8, -1.5], [8, 1.5], [0, squeeze]);
    line('#e0a458', 1.4, [0, -squeeze], [8, -1.2]);
    line('#e0a458', 1.4, [0, squeeze], [8, 1.2]);
    line('#cfd4da', 2, [8, 0], [12, 0]);
    ctx.restore();
}

function drawGust() {
    if (!gust || !gust.cells.length) return;
    const { dr, dc } = DIRS[gust.dir];
    const reach = gust.cells.length * CELL;
    const t = (clock - gust.at) / GUST_MS;
    const x = midX(gust.c);
    const y = midY(gust.r);
    ctx.globalAlpha = 0.85 * (1 - t * 0.6);
    for (const off of [-5, 0, 5]) {
        const from = 14 + t * 6;
        const to = Math.max(from, reach - (off ? 8 : 0));
        line('#dff3fb', off ? 1.6 : 2.4, [x + dc * from + dr * off, y + dr * from + dc * off], [x + dc * to + dr * off * 1.4, y + dr * to + dc * off * 1.4]);
    }
    ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Things that have just happened
// ---------------------------------------------------------------------------

const EVENT_MS = 1200;

function drawEvent({ kind, r, c, text, at }) {
    const t = (clock - at) / EVENT_MS;
    if (t >= 1) return;
    const x = midX(c);
    const y = midY(r);
    if (kind === 'float') drawMole(x + Math.sin(t * 9) * 5, y - t * 90, 4.5, clock, { alpha: 1 - t * t });
    if (kind === 'bowl') drawMole(x + t * 10, y + 4, 0, clock, { dizzy: true, alpha: 1 - t });
    if (kind === 'break') {
        ctx.globalAlpha = 1 - t;
        for (let i = 0; i < 6; i++) dot('#9aa2ab', x + (i - 2.5) * (4 + t * 9), y + 8 - Math.sin(t * Math.PI) * (6 + (i % 3) * 5), 3 - t);
        ctx.globalAlpha = 1;
    }
    if (text) {
        ctx.globalAlpha = Math.min(1, 2 - t * 2);
        ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(20, 8, 2, 0.8)';
        ctx.fillStyle = '#ffe08a';
        const ty = Math.max(16, y - 14 - t * 14);
        const tx = Math.min(W - 24, Math.max(24, x));
        ctx.strokeText(text, tx, ty);
        ctx.fillText(text, tx, ty);
        ctx.globalAlpha = 1;
    }
}

// ---------------------------------------------------------------------------
// All of it
// ---------------------------------------------------------------------------

// Everything moves a whole cell at a time. The picture glides after it.
let shown = new Map(); // thing -> { x, y, look }

function glide(thing, ms, perCell) {
    const x = midX(thing.c);
    const y = midY(thing.r);
    const was = shown.get(thing) || { x, y, look: 1 };
    const by = (CELL * ms) / perCell;
    const near = (from, to) => (Math.abs(to - from) > CELL * 1.6 ? to : from + Math.min(by, Math.max(-by, to - from)));
    const now = { x: near(was.x, x), y: near(was.y, y), look: x === was.x ? was.look : Math.sign(x - was.x) };
    now.moving = now.x !== was.x || now.y !== was.y;
    return now;
}

let drawnAt = 0;

function draw(now) {
    const ms = state === 'running' ? Math.min(50, now - drawnAt) : 0;
    drawnAt = now;
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const stage = Math.floor((level - 1) / 4);
    const built = won ? GROUNDS.length : state === 'cleared' ? level : level - 1;

    drawSky(now, stage, won);
    copyEarth(stage);
    drawHouse(built);
    drawTunnels();

    const next = new Map();
    for (const rock of rocks) next.set(rock, glide(rock, ms, ROCK_FALL_MS));
    for (const m of moles) next.set(m, glide(m, ms, ground.pace * 0.8));
    next.set(player, glide(player, ms, PLAYER_STEP_MS));
    shown = next;

    const clockNow = stillness.matches ? 0 : now;
    for (const m of moles) {
        const { x, y, look } = shown.get(m);
        const bob = m.puff || state !== 'running' ? 0 : Math.sin(clockNow / 160 + m.home.c) * 1.2;
        drawMole(x, y + bob, m.puff, clockNow, { look });
    }
    for (const rock of rocks) drawRock(rock, shown.get(rock).x, shown.get(rock).y, now);
    drawGust();
    const { x, y, moving } = shown.get(player);
    drawDigger(x, y, now, moving);
    events = events.filter((e) => clock - e.at < EVENT_MS);
    events.forEach(drawEvent);
}
