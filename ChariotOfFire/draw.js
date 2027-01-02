// Chariot of Fire: the picture. Reads the state in game.js and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const W = 480; // the board's own units, whatever size it is shown at
const H = 640;

const ORIGIN_X = 40;   // where the near left corner of the city is
const NEAR_Y = 560;
const SKEW_X = 0.4;    // right, for each unit of depth
const DEPTH_Y = 0.62;  // up, for each unit of depth
const ALT_Y = 1.5;     // up, for each unit of height
const STREET_Z0 = -130; // the street begins behind the chariot, below the picture
const HORIZON = NEAR_Y - VIEW_DEPTH * DEPTH_Y;

const FLAME = ['#dc4a1c', '#f9922f', '#ffe08a']; // from the outside in
const GOLD = '#ffcf5c';
const INK = 'rgba(25, 14, 30, 0.55)';

function proj(x, alt, z) {
    return {
        sx: ORIGIN_X + x + z * SKEW_X,
        sy: NEAR_Y - z * DEPTH_Y - alt * ALT_Y,
    };
}

// --- shapes ------------------------------------------------------------------

/** A closed shape through these points ({ sx, sy }), filled, outlined or both. */
function shape(points, fill, stroke, width = 1) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(p.sx, p.sy);
    ctx.closePath();
    paint(fill, stroke, width);
}

function paint(fill, stroke, width = 1) {
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
    }
}

function ellipse(x, y, rx, ry, fill, stroke, width) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    paint(fill, stroke, width);
}

function line(a, b, colour, width) {
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    paint(null, colour, width);
}

/** A block standing in the city: top, front and right side in three shades. */
function box(x, z, half, low, high, depth, [top, front, side]) {
    const [near, far] = [z - depth, z + depth];
    shape([proj(x - half, high, far), proj(x + half, high, far), proj(x + half, high, near), proj(x - half, high, near)], top, INK);
    shape([proj(x - half, high, near), proj(x + half, high, near), proj(x + half, low, near), proj(x - half, low, near)], front, INK);
    shape([proj(x + half, high, near), proj(x + half, high, far), proj(x + half, low, far), proj(x + half, low, near)], side, INK);
}

function shadow(x, z, r) {
    const p = proj(x, 0, z);
    ellipse(p.sx, p.sy, r, r * 0.45, 'rgba(20, 10, 25, 0.4)');
}

/** The line from a thing in the air down to its shadow: how high it is. */
function tether(x, alt, z, colour) {
    ctx.setLineDash([3, 4]);
    line(proj(x, 0, z), proj(x, alt, z), colour, 1.5);
    ctx.setLineDash([]);
}

/** A tongue of fire standing on (x, y); `beat` makes it flicker. */
function tongue(x, y, width, height, beat = 0) {
    FLAME.forEach((colour, i) => {
        const k = 1 - i * 0.3;
        const tall = height * k * (1 + 0.14 * Math.sin(beat + i * 2));
        const lean = 2 * Math.sin(beat * 0.7 + i);
        ctx.beginPath();
        ctx.moveTo(x, y - tall);
        ctx.quadraticCurveTo(x + (width * k) / 2 + lean, y - tall * 0.35, x + width * k * 0.3, y);
        ctx.lineTo(x - width * k * 0.3, y);
        ctx.quadraticCurveTo(x - (width * k) / 2 + lean, y - tall * 0.35, x, y - tall);
        paint(colour);
    });
}

// --- the land ----------------------------------------------------------------

/** The same numbers every time, from 0 to 1. */
function makeRandom(seed) {
    let s = seed;
    return () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
    };
}

const STARS = (() => {
    const random = makeRandom(617);
    return Array.from({ length: 60 }, () => ({ x: random() * W, y: random() * HORIZON, r: 0.5 + random(), a: 0.3 + random() * 0.6 }));
})();

// The houses either side of the street. They stand far enough off it that the chariot
// can never reach them and they can never hide it. They repeat every HOUSES_Z units.
const HOUSES_Z = 720;
const HOUSES = (() => {
    const random = makeRandom(211);
    const out = [];
    for (let z = 0; z < HOUSES_Z; z += 60) {
        for (const x of [-60, -130, 268, 338, 408]) {
            if (random() < 0.3) continue;
            out.push({ x: x + random() * 16 - 8, z: z + random() * 14, half: 19 + random() * 8, high: 10 + random() * 16 });
        }
    }
    return out.sort((a, b) => b.z - a.z);
})();

