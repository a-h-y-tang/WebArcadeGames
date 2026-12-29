// Knit Together: the picture. Lengths are in cells: the canvas is scaled so that a
// cell is 1 wide. Uses the state in game.js; it only ever reads it.

const TIE_MS = 180;             // a cord being tied
const JOY_MS = 600;             // the glow that runs through a solved board
const HOUSE = 0.36;             // half a house's width
const CORD_GAP = 0.15;          // between the cords of one pair
const YARN = ['#b8433a', '#e8897c'];
const YARN_DONE = ['#3f7d5a', '#93c9a5'];

/** How far on a change that began at `from` is, from 0 to 1. */
function since(from, ms) {
    if (from === undefined || calm.matches) return 1;
    return Math.max(0, Math.min(1, (performance.now() - from) / ms));
}

const middle = ({ r, c }) => [c + 0.5, r + 0.5];

/** Linen, with a small stitch at every empty cell. */
function drawCloth() {
    const { size } = board;
    ctx.fillStyle = '#efe2c9';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(140, 105, 70, 0.3)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            ctx.moveTo(c + 0.44, r + 0.5);
            ctx.lineTo(c + 0.56, r + 0.5);
            ctx.moveTo(c + 0.5, r + 0.44);
            ctx.lineTo(c + 0.5, r + 0.56);
        }
    }
    ctx.stroke();
}

function line(x1, y1, x2, y2, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

/** The cords of one pair, side by side, each a twist of two shades. */
function drawCords(pair) {
    const { a, b, across } = board.pairs[pair];
    const [x1, y1] = middle(board.houses[a]);
    const [x2, y2] = middle(board.houses[b]);
    const [dark, light] = state === 'solved' || state === 'complete' ? YARN_DONE : YARN;
    for (let i = 0; i < cords[pair]; i++) {
        const newest = i === cords[pair] - 1;
        const grown = newest ? since(tiedAt.get(pair), TIE_MS) : 1;
        const aside = (i - (cords[pair] - 1) / 2) * CORD_GAP;
        const [dx, dy] = across ? [0, aside] : [aside, 0];
        const [ex, ey] = [x1 + (x2 - x1) * grown, y1 + (y2 - y1) * grown];
        line(x1 + dx, y1 + dy, ex + dx, ey + dy, dark, 0.085);
        ctx.setLineDash([0.07, 0.07]);
        line(x1 + dx, y1 + dy, ex + dx, ey + dy, light, 0.045);
        ctx.setLineDash([]);
    }
}

/** The way between two houses: where a hint points, or a drag would tie. */
function drawWay(pair, color, width) {
    const { a, b } = board.pairs[pair];
    ctx.lineCap = 'round';
    line(...middle(board.houses[a]), ...middle(board.houses[b]), color, width);
    ctx.lineCap = 'butt';
}

const LOOKS = {
    open: { wall: '#fffaf0', roof: '#a8674a', edge: '#6d4332', ink: '#3b2420' },
    full: { wall: '#ffd982', roof: '#3f7d5a', edge: '#2c5a40', ink: '#2c4a30' },
    over: { wall: '#ffd9d0', roof: '#a3271f', edge: '#8a1c16', ink: '#a3271f' },
};

/** A house: its number on the wall; on the roof a tick when it has its cords, or a cross for too many. */
function drawHouse(h) {
    const { need } = board.houses[h];
    const [x, y] = middle(board.houses[h]);
    const has = cordsAt(board, cords, h);
    const look = LOOKS[has === need ? 'full' : has > need ? 'over' : 'open'];
    const s = HOUSE;
    ctx.save();
    ctx.translate(x, y);
    if (solvedAt !== undefined) {
        const joy = since(solvedAt, JOY_MS);
        ctx.scale(1 + 0.12 * Math.sin(joy * Math.PI), 1 + 0.12 * Math.sin(joy * Math.PI));
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.04;
    ctx.strokeStyle = look.edge;
    ctx.fillStyle = look.wall;
    ctx.beginPath();
    ctx.rect(-s * 0.88, -s * 0.35, s * 1.76, s * 1.45);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = look.roof;
    ctx.beginPath();
    ctx.moveTo(-s * 1.12, -s * 0.3);
    ctx.lineTo(0, -s * 1.25);
    ctx.lineTo(s * 1.12, -s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (has >= need) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 0.045;
        ctx.beginPath();
        const [u, v] = [s * 0.2, -s * 0.62];
        if (has === need) {
            ctx.moveTo(-u, v);
            ctx.lineTo(-u * 0.2, v + u * 0.8);
            ctx.lineTo(u * 1.2, v - u);
        } else {
            for (const d of [-1, 1]) { ctx.moveTo(-u, v - u * d); ctx.lineTo(u, v + u * d); }
        }
        ctx.stroke();
    }
    ctx.fillStyle = look.ink;
    ctx.font = `700 ${s * 1.35}px "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(need), 0, s * 0.42);
    ctx.restore();
}

function drawRing(h, color, width, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(...middle(board.houses[h]), 0.485, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
}

function draw() {
    const scale = canvas.width / board.size;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawCloth();
    const from = press && press.house >= 0 ? press.house : held;
    const aimed = press ? pairDragged(press) : -1;
    if (from >= 0) {
        for (const p of board.pairsOf[from]) {
            if (!isCrossed(board, cords, p)) drawWay(p, p === aimed ? 'rgba(46, 111, 158, 0.55)' : 'rgba(46, 111, 158, 0.18)', 0.3);
        }
    }
    if (hint) {
        const beat = calm.matches ? 1 : 0.8 + 0.2 * Math.sin(performance.now() / 200);
        drawWay(hint.pair, `rgba(240, 165, 30, ${0.7 * beat})`, 0.42);
    }
    board.pairs.forEach((_, p) => drawCords(p));
    board.houses.forEach((_, h) => drawHouse(h));
    if (hint && hint.house >= 0) drawRing(hint.house, '#c77d0a', 0.07);
    if (from >= 0) drawRing(from, '#2e6f9e', 0.07);
    if (cursorShown && state === 'playing' && cursor !== from) drawRing(cursor, '#2e6f9e', 0.05, [0.12, 0.1]);
}
