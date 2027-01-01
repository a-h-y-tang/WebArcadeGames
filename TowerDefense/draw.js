// Tower Defense: the canvas. Everything is drawn in the map's logical 640 x 480 pixels,
// and nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const INK = '#23190d';
const GOLD = '#ffd25e';
const FONT = '"Segoe UI", system-ui, sans-serif';

/** A number from 0 to 1 that is always the same for the same cell. */
function grain(col, row, salt = 0) {
    const n = Math.sin(col * 127.1 + row * 311.7 + salt * 74.7) * 43758.5453;
    return n - Math.floor(n);
}

function disc(c, x, y, rx, ry = rx, turn = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
}

function line(c, ...points) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
}

// ---------------------------------------------------------------------------
// The ground
// ---------------------------------------------------------------------------

/** A tuft of the crop, in some of the cells where a tower could stand. */
function paintCrop(c, col, row, colour) {
    if (grain(col, row) > 0.42) return;
    const { x, y } = cellCenter(col, row);
    c.strokeStyle = colour;
    c.fillStyle = colour;
    c.globalAlpha = 0.75;
    c.lineWidth = 1.2;
    for (const dx of [-8, 0, 8]) {
        const sway = (grain(col, row, dx + 9) - 0.5) * 5;
        line(c, [x + dx, y + 9], [x + dx + sway, y - 2]);
        disc(c, x + dx + sway, y - 4, 1.9, 3.4);
    }
    c.globalAlpha = 1;
}

const GROUND = {
    rock(c, x, y, col, row) {
        c.fillStyle = 'rgba(0,0,0,0.22)';
        disc(c, x + 1, y + 8, 14, 7);
        for (const [dx, dy, r, colour] of [[-4, 1, 11, '#8b857a'], [5, 4, 9, '#79736a'], [-5, -2, 7, '#a49d90']]) {
            c.fillStyle = colour;
            disc(c, x + dx, y + dy, r, r * 0.8, grain(col, row, r) * 2);
        }
    },
    tree(c, x, y, col, row) {
        c.fillStyle = 'rgba(0,0,0,0.25)';
        disc(c, x + 2, y + 6, 14, 10);
        const r = 12 + grain(col, row) * 3;
        for (const [dx, dy, k, colour] of [[0, 0, 1, '#274f2b'], [-3, -3, 0.72, '#35683a'], [-5, -5, 0.38, '#4b8450']]) {
            c.fillStyle = colour;
            disc(c, x + dx, y + dy, r * k);
        }
    },
    water(c, x, y, col, row) {
        c.fillStyle = '#3d7fa6';
        c.fillRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
        c.strokeStyle = 'rgba(255,255,255,0.28)';
        c.lineWidth = 1.4;
        const at = y - 8 + grain(col, row) * 16;
        line(c, [x - 9, at], [x - 4, at - 3], [x + 1, at], [x + 6, at - 3]);
    },
};

/** The heap of sheaves at the end of the road: what the towers are there to keep. */
function paintHarvest(c) {
    // The last leg runs off the map; the heap stands on its last cell inside.
    const { x, y } = pointAt(pathLength - CELL);
    for (const [dx, dy] of [[-7, -7], [6, -8], [-9, 5], [0, 0], [8, 6]]) {
        c.strokeStyle = '#8a641c';
        c.fillStyle = '#e9c258';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + dx - 6, y + dy - 7);
        c.lineTo(x + dx + 6, y + dy - 7);
        c.lineTo(x + dx + 2, y + dy);
        c.lineTo(x + dx + 5, y + dy + 7);
        c.lineTo(x + dx - 5, y + dy + 7);
        c.lineTo(x + dx - 2, y + dy);
        c.closePath();
        c.fill();
        c.stroke();
        c.strokeStyle = '#a13f2a';
        c.lineWidth = 2;
        line(c, [x + dx - 3, y + dy], [x + dx + 3, y + dy]);
    }
}

