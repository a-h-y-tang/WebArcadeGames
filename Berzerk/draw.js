// Doubting Castle: drawing only. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const LIT = 150; // how far Christian sees in a dark chamber

function blob(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

/** A filled shape through points given as offsets from x, y. */
function shape(x, y, points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [dx, dy] of points) ctx.lineTo(x + dx, y + dy);
    ctx.closePath();
    ctx.fill();
}

function drawFloor() {
    ctx.fillStyle = '#211d2b';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#262231';
    for (let r = 0; r < ROWS; r++) {
        for (let c = r % 2; c < COLS; c += 2) ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
    }
}

function drawDoors() {
    const last = room === CHAMBERS.length - 1; // daylight, beyond the castle
    for (const [c, r] of exitCells()) {
        const x = c * CELL;
        const y = r * CELL;
        const [x1, y1] = [c === 0 ? 1 : c === COLS - 1 ? -1 : 0, r === 0 ? 1 : r === ROWS - 1 ? -1 : 0];
        const light = ctx.createLinearGradient(
            x + (x1 < 0 ? CELL : 0), y + (y1 < 0 ? CELL : 0),
            x + (x1 > 0 ? CELL : 0), y + (y1 > 0 ? CELL : 0));
        light.addColorStop(0, last ? '#fff3c4' : '#e0a94a');
        light.addColorStop(1, 'rgba(224, 169, 74, 0)');
        ctx.fillStyle = light;
        ctx.fillRect(x, y, CELL, CELL);
    }
}

function drawWalls() {
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!walls[r][c]) continue;
            const x = c * CELL;
            const y = r * CELL;
            ctx.fillStyle = '#4b4560';
            ctx.fillRect(x, y, CELL, CELL);
            // Two courses of stones, the joints of one over the middles of the other.
            ctx.fillStyle = '#6d6685';
            ctx.fillRect(x + 1, y + 1, CELL - 2, CELL / 2 - 2);
            ctx.fillRect(x, y + CELL / 2, CELL / 2 - 1, CELL / 2 - 1);
            ctx.fillRect(x + CELL / 2 + 1, y + CELL / 2, CELL / 2 - 1, CELL / 2 - 1);
            ctx.fillStyle = '#8780a1';
            ctx.fillRect(x + 1, y + 1, CELL - 2, 3);
            if (r + 1 < ROWS && !walls[r + 1][c]) { // its shadow on the floor
                ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
                ctx.fillRect(x, y + CELL, CELL, 6);
            }
        }
    }
}

function drawChristian(now) {
    if (state === 'running' && grace > 0 && !calm.matches && Math.floor(now / 120) % 2) ctx.globalAlpha = 0.45;
    const { x, y, fx, fy } = player;
    const stride = player.dx || player.dy ? Math.sin(now / 70) * 3 : 0;
    blob(x, y + 11, 9, 3, 'rgba(0, 0, 0, 0.4)');
    ctx.fillStyle = '#6a4a2e';
    ctx.fillRect(x - 5, y + 6 + Math.max(0, stride), 4, 5 - Math.max(0, stride) / 2);
    ctx.fillRect(x + 1, y + 6 + Math.max(0, -stride), 4, 5 - Math.max(0, -stride) / 2);
    shape(x, y, [[-4, -4], [4, -4], [8, 8], [-8, 8]], '#f3e4bd');
    ctx.fillStyle = '#a8562f';
    ctx.fillRect(x - 6, y + 1, 12, 2);
    blob(x, y - 8, 5, 5, '#c98f62');
    ctx.fillStyle = '#51331d';
    ctx.beginPath();
    ctx.arc(x, y - 9, 5.4, Math.PI, 0);
    ctx.fill();
    blob(x + fx * 11, y + fy * 11, 3, 3, '#ffd97a'); // the promise he holds out
    ctx.globalAlpha = 1;
}

/** Two eyes that look at Christian. They are seen even in the dark. */
function drawEyes(d, gap, top, size) {
    const angle = Math.atan2(player.y - d.y, player.x - d.x);
    for (const side of [-1, 1]) {
        const x = d.x + side * gap;
        const y = d.y + top;
        blob(x, y, size, size, '#fff6d8');
        blob(x + Math.cos(angle) * size * 0.4, y + Math.sin(angle) * size * 0.4, size * 0.5, size * 0.5, '#1b1524');
    }
}

