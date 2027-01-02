// Promised Land: everything on the canvas. Drawn in the field's own 600x600 units and
// scaled to the canvas, which ui.js sizes to the screen.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const FIELD = GRID_W * CELL;

const COL = {
    edge: '#8a5f30',
    post: '#f3dca6',
    fence: '#ffffff',
    slowFence: '#ffd75e',
    fire: '#ff7a3c',
    dust: '#efe3c8',
    fox: '#f9822b',
};

/** Numbers from 0 to 1 that come out the same each time, for laying out scenery. */
function scatter(seed) {
    let n = seed * 7919 + 17;
    return () => {
        n = (n * 1103515245 + 12345) % 2147483648;
        return n / 2147483648;
    };
}

function disc(c, x, y, r, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
}

function oval(c, x, y, rx, ry, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
}

// --- scenery ---------------------------------------------------------------

/** The land before it is claimed: bare ground, stones and thorns. */
function paintWilderness(c, land, seed) {
    const r = scatter(seed);
    c.fillStyle = land.soil;
    c.fillRect(0, 0, FIELD, FIELD);
    for (let i = 0; i < 70; i++) {
        oval(c, r() * FIELD, r() * FIELD, 20 + r() * 50, 8 + r() * 18, r() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,225,170,0.05)');
    }
    for (let i = 0; i < 90; i++) {
        const [x, y, size] = [r() * FIELD, r() * FIELD, 1.5 + r() * 3];
        oval(c, x, y + size * 0.5, size * 1.2, size * 0.6, 'rgba(0,0,0,0.25)');
        oval(c, x, y, size, size * 0.75, 'rgba(214,190,150,0.35)');
    }
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(160,150,90,0.4)';
    for (let i = 0; i < 60; i++) {
        const [x, y] = [r() * FIELD, r() * FIELD];
        c.beginPath();
        for (const lean of [-5, -2, 2, 5]) {
            c.moveTo(x, y);
            c.lineTo(x + lean, y - 5 - r() * 3);
        }
        c.stroke();
    }
}

const PLOT = 50;

const CROPS = {
    pasture(c, x, y, r) {
        c.fillStyle = '#3f8a3c';
        c.fillRect(x, y, PLOT, PLOT);
        c.strokeStyle = 'rgba(190,230,120,0.45)';
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 0; i < 9; i++) {
            const [tx, ty] = [x + 4 + r() * (PLOT - 8), y + 6 + r() * (PLOT - 10)];
            c.moveTo(tx - 2, ty - 4);
            c.lineTo(tx, ty);
            c.lineTo(tx + 2, ty - 4);
        }
        c.stroke();
        if (r() < 0.55) {
            const [sx, sy] = [x + 14 + r() * 20, y + 14 + r() * 20];
            oval(c, sx, sy, 6, 4.2, '#f7f2e4');
            disc(c, sx + 6, sy - 1, 2.2, '#4a3a30');
        }
    },
    wheat(c, x, y) {
        c.fillStyle = '#b98f2f';
        c.fillRect(x, y, PLOT, PLOT);
        c.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
            c.strokeStyle = i % 2 ? '#dcb448' : '#cfa33c';
            c.beginPath();
            c.moveTo(x, y + 3 + i * 6.25);
            for (let k = 1; k <= 10; k++) c.lineTo(x + k * 5, y + 3 + i * 6.25 + (k % 2 ? -1.5 : 0));
            c.stroke();
        }
    },
    vines(c, x, y, r) {
        c.fillStyle = '#5c6a2c';
        c.fillRect(x, y, PLOT, PLOT);
        for (let row = 0; row < 4; row++) {
            const ry = y + 7 + row * 12.5;
            for (let k = 0; k < 7; k++) {
                disc(c, x + 4 + k * 7, ry, 4, k % 2 ? '#3c8c3a' : '#469c42');
                if (r() < 0.5) disc(c, x + 5 + k * 7, ry + 3, 2, '#7d3f92');
            }
        }
    },
    olives(c, x, y) {
        c.fillStyle = '#4d7f3a';
        c.fillRect(x, y, PLOT, PLOT);
        for (const [dx, dy] of [[13, 15], [37, 13], [14, 38], [38, 37]]) {
            oval(c, x + dx + 2, y + dy + 6, 9, 4, 'rgba(0,0,0,0.22)');
            c.fillStyle = '#6b4a2b';
            c.fillRect(x + dx - 1.5, y + dy, 3, 7);
            disc(c, x + dx - 3, y + dy - 1, 6, '#7fa35c');
            disc(c, x + dx + 3, y + dy - 2, 6, '#90b46b');
        }
    },
    palms(c, x, y) {
        c.fillStyle = '#4f9245';
        c.fillRect(x, y, PLOT, PLOT);
        for (const [dx, dy] of [[15, 18], [36, 32]]) {
            c.strokeStyle = '#7a5530';
            c.lineWidth = 3;
            c.beginPath();
            c.moveTo(x + dx, y + dy + 12);
            c.quadraticCurveTo(x + dx + 3, y + dy + 4, x + dx, y + dy);
            c.stroke();
            c.strokeStyle = '#a5d160';
            c.lineWidth = 2.5;
            for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2;
                c.beginPath();
                c.moveTo(x + dx, y + dy);
                c.quadraticCurveTo(x + dx + Math.cos(a) * 7, y + dy + Math.sin(a) * 5 - 5, x + dx + Math.cos(a) * 11, y + dy + Math.sin(a) * 8 + 2);
                c.stroke();
            }
        }
    },
    houses(c, x, y) {
        c.fillStyle = '#8f8a54';
        c.fillRect(x, y, PLOT, PLOT);
        for (const [dx, dy, w] of [[6, 8, 17], [29, 14, 15], [13, 30, 20]]) {
            c.fillStyle = 'rgba(0,0,0,0.25)';
            c.fillRect(x + dx + 2, y + dy + 2, w, 13);
            c.fillStyle = '#e9d5ae';
            c.fillRect(x + dx, y + dy, w, 13);
            c.fillStyle = '#c9ae80';
            c.fillRect(x + dx, y + dy + 7, w, 6);
            c.fillStyle = '#5b4126';
            c.fillRect(x + dx + w / 2 - 2, y + dy + 8, 4, 5);
        }
    },
};

