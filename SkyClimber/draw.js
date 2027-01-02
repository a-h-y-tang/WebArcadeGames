// Clefts of the Rock: the picture. Reads the state in game.js and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The board is drawn in these units, whatever its size on the screen.
const W = 560;
const H = 480;
const CELL_W = W / COLS;
const CELL_H = 60;
const GROUND_H = H - VIEW_ROWS * CELL_H;

const LEFT_TINT = '#4cc9ff';
const RIGHT_TINT = '#ffb52e';

const REASONS = {
    edge: 'No holds that way',
    taken: 'The other hand is there',
    cross: 'Hands cannot cross',
    reach: 'Too far: bring the other hand',
    shut: 'Nothing to hold there',
};

const cellX = (col) => col * CELL_W;
const cellY = (row) => H - GROUND_H - (row - camRow + 1) * CELL_H;

/** A number from 0 to 1 that is always the same for the same place. */
function speck(row, col, k) {
    const n = Math.sin(row * 127.1 + col * 311.7 + k * 74.7 + level * 19.3) * 43758.5453;
    return n - Math.floor(n);
}

/** Lettering that stays readable when the board is small. */
function setFont(size) {
    const shown = canvas.clientWidth / W || 1;
    ctx.font = `600 ${Math.max(size, 12 / shown)}px "Segoe UI", system-ui, sans-serif`;
}

function shape(points, fill) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
}

function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function drawSky([top, bottom]) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    const base = cellY(roofRow);
    if (base < 0) return;
    for (let i = 0; i < 3; i++) { // clouds stand over the summit
        const x = 90 + i * 190;
        const y = base - 70 - (i % 2) * 26;
        for (const [dx, r] of [[-22, 12], [0, 18], [24, 13]]) circle(x + dx, y, r, 'rgba(255, 255, 255, 0.6)');
    }
}

/** The grain of the rock in one place: a lit facet and a crack. */
function drawGrain(row, col, shade) {
    const x = cellX(col);
    const y = cellY(row);
    const at = (k, w, h) => [x + speck(row, col, k) * w, y + speck(row, col, k + 1) * h];
    shape([at(1, CELL_W, 20), at(3, CELL_W, CELL_H), at(5, 30, CELL_H)], 'rgba(255, 255, 255, 0.07)');
    ctx.beginPath();
    ctx.moveTo(...at(7, 30, CELL_H));
    ctx.lineTo(...at(9, CELL_W, CELL_H));
    ctx.lineTo(...at(11, CELL_W, CELL_H));
    ctx.strokeStyle = shade;
    ctx.lineWidth = 1.5;
    ctx.stroke();
}

/** The outline of a cleft, a little different in each place. */
function cleftShape(row, col) {
    const x = cellX(col);
    const y = cellY(row);
    const wob = (k) => speck(row, col, k) * 7;
    return [
        [x + 10 + wob(20), y + 15 + wob(21)], [x + 30 + wob(22), y + 8 + wob(23)], [x + 54 + wob(24), y + 9 + wob(25)],
        [x + 66 + wob(26), y + 20 + wob(27)], [x + 69, y + 48], [x + 11, y + 48],
    ];
}

