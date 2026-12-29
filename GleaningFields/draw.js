// Gleaning Fields: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const FOX_COLORS = { tracker: '#ee7a2b', cutter: '#a5301c', shy: '#f3d6a0', wanderer: '#6b4a35' };
const AFRAID = '#93a0b8';
const TAU = Math.PI * 2;

// Hedges and ground, drawn once for each field and size.
const ground = document.createElement('canvas');
let groundKey = '';

function disc(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
}

function oval(c, x, y, rx, ry, turn, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, TAU);
    c.fill();
}

// A cheap repeatable scatter for the texture.
const speck = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

function drawGround() {
    const { ground: soil, hedge, leaf } = FIELDS[field];
    ground.width = canvas.width;
    ground.height = canvas.height;
    const g = ground.getContext('2d');
    g.scale(canvas.width / COLS, canvas.height / ROWS);
    g.fillStyle = soil;
    g.fillRect(0, 0, COLS, ROWS);

    // Stubble
    g.lineCap = 'round';
    g.lineWidth = 0.035;
    for (let i = 0; i < 900; i++) {
        const [x, y] = [speck(i) * COLS, speck(i + 0.37) * ROWS];
        g.strokeStyle = i % 2 ? 'rgba(80, 50, 10, 0.22)' : 'rgba(255, 245, 200, 0.3)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 0.05, y - 0.16);
        g.stroke();
    }

    // Hedges: each piece joined to the pieces beside it. First the shade, then the
    // hedge, then its sunny top.
    const isHedge = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && maze[r][c] === '#';
    const hedges = (width, dx, dy, color) => {
        g.strokeStyle = color;
        g.fillStyle = color;
        g.lineWidth = width;
        g.beginPath();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isHedge(c, r)) continue;
                const [x, y] = [c + 0.5 + dx, r + 0.5 + dy];
                g.moveTo(x, y);
                g.lineTo(x + 0.001, y);
                if (isHedge(c + 1, r)) { g.moveTo(x, y); g.lineTo(x + 1, y); }
                if (isHedge(c, r + 1)) { g.moveTo(x, y); g.lineTo(x, y + 1); }
                if (isHedge(c + 1, r) && isHedge(c, r + 1) && isHedge(c + 1, r + 1)) g.fillRect(x, y, 1, 1);
            }
        }
        g.stroke();
    };
    hedges(0.66, 0.05, 0.1, 'rgba(60, 35, 10, 0.35)');
    hedges(0.62, 0, 0, hedge);
    hedges(0.3, -0.04, -0.07, leaf);
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (!isHedge(c, r)) continue;
            for (let i = 0; i < 5; i++) {
                const n = r * 97 + c * 13 + i;
                oval(g, c + 0.28 + speck(n) * 0.44, r + 0.28 + speck(n + 0.5) * 0.44, 0.09, 0.05, speck(n + 0.2) * 3, i % 2 ? hedge : leaf);
            }
        }
    }

    // The den
    disc(g, den.col + 0.5, den.row + 0.5, 0.46, '#6e4c2c');
    disc(g, den.col + 0.5, den.row + 0.52, 0.36, '#2a1a10');
}

function drawGrain(x, y, i) {
    const lean = speck(i) * 0.5 - 0.25;
    oval(ctx, x + 0.02, y + 0.04, 0.075, 0.15, lean, 'rgba(70, 40, 5, 0.45)');
    oval(ctx, x, y, 0.075, 0.15, lean, '#fff3b8');
}

function drawLamp(x, y) {
    const flicker = 1 + Math.sin(clock * 9 + x) * 0.12;
    disc(ctx, x, y - 0.06, 0.46 * flicker, 'rgba(255, 226, 120, 0.5)');
    oval(ctx, x, y + 0.16, 0.32, 0.16, 0, '#8a4520');
    oval(ctx, x - 0.02, y + 0.12, 0.2, 0.07, 0, '#c87a45');
    oval(ctx, x + 0.2, y - 0.08, 0.09 * flicker, 0.2 * flicker, 0, '#ff8a1f');
    oval(ctx, x + 0.2, y - 0.04, 0.05, 0.11, 0, '#fff6c9');
}

