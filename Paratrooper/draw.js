// Good Ground: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The view is always the whole width of the field. A tall window sees more of the
// wheat in front, down to MAX_VIEW_H; nothing that matters happens there.
const VIEW_H = 480;
const MAX_VIEW_H = 640;
let viewH = VIEW_H; // set by fitBoard() in ui.js

const LIGHTS = {
    dawn: { sky: ['#4f6fa8', '#f0b8a0'], sun: [90, 300, '#ffe9c0'], hills: ['#7d7fa6', '#5f7a72'] },
    day: { sky: ['#2f78b8', '#b4dcee'], sun: [500, 70, '#fff6cf'], hills: ['#7fa5b5', '#5f8f66'] },
    noon: { sky: ['#1f6cb4', '#9fd2ee'], sun: [330, 45, '#fffbe0'], hills: ['#8aa9a8', '#7c9a58'] },
    gold: { sky: ['#4676a8', '#ffd58a'], sun: [470, 250, '#fff0b0'], hills: ['#93889a', '#8a8a4c'] },
    dusk: { sky: ['#4a4a86', '#f39a72'], sun: [120, 320, '#ffd08a'], hills: ['#6a5c84', '#5a6358'] },
    storm: { sky: ['#5a6f86', '#c3cfd2'], sun: null, hills: ['#7b8b93', '#5f7a63'] },
};

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c) => `rgb(${c.join(',')})`;

function draw() {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    drawGround();
    drawTower();
    thistles.forEach(drawThistle);
    drawAim();
    birds.forEach(drawBird);
    leaving.forEach(drawBird);
    drawStones();
    drawPuffs();
    drawFrontWheat();
    drawBanner();
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

function drawSky() {
    const light = LIGHTS[field().light];
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, light.sky[0]);
    sky.addColorStop(1, light.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GROUND_Y);

    if (light.sun) {
        const [x, y, colour] = light.sun;
        ctx.fillStyle = colour;
        for (const [r, alpha] of [[60, 0.12], [40, 0.2], [22, 1]]) {
            ctx.globalAlpha = alpha;
            disc(x, y, r);
        }
        ctx.globalAlpha = 1;
    }

    // Clouds go with the wind, or amble if there is none.
    const drift = clock * (wind || 3);
    ctx.fillStyle = light.sun ? 'rgba(255,255,255,0.45)' : 'rgba(240,244,246,0.55)';
    for (const [x, y, s] of light.sun ? CLOUDS.slice(0, 3) : CLOUDS) {
        const at = ((((x + drift * s) % 760) + 760) % 760) - 80;
        ctx.beginPath();
        for (const [dx, dy, rx, ry] of [[0, 0, 44, 10], [-14, -7, 18, 11], [12, -9, 22, 13]]) {
            ctx.moveTo(at + (dx + rx) * s, y + dy * s);
            ctx.ellipse(at + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
        }
        ctx.fill();
    }

    drawHills(light.hills[0], 350, 34, 0.011, level * 1.7);
    drawHills(light.hills[1], 388, 20, 0.017, level * 2.9);
}

const CLOUDS = [[90, 70, 1], [360, 110, 0.8], [600, 50, 1.2], [230, 40, 1.3], [480, 150, 1.1]]; // x, y, size

function drawHills(colour, y, height, wave, shift) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W; x += 12) {
        ctx.lineTo(x, y - height * (0.5 + 0.35 * Math.sin(x * wave + shift) + 0.15 * Math.sin(x * wave * 2.7 + shift)));
    }
    ctx.lineTo(W, GROUND_Y);
    ctx.fill();
}

// Two rows behind the action and, in front of it, as many as the window has room for.
const wheatAge = () => 1 - (flock.length + birds.length) / (flockSize || 1);
const GREEN = [106, 148, 66];
const GOLD = [226, 178, 74];

