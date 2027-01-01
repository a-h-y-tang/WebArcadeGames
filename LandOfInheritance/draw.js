// Land of Inheritance: the picture. Reads the state in game.js and ui.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';
const FIELD_COLOURS = [
    '#7d5c30', '#55703a', '#6f4f74', '#3d6d6c', '#8a5430', '#50628a',
    '#74682a', '#4b7350', '#824a44', '#3f6280', '#6d5a2e', '#63527f',
];
const GOOD = '#a5dd88';
const BAD = '#ff8f78';
const GOLD = '#f0c25a';

/** Dark letters under light ones, so that they can be read on any ground. */
function label(text, x, y, colour) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 14, 4, 0.75)';
    ctx.lineWidth = canvas.width / 180;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

function drawGround(side) {
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            ctx.fillStyle = (r + c) % 2 ? '#3a3017' : '#443818';
            ctx.fillRect(c * side, r * side, side + 1, side + 1);
        }
    }
}

/** The free ground for a name: the lowest row without the stone, or the longer side of it. */
function nameSpot(field, stone) {
    if (field.h > 1) {
        const r = stone.r === field.r + field.h - 1 ? stone.r - 1 : field.r + field.h - 1;
        return { x: field.c + field.w / 2, y: r + 0.5, w: field.w };
    }
    const left = stone.c - field.c;
    const right = field.w - left - 1;
    return left > right
        ? { x: field.c + left / 2, y: field.r + 0.5, w: left }
        : { x: stone.c + 1 + right / 2, y: field.r + 0.5, w: right };
}

function drawField(field, side) {
    const i = stoneIn(field);
    const exact = isExact(field);
    const inset = side * 0.05;
    ctx.beginPath();
    ctx.roundRect(field.c * side + inset, field.r * side + inset, field.w * side - 2 * inset, field.h * side - 2 * inset, side * 0.14);
    ctx.fillStyle = exact ? FIELD_COLOURS[i % FIELD_COLOURS.length] : '#5a2a22';
    ctx.fill();
    ctx.strokeStyle = exact ? GOLD : BAD;
    ctx.lineWidth = side * (field.fixed ? 0.09 : 0.05);
    ctx.setLineDash(exact ? [] : [side * 0.14, side * 0.1]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!exact) return;

    const spot = nameSpot(field, stones[i]);
    ctx.font = `600 ${side * 0.24}px ${FONT}`;
    const fits = ctx.measureText(townName(i)).width < (spot.w - 0.14) * side;
    if (fits) label(townName(i), spot.x * side, spot.y * side, '#fff3d3');
}

function drawGrid(side) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = Math.max(1, side * 0.02);
    ctx.beginPath();
    for (let k = 1; k < size; k++) {
        ctx.moveTo(k * side, 0);
        ctx.lineTo(k * side, canvas.height);
        ctx.moveTo(0, k * side);
        ctx.lineTo(canvas.width, k * side);
    }
    ctx.stroke();
}

function drawStone({ r, c, n }, side) {
    const [x, y, radius] = [(c + 0.5) * side, (r + 0.5) * side, side * 0.32];
    const field = fieldAt(r, c);
    const done = field && isExact(field);
    ctx.beginPath();
    ctx.arc(x, y + radius * 0.1, radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill();

    const shine = ctx.createRadialGradient(x - radius * 0.4, y - radius * 0.5, radius * 0.2, x, y, radius);
    shine.addColorStop(0, done ? '#fff6e0' : '#f4ebd4');
    shine.addColorStop(1, done ? '#e0b85f' : '#b0a386');
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = shine;
    ctx.fill();
    ctx.fillStyle = '#20180a';
    ctx.font = `700 ${side * 0.42}px ${FONT}`;
    ctx.fillText(n, x, y + side * 0.02);
}

/** The field being marked, with its size at the corner where it was begun. */
function drawChoice({ from, field }, side) {
    const why = whyNot(field);
    const fresh = why === 'small';
    const colour = fresh ? GOLD : why ? BAD : isExact(field) ? GOOD : GOLD;
    const box = [field.c * side, field.r * side, field.w * side, field.h * side];
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = colour;
    ctx.fillRect(...box);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colour;
    ctx.lineWidth = side * 0.07;
    ctx.setLineDash(why && !fresh ? [side * 0.16, side * 0.1] : []);
    ctx.strokeRect(...box);
    ctx.setLineDash([]);
    if (fresh) return;
    ctx.font = `700 ${side * 0.34}px ${FONT}`;
    const near = (at, start, length) => (at === start && length > 1 ? 0.22 : length > 1 ? 0.78 : 0.2);
    label(areaOf(field), (from.c + near(from.c, field.c, field.w)) * side, (from.r + near(from.r, field.r, field.h)) * side, colour);
}

function drawCursor(side) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = side * 0.05;
    ctx.strokeRect((cursor.c + 0.07) * side, (cursor.r + 0.07) * side, side * 0.86, side * 0.86);
}

function draw() {
    const side = canvas.width / size;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawGround(side);
    for (const field of fields) drawField(field, side);
    drawGrid(side);
    const choice = state === 'playing' && choosing();
    if (choice) drawChoice(choice, side);
    for (const stone of stones) drawStone(stone, side);
    if (byKeys && state === 'playing') drawCursor(side);
}
