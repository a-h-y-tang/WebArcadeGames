// Gopher Wood: the picture. draw() paints `game` in world units, 60 to a piece
// of trunk, with x = 0 at the middle of the trunk and y = 0 on the ground,
// going up below zero. `view` says how those fit the canvas.

const PIECE = 60;
const TRUNK_W = 70;
const BRANCH = 62;
const GROUND = 48;                               // depth of ground shown under the trunk
const MIN_H = PIECES * PIECE + GROUND + 20;      // the whole trunk, and some leaves on top
const MIN_W = 290;                               // the trunk, both branches and their leaves

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const view = { scale: 1, w: MIN_W, h: MIN_H };
const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Things that move for show only. The rules never look at them.
const show = { chunks: [], swing: 0, drop: 0 };

/** Fits the canvas to its box, sharp on any screen. The world is widened or raised to fill it. */
function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    view.scale = Math.min(width / MIN_W, height / MIN_H);
    view.w = width / view.scale;
    view.h = height / view.scale;
    draw();
}

/** The show for one chop: the axe comes round, the trunk drops, the cut piece flies off. */
function showChop(side, landed) {
    show.swing = 0.1;
    if (calmMotion.matches) return;
    show.drop = 1;
    if (landed) {
        const away = side === 'left' ? 1 : -1;
        show.chunks.push({ x: 0, y: -PIECE / 2, vx: away * 420, vy: -260, turn: 0, spin: away * 8 });
    }
}

function clearShow() {
    Object.assign(show, { chunks: [], swing: 0, drop: 0 });
}

/** Moves the show on. Returns whether anything is still moving. */
function stepShow(seconds) {
    show.swing = Math.max(0, show.swing - seconds);
    show.drop = Math.max(0, show.drop - seconds / 0.07);
    for (const c of show.chunks) {
        c.vy += 1400 * seconds;
        c.x += c.vx * seconds;
        c.y += c.vy * seconds;
        c.turn += c.spin * seconds;
    }
    show.chunks = show.chunks.filter((c) => c.y < GROUND + PIECE);
    return show.swing > 0 || show.drop > 0 || show.chunks.length > 0;
}

// ---------------------------------------------------------------------
// Painting
// ---------------------------------------------------------------------

function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
}

