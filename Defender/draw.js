// Bringing in the Sheaves: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const TAU = Math.PI * 2;

const STRAW = '#f0c24e';
const STRAW_DARK = '#9a6a1c';
const MOTE_COLORS = { straw: '#f3cd63', feather: '#ffffff', dust: '#e6d2ae' };
const WIND_COLORS = ['#fff3d6', '#b98d55'];  // light band, dark band
const STORM_COLORS = ['#8f9bc0', '#272c4a'];

function oval(x, y, rx, ry, color, turn = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
    ctx.fill();
}

/** A filled shape through these points. */
function shape(color, ...points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
}

function line(color, width, ...points) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// The land
// ---------------------------------------------------------------------------

const HILL_TURN = 800; // both rows of hills repeat at this, so they join where the land does

/**
 * The top of the hills at a place in the view. `far` is how fast they go by, against
 * the ground: it must be a quarter or a half, or they would jump at the seam.
 */
function hillAt(far, sx, cam = camX) {
    const at = ((sx + cam * far) / HILL_TURN) * TAU;
    const { seed } = field();
    const base = far < 0.4 ? 262 : 306;
    const tall = far < 0.4 ? 30 : 18;
    return base - tall * (Math.sin(at + seed) + 0.5 * Math.sin(at * 2 + seed * 1.7) + 0.3 * Math.sin(at * 5 + seed * 0.3));
}

function drawHills(far, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let sx = 0; sx < viewW + 8; sx += 8) ctx.lineTo(sx, hillAt(far, sx));
    ctx.lineTo(viewW + 8, VIEW_H);
    ctx.fill();
}

function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, field().sky[0]);
    sky.addColorStop(1, field().sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, VIEW_H);
    oval(viewW * 0.78, 84, 46, 46, 'rgba(255, 244, 205, 0.25)');
    oval(viewW * 0.78, 84, 24, 24, 'rgba(255, 248, 220, 0.9)');
}

/** An olive tree: a landmark to find the way by. */
function drawTree(x, size) {
    line('#6b4a2c', 6 * size, [x, GROUND_Y + 2], [x - 2 * size, GROUND_Y - 24 * size]);
    for (const [dx, dy, r] of [[-14, -30, 13], [12, -31, 14], [0, -42, 16]]) oval(x + dx * size, GROUND_Y + dy * size, r * size, r * 0.8 * size, '#5b7347');
    for (const [dx, dy, r] of [[-15, -34, 7], [8, -37, 8], [-3, -48, 8]]) oval(x + dx * size, GROUND_Y + dy * size, r * size, r * 0.7 * size, '#7f9763');
}

const TREES = [[130, 1], [520, 0.8], [585, 1.1], [1190, 0.9], [1710, 1], [2080, 1.2], [2140, 0.8], [2690, 1]];

function drawLand() {
    const [far, mid, stubble] = field().land;
    drawHills(0.25, far);
    drawHills(0.5, mid);
    for (const [x, size] of TREES) {
        const sx = screenX(x + field().seed % 90);
        if (sx > -40 && sx < viewW + 40) drawTree(sx, size);
    }
    ctx.fillStyle = stripped ? '#8d7350' : stubble;
    ctx.fillRect(0, GROUND_Y - 6, viewW, VIEW_H - GROUND_Y + 6);
    ctx.fillStyle = 'rgba(70, 40, 10, 0.16)';
    for (const y of [376, 388]) ctx.fillRect(0, y, viewW, 3);
    // Stubble: 200 stalks round the land, so it joins at the seam.
    ctx.strokeStyle = stripped ? '#6b563b' : 'rgba(110, 70, 15, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 16 - (camX % 16) - 16; x < viewW + 16; x += 16) {
        ctx.moveTo(x, GROUND_Y - 4);
        ctx.lineTo(x + 2, GROUND_Y - 12);
        ctx.moveTo(x + 7, GROUND_Y + 10);
        ctx.lineTo(x + 9, GROUND_Y + 3);
    }
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// What moves
// ---------------------------------------------------------------------------

