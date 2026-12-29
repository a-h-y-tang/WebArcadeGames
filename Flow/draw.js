// Streams in the Desert: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// Told apart by the mark on each spring as well as by colour.
const LOOK = {
    R: { name: 'red', color: '#ff5d52', mark: 'triangle' },
    G: { name: 'green', color: '#58d66a', mark: 'square' },
    B: { name: 'blue', color: '#5a97ff', mark: 'cross' },
    Y: { name: 'yellow', color: '#ffdc48', mark: 'ring' },
    P: { name: 'purple', color: '#bb83ff', mark: 'star' },
    C: { name: 'cyan', color: '#41dcea', mark: 'diamond' },
    O: { name: 'orange', color: '#ff9d3a', mark: 'bars' },
    K: { name: 'pink', color: '#ff9ad2', mark: 'heart' },
    T: { name: 'white', color: '#f4efe4', mark: 'dot' },
};

const polygon = (points) => (x, y, s) => {
    ctx.beginPath();
    points.forEach(([px, py]) => ctx.lineTo(x + px * s, y + py * s));
    ctx.closePath();
    ctx.fill();
};
const STAR = Array.from({ length: 10 }, (_, i) => {
    const [turn, far] = [(i * Math.PI) / 5, i % 2 ? 0.45 : 1.1];
    return [Math.sin(turn) * far, -Math.cos(turn) * far];
});

const MARKS = {
    triangle: polygon([[0, -1], [0.95, 0.75], [-0.95, 0.75]]),
    square: polygon([[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]]),
    diamond: polygon([[0, -1.1], [0.8, 0], [0, 1.1], [-0.8, 0]]),
    star: polygon(STAR),
    cross(x, y, s) {
        ctx.fillRect(x - s, y - s * 0.3, s * 2, s * 0.6);
        ctx.fillRect(x - s * 0.3, y - s, s * 0.6, s * 2);
    },
    bars(x, y, s) {
        for (const dy of [-0.8, 0.3]) ctx.fillRect(x - s * 0.9, y + dy * s, s * 1.8, s * 0.5);
    },
    ring(x, y, s) {
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.arc(x, y, s * 0.5, 0, Math.PI * 2, true);
        ctx.fill();
    },
    dot(x, y, s) {
        ctx.beginPath();
        ctx.arc(x, y, s * 0.55, 0, Math.PI * 2);
        ctx.fill();
    },
    heart(x, y, s) {
        ctx.beginPath();
        ctx.moveTo(x, y + s);
        ctx.bezierCurveTo(x - s * 1.9, y - s * 0.4, x - s * 0.7, y - s * 1.5, x, y - s * 0.4);
        ctx.bezierCurveTo(x + s * 0.7, y - s * 1.5, x + s * 1.9, y - s * 0.4, x, y + s);
        ctx.fill();
    },
};

/** A number from 0 to 1 that is always the same for the same square. */
const scatter = (r, c, i) => {
    const n = Math.sin(r * 127.1 + c * 311.7 + i * 74.7) * 43758.5453;
    return n - Math.floor(n);
};

function drawGround(r, c, cell) {
    const [x, y] = [c * cell, r * cell];
    const color = board[r][c];
    const wet = color && paths[color].length > 1;
    const green = wet && isConnected(color);
    const gap = Math.max(1, cell * 0.02);
    ctx.fillStyle = green ? '#2c4a2b' : wet ? '#453a2a' : '#5a4330';
    ctx.fillRect(x + gap, y + gap, cell - gap * 2, cell - gap * 2);

    // Pebbles on dry ground, flowers in the corners of ground a joined stream waters.
    for (let i = 0; i < 4; i++) {
        const px = x + cell * ((i % 2 ? 0.78 : 0.1) + scatter(r, c, i) * 0.12);
        const py = y + cell * ((i > 1 ? 0.78 : 0.1) + scatter(c, r, i + 9) * 0.12);
        if (green && scatter(r, c, i + 20) < 0.55) {
            ctx.fillStyle = ['#ffc6dd', '#fff3c9', '#e2c8ff'][Math.floor(scatter(r, c, i + 30) * 3)];
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                ctx.beginPath();
                ctx.arc(px + dx * cell * 0.026, py + dy * cell * 0.026, cell * 0.026, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (!wet) {
            ctx.fillStyle = '#6e543d';
            ctx.beginPath();
            ctx.arc(px, py, cell * 0.022, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawStream(color, cell) {
    const line = (style, width) => {
        ctx.strokeStyle = style;
        ctx.lineWidth = cell * width;
        ctx.beginPath();
        for (const [r, c] of paths[color]) ctx.lineTo((c + 0.5) * cell, (r + 0.5) * cell);
        ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (hinted.has(color)) line('#b9ad9c', 0.5); // stone banks: it cannot be moved
    line(LOOK[color].color, 0.36);
    line('rgba(255, 255, 255, 0.3)', 0.07);
}

function drawSpring(r, c, cell) {
    const { color, mark } = LOOK[endpointColor[r][c]];
    const [x, y] = [(c + 0.5) * cell, (r + 0.5) * cell];
    ctx.fillStyle = '#1d140c';
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.33, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(20, 12, 4, 0.72)';
    MARKS[mark](x, y, cell * 0.15);
}

/** marker is the square the keyboard is on, or null. */
function draw(marker) {
    const cell = canvas.width / size;
    ctx.fillStyle = '#33261a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) drawGround(r, c, cell);
    for (const color of COLORS) if (paths[color].length > 1) drawStream(color, cell);
    for (const color of COLORS) for (const [r, c] of ep[color]) drawSpring(r, c, cell);

    if (dragging) {
        const [r, c] = paths[active].at(-1);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.lineWidth = cell * 0.05;
        ctx.beginPath();
        ctx.arc((c + 0.5) * cell, (r + 0.5) * cell, cell * 0.42, 0, Math.PI * 2);
        ctx.stroke();
    }
    if (marker) {
        const inset = cell * 0.05;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = inset;
        ctx.strokeRect(marker.c * cell + inset, marker.r * cell + inset, cell - inset * 2, cell - inset * 2);
    }
}
