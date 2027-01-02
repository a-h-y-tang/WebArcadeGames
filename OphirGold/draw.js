// Ophir Gold: draws the state, and decides nothing. Coordinates are those of the
// 720×420 board, whatever size the canvas really is.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** The same number between 0 and 1 for the same cell every time. */
function speckle(c, r, n) {
    const v = Math.sin(c * 127.1 + r * 311.7 + n * 74.7) * 43758.5453;
    return v - Math.floor(v);
}

function disc(x, y, rx, ry = rx) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawBackdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    sky.addColorStop(0, '#31445c');
    sky.addColorStop(0.3, '#221a1c');
    sky.addColorStop(1, '#140e0c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Rough rock at the back, kept faint so that nobody takes it for a floor.
    ctx.fillStyle = 'rgba(255, 220, 180, 0.03)';
    for (let i = 0; i < 60; i++) {
        disc(speckle(i, 1, level) * CANVAS_W, 40 + speckle(i, 2, level) * (CANVAS_H - 60),
            12 + speckle(i, 3, level) * 26, 6 + speckle(i, 4, level) * 10);
    }
}

function drawBrick(c, r, x, y) {
    const half = TILE / 2;
    ctx.fillStyle = '#4b2a1a'; // mortar
    ctx.fillRect(x, y, TILE, TILE);
    const block = (bx, by, w, n) => {
        ctx.fillStyle = `hsl(22, 48%, ${33 + speckle(c, r, n) * 7}%)`;
        ctx.fillRect(x + bx, y + by, w, half - 2);
        ctx.fillStyle = 'rgba(255, 225, 190, 0.16)';
        ctx.fillRect(x + bx, y + by, w, 2);
    };
    block(0, 0, half - 1, 1);
    block(half + 1, 0, half - 1, 2);
    block(0, half, half / 2 - 1, 3);
    block(half / 2 + 1, half, half - 2, 4);
    block(half * 1.5 + 1, half, half / 2 - 1, 5);
}

function drawStone(c, r, x, y) {
    ctx.fillStyle = '#4d5564';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x, y, TILE, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let n = 1; n <= 3; n++) {
        ctx.fillRect(x + 3 + speckle(c, r, n) * 17, y + 5 + speckle(c, r, n + 3) * 18, 7, 3);
    }
}

function drawLadder(x, y, colour) {
    ctx.fillStyle = colour;
    ctx.fillRect(x + 5, y, 4, TILE);
    ctx.fillRect(x + TILE - 9, y, 4, TILE);
    for (const dy of [4, 14, 24]) ctx.fillRect(x + 5, y + dy, TILE - 10, 3);
}

function drawRope(x, y) {
    ctx.strokeStyle = '#d3a860';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 5);
    ctx.lineTo(x + TILE, y + 5);
    ctx.stroke();
    ctx.fillStyle = '#9a7436';
    ctx.fillRect(x + 7, y + 3, 2, 4);
    ctx.fillRect(x + 22, y + 3, 2, 4);
}

