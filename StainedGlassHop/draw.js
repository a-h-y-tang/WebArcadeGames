// Stained Glass Hop: the picture. Reads the state in game.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const LEAD = '#0b0914';             // the strips between the panes
const DARK_GLASS = '#3b3752';
const DROP_FROM = 170;              // how high above a pane things drop in

const mix = (a, b, t) => a + (b - a) * t;

/** A '#rrggbb' colour made darker (k < 1) or lighter (k > 1). */
function shade(hex, k) {
    const parts = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const to = parts.map((n) => Math.round(k <= 1 ? n * k : mix(n, 255, k - 1)));
    return `rgb(${to.join()})`;
}

function polygon(points, fill, line) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = line;
        ctx.stroke();
    }
}

function oval(x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
}

function stroke(points, colour, width) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colour;
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// The wall and the window
// ---------------------------------------------------------------------------

/** A wall at night, with a pointed arch that glows as the panes are lit. */
function drawWall(glow) {
    const wall = ctx.createLinearGradient(0, 0, 0, BOARD_H);
    wall.addColorStop(0, '#171428');
    wall.addColorStop(1, '#0d0b18');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    const arch = new Path2D('M16 540 V300 Q40 90 310 6 Q580 90 604 300 V540 Z');
    ctx.fillStyle = '#1e1a35';
    ctx.fill(arch);
    ctx.save();
    ctx.clip(arch);
    const light = ctx.createRadialGradient(TOP_X, 210, 20, TOP_X, 250, 340);
    light.addColorStop(0, win.glass[0]);
    light.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.08 + 0.32 * glow;
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);
    ctx.restore();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#4a4468';
    ctx.stroke(arch);
}

function drawBlock(r, c) {
    const pane = panes[r][c];
    const { x, y } = centre(r, c);
    const jewel = win.glass[(r * 2 + c * 3) % win.glass.length];
    const full = pane.lit === win.coats;
    const L = [x - HALF_W, y];
    const R = [x + HALF_W, y];
    const T = [x, y - HALF_H];
    const B = [x, y + HALF_H];
    const down = ([px, py]) => [px, py + BLOCK_H];

    polygon([L, B, down(B), down(L)], full ? shade(jewel, 0.5) : '#262238', LEAD);
    polygon([R, B, down(B), down(R)], full ? shade(jewel, 0.34) : '#1b182a', LEAD);
    polygon([T, R, B, L], full ? jewel : DARK_GLASS, LEAD);
    // Shape says it too, not only colour: one coat of two fills half the pane.
    if (!full && pane.lit) polygon([T, B, L], jewel, LEAD);
    if (full) {
        const k = 0.5;
        const inner = [[x, y - HALF_H * k], [x + HALF_W * k, y], [x, y + HALF_H * k], [x - HALF_W * k, y]];
        polygon(inner, shade(jewel, 1.45), null);
    }
}

// ---------------------------------------------------------------------------
// Figures. Each is drawn standing on (0, 0).
// ---------------------------------------------------------------------------

const shadow = (x, y, size = 1) => oval(x, y, 15 * size, 6.5 * size, 'rgba(0,0,0,0.38)');

/** A white surplice, a red collar, and a mouth open in song. */
function drawChorister() {
    oval(-5, 0, 4.5, 2.6, '#3f2a1d');
    oval(5, 0, 4.5, 2.6, '#3f2a1d');
    polygon([[-5, -23], [5, -23], [13, -2], [-13, -2]], '#b91c1c');
    polygon([[-6, -24], [6, -24], [14, -8], [-14, -8]], '#f8fafc');
    oval(0, -24, 7.5, 3.4, '#dc2626');
    oval(0, -33, 9.5, 9.5, '#f2c9a0');
    ctx.beginPath();
    ctx.arc(0, -35, 9.8, Math.PI, 0);
    ctx.fillStyle = '#5b3a1e';
    ctx.fill();
    oval(-3.4, -32.5, 1.5, 1.8, '#1f2937');
    oval(3.4, -32.5, 1.5, 1.8, '#1f2937');
    oval(0, -27.6, 1.9, 2.3, '#7f1d1d');
}

