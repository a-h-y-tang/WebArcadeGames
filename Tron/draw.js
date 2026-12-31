// Pleasant Places: the picture. It reads the game's state and never changes it.
// Lengths are in place units, 15 to a square, with a low wall all round.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const CELL = 15;
const EDGE = 14;
const WIDE = COLS * CELL;
const SIZE = WIDE + EDGE * 2;

/** Each walker's colours: robe, line, and the trodden ground under the line. */
const LIVERY = [
    { robe: '#1f5fd0', line: '#f4f8ff', ground: '#2f62b8' },
    { robe: '#b3261e', line: '#ffd9a8', ground: '#9c3527' },
];

/** The middle of a square. */
const mid = (n) => n * CELL + CELL / 2;

/** The same scatter each time, so the ground does not shimmer when it is painted again. */
function scatter(count, seedling, paint) {
    let s = seedling;
    const next = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < count; i++) paint(next(), next(), next());
}

function disc(c, x, y, r, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
}

function slab(c, x, y, w, h, r, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
}

// ---------------------------------------------------------------------------
// The land, painted once and kept until the place or the size changes
// ---------------------------------------------------------------------------

const SHADE = 'rgba(35, 30, 5, 0.32)';

/** Spokes from the middle of a box: the leaves of a tree seen from above. */
function spokes(c, w, h, count, colour, width) {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < count; i++) {
        const turn = (i / count) * Math.PI * 2 + 0.3;
        c.moveTo(w / 2, h / 2);
        c.lineTo(w / 2 + Math.cos(turn) * (w / 2 - width / 2), h / 2 + Math.sin(turn) * (h / 2 - width / 2));
    }
    c.stroke();
}

/** Paints one thing in a box of w by h, with its corner at the origin. */
const PAINT = {
    well(c, w, h) {
        disc(c, w / 2 + 1, h / 2 + 2, w / 2 - 1, SHADE);
        disc(c, w / 2, h / 2, w / 2 - 1, '#6f665a');
        disc(c, w / 2, h / 2, w / 2 - 3.5, '#b9ad98');
        disc(c, w / 2, h / 2, w / 2 - 7, '#1f5673');
        disc(c, w / 2 - 2.5, h / 2 - 2.5, 2.2, '#9ed3e6');
    },
    oak(c, w, h) {
        disc(c, w / 2 + 2, h / 2 + 3, w / 2 - 1, SHADE);
        disc(c, w / 2, h / 2, w / 2 - 0.5, '#2c5426');
        scatter(9, 11, (a, b) => disc(c, w * (0.24 + a * 0.5), h * (0.22 + b * 0.5), 4, a < 0.5 ? '#47803a' : '#5f9a4a'));
    },
    palm(c, w, h) {
        disc(c, w / 2 + 1, h / 2 + 2, w / 2, SHADE);
        spokes(c, w, h, 8, '#23592c', 4);
        spokes(c, w - 0.5, h - 0.5, 8, '#5fae4d', 1.8);
        disc(c, w / 2, h / 2, 2.2, '#8a5a26');
    },
    cedar(c, w, h) {
        disc(c, w / 2 + 2, h / 2 + 3, w / 2 - 1, SHADE);
        spokes(c, w, h, 12, '#173f33', 5.5);
        spokes(c, w - 5, h - 5, 12, '#2f6b55', 2.4);
        disc(c, w / 2, h / 2, 3, '#82b59a');
    },
    flowers(c, w, h) {
        slab(c, 0, 0, w, h, 6, '#3f7436');
        scatter(Math.round((w * h) / 42), 23, (a, b, t) => {
            const [x, y] = [4 + a * (w - 8), 4 + b * (h - 8)];
            disc(c, x, y, 2.9, t < 0.55 ? '#d6335c' : '#fbf3ff');
            disc(c, x, y, 1.1, '#f6cf4b');
        });
    },
    vine(c, w, h) {
        slab(c, 2, 2, w - 1, h - 1, 5, SHADE);
        slab(c, 1, 0, w - 2, h, 5, '#3c6a2b');
        for (let y = 6; y < h - 2; y += 9) {
            disc(c, w / 2 - 2.5, y, 3.6, '#6da24a');
            for (const [dx, dy] of [[2, 0], [4.4, 0], [3.2, 2.2]]) disc(c, w / 2 + dx, y + dy, 1.7, '#6b2d82');
        }
    },
    stone(c, w, h) {
        slab(c, 2, 3, w - 2, h - 2, 5, SHADE);
        slab(c, 0, 0, w - 0.5, h - 0.5, 5, '#6a6760');
        for (let x = 2; x < w - 6; x += 12) slab(c, x, 2, 9, h - 7, 3, (x / 12) % 2 < 1 ? '#a19d92' : '#918d82');
    },
    water(c, w, h) {
        slab(c, 0, 0, w, h, 8, '#7d7a4b');
        slab(c, 2.5, 2.5, w - 5, h - 5, 7, '#2a7599');
        c.strokeStyle = 'rgba(210, 240, 250, 0.55)';
        c.lineWidth = 1.4;
        c.beginPath();
        scatter(Math.round((w * h) / 700), 41, (a, b) => {
            const [x, y] = [8 + a * (w - 32), 9 + b * (h - 18)];
            c.moveTo(x, y);
            c.quadraticCurveTo(x + 4, y - 4, x + 8, y);
            c.quadraticCurveTo(x + 12, y + 4, x + 16, y);
        });
        c.stroke();
    },
    wall(c, w, h) {
        slab(c, 2, 3, w - 1, h - 1, 1, SHADE);
        slab(c, 0, 0, w, h, 1, '#7d6a48');
        for (let y = 0; y < h; y += 7.5) {
            for (let x = 0; x < w; x += 15) slab(c, x + 0.8, y + 0.8, 13.4, 5.9, 1, (x + y * 2) % 30 ? '#ecdcb2' : '#d9c593');
        }
    },
};

