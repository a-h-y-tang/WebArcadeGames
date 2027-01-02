// Pinball: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** Where the W × H table lies on the canvas, in CSS pixels. */
const view = { x: 0, y: 0, scale: 1, width: 0, height: 0, ratio: 1 };

const GLOW_MS = 260;
const POP_MS = 800;
const BANNER_MS = 1600;
const FULL = Math.PI * 2;

let glows = { bumpers: [], slings: [] }; // when each was last struck
let pops = [];                // { x, y, text, born }
let trail = [];               // where the ball has just been
let banner = null;            // { text, born }
let scenery = null;           // everything that does not move, kept until the table or the size changes
let now = 0;                  // the time of this frame, in milliseconds

const showBanner = (text) => { banner = { text, born: now }; };
function clearEffects() {
    glows = { bumpers: [], slings: [] };
    pops = [];
    trail = [];
    banner = null;
}

/** Shows what one step() did. */
function showHits(table, { bumpers, slings, lamps }) {
    for (const i of bumpers) glows.bumpers[i] = now;
    for (const i of slings) glows.slings[i] = now;
    for (const i of lamps) {
        const [x, y] = TABLES[table].lamps[i];
        pops.push({ x, y, text: `+${LAMP_POINTS}`, born: now });
    }
}

/** Matches the canvas to its box and the screen's pixels, and fits the whole table inside. */
function fitCanvas() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    if (!width || !height || (width === view.width && height === view.height && ratio === view.ratio)) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const scale = Math.min(width / W, height / H);
    Object.assign(view, { width, height, ratio, scale, x: (width - W * scale) / 2, y: (height - H * scale) / 2 });
    scenery = null;
}

function disc(c, x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, FULL);
    c.fillStyle = fill;
    c.fill();
}

function bar(c, [x1, y1, x2, y2], width, colour) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.lineWidth = width;
    c.lineCap = 'round';
    c.strokeStyle = colour;
    c.stroke();
}

/** A soft round light. */
function glow(c, x, y, r, rgb, strength) {
    const light = c.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `rgba(${rgb}, ${strength})`);
    light.addColorStop(1, `rgba(${rgb}, 0)`);
    disc(c, x, y, r, light);
}

// ---------------------------------------------------------------------------
// The table itself
// ---------------------------------------------------------------------------

const RAIL = '#c9d2ee';
const RAIL_SHADE = 'rgba(0, 0, 0, 0.35)';

function outline(c) {
    c.beginPath();
    c.moveTo(EDGE.left, H + 20);
    c.lineTo(EDGE.left, ARCH.y);
    c.arc(ARCH.left, ARCH.y, ARCH.r, Math.PI, 1.5 * Math.PI);
    c.arc(ARCH.right, ARCH.y, ARCH.r, 1.5 * Math.PI, FULL);
    c.lineTo(EDGE.right, H + 20);
}

function rail(c, line) {
    const [x1, y1, x2, y2] = line;
    bar(c, [x1 + 2, y1 + 3, x2 + 2, y2 + 3], 2 * RAIL_R, RAIL_SHADE);
    bar(c, line, 2 * RAIL_R, RAIL);
}

