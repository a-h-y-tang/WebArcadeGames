// A Draught of Fishes: the picture. Reads the state, never changes it.

const MARGIN = 0.6;       // room for the letters and numbers, in squares
const RIPPLE_MS = 700;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const COLORS = {
    water: ['#1d5f7a', '#1a5870'],
    line: 'rgba(214, 238, 245, 0.16)',
    label: '#b9d8e2',
    rock: '#8d8577',
    rockLight: '#b3aa99',
    fish: '#f0d9a0',
    found: '#ff9d5c',
    fin: '#5b3a1c',
    net: '#fff6e0',
    none: '#0f3b4e',
    good: '#ffe08a',
    bad: '#ff8f80',
};

const marginOf = (canvas) => (canvas.classList.contains('small') ? 0 : MARGIN);

/** The middle of a square, as fractions of the main board's width and height. */
function centreOf(r, c) {
    const total = water.size + MARGIN;
    return { x: (MARGIN + c + 0.5) / total, y: (MARGIN + r + 0.5) / total };
}

function drawFish(ctx, { r, c }, along, color) {
    ctx.save();
    ctx.translate(c + 0.5, r + 0.5);
    if (!along) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0.06, 0, 0.3, 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.18, 0);
    ctx.lineTo(-0.4, -0.17);
    ctx.lineTo(-0.4, 0.17);
    ctx.fill();
    ctx.fillStyle = COLORS.fin;
    ctx.beginPath();
    ctx.arc(0.22, -0.04, 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/** The net round a fish that has been found. */
function drawNet(ctx, { r, c }) {
    ctx.save();
    ctx.translate(c + 0.5, r + 0.5);
    ctx.strokeStyle = COLORS.net;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.arc(0, 0, 0.43, 0, Math.PI * 2);
    ctx.stroke();
    ctx.clip();
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    for (let d = -0.75; d <= 0.76; d += 0.25) {
        ctx.moveTo(d - 0.5, -0.5);
        ctx.lineTo(d + 0.5, 0.5);
        ctx.moveTo(d + 0.5, -0.5);
        ctx.lineTo(d - 0.5, 0.5);
    }
    ctx.stroke();
    ctx.restore();
}

function drawRock(ctx, { r, c }) {
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.ellipse(c + 0.5, r + 0.56, 0.38, 0.29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.rockLight;
    ctx.beginPath();
    ctx.ellipse(c + 0.42, r + 0.46, 0.2, 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();
}

/** Cast at, and nothing there. */
function drawNothing(ctx, { r, c }) {
    ctx.fillStyle = COLORS.none;
    ctx.fillRect(c + 0.03, r + 0.03, 0.94, 0.94);
    ctx.fillStyle = COLORS.label;
    ctx.beginPath();
    ctx.arc(c + 0.5, r + 0.5, 0.09, 0, Math.PI * 2);
    ctx.fill();
}

function drawLabels(ctx, size) {
    ctx.fillStyle = COLORS.label;
    ctx.font = '0.4px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < size; i++) {
        ctx.fillText(String.fromCharCode(65 + i), i + 0.5, -MARGIN / 2);
        ctx.fillText(i + 1, -MARGIN / 2, i + 0.5);
    }
}

function outline(ctx, cells, color) {
    const a = cells[0];
    const b = cells[cells.length - 1];
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.08;
    ctx.strokeRect(a.c + 0.05, a.r + 0.05, b.c - a.c + 0.9, b.r - a.r + 0.9);
}

/** The shoal in hand, where a press would lay it. */
function drawInHand(ctx) {
    const from = layAt(cursor);
    const cells = lineOf(mine.shoals[hand].size, from.r, from.c, along);
    const room = cells.every(freeOn(mine));
    ctx.globalAlpha = 0.65;
    if (room) for (const cell of cells) drawFish(ctx, cell, along, COLORS.fish);
    ctx.globalAlpha = 1;
    outline(ctx, cells, room ? COLORS.good : COLORS.bad);
}

function drawRipple(ctx) {
    const t = (clock - last.at) / RIPPLE_MS;
    if (t < 0 || t >= 1 || calm.matches) return;
    ctx.strokeStyle = COLORS.net;
    ctx.globalAlpha = 1 - t;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.arc(last.c + 0.5, last.r + 0.5, 0.2 + t * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
}

function drawBoard(canvas, board, showAll) {
    const ctx = canvas.getContext('2d');
    const margin = marginOf(canvas);
    const unit = canvas.width / (board.size + margin);
    ctx.setTransform(unit, 0, 0, unit, margin * unit, margin * unit);
    ctx.clearRect(-margin, -margin, board.size + margin, board.size + margin);
    if (margin) drawLabels(ctx, board.size);

    for (let r = 0; r < board.size; r++) {
        for (let c = 0; c < board.size; c++) {
            ctx.fillStyle = COLORS.water[(r + c) % 2];
            ctx.fillRect(c, r, 1, 1);
            ctx.strokeStyle = COLORS.line;
            ctx.lineWidth = 0.03;
            ctx.strokeRect(c, r, 1, 1);
            const i = board.grid[r][c];
            if (board.rock[r][c]) drawRock(ctx, { r, c });
            else if (i === null && board.cast[r][c]) drawNothing(ctx, { r, c });
        }
    }
    for (const shoal of board.shoals) {
        // Which way a shoal lies is not given away before it is all found.
        const known = showAll || isFound(shoal);
        for (const cell of shoal.cells) {
            const cast = board.cast[cell.r][cell.c];
            if (!known && !cast) continue;
            drawFish(ctx, cell, !known || shoal.along, cast ? COLORS.found : COLORS.fish);
            if (cast) drawNet(ctx, cell);
        }
        if (isFound(shoal)) outline(ctx, shoal.cells, COLORS.good);
    }
    if (last && last.board === board) {
        outline(ctx, [last], COLORS.net);
        drawRipple(ctx);
    }
}

function draw() {
    const over = ['ending', 'cleared', 'lost', 'over'].includes(state);
    drawBoard(yours, mine, true);
    drawBoard(others, theirs, over);
    if (state === 'placing') {
        const ctx = yours.getContext('2d');
        if (hand >= 0) drawInHand(ctx);
        else if (aiming) outline(ctx, [cursor], COLORS.good);
    } else if (state === 'casting' && turn === 'you' && aiming) {
        outline(others.getContext('2d'), [cursor], COLORS.good);
    }
}
