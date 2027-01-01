// Hand to the Plough: the picture. It reads the game's state and never changes it.
// Lengths are in field units, 20 to a square, with a hedge all round.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const CELL = 20;
const HEDGE = 14;
const SIZE = COLS * CELL + HEDGE * 2;

/** The colours of each team: cloth, ploughed earth and the ridges in it. */
const LIVERY = [
    { cloth: '#2563c9', earth: '#3f2a1a', ridge: '#694a30' },
    { cloth: '#c6391f', earth: '#7d3d22', ridge: '#b0633f' },
    { cloth: '#7a34a8', earth: '#5d3852', ridge: '#8d6083' },
    { cloth: '#161616', earth: '#4c4c45', ridge: '#7d7d72' },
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
// The field, painted once and kept until the field or the size changes
// ---------------------------------------------------------------------------

/** Paints one thing in a box of w by h, with its corner at the origin. */
const PAINT = {
    well(c, w, h) {
        disc(c, w / 2, h / 2, w / 2 - 1, '#6f665a');
        disc(c, w / 2, h / 2, w / 2 - 5, '#a89c88');
        disc(c, w / 2, h / 2, w / 2 - 9, '#1f5673');
        disc(c, w / 2 - 3, h / 2 - 3, 3, '#8cc7de');
    },
    tree(c, w, h) {
        disc(c, w / 2 + 1, h / 2 + 2, w / 2, 'rgba(40, 25, 5, 0.35)');
        disc(c, w / 2, h / 2, w / 2 - 0.5, '#2f5d2b');
        disc(c, w / 2 - 2, h / 2 - 2, w / 4 + 1, '#5b9148');
    },
    sheaf(c, w, h) {
        disc(c, w / 2 + 1, h / 2 + 2, w / 2 - 1, 'rgba(40, 25, 5, 0.35)');
        c.strokeStyle = '#8a5a12';
        c.lineWidth = 3;
        for (let i = -2; i <= 2; i++) {
            c.beginPath();
            c.moveTo(w / 2 + i * 3.4, 2);
            c.lineTo(w / 2 + i * 1.2, h / 2 + 1);
            c.lineTo(w / 2 + i * 3, h - 2);
            c.stroke();
        }
        slab(c, 5, h / 2 - 1, w - 10, 4, 2, '#5a3608');
    },
    stone(c, w, h) {
        slab(c, 2, 3, w - 2, h - 2, w / 3, 'rgba(40, 25, 5, 0.35)');
        slab(c, 1, 1, w - 3, h - 3, w / 3, '#6d6a66');
        slab(c, w * 0.18, h * 0.14, w * 0.5, h * 0.42, w / 5, '#a09c95');
    },
    floor(c, w, h) {
        slab(c, 1, 1, w - 2, h - 2, w / 2, '#7b6a4b');
        slab(c, 5, 5, w - 10, h - 10, w / 2, '#efe0b4');
        scatter(60, 5, (a, b, t) => {
            const [r, turn] = [Math.sqrt(a) * (w / 2 - 12), b * Math.PI * 2];
            slab(c, w / 2 + Math.cos(turn) * r, h / 2 + Math.sin(turn) * r, 6, 1.6, 1, t < 0.5 ? '#c79a3a' : '#a87b22');
        });
    },
    tower(c, w, h) {
        slab(c, 3, 4, w - 2, h - 2, 3, 'rgba(40, 25, 5, 0.4)');
        slab(c, 0, 0, w - 1, h - 1, 3, '#6e5f4d');
        slab(c, 5, 5, w - 11, h - 11, 2, '#b8a588');
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) slab(c, x * (w - 11), y * (h - 11), 10, 10, 1, '#8d7c65');
    },
    fence(c, w, h) {
        const count = Math.max(w, h) / 10;
        slab(c, 4, 4, w - 6, h - 6, 3, 'rgba(40, 25, 5, 0.4)');
        for (let i = 0; i < count; i++) {
            const at = i * 10 + 5;
            const [x, y] = w > h ? [at, h / 2 + (i % 2 ? 2 : -2)] : [w / 2 + (i % 2 ? 2 : -2), at];
            disc(c, x, y, 7, '#5f574c');
            disc(c, x - 1, y - 1, 4.5, i % 3 ? '#9a8f7e' : '#83786a');
        }
    },
    wall(c, w, h) {
        slab(c, 2, 3, w - 2, h - 2, 1, 'rgba(40, 25, 5, 0.4)');
        slab(c, 0, 0, w, h, 1, '#8d7750');
        for (let y = 0; y < h; y += 10) {
            for (let x = 0; x < w; x += 20) slab(c, x + 1, y + 1, 18, 8, 1, (x + y) % 40 ? '#e6d2a2' : '#d6bf8a');
        }
    },
    pool(c, w, h) {
        slab(c, 0, 0, w, h, 10, '#5d5a3a');
        slab(c, 3, 3, w - 6, h - 6, 8, '#2b7192');
        c.strokeStyle = 'rgba(210, 240, 250, 0.6)';
        c.lineWidth = 1.5;
        for (let y = 12; y < h - 6; y += 16) {
            c.beginPath();
            c.moveTo(w * 0.25, y);
            c.quadraticCurveTo(w * 0.4, y - 5, w * 0.5, y);
            c.quadraticCurveTo(w * 0.62, y + 5, w * 0.75, y);
            c.stroke();
        }
    },
};

