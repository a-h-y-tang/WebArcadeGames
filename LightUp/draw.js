// Light Up: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** How brightly a square is lit, from 0 to 1: less, the further its nearest lamp. */
function brightness(i) {
    const far = [i, ...map.sees[i]].filter((j) => lamps.has(j))
        .map((j) => Math.abs((i % size) - (j % size)) + Math.abs(Math.floor(i / size) - Math.floor(j / size)));
    return far.length ? 1 - Math.min(0.5, Math.min(...far) * 0.09) : 0;
}

function drawFloor(i, x, y, cell) {
    const glow = brightness(i);
    ctx.fillStyle = glow ? `hsl(41 ${70 + glow * 15}% ${30 + glow * 32}%)` : '#262b45';
    ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
}

function drawStone(i, x, y, cell) {
    const look = {
        plain: ['#59607a', ''],
        short: ['#59607a', '#ffffff'],
        right: ['#2e6b4c', '#d6ffe4'],
        over: ['#a32638', '#ffffff'],
    }[stoneState(i)];
    ctx.fillStyle = look[0];
    ctx.fillRect(x, y, cell, cell);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(x, y, cell, cell * 0.06);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x, y + cell * 0.94, cell, cell * 0.06);
    if (map.stones[i] < 0) return;

    ctx.fillStyle = look[1];
    ctx.font = `700 ${cell * 0.54}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(map.stones[i], x + cell / 2, y + cell * 0.53);
    // Said by shape as well as by colour.
    if (stoneState(i) === 'over') {
        ctx.font = `700 ${cell * 0.3}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillText('!', x + cell * 0.84, y + cell * 0.24);
    } else if (stoneState(i) === 'right') {
        ctx.strokeStyle = look[1];
        ctx.lineWidth = cell * 0.05;
        ctx.beginPath();
        ctx.moveTo(x + cell * 0.72, y + cell * 0.2);
        ctx.lineTo(x + cell * 0.79, y + cell * 0.27);
        ctx.lineTo(x + cell * 0.91, y + cell * 0.12);
        ctx.stroke();
    }
}

/** An oil lamp of clay, its flame at the spout. One that clashes is ringed in red. */
function drawLamp(i, x, y, cell) {
    const [cx, cy] = [x + cell / 2, y + cell / 2];
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.5);
    halo.addColorStop(0, 'rgba(255, 250, 215, 0.95)');
    halo.addColorStop(1, 'rgba(255, 250, 215, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);

    ctx.fillStyle = fixed.has(i) ? '#5b4a8c' : '#8a4526';
    ctx.beginPath();
    ctx.ellipse(cx - cell * 0.04, cy + cell * 0.17, cell * 0.25, cell * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath(); // the spout
    ctx.moveTo(cx + cell * 0.05, cy + cell * 0.08);
    ctx.lineTo(cx + cell * 0.31, cy + cell * 0.04);
    ctx.lineTo(cx + cell * 0.31, cy + cell * 0.12);
    ctx.lineTo(cx + cell * 0.1, cy + cell * 0.27);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle; // the handle
    ctx.lineWidth = cell * 0.05;
    ctx.beginPath();
    ctx.arc(cx - cell * 0.29, cy + cell * 0.12, cell * 0.08, 0, Math.PI * 2);
    ctx.stroke();

    for (const [color, high, wide] of [['#e8590c', 0.36, 0.11], ['#ffd43b', 0.23, 0.065]]) {
        const [fx, fy] = [cx + cell * 0.26, cy + cell * 0.05];
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(fx, fy - cell * high);
        ctx.bezierCurveTo(fx + cell * wide * 1.6, fy - cell * high * 0.4, fx + cell * wide, fy, fx, fy);
        ctx.bezierCurveTo(fx - cell * wide, fy, fx - cell * wide * 1.6, fy - cell * high * 0.4, fx, fy - cell * high);
        ctx.fill();
    }
    if (clashes(i)) {
        ctx.strokeStyle = '#c4122f';
        ctx.lineWidth = Math.max(2, cell * 0.07);
        ctx.strokeRect(x + cell * 0.07, y + cell * 0.07, cell * 0.86, cell * 0.86);
    }
}

function drawMark(i, x, y, cell) {
    const [cx, cy, s] = [x + cell / 2, y + cell / 2, cell * 0.14];
    ctx.strokeStyle = isLit(i) ? '#5a4310' : '#aab3da';
    ctx.lineWidth = Math.max(1.5, cell * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s);
    ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s);
    ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
}

/** Two rings, dark and light, so that they show on any square. */
function drawRing(i, cell, color) {
    const [x, y] = [(i % size) * cell, Math.floor(i / size) * cell];
    for (const [style, width] of [['#10132a', 0.11], [color, 0.055]]) {
        ctx.strokeStyle = style;
        ctx.lineWidth = Math.max(2, cell * width);
        ctx.strokeRect(x + cell * 0.055, y + cell * 0.055, cell * 0.89, cell * 0.89);
    }
}

/** Draws the room, the square a hint spoke of, and the keyboard's square. */
function draw(marker, pointedAt) {
    const cell = canvas.width / size;
    ctx.fillStyle = '#14172b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    map.stones.forEach((_, i) => {
        const [x, y] = [(i % size) * cell, Math.floor(i / size) * cell];
        if (!isFloor(i)) return drawStone(i, x, y, cell);
        drawFloor(i, x, y, cell);
        if (lamps.has(i)) drawLamp(i, x, y, cell);
        else if (marks.has(i)) drawMark(i, x, y, cell);
    });
    if (pointedAt !== null) drawRing(pointedAt, cell, '#c9a6ff');
    if (marker !== null) drawRing(marker, cell, '#ffffff');
}
