// Proud Waves: everything on the canvas. Drawn in the board's own 600x450 units and
// scaled to the canvas, which ui.js sizes to the screen.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const CELL = 15;
const WIDE = COLS * CELL;
const TALL = ROWS * CELL;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Numbers from 0 to 1 that come out the same each time, for laying out scenery. */
function scatter(seed) {
    let n = seed * 7919 + 17;
    return () => {
        n = (n * 1103515245 + 12345) % 2147483648;
        return n / 2147483648;
    };
}

function oval(c, x, y, rx, ry, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
}

const disc = (c, x, y, r, colour) => oval(c, x, y, r, r, colour);

// --- scenery ---------------------------------------------------------------

function paintSea(c, { sea: [deep, shallow] }, seed) {
    const r = scatter(seed);
    c.fillStyle = deep;
    c.fillRect(0, 0, WIDE, TALL);
    for (let i = 0; i < 26; i++) {
        const [x, y, size] = [r() * WIDE, r() * TALL, 40 + r() * 70];
        const glow = c.createRadialGradient(x, y, 0, x, y, size);
        glow.addColorStop(0, `${shallow}66`);
        glow.addColorStop(1, `${shallow}00`);
        c.fillStyle = glow;
        c.fillRect(x - size, y - size, size * 2, size * 2);
    }
}

function paintRipples(c, _, seed) {
    const r = scatter(seed + 50);
    c.strokeStyle = 'rgba(255,255,255,0.13)';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
        const [x, y, size] = [r() * WIDE, r() * TALL, 5 + r() * 8];
        c.beginPath();
        c.moveTo(x - size, y);
        c.quadraticCurveTo(x - size / 2, y - 4, x, y);
        c.quadraticCurveTo(x + size / 2, y + 4, x + size, y);
        c.stroke();
    }
}

/** The land that was dry to begin with: sand, pebbles and tufts of grass. */
function paintSand(c, _, seed) {
    const r = scatter(seed + 90);
    c.fillStyle = '#d9bd85';
    c.fillRect(0, 0, WIDE, TALL);
    for (let i = 0; i < 900; i++) {
        disc(c, r() * WIDE, r() * TALL, 0.6 + r() * 1.1, ['#c5a56b', '#ecd6a6', '#b08f5b'][Math.floor(r() * 3)]);
    }
    c.lineWidth = 1.3;
    c.strokeStyle = '#8a8d4a';
    for (let i = 0; i < 160; i++) {
        const [x, y] = [r() * WIDE, r() * TALL];
        c.beginPath();
        for (const lean of [-3, 0, 3]) { c.moveTo(x, y); c.lineTo(x + lean, y - 5); }
        c.stroke();
    }
}

const PLOT = 45; // three cells

/** What grows on claimed land, one plot at a time: each paints a PLOT-wide square at 0, 0. */
const CROPS = {
    pasture(c, r) {
        c.fillStyle = '#6fa84f';
        c.fillRect(0, 0, PLOT, PLOT);
        for (let i = 0; i < 9; i++) oval(c, r() * 41 + 2, r() * 41 + 2, 2.4, 1.2, '#83bb5e');
        if (r() < 0.55) {
            const [x, y] = [12 + r() * 18, 14 + r() * 16];
            oval(c, x + 1, y + 4, 7, 2.5, 'rgba(0,0,0,0.2)');
            oval(c, x, y, 6.5, 4.5, '#f7f3e6');
            disc(c, x + 6, y - 1.5, 2.4, '#4d4238');
        }
    },
    wheat(c, r) {
        c.fillStyle = '#d2a63c';
        c.fillRect(0, 0, PLOT, PLOT);
        c.strokeStyle = '#f0cf6b';
        c.lineWidth = 1.5;
        c.beginPath();
        for (let y = 7; y < PLOT; y += 7.5) {
            for (let x = 4; x < PLOT; x += 5) {
                c.moveTo(x, y);
                c.lineTo(x + 1.5 * r(), y - 5);
            }
        }
        c.stroke();
    },
    vines(c) {
        c.fillStyle = '#8b7443';
        c.fillRect(0, 0, PLOT, PLOT);
        for (let y = 8; y < PLOT; y += 14) {
            for (let x = 5; x < PLOT; x += 9) {
                disc(c, x, y, 4.8, '#4f8a3c');
                disc(c, x - 1, y - 1.5, 2.6, '#76ad52');
                disc(c, x + 2, y + 2.5, 1.7, '#6b3b7f');
            }
        }
    },
    palms(c, r) {
        c.fillStyle = '#7bab55';
        c.fillRect(0, 0, PLOT, PLOT);
        for (const [x, y] of [[13 + r() * 4, 16], [31, 30 + r() * 4]]) {
            oval(c, x + 4, y + 11, 8, 2.6, 'rgba(0,0,0,0.2)');
            c.fillStyle = '#855d35';
            c.fillRect(x - 1.3, y, 2.6, 11);
            c.strokeStyle = '#2f7438';
            c.lineWidth = 2.6;
            c.beginPath();
            for (let k = 0; k < 7; k++) {
                const a = (k / 7) * Math.PI * 2;
                c.moveTo(x, y);
                c.quadraticCurveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 4 - 4, x + Math.cos(a) * 10, y + Math.sin(a) * 7 + 1);
            }
            c.stroke();
        }
    },
    houses(c, r) {
        c.fillStyle = '#9aa75c';
        c.fillRect(0, 0, PLOT, PLOT);
        for (const [x, y, w] of [[5, 7, 14], [25, 13 + r() * 4, 14], [9, 27, 17]]) {
            c.fillStyle = 'rgba(0,0,0,0.2)';
            c.fillRect(x + 2, y + 3, w, 11);
            c.fillStyle = '#efe0bd';
            c.fillRect(x, y, w, 11);
            c.fillStyle = '#cdb78a';
            c.fillRect(x, y, w, 3);
            c.fillStyle = '#6b4f33';
            c.fillRect(x + w / 2 - 1.5, y + 6, 3, 5);
        }
    },
};

