// Wagons to Goshen: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The view is always the same 600 units of road. A tall window sees more sky above it
// and more ground below, up to MAX_VIEW_H; nothing that matters happens there.
const VIEW_H = HEIGHT;
const MAX_VIEW_H = 620;
let viewH = VIEW_H; // set by fitBoard() in ui.js

/** How much sky is showing above the usual view. */
const skyAbove = () => (viewH - VIEW_H) * 0.7;

const LIGHTS = {
    dawn: { sky: ['#4a64a0', '#f2c3a0'], sun: [470, 130, '#fff0c8'], far: '#8d83a6', near: '#a98468', ground: ['#c79a68', '#7d5a38'] },
    day: { sky: ['#2f78b8', '#bfe2ee'], sun: [500, 46, '#fffbe0'], far: '#93a9b4', near: '#b79c68', ground: ['#d3ab6c', '#8a6638'] },
    noon: { sky: ['#1f69ae', '#a8d4e8'], sun: [320, 30, '#ffffee'], far: '#b5a688', near: '#c6a562', ground: ['#deb872', '#96703c'] },
    gold: { sky: ['#4a76a4', '#fbd594'], sun: [430, 110, '#fff3bd'], far: '#a08a92', near: '#a98a4c', ground: ['#cb9f58', '#7f5c30'] },
    dusk: { sky: ['#37386e', '#ec9a72'], sun: [440, 150, '#ffd690'], far: '#6c5a84', near: '#775a5c', ground: ['#a17858', '#5a3f30'] },
    storm: { sky: ['#4b5e72', '#c0c9c8'], sun: null, far: '#77858c', near: '#8c8066', ground: ['#ad9468', '#69533a'] },
    night: { sky: ['#0b1236', '#3f4f86'], sun: [440, 50, '#f3f0dc'], far: '#2f3a68', near: '#36405e', ground: ['#7a7690', '#3a3850'], stars: true },
};
const LANDS = { palms: drawPalm, dunes: drawBush, wells: drawWell, tents: drawTent };

const INK = '#3a2416';

function draw() {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, skyAbove() * scale);
    const light = LIGHTS[road().light];
    drawSky(light);
    drawLand(light);
    drawGround(light);
    pits.forEach(drawPit);
    rocks.forEach(drawRock);
    shards.forEach(drawShard);
    drawWagon();
    stones.forEach(drawStone);
    birds.forEach(drawBird);
    notes.forEach(drawNote);
    drawProgress();
}

function fillPath(colour, points) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

function oval(colour, x, y, rx, ry = rx, turn = 0) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
}

function line(colour, width, points) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

/** A fixed, scattered number from 0 to 1 for each n, so scenery stays put. */
const scatter = (n) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

function drawSky(light) {
    const top = -skyAbove();
    const sky = ctx.createLinearGradient(0, top, 0, GROUND_Y);
    sky.addColorStop(0, light.sky[0]);
    sky.addColorStop(1, light.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, top, WIDTH, GROUND_Y - top);
    if (light.stars) {
        for (let i = 0; i < 90; i++) oval('#fff', scatter(i) * WIDTH, top + scatter(i + 200) * (150 - top), 0.5 + scatter(i + 400) * 0.8);
    }
    if (light.sun) {
        const [x, y, colour] = light.sun;
        ctx.globalAlpha = 0.25;
        oval(colour, x, y, 34);
        ctx.globalAlpha = 1;
        oval(colour, x, y, 20);
    }
    if (light.stars) return;
    ctx.globalAlpha = light.sun ? 0.55 : 0.8;
    for (let i = 0; i < 9; i++) {
        const span = WIDTH + 200;
        const x = ((scatter(i + 30) * span - travelled * 0.04) % span + span) % span - 100;
        const y = top + 20 + scatter(i + 60) * (110 - top);
        oval('#fff', x, y, 34, 6);
        oval('#fff', x - 8, y - 5, 16, 7);
    }
    ctx.globalAlpha = 1;
}

/** A ridge of hills that passes at a part of the wagon's speed. */
function drawRidge(colour, part, base, height, wave) {
    const off = travelled * part;
    const points = [[0, GROUND_Y + 2]];
    for (let x = 0; x <= WIDTH; x += 10) {
        const at = (x + off) / wave;
        points.push([x, base - height * (0.5 + 0.32 * Math.sin(at) + 0.18 * Math.sin(at * 2.3 + 1))]);
    }
    points.push([WIDTH, GROUND_Y + 2]);
    fillPath(colour, points);
}

function drawLand(light) {
    drawRidge(light.far, 0.1, GROUND_Y - 14, 62, 88);
    drawRidge(light.near, 0.25, GROUND_Y + 2, 34, 61);
    // Something by the road every so often, passing at half the wagon's speed.
    const every = 190;
    const off = travelled * 0.5;
    const thing = LANDS[road().land];
    for (let i = Math.floor((off - 60) / every); i * every - off < WIDTH + 60; i++) {
        const x = i * every - off + scatter(i) * 90;
        ctx.save();
        ctx.translate(x, GROUND_Y + 1);
        ctx.scale(0.8 + scatter(i + 50) * 0.4, 0.8 + scatter(i + 50) * 0.4);
        if (light.stars) ctx.globalAlpha = 0.45;
        (scatter(i + 90) < 0.65 ? thing : drawBush)(i);
        ctx.restore();
    }
}

