// Down in a Basket: the picture. It is drawn in the tower's own units; fitBoard()
// in ui.js decides how many real pixels that comes to.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The stone of each city's wall, dark to light. They take turns.
const STONES = [
    ['#2b2636', '#383145', '#5a4c5e'],
    ['#252b3a', '#303849', '#4d5a6c'],
    ['#33291f', '#41352a', '#6b5744'],
    ['#22302f', '#2d3d3b', '#4a615c'],
];
const GOLD = '#f0b95a';
const ROPE = '#a88c5c';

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

const disc = (x, y, r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
};

/** A doorway with a round top, standing on y. */
function arch(x, y, w, h, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h + w / 2);
    ctx.arc(x + w / 2, y - h + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(x + w, y);
    ctx.fill();
}

function label(text, x, y, size, colour, align = 'center') {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(8, 9, 20, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

/** The floors that are on screen. */
const floorsInView = () =>
    Array.from({ length: FLOORS }, (_, f) => f).filter((f) => floorY(f) + SLAB_H > camY && floorY(f) - FLOOR_H < camY + viewH);

function drawSky() {
    box(0, 0, TOWER_W, floorY(0), '#121634');
    for (let i = 0; i < 40; i++) {
        box((i * 197) % TOWER_W, (i * 31) % 40, i % 5 ? 1 : 2, i % 5 ? 1 : 2, 'rgba(255, 255, 255, 0.6)');
    }
    // The moon goes down as the night runs out.
    const moonY = 16 + (1 - nightLeft / NIGHT) * 50;
    disc(470, moonY, 11, '#f4ecd0');
    disc(475, moonY - 3, 10, '#121634');
}

function drawWall([dark, mid, light]) {
    const top = floorY(0);
    box(0, top, TOWER_W, TOWER_H - top, dark);
    for (let row = Math.max(0, Math.floor((camY - top) / 15)); top + row * 15 < camY + viewH; row++) {
        for (let x = row % 2 ? -22 : 0; x < TOWER_W; x += 44) {
            // A few stones are lighter, always the same ones.
            box(x + 1, top + row * 15 + 1, 42, 13, (x * 7 + row * 13) % 11 < 3 ? mid : 'rgba(255, 255, 255, 0.025)');
        }
    }
    // The battlements along the top.
    for (let x = 0; x < TOWER_W; x += 48) box(x, top - 9, 26, 9, light);
}

function drawShafts() {
    for (const s of shafts) {
        const top = floorY(s.top) - FLOOR_H + SLAB_H;
        const bottom = floorY(s.bottom);
        box(s.x, top, SHAFT_W, bottom - top, 'rgba(8, 9, 20, 0.72)');
        box(s.x, top, 2, bottom - top, 'rgba(255, 255, 255, 0.12)');
        box(s.x + SHAFT_W - 2, top, 2, bottom - top, 'rgba(255, 255, 255, 0.12)');
    }
}

function drawFloors([, , light]) {
    for (const f of floorsInView()) {
        const y = floorY(f);
        // Planks across a shaft, stone everywhere else.
        box(0, y, TOWER_W, SLAB_H, light);
        for (const s of shafts) if (f > s.top && f < s.bottom) box(s.x, y, SHAFT_W, SLAB_H, '#4a3826');
        box(0, y, TOWER_W, 2, 'rgba(255, 255, 255, 0.28)');
        box(0, y + SLAB_H - 2, TOWER_W, 2, 'rgba(0, 0, 0, 0.35)');
    }
}

function drawDoors() {
    const seen = floorsInView();
    for (const d of doors) {
        if (!seen.includes(d.floor)) continue;
        const y = floorY(d.floor);
        const middle = d.x + DOOR_W / 2;
        arch(d.x - 3, y, DOOR_W + 6, DOOR_H + 4, 'rgba(0, 0, 0, 0.45)');
        if (d.kind === 'guard') {
            arch(d.x, y, DOOR_W, DOOR_H, '#3f5f86');
            for (let x = 9; x < DOOR_W; x += 9) box(d.x + x - 1, y - DOOR_H + 9, 2, DOOR_H - 9, 'rgba(8, 12, 26, 0.6)');
            box(d.x, y - 18, DOOR_W, 2, 'rgba(8, 12, 26, 0.6)');
        } else if (d.open) {
            arch(d.x, y, DOOR_W, DOOR_H, '#15121a');
        } else {
            // Lamplight, and a scroll on its two rollers.
            disc(middle, y - 18, 34, 'rgba(240, 185, 90, 0.10)');
            arch(d.x, y, DOOR_W, DOOR_H, '#b8672e');
            arch(d.x + 4, y, DOOR_W - 8, DOOR_H - 4, '#e0963f');
            box(middle - 7, y - 25, 14, 16, '#fff3d6');
            box(middle - 10, y - 27, 20, 4, '#7a4a22');
            box(middle - 10, y - 10, 20, 4, '#7a4a22');
            for (const line of [-20, -17, -14]) box(middle - 4, y + line, 8, 1, '#8a6a48');
        }
    }
}

function drawGate() {
    const y = floorY(FLOORS - 1);
    const open = !scrollsLeft;
    if (open) disc(28, y - 24, 50, 'rgba(140, 230, 160, 0.14)');
    arch(4, y, 48, 46, open ? '#7fd39a' : '#4d3a2a');
    if (open) {
        arch(9, y, 38, 41, '#dff8e2');
    } else {
        for (let x = 12; x < 52; x += 10) box(x, y - 40, 2, 40, 'rgba(0, 0, 0, 0.4)');
        box(4, y - 22, 48, 3, 'rgba(0, 0, 0, 0.4)');
    }
    label('GATE', 28, y - 49, 10, open ? '#a9f0bd' : '#c9c4d8');
}

function drawRopes() {
    baskets.forEach((b, i) => {
        const head = floorY(shafts[i].top) - FLOOR_H + SLAB_H;
        const rim = b.y - 16;
        const middle = b.x + b.w / 2;
        box(b.x, head, b.w, 3, ROPE);
        box(middle - 1, head, 2, Math.max(0, b.y - BASKET_H - head), ROPE);
        shape('rgba(168, 140, 92, 0.9)', [middle, b.y - BASKET_H], [b.x + 5, rim], [b.x + 7, rim], [middle, b.y - BASKET_H + 3], [b.x + b.w - 7, rim], [b.x + b.w - 5, rim]);
    });
}

/** The wicker, drawn over whoever is standing in it. */
function drawBaskets() {
    for (const b of baskets) {
        const rim = b.y - 16;
        shape('#a9763a', [b.x + 3, rim], [b.x + b.w - 3, rim], [b.x + b.w - 8, b.y], [b.x + 8, b.y]);
        for (let row = 0; row < 3; row++) {
            for (let x = b.x + 9 + (row % 2) * 4; x < b.x + b.w - 11; x += 8) box(x, rim + 4 + row * 4, 5, 2, '#d9a55c');
        }
        box(b.x + 2, rim - 1, b.w - 4, 4, '#d9a55c');
    }
}

/** Someone in a robe, drawn from the feet up. A crouch folds the legs away. */
function drawFigure(x, y, h, facing, robe, trim) {
    const standing = h > CROUCH_H;
    const headY = y - h + 6;
    const hem = standing ? y - 4 : y;
    if (standing) {
        box(x - 6, y - 5, 4, 5, '#c98f63');
        box(x + 2, y - 5, 4, 5, '#c98f63');
    }
    shape(robe, [x - 5, headY + 4], [x + 5, headY + 4], [x + 9, hem], [x - 9, hem]);
    box(x - 7, headY + (standing ? 15 : 6), 14, 3, trim);
    disc(x, headY, 6, '#d9a27a');
    box(facing > 0 ? x + 2 : x - 4, headY - 1, 2, 2, '#2a1a10');
}

function drawPlayer() {
    const { x, facing } = player;
    const h = playerHeight();
    const y = player.y - (player.riding >= 0 ? 4 : 0);
    drawFigure(x, y, h, facing, '#efe6cf', '#2f8f8a');
    // A head cloth, down at the back.
    const head = y - h + 6;
    box(x - 7, head - 7, 14, 5, '#2f8f8a');
    box(facing > 0 ? x - 8 : x + 4, head - 4, 4, 10, '#2f8f8a');
    // The next sack of flour, ready in hand.
    if (!player.cooldown) disc(x + facing * 11, y - (player.crouching ? CROUCH_SHOT_H : SHOT_H) + 2, 4, '#fdf8ea');
}

const ROBES = { watch: '#b8433f', runner: '#d9803a', shield: '#7b4a9c' };

function drawGuards() {
    for (const g of guards) {
        if (g.y < camY || g.y - FLOOR_H > camY + viewH) continue;
        const head = g.y - GUARD_H + 6;
        drawFigure(g.x, g.y, GUARD_H, g.facing, ROBES[g.kind], '#3a2430');
        if (g.kind === 'runner') {
            box(g.x - 7, head - 5, 14, 3, '#fff0c8'); // a headband, flying behind
            box(g.facing > 0 ? g.x - 12 : g.x + 6, head - 5, 6, 2, '#fff0c8');
        } else {
            box(g.x - 7, head - 6, 14, 5, '#c9ced8');
            box(g.x - 2, head - 10, 4, 5, ROBES[g.kind]);
        }
        if (g.kind === 'shield') {
            box(g.x + (g.facing > 0 ? 9 : -13), g.y - SHIELD_H, 4, SHIELD_H, '#e2c06a');
            box(g.x + (g.facing > 0 ? 9 : -13), g.y - SHIELD_H / 2 - 1, 4, 2, '#7a5a1c');
        }
        if (g.windup > 0) { // the net, up over his head
            box(g.x + g.facing * 7 - 1, head - 12, 3, 16, '#d9a27a');
            drawNet(g.x + g.facing * 7, head - 13);
            label('!', g.x, head - 22, 14, '#ffd36b');
        }
    }
}

function drawNet(x, y) {
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of [-4, 0, 4]) {
        ctx.moveTo(x - 6, y + d);
        ctx.lineTo(x + 6, y + d);
        ctx.moveTo(x + d, y - 6);
        ctx.lineTo(x + d, y + 6);
    }
    ctx.stroke();
}

function drawThrows() {
    for (const t of throws) {
        if (t.from === 'guard') drawNet(t.x, t.y);
        else disc(t.x, t.y, 4, '#fdf8ea');
    }
}

function drawEffects() {
    for (const e of effects) {
        ctx.globalAlpha = Math.max(0, 1 - e.age);
        if (e.kind === 'points') {
            label(e.text, e.x, e.y - e.age * 14, 13, GOLD);
        } else {
            for (let i = 0; i < 7; i++) {
                const a = (i * Math.PI * 2) / 7;
                const r = 6 + e.age * 20;
                disc(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * 0.7, 7 * (1 - e.age * 0.6), '#fdf8ea');
            }
        }
    }
    ctx.globalAlpha = 1;
}

/** The whole tower down the right edge: scrolls still to find, baskets and the player. */
function drawMap() {
    const x = TOWER_W - 9;
    const at = (y) => 10 + (y / TOWER_H) * (viewH - 20);
    box(x, 10, 4, viewH - 20, 'rgba(8, 9, 20, 0.6)');
    for (const b of baskets) box(x - 1, at(b.y) - 1, 6, 2, ROPE);
    for (const d of doors) if (d.kind === 'scroll' && !d.open) box(x - 2, at(floorY(d.floor)) - 3, 8, 4, GOLD);
    disc(x + 2, at(player.y) - 2, 4, '#ffffff');
}

function drawBanner() {
    if (state !== 'playing' || !bannerTimer) return;
    ctx.globalAlpha = Math.min(1, bannerTimer * 2);
    label(banner, TOWER_W / 2, 92, 30, '#ffe3a6');
    ctx.globalAlpha = 1;
}

function draw() {
    const scale = canvas.width / TOWER_W;
    const stones = STONES[(level - 1) % STONES.length];
    ctx.setTransform(scale, 0, 0, scale, 0, -camY * scale);
    drawSky();
    drawWall(stones);
    drawShafts();
    drawFloors(stones);
    drawDoors();
    drawGate();
    drawRopes();
    if (player.riding >= 0) drawPlayer();
    drawBaskets();
    drawGuards();
    if (player.riding < 0) drawPlayer();
    drawThrows();
    drawEffects();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawMap();
    drawBanner();
}
