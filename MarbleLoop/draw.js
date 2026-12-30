// Prepare the Way: drawing. Everything is placed in board units; on a tall
// screen the whole board is turned a quarter to the right to fill it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let turned = false;

/** Makes `c` draw in board units, whichever way the board is turned. */
function useBoard(c) {
    if (turned) {
        const s = canvas.width / BOARD_H;
        c.setTransform(0, s, -s, 0, BOARD_H * s, 0);
    } else {
        const s = canvas.width / BOARD_W;
        c.setTransform(s, 0, 0, s, 0, 0);
    }
}

/** Draws at (x, y) the right way up even when the board is turned. */
function upright(c, x, y, paint) {
    c.save();
    c.translate(x, y);
    if (turned) c.rotate(-Math.PI / 2);
    paint(c);
    c.restore();
}

/** From a place on the page to one on the board, and back. */
function boardPoint(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    const fx = (clientX - box.left) / box.width;
    const fy = (clientY - box.top) / box.height;
    return turned ? { x: fy * BOARD_W, y: (1 - fx) * BOARD_H } : { x: fx * BOARD_W, y: fy * BOARD_H };
}

function screenPoint(x, y) {
    const box = canvas.getBoundingClientRect();
    const [fx, fy] = turned ? [1 - y / BOARD_H, x / BOARD_W] : [x / BOARD_W, y / BOARD_H];
    return { x: box.left + fx * box.width, y: box.top + fy * box.height };
}

function disc(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
}

// ---------------------------------------------------------------------------
// The land: painted once for each road and size, then copied every frame
// ---------------------------------------------------------------------------

const land = document.createElement('canvas');
let landKey = '';

function traceRoad(c) {
    c.beginPath();
    for (const p of pathPoints) c.lineTo(p.x, p.y);
}

function paintLand() {
    const key = [level, canvas.width, canvas.height].join();
    if (key === landKey) return;
    landKey = key;
    land.width = canvas.width;
    land.height = canvas.height;
    const c = land.getContext('2d');
    useBoard(c);
    c.fillStyle = roadAt(level).ground;
    c.fillRect(0, 0, BOARD_W, BOARD_H);

    // The same scatter every time for the same road.
    let seed = level * 7919;
    const next = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };
    for (let i = 0; i < 500; i++) {
        c.fillStyle = i % 2 ? 'rgba(255,240,205,0.16)' : 'rgba(60,35,10,0.13)';
        disc(c, next() * BOARD_W, next() * BOARD_H, 0.8 + next() * 2);
        c.fill();
    }
    const clear = (x, y, gap) => Math.hypot(x - launcher.x, y - launcher.y) > 48
        && pathPoints.every((p) => Math.hypot(x - p.x, y - p.y) > gap);
    for (let i = 0; i < 130; i++) {
        const x = 12 + next() * (BOARD_W - 24);
        const y = 12 + next() * (BOARD_H - 24);
        const size = 5 + next() * 5;
        const bush = next() < 0.6;
        if (clear(x, y, 20 + size)) upright(c, x, y, () => (bush ? paintBush(c, size) : paintRock(c, size)));
    }

    c.lineCap = 'round';
    c.lineJoin = 'round';
    traceRoad(c);
    for (const [style, width] of [['rgba(50,28,8,0.28)', MARBLE_D + 14], ['#8a7355', MARBLE_D + 9], ['#e3d3b0', MARBLE_D + 4]]) {
        c.strokeStyle = style;
        c.lineWidth = width;
        c.stroke();
    }
    // Joints between the paving stones.
    c.strokeStyle = 'rgba(110,85,50,0.32)';
    c.lineWidth = 1.2;
    for (let d = 20; d < pathLength - 20; d += 20) {
        const p = pointAt(d);
        const t = tangentAt(d);
        const half = MARBLE_R + 1;
        c.beginPath();
        c.moveTo(p.x - t.y * half, p.y + t.x * half);
        c.lineTo(p.x + t.y * half, p.y - t.x * half);
        c.stroke();
    }
    paintHillside(c);
}

function paintBush(c, size) {
    for (const [dx, dy, r, color] of [[0, 3, 1, 'rgba(40,25,5,0.25)'], [-0.5, 0, 0.7, '#5f7a3a'], [0.5, 0, 0.7, '#547036'], [0, -0.45, 0.75, '#75924a']]) {
        c.fillStyle = color;
        disc(c, dx * size, dy === 3 ? 3 : dy * size, r * size);
        c.fill();
    }
}