function paintFields(c, { crops }, seed) {
    const r = scatter(seed + 200);
    for (let row = 0; row * PLOT < TALL; row++) {
        for (let col = 0; col * PLOT < WIDE; col++) {
            c.save();
            c.translate(col * PLOT, row * PLOT);
            c.beginPath();
            c.rect(0, 0, PLOT, PLOT);
            c.clip();
            CROPS[crops[(col + row * 3) % crops.length]](c, r);
            c.restore();
        }
    }
}

// --- the ground, kept as a picture -----------------------------------------

// Painting the scenery is slow, so each kind is painted once for a coast, and the land is
// put together from them only when some is gained.
const scenery = { key: '' };
const ground = { key: '', picture: document.createElement('canvas') };

function layer(paint) {
    const picture = document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    const c = picture.getContext('2d');
    c.scale(canvas.width / WIDE, canvas.height / TALL);
    paint(c, COASTS[coast - 1], coast);
    return picture;
}

/** A path round every cell that passes the test, a run of cells at a time. */
function cellPath(is) {
    const path = new Path2D();
    for (let y = 0; y < grid.length; y++) {
        for (let x = 0; x < grid[0].length; x++) {
            if (!is(x, y)) continue;
            const from = x;
            while (x + 1 < grid[0].length && is(x + 1, y)) x++;
            path.rect(from * CELL, y * CELL, (x + 1 - from) * CELL, CELL);
        }
    }
    return path;
}

/** The line where land meets water. */
function shorePath() {
    const path = new Path2D();
    const isLand = (x, y) => cell(x, y) === TILE.LAND;
    for (let y = 0; y < grid.length; y++) {
        for (let x = 0; x < grid[0].length; x++) {
            if (isLand(x, y) !== isLand(x + 1, y)) {
                path.moveTo((x + 1) * CELL, y * CELL);
                path.lineTo((x + 1) * CELL, (y + 1) * CELL);
            }
            if (isLand(x, y) !== isLand(x, y + 1)) {
                path.moveTo(x * CELL, (y + 1) * CELL);
                path.lineTo((x + 1) * CELL, (y + 1) * CELL);
            }
        }
    }
    return path;
}

/** All the land, on a clear background. */
function groundPicture() {
    const scene = `${coast},${canvas.width}`;
    if (scenery.key !== scene) {
        Object.assign(scenery, {
            key: scene, sea: layer(paintSea), ripples: layer(paintRipples), sand: layer(paintSand), fields: layer(paintFields),
        });
    }
    const key = `${scene},${groundVersion}`;
    if (ground.key === key) return ground.picture;
    ground.key = key;

    const { picture } = ground;
    picture.width = canvas.width; // this clears it too
    picture.height = canvas.height;
    const c = picture.getContext('2d');
    c.scale(canvas.width / WIDE, canvas.height / TALL);
    const isLand = (x, y) => grid[y][x] === TILE.LAND;
    const land = cellPath(isLand);
    const shore = shorePath();
    c.lineCap = c.lineJoin = 'round';

    // Shallows, then foam, then the side of the land, which stands a little above the water.
    c.strokeStyle = 'rgba(190,240,240,0.28)';
    c.lineWidth = 13;
    c.stroke(shore);
    c.save();
    c.translate(0, 4);
    c.fillStyle = '#7d6138';
    c.fill(land);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 2;
    c.stroke(shore);
    c.restore();

    for (const [image, path] of [
        [scenery.sand, cellPath((x, y) => isLand(x, y) && native[y][x])],
        [scenery.fields, cellPath((x, y) => isLand(x, y) && !native[y][x])],
    ]) {
        c.save();
        c.clip(path);
        c.drawImage(image, 0, 0, WIDE, TALL);
        c.restore();
    }
    c.strokeStyle = '#f6e6bd';
    c.lineWidth = 2;
    c.stroke(shore);
    return picture;
}

// --- what moves ------------------------------------------------------------

/** The middle of a builder or wave, part of the way from its last cell to this one. */
function placeOf(thing, part) {
    return [
        (thing.fromX + (thing.x - thing.fromX) * part + 0.5) * CELL,
        (thing.fromY + (thing.y - thing.fromY) * part + 0.5) * CELL,
    ];
}

