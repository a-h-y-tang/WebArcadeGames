// Futoshiki: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';
const TILE = 0.74; // how much of its place on the board a square covers; signs have the rest

function roundedPath(x, y, side, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, side, side, radius);
}

function drawNotes(i, x, y, side) {
    ctx.fillStyle = '#c3cdf0';
    ctx.font = `600 ${side * 0.29}px ${FONT}`;
    for (const v of listBits(notes[i])) {
        ctx.fillText(v, x + side * (0.2 + 0.3 * ((v - 1) % 3)), y + side * (0.22 + 0.3 * Math.floor((v - 1) / 3)));
    }
}

function drawTile(i, x, y, side) {
    const wrong = isWrong(i);
    const [ground, ink] = wrong ? ['#8f2036', '#ffffff']
        : givens[i] ? ['#e9d8a6', '#33270a']
            : fixed.has(i) ? ['#5d4a96', '#ffffff']
                : ['#2b3563', '#ffffff'];
    ctx.fillStyle = ground;
    roundedPath(x, y, side, side * 0.14);
    ctx.fill();
    if (!numbers[i]) return drawNotes(i, x, y, side);

    ctx.fillStyle = ink;
    ctx.font = `700 ${side * 0.62}px ${FONT}`;
    ctx.fillText(numbers[i], x + side / 2, y + side * 0.54);
    if (wrong) { // said by shape as well as by colour
        ctx.font = `700 ${side * 0.32}px ${FONT}`;
        ctx.fillText('!', x + side * 0.87, y + side * 0.22);
    }
}

/** An arrowhead between two squares, its point towards the smaller. */
function drawSign([a, b], pitch) {
    const middle = (i) => [((i % size) + 0.5) * pitch, (Math.floor(i / size) + 0.5) * pitch];
    const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
    const [cx, cy] = [(ax + bx) / 2, (ay + by) / 2];
    const [dx, dy] = [Math.sign(ax - bx), Math.sign(ay - by)]; // towards the smaller
    const [long, wide] = [pitch * 0.055, pitch * 0.12];
    const broken = isBroken([a, b]);
    ctx.strokeStyle = broken ? '#ff7d8c' : '#ffc65c';
    ctx.lineWidth = pitch * (broken ? 0.06 : 0.04);
    ctx.beginPath();
    ctx.moveTo(cx - dx * long + dy * wide, cy - dy * long + dx * wide);
    ctx.lineTo(cx + dx * long, cy + dy * long);
    ctx.lineTo(cx - dx * long - dy * wide, cy - dy * long - dx * wide);
    ctx.stroke();
}

function drawChosen(x, y, side) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = side * 0.08;
    roundedPath(x - side * 0.03, y - side * 0.03, side * 1.06, side * 0.17);
    ctx.stroke();
}

function draw() {
    const pitch = canvas.width / size;
    const side = pitch * TILE;
    const corner = (i) => [((i % size) + (1 - TILE) / 2) * pitch, (Math.floor(i / size) + (1 - TILE) / 2) * pitch];
    ctx.fillStyle = '#151a35';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    numbers.forEach((_, i) => drawTile(i, ...corner(i), side));
    if (state === 'playing') drawChosen(...corner(selected), side);
    for (const sign of map.less) drawSign(sign, pitch);
}