function paintRock(c, size) {
    c.fillStyle = 'rgba(40,25,5,0.25)';
    c.beginPath();
    c.ellipse(1, size * 0.5, size, size * 0.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#a89a86';
    c.beginPath();
    c.moveTo(-size, size * 0.5);
    c.lineTo(-size * 0.6, -size * 0.5);
    c.lineTo(size * 0.3, -size * 0.7);
    c.lineTo(size, size * 0.4);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath();
    c.moveTo(-size * 0.6, -size * 0.5);
    c.lineTo(size * 0.3, -size * 0.7);
    c.lineTo(0, 0);
    c.closePath();
    c.fill();
}

/** Where the stones come out: a gap in the rocks. */
function paintHillside(c) {
    const p = pathPoints[0];
    for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        c.fillStyle = i % 2 ? '#7d6c57' : '#93816a';
        disc(c, p.x + Math.cos(a) * 17, p.y + Math.sin(a) * 17, 8);
        c.fill();
    }
    c.fillStyle = '#2e2216';
    disc(c, p.x, p.y, MARBLE_R + 3);
    c.fill();
}

// ---------------------------------------------------------------------------
// The things that move
// ---------------------------------------------------------------------------

/** The city gate, seen from above, with its doors open toward the road. */
function drawGate() {
    const p = pointAt(pathLength);
    const t = tangentAt(pathLength);
    const near = clamp((danger() - 0.75) / 0.25, 0, 1);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(t.y, t.x));
    ctx.fillStyle = '#4b3a28';
    ctx.fillRect(-8, -17, 24, 34);
    ctx.fillStyle = near > 0 ? `rgba(214,48,40,${0.3 + near * 0.6})` : '#f1d27a';
    ctx.fillRect(-4, -12, 16, 24);
    for (const y of [-21, 21]) {
        ctx.fillStyle = '#5c4933';
        ctx.fillRect(-13, y - 9, 30, 18);
        ctx.fillStyle = '#dcc79c';
        ctx.fillRect(-11, y - 7, 26, 14);
        ctx.fillStyle = '#a58d63';
        for (const x of [-11, -1, 9]) ctx.fillRect(x, y - 7, 6, 4);
        for (const x of [-11, -1, 9]) ctx.fillRect(x, y + 3, 6, 4);
    }
    ctx.restore();
}

// Each colour has its own sign, so that nobody needs to tell colours apart.
const SIGNS = [
    (c, r) => { disc(c, 0, 0, r * 0.34); c.fill(); },
    (c, r) => { c.fillRect(-r * 0.5, -r * 0.16, r, r * 0.32); },
    (c, r) => { polygon(c, 3, r * 0.54); c.fill(); },
    (c, r) => { polygon(c, 4, r * 0.52); c.fill(); },
    (c, r) => { for (const x of [-0.3, 0.3]) { disc(c, x * r, 0, r * 0.2); c.fill(); } },
    (c, r) => { disc(c, 0, 0, r * 0.38); c.lineWidth = r * 0.2; c.stroke(); },
];

function polygon(c, sides, r) {
    c.beginPath();
    for (let i = 0; i < sides; i++) {
        const a = -Math.PI / 2 + (i / sides) * Math.PI * 2;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
}

const DARK_SIGN = new Set([3, 5]); // on the yellow and the white stone

function drawMarble(x, y, color, radius = MARBLE_R) {
    upright(ctx, x, y, () => {
        ctx.fillStyle = COLORS[color];
        disc(ctx, 0, 0, radius - 0.5);
        ctx.fill();
        const shade = ctx.createRadialGradient(-radius * 0.35, -radius * 0.45, radius * 0.1, 0, 0, radius);
        shade.addColorStop(0, 'rgba(255,255,255,0.6)');
        shade.addColorStop(0.4, 'rgba(255,255,255,0)');
        shade.addColorStop(1, 'rgba(20,8,0,0.45)');
        ctx.fillStyle = shade;
        ctx.fill();
        ctx.fillStyle = ctx.strokeStyle = DARK_SIGN.has(color) ? '#3a2c17' : '#fff';
        SIGNS[color](ctx, radius);
        ctx.strokeStyle = 'rgba(35,18,4,0.7)';
        ctx.lineWidth = 1.2;
        disc(ctx, 0, 0, radius - 0.5);
        ctx.stroke();
    });
}

/** A marked stone wears a ring and a small badge: bars for rest, arrows for back. */
function drawMark(mark) {
    const radius = MARBLE_R;
    const color = mark === 'rest' ? '#ffffff' : '#ffd84a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    disc(ctx, 0, 0, radius - 1.6);
    ctx.stroke();
    ctx.translate(radius * 0.62, -radius * 0.62);
    ctx.fillStyle = '#2a1a0a';
    disc(ctx, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = color;
    if (mark === 'rest') {
        ctx.fillRect(-3, -3.5, 2.2, 7);
        ctx.fillRect(0.8, -3.5, 2.2, 7);
    } else {
        for (const x of [-4.5, -0.5]) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x + 4, -3.6);
            ctx.lineTo(x + 4, 3.6);
            ctx.fill();
        }
    }
}