function drawCleft(row, col, [, , , shade]) {
    const cleft = wall[row][col];
    if (cleft.state === 'bare') return;
    const x = cellX(col);
    const y = cellY(row);
    const outline = cleftShape(row, col);
    shape(outline, '#2b211c');

    const decor = speck(row, col, 30);
    if (cleft.state === 'open' && decor < 0.07) { // a dove at home in the rock
        circle(x + 44, y + 39, 8, '#e9eef3');
        circle(x + 52, y + 31, 5, '#e9eef3');
        shape([[x + 57, y + 30], [x + 62, y + 32], [x + 57, y + 33]], '#d98a4a');
        circle(x + 53, y + 30, 1, '#222');
    } else if (cleft.state === 'open' && decor > 0.86) { // a tuft of green
        for (const dx of [-7, 0, 7]) shape([[x + 24 + dx - 3, y + 48], [x + 24 + dx * 1.6, y + 31], [x + 24 + dx + 3, y + 48]], '#6f9a4a');
    }

    if (cleft.state !== 'open') {
        // Stones come down into the cleft: amber while it can still be left, grey once it is full.
        const closing = cleft.state === 'closing';
        const full = closing ? 1 - cleft.timer / LOOSE_WARNING : 1;
        ctx.save();
        ctx.beginPath();
        outline.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.clip();
        for (let i = 0; i < 15; i++) {
            const cx = x + 14 + (i % 5) * 13 + speck(row, col, 40 + i) * 5;
            const cy = y + 42 - Math.floor(i / 5) * 13 - (1 - full) * 34;
            circle(cx, cy, 8.5, closing ? '#f2a02c' : '#9b948c');
            circle(cx - 2, cy - 2, 4, closing ? '#ffd07a' : '#b9b2a9');
        }
        ctx.restore();
        ctx.beginPath();
        outline.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        ctx.strokeStyle = closing ? '#fff3c4' : shade;
        ctx.lineWidth = closing ? 3 : 2;
        ctx.stroke();
        return;
    }
    // The ledge the climber holds, so that an open cleft reads as one.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x + 8, y + 52, CELL_W - 16, 3);
    ctx.fillStyle = '#f0e5cf';
    ctx.fillRect(x + 7, y + 47, CELL_W - 14, 5);
}

function drawRock(colours) {
    const [, , rock, shade] = colours;
    const bottom = Math.max(0, Math.floor(camRow));
    const top = Math.min(roofRow, Math.ceil(camRow + VIEW_ROWS));
    const crest = cellY(roofRow);
    if (crest > -40) { // the crest is uneven, and green
        const ridge = Array.from({ length: 15 }, (_, i) => [(i * W) / 14, crest - 4 - speck(roofRow, i, 3) * 12]);
        shape([...ridge.map(([x, y]) => [x, y - 8]), [W, crest + 10], [0, crest + 10]], '#6b9a45');
        shape([...ridge, [W, H], [0, H]], rock);
        drawOlive(W * 0.84, crest - 10);
    } else {
        ctx.fillStyle = rock;
        ctx.fillRect(0, 0, W, H);
    }
    for (let row = bottom; row <= top; row++) for (let col = 0; col < COLS; col++) drawGrain(row, col, shade);
    for (let row = bottom; row <= top; row++) for (let col = 0; col < COLS; col++) drawCleft(row, col, colours);

    const ground = cellY(-1); // the top of the ground at the foot
    if (ground < H) {
        ctx.fillStyle = '#7ba34f';
        ctx.fillRect(0, ground, W, H - ground);
        ctx.fillStyle = '#93ba62';
        ctx.fillRect(0, ground, W, 5);
    }
}

function drawOlive(x, y) {
    ctx.strokeStyle = '#6d5137';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 7, y - 14, x + 2, y - 28);
    ctx.stroke();
    for (const [dx, dy, r] of [[-14, -32, 12], [2, -42, 14], [17, -32, 12]]) circle(x + dx, y + dy, r, '#7c9460');
}

function drawClimber() {
    const point = (hand) => [cellX(hand.col) + CELL_W / 2, cellY(hand.row) + 48];
    const [[lx, ly], [rx, ry]] = [point(leftHand), point(rightHand)];
    const x = (lx + rx) / 2;
    const y = (ly + ry) / 2 + 30;
    const faint = state === 'running' && invuln > 0 && Math.floor(invuln * 8) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = faint ? 0.45 : 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const limb = (from, bend, to, width, colour) => {
        ctx.beginPath();
        ctx.moveTo(...from);
        ctx.quadraticCurveTo(...bend, ...to);
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.stroke();
    };
    const skin = '#b9794f';
    // Legs, then the tunic, then the arms over it, and the back of the head.
    limb([x - 5, y + 22], [x - 18, y + 30], [x - 13, y + 44], 7, skin);
    limb([x + 5, y + 22], [x + 18, y + 30], [x + 13, y + 44], 7, skin);
    shape([[x - 11, y - 7], [x + 11, y - 7], [x + 15, y + 27], [x - 15, y + 27]], '#f6efe0');
    shape([[x - 12.5, y + 9], [x + 12.5, y + 9], [x + 13.5, y + 15], [x - 13.5, y + 15]], '#a8412f');
    limb([x - 8, y - 3], [lx - 10, (y + ly) / 2], [lx, ly], 7, skin);
    limb([x + 8, y - 3], [rx + 10, (y + ry) / 2], [rx, ry], 7, skin);
    limb([x - 9, y - 3], [x - 13, y - 5], [(x - 9) * 0.7 + lx * 0.3, (y - 3) * 0.7 + ly * 0.3], 10, '#f6efe0');
    limb([x + 9, y - 3], [x + 13, y - 5], [(x + 9) * 0.7 + rx * 0.3, (y - 3) * 0.7 + ry * 0.3], 10, '#f6efe0');
    circle(x, y - 15, 10, '#4a3022');
    shape([[x - 10.5, y - 18], [x + 10.5, y - 18], [x + 10, y - 13], [x - 10, y - 13]], '#a8412f');
    ctx.restore();

    for (const [hx, hy, tint] of [[lx, ly, LEFT_TINT], [rx, ry, RIGHT_TINT]]) {
        circle(hx, hy, 9, '#20160f');
        circle(hx, hy, 7, tint);
    }
}