function blob(color, x, y, r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

function shape(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.fill();
}

const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

/** How much of the ark stands, from 0 to 1. */
function arkBuilt() {
    if (game.phase === 'none') return (loadReached() - 1) / STAGES.length;
    return (game.stage + game.planks / STAGES[game.stage].planks) / STAGES.length;
}

/** A clear sky that clouds over as the ark nears its end. */
function drawSky(built) {
    const { w, h } = view;
    const top = GROUND - h;
    const sky = ctx.createLinearGradient(0, top, 0, 0);
    sky.addColorStop(0, mix([92, 150, 205], [84, 98, 118], built));
    sky.addColorStop(1, mix([246, 226, 184], [176, 184, 190], built));
    ctx.fillStyle = sky;
    ctx.fillRect(-w / 2, top, w, h);

    const cloud = mix([255, 250, 240], [120, 130, 146], built);
    ctx.globalAlpha = 0.35 + built * 0.4;
    for (let i = 0; i * 210 < w + 200; i++) {
        const x = -w / 2 + i * 210 + 40;
        const y = top + 60 + ((i * 67) % 90);
        ctx.fillStyle = cloud;
        ctx.beginPath(); // one path, so that the parts do not show through each other
        ctx.arc(x, y, 24, 0, Math.PI * 2);
        ctx.arc(x + 28, y - 10, 30, 0, Math.PI * 2);
        ctx.arc(x + 62, y + 2, 22, 0, Math.PI * 2);
        ctx.rect(x, y, 62, 24);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

/** A row of cypresses, the gopher wood of most readings, on two far hills. */
function drawForest() {
    const { w } = view;
    for (const [base, height, gap, color] of [[-26, 118, 46, '#7fa08a'], [-12, 86, 58, '#5f8a68']]) {
        rect(color, -w / 2, base - 14, w, 40);
        const n = Math.ceil(w / gap / 2);
        for (let i = -n; i <= n; i++) {
            const x = i * gap + gap / 2;
            const tall = height * (0.75 + ((i * i * 7) % 5) / 12);
            shape(color, [[x - 11, base], [x - 9, base - tall * 0.5], [x, base - tall], [x + 9, base - tall * 0.5], [x + 11, base]]);
        }
    }
}

const HULL = [[-138, -62], [138, -62], [112, -4], [-112, -4]];

function hullPath() {
    ctx.beginPath();
    HULL.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.rect(-92, -98, 184, 36);          // the house
    ctx.moveTo(-104, -98);                // the roof
    ctx.lineTo(104, -98);
    ctx.lineTo(80, -114);
    ctx.lineTo(-80, -114);
    ctx.closePath();
}

/** The ark behind the tree: its frame at first, and planks from the keel up as they are cut. */
function drawArk(built) {
    ctx.save();
    ctx.translate(view.w > 700 ? Math.min(view.w / 4 + 20, 260) : 0, 0);
    hullPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(94, 64, 38, 0.6)';
    ctx.stroke();
    ctx.clip();
    ctx.beginPath();                      // ribs
    for (let x = -130; x <= 130; x += 20) { ctx.moveTo(x, -114); ctx.lineTo(x * 0.85, 0); }
    ctx.stroke();
    const top = -4 - 110 * built;
    for (let y = -4, i = 0; y > top; y -= 10, i++) {
        const h = Math.min(10, y - top);
        rect(i % 2 ? '#a87c50' : '#b38757', -140, y - h, 280, h);
    }
    if (built > 0.55) rect('#5b3d24', 34, -52, 26, 40);            // the door
    if (built > 0.85) for (const x of [-60, -20, 20, 60]) rect('#5b3d24', x - 6, -90, 12, 10);
    ctx.restore();
}

function drawGround() {
    const { w } = view;
    rect('#4d7a45', -w / 2, 0, w, GROUND + 1);
    rect('#6b9a58', -w / 2, 0, w, 6);
    rect('#3f6639', -w / 2, 26, w, GROUND - 25);
}

function drawLog(x, y) {
    rect('#8a5a30', x - TRUNK_W / 2, y, TRUNK_W, PIECE);
    rect('#6f4524', x - TRUNK_W / 2, y, 12, PIECE);
    rect('#a06c3c', x + TRUNK_W / 2 - 14, y, 14, PIECE);
    rect('#5f3a1e', x - 12, y + 12, 4, 22);
    rect('#5f3a1e', x + 10, y + 28, 4, 20);
    rect('#54331a', x - TRUNK_W / 2, y + PIECE - 2, TRUNK_W, 2);
}

function drawBranch(side, y) {
    const out = side === 'left' ? -1 : 1;
    const from = out * TRUNK_W / 2;
    const tip = from + out * BRANCH;
    shape('#6f4524', [[from, y - 9], [tip, y - 3], [tip, y + 3], [from, y + 9]]);
    blob('#2f6b3a', tip - out * 16, y + 4, 15);
    blob('#2f6b3a', tip, y + 2, 19);
    blob('#469150', tip - out * 6, y - 8, 14);
}

function drawTrunk() {
    // While it drops, the trunk is still a little higher than where it will rest.
    const lift = show.drop * PIECE;
    const top = -PIECES * PIECE - lift;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-view.w / 2, GROUND - view.h, view.w, view.h - GROUND);
    ctx.clip();
    for (let i = 0; i < PIECES; i++) drawLog(0, -(i + 1) * PIECE - lift);
    game.trunk.forEach((side, i) => {
        if (side !== 'none') drawBranch(side, -(i + 0.5) * PIECE - lift);
    });
    // Leaves hide where the trunk ends, however tall the window is.
    const roof = GROUND - view.h;
    for (let y = top - 6, row = 0; y > roof - 60; y -= 34, row++) {
        const reach = Math.min(3, 2 + row);
        for (let i = -reach; i <= reach; i++) blob(i % 2 ? '#2f6b3a' : '#387a44', i * 34 + (row % 2) * 12, y - Math.abs(i) * 2, 30);
    }
    ctx.restore();
}

function drawNoah() {
    const beaten = game.phase === 'over' && !game.won;
    ctx.save();
    // Drawn on the left, facing the trunk, and mirrored for the right.
    ctx.scale(game.side === 'left' ? 1 : -1, 1);
    // A branch in the way sends him a step back.
    ctx.translate(-TRUNK_W / 2 - (beaten && game.reason === 'branch' ? 98 : 44), 0);
    shape('#35568a', [[-11, -46], [11, -46], [16, -3], [-16, -3]]);   // robe
    rect('#d9b166', -12, -28, 24, 5);                                 // belt
    rect('#6b4423', -12, -4, 10, 4);
    rect('#6b4423', 3, -4, 10, 4);
    blob('#d9a679', 0, -56, 11);
    ctx.fillStyle = '#f3f1ec';                                        // hair and beard
    ctx.beginPath();
    ctx.arc(-1, -59, 12, Math.PI * 0.75, Math.PI * 1.9);
    ctx.fill();
    shape('#f3f1ec', [[-7, -52], [11, -53], [8, -40], [1, -36]]);
    rect('#2a1a10', 5, -59, 2.5, 2.5);

    ctx.translate(6, -38);                                            // arm and axe
    ctx.rotate(beaten ? 1.1 : show.swing > 0 ? 0.1 : -0.95);
    rect('#2b4872', 0, -4, 16, 8);
    rect('#8a5a2b', 10, -2.5, 34, 5);
    shape('#d4dbe2', [[36, -5], [47, -11], [50, 8], [36, 5]]);
    ctx.restore();
}

function drawChunks() {
    for (const c of show.chunks) {
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.turn);
        drawLog(0, -PIECE / 2);
        ctx.restore();
    }
}

function draw() {
    const k = canvas.width / view.w;
    ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height - GROUND * k);
    const built = arkBuilt();
    drawSky(built);
    drawForest();
    drawArk(built);
    drawGround();
    drawChunks(); // behind the trunk, so that they never hide a branch or Noah
    drawTrunk();
    drawNoah();
}