function drawPalm() {
    line('#8a6540', 5, [[0, 0], [3, -26], [9, -52]]);
    for (const [x, y] of [[-20, -48], [-13, -66], [9, -74], [29, -66], [36, -48]]) {
        ctx.strokeStyle = '#5b8246';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(9, -53);
        ctx.quadraticCurveTo((x + 9) / 2, y - 10, x, y);
        ctx.stroke();
    }
}

function drawBush() {
    for (const [x, y, r] of [[-9, -5, 7], [0, -8, 9], [9, -5, 7]]) oval('#8a8f58', x, y, r);
}

function drawWell() {
    fillPath('#a89c86', [[-17, 0], [-15, -15], [15, -15], [17, 0]]);
    oval('#4c4438', 0, -15, 15, 4);
    line('#7a5a3a', 3, [[-13, -14], [-13, -36], [13, -36], [13, -14]]);
    line('#e8dcc0', 1, [[0, -36], [0, -18]]);
}

function drawTent() {
    fillPath('#6d4f3e', [[-36, 0], [-24, -24], [0, -34], [24, -24], [36, 0]]);
    fillPath('#8d6a52', [[-36, 0], [-24, -24], [0, -34], [-6, 0]]);
    fillPath('#33221a', [[-8, 0], [0, -24], [9, 0]]);
}

function drawGround(light) {
    const bottom = viewH - skyAbove();
    const ground = ctx.createLinearGradient(0, GROUND_Y, 0, bottom);
    ground.addColorStop(0, light.ground[0]);
    ground.addColorStop(1, light.ground[1]);
    ctx.fillStyle = ground;
    ctx.fillRect(0, GROUND_Y, WIDTH, bottom - GROUND_Y);
    ctx.fillStyle = 'rgba(255, 240, 200, 0.35)';
    ctx.fillRect(0, GROUND_Y, WIDTH, 2);
    // Pebbles, so that the road can be seen to move.
    const every = 23;
    for (let i = Math.floor(travelled / every); i * every - travelled < WIDTH; i++) {
        const y = GROUND_Y + 7 + scatter(i) * (bottom - GROUND_Y - 8);
        oval('rgba(50, 28, 10, 0.28)', i * every - travelled, y, 3 + scatter(i + 9) * 5, 1.4);
    }
}

// ---------------------------------------------------------------------------
// What is on the road
// ---------------------------------------------------------------------------

function drawPit({ x, w }) {
    const deep = 34;
    const dark = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + deep);
    dark.addColorStop(0, '#4a2f1c');
    dark.addColorStop(1, '#160c06');
    fillPath(dark, [[x, GROUND_Y - 1], [x + w, GROUND_Y - 1], [x + w - 4, GROUND_Y + deep * 0.6], [x + w * 0.7, GROUND_Y + deep], [x + w * 0.3, GROUND_Y + deep - 2], [x + 4, GROUND_Y + deep * 0.6]]);
    line('#fff0c8', 2, [[x - 7, GROUND_Y], [x, GROUND_Y], [x + 3, GROUND_Y + 8]]);
    line('#fff0c8', 2, [[x + w + 7, GROUND_Y], [x + w, GROUND_Y], [x + w - 3, GROUND_Y + 8]]);
}

function drawRock({ x, w, h, big, hits }) {
    const y = GROUND_Y;
    const edge = [[0, 0], [0.04, 0.5], [0.28, 0.86], [0.6, 1], [0.92, 0.66], [1, 0]].map(([a, b]) => [x + a * w, y - b * h]);
    fillPath(big ? '#6f6a70' : '#857c78', edge);
    fillPath(big ? '#918b92' : '#aba19a', [edge[1], edge[2], edge[3], [x + w * 0.5, y - h * 0.55]]);
    line(INK, 1.5, [...edge, edge[0]]);
    if (big && hits === 1) line(INK, 2, [[x + w * 0.55, y - h], [x + w * 0.42, y - h * 0.6], [x + w * 0.58, y - h * 0.35], [x + w * 0.45, y]]);
}

function drawShard({ stuff, x, y, size, age }) {
    ctx.globalAlpha = 1 - age / SHARD_LIFE;
    ctx.fillStyle = stuff === 'wood' ? '#8a5a30' : '#8f857f';
    ctx.fillRect(x - size / 2, y - size / 2, size, stuff === 'wood' ? size / 2 : size);
    ctx.globalAlpha = 1;
}

function drawStone({ x, y }) {
    oval(INK, x, y, STONE_R + 1.5);
    oval('#fff6df', x, y, STONE_R);
}

