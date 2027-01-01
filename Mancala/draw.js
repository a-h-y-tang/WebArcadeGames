// Seedtime and Harvest: where everything on the board is, and the picture of it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let boardW = 700;
let boardH = 320;
let tall = false;  // the board stands on end, with your barn at the bottom
let cells = [];    // the fourteen places, in board order: { x, y, w, h }

/**
 * Lays the board out in a space this big, and says how much of it was used. A
 * narrow space turns the board a quarter round: seed still goes the same way.
 */
function layOut(roomW, roomH) {
    tall = roomH > roomW * 0.95;
    boardW = Math.floor(tall ? Math.min(roomW, roomH * 0.95, 620) : Math.min(roomW, roomH * 3, 1100));
    boardH = Math.floor(tall ? Math.min(roomH, boardW * 1.7) : Math.min(roomH, boardW * 0.5));
    // Worked out as if lying down: `long` runs from the neighbour's barn to yours.
    const [long, wide] = tall ? [boardH, boardW] : [boardW, boardH];
    const gap = Math.max(4, long * 0.01);
    const edge = gap * 1.5;
    const barn = long * (tall ? 0.12 : 0.13);
    const pitL = (long - 2 * (edge + barn + gap) - 5 * gap) / 6;
    const pitW = (wide - 2 * edge - gap * 2) / 2;
    const place = (l, w, lSize, wSize) => (tall
        ? { x: boardW - w - wSize, y: l, w: wSize, h: lSize }
        : { x: l, y: w, w: lSize, h: wSize });
    cells = [];
    for (let n = 0; n < 6; n++) {
        const l = edge + barn + gap + n * (pitL + gap);
        cells[n] = place(l, wide - edge - pitW, pitL, pitW);
        cells[opposite(n)] = place(l, edge, pitL, pitW);
    }
    cells[YOUR_BARN] = place(long - edge - barn, edge, barn, wide - 2 * edge);
    cells[THEIR_BARN] = place(edge, edge, barn, wide - 2 * edge);
    return { width: boardW, height: boardH };
}

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const GRAINS = ['#f3cf73', '#e8b84f', '#fbe3a1', '#dca63e'];

const middle = ({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 });
const seedSize = () => Math.max(3.2, Math.min(9, Math.min(cells[0].w, cells[0].h) * 0.09));

function box({ x, y, w, h }, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); // a tiny window can leave no room
}

function drawGrain(x, y, turn, tint) {
    const s = seedSize();
    ctx.fillStyle = GRAINS[tint % GRAINS.length];
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.6, turn, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

/** Scatters seeds over a space: each always lands in the same spot, so none jump about. */
function drawSeeds(area, count) {
    if (!count) return;
    const c = middle(area);
    const s = seedSize();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(70, 40, 10, 0.55)';
    const spread = Math.max(count, 14);
    for (let k = 0; k < count; k++) {
        const angle = k * 2.39996;
        const out = Math.sqrt((k + 0.5) / spread);
        drawGrain(c.x + Math.cos(angle) * out * Math.max(0, area.w / 2 - s), c.y + Math.sin(angle) * out * Math.max(0, area.h / 2 - s), angle * 1.7, k);
    }
}

function drawCount(x, y, n, size) {
    ctx.font = `700 ${size}px ${FONT}`;
    const w = Math.max(size * 1.5, ctx.measureText(n).width + size * 0.8);
    ctx.fillStyle = 'rgba(24, 14, 6, 0.82)';
    box({ x: x - w / 2, y: y - size * 0.7, w, h: size * 1.4 }, size);
    ctx.fill();
    ctx.fillStyle = '#fff6df';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n, x, y + size * 0.06);
}

/** A furrow's count goes at its outer edge, away from the other side. Returns the room left for seed. */
function splitCell(cell, who, size) {
    const strip = size * 1.6;
    if (tall) {
        const at = who === 1 ? cell.x + strip * 0.65 : cell.x + cell.w - strip * 0.65;
        return [{ ...cell, x: cell.x + (who === 1 ? strip * 1.2 : 0), w: cell.w - strip * 1.2 }, at, cell.y + cell.h / 2];
    }
    const at = who === 1 ? cell.y + cell.h - strip * 0.6 : cell.y + strip * 0.6;
    return [{ ...cell, y: cell.y + (who === 1 ? 0 : strip), h: cell.h - strip }, cell.x + cell.w / 2, at];
}

