// Shepherd's Sling: the picture. It is drawn in the board's own units; fitBoard() in
// ui.js decides how many real pixels that comes to. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const GRASS_Y = 440;
const WOOD = '#8a5a30';
const DARK_WOOD = '#5c3a1c';
const STONE = '#9b9284';
const SKIN = '#e2ad7e';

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
    ctx.strokeStyle = 'rgba(16, 24, 30, 0.8)';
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

/** Always the same number from 0 to 1 for the same n, so that nothing jumps about. */
function scatter(n, salt) {
    const v = Math.sin(n * 127.1 + salt * 311.7 + level * 74.7) * 43758.5453;
    return v - Math.floor(v);
}

// ---------------------------------------------------------------------------
// The country
// ---------------------------------------------------------------------------

function drawSky({ sky, night }) {
    const paint = ctx.createLinearGradient(0, 0, 0, GRASS_Y);
    paint.addColorStop(0, sky[0]);
    paint.addColorStop(1, sky[1]);
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (night) {
        for (let i = 0; i < 60; i++) {
            ctx.globalAlpha = 0.35 + 0.65 * scatter(i, 3);
            oval(scatter(i, 1) * VIEW_W, scatter(i, 2) * 300, 1.2, 1.2, '#fff7dc');
        }
        ctx.globalAlpha = 1;
        oval(452, 74, 22, 22, '#f6efcf');
        oval(444, 68, 5, 5, '#e2d9b2');
        oval(459, 82, 4, 4, '#e2d9b2');
        return;
    }
    oval(452, 78, 42, 42, 'rgba(255, 244, 200, 0.25)');
    oval(452, 78, 26, 26, '#fff3c4');
    for (let i = 0; i < 4; i++) {
        const drift = (scatter(i, 5) * 760 + clock * (3 + i)) % 760 - 60;
        at(drift, 46 + scatter(i, 6) * 130, () => {
            for (const [x, y, r] of [[0, 0, 20], [22, 5, 15], [-22, 6, 14]]) oval(x, y, r * 1.3, r * 0.7, 'rgba(255, 255, 255, 0.45)');
        });
    }
}

function hills(base, height, wave, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let x = 0; x <= VIEW_W; x += 10) {
        ctx.lineTo(x, base - height * (Math.sin(x / wave + level * 1.7) + 0.5 * Math.sin(x / (wave * 0.43) + level)));
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.fill();
}

const crown = (colour, light, ...blobs) => {
    for (const [x, y, r] of blobs) oval(x, y, r, r * 0.82, colour);
    for (const [x, y, r] of blobs) oval(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.36, light);
};

// Each stands on 0, 0.
const TREES = {
    olive() {
        line(DARK_WOOD, 9, [0, 0], [-4, -22], [6, -40]);
        line(DARK_WOOD, 6, [-4, -22], [-16, -44]);
        crown('#6d8258', '#8ea274', [-20, -54, 20], [8, -60, 24], [30, -46, 15]);
    },
    oak() {
        box(-6, -46, 12, 46, DARK_WOOD);
        crown('#4b7440', '#6a9453', [-24, -58, 24], [22, -58, 24], [0, -78, 28]);
    },
    cypress() {
        box(-3, -14, 6, 14, DARK_WOOD);
        oval(0, -60, 15, 52, '#2f5540');
        oval(-4, -66, 6, 38, '#416e52');
    },
    palm() {
        line(WOOD, 8, [0, 0], [3, -34], [10, -72]);
        for (const a of [-2.9, -2.3, -1.6, -0.9, -0.3]) {
            line('#4d7f3e', 7, [10, -72], [10 + Math.cos(a) * 20, -78 + Math.sin(a) * 12], [10 + Math.cos(a) * 36, -64 + Math.sin(a) * 14]);
        }
    },
    rock() {
        shape('#6f675e', [-40, 0], [-32, -36], [-8, -58], [20, -44], [38, 0]);
        shape('#8a8176', [-32, -36], [-8, -58], [2, -30], [-18, -14]);
        oval(8, -4, 13, 17, '#231f1f'); // a cave
    },
};

/** One sheep of the flock, looking over the wall or grazing. */
function sheep(x, y) {
    for (const [dx, dy] of [[-6, 0], [0, -3], [6, 0], [0, 3]]) oval(x + dx, y + dy, 6, 5, '#f7f3e8');
    oval(x - 11, y - 1, 4, 5, '#4a3f3a');
}

/** The mast and rope, and the stone fold under them. */
function drawFold() {
    box(BASKET_X - 38, 34, 80, 8, WOOD);
    line(DARK_WOOD, 5, [BASKET_X + 34, 38], [BASKET_X + 34, GRASS_Y]);
    oval(BASKET_X, 42, 7, 7, DARK_WOOD);
    line('#d8bd7c', 2.5, [BASKET_X, 44], [BASKET_X, GRASS_Y]);

    const left = FOLD_X - 12;
    for (const [i, x] of [left + 14, left + 38, left + 62].entries()) sheep(x, 397 + Math.sin(clock * 2 + i * 2) * 1.5);
    box(left, 402, VIEW_W - left, 56, STONE);
    for (let row = 0; row < 4; row++) {
        for (let x = left + (row % 2) * 10 - 10; x < VIEW_W; x += 22) {
            const from = Math.max(left, x);
            box(from + 1, 403 + row * 14, x + 20 - from, 12, scatter(x, row) < 0.5 ? '#b3aa9a' : '#a59b8b');
        }
    }
}