function drawBird({ x, y, phase, t }) {
    const cx = x + BIRD_W / 2;
    const cy = y + BIRD_H / 2;
    const beat = phase === 'dive' ? -9 : Math.sin(t * 16) * 9;
    ctx.save();
    ctx.translate(cx, cy);
    if (phase === 'off') ctx.scale(-1, 1); // away over the road
    for (const side of [-1, 1]) fillPath('#5c3a26', [[side * 2, -3], [side * 12, -5 - beat], [side * 21, -beat], [side * 11, 2 - beat / 2], [side * 2, 4]]);
    oval('#7a4c30', 0, 1, 9, 5);
    fillPath('#5c3a26', [[7, 0], [17, -3], [15, 1], [17, 5]]);
    oval('#e9d8b8', -8, -1, 4.5);
    fillPath('#f0b03c', [[-11, -2], [-17, 1], [-11, 2]]);
    oval('#1a0f08', -9, -2, 1);
    ctx.restore();
}

/** The ox and wagon. They stand inside the box that can be hit, but for the driver's head. */
function drawWagon() {
    if (wagon.invuln > 0 && state === 'playing' && Math.floor(wagon.invuln * 10) % 2 === 0) return;
    const y = wagon.y;
    const x = WAGON_X;
    const roll = travelled / 7;
    ctx.globalAlpha = 0.25;
    oval('#000', x + WAGON_W / 2, GROUND_Y + 3, WAGON_W / 2 - (GROUND_Y - y) / 8, 3);
    ctx.globalAlpha = 1;

    // The ox, in front.
    const stride = wagon.onGround ? Math.sin(roll) * 3 : 4;
    for (const [lx, by] of [[36, stride], [39, -stride], [46, -stride], [49, stride]]) line('#6e4426', 2.6, [[x + lx, y - 9], [x + lx + by, y - 1]]);
    oval('#96602f', x + 42.5, y - 13, 9.5, 6.5);
    oval('#96602f', x + 52, y - 17, 4.5, 4);
    oval('#d9b48a', x + 55, y - 15.5, 2, 2);
    line('#f4ead0', 1.8, [[x + 50, y - 20], [x + 52, y - 24.5]]);
    line('#6b4524', 2, [[x + 28, y - 11], [x + 46, y - 16]]);

    // The driver, and either corn or Jacob.
    if (level > 8) {
        fillPath('#7b3f58', [[x + 5, y - 17], [x + 7, y - 29], [x + 15, y - 29], [x + 17, y - 17]]);
        oval('#c98f64', x + 11, y - 32, 4);
        fillPath('#f6f1e6', [[x + 8, y - 31], [x + 15, y - 31], [x + 12, y - 22]]);
        line('#e8dcc0', 2.6, [[x + 7, y - 34], [x + 11, y - 37], [x + 15, y - 34]]);
    } else {
        for (const sx of [5, 13]) oval('#d9b878', x + sx, y - 20, 5.5, 6.5);
        line('#96713a', 1.4, [[x + 3, y - 26], [x + 7, y - 26]]);
        line('#96713a', 1.4, [[x + 11, y - 26], [x + 15, y - 26]]);
    }
    fillPath('#2f6f8f', [[x + 20, y - 17], [x + 21, y - 29], [x + 28, y - 29], [x + 30, y - 17]]);
    oval('#b97a4e', x + 25, y - 33, 4);
    line('#f2e6c8', 2.6, [[x + 21, y - 35], [x + 25, y - 37.5], [x + 29, y - 35]]);

    // The wagon itself.
    ctx.fillStyle = '#8f5a2c';
    ctx.fillRect(x, y - 18, 32, 8);
    ctx.fillStyle = '#b87a40';
    ctx.fillRect(x, y - 18, 32, 2.5);
    for (const wx of [8, 25]) {
        oval('#4e2f17', x + wx, y - 6.5, 6.5);
        oval('#b9834a', x + wx, y - 6.5, 4.6);
        for (let i = 0; i < 3; i++) {
            const a = roll + (i * Math.PI) / 3;
            line('#4e2f17', 1.4, [[x + wx - Math.cos(a) * 5, y - 6.5 - Math.sin(a) * 5], [x + wx + Math.cos(a) * 5, y - 6.5 + Math.sin(a) * 5]]);
        }
    }
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

function drawNote({ x, y, text, age }) {
    ctx.globalAlpha = Math.min(1, 2 * (1 - age / NOTE_LIFE));
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.85)';
    ctx.strokeText(text, x, y - age * 26);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(text, x, y - age * 26);
    ctx.globalAlpha = 1;
}

/** How far along the road the wagon is. */
function drawProgress() {
    if (state === 'idle') return;
    const [from, to, y] = [20, WIDTH - 26, HEIGHT - 9];
    const at = from + (to - from) * clamp(distance / roadLength, 0, 1);
    line('rgba(40, 20, 8, 0.6)', 5, [[from, y], [to, y]]);
    line('#ffe9a8', 3, [[from, y], [at, y]]);
    oval('#fff6df', at, y, 4.5);
    line('#fff6df', 1.5, [[to, y], [to, y - 13]]);
    fillPath('#d2572e', [[to, y - 13], [to + 10, y - 10], [to, y - 7]]);
}