function paintField(c) {
    const here = field();
    const wide = COLS * CELL;
    c.fillStyle = '#29451f';
    c.fillRect(-HEDGE, -HEDGE, SIZE, SIZE);
    c.fillStyle = here.soil;
    c.fillRect(0, 0, wide, wide);
    // Stubble, and faint squares to steer by.
    scatter(900, level * 31, (a, b, t) => {
        c.fillStyle = t < 0.5 ? 'rgba(90, 60, 10, 0.22)' : 'rgba(255, 240, 190, 0.28)';
        c.fillRect(a * wide, b * wide, 1.5, 4 + t * 3);
    });
    c.strokeStyle = 'rgba(80, 50, 10, 0.13)';
    c.lineWidth = 1;
    c.beginPath();
    for (let n = 1; n < COLS; n++) {
        c.moveTo(n * CELL, 0);
        c.lineTo(n * CELL, wide);
        c.moveTo(0, n * CELL);
        c.lineTo(wide, n * CELL);
    }
    c.stroke();
    for (const { kind, x, y, w, h } of thingsIn(here)) {
        c.save();
        c.translate(x * CELL, y * CELL);
        PAINT[kind](c, w * CELL, h * CELL);
        c.restore();
    }
    // The hedge.
    scatter(560, 77, (a, b, t) => {
        const along = a * SIZE - HEDGE;
        const [x, y] = [[along, -HEDGE / 2], [along, wide + HEDGE / 2], [-HEDGE / 2, along], [wide + HEDGE / 2, along]][Math.floor(b * 4)];
        disc(c, x, y, 3 + t * 3, ['#3d6a2d', '#4f8038', '#335a27', '#6a9a48'][Math.floor(t * 4)]);
    });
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
        c.setTransform(scale, 0, 0, scale, HEDGE * scale, HEDGE * scale);
        paintField(c);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
}

// ---------------------------------------------------------------------------
// Teams and furrows
// ---------------------------------------------------------------------------

/**
 * Where a team is seen: on its way from the last square to this one, and there
 * exactly as the next stride is taken. So a team turns, or stops, where it looks to be.
 */
function seenAt({ path, going, dir }) {
    const [x, y] = path[path.length - 1];
    const [px, py] = path[path.length - 2] || [x, y];
    const t = going && phase === 'go' ? Math.min(1, clock / field().pace) : 1;
    const facing = path.length > 1 && going && phase === 'go' ? Math.atan2(y - py, x - px) : Math.atan2(dir.dy, dir.dx);
    return { x: mid(px + (x - px) * t), y: mid(py + (y - py) * t), facing };
}

