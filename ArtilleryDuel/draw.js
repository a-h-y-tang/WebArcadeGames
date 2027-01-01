// Uzziah's Engines: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const FONT = '"Segoe UI", system-ui, sans-serif';
const yOf = (h) => BASE - h;
const SIDES = {
    you: { cloth: '#2f6fb3', dark: '#1d4a7c', x: YOU_X, dir: 1 },
    rival: { cloth: '#b8452f', dark: '#7f2c1c', x: RIVAL_X, dir: -1 },
};

// The light and the land, by where the trial is held.
const CITY = { sky: ['#8fc3de', '#f7e3b8'], far: '#c9b58c', earth: '#a58454', top: '#cdb57f', stone: true };
const DESERT = { sky: ['#e9a765', '#fbe3b0'], far: '#d9ab6c', earth: '#c08a4b', top: '#e6bd78' };
const GREEN = { sky: ['#86c0e6', '#e8f2d8'], far: '#9db88a', earth: '#7c6240', top: '#7fa14f' };
const SCENES = [CITY, CITY, CITY, DESERT, GREEN, GREEN, GREEN, GREEN, DESERT, DESERT, CITY, CITY];

function fill(colour, path) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    path();
    ctx.fill();
}
const box = (colour, x, y, w, h, r = 0) => fill(colour, () => ctx.roundRect(x, y, w, h, r));
const disc = (colour, x, y, r) => fill(colour, () => ctx.arc(x, y, r, 0, Math.PI * 2));

function line(colour, width, points) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// Sky and ground
// ---------------------------------------------------------------------------

function drawSky(scene) {
    const g = ctx.createLinearGradient(0, 0, 0, BASE);
    g.addColorStop(0, scene.sky[0]);
    g.addColorStop(1, scene.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    disc('rgba(255, 246, 214, 0.75)', 410, 66, 20);
    fill(scene.far, () => {
        ctx.moveTo(0, H);
        ctx.lineTo(0, 330);
        ctx.bezierCurveTo(90, 270, 150, 335, 230, 312);
        ctx.bezierCurveTo(320, 280, 380, 340, W, 296);
        ctx.lineTo(W, H);
    });
}

function groundPath() {
    ctx.moveTo(0, H);
    for (const [x, h] of trial.ground) ctx.lineTo(x, yOf(h));
    ctx.lineTo(W, H);
    ctx.closePath();
}

function drawGround(scene) {
    if (trial.ground.some(([, h]) => h < 0)) box('#3c86a8', 0, yOf(0), W, H - yOf(0));
    fill(scene.earth, groundPath);
    ctx.save();
    ctx.beginPath();
    groundPath();
    ctx.clip();
    if (scene.stone) drawCourses();
    drawWalls();
    ctx.restore();
    ctx.lineJoin = 'round';
    line(scene.top, 5, trial.ground.map(([x, h]) => [x, yOf(h) + 2.5]));
}

/** Rows of cut stone. */
function drawCourses() {
    ctx.strokeStyle = 'rgba(70, 48, 22, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = H, row = 0; y > yOf(200); y -= 14, row++) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        for (let x = row % 2 ? 14 : 0; x < W; x += 28) {
            ctx.moveTo(x, y);
            ctx.lineTo(x, y - 14);
        }
    }
    ctx.stroke();
}

/** A wall is a narrow piece of ground with two steep sides. */
function drawWalls() {
    const g = trial.ground;
    for (let i = 1; i < g.length; i++) {
        const [x0, h0] = g[i - 1];
        const [x1, h1] = g[i];
        if (h0 !== h1 || h0 < 60 || x1 - x0 > 40) continue;
        const foot = g[i - 2][1];
        box('#b99d6b', x0 - 3, yOf(h0), x1 - x0 + 6, h0 - foot);
        for (let y = yOf(h0) + 14; y < yOf(foot); y += 14) line('rgba(70, 48, 22, 0.35)', 1, [[x0 - 3, y], [x1 + 3, y]]);
    }
}

// ---------------------------------------------------------------------------
// Marks, flags and engines
// ---------------------------------------------------------------------------

function drawMark(m, side) {
    const ground = yOf(groundAt(m.x));
    const y = yOf(m.h);
    if (!m.standing) { // knocked down: it leans on a broken post
        line('#6b4a28', 4, [[m.x, ground], [m.x, ground - 12]]);
        ctx.save();
        ctx.translate(m.x + 8, ground - 4);
        ctx.scale(1, 0.3);
        disc(side.dark, 0, 0, 13);
        ctx.restore();
        return;
    }
    line('#6b4a28', 4, [[m.x, ground], [m.x, y]]);
    const r = trial.size - 2; // a stone is not a point: what looks like a hit is one
    disc('#3c2a18', m.x, y, r);
    disc(side.cloth, m.x, y, r - 1.5);
    disc('#fff4d8', m.x, y, r * 0.62);
    disc(side.cloth, m.x, y, r * 0.3);
}

/** The flag streams with the wind, further the harder it blows. */
function drawFlag(side, floor, now) {
    const x = side.x - side.dir * 26;
    const top = floor - 140; // over the marks
    line('#5b4022', 3, [[x, floor], [x, top]]);
    const reach = Math.abs(wind) / 9;
    const dir = Math.sign(wind) || 1;
    const long = 9 + 21 * reach;
    const drop = 22 * (1 - reach);
    const wave = wind && !calm.matches ? Math.sin(now / (260 - 18 * Math.abs(wind))) * 2.5 : 0;
    fill(side.cloth, () => {
        ctx.moveTo(x, top);
        ctx.quadraticCurveTo(x + dir * long * 0.5, top + drop * 0.4 + wave, x + dir * long, top + drop - wave);
        ctx.lineTo(x + dir * long, top + drop + 14 - wave);
        ctx.quadraticCurveTo(x + dir * long * 0.5, top + drop * 0.4 + 15 + wave, x, top + 15);
    });
}