function drawSheaf(x, y) {
    shape(STRAW_DARK, [x - 10, y + 3], [x - 4, y - 9], [x - 10, y - 22], [x + 10, y - 22], [x + 4, y - 9], [x + 10, y + 3]);
    shape(STRAW, [x - 8, y + 2], [x - 3, y - 9], [x - 8, y - 21], [x + 8, y - 21], [x + 3, y - 9], [x + 8, y + 2]);
    for (const dx of [-7, -3, 1, 5]) oval(x + dx + 1, y - 23, 2, 4.5, dx % 2 ? STRAW : '#ffdf85', dx * 0.05);
    line(STRAW_DARK, 1, [x - 1, y - 7], [x - 3, y + 2]);
    line(STRAW_DARK, 1, [x + 1, y - 7], [x + 3, y + 2]);
    line('#8c3b22', 3, [x - 5, y - 9], [x + 5, y - 9]);
}

/** A funnel of turning air. `fade` is 1 when it is whole. */
function drawWind(x, y, { storm, turn }, fade = 1) {
    const [light, dark] = storm ? STORM_COLORS : WIND_COLORS;
    const spin = clock * (storm ? 9 : 6) + turn;
    ctx.globalAlpha = fade;
    for (let i = 0; i < 7; i++) {
        const up = i / 6;
        const wide = (3 + up * 15) * (2 - fade);
        const sway = Math.sin(spin + up * 3) * (1 + up * 3);
        oval(x + sway, y + 16 - up * 32, wide, 3.6, i % 2 ? light : dark);
    }
    if (storm) { // a dark cloud on top, so it can be told apart without its colour
        for (const [dx, r] of [[-11, 8], [10, 9], [0, 11]]) oval(x + dx, y - 19, r, r * 0.75, '#3a4066');
        line('#ffe36e', 2.5, [x + 1, y - 14], [x - 3, y - 5], [x + 3, y - 4], [x - 2, y + 7]);
    }
    ctx.globalAlpha = 1;
}

function drawCrane(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(crane.dir, 1);
    const beat = Math.sin(clock * (crane.rest > 0 ? 26 : 9));
    const tip = -20 * beat;
    ctx.lineCap = 'round';
    line('#3b3b3b', 2, [-10, 2], [-27, 5]); // the legs trail behind
    shape('#9fa6ad', [-4, -2], [7, -2], [-3, tip * 0.8 - 2], [-14, tip * 0.9]); // the far wing
    oval(-1, 0, 13, 5.5, '#f4f5f2');
    shape('#4b5158', [-10, -3], [-19, -1], [-10, 4]);
    line('#f4f5f2', 4, [9, -1], [17, -6], [23, -6]);
    line('#33383d', 2, [14, -3], [19, -5]);
    oval(24, -6, 3.6, 3, '#f4f5f2');
    oval(24, -8.3, 2.4, 1.4, '#c8322b');
    shape('#b9a05a', [27, -7], [34, -5], [27, -4.5]);
    oval(25, -6.4, 0.8, 0.8, '#111');
    shape('#ffffff', [-7, -1], [8, -1], [0, tip], [-10, tip * 1.05]); // and the near one
    shape('#33383d', [0, tip], [-10, tip * 1.05], [-8, tip * 0.72], [1.5, tip * 0.72]);
    ctx.restore();
}

function drawGust(x, { dir, life }) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, life * 4);
    for (const [back, r, width] of [[0, 9, 3.5], [8, 7, 2.5], [15, 5, 1.5]]) {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(x - dir * (back + r), 0, r, dir > 0 ? -1 : Math.PI - 1, dir > 0 ? 1 : Math.PI + 1);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

/** Calls `paint(sx, thing)` for each thing that can be seen. */
function eachSeen(list, paint) {
    for (const thing of list) {
        const sx = screenX(thing.x);
        if (sx > -50 && sx < viewW + 50) paint(sx, thing);
    }
}

function drawCalm() {
    const since = clock - calmAt;
    if (calmAt < 0 || since > 0.7) return;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 - since})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(screenX(crane.x), crane.y, 30 + since * viewW, 0, TAU);
    ctx.stroke();
}