function drawLand() {
    const { sky, land, street, stars } = city();
    const air = ctx.createLinearGradient(0, 0, 0, HORIZON);
    air.addColorStop(0, sky[0]);
    air.addColorStop(1, sky[1]);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, W, HORIZON + 1);
    if (stars) {
        for (const s of STARS) {
            ctx.globalAlpha = s.a;
            ellipse(s.x, s.y, s.r, s.r, '#fff');
        }
        ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.moveTo(0, HORIZON);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, HORIZON - 24 - 13 * Math.sin(x / 47 + level) - 7 * Math.sin(x / 19 + level * 2));
    ctx.lineTo(W, HORIZON);
    paint(land[0]);
    ctx.fillStyle = land[1];
    ctx.fillRect(0, HORIZON, W, H - HORIZON);

    const [nearLeft, nearRight] = [proj(0, 0, STREET_Z0), proj(CITY_W, 0, STREET_Z0)];
    const [farLeft, farRight] = [proj(0, 0, VIEW_DEPTH), proj(CITY_W, 0, VIEW_DEPTH)];
    const stone = ctx.createLinearGradient(0, HORIZON, 0, H);
    stone.addColorStop(0, street[0]);
    stone.addColorStop(1, street[1]);
    shape([nearLeft, nearRight, farRight, farLeft], stone);

    // Paving, moving with the city.
    ctx.globalAlpha = 0.22;
    for (let x = 25; x < CITY_W; x += 25) line(proj(x, 0, STREET_Z0), proj(x, 0, VIEW_DEPTH), '#2a1a20', 1);
    for (let z = STREET_Z0 + 40 - (distance % 40); z <= VIEW_DEPTH; z += 40) line(proj(0, 0, z), proj(CITY_W, 0, z), '#2a1a20', 1);
    ctx.globalAlpha = 1;
    line(nearLeft, farLeft, 'rgba(255, 240, 210, 0.6)', 3);
    line(nearRight, farRight, 'rgba(255, 240, 210, 0.6)', 3);
}

function drawHouses() {
    const { house } = city();
    const start = Math.floor((distance + STREET_Z0) / HOUSES_Z) * HOUSES_Z - distance;
    for (let base = start + HOUSES_Z; base >= start; base -= HOUSES_Z) {
        for (const h of HOUSES) {
            const z = base + h.z;
            if (z > VIEW_DEPTH - 20 || z < STREET_Z0) continue;
            box(h.x, z, h.half, 0, h.high, 16, house);
            const door = proj(h.x - h.half * 0.3, 0, z - 16);
            ctx.fillStyle = INK;
            ctx.fillRect(door.sx - 4, door.sy - 13, 8, 13);
        }
    }
}

/** Mist over the far end, so that things come out of it instead of appearing. */
function drawMist() {
    const colour = city().sky[1];
    const mist = ctx.createLinearGradient(0, HORIZON - 50, 0, HORIZON + 70);
    mist.addColorStop(0, `${colour}00`);
    mist.addColorStop(0.4, `${colour}d0`);
    mist.addColorStop(1, `${colour}00`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, HORIZON - 50, W, 120);
}

// --- what stands in the city ---------------------------------------------------

function drawJar(o) {
    shadow(o.x, o.z, 16);
    const { sx, sy } = proj(o.x, 0, o.z);
    const clay = ctx.createLinearGradient(sx - 14, 0, sx + 14, 0);
    clay.addColorStop(0, '#f3a55c');
    clay.addColorStop(0.45, '#d9753a');
    clay.addColorStop(1, '#8f4322');
    for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx + side * 8, sy - 33, 6, 7, 0, 0, Math.PI * 2);
        paint(null, '#8f4322', 3);
    }
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy);
    ctx.bezierCurveTo(sx - 20, sy - 12, sx - 16, sy - 30, sx - 6, sy - 33);
    ctx.lineTo(sx - 7, sy - 42);
    ctx.lineTo(sx + 7, sy - 42);
    ctx.lineTo(sx + 6, sy - 33);
    ctx.bezierCurveTo(sx + 16, sy - 30, sx + 20, sy - 12, sx + 6, sy);
    ctx.closePath();
    paint(clay, INK);
    ellipse(sx, sy - 42, 8, 3, GOLD, '#8f4322', 1.5);
    ellipse(sx, sy - 18, 3.5, 5, GOLD); // a drop of oil, for the mark on the jar
}

