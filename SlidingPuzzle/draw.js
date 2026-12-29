// Pitch the Camp: the picture. Everything is drawn from the state in game.js, in
// cells of `cellSize` CSS pixels, and nothing here changes that state.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const INK = {
    sand: '#d8b984', place: '#c6a26a', placeText: '#5a3d17',
    away: '#33557d', awayEdge: '#22405f', awayText: '#ffffff',
    home: '#f7cf6b', homeEdge: '#a8741a', homeText: '#3a2405',
    rock: '#8d7a66', rockLight: '#a89681', active: '#ffffff', hint: '#c2261c',
};
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const SLIDE_MS = 130;

let cellSize = 100;
let dirty = true;
let slide = null; // { before, dir, at }: tents on their way

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function redraw() { dirty = true; }

function showSlide(before, dir) {
    slide = calm.matches ? null : { before, dir, at: performance.now() };
    redraw();
}

/** Draws only when there is something new to see. */
function drawIfNeeded(now) {
    if (!dirty) return;
    const progress = slide ? Math.min(1, (now - slide.at) / SLIDE_MS) : 1;
    draw(progress);
    if (progress === 1) {
        slide = null;
        dirty = false;
    }
}

const middleOf = (i) => [((i % camp.cols) + 0.5) * cellSize, (Math.floor(i / camp.cols) + 0.5) * cellSize];

function draw(progress) {
    const ratio = canvas.width / (camp.cols * cellSize);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = INK.sand;
    ctx.fillRect(0, 0, camp.cols * cellSize, camp.rows * cellSize);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    camp.marks.forEach((mark, i) => {
        if (mark === '#') drawRock(i);
        else if (mark !== 'T') drawPlace(i);
    });
    drawTabernacle();
    if (board.filter((v) => v === GAP).length > 1 && state === 'playing') drawActive();

    const { x = 0, y = 0 } = slide ? behind(slide.dir, 1 - progress) : {};
    board.forEach((v, i) => {
        if (v <= 0) return;
        const moving = slide && slide.before[i] !== v;
        drawTent(v, i, moving ? x : 0, moving ? y : 0);
    });
    if (hint) drawHint();
}

/** How far a tent going `dir` still has to go, as an offset. */
function behind(dir, share) {
    const d = share * cellSize;
    return { up: { y: d }, down: { y: -d }, left: { x: d }, right: { x: -d } }[dir];
}

function box(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
}

/** The marked place for a tent. Its number stays in sight under the tent that stands there. */
function drawPlace(i) {
    const [x, y] = middleOf(i);
    const c = cellSize;
    ctx.fillStyle = INK.place;
    box(x - c * 0.47, y - c * 0.47, c * 0.94, c * 0.94, c * 0.1);
    ctx.fill();
    if (camp.goal[i] === GAP) return;
    ctx.fillStyle = INK.placeText;
    const empty = board[i] === GAP;
    ctx.font = `600 ${empty ? c * 0.3 : Math.max(10, c * 0.14)}px ${FONT}`;
    ctx.fillText(camp.goal[i], x, y + (empty ? 0 : c * 0.395));
}