function words(text, x, y, size) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(40, 22, 6, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(text, x, y);
}

// ---------------------------------------------------------------------------
// The map
// ---------------------------------------------------------------------------

const mapX = (x) => viewW / 2 + worldDx(camX + viewW / 2, x) * (viewW / WORLD_W);
const mapY = (y) => 8 + (clamp(y, 0, VIEW_H) / VIEW_H) * (MAP_H - 14);

function drawMap() {
    ctx.fillStyle = '#2b1d10';
    ctx.fillRect(0, 0, viewW, MAP_H);
    const wide = viewW * (viewW / WORLD_W);
    ctx.fillStyle = 'rgba(255, 235, 190, 0.14)';
    ctx.fillRect((viewW - wide) / 2, 2, wide, MAP_H - 4);
    ctx.strokeStyle = '#d9b36a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect((viewW - wide) / 2, 2, wide, MAP_H - 4);
    ctx.fillStyle = stripped ? '#6b563b' : '#8a6a2e';
    ctx.fillRect(0, mapY(GROUND_Y) + 2, viewW, 3);

    for (const w of winds) {
        const [x, y] = [mapX(w.x), mapY(w.y)];
        if (w.storm) { // a cross, where a whirlwind is a wedge
            line('#ff8f80', 2.5, [x - 4, y - 4], [x + 4, y + 4]);
            line('#ff8f80', 2.5, [x - 4, y + 4], [x + 4, y - 4]);
        } else {
            shape('#e9ecf2', [x - 5, y - 5], [x + 5, y - 5], [x, y + 4]);
        }
    }
    for (const s of sheaves) {
        if (s.state === 'lost') continue;
        const inAir = s.state === 'lifted' || s.state === 'falling';
        if (inAir && Math.floor(clock * 6) % 2) continue; // it blinks: it needs help
        ctx.fillStyle = '#ffcf4d';
        ctx.fillRect(mapX(s.x) - 2, mapY(s.y) - (inAir ? 2 : 6), 4, 7);
    }
    const [x, y] = [mapX(crane.x), mapY(crane.y)];
    shape('#7dffb0', [x + crane.dir * 8, y], [x - crane.dir * 5, y - 5], [x - crane.dir * 5, y + 5]);
}

function draw() {
    const scale = canvas.width / viewW;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawMap();
    ctx.save();
    ctx.translate(0, MAP_H);
    ctx.beginPath();
    ctx.rect(0, 0, viewW, VIEW_H);
    ctx.clip();

    drawSky();
    drawLand();
    eachSeen(leaving, (sx, w) => drawWind(sx, w.y, w, w.life / 0.6));
    eachSeen(winds, (sx, w) => drawWind(sx, w.y, w));
    eachSeen(sheaves.filter((s) => s.state !== 'lost'), (sx, s) => drawSheaf(sx, s.y));
    eachSeen(gusts, (sx, g) => {
        ctx.save();
        ctx.translate(0, g.y);
        drawGust(sx, g);
        ctx.restore();
    });
    eachSeen(hail, (sx, h) => {
        oval(sx, h.y, 6, 6, '#2e4a78');
        oval(sx, h.y, 4.5, 4.5, '#f2fbff');
    });
    eachSeen(motes, (sx, m) => {
        ctx.globalAlpha = Math.min(1, m.life * 2);
        oval(sx, m.y, 4, 1.6, MOTE_COLORS[m.kind], m.life * 9);
        ctx.globalAlpha = 1;
    });
    // A new crane blinks while it is safe.
    if (state !== 'idle' && !(crane.safe > 0 && Math.floor(crane.safe * 8) % 2)) drawCrane(screenX(crane.x), crane.y);
    drawCalm();
    eachSeen(notes, (sx, n) => words(n.text, sx, n.y, 16));
    if (state !== 'idle') words(`Winds left: ${winds.length + toCome}`, 62, VIEW_H - 12, 14);
    if (stripped) words('The field is bare: every wind is a storm!', viewW / 2, 34, 17);
    ctx.restore();
}