function drawAltar(o) {
    shadow(o.x, o.z, 17);
    box(o.x, o.z, o.half, 0, 18, 10, ['#e9dcc0', '#b7a17c', '#84704f']);
    for (const [dx, dz] of [[-10, 8], [10, 8], [-10, -8], [10, -8]]) box(o.x + dx, o.z + dz, 2.5, 18, 23, 2, ['#f4ead2', '#cbb78f', '#8f7b58']);
    // It flares up just before it throws.
    const soon = o.z < FIRE_FAR && o.z > FIRE_NEAR ? clamp(1 - o.cool / 0.5, 0, 1) : 0;
    const p = proj(o.x, 18, o.z);
    tongue(p.sx, p.sy, 16 + 10 * soon, 16 + 18 * soon, distance / 9);
}

/** A bronze chariot and its horse, coming on. */
function drawRider(o) {
    shadow(o.x, o.z, 15);
    tether(o.x, o.alt, o.z, 'rgba(30, 20, 40, 0.5)');
    const { sx, sy } = proj(o.x, o.alt, o.z);
    const trot = Math.sin(distance / 7) * 2;
    for (const side of [-1, 1]) {
        ellipse(sx + side * 14, sy + 3, 4, 10, '#5b3a22', '#2c1a10', 2);
        ellipse(sx + side * 14, sy + 3, 1.3, 3, '#d8a45a');
    }
    shape([{ sx: sx - 12, sy: sy - 12 }, { sx: sx + 12, sy: sy - 12 }, { sx: sx + 9, sy: sy + 7 }, { sx: sx - 9, sy: sy + 7 }], '#7b8794', INK);
    ellipse(sx, sy - 3, 4, 4, '#c9d2da', '#4b5560');
    ellipse(sx - 5, sy + 9, 6, 8, '#4a2f20', '#22130b'); // the horse, nearer to us
    ellipse(sx - 8, sy + 15 + trot * 0.4, 3.5, 6, '#5c3b28', '#22130b');
    for (const dx of [-8, -2]) line({ sx: sx + dx, sy: sy + 14 }, { sx: sx + dx, sy: sy + 22 + (dx < -5 ? trot : -trot) }, '#22130b', 2);
}

function drawWall(o) {
    const at = (x, alt) => proj(x, alt, o.z);
    const top = at(0, MAX_ALT).sy;
    const { sx: lx, sy: ground } = at(0, 0);
    const rx = at(CITY_W, 0).sx;
    const gate = { x0: at(o.openX[0], 0).sx, x1: at(o.openX[1], 0).sx, y0: at(0, o.openAlt[1]).sy, y1: at(0, o.openAlt[0]).sy };

    // Everything but the gate: two outlines, filled where they do not overlap.
    const whole = new Path2D();
    whole.rect(lx, top, rx - lx, ground - top);
    whole.rect(gate.x0, gate.y0, gate.x1 - gate.x0, gate.y1 - gate.y0);
    const stone = ctx.createLinearGradient(0, top, 0, ground);
    stone.addColorStop(0, '#d8b887');
    stone.addColorStop(1, '#94724a');
    ctx.fillStyle = stone;
    ctx.fill(whole, 'evenodd');

    ctx.save();
    ctx.clip(whole, 'evenodd');
    ctx.globalAlpha = 0.35;
    for (let row = 0, y = ground; y > top; row++, y -= 13) {
        line({ sx: lx, sy: y }, { sx: rx, sy: y }, '#4d3520', 1);
        for (let x = lx + (row % 2) * 12; x < rx; x += 24) line({ sx: x, sy: y }, { sx: x, sy: y - 13 }, '#4d3520', 1);
    }
    ctx.restore();

    ctx.fillStyle = '#d8b887';
    for (let x = lx; x < rx - 5; x += 20) ctx.fillRect(x, top - 8, 12, 9);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.strokeRect(gate.x0, gate.y0, gate.x1 - gate.x0, gate.y1 - gate.y0);
}

