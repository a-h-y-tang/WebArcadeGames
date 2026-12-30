// Living Water: the pictures. Each function is given a canvas context whose
// origin is the corner of a square, and `u`, the size of that square.

const CLAY = '#9a5f36', CLAY_LIGHT = '#c98a57', TROUGH = '#4a2c18';
const WATER = '#2f9fe0', FOAM = '#c9f0ff';

/** Traces the way through a square from one side to another; null means its middle. */
function traceWay(ctx, u, from, to) {
    const at = { [N]: [u / 2, 0], [E]: [u, u / 2], [S]: [u / 2, u], [W]: [0, u / 2] };
    const start = from === null ? [u / 2, u / 2] : at[from];
    const end = at[to];
    ctx.beginPath();
    ctx.moveTo(...start);
    if (from === null || from === opposite(to)) ctx.lineTo(...end);
    else ctx.quadraticCurveTo(u / 2, u / 2, ...end);
}

/** How long that way is. A bend is an even quadratic curve, of 0.8116 of a square. */
const wayLength = (u, from, to) => (from === null ? u / 2 : from === opposite(to) ? u : u * 0.8116);

function stroke(ctx, colour, width, dash) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
}

/** Water along a way, `part` (0 to 1) of it. */
function drawWater(ctx, u, from, to, part) {
    if (part <= 0) return;
    const length = wayLength(u, from, to);
    const dash = part < 1 ? [length * part, length * 2] : null;
    ctx.lineCap = 'butt';
    traceWay(ctx, u, from, to);
    stroke(ctx, WATER, u * 0.22, dash);
    traceWay(ctx, u, from, to);
    stroke(ctx, FOAM, u * 0.05, dash);
}

/** The ways through a pipe, as pairs of sides. A cross has its upright way below the other. */
function waysOf(type) {
    if (type === 'cross') return [[N, S], [W, E]];
    return [[N, E, S, W].filter((d) => OPENINGS[type] & d)];
}

/** A pipe. `head` is the water's place, if it is in this one now. */
function drawPipe(ctx, u, pipe, head) {
    for (const [a, b] of waysOf(pipe.type)) {
        ctx.lineCap = 'butt';
        traceWay(ctx, u, a, b);
        stroke(ctx, CLAY, u * 0.46);
        traceWay(ctx, u, a, b);
        stroke(ctx, CLAY_LIGHT, u * 0.38);
        traceWay(ctx, u, a, b);
        stroke(ctx, TROUGH, u * 0.24);
        const here = head && (a === head.from || b === head.from);
        if (here) drawWater(ctx, u, head.from, a === head.from ? b : a, head.progress);
        else if (pipe.type === 'cross' ? pipe.axes[axisOf(a)] : pipe.wet) drawWater(ctx, u, a, b, 1);
    }
}

function drawGround(ctx, u, odd) {
    ctx.fillStyle = odd ? '#dcbd86' : '#e4c994';
    ctx.fillRect(0, 0, u, u);
}

function drawStone(ctx, u) {
    ctx.fillStyle = 'rgba(70, 45, 20, 0.3)';
    ctx.beginPath();
    ctx.ellipse(u * 0.52, u * 0.76, u * 0.4, u * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [colour, points] of [
        ['#6d6a66', [[0.12, 0.74], [0.18, 0.4], [0.42, 0.18], [0.7, 0.24], [0.88, 0.52], [0.84, 0.78], [0.5, 0.86]]],
        ['#98938c', [[0.2, 0.44], [0.42, 0.2], [0.68, 0.27], [0.6, 0.48], [0.34, 0.54]]],
    ]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (const [x, y] of points) ctx.lineTo(x * u, y * u);
        ctx.fill();
    }
}

function drawPalm(ctx, u) {
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(u * 0.46, u * 0.88);
    ctx.quadraticCurveTo(u * 0.56, u * 0.62, u * 0.5, u * 0.36);
    stroke(ctx, '#7a5230', u * 0.08);
    for (const [x, y] of [[0.12, 0.5], [0.16, 0.22], [0.5, 0.08], [0.84, 0.22], [0.88, 0.5]]) {
        ctx.beginPath();
        ctx.moveTo(u * 0.5, u * 0.36);
        ctx.quadraticCurveTo(u * (x + 0.5) / 2, u * (y - 0.02), u * x, u * y);
        stroke(ctx, '#2f7a3d', u * 0.09);
    }
}