function paintRoad(c) {
    c.lineJoin = 'round';
    c.lineCap = 'butt';
    for (const [width, colour] of [[CELL, '#8f7448'], [CELL - 5, '#c6a871']]) {
        c.lineWidth = width;
        c.strokeStyle = colour;
        line(c, ...pathPoints.map((p) => [p.x, p.y]));
    }
    c.lineJoin = 'miter';
    // Faint marks that point the way.
    c.strokeStyle = 'rgba(90,66,32,0.35)';
    c.lineWidth = 2;
    for (let d = CELL * 1.5; d < pathLength - CELL * 2; d += CELL * 3) {
        const { x, y } = pointAt(d);
        const turn = heading(d);
        c.save();
        c.translate(x, y);
        c.rotate(turn);
        line(c, [-3, -5], [3, 0], [-3, 5]);
        c.restore();
    }
}

/** The place in hand without anything that moves. */
function paintPlace(c) {
    const [light, dark, crop] = PLACES[place - 1].look;
    for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
            c.fillStyle = (col + row) % 2 ? dark : light;
            c.fillRect(col * CELL, row * CELL, CELL, CELL);
            if (isOnPath(col, row)) continue;
            const kind = blockedCells.get(cellKey(col, row));
            if (!kind) paintCrop(c, col, row, crop);
        }
    }
    for (const [key, kind] of blockedCells) {
        const [col, row] = key.split(',').map(Number);
        const { x, y } = cellCenter(col, row);
        GROUND[kind](c, x, y, col, row);
    }
    paintRoad(c);
    paintHarvest(c);
}

// The ground is the same in every frame, so it is painted once for each place and size.
const groundLayer = document.createElement('canvas');
let groundKey = '';
function drawGround() {
    const key = [place, canvas.width, canvas.height].join();
    if (key !== groundKey) {
        groundKey = key;
        groundLayer.width = canvas.width;
        groundLayer.height = canvas.height;
        const c = groundLayer.getContext('2d');
        c.scale(canvas.width / CANVAS_W, canvas.height / CANVAS_H);
        paintPlace(c);
    }
    ctx.drawImage(groundLayer, 0, 0, CANVAS_W, CANVAS_H);
}

/** The small map on the menu. */
function drawPreview(target) {
    const c = target.getContext('2d');
    c.setTransform(target.width / CANVAS_W, 0, 0, target.height / CANVAS_H, 0, 0);
    paintPlace(c);
}

// ---------------------------------------------------------------------------
// Towers
// ---------------------------------------------------------------------------

const TOWER_ART = {
    // A square tower with battlements and a drawn bow.
    arrow(c, angle, colour) {
        c.fillStyle = '#a8895a';
        c.fillRect(-12, -12, 24, 24);
        c.fillStyle = '#c9a973';
        c.fillRect(-9, -9, 18, 18);
        c.fillStyle = '#8c6f45';
        for (const a of [-12, -2.5, 7]) {
            c.fillRect(a, -12, 5, 3);
            c.fillRect(a, 9, 5, 3);
        }
        c.rotate(angle);
        c.strokeStyle = '#5a3717';
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(-2, 0, 8, -1.2, 1.2);
        c.stroke();
        c.strokeStyle = colour;
        c.lineWidth = 2;
        line(c, [-7, 0], [10, 0]);
        line(c, [6, -3], [10, 0], [6, 3]);
    },
    // A round tower with a great sling.
    cannon(c, angle, colour) {
        c.fillStyle = '#77695a';
        disc(c, 0, 0, 13);
        c.fillStyle = '#93836f';
        disc(c, 0, 0, 9.5);
        c.rotate(angle);
        c.fillStyle = '#5a3717';
        c.fillRect(-9, -2.5, 20, 5);
        c.fillStyle = colour;
        disc(c, 9, 0, 5);
        c.strokeStyle = INK;
        c.lineWidth = 1;
        c.stroke();
    },
    // A ring of stones with water in it.
    frost(c, angle, colour) {
        c.fillStyle = '#a79d8c';
        disc(c, 0, 0, 13);
        c.strokeStyle = '#7b7264';
        c.lineWidth = 1.2;
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            line(c, [Math.cos(a) * 8, Math.sin(a) * 8], [Math.cos(a) * 13, Math.sin(a) * 13]);
        }
        c.fillStyle = '#2f79a8';
        disc(c, 0, 0, 8.5);
        c.fillStyle = colour;
        disc(c, -2, -2, 4.5, 3, -0.6);
        c.strokeStyle = '#5a3717';
        c.lineWidth = 2.6;
        line(c, [-13, 0], [13, 0]);
    },
};

