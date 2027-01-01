// Kakuro: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';

function drawNotes(i, x, y, side) {
    ctx.fillStyle = '#3c4676';
    ctx.font = `600 ${side * 0.28}px ${FONT}`;
    for (const v of listBits(notes[i])) {
        ctx.fillText(v, x + side * (0.21 + 0.29 * ((v - 1) % 3)), y + side * (0.22 + 0.29 * Math.floor((v - 1) / 3)));
    }
}

function drawSquare(i, x, y, side) {
    const wrong = isWrong(i);
    const near = state === 'playing' && map.peers[selected].includes(i);
    const [ground, ink] = wrong ? ['#a3263f', '#ffffff']
        : fixed.has(i) ? ['#5d4a96', '#ffffff']
            : isDone(i) ? ['#b5e3c6', '#10301f']
                : [near ? '#cbd5ff' : '#f4f2ea', '#171c38'];
    ctx.fillStyle = ground;
    ctx.fillRect(x, y, side, side);
    if (!numbers[i]) return drawNotes(i, x, y, side);

    ctx.fillStyle = ink;
    ctx.font = `700 ${side * 0.58}px ${FONT}`;
    ctx.fillText(numbers[i], x + side / 2, y + side * 0.54);
    if (wrong) { // said by shape as well as by colour
        ctx.font = `700 ${side * 0.3}px ${FONT}`;
        ctx.fillText('!', x + side * 0.87, y + side * 0.24);
    }
}

/** A sum: that of the run to the right above the slant, that of the run below under it. */
function drawSum(run, pitch) {
    const [x, y] = [(run.at % size) * pitch, Math.floor(run.at / size) * pitch];
    const chosen = state === 'playing' && run.squares.includes(selected);
    const [dx, dy] = run.down ? [0.29, 0.75] : [0.71, 0.27];
    ctx.strokeStyle = '#5a648f';
    ctx.lineWidth = Math.max(1, pitch * 0.02);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + pitch, y + pitch);
    ctx.stroke();
    if (chosen || isBroken(run)) { // the half of the cell that the sum is in
        ctx.fillStyle = isBroken(run) ? '#a3263f' : '#ffc65c';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + pitch, y + pitch);
        ctx.lineTo(...(run.down ? [x, y + pitch] : [x + pitch, y]));
        ctx.fill();
    }
    ctx.fillStyle = isBroken(run) ? '#ffffff' : chosen ? '#2b2000' : '#ffd88a';
    ctx.font = `700 ${pitch * 0.34}px ${FONT}`;
    ctx.fillText(run.sum, x + dx * pitch, y + dy * pitch);
}

function drawLines(pitch) {
    ctx.strokeStyle = '#0c1024';
    ctx.lineWidth = Math.max(1, pitch * 0.03);
    ctx.beginPath();
    for (let k = 0; k <= size; k++) {
        ctx.moveTo(k * pitch, 0);
        ctx.lineTo(k * pitch, size * pitch);
        ctx.moveTo(0, k * pitch);
        ctx.lineTo(size * pitch, k * pitch);
    }
    ctx.stroke();
}

function drawChosen(x, y, side) {
    const inset = side * 0.04;
    ctx.strokeStyle = '#e07b00';
    ctx.lineWidth = side * 0.08;
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, side * 0.08);
    ctx.stroke();
}

function draw() {
    const pitch = canvas.width / size;
    const corner = (i) => [(i % size) * pitch, Math.floor(i / size) * pitch];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#151a35';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const i of map.squares) drawSquare(i, ...corner(i), pitch);
    for (const run of map.runs) drawSum(run, pitch);
    drawLines(pitch);
    if (state === 'playing') drawChosen(...corner(selected), pitch);
}
