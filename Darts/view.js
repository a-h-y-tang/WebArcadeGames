// Jonathan's Arrows: drawing. Everything is drawn on a 500 x 500 grid, whatever
// the size of the canvas on the screen. It reads the scene it is given and
// changes nothing.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const GRID = 500;
const RIM = 226;                     // the straw round the target, where the numbers are
const FLIGHT = 160;                  // milliseconds an arrow takes to settle

const COLOURS = {
    pale: '#efe3c0', dark: '#5b4630', red: '#b8402f', blue: '#2d6a86',
    straw: '#c89b4a', strawEdge: '#94692a', stone: '#8d918e', stoneEdge: '#6c706d',
    gold: '#ffd45e', ink: '#2b1d0e',
};

// Morning on the first field, noon by the sixth, evening at the king's table
const SKIES = [
    ['#f0b58a', '#f8dfb4'], ['#dcb6a0', '#f5e2be'], ['#b5c9d6', '#f0e6cc'], ['#94bfda', '#e2ecdf'],
    ['#7fb4dc', '#d6eaf0'], ['#6aa9dc', '#cfe6f2'], ['#6aa3d0', '#d5e4e4'], ['#5d7f9c', '#b9c7c4'],
    ['#6f9a9f', '#cfd9b8'], ['#8a90b0', '#e6cfae'], ['#7a6c9c', '#eeb088'], ['#3c3f70', '#e08f62'],
];

const still = document.createElement('canvas');   // the field and target, which only change between fields
let stillKey = '';

function ringSlice(c, from, to, inner, outer) {
    c.beginPath();
    c.arc(0, 0, outer, from, to);
    c.arc(0, 0, inner, to, from, true);
    c.closePath();
}

const sliceAngles = (i) => [(i * 18 - 99) * Math.PI / 180, (i * 18 - 81) * Math.PI / 180];

function drawField(c, index) {
    const [top, bottom] = SKIES[index];
    const sky = c.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    c.fillStyle = sky;
    c.fillRect(0, 0, GRID, GRID);
    const hills = [['#7f9a6b', 300, 34, 0.9], ['#66864f', 350, 26, 2.6], ['#4d6f3b', 405, 14, 4.4]];
    for (const [colour, y, height, shift] of hills) {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(0, GRID);
        for (let x = 0; x <= GRID; x += 10) c.lineTo(x, y + Math.sin(x / 90 + shift + index) * height);
        c.lineTo(GRID, GRID);
        c.fill();
    }
}

function drawTarget(c, size, stones) {
    c.save();
    c.translate(CX, CY);
    c.scale(size, size);

    c.strokeStyle = '#5a3d1e';       // the stand
    c.lineWidth = 14;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-90, 120); c.lineTo(-150, 300);
    c.moveTo(90, 120); c.lineTo(150, 300);
    c.stroke();

    c.fillStyle = COLOURS.straw;
    c.strokeStyle = COLOURS.strawEdge;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, RIM, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.lineWidth = 1;
    for (let r = R + 8; r < RIM; r += 7) {
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
    }

    c.font = 'bold 21px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    ORDER.forEach((number, i) => {
        const [from, to] = sliceAngles(i);
        const stone = stones.includes(number);
        const even = i % 2 === 0;
        const beds = [
            [0, TRIPLE_IN, even ? COLOURS.pale : COLOURS.dark],
            [TRIPLE_IN, TRIPLE_OUT, even ? COLOURS.blue : COLOURS.red],
            [TRIPLE_OUT, DOUBLE_IN, even ? COLOURS.pale : COLOURS.dark],
            [DOUBLE_IN, 1, even ? COLOURS.blue : COLOURS.red],
        ];
        for (const [inner, outer, colour] of beds) {
            ringSlice(c, from, to, inner * R, outer * R);
            c.fillStyle = stone ? COLOURS.stone : colour;
            c.fill();
            c.strokeStyle = stone ? COLOURS.stoneEdge : 'rgba(43, 29, 14, 0.45)';
            c.stroke();
        }
        const middle = (from + to) / 2;
        c.fillStyle = COLOURS.ink;
        c.globalAlpha = stone ? 0.4 : 1;
        c.fillText(number, Math.cos(middle) * (R + 18), Math.sin(middle) * (R + 18) + 1);
        c.globalAlpha = 1;
    });

    for (const [radius, colour] of [[OUTER_BULL_R, COLOURS.blue], [BULL_R, COLOURS.red]]) {
        c.fillStyle = colour;
        c.beginPath();
        c.arc(0, 0, radius * R, 0, Math.PI * 2);
        c.fill();
        c.stroke();
    }
    c.restore();
}