function drawStone(roll) {
    const g = ctx.createRadialGradient(-5, -19, 2, 0, -14, 15);
    g.addColorStop(0, '#d6d3d1');
    g.addColorStop(1, '#57534e');
    oval(0, -14, 14, 14, g);
    ctx.save();
    ctx.translate(0, -14);
    ctx.rotate(roll);
    stroke([[-8, -4], [-1, 1], [-3, 8]], '#44403c', 1.8);
    stroke([[4, -9], [7, -2]], '#44403c', 1.8);
    ctx.restore();
}

/** A curl of wind with a shy face. */
function drawDraught(now) {
    ctx.save();
    ctx.translate(0, -16 + Math.sin(now / 180) * 2);
    ctx.globalAlpha = 0.92;
    for (const [y, w] of [[-9, 11], [-2, 15], [5, 10], [11, 5]]) {
        const sway = Math.sin(now / 140 + y) * 2.5;
        stroke([[-w + sway, y], [w + sway, y]], '#bae6fd', 6);
    }
    oval(-4, -5, 1.7, 2.2, '#0c4a6e');
    oval(4, -5, 1.7, 2.2, '#0c4a6e');
    ctx.restore();
}

function drawCat(now) {
    const fur = '#d97706';
    const tail = Math.sin(now / 200) * 4;
    stroke([[10, -5], [17, -10], [15 + tail, -21]], fur, 4.5);
    oval(0, -9, 12, 9, fur);
    oval(0, -5, 6, 5, '#fef3c7');
    polygon([[-10, -21], [-9, -34], [-2, -26]], fur);
    polygon([[10, -21], [9, -34], [2, -26]], fur);
    oval(0, -21, 10, 8.5, fur);
    oval(-4, -22, 2.2, 2.6, '#ecfccb');
    oval(4, -22, 2.2, 2.6, '#ecfccb');
    oval(-4, -22, 0.9, 2.2, '#1c1917');
    oval(4, -22, 0.9, 2.2, '#1c1917');
    oval(0, -18, 1.6, 1.1, '#9f1239');
    for (const side of [-1, 1]) stroke([[side * 5, -17], [side * 13, -18]], '#fef3c7', 0.9);
}

function drawDove(x, y, now, flap = 0.004) {
    ctx.save();
    ctx.translate(x, y);
    const wing = Math.sin(now * flap) * 6;
    polygon([[-12, 2], [-23, -2], [-22, 7]], '#e2e8f0');
    oval(0, 2, 14, 7.5, '#ffffff');
    oval(12, -5, 5.5, 5.5, '#ffffff');
    polygon([[17, -6], [22, -4], [17, -3]], '#f59e0b');
    oval(13.5, -6, 1.1, 1.1, '#1e293b');
    polygon([[-6, 0], [5, 0], [-6, -14 - wing]], '#cbd5e1');
    ctx.restore();
}

const FIGURES = {
    stone: (m, now) => drawStone((m.air > 0 ? now / 90 : 0) + m.r + m.c),
    draught: (m, now) => drawDraught(now),
    cat: (m, now) => drawCat(now),
};

function placeFigure(x, y, draw) {
    ctx.save();
    ctx.translate(x, y);
    draw();
    ctx.restore();
}

/** Where something is along its hop: on the ground at (x, y), and `lift` above it. */
function along(thing, height) {
    const t = thing.total ? clamp(1 - thing.air / thing.total, 0, 1) : 1;
    const a = centre(thing.from.r, thing.from.c);
    const b = centre(thing.r, thing.c);
    return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), lift: Math.sin(t * Math.PI) * height, t };
}

