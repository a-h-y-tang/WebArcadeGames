// Streets of the City: the picture, seen from above. Reads the state in game.js and
// never changes it. Drawn in court pixels, with a wall along the top and bottom.

const WALL = 16;
const VIEW_H = HEIGHT + 2 * WALL;
const TURN = Math.PI * 2;

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const YOU_COLOUR = '#1d4fa8';
const FRIEND_COLOURS = ['#a3341f', '#7a2f7d', '#1f6b4a', '#b0471a', '#6a3fa0', '#8f2447'];

function disc(c, x, y, r, fill, stroke, width = 2) {
    c.beginPath();
    c.arc(x, y, r, 0, TURN);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}

/** Lighter above 0, darker below, for one colour written #rrggbb. */
function shade(hex, by) {
    const parts = [1, 3, 5].map((i) => clamp(Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 + by)), 0, 255));
    return `rgb(${parts.join()})`;
}

// ---------------------------------------------------------------------------
// What stands still: painted once for each street and size
// ---------------------------------------------------------------------------

const backdrop = document.createElement('canvas');
let backdropKey = '';

/** A row of paving or walling, in stones of uneven length. */
function stones(c, y, h, colour, long, chance) {
    for (let x = -chance() * long; x < WIDTH;) {
        const w = long * (0.6 + chance() * 0.8);
        c.fillStyle = shade(colour, chance() * 0.14 - 0.07);
        c.beginPath();
        c.roundRect(x + 1, y + 1, w - 2, h - 2, 3);
        c.fill();
        x += w;
    }
}

function paintBackdrop() {
    const key = `${level} ${canvas.width}`;
    if (key === backdropKey) return;
    backdropKey = key;
    backdrop.width = canvas.width;
    backdrop.height = canvas.height;
    const c = backdrop.getContext('2d');
    const scale = canvas.width / WIDTH;
    c.setTransform(scale, 0, 0, scale, 0, WALL * scale);
    // Its own chance, always the same for a street, so play is not disturbed.
    let s = level * 7919;
    const chance = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };

    const { ground } = street();
    c.fillStyle = shade(ground, -0.18);
    c.fillRect(0, -WALL, WIDTH, VIEW_H);
    for (let y = 0; y < HEIGHT; y += 50) stones(c, y, 50, ground, 78, chance);

    // Chalk: the line across the middle and the ring the ball is served from.
    c.strokeStyle = 'rgba(255, 252, 240, 0.6)';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.setLineDash([12, 14]);
    c.beginPath();
    c.moveTo(WIDTH / 2, 12);
    c.lineTo(WIDTH / 2, HEIGHT - 4);
    c.stroke();
    c.setLineDash([]);
    disc(c, WIDTH / 2, HEIGHT / 2, 26, null, 'rgba(255, 252, 240, 0.6)', 3);

    for (const y of [-WALL, HEIGHT]) {
        c.fillStyle = '#4a3b28';
        c.fillRect(0, y, WIDTH, WALL);
        stones(c, y, WALL, '#d9c7a0', 46, chance);
    }
}

// ---------------------------------------------------------------------------
// Things in the street
// ---------------------------------------------------------------------------

/** A ring of blocks, for wells and towers. */
function blocks(r, inner, count, light, dark) {
    for (let i = 0; i < count; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r, (i / count) * TURN + 0.04, ((i + 1) / count) * TURN - 0.04);
        ctx.arc(0, 0, inner, ((i + 1) / count) * TURN - 0.04, (i / count) * TURN + 0.04, true);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? light : dark;
        ctx.fill();
    }
}

function leaves(r, count, colour, vein) {
    for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate((i / count) * TURN);
        ctx.beginPath();
        ctx.ellipse(r * 0.52, 0, r * 0.48, r * 0.2, 0, 0, TURN);
        ctx.fillStyle = colour;
        ctx.fill();
        ctx.strokeStyle = vein;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r * 0.1, 0);
        ctx.lineTo(r * 0.92, 0);
        ctx.stroke();
        ctx.restore();
    }
}