/** The wall round the land. Where it is open there is a road, with arrows on it. */
function paintEdge(c, here) {
    const at = EDGE / 2;
    for (let n = 0; n < COLS; n++) {
        for (const [range, along] of [[here.sides, false], [here.ends, true]]) {
            const open = inside(range, n);
            for (const far of [0, 1]) {
                const across = far ? WIDE + at : -at;
                const [x, y] = along ? [mid(n), across] : [across, mid(n)];
                c.save();
                c.translate(x, y);
                c.rotate((along ? Math.PI / 2 : 0) + (far ? 0 : Math.PI)); // outwards is to the right
                if (open) {
                    c.fillStyle = '#ecd9a0';
                    c.fillRect(-at, -CELL / 2, EDGE, CELL + 0.5);
                    c.strokeStyle = '#7a4a10';
                    c.lineWidth = 2.2;
                    c.beginPath();
                    c.moveTo(-2.5, -4);
                    c.lineTo(2.5, 0);
                    c.lineTo(-2.5, 4);
                    c.stroke();
                } else {
                    slab(c, -at + 2, -CELL / 2 + 0.6, EDGE - 4, CELL - 1.2, 4, n % 3 ? '#8f8a7c' : '#7c776a');
                    slab(c, -at + 3.5, -CELL / 2 + 2, EDGE - 9, CELL - 6, 3, '#b3ad9c');
                }
                c.restore();
            }
        }
    }
}

function paintPlace(c) {
    const here = place();
    c.fillStyle = '#3b4527';
    c.fillRect(-EDGE, -EDGE, SIZE, SIZE);
    c.fillStyle = here.land;
    c.fillRect(0, 0, WIDE, WIDE);
    // Grass, and faint squares to steer by.
    scatter(1000, level * 31, (a, b, t) => {
        c.fillStyle = t < 0.5 ? 'rgba(50, 80, 15, 0.25)' : 'rgba(255, 250, 200, 0.28)';
        c.fillRect(a * WIDE, b * WIDE, 1.5, 3 + t * 3);
    });
    c.strokeStyle = 'rgba(50, 55, 10, 0.13)';
    c.lineWidth = 1;
    c.beginPath();
    for (let n = 1; n < COLS; n++) {
        c.moveTo(n * CELL, 0);
        c.lineTo(n * CELL, WIDE);
        c.moveTo(0, n * CELL);
        c.lineTo(WIDE, n * CELL);
    }
    c.stroke();
    for (const { kind, x, y, w, h } of thingsIn(here)) {
        c.save();
        c.translate(x * CELL, y * CELL);
        PAINT[kind](c, w * CELL, h * CELL);
        c.restore();
    }
    paintEdge(c, here);
}

const backdrop = document.createElement('canvas');
let backdropKey = '';