function drawSight() {
    const hit = castRay(launcher.angle);
    const dx = Math.cos(launcher.angle);
    const dy = Math.sin(launcher.angle);
    const reach = hit ? Math.hypot(hit.x - launcher.x, hit.y - launcher.y) : 150;
    ctx.save();
    ctx.setLineDash([5, 8]);
    ctx.strokeStyle = 'rgba(60,30,5,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(launcher.x + dx * (LAUNCH_R + 12), launcher.y + dy * (LAUNCH_R + 12));
    ctx.lineTo(launcher.x + dx * reach, launcher.y + dy * reach);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hit) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(60,30,5,0.8)';
        disc(ctx, hit.x, hit.y, MARBLE_R - 1);
        ctx.stroke();
    }
    ctx.restore();
}

function drawLauncher() {
    const { x, y } = launcher;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(40,20,0,0.25)';
    disc(ctx, 2, 3, LAUNCH_R + 6);
    ctx.fill();
    ctx.rotate(launcher.angle);
    ctx.fillStyle = '#6b4524';
    ctx.fillRect(0, -10, LAUNCH_R + 11, 20);
    ctx.fillStyle = '#8f6236';
    ctx.fillRect(0, -6, LAUNCH_R + 11, 12);
    ctx.fillStyle = '#c69a55';
    ctx.fillRect(LAUNCH_R + 5, -11, 6, 22);
    ctx.restore();
    disc(ctx, x, y, LAUNCH_R);
    ctx.fillStyle = '#7d5530';
    ctx.fill();
    ctx.strokeStyle = '#4a2f17';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (state === 'idle') return;
    drawMarble(x, y, launcher.current);
    // The next stone waits behind, where the sight line never crosses it.
    drawMarble(x - Math.cos(launcher.angle) * 29, y - Math.sin(launcher.angle) * 29, launcher.next, MARBLE_R - 4);
}

function drawShow() {
    for (const p of particles) {
        const left = 1 - p.age / p.life;
        ctx.globalAlpha = left;
        ctx.fillStyle = COLORS[p.color];
        disc(ctx, p.x, p.y, 1 + 3 * left);
        ctx.fill();
    }
    for (const p of popups) {
        ctx.globalAlpha = Math.min(1, 2 * (1 - p.age));
        upright(ctx, clamp(p.x, 50, BOARD_W - 50), clamp(p.y, 40, BOARD_H - 20), () => drawText(p.text, 0, -30 * p.age, 20));
    }
    ctx.globalAlpha = 1;
}

function drawText(text, x, y, size) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(45,25,5,0.9)';
    ctx.lineWidth = size / 4;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(text, x, y);
}

// The name of the road, for a moment as it begins.
const BANNER_TIME = 2.2;
const banner = { text: '', left: 0 };

function drawBanner() {
    if (banner.left <= 0) return;
    ctx.globalAlpha = Math.min(1, banner.left * 2);
    // Between the player and the middle of the longer side of the screen.
    upright(ctx, BOARD_W / 2, BOARD_H / 2, () => drawText(banner.text, 0, launcher.y > 300 ? 0 : -52, 26));
    ctx.globalAlpha = 1;
}

function draw() {
    paintLand();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(land, 0, 0);
    useBoard(ctx);
    if (state === 'running') drawSight();
    const shown = chain.filter((m) => m.dist >= 0).map((m) => ({ ...m, ...pointAt(m.dist) }));
    for (const m of shown) drawMarble(m.x, m.y, m.color);
    // Marks go on last, so that no neighbour covers a badge.
    for (const m of shown) if (m.mark) upright(ctx, m.x, m.y, () => drawMark(m.mark));
    drawGate();
    drawLauncher();
    for (const p of projectiles) drawMarble(p.x, p.y, p.color);
    drawShow();
    drawBanner();
}