function drawIdol(o) {
    const gold = ['#ffe9a3', '#d9a32b', '#96691a'];
    shadow(o.x, o.z, 52);
    box(o.x, o.z, 45, 0, 14, 18, ['#cfc3ae', '#9c8f7a', '#6d6252']);
    box(o.x, o.z, 31, 14, 50, 13, gold);
    for (const side of [-1, 1]) box(o.x + side * 37, o.z, 7, 20, 52, 8, gold);
    box(o.x, o.z, 12, 50, 70, 9, gold);
    const face = proj(o.x, 60, o.z - 9);
    for (const side of [-1, 1]) line({ sx: face.sx + side * 7, sy: face.sy }, { sx: face.sx + side * 3, sy: face.sy }, '#5b3c0c', 2);
    line({ sx: face.sx - 4, sy: face.sy + 8 }, { sx: face.sx + 4, sy: face.sy + 8 }, '#5b3c0c', 2);

    // A crack more for every hit it has taken.
    const crack = proj(o.x, 32, o.z - 13);
    for (let i = 0; i < IDOL_HITS - o.hp; i++) {
        const [x, y] = [crack.sx - 24 + i * 11, crack.sy - 18 + (i % 2) * 14];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 6, y + 8);
        ctx.lineTo(x + 1, y + 14);
        ctx.lineTo(x + 8, y + 24);
        paint(null, '#4a2f08', 2);
    }
    const bar = proj(o.x, 82, o.z);
    ctx.fillStyle = 'rgba(25, 14, 30, 0.7)';
    ctx.fillRect(bar.sx - 31, bar.sy - 4, 62, 7);
    ctx.fillStyle = '#ef6a4c';
    ctx.fillRect(bar.sx - 30, bar.sy - 3, (60 * o.hp) / IDOL_HITS, 5);
}

const DRAWERS = { jar: drawJar, altar: drawAltar, rider: drawRider, wall: drawWall, idol: drawIdol };

// --- fire and the chariot ------------------------------------------------------

/** A horse of fire, seen from behind, with its feet at (x, y). */
function drawHorse(x, y, stride) {
    for (const dx of [-3, 3]) line({ sx: x + dx, sy: y - 7 }, { sx: x + dx - 1, sy: y + dx * stride }, '#e8622a', 2);
    ellipse(x, y - 9, 5, 7, '#f9922f', '#b5390f');
    ellipse(x + 3, y - 18, 3, 5, '#ffc45e', '#b5390f');
    tongue(x + 1, y - 12, 7, 11, distance / 8 + x);
}

function drawChariot() {
    if (invuln > 0 && Math.floor(invuln * 10) % 2) return;
    shadow(chariot.x, 0, 15);
    tether(chariot.x, chariot.alt, 0, 'rgba(255, 240, 200, 0.75)');
    const { sx, sy } = proj(chariot.x, chariot.alt, 0);
    const stride = Math.sin(distance / 8) * 0.8;
    drawHorse(sx + 6, sy - 8, stride);
    drawHorse(sx + 16, sy - 7, -stride);
    for (const side of [-1, 1]) {
        ellipse(sx + side * 12, sy + 4, 4, 9, '#ffb347', '#a3330c', 2);
        ellipse(sx + side * 12, sy + 4, 1.3, 3, '#a3330c');
    }
    ctx.beginPath();
    ctx.moveTo(sx - 11, sy - 8);
    ctx.quadraticCurveTo(sx, sy - 13, sx + 11, sy - 8);
    ctx.lineTo(sx + 9, sy + 8);
    ctx.lineTo(sx - 9, sy + 8);
    ctx.closePath();
    paint('#ffcf5c', '#a3330c', 1.5);
    ellipse(sx, sy, 4, 4, '#fff3c4', '#dc4a1c', 1.5);
    for (const side of [-1, 1]) tongue(sx + side * 12, sy - 4, 8, 13, distance / 7 + side);
}

