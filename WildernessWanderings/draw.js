// Wilderness Wanderings: the board. It is drawn in units of one cell, inside a margin,
// and scaled to however many pixels the canvas has.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const MARGIN = 0.18; // cells, so the outer walls are not cut in half

// floor: two shades of ground. wall: its face. ridge: the light along its top.
const THEMES = {
    sand: { floor: ['#e3c48d', '#dcbb81'], wall: '#8a5a33', ridge: '#b98350' },
    sea: { floor: ['#cdb98f', '#c4af84'], wall: '#1d5f94', ridge: '#6fb7e0' },
    clay: { floor: ['#dfae83', '#d7a478'], wall: '#7c3f2a', ridge: '#ad6446' },
    palm: { floor: ['#dccf94', '#d3c788'], wall: '#5c6b35', ridge: '#8ea254' },
    granite: { floor: ['#d3c5b4', '#cabba9'], wall: '#5f5560', ridge: '#8f8391' },
};
const STANDARD_COLOURS = { Judah: '#2f7d4f', Reuben: '#b3262f', Ephraim: '#d9a21b', Dan: '#2b5fae' };

const smooth = { x: 0, y: 0, maze: null }; // where the company is shown, a little behind

function disc(x, y, r, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

function shape(points, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fill();
}

function drawGround({ floor }) {
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            ctx.fillStyle = floor[(x + y) % 2];
            ctx.fillRect(x, y, 1.01, 1.01); // a hair over, so no seams show
        }
    }
}

function drawWalls({ wall, ridge }) {
    const lines = new Path2D();
    maze.forEach((row, y) => row.forEach(({ walls }, x) => {
        const line = (x1, y1, x2, y2) => { lines.moveTo(x1, y1); lines.lineTo(x2, y2); };
        if (walls[0]) line(x, y, x + 1, y);
        if (walls[3]) line(x, y, x, y + 1);
        if (walls[1] && x === COLS - 1) line(x + 1, y, x + 1, y + 1);
        if (walls[2] && y === ROWS - 1) line(x, y + 1, x + 1, y + 1);
    }));
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(0.04, 0.07);
    ctx.lineWidth = 0.24;
    ctx.strokeStyle = 'rgba(40, 20, 5, 0.28)';
    ctx.stroke(lines);
    ctx.restore();
    ctx.lineWidth = 0.22;
    ctx.strokeStyle = wall;
    ctx.stroke(lines);
    ctx.save();
    ctx.translate(0, -0.03);
    ctx.lineWidth = 0.08;
    ctx.strokeStyle = ridge;
    ctx.stroke(lines);
    ctx.restore();
}

function drawTrail(now) {
    trail.forEach(({ x, y }, i) => {
        const glow = 0.65 + 0.35 * Math.sin(now / 160 - i * 0.7);
        disc(x + 0.5, y + 0.5, 0.2, `rgba(255, 250, 225, ${0.5 * glow})`);
        disc(x + 0.5, y + 0.5, 0.11, stage().night ? '#ffb13b' : '#ffffff');
    });
}

const DRAW_THING = {
    bread(x, y) {
        disc(x, y + 0.08, 0.27, 'rgba(60, 30, 5, 0.25)');
        disc(x, y, 0.26, '#f7e7c0');
        disc(x, y, 0.2, '#e9c97f');
        ctx.strokeStyle = '#a8722f';
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        for (const d of [-0.08, 0.05]) { ctx.moveTo(x + d - 0.05, y + 0.1); ctx.lineTo(x + d + 0.07, y - 0.1); }
        ctx.stroke();
    },
    well(x, y) {
        disc(x, y, 0.32, '#6f6a66');
        disc(x, y, 0.27, '#a39c94');
        disc(x, y, 0.19, '#2f8fd0');
        disc(x - 0.05, y - 0.06, 0.06, '#c4e8fb');
    },
    standard(x, y, { name }) {
        ctx.fillStyle = '#4b2f18';
        ctx.fillRect(x - 0.2, y - 0.36, 0.06, 0.74);
        shape([[x - 0.14, y - 0.34], [x + 0.32, y - 0.34], [x + 0.2, y - 0.17], [x + 0.32, y], [x - 0.14, y]], '#fff');
        shape([[x - 0.14, y - 0.3], [x + 0.25, y - 0.3], [x + 0.15, y - 0.17], [x + 0.25, y - 0.04], [x - 0.14, y - 0.04]], STANDARD_COLOURS[name]);
    },
};

function drawTent(x, y, size, colour) {
    shape([[x, y - size], [x + size, y + size * 0.6], [x - size, y + size * 0.6]], colour);
    shape([[x, y - size * 0.3], [x + size * 0.3, y + size * 0.6], [x - size * 0.3, y + size * 0.6]], '#4b2f18');
}