function drawTower(t) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    disc(ctx, t.x + 2, t.y + 4, 15, 13);
    ctx.save();
    ctx.translate(t.x, t.y);
    TOWER_ART[t.type](ctx, t.angle, TOWER_TYPES[t.type].color);
    ctx.restore();
    // Gold marks, up to four of them, for the level.
    for (let i = 0; i < t.level - 1; i++) {
        ctx.fillStyle = INK;
        ctx.fillRect(t.x - 13 + i * 6.5, t.y + 10, 6, 5);
        ctx.fillStyle = GOLD;
        ctx.fillRect(t.x - 12 + i * 6.5, t.y + 11, 4, 3);
    }
}

/** The pictures on the tower buttons are the towers themselves. */
function drawTowerIcon(target, type) {
    const c = target.getContext('2d');
    c.setTransform(target.width / 32, 0, 0, target.height / 32, target.width / 2, target.height / 2);
    TOWER_ART[type](c, -0.7, TOWER_TYPES[type].color);
}

// ---------------------------------------------------------------------------
// Pests, seen from above and facing along the road
// ---------------------------------------------------------------------------

/** The way the road runs at `d`, as an angle. */
function heading(d) {
    const a = pointAt(d - 1), b = pointAt(d + 1);
    return Math.atan2(b.y - a.y, b.x - a.x);
}

/** A four-footed beast of radius r, facing right. */
function beast(r, colour, stride, { ears = r * 0.22, tail = 0, tusks = false } = {}) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = r * 0.28;
    for (const [x, side, lift] of [[0.45, 1, 1], [0.45, -1, -1], [-0.55, 1, -1], [-0.55, -1, 1]]) {
        const swing = Math.sin(stride) * lift * r * 0.22;
        line(ctx, [x * r, side * r * 0.4], [x * r + swing, side * r * 0.85]);
    }
    ctx.fillStyle = colour;
    if (tail) {
        disc(ctx, -r * 1.35, Math.sin(stride) * r * 0.15, r * tail, r * 0.27);
        ctx.fillStyle = '#fff3e0';
        disc(ctx, -r * 1.85, Math.sin(stride) * r * 0.15, r * 0.2);
        ctx.fillStyle = colour;
    }
    disc(ctx, -r * 0.1, 0, r * 0.95, r * 0.62);
    for (const side of [1, -1]) disc(ctx, r * 0.72, side * r * 0.42, ears);
    disc(ctx, r * 0.85, 0, r * 0.45, r * 0.42);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    disc(ctx, -r * 0.15, 0, r * 0.6, r * 0.22);
    ctx.fillStyle = INK;
    disc(ctx, r * 1.25, 0, r * 0.14);
    if (tusks) {
        ctx.strokeStyle = '#fffbe8';
        ctx.lineWidth = r * 0.14;
        for (const side of [1, -1]) line(ctx, [r * 1.0, side * r * 0.3], [r * 1.35, side * r * 0.42]);
    }
}

const PEST_ART = {
    grunt(r, colour, stride) {
        ctx.strokeStyle = '#5c6a1a';
        ctx.lineWidth = 1.3;
        for (const side of [1, -1]) {
            const kick = Math.sin(stride) * side * 2;
            line(ctx, [-1, side * 2], [-5 + kick, side * 7], [-9, side * 5]);
            line(ctx, [3, side * 2], [6 - kick, side * 6]);
            line(ctx, [7, side], [12, side * 4]);
        }
        ctx.fillStyle = colour;
        disc(ctx, -1, 0, r, r * 0.42);
        disc(ctx, 6, 0, 3.2);
        ctx.fillStyle = '#8a9a26';
        disc(ctx, -3, 0, r * 0.75, r * 0.22);
    },
    runner: (r, colour, stride) => beast(r, colour, stride, { tail: 0.6 }),
    brute: (r, colour, stride) => beast(r, colour, stride, { tusks: true }),
    boss: (r, colour, stride) => beast(r, colour, stride, { ears: r * 0.24 }),
};