/** Outlines the bed the advice is for. */
function drawAdvice(bed, size) {
    ctx.save();
    ctx.translate(CX, CY);
    ctx.scale(size, size);
    ctx.beginPath();
    if (bed.label === 'Bull') ctx.arc(0, 0, BULL_R * R, 0, Math.PI * 2);
    else if (bed.label === '25') ctx.arc(0, 0, OUTER_BULL_R * R, 0, Math.PI * 2);
    else {
        const rings = { 1: [TRIPLE_OUT, DOUBLE_IN], 2: [DOUBLE_IN, 1], 3: [TRIPLE_IN, TRIPLE_OUT] };
        const [inner, outer] = rings[bed.mult];
        ringSlice(ctx, ...sliceAngles(ORDER.indexOf(bed.number)), inner * R, outer * R);
    }
    ctx.strokeStyle = COLOURS.ink;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = COLOURS.gold;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
}

function drawArrow({ x, y, age }, size) {
    const near = 1 + 1.2 * Math.max(0, 1 - age / FLIGHT);
    ctx.save();
    ctx.translate(CX + (x - CX) * size, CY + (y - CY) * size);
    ctx.scale(near, near);
    ctx.lineCap = 'round';
    for (const [colour, width] of [[COLOURS.ink, 5], ['#f6ead0', 2.5]]) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(16, 24);
        ctx.stroke();
    }
    ctx.fillStyle = COLOURS.gold;
    ctx.strokeStyle = COLOURS.ink;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(13, 17); ctx.lineTo(22, 23); ctx.lineTo(24, 34); ctx.lineTo(18, 28); ctx.lineTo(10, 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLOURS.ink;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawLine(x1, y1, x2, y2, colour) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(20, 14, 6, 0.75)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.stroke();
}

function drawAim({ phase: aiming, x, y, range }) {
    const span = (at) => [at - range, at + range];
    const [top, bottom] = span(CY);
    const [left, right] = span(CX);
    drawLine(x, top, x, bottom, aiming === 'x' ? COLOURS.gold : '#ffffff');
    if (aiming === 'y') drawLine(left, y, right, y, COLOURS.gold);
}

/** A vane in the corner. Its needle is twice as long as the wind carries an arrow. */
function drawVane(wind) {
    const length = Math.hypot(wind.x, wind.y);
    if (!length) return;
    ctx.save();
    ctx.translate(42, 42);
    ctx.fillStyle = 'rgba(20, 28, 20, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.atan2(wind.y, wind.x));
    ctx.fillStyle = COLOURS.gold;
    ctx.fillRect(-length, -2, length * 2 - 8, 4);
    ctx.beginPath();
    ctx.moveTo(length, 0); ctx.lineTo(length - 10, -7); ctx.lineTo(length - 10, 7);
    ctx.fill();
    ctx.restore();
}

/** scene: { field, size, stones, advice, arrows, aim, wind }; advice and aim may be null. */
function drawScene(scene) {
    const scale = canvas.width / GRID;
    const key = [canvas.width, scene.field, scene.size, scene.stones].join('|');
    if (key !== stillKey) {
        stillKey = key;
        still.width = canvas.width;
        still.height = canvas.height;
        const c = still.getContext('2d');
        c.scale(scale, scale);
        drawField(c, scene.field);
        drawTarget(c, scene.size, scene.stones);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(still, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (scene.advice) drawAdvice(scene.advice, scene.size);
    scene.arrows.forEach((arrow) => drawArrow(arrow, scene.size));
    if (scene.aim) drawAim(scene.aim);
    drawVane(scene.wind);
}