function drawFurrow(team, at) {
    const { earth, ridge } = LIVERY[team.id - 1];
    const done = team.path.slice(0, -1);
    ctx.beginPath();
    const [x0, y0] = team.path[0];
    ctx.moveTo(mid(x0), mid(y0));
    for (const [x, y] of done) ctx.lineTo(mid(x), mid(y));
    ctx.lineTo(at.x + 0.01, at.y); // never a line of no length, which is not drawn
    ctx.lineJoin = 'round';
    ctx.lineCap = 'square';
    for (const [width, colour] of [[17, earth], [11, ridge], [8, earth], [2, ridge]]) {
        ctx.lineWidth = width;
        ctx.strokeStyle = colour;
        ctx.stroke();
    }
    if (team.id !== 1) return;
    // Yours comes up green behind you, so it can be told from the rest without colour.
    ctx.strokeStyle = '#8fd05a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    done.slice(0, -2).forEach(([x, y]) => {
        ctx.moveTo(mid(x), mid(y) + 4);
        ctx.lineTo(mid(x) - 4, mid(y) - 4);
        ctx.moveTo(mid(x), mid(y) + 4);
        ctx.lineTo(mid(x) + 4, mid(y) - 4);
    });
    ctx.stroke();
}

/** Two oxen under a yoke, the plough, and whoever has a hand to it. */
function drawTeam(team, at) {
    const { cloth } = LIVERY[team.id - 1];
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(at.facing);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#4a2d10';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(5, 0);
    ctx.stroke();
    for (const side of [-1, 1]) {
        ctx.fillStyle = 'rgba(30, 15, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, side * 5.5 + 1.5, 9.5, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f3e6cf';
        ctx.strokeStyle = '#4d3823';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(-0.5, side * 5.5, 9, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(10, side * 5.5, 4, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath(); // horns
        ctx.moveTo(9, side * 5.5 - 3);
        ctx.quadraticCurveTo(13, side * 5.5 - 5, 14, side * 5.5 - 3);
        ctx.moveTo(9, side * 5.5 + 3);
        ctx.quadraticCurveTo(13, side * 5.5 + 5, 14, side * 5.5 + 3);
        ctx.stroke();
        slab(ctx, -6, side * 5.5 - 4, 8, 8, 2, cloth);
    }
    slab(ctx, 4, -10, 3, 20, 1.5, '#4a2d10'); // the yoke
    disc(ctx, -15, 0, 6, '#fff7e6');
    disc(ctx, -15, 0, 4.8, cloth);
    disc(ctx, -14.5, 0, 2.2, '#fff7e6');
    ctx.restore();
}

/** Earth thrown up where a team was stopped. */
function drawStop(team, at) {
    const t = phase === 'done' ? Math.min(1, clock / 500) : 1;
    ctx.globalAlpha = 1 - t * 0.55;
    scatter(9, team.id * 13 + 1, (a, b) => {
        const turn = at.facing + (a - 0.5) * 3;
        const far = 12 + (6 + b * 14) * t;
        disc(ctx, at.x + Math.cos(turn) * far, at.y + Math.sin(turn) * far, 2 + b * 2.5, a < 0.5 ? '#5b3a1f' : '#fff3d6');
    });
    ctx.globalAlpha = 1;
}

/** A ring round your team during the count, so you know which is yours. */
function drawRing(at) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(at.x - 2, at.y, 24 + 5 * Math.cos(((hold || clock) / READY_MS) * Math.PI * 4), 0, Math.PI * 2);
    ctx.stroke();
}

function draw() {
    drawBackdrop();
    const scale = canvas.width / SIZE;
    ctx.setTransform(scale, 0, 0, scale, HEDGE * scale, HEDGE * scale);
    const seen = teams.map((team) => ({ team, at: seenAt(team) }));
    for (const { team, at } of seen) drawFurrow(team, at);
    for (const { team, at } of seen) drawTeam(team, at);
    for (const { team, at } of seen) if (!team.going) drawStop(team, at);
    if (state === 'playing' && (hold || phase === 'ready')) drawRing(seen[0].at);
}
