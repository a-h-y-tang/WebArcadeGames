// Four Anchors: the board, drawn on a canvas `viewSize` CSS pixels square. The top
// seventh is sky, with the ship; the six rows of the sea lie below it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const COLOURS = {
    shallow: '#1f6f9c', deep: '#0c2f55', well: '#081c36', chosen: '#123c66', rope: '#e2cfa4',
    hull: '#6b4326', rock: '#8d949c', crack: '#5f666e', ring: '#ffffff', hint: '#7dffb0',
    [RED]: '#e5484d', [YELLOW]: '#f5c518',
};
const MARK = { [RED]: '#5a0d12', [YELLOW]: '#6b4c00' }; // the sign on each anchor

// The sky over the voyage: fair at first, dark in the storm, and day at the end.
const SKIES = {
    fair: ['#5fa8d8', '#cfe8f2'], grey: ['#5b7186', '#a9b9c4'], storm: ['#1c2638', '#46566c'],
    night: ['#070d1c', '#1d2c4a'], dawn: ['#5a6fb5', '#ffc48a'],
};
const SKY_AT = ['fair', 'fair', 'fair', 'fair', 'grey', 'grey', 'storm', 'storm', 'night', 'night', 'night', 'dawn'];

const FALL_MS = 170;   // for the first row; the time grows as the square root of the depth

let viewSize = 400;
let cursor = -1;       // the column chosen with the arrow keys, or -1
let pointed = -1;      // the column under the mouse or finger, or -1
let castAt = -Infinity; // when the last anchor was cast

const cellSize = () => viewSize / COLS;
const cellCentre = (i) => ({ x: ((i % COLS) + 0.5) * cellSize(), y: (Math.floor(i / COLS) + 1.5) * cellSize() });
const fallTime = () => FALL_MS * Math.sqrt(Math.floor(game.last / COLS) + 1);

/** Lets the last anchor fall, or, with false, shows everything at rest. */
function animate(moving = true) {
    castAt = moving && !calm.matches ? performance.now() : -Infinity;
    if (moving && !calm.matches) requestAnimationFrame(fall);
}

function fall(now) {
    draw(now);
    if (game.last >= 0 && now < castAt + fallTime()) requestAnimationFrame(fall);
}

// ---------------------------------------------------------------------------

function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function downward(top, bottom, y1, y2) {
    const fill = ctx.createLinearGradient(0, y1, 0, y2);
    fill.addColorStop(0, top);
    fill.addColorStop(1, bottom);
    return fill;
}

/** Red's sign: an iron anchor. */
function drawIron(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y - r * 0.5, r * 0.13, 0, Math.PI * 2);
    ctx.moveTo(x, y - r * 0.36);
    ctx.lineTo(x, y + r * 0.55);
    ctx.moveTo(x - r * 0.3, y - r * 0.16);
    ctx.lineTo(x + r * 0.3, y - r * 0.16);
    ctx.moveTo(x + r * 0.5, y + r * 0.1);
    ctx.arc(x, y + r * 0.05, r * 0.5, 0.1, Math.PI - 0.1);
    ctx.stroke();
}

/** Yellow's sign: an anchor of pierced stone. */
function drawStone(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.6);
    ctx.lineTo(x + r * 0.52, y + r * 0.42);
    ctx.lineTo(x - r * 0.52, y + r * 0.42);
    ctx.closePath();
    ctx.moveTo(x + r * 0.14, y);
    ctx.arc(x, y, r * 0.14, 0, Math.PI * 2);
    ctx.stroke();
}

function drawAnchor({ x, y }, side) {
    const r = cellSize() * 0.41;
    circle(x, y, r, COLOURS[side]);
    ctx.strokeStyle = MARK[side];
    ctx.lineWidth = r * 0.14;
    ctx.lineCap = ctx.lineJoin = 'round';
    (side === RED ? drawIron : drawStone)(x, y, r);
}

function drawRock({ x, y }) {
    const r = cellSize() * 0.46;
    ctx.beginPath();
    for (const [dx, dy] of [[-1, 1], [-0.85, 0.1], [-0.35, -0.65], [0.25, -0.8], [0.8, -0.1], [1, 1]]) {
        ctx.lineTo(x + dx * r, y + dy * r);
    }
    ctx.closePath();
    ctx.fillStyle = COLOURS.rock;
    ctx.fill();
    ctx.strokeStyle = COLOURS.crack;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.35, y - r * 0.6);
    ctx.lineTo(x - r * 0.1, y + r * 0.1);
    ctx.lineTo(x - r * 0.4, y + r * 0.6);
    ctx.stroke();
}