function drawFurrow(i, soil) {
    const cell = cells[i];
    const who = isOwn(1, i) ? 1 : 2;
    const live = who === 1 && yourTurn() && journey.board[i] > 0;
    ctx.save();
    box(cell, 12);
    ctx.fillStyle = soil;
    ctx.fill();
    ctx.clip();
    // Ridges left by the plough
    ctx.lineWidth = 3;
    for (let k = 1, across = tall ? cell.h : cell.w, n = Math.max(3, Math.round(across / 16)); k < n; k++) {
        const at = (across * k) / n;
        for (const [shift, colour] of [[0, 'rgba(0, 0, 0, 0.2)'], [3, 'rgba(255, 230, 190, 0.08)']]) {
            ctx.strokeStyle = colour;
            ctx.beginPath();
            if (tall) { ctx.moveTo(cell.x, cell.y + at + shift); ctx.lineTo(cell.x + cell.w, cell.y + at + shift); }
            else { ctx.moveTo(cell.x + at + shift, cell.y); ctx.lineTo(cell.x + at + shift, cell.y + cell.h); }
            ctx.stroke();
        }
    }
    ctx.restore();

    if (live || i === hinted || i === lastSown) {
        const wide = i === hinted ? 5 : 2.5;
        box({ x: cell.x + wide / 2, y: cell.y + wide / 2, w: cell.w - wide, h: cell.h - wide }, 11);
        ctx.strokeStyle = i === hinted ? '#fff' : live ? '#ffd977' : 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = wide;
        ctx.setLineDash(i === lastSown ? [6, 6] : []);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    const size = Math.max(13, Math.min(24, Math.min(cell.w, cell.h) * 0.28));
    const [room, x, y] = splitCell(cell, who, size);
    drawSeeds({ x: room.x + room.w * 0.1, y: room.y + room.h * 0.1, w: room.w * 0.8, h: room.h * 0.8 }, shown[i]);
    drawCount(x, y, shown[i], size);
}

function drawBarn(i, name) {
    const cell = cells[i];
    ctx.save();
    box(cell, 10);
    ctx.fillStyle = i === YOUR_BARN ? '#8c3f2b' : '#5d5a4c';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1.5;
    for (let x = cell.x + 14; x < cell.x + cell.w; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, cell.y);
        ctx.lineTo(x, cell.y + cell.h);
        ctx.stroke();
    }
    ctx.restore();
    box({ x: cell.x + 1.5, y: cell.y + 1.5, w: cell.w - 3, h: cell.h - 3 }, 9);
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const size = Math.max(15, Math.min(30, Math.min(cell.w, cell.h) * 0.34));
    ctx.font = `600 15px ${FONT}`;
    const nameW = ctx.measureText(name).width;
    const small = Math.min(15, (15 * (cell.w - 8)) / nameW);
    let floor;
    let at;
    if (tall) { // name and count at the left, seed at the right
        const strip = Math.min(cell.w * 0.35, 110);
        at = { x: cell.x + strip / 2 + 4, y: cell.y + cell.h * 0.68 };
        floor = { x: cell.x + strip + 10, y: cell.y + 8, w: cell.w - strip - 20, h: cell.h - 16 };
    } else {    // name and count at the top, seed below
        at = { x: cell.x + cell.w / 2, y: cell.y + 14 + small + size * 0.75 };
        floor = { x: cell.x + 8, y: at.y + size, w: cell.w - 16, h: cell.y + cell.h - at.y - size - 8 };
    }
    box(floor, 8);
    ctx.fillStyle = 'rgba(20, 10, 4, 0.5)';
    ctx.fill();
    drawSeeds({ x: floor.x + 3, y: floor.y + 3, w: floor.w - 6, h: floor.h - 6 }, shown[i]);
    drawCount(at.x, at.y, shown[i], size);
    ctx.font = `600 ${small}px ${FONT}`;
    ctx.fillStyle = '#fff6df';
    ctx.fillText(name, at.x, tall ? cell.y + cell.h * 0.25 : cell.y + 8 + small / 2);
}

/** Seed in the air, on a low arc from one place to the next. */
function drawFlight({ from, to, seeds: n }, part) {
    const a = middle(cells[from]);
    const b = middle(cells[to]);
    const x = a.x + (b.x - a.x) * part;
    const y = a.y + (b.y - a.y) * part - Math.sin(part * Math.PI) * Math.min(40, boardH * 0.12);
    const r = seedSize() * Math.min(4, 1.2 + Math.sqrt(n) * 0.7);
    drawSeeds({ x: x - r, y: y - r, w: r * 2, h: r * 2 }, Math.min(n, 14));
}

/** The place the furrow being pointed at would sow its last seed in, or -1. */
function landing() {
    if (aimed < 0 || !yourTurn()) return -1;
    const result = sowPit(journey.board, aimed, 1);
    return result ? result.last : -1;
}

function draw() {
    const ratio = canvas.width / boardW;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, boardW, boardH);
    const { soil, land } = field();
    box({ x: 0, y: 0, w: boardW, h: boardH }, 14);
    ctx.fillStyle = land;
    ctx.fill();

    drawBarn(THEIR_BARN, 'Neighbour');
    drawBarn(YOUR_BARN, 'You');
    for (let i = 0; i < 14; i++) if (i !== YOUR_BARN && i !== THEIR_BARN) drawFurrow(i, soil);

    const end = landing();
    if (end >= 0) {
        const c = cells[end];
        box({ x: c.x - 1, y: c.y - 1, w: c.w + 2, h: c.h + 2 }, 12);
        ctx.strokeStyle = '#9ff0ff';
        ctx.lineWidth = 4;
        ctx.stroke();
    }
    if (motion.length) {
        const part = Math.min(1, elapsed / motion[0].time);
        for (const flight of motion[0].flights) drawFlight(flight, part);
    }
}
