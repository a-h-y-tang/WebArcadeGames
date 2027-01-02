// Sudoku: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';

/** What lies under a square: the chosen one, its row, column and box, or one with the same number. */
function groundOf(i) {
    if (isWrong(i)) return '#8c1d2c';
    if (state === 'playing') {
        if (i === selected) return '#1d5a80';
        if (numbers[i] && numbers[i] === numbers[selected]) return '#17496b';
        if (PEERS[selected].includes(i)) return '#152434';
    }
    return '#0d1117';
}

function inkOf(i) {
    if (isWrong(i)) return '#ffffff';
    if (givens[i]) return '#e6edf3';
    return fixed.has(i) ? '#d2a8ff' : '#58c8ff';
}

function drawSquare(i, side) {
    const [x, y] = [columnOf(i) * side, rowOf(i) * side];
    ctx.fillStyle = groundOf(i);
    ctx.fillRect(x, y, side, side);
    ctx.fillStyle = inkOf(i);
    if (!numbers[i]) {
        ctx.fillStyle = '#b8c6d4';
        ctx.font = `600 ${side * 0.28}px ${FONT}`;
        for (const v of listBits(notes[i])) {
            ctx.fillText(v, x + side * (0.2 + 0.3 * ((v - 1) % 3)), y + side * (0.22 + 0.3 * Math.floor((v - 1) / 3)));
        }
        return;
    }
    ctx.font = `${givens[i] ? 700 : 500} ${side * 0.62}px ${FONT}`;
    ctx.fillText(numbers[i], x + side / 2, y + side * 0.54);
    if (isWrong(i)) { // said by shape as well as by colour
        ctx.font = `700 ${side * 0.32}px ${FONT}`;
        ctx.fillText('!', x + side * 0.88, y + side * 0.24);
    }
}

function drawLines(side) {
    const whole = side * 9;
    for (const thick of [false, true]) { // the box lines go over the others
        ctx.fillStyle = thick ? '#8b9bb0' : '#364252';
        const width = Math.max(1, Math.round(side * (thick ? 0.05 : 0.02)));
        for (let k = 0; k <= 9; k++) {
            if ((k % 3 === 0) !== thick) continue;
            const from = Math.min(whole - width, Math.max(0, Math.round(k * side - width / 2)));
            ctx.fillRect(from, 0, width, whole);
            ctx.fillRect(0, from, whole, width);
        }
    }
}

function draw() {
    const side = canvas.width / 9;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    numbers.forEach((_, i) => drawSquare(i, side));
    drawLines(side);
    if (state !== 'playing') return;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = side * 0.07;
    ctx.strokeRect((columnOf(selected) + 0.05) * side, (rowOf(selected) + 0.05) * side, side * 0.9, side * 0.9);
}
