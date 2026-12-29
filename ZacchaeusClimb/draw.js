// Zacchaeus Climb: drawing. Everything is in world units, 400 × 600, scaled to
// however many pixels the canvas has. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const LEAF = { normal: '#3f7a16', moving: '#a6d43a', springy: '#1fa06a', frail: '#c0892f', lookout: '#3f7a16' };
const WOOD = '#6d4020';

/** A fixed "random" number from 0 to 1 for the n-th leaf, cloud or person. */
function speck(n) {
    const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return s - Math.floor(s);
}

function box(x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function oval(x, y, rx, ry, fill, turn = 0) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
}

function draw() {
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    drawTree();
    if (stage === 0) drawCrowd(START_Y + 40 + height, 1);
    if (stage === STAGES.length - 1) {
        drawCrowd(HEIGHT - 40, Math.max(0, (height / climbOf(stage) - 0.8) * 5), true);
    }
    for (const p of platforms) if (p.alive) drawBranch(p);
    figs.forEach(drawFig);
    drawPlayer();
    drawWind();
    drawFloaters();
    drawGauge();
    if (state === 'running') drawBanner();
}

// --- Behind the climb --------------------------------------------------------

function drawSky() {
    const [top, bottom] = STAGES[stage].sky;
    const g = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/** The trunk and the leaves far behind, sliding past more slowly than the branches. */
function drawTree() {
    const slide = height * 0.5;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#7b5a3a';
    ctx.fillRect(150, 0, 100, HEIGHT);
    ctx.strokeStyle = '#5b3f26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
        const y = ((speck(i) * 660 + slide) % 660) - 40;
        const x = 158 + speck(i + 40) * 84;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 2, y + 26);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.16;
    for (let i = 0; i < 18; i++) {
        const y = ((speck(i + 100) * 760 + slide) % 760) - 80;
        const side = i % 2 ? speck(i + 200) * 120 : WIDTH - speck(i + 200) * 120;
        oval(side, y, 34 + speck(i) * 30, 24 + speck(i + 9) * 16, '#2f5d1b');
    }
    ctx.globalAlpha = 1;
}

const ROBES = ['#9b4a3c', '#3f6a8a', '#b98a3a', '#5f7a48', '#8a5a7a', '#4d5b75'];

/** The road through Jericho, and the people on it, with one in white among them. */
function drawCrowd(y, alpha, near) {
    if (alpha <= 0 || y > HEIGHT + 60) return;
    ctx.globalAlpha = Math.min(1, alpha) * 0.85;
    ctx.fillStyle = '#d9bd86';
    ctx.fillRect(0, y - 6, WIDTH, HEIGHT - y + 60);
    for (let i = 0; i < 26; i++) {
        const x = i * 16 + speck(i) * 6;
        if (near && Math.abs(x - 200) < 26) continue;
        person(x, y + speck(i + 7) * 12, ROBES[i % ROBES.length]);
    }
    if (near) person(200, y + 4, '#fbf7ea');
    ctx.globalAlpha = 1;
}

function person(x, y, robe) {
    box(x - 6, y - 16, 12, 24, 5, robe);
    oval(x, y - 20, 5, 6, '#c99a6e');
    ctx.fillStyle = '#4a3320';
    ctx.beginPath();
    ctx.arc(x, y - 21, 5.6, Math.PI, 0);
    ctx.fill();
}

// --- Branches and figs ---------------------------------------------------------

function drawBranch(p) {
    const { x, y, w, h, type } = p;
    if (type === 'breakable') {
        // A bare grey twig with a snap in it.
        ctx.strokeStyle = '#8d7a64';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x + 3, y + 7);
        ctx.lineTo(x + w * 0.46, y + 9);
        ctx.moveTo(x + w * 0.54, y + 5);
        ctx.lineTo(x + w - 3, y + 8);
        ctx.stroke();
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.2, y + 7);
        ctx.lineTo(x + w * 0.13, y - 3);
        ctx.moveTo(x + w * 0.78, y + 6);
        ctx.lineTo(x + w * 0.87, y - 4);
        ctx.stroke();
        return;
    }
    if (type === 'springy') {
        // The shoot is coiled under the leaves.
        ctx.strokeStyle = '#167a50';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
            ctx.lineTo(x + w / 2 + Math.sin(i * 1.05) * 12, y + 6 + i * 0.7);
        }
        ctx.stroke();
    }
    box(x, y + h * 0.4, w, type === 'lookout' ? 16 : h * 0.6, 4, WOOD);
    for (let lx = x + 6, i = 0; lx < x + w - 2; lx += 10, i++) {
        oval(lx, y + h * 0.35 + (i % 2), 6.5, 4.5, LEAF[type], i % 2 ? 0.3 : -0.3);
    }
    if (type === 'frail') {
        ctx.strokeStyle = '#2c1809';
        ctx.lineWidth = 2;
        for (const at of [0.3, 0.65]) {
            ctx.beginPath();
            ctx.moveTo(x + w * at, y + 1);
            ctx.lineTo(x + w * at - 4, y + 7);
            ctx.lineTo(x + w * at + 1, y + h);
            ctx.stroke();
        }
    }
    if (type === 'moving') {
        ctx.fillStyle = '#33480c';
        for (const [tip, back] of [[x + 3, 6], [x + w - 3, -6]]) {
            ctx.beginPath();
            ctx.moveTo(tip, y + 10);
            ctx.lineTo(tip + back, y + 6);
            ctx.lineTo(tip + back, y + 14);
            ctx.fill();
        }
    }
}