function drawFire() {
    for (const f of flames) {
        const [back, tip] = [proj(f.x, f.alt, f.z - 8), proj(f.x, f.alt, f.z + 12)];
        ctx.lineCap = 'round';
        line(back, tip, FLAME[0], 7);
        line(back, tip, FLAME[2], 3);
        ctx.lineCap = 'butt';
    }
    for (const e of embers) {
        const p = proj(e.x, e.alt, e.z);
        shadow(e.x, e.z, 5);
        ellipse(p.sx, p.sy, 8, 8, 'rgba(160, 20, 50, 0.45)');
        ellipse(p.sx, p.sy, 5, 5, '#e0274f', '#fff', 1.5);
    }
    for (const b of booms) {
        const k = b.t / BOOM_TIME;
        const p = proj(b.x, b.alt, b.z);
        ctx.globalAlpha = 1 - k;
        ellipse(p.sx, p.sy, 4 + k * 16, 4 + k * 16, 'rgba(255, 176, 70, 0.7)');
        ellipse(p.sx, p.sy, 6 + k * 26, 6 + k * 26, null, GOLD, 3);
        ctx.globalAlpha = 1;
    }
}

// --- gauges ----------------------------------------------------------------------

const SCALE_X = W - 22;
const SCALE_TOP = 90;
const SCALE_H = 300;
const OIL_X = 12;
const OIL_TOP = H - 112;
const OIL_H = 98;

/** Where a height is on the scale at the right. */
const scaleY = (alt) => SCALE_TOP + (1 - alt / MAX_ALT) * SCALE_H;

/** Lettering that stays readable however small the board is shown. */
function lettering(size) {
    const shown = canvas.clientWidth / W || 1;
    ctx.font = `600 ${Math.max(size, 11 / shown)}px "Segoe UI", system-ui, sans-serif`;
}

function label(text, x, y, align, colour = '#fff') {
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(25, 14, 30, 0.8)';
    ctx.lineWidth = 4;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

function drawGauges() {
    ctx.fillStyle = 'rgba(25, 14, 30, 0.6)';
    ctx.fillRect(SCALE_X, SCALE_TOP, 12, SCALE_H);
    ctx.fillRect(OIL_X, OIL_TOP, 14, OIL_H);

    const gate = state !== 'idle' && nextGate();
    if (gate) {
        ctx.fillStyle = GOLD;
        ctx.fillRect(SCALE_X + 1, scaleY(gate.openAlt[1]), 10, scaleY(gate.openAlt[0]) - scaleY(gate.openAlt[1]));
    }
    for (let alt = 0; alt <= MAX_ALT; alt += 15) line({ sx: SCALE_X, sy: scaleY(alt) }, { sx: SCALE_X + 12, sy: scaleY(alt) }, 'rgba(255, 255, 255, 0.45)', 1);
    const y = scaleY(chariot.alt);
    shape([{ sx: SCALE_X + 3, sy: y }, { sx: SCALE_X - 9, sy: y - 7 }, { sx: SCALE_X - 9, sy: y + 7 }], '#fff', '#3a1620', 1.5);

    const full = oil / OIL_MAX;
    ctx.fillStyle = oil < OIL_LOW ? '#ef4f3c' : GOLD;
    ctx.fillRect(OIL_X + 2, OIL_TOP + 2 + (OIL_H - 4) * (1 - full), 10, (OIL_H - 4) * full);

    lettering(13);
    label('Height', W - 6, SCALE_TOP - 9, 'right');
    label('Oil', 8, OIL_TOP - 8, 'left');
}

function drawNote() {
    if (!note || state !== 'playing') return;
    lettering(20);
    ctx.globalAlpha = Math.min(1, note.t / 0.4);
    label(note.text, W / 2, 200, 'center', GOLD);
    ctx.globalAlpha = 1;
}

function draw() {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawLand();
    drawHouses();

    // From far to near, so that near things are drawn over what is behind them.
    const seen = objects.filter((o) => o.z < VIEW_DEPTH).sort((a, b) => b.z - a.z);
    for (const o of seen.filter((o) => o.z >= 0)) DRAWERS[o.kind](o);
    drawFire();
    drawMist();
    drawChariot();
    for (const o of seen.filter((o) => o.z < 0)) DRAWERS[o.kind](o);
    drawGauges();
    drawNote();
}
