// Feast of Booths: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const STRIP = 0.8; // the strip of numbers at the left and the top, in squares

const COLORS = {
    ground: '#efe0c0',
    groundAlt: '#e7d5b0',
    swept: '#cdb483',
    sweptMark: '#8a6b3c',
    line: '#c0a978',
    frame: '#8a6f33',
    gold: '#e8b74a',
    clue: '#f2e8d5',
    clueDone: '#8fd072',
    clueBad: '#ff8f7a',
    trunk: '#7a5230',
    frond: '#3f8f4a',
    frondDark: '#2f6e39',
    post: '#7a4f24',
    roof: '#cfa24c',
    thatch: '#8a6425',
    pennant: '#6a3fa0',
    bad: '#c4122f',
};

const cellWidth = () => canvas.width / (size + STRIP);

function strokePath(color, width, points, s) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * s;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * s, y * s));
    ctx.stroke();
}

/** A leaning trunk under a spray of fronds. The middle of the square is 0, 0. */
function drawPalm(s) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.trunk;
    ctx.lineWidth = s * 0.09;
    ctx.beginPath();
    ctx.moveTo(s * 0.02, s * 0.38);
    ctx.quadraticCurveTo(s * 0.07, s * 0.1, -s * 0.03, -s * 0.12);
    ctx.stroke();
    ctx.lineWidth = s * 0.085;
    [[-0.38, 0.06], [-0.32, -0.24], [0, -0.38], [0.28, -0.24], [0.34, 0.06]].forEach(([x, y], i) => {
        ctx.strokeStyle = i % 2 ? COLORS.frondDark : COLORS.frond;
        ctx.beginPath();
        ctx.moveTo(-s * 0.03, -s * 0.12);
        ctx.quadraticCurveTo(x * s * 0.6, (y - 0.16) * s, x * s, y * s);
        ctx.stroke();
    });
}

/** Two posts under a roof of leaves. One pitched by a hint flies a pennant. */
function drawBooth(s, given) {
    ctx.lineCap = 'round';
    for (const x of [-0.26, 0.26]) strokePath(COLORS.post, 0.08, [[x, 0], [x, 0.34]], s);
    ctx.fillStyle = COLORS.roof;
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, s * 0.04);
    ctx.lineTo(0, -s * 0.28);
    ctx.lineTo(s * 0.4, s * 0.04);
    ctx.fill();
    for (const x of [-0.22, 0, 0.22]) strokePath(COLORS.thatch, 0.035, [[x, 0.01], [x * 0.4, -0.2]], s);
    if (!given) return;
    strokePath(COLORS.pennant, 0.04, [[0, -0.28], [0, -0.45]], s);
    ctx.fillStyle = COLORS.pennant;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46);
    ctx.lineTo(s * 0.24, -s * 0.38);
    ctx.lineTo(0, -s * 0.3);
    ctx.fill();
}

function drawSquare(r, c, s, bad) {
    const mark = marks[r][c];
    ctx.fillStyle = mark === SAND ? COLORS.swept : (r + c) % 2 ? COLORS.groundAlt : COLORS.ground;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = Math.max(1, s * 0.02);
    ctx.strokeRect(-s / 2, -s / 2, s, s);

    if (puzzle.trees[r][c]) drawPalm(s);
    else if (mark === BOOTH) drawBooth(s, fixed.has(squareId(r, c)));
    else if (mark === SAND) {
        ctx.fillStyle = COLORS.sweptMark;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.08, 0, Math.PI * 2);
        ctx.fill();
    }
    if (bad) {
        ctx.strokeStyle = COLORS.bad;
        ctx.lineWidth = Math.max(2, s * 0.07);
        ctx.strokeRect(-s * 0.44, -s * 0.44, s * 0.88, s * 0.88);
    }
}

/** A number of the strip: green with a tick when its line is right, red with a ! when over. */
function drawClue(line, x, y, s) {
    const wanted = boothsWanted(line);
    const color = wanted < 0 ? COLORS.clueBad : wanted ? COLORS.clue : COLORS.clueDone;
    const font = (scale) => `600 ${s * scale}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = color;
    ctx.font = font(0.46);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((line.row ? puzzle.rowClue : puzzle.colClue)[line.index], x - s * 0.06, y);
    if (wanted < 0) {
        ctx.font = font(0.34);
        ctx.fillText('!', x + s * 0.27, y - s * 0.12);
    } else if (!wanted) {
        ctx.save();
        ctx.translate(x + s * 0.26, y - s * 0.14);
        strokePath(color, 0.05, [[-0.08, 0], [-0.02, 0.07], [0.09, -0.08]], s);
        ctx.restore();
    }
}

/** Two rings, dark and light, so that they show on any square. In squares, from the grid's corner. */
function drawRing(r, c, high, wide, color) {
    const s = cellWidth();
    for (const [style, width] of [['#141008', 0.12], [color, 0.06]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = Math.max(2, s * width);
        ctx.strokeRect((STRIP + c + 0.06) * s, (STRIP + r + 0.06) * s, (wide - 0.12) * s, (high - 0.12) * s);
    }
}

/** Draws the camp, what a hint spoke of (`why`, from findBooth), and the keyboard's square. */
function draw(marker, why) {
    const s = cellWidth();
    const middle = (i) => (STRIP + i + 0.5) * s;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bad = violations(puzzle, marks);
    for (let i = 0; i < size; i++) {
        drawClue({ row: true, index: i }, (STRIP / 2) * s, middle(i), s);
        drawClue({ row: false, index: i }, middle(i), (STRIP / 2) * s, s);
        for (let c = 0; c < size; c++) {
            ctx.save();
            ctx.translate(middle(c), middle(i));
            drawSquare(i, c, s, bad.has(`${i},${c}`));
            ctx.restore();
        }
    }
    const edge = Math.max(2, s * 0.06);
    ctx.strokeStyle = state === 'cleared' || won ? COLORS.gold : COLORS.frame;
    ctx.lineWidth = edge;
    ctx.strokeRect(STRIP * s, STRIP * s, size * s - edge / 2, size * s - edge / 2);

    if (why && why.kind === 'palm') drawRing(...why.palm, 1, 1, '#c9a6ff');
    if (why && why.kind === 'line') {
        const { row, index } = why.line;
        drawRing(row ? index : 0, row ? 0 : index, row ? 1 : size, row ? size : 1, '#c9a6ff');
    }
    if (marker) drawRing(...marker, 1, 1, '#ffffff');
}
