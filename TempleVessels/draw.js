// Temple Vessels: the picture. Reads the state, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let viewCols = COLS; // how many columns the board has room for: set by fitBoard()
let camX = 0;        // the column at its left edge

// wall is the far wall, joint the lines in it; brick, mortar and lit the brickwork.
const LOOKS = {
    clay: { wall: ['#33212b', '#170e16'], joint: '#ffffff08', brick: '#a85a34', mortar: '#6b3620', lit: '#c97a4e' },
    sand: { wall: ['#3a2e22', '#17120e'], joint: '#ffffff08', brick: '#bd8a4c', mortar: '#7b552b', lit: '#dcae70' },
    blue: { wall: ['#17263f', '#0a111f'], joint: '#ffffff09', brick: '#2f6a9f', mortar: '#173c61', lit: '#5a97c9' },
    dusk: { wall: ['#4a2f52', '#160f22'], joint: '#ffffff08', brick: '#94607a', mortar: '#583548', lit: '#bb8a9f' },
};
const HOME = '#8ce0ff'; // the ladders home

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const lookNow = () => LOOKS[LEVELS[level - 1].look];

/** Where an actor is between the cell it left and the one it is in. */
function between(a) {
    const part = a.trapped ? 1 : clamp(a.timer / a.pace, 0, 1);
    return { x: a.from.c + (a.c - a.from.c) * part, y: a.from.r + (a.r - a.from.r) * part };
}

// The brush below draws one cell at a time, in units of a cell.
function inCell(x, y, s, paint) {
    ctx.save();
    ctx.translate(x * s, y * s);
    ctx.scale(s, s);
    paint();
    ctx.restore();
}