function drawMover(m, now) {
    const figure = () => FIGURES[m.kind](m, now);
    if (m.dropping) {
        const { x, y } = centre(m.r, m.c);
        const t = 1 - m.air / m.total;
        shadow(x, y, 0.4 + 0.6 * t);
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = m.kind === 'draught' ? '#e0f2fe' : '#fef08a';
        ctx.beginPath();
        ctx.ellipse(x, y, 24, 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        placeFigure(x, y - DROP_FROM * (1 - t * t), figure);
        return;
    }
    const { x, y, lift, t } = along(m, m.air > 0 ? 24 : 0);
    ctx.save();
    if (m.gone) ctx.globalAlpha = 1 - t; // over the edge
    else shadow(x, y);
    placeFigure(x, y - lift, figure);
    ctx.restore();
}

function drawHopper(now) {
    if (hopper.mode === 'ride') {
        const from = centre(hopper.r, hopper.c);
        const t = 1 - hopper.air / hopper.total;
        const ease = t * t * (3 - 2 * t);
        const to = centre(0, 0);
        const x = mix(from.x, to.x, ease);
        const y = mix(from.y, to.y, ease) - Math.sin(t * Math.PI) * 26;
        placeFigure(x, y, drawChorister);
        drawDove(x, Math.max(16, y - 52), now, 0.03);
        return;
    }
    if (hopper.mode === 'fall') {
        const { x, y, t } = along(hopper, 0);
        ctx.save();
        ctx.globalAlpha = clamp(1.6 - 1.6 * t, 0, 1);
        placeFigure(x, y + 260 * t * t - Math.sin(Math.min(1, t * 2) * Math.PI) * 24, drawChorister);
        ctx.restore();
        return;
    }
    if (hopper.mode === 'bump') { // where he was met: halfway, if that was in the air
        const a = centre(hopper.from.r, hopper.from.c);
        const b = centre(hopper.r, hopper.c);
        const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        placeFigure(x, y, drawChorister);
        drawSpeech(x, y);
        return;
    }
    const { x, y, lift } = along(hopper, hopper.mode === 'hop' ? 24 : 0);
    shadow(x, y);
    ctx.save();
    if (state === 'playing' && grace > 0) ctx.globalAlpha = 0.62 + 0.38 * Math.sin(now / 90);
    placeFigure(x, y - lift, drawChorister);
    ctx.restore();
}

function drawSpeech(x, y) {
    const top = Math.max(4, y - 82);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(x - 26, top, 52, 26, 10);
    ctx.fill();
    polygon([[x - 5, top + 25], [x + 6, top + 25], [x, top + 33]], '#ffffff');
    label('Oh!', x, top + 14, 16, '#7f1d1d');
}

function label(text, x, y, size, fill, outline) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (outline) {
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = outline;
        ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
}

// ---------------------------------------------------------------------------

function draw(now) {
    ctx.setTransform(canvas.width / BOARD_W, 0, 0, canvas.height / BOARD_H, 0, 0);
    drawWall(litCount() / paneCount());
    panes.forEach((row, r) => row.forEach((pane, c) => { if (pane) drawBlock(r, c); }));
    for (const [r, c] of doves) {
        const { x, y } = centre(r, c);
        drawDove(x, y - 4 + Math.sin(now / 400 + r + c) * 3, now);
    }
    // Lower rows are nearer, so whoever stands there is drawn last.
    const figures = movers.map((m) => ({ row: m.r, draw: () => drawMover(m, now) }));
    figures.push({ row: hopper.r + 0.5, draw: () => drawHopper(now) });
    for (const f of figures.sort((a, b) => a.row - b.row)) f.draw();
    for (const e of effects) {
        ctx.globalAlpha = clamp(2 - 2 * e.age, 0, 1);
        label(e.text, e.x, Math.max(12, e.y - 48 - 30 * e.age), 17, '#fff7d6', '#1b1330');
        ctx.globalAlpha = 1;
    }
}