function drawJar(x, y) {
    oval(ctx, x, y + 0.36, 0.24, 0.07, 0, 'rgba(60, 35, 10, 0.4)');
    oval(ctx, x, y + 0.08, 0.27, 0.3, 0, '#b4603a');
    oval(ctx, x - 0.08, y + 0.02, 0.07, 0.16, 0.2, '#dc9468');
    ctx.fillStyle = '#b4603a';
    ctx.fillRect(x - 0.11, y - 0.32, 0.22, 0.16);
    oval(ctx, x, y - 0.32, 0.18, 0.07, 0, '#e2a27a');
    oval(ctx, x, y - 0.32, 0.12, 0.04, 0, '#3fa7e0');
}

function drawHandful({ col, row, time }) {
    if (time < 2 && Math.floor(time * 4) % 2) return; // about to go
    const [x, y] = [col + 0.5, row + 0.5];
    disc(ctx, x, y, 0.55, 'rgba(255, 244, 180, 0.55)');
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
        ctx.strokeStyle = '#a86f14';
        ctx.lineWidth = 0.07;
        ctx.beginPath();
        ctx.moveTo(x - i * 0.05, y + 0.4);
        ctx.lineTo(x + i * 0.13, y - 0.2);
        ctx.stroke();
        oval(ctx, x + i * 0.14, y - 0.27, 0.08, 0.18, i * 0.25, '#ffcf3f');
    }
    ctx.fillStyle = '#b3352c';
    ctx.fillRect(x - 0.15, y + 0.07, 0.3, 0.1);
}

