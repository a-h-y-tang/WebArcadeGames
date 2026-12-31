// A Hair's Breadth: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The view is always the whole width of the field. A tall window sees more sky above
// it and more grass below, up to MAX_VIEW_H; nothing that matters happens there.
const VIEW_H = 530;
const MAX_VIEW_H = 900;
let viewH = VIEW_H; // set by fitBoard() in ui.js

/** How much sky is showing above the field. */
const skyAbove = () => (viewH - VIEW_H) * 0.6;

const LIGHTS = {
    dawn: { sky: ['#40598f', '#e8b7a0'], sun: [110, 380, '#ffe9c0'], hills: ['#75779c', '#5b6f74'], grass: ['#5c7a4a', '#34492c'] },
    day: { sky: ['#2a6ca8', '#a9d3e6'], sun: [580, 80, '#fff6cf'], hills: ['#7a9fb0', '#5b8566'], grass: ['#5f8f45', '#35562a'] },
    noon: { sky: ['#1d62a6', '#95c8e4'], sun: [350, 50, '#fffbe0'], hills: ['#a69a80', '#8d8a58'], grass: ['#8d9148', '#52592c'] },
    gold: { sky: ['#3f6a98', '#f6cd8a'], sun: [560, 330, '#fff0b0'], hills: ['#8b7f90', '#7d7a48'], grass: ['#7f7c3c', '#484a26'] },
    dusk: { sky: ['#3a3a70', '#e08c6c'], sun: [150, 390, '#ffd08a'], hills: ['#5e527a', '#4b4c5a'], grass: ['#4a5640', '#283224'] },
    storm: { sky: ['#4d6176', '#b2c0c6'], sun: null, hills: ['#6f8089', '#54705c'], grass: ['#557048', '#30442b'] },
};
const GLAZE = { // light, body, dark
    plate: ['#e8925c', '#c8643a', '#7f3518'],
    cup: ['#fff3da', '#ecd3a4', '#94713f'],
    jar: ['#c4764c', '#97492a', '#552210'],
};

function draw() {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, skyAbove() * scale);
    const light = LIGHTS[range().light];
    drawSky(light);
    sparrows.forEach(drawSparrow);
    notes.forEach(drawNote); // behind the clay, which has to be seen
    clays.forEach(drawClay);
    shards.forEach(drawShard);
    drawGrass(light);
    drawSlinger();
    stones.forEach(drawStone);
    if (state === 'playing' && aimShown) drawAim();
    drawBanner();
}

function disc(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

const CLOUDS = [[90, 90, 1], [400, 140, 0.8], [640, 60, 1.2], [230, 30, 1.3], [540, 210, 1.1]]; // x, y, size

function drawSky(light) {
    const top = -skyAbove();
    const sky = ctx.createLinearGradient(0, top, 0, HEIGHT);
    sky.addColorStop(0, light.sky[0]);
    sky.addColorStop(1, light.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, top, WIDTH, HEIGHT - top);

    if (light.sun) {
        const [x, y, colour] = light.sun;
        ctx.fillStyle = colour;
        for (const [r, alpha] of [[64, 0.12], [42, 0.2], [24, 1]]) {
            ctx.globalAlpha = alpha;
            disc(x, y, r);
        }
        ctx.globalAlpha = 1;
    }

    // Clouds go with the wind, or amble if there is none.
    const drift = clock * (wind || 3);
    const wrap = WIDTH + 160;
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    for (const [x, y, s] of light.sun ? CLOUDS.slice(0, 3) : CLOUDS) {
        const at = ((((x + drift * s) % wrap) + wrap) % wrap) - 80;
        ctx.beginPath();
        for (const [dx, dy, rx, ry] of [[0, 0, 46, 10], [-14, -7, 18, 11], [12, -9, 22, 13]]) {
            ctx.moveTo(at + (dx + rx) * s, y + dy * s);
            ctx.ellipse(at + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        }
        ctx.fill();
    }
    drawHills(light.hills[0], 440, 60, 0.009, level * 1.7);
    drawHills(light.hills[1], 474, 32, 0.015, level * 2.9);
}

function drawHills(colour, y, height, wave, shift) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let x = 0; x <= WIDTH; x += 14) {
        ctx.lineTo(x, y - height * (0.5 + 0.35 * Math.sin(x * wave + shift) + 0.15 * Math.sin(x * wave * 2.7 + shift)));
    }
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.fill();
}

const GRASS_Y = HEIGHT - 12;