function drawBackdrop() {
    const key = `${level}/${canvas.width}`;
    if (key !== backdropKey) {
        backdropKey = key;
        backdrop.width = canvas.width;
        backdrop.height = canvas.height;
        const c = backdrop.getContext('2d');
        const scale = canvas.width / SIZE;
        c.setTransform(scale, 0, 0, scale, EDGE * scale, EDGE * scale);
        paintPlace(c);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
}

// ---------------------------------------------------------------------------
// Walkers and their lines
// ---------------------------------------------------------------------------

/** Whether two squares of a path are either side of an open edge. */
const crosses = ([ax, ay], [bx, by]) => Math.abs(ax - bx) + Math.abs(ay - by) > 1;

/**
 * Where a walker is seen: on the way from the last square to this one, and there
 * exactly as the next stride is taken. So they turn, or stop, where they look to be.
 * Crossing an open side they are seen twice, going out and coming in.
 */
function seenAt({ path, going, dir }) {
    const [x, y] = path[path.length - 1];
    const last = path[path.length - 2];
    if (!last || !going || phase !== 'go') return [{ x: mid(x), y: mid(y), facing: Math.atan2(dir.dy, dir.dx) }];
    const t = Math.min(1, clock / place().pace);
    const over = crosses(last, [x, y]);
    // The way of the stride just taken; over an edge the difference points backwards.
    const [dx, dy] = [x - last[0], y - last[1]].map((d) => (over ? -Math.sign(d) : d));
    const facing = Math.atan2(dy, dx);
    const coming = { x: mid(x) - dx * CELL * (1 - t), y: mid(y) - dy * CELL * (1 - t), facing };
    if (!over) return [coming];
    return [{ x: mid(last[0]) + dx * CELL * t, y: mid(last[1]) + dy * CELL * t, facing }, coming];
}

/** The path as runs of points, broken where it goes over an open side. */
function runsOf({ path }, seen) {
    const runs = [[]];
    path.slice(0, -1).forEach((at, i) => {
        const run = runs[runs.length - 1];
        run.push([mid(at[0]), mid(at[1])]);
        const next = path[i + 1];
        if (!crosses(at, next)) return;
        // Out as far as the edge, and in again from the edge opposite.
        const [dx, dy] = [0, 1].map((k) => -Math.sign(next[k] - at[k]) * (CELL / 2 + EDGE));
        const leaving = i === path.length - 2 && seen.length > 1;
        run.push(leaving ? [seen[0].x, seen[0].y] : [mid(at[0]) + dx, mid(at[1]) + dy]);
        runs.push([[mid(next[0]) - dx, mid(next[1]) - dy]]);
    });
    const { x, y } = seen[seen.length - 1];
    runs[runs.length - 1].push([x + 0.01, y]); // never a line of no length, which is not drawn
    return runs;
}

function drawLine(walker, seen) {
    const { line, ground: trodden } = LIVERY[walker.id - 1];
    const runs = runsOf(walker, seen);
    ctx.beginPath();
    for (const run of runs) run.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'square';
    ctx.lineWidth = CELL - 2;
    ctx.strokeStyle = trodden;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = line;
    // Theirs is a knotted cord, so the two can be told apart without colour.
    if (walker.id === 2) ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // A stake at the start and wherever the line turns.
    const { path } = walker;
    path.forEach(([x, y], i) => {
        const [a, b] = [path[i - 1], path[i + 1]];
        if (a && (!b || (a[0] === x && b[0] === x) || (a[1] === y && b[1] === y))) return;
        disc(ctx, mid(x) + 1, mid(y) + 1.5, 4.2, SHADE);
        disc(ctx, mid(x), mid(y), 4, '#5b3715');
        disc(ctx, mid(x) - 0.7, mid(y) - 0.7, 2.2, '#e5bd7c');
    });
}

/** Someone from above: shoulders, a head cloth, and the reel of line held behind. */
function drawWalker({ id }, at) {
    const { robe, line } = LIVERY[id - 1];
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(at.facing);
    ctx.fillStyle = SHADE;
    ctx.beginPath();
    ctx.ellipse(1, 2.5, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    slab(ctx, -12, -4, 6, 8, 2, '#6b431c');
    slab(ctx, -10.5, -4, 3, 8, 1, line);
    disc(ctx, 1.5, 0, 6, '#fff7e6');
    disc(ctx, 0, 0, 4.6, robe);
    disc(ctx, 5.2, 0, 2.4, '#c98f62');
    ctx.restore();
}

/** Dust where someone was stopped. */
function drawStop({ id }, at) {
    const t = phase === 'done' ? Math.min(1, clock / 500) : 1;
    ctx.globalAlpha = 1 - t * 0.5;
    scatter(9, id * 13 + 1, (a, b) => {
        const turn = at.facing + (a - 0.5) * 3;
        const far = 11 + (5 + b * 12) * t;
        disc(ctx, at.x + Math.cos(turn) * far, at.y + Math.sin(turn) * far, 2 + b * 2.4, a < 0.5 ? '#6b4a22' : '#fff3d6');
    });
    ctx.globalAlpha = 1;
}

/** A ring round you during the count, so you know which is yours. */
function drawRing(at) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(at.x, at.y, 21 + 4 * Math.cos(((hold || clock) / READY_MS) * Math.PI * 4), 0, Math.PI * 2);
    ctx.stroke();
}

function draw() {
    drawBackdrop();
    const scale = canvas.width / SIZE;
    ctx.setTransform(scale, 0, 0, scale, EDGE * scale, EDGE * scale);
    const all = walkers.map((walker) => ({ walker, seen: seenAt(walker) }));
    for (const { walker, seen } of all) drawLine(walker, seen);
    for (const { walker, seen } of all) for (const at of seen) drawWalker(walker, at);
    for (const { walker, seen } of all) if (!walker.going) drawStop(walker, seen[0]);
    if (state === 'playing' && (hold || phase === 'ready')) drawRing(all[0].seen[all[0].seen.length - 1]);
}