// Each is drawn round the middle of the canvas, and fills the circle the ball meets.
const PAINT = {
    basket(r) {
        disc(ctx, 0, 0, r, '#8a5a24', '#5b3911', 3);
        disc(ctx, 0, 0, r * 0.76, '#5b3911');
        ctx.fillStyle = '#c9d6de';
        for (const [x, y, a] of [[-5, -7, 0.4], [6, -1, -0.5], [-4, 7, 0.1]]) {
            ctx.beginPath();
            ctx.ellipse(x, y, 9, 3.6, a, 0, TURN);
            ctx.fill();
        }
    },
    sheep(r) {
        for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TURN;
            disc(ctx, Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.32, '#f6f0e2', '#b5a98e', 1.5);
        }
        disc(ctx, 0, 0, r * 0.74, '#f6f0e2');
        disc(ctx, 0, -r * 0.62, r * 0.34, '#4a3a2c');
        for (const side of [-1, 1]) disc(ctx, side * r * 0.36, -r * 0.5, r * 0.13, '#4a3a2c');
    },
    jar(r) {
        disc(ctx, 0, 0, r, '#b5562d', '#6f2f14', 3);
        disc(ctx, 0, 0, r * 0.62, '#cf7448', '#6f2f14');
        disc(ctx, 0, 0, r * 0.4, '#3b6f96');
    },
    pool(r) {
        disc(ctx, 0, 0, r, '#efe4c8', '#6b5636', 2.5);
        disc(ctx, 0, 0, r * 0.76, '#2f7fa8');
        disc(ctx, 0, 0, r * 0.48, null, 'rgba(255, 255, 255, 0.45)', 2);
        disc(ctx, 0, 0, r * 0.22, null, 'rgba(255, 255, 255, 0.45)', 2);
    },
    well(r) {
        disc(ctx, 0, 0, r, '#4f4433');
        blocks(r, r * 0.6, 10, '#ded2b6', '#c2b492');
        disc(ctx, 0, 0, r * 0.56, '#1d3c50');
    },
    tower(r) {
        disc(ctx, 0, 0, r, '#4f4433');
        blocks(r, r * 0.72, 12, '#e6d5ab', '#c4ad7c');
        disc(ctx, 0, 0, r * 0.66, '#cdb888', '#7d6a45');
        disc(ctx, 0, 0, r * 0.2, '#7d6a45');
    },
    palm(r) {
        disc(ctx, 0, 0, r, 'rgba(38, 66, 28, 0.8)');
        leaves(r, 8, '#5d9440', '#2f5a1f');
        disc(ctx, 0, 0, r * 0.2, '#7b5227');
    },
    booth(r) {
        disc(ctx, 0, 0, r, '#5f4420', '#3c2a12', 2.5);
        leaves(r, 11, '#6f9c49', '#37601f');
        leaves(r * 0.6, 7, '#86b35c', '#37601f');
    },
};

function drawThing({ kind, x, y, r }) {
    ctx.beginPath();
    ctx.ellipse(x + 3, y + 5, r, r, 0, 0, TURN);
    ctx.fillStyle = 'rgba(40, 25, 5, 0.28)';
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    PAINT[kind](r);
    ctx.restore();
}

// ---------------------------------------------------------------------------
// The players
// ---------------------------------------------------------------------------

/** One child from above, behind a bat. `way` is 1 facing right, -1 facing left. */
function drawPlayer(bat, way, colour) {
    ctx.save();
    ctx.translate(bat.x, bat.y);
    ctx.scale(way, 1);
    ctx.strokeStyle = '#a9744a'; // arms
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -15);
    ctx.lineTo(-5, -13);
    ctx.moveTo(-18, 15);
    ctx.lineTo(-5, 13);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-19, 0, 9, 20, 0, 0, TURN);
    ctx.fillStyle = colour;
    ctx.fill();
    disc(ctx, -17, 0, 9, '#33210f');
    ctx.strokeStyle = '#f3e3b5'; // a headband
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-17, 0, 8, -1.2, 1.2);
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-BAT_W / 2, -bat.h / 2, BAT_W, bat.h, 4);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.strokeStyle = '#fff6df';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
}

function drawBall() {
    disc(ctx, ball.x + 2, ball.y + 4, BALL_R, 'rgba(40, 25, 5, 0.35)');
    disc(ctx, ball.x, ball.y, BALL_R - 1, '#fffdf4', '#2a1606', 2);
}

/** Which way the ball is about to go. */
function drawServe() {
    const way = Math.sign(ball.vx);
    const x = ball.x + way * 34;
    ctx.beginPath();
    ctx.moveTo(x + way * 12, ball.y);
    ctx.lineTo(x, ball.y - 9);
    ctx.lineTo(x, ball.y + 9);
    ctx.closePath();
    ctx.fillStyle = '#fffdf4';
    ctx.strokeStyle = '#2a1606';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
}

/** The points, in chalk on the ground. */
function drawPoints() {
    ctx.fillStyle = 'rgba(255, 252, 240, 0.55)';
    ctx.font = '700 76px system-ui, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.fillText(points.yours, WIDTH / 2 - 40, 24);
    ctx.textAlign = 'left';
    ctx.fillText(points.theirs, WIDTH / 2 + 40, 24);
}

function draw() {
    paintBackdrop();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, WALL * scale);
    drawPoints();
    thingsNow().forEach(drawThing);
    drawPlayer(you, 1, YOU_COLOUR);
    drawPlayer(friend, -1, FRIEND_COLOURS[(level - 1) % FRIEND_COLOURS.length]);
    if (state === 'playing' && wait > 0) drawServe();
    drawBall();
}
