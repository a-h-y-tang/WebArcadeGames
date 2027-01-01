// Temple Stones: laying out the page and drawing the well.

// The well keeps its 10 × 20 shape on every screen; only the square's size moves.
const MIN_CELL = 11;
const MAX_CELL = 36;
let CELL = 25; // CSS pixels per square, chosen by fitBoard()
let ratio = 1; // screen pixels per CSS pixel
let layout = 'beside'; // where the side panel is: see fitBoard()

// Per-piece colors.
const CLR = {
    // gold, lapis, porphyry, olive wood, terracotta, marble, cedar
    I: '#e5b93a', O: '#f3e3b5', T: '#9b6bb3', S: '#8a9a4b',
    Z: '#c2603f', J: '#6b8fb8', L: '#b0743c',
    bg: '#1a140e', grid: '#2a2017', ghost: '#ffffff2e',
};

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nctx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('hold-canvas');
const hctx = holdCanvas.getContext('2d');
const gameEl = document.querySelector('.game');
const hudEl = document.querySelector('.hud');
const sideEl = document.querySelector('.side');
const playfieldEl = document.querySelector('.playfield');

// ---------------------------------------------------------------------------
// Layout — size the well to whatever room the page has left
// ---------------------------------------------------------------------------

const isCompact = () => window.innerWidth <= 640 || window.innerHeight <= 520;
const queueAcross = () => layout !== 'beside';

/** Pixels per square in the hold and next boxes. */
function previewCell() {
    if (layout === 'sideways' && window.innerWidth < 700) return 9;
    return isCompact() ? 11 : 16;
}

// The stone coming up next is drawn full size, the two behind it a little
// smaller, each in a slot of its own so the queue reads as a line.
function nextSlots() {
    const pc = previewCell();
    return Array.from({ length: NEXT_COUNT }, (_, i) => {
        const size = i === 0 ? pc : Math.max(6, Math.round(pc * 0.72));
        return { size, slot: size * 4 };
    });
}

/** Sizes a canvas in CSS pixels, with as many real pixels behind them as the screen has. */
function sizeCanvas(c, w, h) {
    const realW = Math.round(w * ratio);
    const realH = Math.round(h * ratio);
    if (c.width !== realW || c.height !== realH) {
        c.width = realW;
        c.height = realH;
    }
    // Always: zooming the page can change the ratio and leave as many real pixels.
    c.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
}

function sizePreviews() {
    const slots = nextSlots();
    const span = slots.reduce((t, s) => t + s.slot, 0);
    const first = slots[0].slot;
    sizeCanvas(holdCanvas, first, first);
    if (queueAcross()) sizeCanvas(nextCanvas, span, first);
    else sizeCanvas(nextCanvas, first, span);
}

/** The space an element's own padding, border and bottom margin take: { x, y }. */
function edges(el) {
    const cs = getComputedStyle(el);
    const sum = (...names) => names.reduce((t, n) => t + (parseFloat(cs[n]) || 0), 0);
    return {
        x: sum('paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'),
        y: sum('paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'),
        below: sum('marginBottom'),
    };
}

/** Puts the page in a layout and returns the size of square that fits the room left for the well. */
function tryLayout(name) {
    layout = name;
    gameEl.dataset.layout = name;
    sizePreviews();
    const body = edges(document.body);
    const card = edges(gameEl);
    const gap = parseFloat(getComputedStyle(playfieldEl).rowGap) || 0;
    // Measured from the window, never from the card, which shrinks to fit the well.
    let w = window.innerWidth - body.x - card.x;
    let h = window.innerHeight - body.y - card.y;
    if (name === 'beside') w -= sideEl.offsetWidth + gap;
    if (name === 'above') h -= sideEl.offsetHeight + gap;
    if (name !== 'sideways') h -= hudEl.offsetHeight + edges(hudEl).below;
    return Math.floor(Math.min(w / COLS, h / ROWS) - 0.2); // the well's border, and rounding
}

/**
 * Lays the page out so that the squares are as big as they can be. The side
 * panel goes beside the well or above it, whichever leaves the well more room.
 * On a touch screen held sideways the well stands between the on-screen buttons.
 */