function drawRuth(x, y) {
    const [dx, dy] = ruth.dir;
    const stride = ruth.moving && hold <= 0 ? Math.sin(clock * 16) : 0;

    if (lampTime > 0) disc(ctx, x, y, 0.55 + 0.5 * (lampTime / FIELDS[field].lamp), 'rgba(255, 230, 130, 0.4)');
    if (jarTime > 0) {
        ctx.strokeStyle = '#2f9ee0';
        ctx.lineWidth = 0.09;
        ctx.beginPath();
        ctx.arc(x, y, 0.62, -TAU / 4, -TAU / 4 + TAU * (jarTime / JAR_TIME));
        ctx.stroke();
    }

    oval(ctx, x, y + 0.45, 0.3, 0.09, 0, 'rgba(60, 35, 10, 0.4)');
    disc(ctx, x - 0.12, y + 0.41 - Math.max(0, stride) * 0.07, 0.08, '#7a4a28'); // feet
    disc(ctx, x + 0.12, y + 0.41 - Math.max(0, -stride) * 0.07, 0.08, '#7a4a28');
    ctx.fillStyle = '#e8ecf5';                                               // robe
    ctx.beginPath();
    ctx.moveTo(x - 0.17, y - 0.1);
    ctx.lineTo(x + 0.17, y - 0.1);
    ctx.lineTo(x + 0.3, y + 0.38);
    ctx.lineTo(x - 0.3, y + 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2f62b5';                                               // sash
    ctx.fillRect(x - 0.21, y + 0.09, 0.42, 0.08);
    disc(ctx, x, y - 0.18, 0.31, '#2f62b5');                                 // mantle
    if (dy >= 0) {                                                           // face
        disc(ctx, x + dx * 0.1, y - 0.15, 0.2, '#e6b48a');
        for (const s of [-1, 1]) disc(ctx, x + dx * 0.16 + s * 0.075, y - 0.15, 0.03, '#33221a');
    }
    const side = dx || 1;                                                    // basket
    oval(ctx, x + side * 0.25, y + 0.2, 0.17, 0.12, 0, '#8f5d25');
    oval(ctx, x + side * 0.25, y + 0.14, 0.14, 0.06, 0, '#ffd75e');
}

function drawEyes(x, y, [dx, dy]) {
    for (const s of [-1, 1]) {
        oval(ctx, x + s * 0.14, y - 0.06, 0.085, 0.1, 0, '#fff');
        disc(ctx, x + s * 0.14 + dx * 0.035, y - 0.06 + dy * 0.04, 0.05, '#1f1610');
    }
}

function drawFox(fox, x, y) {
    if (fox.mode === 'home') {
        drawEyes(x, y, fox.dir);
        return;
    }
    const ending = fox.afraid && lampTime < 1.5 && Math.floor(lampTime * 6) % 2 === 0;
    const coat = fox.afraid ? (ending ? '#f3f6fb' : AFRAID) : FOX_COLORS[fox.kind];
    const side = fox.dir[0] || 1;
    const wag = Math.sin(clock * 10 + fox.corner.col) * 0.05;

    oval(ctx, x, y + 0.42, 0.32, 0.08, 0, 'rgba(60, 35, 10, 0.4)');
    ctx.strokeStyle = 'rgba(50, 25, 5, 0.75)';
    ctx.lineWidth = 0.05;
    const part = (path) => { // outlined, so that a pale fox shows on pale ground
        ctx.beginPath();
        path();
        ctx.stroke();
        ctx.fillStyle = coat;
        ctx.fill();
    };
    part(() => ctx.ellipse(x - side * 0.36, y + 0.16 + wag, 0.22, 0.12, side * 0.6, 0, TAU));
    oval(ctx, x - side * 0.48, y + 0.08 + wag, 0.08, 0.07, side * 0.6, '#fff7ed');
    part(() => ctx.ellipse(x, y + 0.22, 0.26, 0.2, 0, 0, TAU));
    for (const s of [-1, 1]) {
        part(() => {
            ctx.moveTo(x + s * 0.34, y - 0.12);
            ctx.lineTo(x + s * 0.3, y - 0.5);
            ctx.lineTo(x + s * 0.06, y - 0.28);
            ctx.closePath();
        });
    }
    part(() => ctx.ellipse(x, y - 0.03, 0.34, 0.29, 0, 0, TAU));
    oval(ctx, x, y + 0.13, 0.17, 0.12, 0, '#fff7ed');
    disc(ctx, x, y + 0.09, 0.05, '#1f1610');
    drawEyes(x, y, fox.dir);
}

/** Draws something at its place, and at the other side too when it is half through a gap. */
function atPlace(walker, paint) {
    const { x, y } = position(walker);
    paint(x + 0.5, y + 0.5);
    if (x < 0) paint(x + COLS + 0.5, y + 0.5);
    else if (x > COLS - 1) paint(x - COLS + 0.5, y + 0.5);
}

function label(text, x, y, size) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.28;
    ctx.strokeStyle = 'rgba(40, 24, 6, 0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6d0';
    ctx.fillText(text, x, y);
}

function draw() {
    const key = [field, canvas.width, canvas.height].join();
    if (key !== groundKey) {
        groundKey = key;
        drawGround();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(canvas.width / COLS, 0, 0, canvas.height / ROWS, 0, 0);

    grain.forEach((line, row) => line.forEach((what, col) => {
        if (what === GRAIN) drawGrain(col + 0.5, row + 0.5, row * COLS + col);
        else if (what === LAMP) drawLamp(col + 0.5, row + 0.5);
    }));
    for (const jar of jarsLeft) drawJar(jar.col + 0.5, jar.row + 0.5);
    if (handful.time > 0) drawHandful(handful);
    atPlace(ruth, drawRuth);
    for (const fox of foxes) if (fox.mode !== 'den') atPlace(fox, (x, y) => drawFox(fox, x, y));

    // Text is drawn in pixels: fonts smaller than one do not work everywhere.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const tile = canvas.width / COLS;
    for (const p of popups) label(p.text, Math.min(COLS - 1.5, Math.max(1.5, p.col + 0.5)) * tile, (p.row + 0.3 - p.age * 0.8) * tile, tile * 0.75);
    if (hold > 0 && state === 'running' && !caught) {
        label(FIELDS[field].name, canvas.width / 2, tile * 5.5, tile * 1.2);
        label(FIELDS[field].tip, canvas.width / 2, tile * 7, tile * 0.72);
    }
}