function paintScenery(index) {
    const { hue, rails = [], lines, lamps } = TABLES[index];
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const c = image.getContext('2d');
    const k = view.ratio * view.scale;
    c.setTransform(k, 0, 0, k, view.ratio * view.x, view.ratio * view.y);

    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    outline(c);
    const ground = c.createLinearGradient(0, 0, 0, H);
    ground.addColorStop(0, `hsl(${hue}, 52%, 25%)`);
    ground.addColorStop(1, `hsl(${hue + 18}, 55%, 11%)`);
    c.fillStyle = ground;
    c.fill();

    c.save();
    c.clip();
    // Rays from the head of the table, and the same scatter of stars each time.
    for (let i = -7; i <= 7; i++) {
        c.beginPath();
        c.moveTo(179, -60);
        c.lineTo(179 + i * 75 - 16, H);
        c.lineTo(179 + i * 75 + 16, H);
        c.fillStyle = `hsla(${hue}, 80%, 75%, 0.045)`;
        c.fill();
    }
    for (let i = 0; i < 90; i++) {
        disc(c, W * ((i * 0.618034) % 1), H * ((i * 0.754878) % 1), i % 6 ? 0.7 : 1.3, `hsla(${hue}, 90%, 88%, 0.35)`);
    }
    c.fillStyle = 'rgba(0, 0, 0, 0.28)';
    c.fillRect(LANE.wall, 140, EDGE.right - LANE.wall, H);
    // Below the guides is under the machine, out of play.
    for (const [x, tip] of [[EDGE.left, PIVOT.left], [LANE.wall, PIVOT.right]]) {
        c.beginPath();
        c.moveTo(x, 470);
        c.lineTo(tip, FLIPPER.y);
        c.lineTo(tip, H);
        c.lineTo(x, H);
        c.fillStyle = `hsl(${hue + 18}, 45%, 8%)`;
        c.fill();
    }
    c.restore();

    // The picture the lamps make, faint until they are lit.
    for (const run of lines) {
        for (let i = 1; i < run.length; i++) {
            bar(c, [...lamps[run[i - 1]], ...lamps[run[i]]], 2, `hsla(${hue}, 80%, 82%, 0.22)`);
        }
    }

    for (const { kick, back } of SLINGS) {
        c.beginPath();
        c.moveTo(kick[0], kick[1]);
        c.lineTo(kick[2], kick[3]);
        c.lineTo(back[1][0], back[1][1]);
        c.closePath();
        c.fillStyle = `hsl(${hue}, 45%, 32%)`;
        c.fill();
        back.forEach((w) => rail(c, w));
    }
    [...WALLS, ...rails].forEach((w) => rail(c, w));
    outline(c);
    c.lineWidth = 5;
    c.strokeStyle = RAIL;
    c.stroke();
    c.restore();
    return { image, index };
}

// ---------------------------------------------------------------------------
// What moves, glows or lights up
// ---------------------------------------------------------------------------

/** 1 when just struck, down to 0. */
const heat = (when) => (when === undefined ? 0 : Math.max(0, 1 - (now - when) / GLOW_MS));

function drawLamps({ table, lit }) {
    const { lamps, lines } = TABLES[table];
    for (const run of lines) {
        for (let i = 1; i < run.length; i++) {
            if (lit[run[i - 1]] && lit[run[i]]) bar(ctx, [...lamps[run[i - 1]], ...lamps[run[i]]], 3, 'rgba(255, 224, 140, 0.9)');
        }
    }
    lamps.forEach(([x, y], i) => {
        if (lit[i]) {
            glow(ctx, x, y, LAMP_R * 2.6, '255, 214, 120', 0.6);
            disc(ctx, x, y, LAMP_R, '#ffd873');
            disc(ctx, x, y, LAMP_R * 0.5, '#fffdf2');
        } else {
            disc(ctx, x, y, LAMP_R, 'rgba(6, 8, 20, 0.75)');
            ctx.beginPath();
            ctx.arc(x, y, LAMP_R - 1, 0, FULL);
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(255, 224, 150, 0.75)';
            ctx.stroke();
        }
    });
}