/** The same land once it is claimed: fields, trees and a few houses. */
function paintSettled(c, land, seed) {
    const r = scatter(seed + 50);
    for (let y = 0; y < FIELD; y += PLOT) {
        for (let x = 0; x < FIELD; x += PLOT) {
            const crop = r() < 0.07 ? 'houses' : land.crops[Math.floor(r() * land.crops.length)];
            c.save();
            c.beginPath();
            c.rect(x, y, PLOT, PLOT);
            c.clip();
            CROPS[crop](c, x, y, r);
            c.restore();
        }
    }
    c.strokeStyle = 'rgba(40,50,20,0.35)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let at = PLOT; at < FIELD; at += PLOT) {
        c.moveTo(at, 0); c.lineTo(at, FIELD);
        c.moveTo(0, at); c.lineTo(FIELD, at);
    }
    c.stroke();
}

function paintWater(c, seed) {
    const r = scatter(seed + 90);
    c.fillStyle = '#2b6f9e';
    c.fillRect(0, 0, FIELD, FIELD);
    c.strokeStyle = 'rgba(190,228,245,0.5)';
    c.lineWidth = 1.5;
    for (let i = 0; i < 220; i++) {
        const [x, y, w] = [r() * FIELD, r() * FIELD, 5 + r() * 9];
        c.beginPath();
        c.moveTo(x - w, y);
        c.quadraticCurveTo(x - w / 2, y - 3, x, y);
        c.quadraticCurveTo(x + w / 2, y + 3, x + w, y);
        c.stroke();
    }
}

function paintRock(c, seed) {
    const r = scatter(seed + 130);
    c.fillStyle = '#77695a';
    c.fillRect(0, 0, FIELD, FIELD);
    for (let y = 8; y < FIELD + 20; y += 15) {
        for (let x = (y % 2) * 8; x < FIELD + 20; x += 24) {
            const [px, py, h] = [x + r() * 10, y + r() * 6, 13 + r() * 9];
            c.fillStyle = '#9a8b78';
            c.beginPath();
            c.moveTo(px - 13, py); c.lineTo(px - 1, py - h); c.lineTo(px + 2, py);
            c.fill();
            c.fillStyle = '#5d5146';
            c.beginPath();
            c.moveTo(px + 2, py); c.lineTo(px - 1, py - h); c.lineTo(px + 14, py);
            c.fill();
        }
    }
}

// --- the ground, kept as a picture -----------------------------------------

// Painting the scenery is slow, so each kind is painted once for a land, and the
// ground is put together from them only when something is claimed.
const scenery = { key: '', wild: null, settled: null, water: null, rock: null };
const ground = { key: '', picture: document.createElement('canvas') };

