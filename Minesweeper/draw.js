// Wheat and Tares: the picture of the field.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** `cell` is a square's side in CSS pixels; `turned` lays an upright field on its side. */
const view = { cell: 40, turned: false };

const NUMBER_COLOURS = ['', '#1d4ed8', '#166534', '#b91c1c', '#6b21a8', '#9a3412', '#0f5f59', '#1c1917', '#57534e'];

const shape = () => (view.turned ? { cols: game.plot.h, rows: game.plot.w } : { cols: game.plot.w, rows: game.plot.h });

/** The column and row a square is shown at, and the square shown at a column and row. */
function placeOf(i) {
    const [c, r] = [i % game.plot.w, Math.floor(i / game.plot.w)];
    return view.turned ? { col: r, row: c } : { col: c, row: r };
}
function squareIn(col, row) {
    const { cols, rows } = shape();
    if (col < 0 || row < 0 || col >= cols || row >= rows) return -1;
    return view.turned ? col * game.plot.w + row : row * game.plot.w + col;
}

function squareCentre(i) {
    const { col, row } = placeOf(i);
    return { x: (col + 0.5) * view.cell, y: (row + 0.5) * view.cell };
}

/** Gives the canvas the size of the field, in real pixels (up to three for each CSS pixel). */
function sizeCanvas() {
    const { cols, rows } = shape();
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.style.width = `${cols * view.cell}px`;
    canvas.style.height = `${rows * view.cell}px`;
    canvas.width = Math.round(cols * view.cell * ratio);
    canvas.height = Math.round(rows * view.cell * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function draw() {
    const { plot, hint, state } = game;
    const { cell } = view;
    ctx.fillStyle = '#5b4322';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const over = state === 'over' && plot.tare;
    plot.open.forEach((open, i) => {
        const { col, row } = placeOf(i);
        ctx.save();
        ctx.translate(col * cell, row * cell);
        ctx.scale(cell / 40, cell / 40); // everything below is drawn 40 wide
        if (open) drawGathered(plot, i);
        else drawCovered(plot, i, over);
        ctx.restore();
    });
    if (hint) {
        for (const i of hint.why) ring(i, '#1d4ed8');
        if (hint.square !== null) ring(hint.square, '#ffffff', '#166534');
    }
    if (cursor >= 0 && state === 'playing') ring(cursor, '#ffffff', '#1c1917');
}

function tile(colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(1, 1, 38, 38, 5);
    ctx.fill();
}

function drawGathered(plot, i) {
    if (plot.tare[i]) {
        tile('#e07a5f');
        drawTare();
        return;
    }
    tile('#f1e4c3');
    if (!plot.near[i]) return;
    ctx.fillStyle = NUMBER_COLOURS[plot.near[i]];
    ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plot.near[i], 20, 21.5);
}

function drawCovered(plot, i, over) {
    // The shade varies a little from square to square, always the same way.
    tile(['#d9a63c', '#d3a038', '#dfae46'][(i * 7 + Math.floor(i / plot.w)) % 3]);
    const { tare: tares, mark } = plot;
    if (over && tares[i]) {
        drawTare();
        if (mark[i]) drawBand();
        return;
    }
    for (const [x, lean] of [[13, -2], [21, 0], [29, 2]]) drawEar(x, lean);
    if (!mark[i]) return;
    drawFlag();
    if (over) drawCross(); // marked, but it was wheat
}

function line(colour, width, ...points) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach(([x, y], n) => (n ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
}

function drawEar(x, lean) {
    line('#a87820', 1.6, [x, 35], [x + lean, 14]);
    ctx.fillStyle = '#f6d985';
    for (let k = 0; k < 4; k++) {
        for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(x + lean + side * 2, 9 + k * 4, 1.6, 2.9, side * 0.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** Darnel, the tare of the parable: like wheat, but thin, green, and dark in the ear. */
function drawTare() {
    for (const [x, lean] of [[14, -4], [20, 0], [26, 4]]) {
        line('#2f5d2b', 2, [20, 35], [x, 20], [x + lean, 7]);
        ctx.fillStyle = '#2b1a33';
        for (let k = 0; k < 3; k++) {
            ctx.beginPath();
            ctx.ellipse(x + lean * (1 - k / 3) + (k % 2 ? 2.5 : -2.5), 9 + k * 5, 1.8, 3, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** The band round a marked tare once the field is done. */
function drawBand() {
    line('#b3261e', 4, [13, 27], [27, 27]);
}

function drawFlag() {
    ctx.fillStyle = 'rgba(70, 40, 5, 0.45)';
    ctx.beginPath();
    ctx.roundRect(1, 1, 38, 38, 5);
    ctx.fill();
    line('#fff8e6', 3, [14, 34], [14, 7]);
    ctx.fillStyle = '#d32f2f';
    ctx.strokeStyle = '#fff8e6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(15, 7);
    ctx.lineTo(32, 14);
    ctx.lineTo(15, 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function drawCross() {
    for (const [colour, width] of [['#ffffff', 7], ['#1c1917', 3.5]]) {
        line(colour, width, [8, 8], [32, 32]);
        line(colour, width, [32, 8], [8, 32]);
    }
}

/** A ring inside a square, with a second colour around it to show on any ground. */
function ring(i, colour, outer = '#ffffff') {
    const { col, row } = placeOf(i);
    const { cell } = view;
    for (const [style, inset, width] of [[outer, 1.5, 3], [colour, 3.5, 2.5]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.roundRect(col * cell + inset, row * cell + inset, cell - 2 * inset, cell - 2 * inset, 4);
        ctx.stroke();
    }
}