function drawCountry() {
    const { look } = fold();
    drawSky(look);
    ctx.globalAlpha = 0.55;
    hills(396, 26, 88, look.hill);
    ctx.globalAlpha = 1;
    hills(424, 14, 61, look.hill);
    box(0, GRASS_Y - 8, VIEW_W, VIEW_H - GRASS_Y + 8, look.ground);
    for (let i = 0; i < 40; i++) {
        const x = scatter(i, 7) * VIEW_W;
        const y = GRASS_Y + scatter(i, 8) * 36;
        line('rgba(255, 255, 230, 0.16)', 1.5, [x - 2, y - 5], [x, y], [x + 3, y - 4]);
    }
    for (const [x, size] of [[44, 1.15], [196, 0.7], [388, 0.8]]) {
        at(x + scatter(x, 9) * 30, GRASS_Y + 4, () => { ctx.scale(size, size); TREES[look.tree](); });
    }
    sheep(300 + scatter(1, 10) * 30, GRASS_Y + 14);
    sheep(462 + scatter(2, 10) * 20, GRASS_Y + 10);
    drawFold();
}

// ---------------------------------------------------------------------------
// Beasts, drawn facing right, the way they drift, with 0, 0 between the feet
// ---------------------------------------------------------------------------

const eye = (x, y) => oval(x, y, 1.6, 1.8, '#1d1a1a');

/** Legs that hang, or run once the beast is on the grass. */
function legs(colour, xs, run) {
    xs.forEach((x, i) => {
        const swing = run ? Math.sin(run * 22 + i * 2.4) * 5 : 0;
        line(colour, 4, [x, -7], [x + swing, -1]);
    });
}

const BEASTS = {
    wolf(run) {
        line('#5d6878', 6, [-13, -12], [-21, -17]);
        legs('#5d6878', [-9, -4, 5, 10], run);
        oval(0, -11, 14, 7.5, '#76838f');
        oval(2, -8, 9, 4, '#a3adb5');
        shape('#5d6878', [8, -21], [10, -29], [14, -22]);
        oval(14, -18, 7, 6.5, '#76838f');
        shape('#a3adb5', [17, -20], [26, -15], [17, -13]);
        oval(25, -15.5, 1.8, 1.6, '#1d1a1a');
        eye(16, -19);
    },
    bear(run) {
        legs('#4f3423', [-12, -5, 6, 13], run);
        oval(-1, -14, 18, 11, '#6b4830');
        oval(12, -28, 3.5, 3.5, '#4f3423');
        oval(20, -28, 3, 3, '#4f3423');
        oval(16, -21, 9, 8, '#7a5438');
        oval(23, -18, 5, 4, '#b58b64');
        oval(27, -19, 1.8, 1.6, '#1d1a1a');
        eye(18, -23);
    },
    lion(run) {
        line('#c38a3c', 3, [-13, -12], [-22, -20], [-24, -14]);
        oval(-24, -13, 3, 3, '#7c4a1c');
        legs('#c38a3c', [-10, -4, 5, 10], run);
        oval(-1, -12, 14, 7.5, '#dba650');
        oval(11, -19, 12, 12, '#8d5520');
        oval(14, -18, 7.5, 7, '#e3b362');
        oval(19, -15, 4, 3.2, '#f3d9a4');
        oval(22, -16, 1.6, 1.4, '#1d1a1a');
        eye(15.5, -19.5);
    },
};
const CLOTH = { wolf: ['#c8503f', '#e27c5e'], bear: ['#3f6ea8', '#6d99c9'], lion: ['#8a4c93', '#b57dbb'] };

function balloon(x, y, size, [colour, light]) {
    at(x, y, () => {
        ctx.scale(size, size);
        shape(colour, [-3, 20], [0, 15], [3, 20]);
        oval(0, 0, 15, 17, colour);
        ctx.strokeStyle = light;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 17, 0, 0, Math.PI * 2);
        ctx.stroke();
        oval(-5, -7, 3.5, 5, 'rgba(255, 255, 255, 0.45)');
    });
}

function drawBeast({ kind, x, y, h, balloons }) {
    const top = y - h / 2;
    const pair = KINDS[kind].balloons > 1;
    const tied = pair ? [-10, 10].slice(0, balloons) : [0];
    for (const dx of tied) line('#efe6d2', 1.2, [x + dx, top + 28], [x, y + h / 2 - 16]);
    for (const dx of tied) balloon(x + dx, top + 15, pair ? 0.8 : 0.95, CLOTH[kind]);
    at(x, y + h / 2, () => {
        ctx.scale(0.9, 0.9);
        BEASTS[kind](0);
    });
}