function drawDoubt(d, now) {
    const sway = calm.matches ? 0 : Math.sin(now / 180 + d.speed) * 1.5;
    const { x, y } = d;
    blob(x, y + 12, 10, 3, 'rgba(0, 0, 0, 0.4)');
    if (d.kind === 'fear') {         // a small dark cloud
        for (const [dx, dy, size] of [[-7, 3, 6], [7, 3, 6], [-4, -4, 7], [5, -3, 6], [0, 3, 8]]) blob(x + dx, y + dy + sway / 2, size, size, '#9a8fb3');
    } else if (d.kind === 'worry') { // thin and pointed, leaning as it hurries
        shape(x, y, [[sway * 2, -15], [6, -4], [8, 5], [3, 12], [-3, 12], [-8, 5], [-6, -4]], '#8fbf9a');
    } else if (d.kind === 'murmur') { // low and wide, with an open mouth
        shape(x, y, [[-8, -8], [8, -8], [13, 0], [12, 12], [-12, 12], [-13, 0]], '#7f9fd0');
        blob(x, y + 5, 5, 3 + Math.abs(sway), '#1b1524');
    } else {                         // old: big and square, with a heavy brow
        shape(x, y, [[-8, -14], [8, -14], [13, -7], [13, 6], [9, 13], [-9, 13], [-13, 6], [-13, -7]], d.hits > 1 ? '#c07f8f' : '#8a6d78');
    }
}

function drawDoubtEyes(d) {
    if (d.kind === 'old') {
        drawEyes(d, 5, -2, 3.4);
        ctx.fillStyle = '#3b2630';
        ctx.fillRect(d.x - 10, d.y - 8, 20, 3);
    } else {
        drawEyes(d, 4, d.kind === 'murmur' ? -3 : -4, d.kind === 'worry' ? 2.4 : 3);
    }
}

function drawGiant(now) {
    const { x } = giant;
    const y = giant.y + (calm.matches ? 0 : Math.sin(now / 160) * 2);
    blob(x, y + 20, 17, 4, 'rgba(0, 0, 0, 0.45)');
    shape(x, y, [[-12, -8], [12, -8], [18, 20], [-18, 20]], '#5b2f3c');
    shape(x, y, [[-4, -8], [4, -8], [6, 20], [-6, 20]], '#7d4453');
    blob(x, y - 12, 11, 11, '#b98d74');
    shape(x, y, [[-11, -11], [11, -11], [7, 3], [0, 8], [-7, 3]], '#4a4350'); // the beard
    ctx.fillStyle = '#2b2430';
    ctx.fillRect(x - 11, y - 23, 22, 6);
    ctx.fillRect(x - 9, y - 17, 7, 2);
    ctx.fillRect(x + 2, y - 17, 7, 2);
    drawEyes({ x, y }, 5, -13, 2.6);
}

function drawShots() {
    for (const s of shots) {
        const promise = s.owner === 'promise';
        const speed = Math.hypot(s.vx, s.vy) || 1;
        const tail = promise ? 14 : 9;
        ctx.strokeStyle = promise ? 'rgba(255, 217, 122, 0.55)' : 'rgba(255, 112, 88, 0.6)';
        ctx.lineWidth = promise ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - (s.vx / speed) * tail, s.y - (s.vy / speed) * tail);
        ctx.stroke();
        if (promise) blob(s.x, s.y, 4, 4, '#fff0b8');
        else shape(s.x, s.y, [[0, -4], [4, 0], [0, 4], [-4, 0]], '#ff8a70');
    }
}

function drawDark() {
    const dark = ctx.createRadialGradient(player.x, player.y, LIT * 0.35, player.x, player.y, LIT);
    dark.addColorStop(0, 'rgba(10, 8, 16, 0)');
    dark.addColorStop(1, 'rgba(10, 8, 16, 0.88)');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawPuffs() {
    for (const p of puffs) {
        ctx.globalAlpha = Math.max(0, p.left * 1.6);
        blob(p.x, p.y, 4, 4, p.color);
    }
    ctx.globalAlpha = 1;
}

function drawWarning(now) {
    if (state !== 'running' || giant || !warned) return;
    ctx.globalAlpha = calm.matches ? 1 : 0.7 + 0.3 * Math.sin(now / 130);
    ctx.fillStyle = '#ffd97a';
    ctx.strokeStyle = '#1b1524';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    // Above or below the middle, whichever he is not in.
    const y = player.y < HEIGHT / 2 ? HEIGHT - 48 : 56;
    ctx.strokeText('Giant Despair is coming', WIDTH / 2, y);
    ctx.fillText('Giant Despair is coming', WIDTH / 2, y);
    ctx.globalAlpha = 1;
}

function draw(now = 0) {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    drawFloor();
    drawWalls();
    drawDoors();
    for (const d of doubts) drawDoubt(d, now);
    if (CHAMBERS[room].dark) {
        drawDark();
        drawDoors(); // the ways out still show
    }
    for (const d of doubts) drawDoubtEyes(d);
    drawShots();
    drawChristian(now);
    if (giant) drawGiant(now);
    drawPuffs();
    drawWarning(now);
}