/** A brass cymbal seen from above. */
function drawBumper([x, y, r, points], struck) {
    if (struck) glow(ctx, x, y, r * (1.5 + 0.4 * struck), '255, 226, 150', 0.8 * struck);
    disc(ctx, x + 2, y + 4, r, 'rgba(0, 0, 0, 0.4)');
    const brass = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
    brass.addColorStop(0, '#fff3c4');
    brass.addColorStop(0.55, struck > 0.4 ? '#ffd968' : '#e0a83a');
    brass.addColorStop(1, '#8f5d16');
    disc(ctx, x, y, r, brass);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(90, 52, 8, 0.45)';
    for (const ring of [0.82, 0.64]) {
        ctx.beginPath();
        ctx.arc(x, y, r * ring, 0, FULL);
        ctx.stroke();
    }
    ctx.fillStyle = '#3d2405';
    ctx.font = `700 ${r > 20 ? 14 : 12}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(points, x, y + 1);
    ctx.textBaseline = 'alphabetic';
}

function drawSling({ kick: [x1, y1, x2, y2] }, struck) {
    bar(ctx, [x1, y1, x2, y2], 2 * RAIL_R + 3 * struck, struck ? '#fff3c4' : '#ffb35c');
}

function drawFlipper(side, lift) {
    const line = flipperLine(side, lift);
    const [x1, y1, x2, y2] = line;
    bar(ctx, [x1 + 2, y1 + 4, x2 + 2, y2 + 4], 2 * FLIPPER.r, 'rgba(0, 0, 0, 0.4)');
    bar(ctx, line, 2 * FLIPPER.r, '#f4f6ff');
    bar(ctx, line, 2 * FLIPPER.r - 5, '#d84b4b');
    disc(ctx, x1, y1, 4, '#f4f6ff');
}

/** The plunger under a waiting ball, and the way it will go. */
function drawLane({ ball }) {
    bar(ctx, [LANE.x, LANE.y + BALL_R + 4, LANE.x, H], 6, '#8c97bd');
    bar(ctx, [LANE.x - 9, LANE.y + BALL_R + 3, LANE.x + 9, LANE.y + BALL_R + 3], 5, '#d84b4b');
    if (ball.out) bar(ctx, GATE, 3, 'rgba(201, 210, 238, 0.8)');
    if (!ball.held) return;
    for (let i = 0; i < 3; i++) {
        const y = LANE.y - 34 - i * 18;
        const on = (now / 260) % 3;
        ctx.globalAlpha = Math.floor(on) === i ? 1 : 0.35;
        ctx.beginPath();
        ctx.moveTo(LANE.x - 8, y + 6);
        ctx.lineTo(LANE.x, y - 3);
        ctx.lineTo(LANE.x + 8, y + 6);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffd873';
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

/** Between the flippers, while a lost ball would come back. */
function drawSaver({ saver, ball }) {
    if (ball.held || !saver) return;
    ctx.globalAlpha = Math.min(1, saver / 1.5);
    ctx.fillStyle = '#ffd873';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Ball saver', (PIVOT.left + PIVOT.right) / 2, 606);
    ctx.globalAlpha = 1;
}

function drawBall(ball) {
    if (ball.held) trail = [];
    else trail.push({ x: ball.x, y: ball.y });
    if (trail.length > 10) trail.shift();
    trail.forEach((p, i) => {
        const k = (i + 1) / trail.length;
        disc(ctx, p.x, p.y, BALL_R * 0.85 * k, `rgba(220, 230, 255, ${0.22 * k})`);
    });
    disc(ctx, ball.x + 2, ball.y + 3, BALL_R, 'rgba(0, 0, 0, 0.4)');
    const steel = ctx.createRadialGradient(ball.x - 3, ball.y - 4, 1, ball.x, ball.y, BALL_R);
    steel.addColorStop(0, '#ffffff');
    steel.addColorStop(0.5, '#d4dcf0');
    steel.addColorStop(1, '#7f8bab');
    disc(ctx, ball.x, ball.y, BALL_R, steel);
}

function drawPops() {
    pops = pops.filter((p) => now - p.born < POP_MS);
    ctx.textAlign = 'center';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    for (const p of pops) {
        const k = (now - p.born) / POP_MS;
        ctx.globalAlpha = 1 - k;
        ctx.fillText(p.text, p.x, p.y - 16 - k * 16);
    }
    ctx.globalAlpha = 1;
}

function drawBanner() {
    if (!banner || now - banner.born > BANNER_MS) return;
    ctx.globalAlpha = Math.min(1, (BANNER_MS - (now - banner.born)) / 500);
    ctx.textAlign = 'center';
    ctx.font = '600 28px Georgia, serif';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6, 8, 20, 0.85)';
    ctx.strokeText(banner.text, 179, 425, 300);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillText(banner.text, 179, 425, 300);
    ctx.globalAlpha = 1;
}

function draw(run) {
    if (!view.width) return;
    if (!scenery || scenery.index !== run.table) scenery = paintScenery(run.table);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(scenery.image, 0, 0);
    const k = view.ratio * view.scale;
    ctx.setTransform(k, 0, 0, k, view.ratio * view.x, view.ratio * view.y);

    drawLamps(run);
    drawLane(run);
    drawSaver(run);
    SLINGS.forEach((s, i) => drawSling(s, heat(glows.slings[i])));
    TABLES[run.table].bumpers.forEach((b, i) => drawBumper(b, heat(glows.bumpers[i])));
    drawBall(run.ball);
    drawFlipper('left', run.lift.left);
    drawFlipper('right', run.lift.right);
    drawPops();
    drawBanner();
}