function drawGround() {
    ctx.fillStyle = '#7a5836';
    ctx.fillRect(0, GROUND_Y, W, viewH - GROUND_Y);
    drawWheatRow(ctx, GROUND_Y - 1, 16, 6, 0.72, clock);
    ctx.fillStyle = '#8d6a42'; // the path the thistles come by
    ctx.fillRect(0, GROUND_Y - 2, W, 12);

    // The four places on each side where thistles can root.
    for (const side of [-1, 1]) {
        for (let i = 0; i < ROOT_LIMIT; i++) {
            ctx.fillStyle = i === ROOT_LIMIT - 1 ? '#a34a32' : '#5d4226';
            ctx.beginPath();
            ctx.ellipse(TOWER_X + side * (TOWER_HALF_W + ROOT_GAP + i * ROOT_STEP), GROUND_Y + 2, 6, 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// The wheat in front is hundreds of stalks, too many to draw sixty times a second on
// a phone. They are painted once here, again when they have grown, and swayed whole.
const wheat = document.createElement('canvas');
const wheatCtx = wheat.getContext('2d');
const WHEAT_TOP = GROUND_Y + 8;
const WHEAT_EDGE = 6; // spare on each side, for the swaying
let wheatKey = '';

function paintFrontWheat(scale) {
    const key = [scale, viewH, wind, level, wheatAge()].join();
    if (key === wheatKey) return;
    wheatKey = key;
    wheat.width = Math.ceil((W + WHEAT_EDGE * 2) * scale);
    wheat.height = Math.ceil((viewH - WHEAT_TOP) * scale);
    wheatCtx.setTransform(scale, 0, 0, scale, WHEAT_EDGE * scale, -WHEAT_TOP * scale);
    let shade = 0.82;
    for (let y = GROUND_Y + 34; y < viewH + 30; y += 13) {
        drawWheatRow(wheatCtx, y, 22, 6, shade, 0);
        shade = Math.min(1.06, shade + 0.05);
    }
}

function drawFrontWheat() {
    const scale = canvas.width / W;
    paintFrontWheat(scale);
    const sway = Math.sin(clock * 1.6) * 2;
    ctx.drawImage(wheat, sway - WHEAT_EDGE, WHEAT_TOP, wheat.width / scale, wheat.height / scale);
}

/** One row of wheat with its feet at y, on the canvas given. It grows, and turns gold, as the field is kept. */
function drawWheatRow(to, y, tall, gap, shade, time) {
    const age = wheatAge();
    const h = tall * (0.55 + 0.45 * age);
    const colour = mix(GREEN, GOLD, age).map((v) => Math.min(255, Math.round(v * shade)));
    const lean = wind * 0.12;
    const ears = [];
    to.lineCap = 'round';
    to.beginPath();
    for (let i = 0; i * gap < W + gap * 2; i++) {
        // No two stalks quite alike, but each the same from frame to frame.
        const odd = Math.sin(i * 12.9 + y * 7.3);
        const x = i * gap - gap + odd * 2.5;
        const top = y - h * (1 + 0.16 * Math.sin(i * 5.1 + y));
        const sway = lean + odd * 1.5 + Math.sin(time * 1.6 + x * 0.05 + y) * 1.6;
        to.moveTo(x, y);
        to.quadraticCurveTo(x, y - h * 0.6, x + sway, top);
        ears.push([x + sway, top, sway]);
    }
    to.strokeStyle = rgb(colour);
    to.lineWidth = 1.6;
    to.stroke();
    to.beginPath();
    for (const [x, top, sway] of ears) {
        to.moveTo(x, top + 3);
        to.lineTo(x + sway * 0.4, top - 4);
    }
    to.strokeStyle = rgb(colour.map((v) => Math.min(255, v + 26)));
    to.lineWidth = 3.4;
    to.stroke();
    to.lineCap = 'butt';
}

function drawTower() {
    const w = TOWER_HALF_W;
    const top = TOWER_TOP + 10;
    // A field tower of rough stone, a little wider at the foot.
    ctx.fillStyle = '#b39a76';
    ctx.beginPath();
    ctx.moveTo(TOWER_X - w + 3, top);
    ctx.lineTo(TOWER_X + w - 3, top);
    ctx.lineTo(TOWER_X + w + 2, GROUND_Y + 4);
    ctx.lineTo(TOWER_X - w - 2, GROUND_Y + 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,48,28,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let row = 0, y = top + 9; y < GROUND_Y; row++, y += 10) {
        ctx.moveTo(TOWER_X - w + 1, y);
        ctx.lineTo(TOWER_X + w - 1, y);
        for (const x of row % 2 ? [-9, 5] : [-3, 11]) {
            ctx.moveTo(TOWER_X + x, y);
            ctx.lineTo(TOWER_X + x, y + 10);
        }
    }
    ctx.stroke();
    ctx.fillStyle = '#4a3320';
    ctx.beginPath();
    ctx.arc(TOWER_X, GROUND_Y - 14, 7, Math.PI, 0);
    ctx.rect(TOWER_X - 7, GROUND_Y - 14, 14, 18);
    ctx.fill();

    // One short of choking: that side of the tower glows red.
    ctx.fillStyle = `rgba(214,60,40,${0.45 + 0.3 * Math.sin(clock * 7)})`;
    for (const side of ['left', 'right']) {
        if (countRooted(side) < ROOT_LIMIT - 1) continue;
        ctx.fillRect(side === 'left' ? TOWER_X - w - 6 : TOWER_X + w + 1, top, 5, GROUND_Y - top);
    }

    drawWatchman();

    ctx.fillStyle = '#8f7450'; // the parapet, in front of him
    ctx.fillRect(TOWER_X - w - 3, TOWER_TOP + 4, (w + 3) * 2, 8);
    for (const x of [-21, -4, 13]) ctx.fillRect(TOWER_X + x, TOWER_TOP - 1, 8, 6);
}

function drawWatchman() {
    const handX = TOWER_X + Math.sin(sling.angle) * 13;
    const handY = PIVOT_Y - Math.cos(sling.angle) * 13;
    ctx.fillStyle = '#3f6ea0'; // robe
    ctx.beginPath();
    ctx.moveTo(TOWER_X - 5, PIVOT_Y - 3);
    ctx.lineTo(TOWER_X + 5, PIVOT_Y - 3);
    ctx.lineTo(TOWER_X + 8, TOWER_TOP + 6);
    ctx.lineTo(TOWER_X - 8, TOWER_TOP + 6);
    ctx.fill();
    ctx.fillStyle = '#c48a5e';
    disc(TOWER_X, PIVOT_Y - 8, 5.5);
    ctx.fillStyle = '#f1e6cf'; // head cloth
    ctx.beginPath();
    ctx.arc(TOWER_X, PIVOT_Y - 9.5, 6.3, Math.PI, 0);
    ctx.fill();

    ctx.lineCap = 'round';
    line(TOWER_X, PIVOT_Y, handX, handY, '#c48a5e', 4);
    const tipX = TOWER_X + Math.sin(sling.angle) * SLING_LEN;
    const tipY = PIVOT_Y - Math.cos(sling.angle) * SLING_LEN;
    line(handX, handY, tipX, tipY, '#4a2f1a', 2);
    ctx.lineCap = 'butt';
    if (sling.wait <= THROW_WAIT * 0.5) {
        ctx.fillStyle = '#ece6da';
        disc(tipX, tipY, STONE_R - 0.5);
    }
}

/** A few dots where the next stone will go. */
function drawAim() {
    if (state !== 'playing' && state !== 'paused') return;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 1; i <= 5; i++) {
        const d = SLING_LEN + i * 15;
        disc(TOWER_X + Math.sin(sling.angle) * d, PIVOT_Y - Math.cos(sling.angle) * d, 1.9 - i * 0.2);
    }
}

// ---------------------------------------------------------------------------
// Things that move
// ---------------------------------------------------------------------------

function disc(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

function line(x1, y1, x2, y2, colour, width) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

const PLUMAGE = {
    crow: { body: '#26222e', wing: '#3b3547', beak: '#1a1720', size: 1, beat: 9 },
    swift: { body: '#5a3b28', wing: '#7a5238', beak: '#2c1c12', size: 0.8, beat: 15 },
    raven: { body: '#14121f', wing: '#2f2a58', beak: '#0c0b12', size: 1.42, beat: 6 },
    dove: { body: '#ffffff', wing: '#dfe6f2', beak: '#e39a5a', size: 0.95, beat: 10 },
};

function drawBird(b) {
    const { body, wing, beak, size, beat } = PLUMAGE[b.kind];
    const up = Math.sin(b.flap * beat);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.vx < 0 ? -size : size, size);

    // What it is carrying hangs below, so a full bird can be told from an empty one.
    for (let i = 0; i < b.load; i++) {
        const x = (i - (b.load - 1) / 2) * 9;
        line(x * 0.4, 5, x, 11, '#5f6b3a', 1.2);
        ctx.fillStyle = '#a35bbd';
        disc(x, 13, 3.6);
    }

    ctx.fillStyle = wing; // the far wing
    wingShape(up, -3);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath(); // tail
    ctx.moveTo(-11, -2);
    ctx.lineTo(-22, b.kind === 'swift' ? -6 : -4);
    ctx.lineTo(b.kind === 'swift' ? -17 : -23, 0);
    ctx.lineTo(-21, 4);
    ctx.lineTo(-11, 3);
    ctx.fill();
    disc(13, -3, 5);
    ctx.fillStyle = beak;
    ctx.beginPath();
    ctx.moveTo(17, -5);
    ctx.lineTo(24, -2);
    ctx.lineTo(17, -0.5);
    ctx.fill();
    ctx.fillStyle = b.kind === 'dove' ? '#30303a' : '#f4e9b8';
    disc(14.5, -4, 1.1);
    ctx.fillStyle = wing;
    wingShape(up, 2);
    ctx.restore();
}

function wingShape(up, x) {
    ctx.beginPath();
    ctx.moveTo(x - 6, -2);
    ctx.quadraticCurveTo(x - 8, -10 * up - 4, x - 12, -19 * up);
    ctx.quadraticCurveTo(x + 3, -13 * up, x + 7, -1);
    ctx.fill();
}

function drawThistle(t) {
    if (t.phase === 'float') {
        const swing = Math.sin(t.sway) * 0.22;
        ctx.save();
        ctx.translate(t.x, t.y - THISTLE_R);
        ctx.rotate(swing);
        // Down above, seed below, like a small parachute.
        for (const [colour, width] of [['rgba(58,40,84,0.45)', 3], ['#ffffff', 1.4]]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = width;
            ctx.beginPath();
            for (let i = -4; i <= 4; i++) {
                ctx.moveTo(0, 6);
                ctx.lineTo(Math.sin(i * 0.3) * 17, 6 - Math.cos(i * 0.3) * 17);
            }
            ctx.stroke();
        }
        ctx.fillStyle = '#8e3fae';
        ctx.beginPath();
        ctx.ellipse(0, 8, 4, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    } else if (t.phase === 'roll') {
        ctx.save();
        ctx.translate(t.x, t.y - 8);
        ctx.rotate(t.turn);
        ctx.strokeStyle = '#6d5a34';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            ctx.moveTo(9, 0);
            ctx.ellipse(0, 0, 9, 3 + i, i * 1.05, 0, Math.PI * 2);
        }
        ctx.stroke();
        ctx.fillStyle = '#8e3fae';
        disc(3, -2, 3.2);
        ctx.restore();
    } else {
        line(t.x, t.y + 2, t.x, t.y - 20, '#4d6b35', 3);
        ctx.strokeStyle = '#4d6b35';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [y, r] of [[-4, 8], [-10, 7], [-15, 5]]) {
            ctx.moveTo(t.x - r, t.y + y - 5);
            ctx.lineTo(t.x, t.y + y);
            ctx.lineTo(t.x + r, t.y + y - 5);
        }
        ctx.stroke();
        ctx.fillStyle = '#4d6b35';
        disc(t.x, t.y - 21, 4);
        ctx.fillStyle = '#b05fd0';
        ctx.beginPath();
        ctx.moveTo(t.x - 3, t.y - 22);
        ctx.lineTo(t.x - 6, t.y - 30);
        ctx.lineTo(t.x + 6, t.y - 30);
        ctx.lineTo(t.x + 3, t.y - 22);
        ctx.fill();
    }
}

function drawStones() {
    for (const s of stones) {
        ctx.fillStyle = 'rgba(50,36,24,0.7)';
        disc(s.x, s.y, STONE_R + 1);
        ctx.fillStyle = '#f3ecdd';
        disc(s.x, s.y, STONE_R - 0.5);
    }
}

function drawPuffs() {
    for (const p of puffs) {
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.fillStyle = p.colour;
        disc(p.x, p.y, 2);
    }
    ctx.globalAlpha = 1;
}

/** The field's name and what is new in it, for its first moments. */
const BANNER_SECONDS = 3.2;
function drawBanner() {
    if (state !== 'playing' || clock > BANNER_SECONDS) return;
    ctx.globalAlpha = Math.min(1, (BANNER_SECONDS - clock) / 0.6);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30,24,40,0.8)';
    ctx.fillStyle = '#fff';
    for (const [text, y, font] of [[field().name, 262, '700 34px'], [field().note, 290, '600 18px']]) {
        ctx.font = `${font} "Segoe UI", system-ui, sans-serif`;
        ctx.lineWidth = 5;
        ctx.strokeText(text, TOWER_X, y);
        ctx.fillText(text, TOWER_X, y);
    }
    ctx.globalAlpha = 1;
}