/** The next camp, with the pillar over it: cloud by day, fire by night. */
function drawCamp(now) {
    const [x, y] = [exit.x + 0.5, exit.y + 0.5];
    const shut = toFind('standard').length > 0;
    ctx.globalAlpha = shut ? 0.45 : 1;
    disc(x, y, 0.42, '#7fae57');
    drawTent(x - 0.15, y + 0.12, 0.2, '#f4ead2');
    drawTent(x + 0.17, y + 0.16, 0.17, '#cf8b4a');
    const { night } = stage();
    const sway = Math.sin(now / 420) * 0.03;
    const puffs = night
        ? [[0, 0.17, '#e4571b'], [-0.12, 0.15, '#f58a1f'], [-0.24, 0.12, '#ffbf3f'], [-0.35, 0.08, '#fff0b0']]
        : [[0, 0.13, '#e9eef4'], [-0.12, 0.14, '#f7fafc'], [-0.24, 0.15, '#ffffff'], [-0.36, 0.12, '#f7fafc']];
    puffs.forEach(([up, r, colour], i) => disc(x + sway * (i + 1), y + up, r, colour));
    ctx.globalAlpha = 1;
}

function drawPerson(x, y, robe, size, staff) {
    disc(x, y + 0.24 * size, 0.24 * size, 'rgba(40, 20, 5, 0.3)');
    shape([[x, y - 0.16 * size], [x + 0.24 * size, y + 0.3 * size], [x - 0.24 * size, y + 0.3 * size]], robe);
    disc(x, y - 0.17 * size, 0.15 * size, '#fdf6e6'); // the head cloth
    disc(x, y - 0.14 * size, 0.1 * size, '#9a6239');
    if (staff) {
        ctx.strokeStyle = '#4b2f18';
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        ctx.moveTo(x + 0.27 * size, y - 0.34 * size);
        ctx.lineTo(x + 0.27 * size, y + 0.32 * size);
        ctx.stroke();
    }
}

function drawCompany() {
    // Slides over a step; jumps when there is a new maze or a new start.
    const far = Math.abs(smooth.x - player.x) + Math.abs(smooth.y - player.y) > 2.5;
    const pull = smooth.maze !== maze || far ? 1 : 0.35;
    smooth.maze = maze;
    smooth.x += (player.x - smooth.x) * pull;
    smooth.y += (player.y - smooth.y) * pull;
    [...footsteps.entries()].reverse().forEach(([i, c]) => {
        drawPerson(c.x + 0.5, c.y + 0.52, i ? '#7a4a8c' : '#2f6f8f', 0.72, false);
    });
    disc(smooth.x + 0.5, smooth.y + 0.5, 0.42, 'rgba(255, 255, 255, 0.35)');
    drawPerson(smooth.x + 0.5, smooth.y + 0.5, '#a3282d', 1.05, true);
}

// The dark is painted small, one pixel a cell, and stretched: that softens its edges.
const dark = document.createElement('canvas');
const darkCtx = dark.getContext('2d');

function drawNight() {
    const pad = 1; // the outer cells must not fade into nothing
    if (dark.width !== COLS + 2 * pad) dark.width = dark.height = COLS + 2 * pad;
    const image = darkCtx.createImageData(dark.width, dark.height);
    for (let py = 0; py < dark.height; py++) {
        for (let px = 0; px < dark.width; px++) {
            const x = Math.min(COLS - 1, Math.max(0, px - pad));
            const y = Math.min(ROWS - 1, Math.max(0, py - pad));
            const near = Math.hypot(x - smooth.x, y - smooth.y);
            const lit = Math.max(0, Math.min(1, SIGHT + 0.6 - near));
            const shade = seen.has(cellId(x, y)) ? 0.62 : 0.985;
            image.data.set([8, 11, 30, 255 * shade * (1 - lit)], (py * dark.width + px) * 4);
        }
    }
    darkCtx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dark, -pad, -pad, dark.width, dark.height);
}

function draw(now = 0) {
    const theme = THEMES[stage().theme];
    const cell = canvas.width / (COLS + 2 * MARGIN);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = theme.wall;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(cell, 0, 0, cell, MARGIN * cell, MARGIN * cell);

    drawGround(theme);
    drawWalls(theme);
    for (const t of things) if (!t.taken) DRAW_THING[t.kind](t.x + 0.5, t.y + 0.5, t);
    if (!stage().night) drawCamp(now);
    drawCompany();
    if (stage().night) {
        drawNight();
        drawCamp(now); // the pillar of fire is seen from anywhere
    }
    drawTrail(now);
}