/** The near edge of the field. Clay goes up from behind it and is lost behind it. */
function drawGrass(light) {
    const bottom = viewH - skyAbove();
    const ground = ctx.createLinearGradient(0, GRASS_Y, 0, bottom);
    ground.addColorStop(0, light.grass[0]);
    ground.addColorStop(1, light.grass[1]);
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.moveTo(0, bottom);
    ctx.lineTo(0, GRASS_Y);
    for (let x = 0; x < WIDTH; x += 10) { // blades, never the same twice running
        ctx.lineTo(x + 4 + (x % 3), GRASS_Y - 4 - ((x * 7) % 6));
        ctx.lineTo(x + 10, GRASS_Y);
    }
    ctx.lineTo(WIDTH, bottom);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let y = GRASS_Y + 24, row = 0; y < bottom - 8; y += 22, row++) {
        for (let x = 12 + ((row * 37) % 50); x < WIDTH; x += 62) {
            ctx.moveTo(x, y);
            ctx.lineTo(x + 3, y - 8);
            ctx.moveTo(x + 5, y);
            ctx.lineTo(x + 10, y - 7);
        }
    }
    ctx.stroke();

    // A stone wall in each corner, with the potter's heap behind it.
    for (const side of [0, 1]) {
        for (const [i, [x, y, w]] of [[0, 14, 28], [30, 14, 24], [56, 14, 26], [0, 0, 22], [24, 0, 30], [56, 0, 22], [4, -13, 26], [32, -13, 22]].entries()) {
            ctx.fillStyle = i % 2 ? '#a89a84' : '#948670';
            ctx.beginPath();
            ctx.roundRect(side ? WIDTH - x - w - 2 : x + 2, GRASS_Y + y, w, 13, 4);
            ctx.fill();
        }
    }
}

const SLINGER_X = WIDTH / 2;
const HAND_Y = HEIGHT - 42;

/** The slinger, seen from behind, with an arm towards the aim. */
function drawSlinger() {
    const last = stones[stones.length - 1];
    const to = last || aim;
    const a = Math.atan2(to.y - HAND_Y, to.x - SLINGER_X);
    ctx.save();
    ctx.translate(SLINGER_X, HEIGHT - 6);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 22, 20, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-5, 6);
    ctx.lineTo(-6, 21);
    ctx.moveTo(5, 6);
    ctx.lineTo(6, 21);
    ctx.stroke();
    ctx.fillStyle = '#d9c9a3'; // tunic
    ctx.beginPath();
    ctx.moveTo(-8, -30);
    ctx.lineTo(8, -30);
    ctx.lineTo(12, 11);
    ctx.lineTo(-12, 11);
    ctx.fill();
    ctx.fillStyle = '#7b3b2a'; // girdle
    ctx.fillRect(-10, -11, 20, 5);
    ctx.fillStyle = '#4a2d1c'; // hair
    disc(0, -38, 8);
    ctx.fillStyle = '#7b3b2a';
    ctx.fillRect(-8, -42, 16, 3);

    // The arm and the sling: whirling, or let go for as long as the stone shows.
    ctx.strokeStyle = '#8a5a3a';
    ctx.lineWidth = 5;
    const hand = [Math.cos(a) * 20, -30 + Math.sin(a) * 20];
    ctx.beginPath();
    ctx.moveTo(0, -27);
    ctx.lineTo(...hand);
    ctx.stroke();
    const swing = last ? a : clock * 9;
    ctx.strokeStyle = '#3b2415';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(...hand);
    ctx.lineTo(hand[0] + Math.cos(swing) * 17, hand[1] + Math.sin(swing) * (last ? 17 : 7));
    ctx.stroke();
    ctx.restore();
}

// ---------------------------------------------------------------------------
// In the air
// ---------------------------------------------------------------------------

function drawClay({ kind, x, y, turn, hits }) {
    const { r } = CLAYS[kind];
    const [pale, body, dark] = GLAZE[kind];
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.fillStyle = body;
    if (kind === 'plate') {
        disc(0, 0, r);
        ctx.stroke();
        ctx.strokeStyle = pale;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.rotate(turn);
        ctx.fillStyle = pale;
        for (let i = 0; i < 4; i++) {
            ctx.rotate(Math.PI / 2);
            disc(r * 0.3, 0, 2);
        }
    } else if (kind === 'cup') {
        ctx.rotate(turn);
        ctx.beginPath();
        ctx.arc(r * 0.75, 0, r * 0.45, 0, Math.PI * 2); // handle
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, -r * 0.8);
        ctx.quadraticCurveTo(-r * 0.8, r, 0, r);
        ctx.quadraticCurveTo(r * 0.8, r, r * 0.85, -r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.8, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
    } else {
        ctx.rotate(turn * 0.4);
        ctx.beginPath();
        ctx.ellipse(0, r * 0.15, r * 0.82, r * 0.85, 0, 0, Math.PI * 2);
        ctx.rect(-r * 0.35, -r, r * 0.7, r * 0.4); // neck
        ctx.stroke();
        ctx.fill();
        ctx.fillRect(-r * 0.5, -r - 2, r, 5); // lip
        ctx.strokeStyle = pale;
        ctx.beginPath();
        ctx.moveTo(-r * 0.76, 0);
        ctx.quadraticCurveTo(0, r * 0.3, r * 0.76, 0);
        ctx.stroke();
        if (hits < CLAYS.jar.hits) { // cracked
            ctx.strokeStyle = '#1c0a04';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-r * 0.2, -r * 0.6);
            ctx.lineTo(r * 0.15, -r * 0.1);
            ctx.lineTo(-r * 0.2, r * 0.3);
            ctx.lineTo(r * 0.15, r * 0.9);
            ctx.stroke();
        }
    }
    ctx.restore();
}