function drawCreep(pest) {
    const { radius, color } = CREEP_TYPES[pest.type];
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    disc(ctx, pest.x + 1, pest.y + 3, radius * 1.15, radius * 0.9);
    ctx.save();
    ctx.translate(pest.x, pest.y);
    ctx.rotate(heading(pest.dist));
    PEST_ART[pest.type](radius, color, pest.dist / 4);
    ctx.restore();
    if (pest.slowTimer > 0) { // wet
        ctx.strokeStyle = '#8fd6ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pest.x, pest.y, radius + 2, 0, Math.PI * 2);
        ctx.stroke();
    }
    const w = radius * 2.2;
    const left = Math.max(0, pest.hp / pest.maxHp);
    ctx.fillStyle = INK;
    ctx.fillRect(pest.x - w / 2 - 1, pest.y - radius - 9, w + 2, 5);
    ctx.fillStyle = left > 0.5 ? '#7ddc6a' : left > 0.25 ? '#ffc93d' : '#ff7a5c';
    ctx.fillRect(pest.x - w / 2, pest.y - radius - 8, w * left, 3);
}

// ---------------------------------------------------------------------------
// The mark, and the frame
// ---------------------------------------------------------------------------

function reach(x, y, radius, colour) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.stroke();
}

/** The cell under the mouse, the finger's aim or the arrow keys, and what it would reach. */
function drawMark() {
    const { col, row } = hover;
    if (state !== 'running' || !inGrid(col, row)) return;
    const { x, y } = cellCenter(col, row);
    const tower = towerAt(col, row);
    const def = TOWER_TYPES[selectedType];
    const free = isBuildable(col, row);

    if (tower) reach(x, y, towerRange(tower), GOLD);
    else if (free) reach(x, y, def.range * CELL, gold >= def.cost ? '#ffffff' : '#ffb09c');
    if (!tower) {
        ctx.fillStyle = free && gold >= def.cost ? 'rgba(255,255,255,0.3)' : 'rgba(200,40,20,0.35)';
        ctx.fillRect(col * CELL, row * CELL, CELL, CELL);
    }
    if (selection || keyAim) {
        // Said plainly, as a fingertip may be over it.
        ctx.save();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
        ctx.restore();
    }
}

/** The line across the top of the board between waves. */
function buildBannerText() {
    const send = touchBuild ? 'tap Send Wave' : 'press Space to send';
    return `Wave ${wave} of ${MAX_WAVES}: ${WAVE_NAMES[wave - 1]} · ${send}`;
}

function draw() {
    ctx.setTransform(VIEW.scale, 0, 0, VIEW.scale, 0, 0);
    drawGround();
    drawMark();
    for (const t of towers) drawTower(t);
    for (const pest of creeps) drawCreep(pest);

    for (const p of projectiles) {
        ctx.fillStyle = INK;
        disc(ctx, p.x, p.y, p.splash > 0 ? 6 : 4);
        ctx.fillStyle = p.color;
        disc(ctx, p.x, p.y, p.splash > 0 ? 4.5 : 2.8);
    }
    for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life / 0.35);
        ctx.fillStyle = '#fff0b8';
        ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    if (state !== 'running') return;
    if (!waveActive) {
        ctx.fillStyle = 'rgba(30,20,8,0.72)';
        ctx.fillRect(0, 0, CANVAS_W, 26);
        ctx.fillStyle = GOLD;
        ctx.font = `600 14px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(buildBannerText(), CANVAS_W / 2, 18);
    }
    if (speedMult !== 1) { // easy to leave on by mistake
        ctx.fillStyle = INK;
        ctx.fillRect(CANVAS_W - 44, CANVAS_H - 24, 40, 20);
        ctx.fillStyle = GOLD;
        ctx.font = `bold 13px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('▶▶ 2×', CANVAS_W - 24, CANVAS_H - 9);
    }
}