function fitBoard() {
    ratio = Math.min(3, window.devicePixelRatio || 1);
    gameEl.classList.toggle('compact', isCompact());

    const bar = document.getElementById('tc-bar');
    const sideways = Boolean(bar) && window.innerWidth > window.innerHeight;
    document.body.style.setProperty('--bar', `${bar && !sideways ? bar.offsetHeight : 0}px`);

    let cell;
    if (sideways) {
        cell = tryLayout('sideways');
    } else {
        const above = tryLayout('above');
        cell = tryLayout('beside');
        if (above > cell) cell = tryLayout('above');
    }
    CELL = Math.max(MIN_CELL, Math.min(MAX_CELL, cell));
    sizeCanvas(canvas, CELL * COLS, CELL * ROWS);
    draw();
    drawNext();
    drawHold();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function drawCell(context, x, y, color, size) {
    const px0 = x * size;
    const py0 = y * size;
    const r = Math.max(2, size / 6);
    context.fillStyle = color;
    context.beginPath();
    context.roundRect(px0 + 1, py0 + 1, size - 2, size - 2, r);
    context.fill();
    // subtle top highlight — the dressed face of the stone
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.beginPath();
    context.roundRect(px0 + 1, py0 + 1, size - 2, (size - 2) / 3, r);
    context.fill();
}

function draw() {
    ctx.fillStyle = CLR.bg;
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

    // grid
    ctx.strokeStyle = CLR.grid;
    ctx.lineWidth = 0.5;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, ROWS * CELL);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(COLS * CELL, y * CELL);
        ctx.stroke();
    }

    // locked stack
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (board[y][x]) drawCell(ctx, x, y, CLR[board[y][x]], CELL);
        }
    }

    // ghost piece (landing preview)
    if (current) {
        const ghost = { ...current };
        while (true) {
            const next = { ...ghost, y: ghost.y + 1 };
            if (collides(next)) break;
            ghost.y = next.y;
        }
        for (const c of cellsOf(ghost)) {
            if (c.y >= 0) {
                ctx.fillStyle = CLR.ghost;
                ctx.beginPath();
                ctx.roundRect(c.x * CELL + 1, c.y * CELL + 1, CELL - 2, CELL - 2, Math.max(2, CELL / 6));
                ctx.fill();
            }
        }
        // active piece
        for (const c of cellsOf(current)) {
            if (c.y >= 0) drawCell(ctx, c.x, c.y, CLR[current.type], CELL);
        }
    }

    drawFlash();
    drawBanner();
}

// A course being set in place: the cleared rows flash for a moment.
function drawFlash() {
    const left = flash.until - now();
    if (left <= 0 || !flash.rows.length) return;
    ctx.fillStyle = `rgba(253, 230, 138, ${(left / FLASH_MS) * 0.6})`;
    for (const y of flash.rows) ctx.fillRect(0, y * CELL, COLS * CELL, CELL);
}

// News across the well: the course just reached, or the house finished.
function drawBanner() {
    const left = banner.until - now();
    if (left <= 0 || !banner.text) return;
    const fade = Math.min(1, left / 400);
    const width = COLS * CELL;
    const line = Math.max(14, CELL * 0.8);
    const h = line * (banner.parts.length + 0.8);
    const y = (ROWS * CELL - h) / 2;
    ctx.fillStyle = `rgba(13, 17, 23, ${0.78 * fade})`;
    ctx.fillRect(0, y, width, h);
    ctx.fillStyle = `rgba(229, 185, 58, ${fade})`;
    ctx.fillRect(0, y, width, 2);
    ctx.fillRect(0, y + h - 2, width, 2);
    ctx.font = `600 ${Math.round(line * 0.72)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(253, 230, 138, ${fade})`;
    banner.parts.forEach((part, i) => ctx.fillText(part, width / 2, y + line * (i + 0.9), width - 12));
}

// Draws one shape centred inside a slot of the given canvas.
function drawShapeIn(context, type, slotX, slotY, slot, size) {
    const m = SHAPES[type];
    const w = m[0].length;
    const h = m.length;
    // Trim the empty rows/columns so every shape looks centred.
    let minX = w, maxX = -1, minY = h, maxY = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (m[y][x]) {
                minX = Math.min(minX, x); maxX = Math.max(maxX, x);
                minY = Math.min(minY, y); maxY = Math.max(maxY, y);
            }
        }
    }
    const offX = slotX + (slot - (maxX - minX + 1) * size) / 2 - minX * size;
    const offY = slotY + (slot - (maxY - minY + 1) * size) / 2 - minY * size;
    context.save();
    context.translate(offX, offY);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (m[y][x]) drawCell(context, x, y, CLR[type], size);
        }
    }
    context.restore();
}

function drawNext() {
    nctx.clearRect(0, 0, nextCanvas.clientWidth, nextCanvas.clientHeight);
    const slots = nextSlots();
    const horizontal = queueAcross();
    const across = slots[0].slot; // the canvas is one full slot wide (or tall)
    let along = 0;
    nextQueue.slice(0, NEXT_COUNT).forEach((type, i) => {
        const { size, slot } = slots[i];
        const pad = (across - slot) / 2; // centre the smaller slots
        drawShapeIn(nctx, type,
            horizontal ? along : pad,
            horizontal ? pad : along,
            slot, size);
        along += slot;
    });
}

function drawHold() {
    hctx.clearRect(0, 0, holdCanvas.clientWidth, holdCanvas.clientHeight);
    if (!held) return;
    const pc = previewCell();
    drawShapeIn(hctx, held, 0, 0, pc * 4, pc);
}