function drawGold(c, x, y) {
    const glint = Math.max(0, Math.sin(animTime * 2.4 + c));
    ctx.fillStyle = '#c98a14';
    ctx.beginPath();
    for (const [px, py] of [[5, 29], [7, 20], [13, 15], [20, 17], [25, 23], [25, 29]]) ctx.lineTo(x + px, y + py);
    ctx.fill();
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    for (const [px, py] of [[7, 26], [9, 20], [13, 16], [19, 18], [22, 23], [20, 26]]) ctx.lineTo(x + px, y + py);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + glint * 0.6})`;
    disc(x + 13, y + 20, 2);
}

function drawHole({ c, r, t }) {
    const x = c * TILE;
    const y = r * TILE;
    ctx.fillStyle = '#0c0706';
    ctx.fillRect(x, y, TILE, TILE);
    // Broken brick on both sides, closing in over the last moments.
    const shut = t < HOLE_WARN ? 1 - t / HOLE_WARN : 0;
    const w = 4 + shut * 11;
    ctx.fillStyle = shut && Math.sin(t * 24) > 0 ? '#c9763f' : '#6b3c24';
    ctx.beginPath();
    for (const [px, py] of [[0, 0], [w, 0], [w - 3, 9], [w, 20], [w - 2, 30], [0, 30]]) ctx.lineTo(x + px, y + py);
    ctx.fill();
    ctx.beginPath();
    for (const [px, py] of [[30, 0], [30 - w, 0], [33 - w, 11], [30 - w, 21], [32 - w, 30], [30, 30]]) ctx.lineTo(x + px, y + py);
    ctx.fill();
}

/** The miner: a robe, a head cloth, and a pick over his shoulder. */
function drawMiner() {
    const { x: px, y: py, facing, move } = player;
    const c = Math.round(px);
    const r = Math.round(py);
    const hanging = isRope(c, r) && !player.falling;
    const climbing = isLadder(c, r) && !(move && move.dx);
    const stride = move && !player.falling ? Math.sin(animTime * 16) * 4 : 0;
    ctx.save();
    ctx.translate(px * TILE + TILE / 2, py * TILE);
    if (state === 'dying') ctx.globalAlpha = Math.max(0, deathTimer / DEATH_PAUSE);
    ctx.scale(facing, 1);

    ctx.strokeStyle = '#e0ac7c'; // legs, and arms when they hold on
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3, 22); ctx.lineTo(-3 + stride, 30);
    ctx.moveTo(3, 22); ctx.lineTo(3 - stride, 30);
    if (hanging || climbing) {
        ctx.moveTo(-4, 14); ctx.lineTo(-7, 5 + stride);
        ctx.moveTo(4, 14); ctx.lineTo(7, 5 - stride);
    }
    ctx.stroke();

    if (!hanging && !climbing) {
        ctx.strokeStyle = '#a9783f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(8, 20); ctx.lineTo(-8, 7);
        ctx.stroke();
        ctx.strokeStyle = '#d5dce6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-12, 11); ctx.quadraticCurveTo(-9, 5, -3, 4);
        ctx.stroke();
    }

    ctx.fillStyle = '#3f9f94'; // robe
    ctx.beginPath();
    for (const [x, y] of [[-5, 11], [5, 11], [7, 25], [-7, 25]]) ctx.lineTo(x, y);
    ctx.fill();
    ctx.fillStyle = '#e9c46a'; // belt
    ctx.fillRect(-6, 17, 12, 2.5);
    ctx.fillStyle = '#e0ac7c'; // face
    disc(1, 7, 4.5);
    ctx.fillStyle = '#f6efe0'; // head cloth
    ctx.beginPath();
    ctx.arc(0, 6.5, 5.5, Math.PI * 0.75, Math.PI * 1.95);
    ctx.lineTo(-2, 6);
    ctx.lineTo(-5, 13);
    ctx.fill();
    ctx.fillStyle = '#1b1210';
    disc(3.5, 7, 0.9);
    ctx.restore();
}

/** A rock badger: round and brown, with small ears and a pale belly. */
function drawBadger(g) {
    const stuck = g.state === 'trapped' || g.state === 'climbing';
    let { x, y } = g;
    if (g.state === 'dead') { // about to come back
        if (g.timer > 0.6) return;
        ({ c: x, r: y } = g.spawn);
    }
    const about = g.state === 'trapped' && g.timer < 0.8; // about to climb out
    const shake = about ? Math.sin(animTime * 50) * 1.5 : 0;
    const hop = g.move && !g.falling ? Math.abs(Math.sin(animTime * 12)) * 2 : 0;
    ctx.save();
    ctx.translate(x * TILE + TILE / 2 + shake, y * TILE - hop);
    if (g.state === 'dead') ctx.globalAlpha = 0.35;
    ctx.scale(g.facing, 1);
    const fur = stuck ? '#85664f' : '#b07a4a';
    ctx.fillStyle = fur;
    disc(-1, 21, 11, 8);
    disc(8, 15, 6);
    disc(4, 9, 2.5);
    ctx.fillRect(-8, 26, 4, 4);
    ctx.fillRect(3, 26, 4, 4);
    ctx.fillStyle = '#ecd7b5';
    disc(-1, 24.5, 7, 3.5);
    ctx.fillStyle = '#1b1210';
    if (stuck) ctx.fillRect(8, 13.5, 4, 1.2); // eyes shut
    else disc(10, 13.5, 1.5);
    disc(13.5, 16.5, 1.2);
    ctx.restore();
}

function draw() {
    const scale = canvas.width / CANVAS_W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackdrop();
    grid.forEach((row, r) => row.forEach((t, c) => {
        const x = c * TILE;
        const y = r * TILE;
        if (t === '#') drawBrick(c, r, x, y);
        else if (t === '@') drawStone(c, r, x, y);
        else if (t === 'H') drawLadder(x, y, '#c99a55');
        else if (t === 'S' && escapeActive()) drawLadder(x, y, Math.sin(animTime * 6) > 0 ? '#8ff0d0' : '#63d8b4');
        else if (t === '-') drawRope(x, y);
        else if (t === '$') drawGold(c, x, y);
    }));
    holes.forEach(drawHole);
    guards.forEach(drawBadger);
    drawMiner();
    if (escapeActive() && state === 'running') {
        ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(12, 8, 6, 0.75)';
        ctx.fillRect(CANVAS_W / 2 - 150, CANVAS_H - 25, 300, 21);
        ctx.fillStyle = '#8ff0d0';
        ctx.fillText('The way out is open: climb to the top!', CANVAS_W / 2, CANVAS_H - 9);
    }
}