function layer(size, paint) {
    const picture = document.createElement('canvas');
    picture.width = picture.height = size;
    const c = picture.getContext('2d');
    c.scale(size / FIELD, size / FIELD);
    paint(c);
    return picture;
}

/** A path round every cell that passes the test, a run of cells at a time. */
function cellPath(is) {
    const path = new Path2D();
    for (let y = 0; y < GRID_H; y++) {
        for (let x = 0; x < GRID_W; x++) {
            if (!is(y * GRID_W + x)) continue;
            const from = x;
            while (x + 1 < GRID_W && is(y * GRID_W + x + 1)) x++;
            path.rect(from * CELL, y * CELL, (x + 1 - from) * CELL, CELL);
        }
    }
    return path;
}

/** The line between owned and open ground, which the marker and the foxes walk. */
function edgePath() {
    const path = new Path2D();
    for (let y = 0; y <= GRID_H; y++) {
        for (let x = 0; x <= GRID_W; x++) {
            for (const [dx, dy] of [[1, 0], [0, 1]]) {
                if (!isBorderEdge(x, y, dx, dy)) continue;
                path.moveTo(x * CELL, y * CELL);
                path.lineTo((x + dx) * CELL, (y + dy) * CELL);
            }
        }
    }
    return path;
}

function groundPicture() {
    const size = canvas.width;
    const scene = `${level},${size}`;
    if (scenery.key !== scene) {
        const land = LANDS[level - 1];
        scenery.key = scene;
        scenery.wild = layer(size, (c) => paintWilderness(c, land, level));
        scenery.settled = layer(size, (c) => paintSettled(c, land, level));
        scenery.water = layer(size, (c) => paintWater(c, level));
        scenery.rock = layer(size, (c) => paintRock(c, level));
    }
    const key = `${scene},${groundVersion}`;
    if (ground.key === key) return ground.picture;
    ground.key = key;

    const { picture } = ground;
    if (picture.width !== size) picture.width = picture.height = size;
    const c = picture.getContext('2d');
    c.setTransform(size / FIELD, 0, 0, size / FIELD, 0, 0);
    const lay = (image, path) => {
        c.save();
        if (path) c.clip(path);
        c.drawImage(image, 0, 0, FIELD, FIELD);
        c.restore();
    };
    lay(scenery.wild);
    lay(scenery.settled, cellPath((i) => claimed[i] === 1));
    for (const kind of ['water', 'rock']) {
        const blocks = LANDS[level - 1].ground.filter((g) => g.kind === kind);
        if (!blocks.length) continue;
        const path = new Path2D();
        for (const { rect: [x0, x1, y0, y1] } of blocks) {
            path.rect(x0 * CELL, y0 * CELL, (x1 + 1 - x0) * CELL, (y1 + 1 - y0) * CELL);
        }
        lay(scenery[kind], path);
    }
    const edge = edgePath();
    c.lineCap = 'round';
    c.strokeStyle = COL.edge;
    c.lineWidth = 4;
    c.stroke(edge);
    c.strokeStyle = COL.post;
    c.lineWidth = 2;
    c.stroke(edge);
    return picture;
}

// --- what moves ------------------------------------------------------------

function drawFlashes() {
    for (const f of claimFlash) {
        const cells = new Set(f.cells);
        ctx.fillStyle = `rgba(255, 236, 160, ${Math.max(0, f.life / 0.45) * 0.55})`;
        ctx.fill(cellPath((i) => cells.has(i)));
    }
}