function drawFig({ x, y }) {
    oval(x, y + 1, 7.5, 8, '#6b2f5e');
    oval(x - 2.5, y - 1, 2, 3, '#a86a98');
    ctx.strokeStyle = '#3f7a16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x + 2, y - 11);
    ctx.stroke();
}

// --- Zacchaeus -------------------------------------------------------------------

function drawPlayer() {
    // Half off one edge, the rest of him shows at the other.
    for (const x of [player.x, player.x - WIDTH, player.x + WIDTH]) {
        if (x > -player.w - 8 && x < WIDTH + 8) drawZacchaeus(x, player.y);
    }
}

/** A short man in a fine purple robe and a white head wrap. */
function drawZacchaeus(x, y) {
    const { w, h, vy } = player;
    const mid = x + w / 2;
    const up = vy < -0.05;
    // Arms: up as he rises, out as he falls.
    ctx.strokeStyle = '#6a3289';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of [-1, 1]) {
        ctx.moveTo(mid + s * 11, y + 23);
        ctx.lineTo(mid + s * 18, y + (up ? 14 : 22));
    }
    ctx.stroke();
    box(x + 9, y + h - 4, 6, 4, 2, '#7c4a24');
    box(x + w - 15, y + h - 4, 6, 4, 2, '#7c4a24');
    box(x + 4, y + 17, w - 8, h - 19, 7, '#7e3fa0');
    box(x + 4, y + 26, w - 8, 3, 1, '#e8c15a');
    box(x + 6, y + 5, w - 12, 17, 8, '#e0ab7c');
    // Beard, then face.
    ctx.fillStyle = '#4b3021';
    ctx.beginPath();
    ctx.ellipse(mid, y + 16, 11, 8, 0, 0, Math.PI);
    ctx.fill();
    const look = facing * 2.5;
    oval(mid + look - 4, y + 12, 2, 2.4, '#20140d');
    oval(mid + look + 4, y + 12, 2, 2.4, '#20140d');
    ctx.strokeStyle = '#f6d9c0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(mid + look, y + 16, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    box(x + 5, y, w - 10, 8, 5, '#f8fafc');
    box(facing > 0 ? x + 3 : x + w - 8, y + 4, 5, 13, 2.5, '#e6ebf0');
}

// --- In front ----------------------------------------------------------------------

function drawWind() {
    const wind = windNow();
    if (!wind) return;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 16; i++) {
        const x = wrapX(speck(i) * WIDTH + clock * wind * 5);
        const y = speck(i + 30) * HEIGHT + Math.sin(clock / 260 + i) * 9;
        oval(x, y, 6, 2.6, i % 3 ? '#5c8a24' : '#fff8dc', Math.sin(clock / 200 + i) * 0.7);
    }
    ctx.globalAlpha = 1;
}

function text(words, x, y, size, fill, align = 'center') {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 30, 15, 0.8)';
    ctx.strokeText(words, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(words, x, y);
}

function drawFloaters() {
    for (const f of floaters) {
        ctx.globalAlpha = Math.min(1, f.t / 300);
        text(f.text, Math.max(24, Math.min(WIDTH - 24, f.x)), f.y - (800 - f.t) / 25, 16, '#ffe9a8');
    }
    ctx.globalAlpha = 1;
}

/** How far up the bough he is, along the right-hand edge. */
function drawGauge() {
    const part = Math.min(1, height / climbOf(stage));
    box(WIDTH - 9, 12, 4, 150, 2, 'rgba(20, 30, 15, 0.35)');
    box(WIDTH - 9, 162 - 150 * part, 4, 150 * part, 2, '#ffe9a8');
}

function drawBanner() {
    if (catchTime > 0) {
        text('Caught by a branch!', WIDTH / 2, 90, 20, '#fff');
        return;
    }
    const t = 3600 - clock;
    if (t <= 0) return;
    ctx.globalAlpha = Math.min(1, t / 500);
    text(`${stage + 1}. ${STAGES[stage].name}`, WIDTH / 2, 70, 23, '#fff');
    text(STAGES[stage].hint, WIDTH / 2, 97, 15, '#ffe9a8');
    ctx.globalAlpha = 1;
}