/** Down to the grass, then off to the left. */
function drawHome({ beast, x, y, age }) {
    const down = Math.max(0, (GRASS_Y + 8 - y) / 300);
    const run = Math.max(0, age - down);
    at(x - run * 210, Math.min(GRASS_Y + 8, y + age * 300), () => {
        ctx.scale(run ? -0.9 : 0.9, 0.9);
        BEASTS[beast](run);
    });
}

// ---------------------------------------------------------------------------
// David, and what flies
// ---------------------------------------------------------------------------

function drawDavid() {
    const lost = hurtFor > 0;
    at(BASKET_X, basket.y, () => {
        if (lost) ctx.rotate(Math.sin(hurtFor * 16) * 0.1);
        line('#d8bd7c', 2, [-19, 0], [0, -24], [19, 0]);
        // The arm that whirls the sling, quick just after a stone has gone.
        const spin = clock * 9;
        const hand = [-17, -13];
        line('#c9b48a', 5, [-7, -4], hand);
        line('#5c3a1c', 1.5, hand, [hand[0] + Math.cos(spin) * 11, hand[1] + Math.sin(spin) * 11]);
        if (stones.length < MAX_STONES && !lost) oval(hand[0] + Math.cos(spin) * 11, hand[1] + Math.sin(spin) * 11, 3, 3, '#d8d2c4');
        box(-9, -8, 18, 14, '#efe3c6'); // tunic
        box(-9, -8, 5, 14, '#b2553f');
        oval(0, -17, 10, 10, '#6b3f1e');
        oval(-2, -14, 8, 8, SKIN);
        oval(-5.5, -15, 1.3, 1.6, '#2b1d1a');
        oval(0, -15, 1.3, 1.6, '#2b1d1a');
        line('#d9b65a', 2, [-9, -20], [8, -20]);
        shape('#b98546', [-22, 2], [22, 2], [18, 24], [-18, 24]);
        for (const y of [8, 14, 20]) line('#8a5a2b', 1.5, [-20 + (y - 2) / 6, y], [20 - (y - 2) / 6, y]);
        box(-23, -1, 46, 5, '#d29b57');
    });
}

function drawBoulder({ x, y, falling }) {
    if (falling) {
        for (const dx of [-24, 0, 24]) line('rgba(255, 255, 255, 0.4)', 2, [x + dx, y - 22], [x + dx, y - 44]);
    } else {
        for (const dx of [-14, 14]) line('#efe6d2', 1.2, [x + dx, y - 6], [x + dx * 0.6, y - 26]);
        balloon(x - 9, y - 36, 0.8, ['#7d8a4a', '#a9b56e']);
        balloon(x + 9, y - 36, 0.8, ['#7d8a4a', '#a9b56e']);
    }
    shape('#7b7266', [x - 26, y + 4], [x - 18, y - 12], [x + 4, y - 15], [x + 23, y - 7], [x + 26, y + 6], [x + 12, y + 14], [x - 16, y + 14]);
    shape('#9d9385', [x - 18, y - 12], [x + 4, y - 15], [x + 12, y - 4], [x - 12, y]);
}

function drawRock({ x, y }) {
    oval(x, y, ROCK_R + 1.5, ROCK_R + 1.5, 'rgba(255, 246, 220, 0.85)'); // so it shows on any sky
    oval(x, y, ROCK_R, ROCK_R, '#6a5a50');
    oval(x - 2, y - 2, 2.5, 2.5, '#94847a');
}

function drawStone({ x, y }) {
    line('rgba(255, 255, 255, 0.35)', 4, [x, y], [x + STONE_W, y]);
    oval(x - 6, y, 6, 5, '#4e4a45');
    oval(x - 6, y, 4.8, 3.8, '#ece6d8');
}

function drawEffect(e) {
    const t = e.age / e.life;
    if (e.kind === 'home') {
        drawHome(e);
        return;
    }
    ctx.globalAlpha = 1 - t * t;
    if (e.kind === 'text') {
        label(e.text, clamp(e.x, 30, VIEW_W - 30), e.y - 10 - t * 30, 20, '#ffe7a8');
    } else {
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = 10 + t * 20;
            line('#fff3d0', 3, [e.x + Math.cos(a) * r, e.y + Math.sin(a) * r], [e.x + Math.cos(a) * (r + 6), e.y + Math.sin(a) * (r + 6)]);
        }
    }
    ctx.globalAlpha = 1;
}

/** Something in the sky behind the menu. */
const ON_THE_MENU = [['wolf', 90, 130], ['bear', 210, 300], ['lion', 330, 110]];

function draw() {
    const scale = canvas.width / VIEW_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    drawCountry();
    if (state === 'idle') {
        for (const [kind, x, y] of ON_THE_MENU) drawBeast({ kind, x, y, h: KINDS[kind].h, balloons: KINDS[kind].balloons });
    }
    if (boulder) drawBoulder(boulder);
    beasts.forEach(drawBeast);
    rocks.forEach(drawRock);
    stones.forEach(drawStone);
    drawDavid();
    effects.forEach(drawEffect);
    if (hurtFor > 0) label(hurtBy === 'rock' ? 'A rock hit the basket!' : 'A beast reached the fold!', VIEW_W / 2, VIEW_H / 2, 28, '#ffd3a0');
}