/** The rock with its spring. The water stands ready in it, and runs out once let go. */
function drawRock(ctx, u, dir, progress) {
    ctx.save();
    drawStone(ctx, u);
    ctx.restore();
    ctx.lineCap = 'butt';
    traceWay(ctx, u, null, dir);
    stroke(ctx, TROUGH, u * 0.24);
    drawWater(ctx, u, null, dir, progress);
    ctx.fillStyle = WATER;
    ctx.beginPath();
    ctx.arc(u / 2, u / 2, u * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = FOAM;
    ctx.lineWidth = u * 0.04;
    ctx.stroke();
}

/** A pool where the water ran out of a square, over the side `dir`. */
function drawSpill(ctx, u, dir) {
    const x = u / 2 + ((dir === E) - (dir === W)) * u * 0.62;
    const y = u / 2 + ((dir === S) - (dir === N)) * u * 0.62;
    ctx.fillStyle = WATER;
    ctx.strokeStyle = FOAM;
    ctx.lineWidth = u * 0.04;
    ctx.beginPath();
    ctx.ellipse(x, y, u * 0.3, u * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
}

/** Fits a canvas's pixels to its size on the page. Returns its context, cleared, in page pixels. */
function prepare(canvas) {
    const scale = window.devicePixelRatio || 1;
    const { clientWidth: width, clientHeight: height } = canvas;
    const w = Math.round(width * scale), h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return ctx;
}

/** Runs `paint` with the origin at the corner of a square. */
function inSquare(ctx, x, y, paint) {
    ctx.save();
    ctx.translate(x, y);
    paint();
    ctx.restore();
}

function drawBoard(canvas, cursor) {
    const ctx = prepare(canvas);
    const u = canvas.clientWidth / COLS;
    const each = (paint) => {
        for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
            inSquare(ctx, col * u, row * u, () => paint(row, col, `${row},${col}`));
        }
    };
    const { source, head, spill } = game;
    if (!source) return each((row, col) => drawGround(ctx, u, (row + col) % 2)); // before the first game

    each((row, col, key) => {
        drawGround(ctx, u, (row + col) % 2);
        const pipe = game.grid[row][col];
        if (game.stones.has(key)) drawStone(ctx, u);
        if (pipe) drawPipe(ctx, u, pipe, head?.row === row && head?.col === col ? head : null);
        if (PLACES[game.place].map[row][col] === 'p') {
            // Beside the pipe, once there is one; faint once it has had its water.
            ctx.globalAlpha = game.palms.has(key) || !pipe ? 1 : 0.55;
            if (pipe) ctx.translate(u * 0.02, u * 0.02);
            drawPalm(ctx, pipe ? u * 0.42 : u);
            ctx.globalAlpha = 1;
        }
    });
    inSquare(ctx, source.col * u, source.row * u, () => {
        const inRock = head && head.from === null;
        drawRock(ctx, u, source.dir, inRock ? head.progress : head ? 1 : 0);
    });
    if (spill) inSquare(ctx, spill.col * u, spill.row * u, () => drawSpill(ctx, u, spill.dir));

    if (cursor && canLay()) inSquare(ctx, cursor.col * u, cursor.row * u, () => {
        if (isFree(cursor.row, cursor.col)) {
            ctx.globalAlpha = 0.45;
            drawPipe(ctx, u, makePipe(game.queue[0]));
            ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = '#0b2a4a';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, u - 4, u - 4);
    });
}

/** The queue, across or down, whichever way its canvas lies. The first is framed. */
function drawQueue(canvas) {
    const ctx = prepare(canvas);
    const { clientWidth: width, clientHeight: height } = canvas;
    const across = width > height;
    const slot = Math.min(across ? width / QUEUE_LENGTH : width, across ? height : height / QUEUE_LENGTH);
    const u = slot - 8;
    game.queue.forEach((type, i) => {
        const x = across ? i * slot : (width - slot) / 2;
        const y = across ? (height - slot) / 2 : i * slot;
        inSquare(ctx, x + 4, y + 4, () => {
            ctx.globalAlpha = i === 0 ? 1 : 0.7;
            drawGround(ctx, u, false);
            drawPipe(ctx, u, makePipe(type));
            if (i > 0) return;
            ctx.strokeStyle = '#6fd3f5';
            ctx.lineWidth = 3;
            ctx.strokeRect(-2, -2, u + 4, u + 4);
        });
    });
}