/** The bank: rough stones, standing clear of the water. */
function drawBank() {
    if (!drawing) return;
    const isBank = (x, y) => grid[y][x] === TILE.BANK;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    const path = cellPath(isBank);
    ctx.fill(path);
    ctx.stroke(path);
    grid.forEach((row, y) => row.forEach((t, x) => {
        if (t !== TILE.BANK) return;
        const r = scatter(x * 31 + y * 57);
        for (const [dx, dy] of [[4, 4], [11, 5], [5, 11], [11, 11]]) {
            const [sx, sy, size] = [x * CELL + dx, y * CELL + dy, 3.6 + r()];
            oval(ctx, sx, sy + 1.5, size, size * 0.9, '#5d4a37');
            oval(ctx, sx, sy, size, size * 0.85, ['#c9ae86', '#b0936c', '#ddc79f'][Math.floor(r() * 3)]);
        }
    }));
}

/** A breaker, curling over the way it runs. */
function drawWave(w, part, now) {
    const [x, y] = placeOf(w, part);
    const swell = calm.matches ? 0 : Math.sin(now / 160 + w.x) * 0.06;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w.dx * (1.25 + swell), 1.25 - swell);
    oval(ctx, 0, 6.5, 13, 3.6, 'rgba(0,20,40,0.45)');
    ctx.beginPath();
    ctx.moveTo(-12, 6);
    ctx.bezierCurveTo(-8, 3, -7, -10, 2, -10);
    ctx.bezierCurveTo(9, -10, 12, -4, 8, 1);
    ctx.bezierCurveTo(8, -4, 2, -5, 1, -1);
    ctx.bezierCurveTo(0, 3, 5, 6, 12, 6);
    ctx.closePath();
    ctx.fillStyle = '#58d3e6';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#1590b5';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.quadraticCurveTo(-4, -6, 2, -7);
    ctx.stroke();
    for (const [fx, fy, size] of [[8, 1, 2.3], [10.5, -2.5, 1.9], [-10, 6.5, 1.9], [0, 7, 2], [6, 7, 2.2], [11, 6, 1.9]]) disc(ctx, fx, fy, size, '#ffffff');
    ctx.restore();
}

function drawBuilder(part, now) {
    // Kept a little way in, or the border would cut off the builder's head.
    const [px, py] = placeOf(player, part);
    const x = Math.min(WIDE - 13, Math.max(13, px));
    const y = Math.min(TALL - 13, Math.max(13, py));
    const beat = calm.matches ? 0 : Math.sin(now / 200);
    ctx.strokeStyle = 'rgba(40,20,0,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 13 + beat, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    oval(ctx, x, y + 8, 7, 2.6, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = '#b5352b';                 // robe
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 3);
    ctx.lineTo(x + 3, y - 3);
    ctx.lineTo(x + 7, y + 8);
    ctx.lineTo(x - 7, y + 8);
    ctx.fill();
    ctx.fillStyle = '#f3d27a';
    ctx.fillRect(x - 5, y + 1.5, 10, 1.8);
    disc(ctx, x, y - 6, 4.8, '#f8efdc');       // head covering
    disc(ctx, x, y - 5, 3, '#a8744c');
    oval(ctx, x + 6, y + 1, 3.6, 3, '#8d7454'); // the next stone
}

/** How much is claimed, along the top edge, with a mark at what is needed. */
function drawProgress() {
    const span = WIDE - CELL * 2;
    ctx.fillStyle = 'rgba(40,24,4,0.75)';
    ctx.fillRect(CELL, 1.5, span, 5);
    ctx.fillStyle = '#ffd75e';
    ctx.fillRect(CELL, 1.5, span * Math.min(1, claimedPercent() / 100), 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(CELL + span * (TARGET_PERCENT / 100) - 1, 0, 2, 8);
}

/** Paints the board. `part` is how far the clock is from the last tick to the next, 0 to 1. */
function draw(now, part = 1) {
    const land = groundPicture();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scenery.sea, 0, 0);
    // The ripples slide under the border, which hides their ends.
    ctx.drawImage(scenery.ripples, calm.matches ? 0 : Math.round(Math.sin(now / 1900) * canvas.width * 0.012), 0);
    ctx.drawImage(land, 0, 0);
    ctx.scale(canvas.width / WIDE, canvas.height / TALL);
    drawProgress();
    if (claimFlash) {
        const fresh = new Set(claimFlash.cells.map(([x, y]) => y * COLS + x));
        ctx.fillStyle = `rgba(255,246,190,${(Math.max(0, claimFlash.left) / FLASH) * 0.7})`;
        ctx.fill(cellPath((x, y) => fresh.has(y * COLS + x)));
    }
    drawBank();
    for (const w of waves) drawWave(w, part, now);
    if (state !== 'idle') drawBuilder(part, now);
    if (lossFlash > 0) {
        ctx.fillStyle = `rgba(200,40,30,${(lossFlash / FLASH) * 0.35})`;
        ctx.fillRect(0, 0, WIDE, TALL);
    }
}