function drawTent(v, i, dx, dy) {
    const [cx, cy] = middleOf(i);
    const c = cellSize;
    const x = cx + dx;
    const y = cy + dy;
    const home = camp.goal[i] === v;
    const top = y - c * 0.45;
    const foot = y + c * 0.31;

    ctx.fillStyle = home ? INK.home : INK.away;
    ctx.strokeStyle = home ? INK.homeEdge : INK.awayEdge;
    ctx.lineWidth = Math.max(1.5, c * 0.025);
    ctx.lineJoin = 'round';
    ctx.beginPath(); // a tent from the front: ridge, eaves, walls
    ctx.moveTo(x, top);
    ctx.lineTo(x + c * 0.45, y - c * 0.17);
    ctx.lineTo(x + c * 0.42, foot);
    ctx.lineTo(x - c * 0.42, foot);
    ctx.lineTo(x - c * 0.45, y - c * 0.17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = home ? INK.homeText : INK.awayText;
    ctx.font = `700 ${c * 0.36}px ${FONT}`;
    ctx.fillText(v, x, y - c * 0.07);
    ctx.font = `600 ${Math.max(9, c * 0.135)}px ${FONT}`;
    ctx.fillText(TENTS[v - 1], x, y + c * 0.21, c * 0.8);
}

function drawRock(i) {
    const [x, y] = middleOf(i);
    const c = cellSize;
    ctx.fillStyle = INK.rock;
    ctx.beginPath();
    ctx.ellipse(x, y + c * 0.1, c * 0.38, c * 0.28, 0, 0, Math.PI * 2);
    ctx.ellipse(x + c * 0.08, y - c * 0.06, c * 0.24, c * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK.rockLight;
    ctx.beginPath();
    ctx.ellipse(x + c * 0.03, y - c * 0.1, c * 0.14, c * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
}

/** The court with its linen hangings, the tent inside, and the cloud above it. */
function drawTabernacle() {
    const cells = [];
    camp.marks.forEach((mark, i) => { if (mark === 'T') cells.push(middleOf(i)); });
    const c = cellSize;
    const x = Math.min(...cells.map((p) => p[0])) - c * 0.45;
    const y = Math.min(...cells.map((p) => p[1])) - c * 0.45;
    const w = Math.max(...cells.map((p) => p[0])) + c * 0.45 - x;
    const h = Math.max(...cells.map((p) => p[1])) + c * 0.45 - y;
    ctx.fillStyle = '#efe6d2';
    ctx.strokeStyle = '#9b7a3c';
    ctx.lineWidth = Math.max(2, c * 0.04);
    box(x, y, w, h, c * 0.04);
    ctx.fill();
    ctx.stroke();

    const mid = x + w / 2;
    const tw = Math.min(w * 0.72, c * 1.1);
    const left = mid - tw / 2;
    const roof = y + c * 0.36;
    ['#2f4f9d', '#6b3a86', '#a92a2a', '#2f4f9d', '#6b3a86', '#a92a2a'].forEach((colour, k) => {
        ctx.fillStyle = colour;
        ctx.fillRect(left + (k * tw) / 6, roof, tw / 6 + 0.5, c * 0.4);
    });
    ctx.fillStyle = '#d6a63c';
    ctx.fillRect(left - c * 0.03, roof - c * 0.05, tw + c * 0.06, c * 0.08);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const [dx, dy, r] of [[-0.14, 0.17, 0.1], [0, 0.13, 0.13], [0.14, 0.17, 0.1]]) {
        ctx.moveTo(mid + (dx + r) * c, y + dy * c);
        ctx.arc(mid + dx * c, y + dy * c, r * c, 0, Math.PI * 2);
    }
    ctx.fill();
}

/** Of several gaps, the one the arrow keys fill. Only of use with a keyboard. */
function drawActive() {
    if (document.documentElement.classList.contains('tc-touch')) return;
    const [x, y] = middleOf(active);
    const c = cellSize;
    ctx.strokeStyle = INK.active;
    ctx.lineWidth = Math.max(2, c * 0.03);
    box(x - c * 0.4, y - c * 0.4, c * 0.8, c * 0.66, c * 0.08);
    ctx.stroke();
}

function drawHint() {
    const [x, y] = middleOf(hint.from);
    const c = cellSize;
    ctx.strokeStyle = INK.hint;
    ctx.lineWidth = Math.max(3, c * 0.06);
    box(x - c * 0.46, y - c * 0.46, c * 0.92, c * 0.92, c * 0.1);
    ctx.stroke();
    // An arrowhead on the edge the tent goes over.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(DIRS.indexOf(hint.dir) * (Math.PI / 2));
    ctx.fillStyle = INK.hint;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, c * 0.025);
    ctx.beginPath();
    ctx.moveTo(0, -c * 0.66);
    ctx.lineTo(c * 0.2, -c * 0.38);
    ctx.lineTo(-c * 0.2, -c * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}