/** Frames the two clefts that are held, in the colours of the two pads. */
function drawGrips() {
    for (const [hand, tint, letter] of [[leftHand, LEFT_TINT, 'L'], [rightHand, RIGHT_TINT, 'R']]) {
        const x = cellX(hand.col) + 4;
        const y = cellY(hand.row) + 3;
        for (const [width, colour] of [[6, '#20160f'], [3, tint]]) {
            ctx.strokeStyle = colour;
            ctx.lineWidth = width;
            ctx.strokeRect(x, y, CELL_W - 8, CELL_H - 6);
        }
        const size = Math.max(16, 15 / (canvas.clientWidth / W || 1));
        ctx.fillStyle = tint;
        ctx.fillRect(letter === 'L' ? x : x + CELL_W - 8 - size, y, size, size);
        ctx.fillStyle = '#20160f';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        setFont(13);
        ctx.fillText(letter, letter === 'L' ? x + size / 2 : x + CELL_W - 8 - size / 2, y + size / 2 + 1);
    }
}

function drawStones() {
    const edge = topOfView() + 1;
    for (const stone of stones) {
        const x = cellX(stone.col) + CELL_W / 2;
        const y = cellY(stone.row) + CELL_H / 2;
        if (y > H + 30) continue;
        if (y > -20) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(stone.spin + stone.row);
            shape([[-17, -6], [-7, -17], [9, -15], [18, -2], [12, 14], [-5, 17], [-16, 8]], '#2a211b');
            shape([[-14, -5], [-6, -14], [8, -12], [15, -2], [10, 11], [-4, 14], [-13, 7]], '#8b7f76');
            shape([[-10, -5], [-5, -11], [6, -9], [2, -1]], '#b5aaa0');
            ctx.restore();
        } else if (stone.row < edge + MARK_ROWS) { // not in view yet: a mark where it will come
            const near = 1 - (stone.row - edge) / MARK_ROWS;
            ctx.globalAlpha = 0.45 + 0.55 * near;
            shape([[x - 15, 4], [x + 15, 4], [x, 24]], '#20160f');
            shape([[x - 11, 6], [x + 11, 6], [x, 20]], '#ff6a4d');
            ctx.globalAlpha = 1;
        }
    }
}

/** A line of words on a dark strip, kept inside the board. */
function drawWords(text, x, y, colour) {
    setFont(17);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2 + 12;
    const size = parseFloat(ctx.font.split(' ')[1]);
    const at = Math.min(Math.max(x, half + 4), W - half - 4);
    ctx.fillStyle = 'rgba(28, 19, 13, 0.88)';
    ctx.fillRect(at - half, y - size, half * 2, size * 2);
    ctx.fillStyle = colour;
    ctx.fillText(text, at, y + 1);
}

function draw() {
    const { colours } = mountain();
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawSky(colours);
    drawRock(colours);
    drawGrips();
    drawClimber();
    drawStones();
    if (notice) drawWords(notice.text, W / 2, 50, '#ffe2a6');
    if (refusal) {
        const x = (cellX(leftHand.col) + cellX(rightHand.col) + CELL_W) / 2;
        drawWords(REASONS[refusal.why], x, Math.min(cellY(handRow()) + 128, H - 20), refusal.which === 'left' ? LEFT_TINT : RIGHT_TINT);
    }
}