function box(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

function dot(color, x, y, radius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

function shape(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
}

function paintBrick(look) {
    box(look.mortar, 0, 0, 1, 1);
    box(look.brick, 0.04, 0.05, 0.92, 0.4);
    box(look.brick, 0, 0.55, 0.46, 0.4);
    box(look.brick, 0.54, 0.55, 0.46, 0.4);
    box(look.lit, 0.04, 0.05, 0.92, 0.07);
    box(look.lit, 0, 0.55, 0.46, 0.05);
    box(look.lit, 0.54, 0.55, 0.46, 0.05);
}

function paintStone() {
    box('#39455a', 0, 0, 1, 1);
    box('#5b6a82', 0.05, 0.05, 0.9, 0.88);
    box('#7787a0', 0.05, 0.05, 0.9, 0.09);
    // Chisel marks: stone must not pass for brick, whatever the colours.
    ctx.strokeStyle = '#475469';
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    for (const x of [0.25, 0.5, 0.75]) {
        ctx.moveTo(x - 0.1, 0.75);
        ctx.lineTo(x + 0.1, 0.35);
    }
    ctx.stroke();
}

function paintLadder(color) {
    box(color, 0.16, 0, 0.11, 1);
    box(color, 0.73, 0, 0.11, 1);
    box(color, 0.16, 0.2, 0.68, 0.09);
    box(color, 0.16, 0.7, 0.68, 0.09);
}

function paintRope() {
    box('#d8c49a', 0, 0.14, 1, 0.1);
    for (const x of [0.1, 0.35, 0.6, 0.85]) box('#9c8456', x, 0.14, 0.07, 0.1);
}

/** Four kinds of vessel: a cup, a bowl, a jug and a lampstand (Ezra 1:9-10). */
function paintVessel(kind) {
    const gold = '#f0bd43';
    const shine = '#fff0b0';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 0.08;
    if (kind === 0) {
        shape(gold, [0.22, 0.3], [0.78, 0.3], [0.66, 0.62], [0.34, 0.62]);
        box(gold, 0.45, 0.6, 0.1, 0.28);
        box(gold, 0.3, 0.87, 0.4, 0.09);
        box(shine, 0.32, 0.34, 0.08, 0.2);
    } else if (kind === 1) {
        shape(gold, [0.12, 0.5], [0.88, 0.5], [0.7, 0.86], [0.3, 0.86]);
        box(gold, 0.34, 0.86, 0.32, 0.1);
        box(shine, 0.12, 0.47, 0.76, 0.08);
    } else if (kind === 2) {
        dot(gold, 0.48, 0.68, 0.27);
        box(gold, 0.38, 0.24, 0.2, 0.24);
        box(gold, 0.32, 0.2, 0.32, 0.08);
        ctx.beginPath();
        ctx.arc(0.68, 0.45, 0.15, -1.6, 1.6);
        ctx.stroke();
        dot(shine, 0.38, 0.6, 0.07);
    } else {
        for (const reach of [0.17, 0.33]) {
            ctx.beginPath();
            ctx.arc(0.5, 0.34, reach, 0, Math.PI);
            ctx.stroke();
        }
        box(gold, 0.46, 0.3, 0.08, 0.6);
        box(gold, 0.28, 0.87, 0.44, 0.09);
        for (const x of [0.17, 0.33, 0.5, 0.67, 0.83]) dot(shine, x, 0.25, 0.055);
    }
}

function paintHole(hole, look) {
    // The last second or so flickers: it is about to close.
    const closing = HOLE_TIME - hole.timer < 1.2 && Math.floor(hole.timer * 8) % 2 === 0;
    const rim = closing ? look.lit : look.mortar;
    box('#00000066', 0, 0, 1, 1);
    box(rim, 0, 0, 0.1, 1);
    box(rim, 0.9, 0, 0.1, 1);
    box(rim, 0, 0.88, 1, 0.12);
}

const RUNNER = { robe: '#f4efe2', trim: '#4f8fd0', skin: '#c98f63', hair: '#4a2f1f' };
const GUARD = { robe: '#c8433f', trim: '#e9b44c', skin: '#b97f55', hair: '#d9a441' };

function paintFigure(who, a, pose) {
    if (a.face < 0) {
        ctx.translate(1, 0);
        ctx.scale(-1, 1);
    }
    const stride = pose === 'still' ? 0.05 : (a.frame % 2 ? 0.14 : -0.14);
    if (pose === 'climb' || pose === 'hang') {
        const up = pose === 'climb' ? stride * 0.6 : 0;
        box(who.skin, 0.2, 0.12 + up, 0.09, 0.36);
        box(who.skin, 0.71, 0.12 - up, 0.09, 0.36);
    }
    box(who.skin, 0.36 - stride / 2, 0.8, 0.11, 0.2);
    box(who.skin, 0.53 + stride / 2, 0.8, 0.11, 0.2);
    shape(who.robe, [0.35, 0.36], [0.65, 0.36], [0.74, 0.86], [0.26, 0.86]);
    box(who.trim, 0.3, 0.58, 0.4, 0.09);
    dot(who.skin, 0.5, 0.22, 0.16);
    ctx.fillStyle = who.hair;
    ctx.beginPath();
    ctx.arc(0.5, 0.2, 0.18, Math.PI, 0);
    ctx.fill();
    if (who === GUARD) {
        shape(who.hair, [0.4, 0.06], [0.5, -0.08], [0.6, 0.06]); // a helmet's peak
        if (pose === 'run' || pose === 'still') {
            box('#8a6a45', 0.82, 0.08, 0.05, 0.9);
            shape('#dfe6ee', [0.76, 0.12], [0.845, -0.08], [0.93, 0.12]);
        }
    } else {
        box(who.hair, 0.42, 0.28, 0.24, 0.1); // his beard
    }
    if (pose === 'run' || pose === 'still') box(who.skin, 0.58, 0.44, 0.27, 0.09);
    dot('#1b1410', 0.58, 0.21, 0.025);
}

function poseOf(a) {
    const here = tileAt(a.c, a.r);
    if (here === TILE.BAR) return 'hang';
    if (here === TILE.LADDER) return 'climb';
    return a === player && !input.dx ? 'still' : 'run';
}

// The far wall never changes within a storehouse, so it is painted once.
const wall = document.createElement('canvas');
let wallKey = '';
function drawWall() {
    const { width, height } = canvas;
    const key = `${width}x${height}${LEVELS[level - 1].look}`;
    if (key !== wallKey) {
        wallKey = key;
        [wall.width, wall.height] = [width, height];
        const w = wall.getContext('2d');
        const look = lookNow();
        const shade = w.createLinearGradient(0, 0, 0, height);
        shade.addColorStop(0, look.wall[0]);
        shade.addColorStop(1, look.wall[1]);
        w.fillStyle = shade;
        w.fillRect(0, 0, width, height);
        w.fillStyle = look.joint;
        const course = height / ROWS;
        const line = Math.max(1, course / 14);
        for (let r = 0; r < ROWS; r++) {
            w.fillRect(0, r * course, width, line);
            for (let x = (r % 2) * course; x < width; x += course * 2) w.fillRect(x, r * course, line, course);
        }
    }
    ctx.drawImage(wall, 0, 0);
}

/** On a small screen, small arrows at the edge for what is out of sight on each floor. */
function drawEdgeMarks(s) {
    const mark = (x, r, color) => {
        const left = x + 1 <= camX;
        if (!left && x < camX + viewCols) return;
        const edge = left ? 0.1 : viewCols - 0.1;
        const back = left ? 0.45 : viewCols - 0.45;
        inCell(0, r, s, () => shape(color, [edge, 0.5], [back, 0.28], [back, 0.72]));
    };
    grid.forEach((row, r) => row.forEach((t, c) => { if (t === TILE.GOLD) mark(c, r, '#ffd970'); }));
    for (const g of guards) if (!isAway(g)) mark(between(g).x, g.r, '#ff7a72');
}

function draw() {
    const s = canvas.height / ROWS;
    const at = between(player);
    camX = clamp(at.x + 0.5 - viewCols / 2, 0, Math.max(0, COLS - viewCols));
    const look = lookNow();

    drawWall();
    ctx.save();
    ctx.translate(-Math.round(camX * s), 0);
    const first = Math.max(0, Math.floor(camX));
    const last = Math.min(COLS - 1, Math.ceil(camX + viewCols));
    for (let r = 0; r < ROWS; r++) {
        for (let c = first; c <= last; c++) {
            const t = grid[r][c];
            if (t === TILE.EMPTY || (t === TILE.EXIT && !exitOpen)) continue;
            inCell(c, r, s, () => {
                if (t === TILE.BRICK) paintBrick(look);
                else if (t === TILE.SOLID) paintStone();
                else if (t === TILE.BAR) paintRope();
                else if (t === TILE.GOLD) paintVessel((c * 3 + r * 5 + Math.floor(c / 5)) % 4);
                else paintLadder(t === TILE.EXIT ? HOME : '#d9b66d');
            });
        }
    }
    for (const hole of holes) inCell(hole.c, hole.r, s, () => paintHole(hole, look));
    for (const g of guards) {
        if (isAway(g)) continue;
        const { x, y } = between(g);
        inCell(x, y + (g.trapped ? 0.12 : 0), s, () => paintFigure(GUARD, g, g.trapped ? 'trapped' : poseOf(g)));
    }
    inCell(at.x, at.y, s, () => paintFigure(RUNNER, player, poseOf(player)));
    for (const p of particles) {
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        box(p.color, p.x * s, p.y * s, s * 0.12, s * 0.12);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (viewCols < COLS) drawEdgeMarks(s);
}
