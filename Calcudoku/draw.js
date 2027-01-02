// Calcudoku: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FONT = '"Segoe UI", system-ui, sans-serif';

function drawNotes(i, x, y, side) {
    ctx.fillStyle = '#c3cdf0';
    ctx.font = `600 ${side * 0.23}px ${FONT}`;
    for (const v of listBits(notes[i])) {
        ctx.fillText(v, x + side * (0.22 + 0.28 * ((v - 1) % 3)), y + side * (0.52 + 0.28 * Math.floor((v - 1) / 3)));
    }
}

function drawSquare(i, x, y, side) {
    const wrong = isWrong(i);
    const chosen = state === 'playing' && map.cageOf[selected].squares.includes(i);
    ctx.fillStyle = wrong ? '#8f2036' : fixed.has(i) ? '#5d4a96' : chosen ? '#37437c' : '#232b52';
    ctx.fillRect(x, y, side, side);
    if (!numbers[i]) return drawNotes(i, x, y, side);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${side * 0.52}px ${FONT}`;
    ctx.fillText(numbers[i], x + side / 2, y + side * 0.62);
    if (wrong) { // said by shape as well as by colour
        ctx.font = `700 ${side * 0.3}px ${FONT}`;
        ctx.fillText('!', x + side * 0.87, y + side * 0.8);
    }
}

/** Lines between squares: thin inside a cage, thick and bright where one ends. */
function drawLines(pitch) {
    const between = (ends) => {
        ctx.strokeStyle = ends ? '#ffc65c' : '#4d567f';
        ctx.lineWidth = Math.max(1, pitch * (ends ? 0.045 : 0.012));
        ctx.beginPath();
        map.cageOf.forEach((cage, i) => {
            const [x, y] = [(i % size) * pitch, Math.floor(i / size) * pitch];
            if (i % size && (map.cageOf[i - 1] !== cage) === ends) {
                ctx.moveTo(x, y);
                ctx.lineTo(x, y + pitch);
            }
            if (i >= size && (map.cageOf[i - size] !== cage) === ends) {
                ctx.moveTo(x, y);
                ctx.lineTo(x + pitch, y);
            }
        });
        ctx.stroke();
    };
    between(false);
    between(true);
    const edge = pitch * 0.045;
    ctx.strokeRect(edge / 2, edge / 2, pitch * size - edge, pitch * size - edge);
}

function drawClue(cage, pitch) {
    const [first] = cage.squares;
    ctx.fillStyle = isBroken(cage) ? '#ffffff' : '#ffd88a';
    ctx.fillText(clueOf(cage), ((first % size) + 0.1) * pitch, (Math.floor(first / size) + 0.21) * pitch);
}

function drawChosen(x, y, side) {
    const inset = side * 0.05;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = side * 0.04;
    ctx.beginPath();
    ctx.roundRect(x + inset, y + inset, side - 2 * inset, side - 2 * inset, side * 0.08);
    ctx.stroke();
}

function draw() {
    const pitch = canvas.width / size;
    const corner = (i) => [(i % size) * pitch, Math.floor(i / size) * pitch];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    numbers.forEach((_, i) => drawSquare(i, ...corner(i), pitch));
    drawLines(pitch);
    if (state === 'playing') drawChosen(...corner(selected), pitch);
    ctx.textAlign = 'left';
    ctx.font = `700 ${pitch * 0.23}px ${FONT}`;
    for (const cage of map.cages) drawClue(cage, pitch);
}