/** How much is claimed, along the top border, with a mark at what is needed. */
function drawProgress() {
    const span = FIELD - CELL * 2;
    const share = Math.min(100, claimedPercent()) / 100;
    ctx.fillStyle = 'rgba(20, 12, 4, 0.8)';
    ctx.fillRect(CELL, 2, span, 5);
    ctx.fillStyle = COL.slowFence;
    ctx.fillRect(CELL, 2, span * share, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(CELL + span * (TARGET_PERCENT / 100) - 1, 0, 2, 9);
}

function strokeLine(points, colour, width) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function drawFence() {
    if (!fence.length) return;
    const points = fencePixels();
    ctx.lineJoin = ctx.lineCap = 'round';
    strokeLine(points, 'rgba(30,16,4,0.75)', 6);
    strokeLine(points, drawMultiplier > 1 ? COL.slowFence : COL.fence, 3);
}

function drawFire(now) {
    if (!fire.active || !fence.length) return;
    const { x, y } = fireLattice();
    const burnt = fence.slice(0, fire.idx + 1).map((p) => ({ x: p.x * CELL, y: p.y * CELL }));
    burnt.push({ x: x * CELL, y: y * CELL });
    strokeLine(burnt, '#3a1a0c', 4);
    const flicker = Math.sin(now / 60) * 1.5;
    disc(ctx, x * CELL, y * CELL, 10 + flicker, 'rgba(255,120,40,0.35)');
    for (const [size, colour] of [[9, COL.fire], [5.5, '#ffd24a']]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(x * CELL, y * CELL - size * 1.5 - flicker);
        ctx.quadraticCurveTo(x * CELL + size, y * CELL - 1, x * CELL, y * CELL + size * 0.6);
        ctx.quadraticCurveTo(x * CELL - size, y * CELL - 1, x * CELL, y * CELL - size * 1.5 - flicker);
        ctx.fill();
    }
}

/** A funnel of dust along the very line that breaks a fence. */
function drawWhirlwind(now) {
    ctx.lineCap = 'round';
    whirlwind.trail.forEach((t, i) => {
        if (i % 4) return;
        strokeLine([{ x: t.x1, y: t.y1 }, { x: t.x2, y: t.y2 }], `rgba(239,227,200,${(i / WIND_TRAIL) * 0.14})`, 9);
    });
    const { p1, p2 } = whirlwind;
    strokeLine([p1, p2], 'rgba(239,227,200,0.45)', 7);
    const rings = 8;
    for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        const x = p1.x + (p2.x - p1.x) * t;
        const y = p1.y + (p2.y - p1.y) * t;
        const size = 4 + t * 9;
        const turn = now / 110 + i * 0.9;
        ctx.strokeStyle = i % 2 ? COL.dust : '#bda67d';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(x, y, size, size * 0.55, 0, turn, turn + 4.2);
        ctx.stroke();
    }
}

function drawFox(f) {
    const { x, y } = foxPos(f);
    ctx.save();
    ctx.translate(x, y);
    if (f.dirx) ctx.scale(f.dirx, 1);
    else ctx.rotate((f.diry * Math.PI) / 2);
    oval(ctx, 0, 0, 11, 8, 'rgba(25,10,0,0.45)');
    oval(ctx, -9, -1, 5.5, 2.8, COL.fox);      // tail
    oval(ctx, -13, -1.5, 2.4, 1.8, '#fff3e2');
    oval(ctx, -1, 0, 7, 4.4, COL.fox);         // body
    ctx.fillStyle = COL.fox;
    ctx.beginPath();                           // head, ears and nose
    ctx.moveTo(3, -7); ctx.lineTo(7, -4); ctx.lineTo(10, -7); ctx.lineTo(10.5, -2);
    ctx.lineTo(14, 2); ctx.lineTo(7, 4); ctx.lineTo(3, 1);
    ctx.fill();
    oval(ctx, 9, 2, 3, 1.5, '#fff3e2');
    disc(ctx, 13.5, 2, 1.2, '#2a1408');
    disc(ctx, 8.5, -1.2, 1.1, '#2a1408');
    ctx.restore();
}

function drawMarker(now) {
    const { x, y } = playerPos();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 12 + Math.sin(now / 200), 0, Math.PI * 2);
    ctx.stroke();
    oval(ctx, x, y + 5, 7, 4, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = '#2f62c9';                 // robe
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y - 3); ctx.lineTo(x + 7, y + 7); ctx.lineTo(x - 7, y + 7);
    ctx.fill();
    disc(ctx, x, y - 5, 5, '#f8efdc');         // head covering
    disc(ctx, x, y - 4, 3, '#b9825a');
    ctx.fillStyle = '#c5402f';
    ctx.fillRect(x - 4, y - 8, 8, 1.8);
}

function draw(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(groundPicture(), 0, 0);
    ctx.scale(canvas.width / FIELD, canvas.height / FIELD);
    drawFlashes();
    drawProgress();
    if (state === 'idle') return;
    drawFence();
    drawFire(now);
    drawWhirlwind(now);
    for (const f of foxes) drawFox(f);
    drawMarker(now);
    if (deathFlash > 0) {
        ctx.fillStyle = `rgba(190, 50, 30, ${deathFlash * 0.5})`;
        ctx.fillRect(0, 0, FIELD, FIELD);
    }
}