function ring({ x, y }, colour, width = 0.07) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = cellSize() * width;
    ctx.beginPath();
    ctx.arc(x, y, cellSize() * 0.43, 0, Math.PI * 2);
    ctx.stroke();
}

function drawSky() {
    const s = cellSize();
    const name = game.state === 'gameover' && game.winner === 'red' ? 'dawn' : twoPlayers ? 'fair' : SKY_AT[placeShown().place - 1];
    ctx.fillStyle = downward(...SKIES[name], 0, s);
    ctx.fillRect(0, 0, viewSize, s);
    if (name !== 'night') return;
    for (let k = 0; k < 14; k++) circle(((k * 0.618) % 1) * viewSize, ((k * 0.37) % 0.6) * s + s * 0.08, s * 0.014, '#dfe8ff');
}

/** The ship stands over a column, its sail in the colour of whoever is casting. */
function drawShip(col, side) {
    const s = cellSize(), x = (col + 0.5) * s;
    ctx.strokeStyle = ctx.fillStyle = COLOURS.hull;
    ctx.lineWidth = s * 0.05;
    ctx.beginPath();
    ctx.moveTo(x, s * 0.72);
    ctx.lineTo(x, s * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - s * 0.47, s * 0.6);
    ctx.quadraticCurveTo(x, s * 0.82, x + s * 0.47, s * 0.56);
    ctx.quadraticCurveTo(x + s * 0.4, s, x, s);
    ctx.quadraticCurveTo(x - s * 0.36, s, x - s * 0.47, s * 0.6);
    ctx.fill();
    ctx.fillStyle = COLOURS[side];
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, s * 0.14);
    ctx.lineTo(x + s * 0.3, s * 0.14);
    ctx.quadraticCurveTo(x + s * 0.4, s * 0.38, x + s * 0.28, s * 0.6);
    ctx.lineTo(x - s * 0.28, s * 0.6);
    ctx.quadraticCurveTo(x - s * 0.18, s * 0.38, x - s * 0.3, s * 0.14);
    ctx.fill();
}

function draw(now = performance.now()) {
    const scale = canvas.width / viewSize, s = cellSize();
    const { cells, turn } = game.pos;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawSky();
    ctx.fillStyle = downward(COLOURS.shallow, COLOURS.deep, s, viewSize);
    ctx.fillRect(0, s, viewSize, viewSize - s);

    const at = yourTurn() ? (cursor >= 0 ? cursor : pointed) : -1;
    const progress = game.last >= 0 ? Math.min(1, Math.max(0, (now - castAt) / fallTime())) : 1;
    const falling = progress < 1;
    const won = game.state === 'gameover' && !falling ? winningCells(game.pos) : [];

    for (let i = 0; i < cells.length; i++) {
        const centre = cellCentre(i);
        circle(centre.x, centre.y, s * 0.41, i % COLS === at ? COLOURS.chosen : COLOURS.well);
        if (cells[i] === ROCK) drawRock(centre);
        else if (cells[i] && !(falling && i === game.last)) {
            ctx.globalAlpha = won.length && !won.includes(i) ? 0.45 : 1;
            drawAnchor(centre, cells[i]);
            ctx.globalAlpha = 1;
        }
    }
    for (const i of won) ring(cellCentre(i), COLOURS.ring, 0.09);

    if (falling) {
        const { x, y } = cellCentre(game.last);
        const top = s * 0.9, depth = top + (y - top) * progress * progress;
        ctx.strokeStyle = COLOURS.rope;
        ctx.lineWidth = s * 0.04;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, depth);
        ctx.stroke();
        drawAnchor({ x, y: depth }, cells[game.last]);
    } else if (game.last >= 0 && !won.length) {
        ring(cellCentre(game.last), COLOURS.ring, 0.035);
    }

    // The ship stays over an anchor until it has settled, then goes where it is wanted.
    if (falling || (at < 0 && game.last >= 0)) drawShip(game.last % COLS, falling || game.state === 'gameover' ? cells[game.last] : turn);
    else drawShip(at < 0 ? 3 : at, turn);

    if (at >= 0 && landingCell(game.pos, at) >= 0) {
        ctx.globalAlpha = 0.45;
        drawAnchor(cellCentre(landingCell(game.pos, at)), turn);
        ctx.globalAlpha = 1;
    }
    if (yourTurn() && game.hint >= 0) ring(cellCentre(landingCell(game.pos, game.hint)), COLOURS.hint, 0.09);
}
