// Vineyard Keeper: the picture. Reads the state in game.js and never changes it.
// One unit is one cell; a thing at cell (x, y) is drawn round its middle.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function ellipse(x, y, rx, ry = rx, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
}

function line(...points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

/** Draws with the origin at the middle of a cell. */
function at({ x, y }, paint) {
    ctx.save();
    ctx.translate(x + 0.5, y + 0.5);
    paint();
    ctx.restore();
}

function drawGround() {
    const [far, close] = field().soil;
    const soil = ctx.createLinearGradient(0, 0, 0, ROWS);
    soil.addColorStop(0, far);
    soil.addColorStop(1, close);
    ctx.fillStyle = soil;
    ctx.fillRect(0, 0, COLS, ROWS);

    // Furrows.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.13)';
    ctx.lineWidth = 0.3;
    for (let y = 1; y < BAND_TOP; y++) line([0, y], [COLS, y]);

    // The path the keeper walks.
    ctx.fillStyle = 'rgba(226, 183, 120, 0.16)';
    ctx.fillRect(0, BAND_TOP, COLS, ROWS - BAND_TOP);
    ctx.fillStyle = 'rgba(226, 183, 120, 0.35)';
    for (let x = 0; x < COLS; x++) ellipse(x + 0.5, BAND_TOP, 0.34, 0.09);
}

const BERRIES = [[0, 0.32], [-0.17, 0.1], [0.17, 0.1], [0, -0.1], [-0.3, -0.12], [0.3, -0.12]];

/** A cluster with fewer berries the nearer it is to coming down. */
function drawGrapes(x, y) {
    const bad = spoiled[y][x];
    at({ x, y }, () => {
        ctx.fillStyle = bad ? '#7c6a3a' : '#6fa544';
        ellipse(-0.17, -0.3, 0.24, 0.13, 0.5);
        ellipse(0.17, -0.3, 0.24, 0.13, -0.5);
        const left = BERRIES.slice(0, grapes[y][x] + 2);
        ctx.fillStyle = bad ? '#5b4a2c' : '#5a2f86';
        for (const [bx, by] of left) ellipse(bx, by, 0.185);
        ctx.fillStyle = bad ? '#9a8350' : '#a670dd';
        for (const [bx, by] of left) ellipse(bx - 0.03, by - 0.03, 0.12);
        if (!bad) return;
        ctx.strokeStyle = '#d5e8a0'; // a snail's trail
        ctx.lineWidth = 0.08;
        line([-0.42, 0.42], [-0.1, 0.34], [0.15, 0.44], [0.42, 0.36]);
    });
}

function drawSegment(seg, i, time) {
    at(glide(seg), () => {
        const wave = calm.matches ? 0 : Math.sin(time / 90 + i * 1.3) * 0.08;
        ctx.strokeStyle = '#2c5a24';
        ctx.lineWidth = 0.1;
        line([-0.2, 0.3], [-0.24 + wave, 0.5]);
        line([0.2, 0.3], [0.24 - wave, 0.5]);
        ctx.fillStyle = '#2c5a24';
        ellipse(0, 0, 0.5, 0.46);
        ctx.fillStyle = i % 2 ? '#8fd65a' : '#b5e86f';
        ellipse(0, -0.02, 0.43, 0.39);
        if (i) return;
        const { dir } = seg; // the head
        ctx.fillStyle = '#ffcf5c';
        ellipse(0, -0.02, 0.43, 0.39);
        line([-0.12, -0.35], [-0.22, -0.62]);
        line([0.12, -0.35], [0.22, -0.62]);
        ctx.fillStyle = '#2b2115';
        ellipse(dir * 0.18 - 0.11, -0.06, 0.07, 0.1);
        ellipse(dir * 0.18 + 0.11, -0.06, 0.07, 0.1);
    });
}

function drawKeeper() {
    // While nothing can hurt the keeper: blinking, or faint for those who want less motion.
    if (safe > 0 && !calm.matches && Math.floor(safe / 125) % 2) return;
    at(keeperAt(), () => {
        if (safe > 0 && calm.matches) ctx.globalAlpha = 0.5;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ellipse(0, 0.48, 0.45, 0.12);
        ctx.fillStyle = '#e9e2d0'; // robe
        ctx.beginPath();
        ctx.moveTo(-0.2, -0.05);
        ctx.lineTo(0.2, -0.05);
        ctx.lineTo(0.38, 0.5);
        ctx.lineTo(-0.38, 0.5);
        ctx.fill();
        ctx.fillStyle = '#b4513a'; // sash
        ctx.fillRect(-0.28, 0.14, 0.56, 0.11);
        ctx.fillStyle = '#c98d5e';
        ellipse(0, -0.2, 0.22);
        ctx.fillStyle = '#f0c65a'; // straw hat
        ellipse(0, -0.32, 0.5, 0.13);
        ellipse(0, -0.42, 0.24, 0.17);
    });
}

function drawHopper(time) {
    at(hopper, () => {
        ctx.scale(Math.sign(hopper.vx) || 1, 1);
        const kick = calm.matches ? 0 : Math.sin(time / 70) * 0.08;
        ctx.strokeStyle = '#e8803a';
        ctx.lineWidth = 0.13;
        line([-0.1, 0.1], [-0.45, -0.4 + kick], [-0.7, 0.45]);
        line([0.25, 0.1], [0.35, 0.45]);
        ctx.fillStyle = '#e8803a';
        ellipse(0, 0, 0.62, 0.24, -0.15);
        ctx.fillStyle = '#ffb36b';
        ellipse(-0.08, -0.06, 0.45, 0.12, -0.15);
        ctx.fillStyle = '#e8803a';
        ellipse(0.52, -0.16, 0.22);
        ctx.fillStyle = '#20150c';
        ellipse(0.58, -0.2, 0.07);
    });
}

function drawSnail() {
    at(snail, () => {
        ctx.scale(Math.sign(snail.vx) || 1, 1);
        ctx.fillStyle = '#e3d3a8';
        ellipse(0.05, 0.36, 0.68, 0.14);
        ellipse(0.58, 0.12, 0.16, 0.26);
        ctx.strokeStyle = '#e3d3a8';
        ctx.lineWidth = 0.06;
        line([0.55, 0], [0.5, -0.3]);
        line([0.62, 0], [0.74, -0.28]);
        ctx.fillStyle = '#4fa3a0';
        ellipse(-0.08, -0.04, 0.45, 0.42);
        ctx.strokeStyle = '#d7f3ee';
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.arc(-0.08, -0.04, 0.26, 0, Math.PI * 1.6);
        ctx.stroke();
    });
}

function drawJar(time) {
    at(jar, () => {
        const glow = calm.matches ? 0.3 : 0.25 + Math.sin(time / 250) * 0.1;
        ctx.fillStyle = `rgba(130, 210, 255, ${glow})`;
        ellipse(0, 0, 0.9);
        ctx.fillStyle = '#b8683a';
        ellipse(0, 0.12, 0.42, 0.4);
        ctx.fillRect(-0.18, -0.42, 0.36, 0.3);
        ctx.fillStyle = '#8fdcff';
        ellipse(0, -0.42, 0.24, 0.09);
    });
}

/** A segment sent off flutters away as a butterfly; anything else shows what it paid. */
function drawEffect(e) {
    const part = e.age / EFFECT_MS;
    const rise = calm.matches ? 0 : part * 2.4;
    at({ x: e.x + (e.text || calm.matches ? 0 : Math.sin(part * 7) * 0.6), y: e.y - rise }, () => {
        ctx.globalAlpha = 1 - part;
        if (e.text) {
            ctx.fillStyle = '#fff3c4';
            ctx.font = '600 0.9px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            const half = ctx.measureText(e.text).width / 2;
            const middle = clamp(e.x + 0.5, half, COLS - half);
            ctx.fillText(e.text, middle - e.x - 0.5, 0);
            return;
        }
        const flap = calm.matches ? 1 : 0.35 + Math.abs(Math.sin(e.age / 60)) * 0.65;
        ctx.fillStyle = '#ffe27a';
        for (const side of [-1, 1]) {
            ellipse(side * 0.26 * flap, -0.12, 0.26 * flap, 0.24);
            ellipse(side * 0.2 * flap, 0.18, 0.19 * flap, 0.16);
        }
        ctx.fillStyle = '#4b3420';
        ellipse(0, 0, 0.05, 0.28);
    });
}

function draw(time = 0) {
    ctx.setTransform(canvas.width / COLS, 0, 0, canvas.height / ROWS, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    drawGround();
    grapes.forEach((row, y) => row.forEach((g, x) => { if (g) drawGrapes(x, y); }));
    if (jar) drawJar(time);
    if (snail) drawSnail();
    // Tail first, so the head is on top.
    for (const { segs } of trains) for (let i = segs.length - 1; i >= 0; i--) drawSegment(segs[i], i, time);
    if (hopper) drawHopper(time);
    if (pebble) {
        ctx.fillStyle = '#f4efe6';
        ellipse(pebble.x + 0.5, pebble.y + 0.5, 0.17);
    }
    drawKeeper();
    effects.forEach(drawEffect);
}