function drawShard({ kind, x, y, size, turn, age }) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / SHARD_LIFE);
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.fillStyle = GLAZE[kind][Math.floor(size) % 2];
    ctx.beginPath();
    ctx.moveTo(-size, size * 0.6);
    ctx.lineTo(size, size * 0.4);
    ctx.lineTo(0, -size);
    ctx.fill();
    ctx.restore();
}

function drawSparrow({ x, y, vx, flap }) {
    const beat = Math.sin(flap * 16);
    ctx.save();
    ctx.translate(x, y + Math.sin(flap * 3) * 4);
    ctx.scale(Math.sign(vx), 1);
    ctx.fillStyle = '#6b4a30';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 7, -0.1, 0, Math.PI * 2);
    ctx.moveTo(-9, -2);
    ctx.lineTo(-20, -5);
    ctx.lineTo(-19, 3);
    ctx.fill();
    ctx.fillStyle = '#efe2cb';
    ctx.beginPath();
    ctx.ellipse(2, 3, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a30';
    disc(10, -4, 5.5);
    ctx.fillStyle = '#2b1b10';
    ctx.beginPath();
    ctx.moveTo(15, -5);
    ctx.lineTo(20, -3);
    ctx.lineTo(15, -2);
    ctx.fill();
    disc(12, -5, 1.2);
    ctx.fillStyle = '#8d6745'; // wing
    ctx.beginPath();
    ctx.moveTo(5, -2);
    ctx.quadraticCurveTo(-2, -20 * beat, -13, -15 * beat);
    ctx.quadraticCurveTo(-9, -2, -5, 1);
    ctx.fill();
    ctx.restore();
}

/** The stone's path, fading, and a ring where it went. */
function drawStone({ x, y, hit, age }) {
    const t = age / STONE_LIFE;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SLINGER_X + (x - SLINGER_X) * t, HAND_Y + (y - HAND_Y) * t);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = hit ? '#ffe08a' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 5 + t * (hit ? 26 : 12), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function drawAim() {
    const { x, y } = aim;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(x + dx * 8, y + dy * 8);
        ctx.lineTo(x + dx * 20, y + dy * 20);
    }
    for (const [colour, width] of [['rgba(20,12,6,0.75)', 5], ['#fff4c8', 2]]) { // seen on any sky
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    ctx.fillStyle = '#fff4c8';
    disc(x, y, 1.6);
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

function write(text, x, y, size, colour) {
    // Bigger where the board is small, so it can be read on a phone.
    const { clientWidth } = canvas;
    const px = Math.max(size, (size * 0.75 * WIDTH) / (clientWidth || WIDTH));
    ctx.font = `600 ${px}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = px / 5;
    ctx.strokeStyle = 'rgba(20,12,6,0.8)';
    const half = ctx.measureText(text).width / 2 + 6;
    const at = half * 2 > WIDTH ? WIDTH / 2 : clamp(x, half, WIDTH - half);
    ctx.strokeText(text, at, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, at, y);
}

function drawNote({ x, y, text, good, age }) {
    ctx.globalAlpha = clamp((1 - age / NOTE_LIFE) * 2, 0, 1);
    write(text, x, Math.max(24, y) - age * 30, 17, good ? '#ffe08a' : '#ffffff');
    ctx.globalAlpha = 1;
}

const BANNER_TIME = 2.6;

/** The range's name and what is new in it, as it begins. */
function drawBanner() {
    if (state !== 'playing' || clock > BANNER_TIME) return;
    ctx.globalAlpha = clamp((BANNER_TIME - clock) * 2, 0, 1);
    write(`${level}. ${range().name}`, WIDTH / 2, 150, 30, '#ffe08a');
    write(range().note, WIDTH / 2, 192, 17, '#ffffff');
    ctx.globalAlpha = 1;
}