function drawEngine(side, degrees, loaded) {
    const floor = yOf(groundAt(side.x));
    ctx.save();
    ctx.translate(side.x, floor);
    ctx.scale(side.dir, 1);
    // The frame, on two wheels.
    line('#5e3f1f', 5, [[-17, -7], [17, -7]]);
    line('#7a5429', 5, [[-13, -8], [0, -SLING_H], [13, -8]]);
    for (const x of [-12, 12]) {
        disc('#3e2a14', x, -6, 6);
        disc('#a97a42', x, -6, 3);
    }
    // The trough, pointing where the stone will go, with its bow.
    ctx.translate(0, -SLING_H);
    ctx.rotate(-degrees * Math.PI / 180);
    box('#8d6230', -16, -3.5, 42, 7, 2);
    line('#4a3116', 3.5, [[12, -17], [20, -9], [21, 0], [20, 9], [12, 17]]);
    line('#efe2c2', 1.2, [[12, -17], [loaded ? -8 : 12, 0], [12, 17]]);
    if (loaded) disc('#d8d2c4', -2, 0, 5);
    ctx.restore();
    // One of the crew, standing by.
    const x = side.x + side.dir * 27;
    const y = yOf(groundAt(x));
    fill(side.cloth, () => {
        ctx.moveTo(x - 7, y);
        ctx.lineTo(x - 4, y - 21);
        ctx.lineTo(x + 4, y - 21);
        ctx.lineTo(x + 7, y);
    });
    disc('#a8734a', x, y - 25, 5);
    box('#f3ead3', x - 5, y - 31, 10, 4, 2);
}

// ---------------------------------------------------------------------------
// Aim, stones and words
// ---------------------------------------------------------------------------

/** Where your last stone went, so that the next can be better. */
function drawTrail() {
    ctx.fillStyle = 'rgba(60, 34, 12, 0.5)';
    for (let i = 12; i < trail.length; i += 7) {
        ctx.beginPath();
        ctx.arc(trail[i].x, yOf(trail[i].h), 1.7, 0, Math.PI * 2);
        ctx.fill();
    }
    if (!stone && trail.length) {
        const { x, h } = trail[trail.length - 1];
        const y = yOf(h);
        line('rgba(60, 34, 12, 0.7)', 2, [[x - 4, y - 4], [x + 4, y + 4]]);
        line('rgba(60, 34, 12, 0.7)', 2, [[x + 4, y - 4], [x - 4, y + 4]]);
    }
}

/** An arrow from your engine: the way it points and, by its length, how hard it will throw. */
function drawAim() {
    if (!yourShot()) return;
    const rad = angle * Math.PI / 180;
    const [dx, dy] = [Math.cos(rad), -Math.sin(rad)];
    const [x, y] = [YOU_X, yOf(groundAt(YOU_X)) - SLING_H];
    const end = 34 + power * 0.7;
    ctx.setLineDash([5, 4]);
    line('#7a1f10', 2.5, [[x + dx * 30, y + dy * 30], [x + dx * end, y + dy * end]]);
    ctx.setLineDash([]);
    const [tx, ty] = [x + dx * (end + 8), y + dy * (end + 8)];
    fill('#7a1f10', () => {
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - dx * 10 - dy * 5, ty - dy * 10 + dx * 5);
        ctx.lineTo(tx - dx * 10 + dy * 5, ty - dy * 10 - dx * 5);
    });
}

function drawStone() {
    if (!stone) return;
    const y = yOf(stone.h);
    if (y > -6) {
        disc('#4b443a', stone.x, y, 6);
        disc('#d8d2c4', stone.x - 0.7, y - 0.7, 4.6);
        return;
    }
    const x = clamp(stone.x, 12, W - 12); // above the board: point to it
    fill('#4b2410', () => {
        ctx.moveTo(x, 34);
        ctx.lineTo(x - 7, 46);
        ctx.lineTo(x + 7, 46);
    });
}

function banner() {
    if (state === 'idle') return '';
    if (rest > 0) return `${turn === 'you' ? 'Your stone' : 'Rival'}: ${lastHit ? 'a hit!' : 'a miss'}`;
    if (turn === 'rival') return stone ? 'The rival shoots' : 'The rival is taking aim';
    if (stone) return '';
    return wind ? `Your shot · wind ${windText()}` : 'Your shot';
}

function drawBanner() {
    const text = banner();
    if (!text) return;
    ctx.font = `600 15px ${FONT}`;
    const w = ctx.measureText(text).width + 28;
    box('rgba(40, 26, 12, 0.82)', (W - w) / 2, 6, w, 26, 13);
    ctx.fillStyle = '#fff6e0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, 19.5);
}

function draw(now = 0) {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const scene = SCENES[level - 1];
    drawSky(scene);
    drawGround(scene);
    for (const name of ['you', 'rival']) {
        const side = SIDES[name];
        drawFlag(side, yOf(groundAt(side.x - side.dir * 26)), now);
        for (const m of marks[name]) drawMark(m, side);
    }
    drawTrail();
    drawEngine(SIDES.you, angle, turn === 'you' && !stone && rest <= 0);
    drawEngine(SIDES.rival, rivalAngle, turn === 'rival' && !stone && rest <= 0);
    drawAim();
    drawStone();
    drawBanner();
}
