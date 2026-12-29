// Riders in Haste: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const VERGE_STEP = 74;   // one thing on each verge for each this many units
const POP_UNITS = 170;   // how long the points for a letter are shown

const MOUNTS = {
    horse: { coat: '#6b3f24', dark: '#3f2413', long: 0 },
    mule: { coat: '#75685b', dark: '#4a4037', long: 0 },
    camel: { coat: '#c08f52', dark: '#8d6433', long: 5 },
    dromedary: { coat: '#e0c08c', dark: '#ab8650', long: 5 },
};

/** A steady number from 0 to 1 for a place on the verge. */
const speck = (i, salt) => {
    const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

function fill(colour, path) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    path();
    ctx.fill();
}
const box = (colour, x, y, w, h, r = 3) => fill(colour, () => ctx.roundRect(x, y, w, h, r));
const oval = (colour, x, y, rx, ry, turn = 0) => fill(colour, () => ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2));
const shadow = (x, y, rx, ry) => oval('rgba(30, 18, 8, 0.25)', x + 4, y + 5, rx, ry);

// ---------------------------------------------------------------------------
// The verges. Each is drawn about its middle.
// ---------------------------------------------------------------------------

const SCENERY = {
    palm() {
        shadow(0, 0, 17, 17);
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            oval(i % 2 ? '#3f7a35' : '#2f6429', Math.cos(a) * 10, Math.sin(a) * 10, 11, 3.6, a);
        }
        oval('#8a5a2c', 0, 0, 3.5, 3.5);
    },
    bush() {
        shadow(0, 0, 13, 10);
        oval('#40682f', -4, 1, 10, 9);
        oval('#578240', 5, -2, 8, 8);
        oval('#6f9a50', 1, -4, 4, 3);
    },
    cypress() {
        shadow(0, 0, 11, 11);
        oval('#264d2c', 0, 0, 11, 11);
        oval('#37683b', -2, -2, 7, 7);
        oval('#4e8450', -3, -3, 3, 3);
    },
    rock() {
        shadow(0, 0, 14, 10);
        oval('#77695a', 0, 0, 14, 10, 0.3);
        oval('#978775', -3, -3, 8, 5, 0.3);
    },
    house() {
        box('rgba(30, 18, 8, 0.25)', -11, -12, 32, 34, 2);
        box('#caa777', -16, -17, 32, 34, 2);
        box('#e7cda0', -13, -14, 26, 28, 1);
        box('#8a6a44', 3, 3, 8, 9, 1);
    },
    tent() {
        shadow(0, 0, 17, 15);
        box('#5a4334', -17, -14, 34, 28, 4);
        box('#7d6049', -17, -14, 34, 13, 4);
        ctx.fillStyle = '#2f2219';
        ctx.fillRect(-17, -1, 34, 2);
    },
};

function drawGround(spec) {
    ctx.fillStyle = spec.ground;
    ctx.fillRect(0, 0, W, H);
    if (spec.river) {
        ctx.fillStyle = '#3f7f94';
        ctx.fillRect(W - MARGIN + 8, 0, MARGIN - 8, H);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        for (let y = ((dist * 0.6) % 40) - 40; y < H; y += 40) ctx.fillRect(W - 22, y, 12, 2);
    }

    // The track: beaten earth, with a line of pebbles between the lanes.
    ctx.fillStyle = 'rgba(60, 38, 18, 0.35)';
    ctx.fillRect(MARGIN - 4, 0, W - 2 * MARGIN + 8, H);
    ctx.fillStyle = spec.track;
    ctx.fillRect(MARGIN, 0, W - 2 * MARGIN, H);
    ctx.fillStyle = 'rgba(90, 58, 26, 0.09)';
    for (let lane = 0; lane < LANES; lane++) {
        ctx.fillRect(MARGIN + lane * LANE_W + 22, 0, 9, H);
        ctx.fillRect(MARGIN + lane * LANE_W + 49, 0, 9, H);
    }
    ctx.fillStyle = 'rgba(90, 58, 26, 0.4)';
    for (let lane = 1; lane < LANES; lane++) {
        for (let y = (dist % 30) - 30; y < H; y += 30) {
            ctx.beginPath();
            ctx.ellipse(MARGIN + lane * LANE_W, y, 2.4, 3.6, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const first = Math.floor((dist - 60) / VERGE_STEP);
    for (let i = first; i <= first + Math.ceil((H + 120) / VERGE_STEP); i++) {
        for (const side of [0, 1]) {
            if (side && spec.river) continue;
            const kind = spec.scenery[Math.floor(speck(i, side + 1) * spec.scenery.length)];
            ctx.save();
            ctx.translate(side ? W - 17 : 17, H - (i * VERGE_STEP - dist) + speck(i, side + 5) * 24);
            SCENERY[kind]();
            ctx.restore();
        }
    }
}

// ---------------------------------------------------------------------------
// On the road. Each is drawn from the top left of its own box, `w` by `len`.
// ---------------------------------------------------------------------------

/** An animal on four legs seen from above, head to the top, in a box w by len. */
function beast(x, y, w, len, coat, dark, stride) {
    const mid = x + w / 2;
    const swing = Math.sin(stride) * 5;
    for (const [side, way] of [[-1, 1], [1, -1]]) {
        box(dark, mid + side * w * 0.3 - 3, y + len * 0.26 + swing * way, 6, 13);
        box(dark, mid + side * w * 0.3 - 3, y + len * 0.74 - swing * way, 6, 13);
    }
    oval(coat, mid, y + len * 0.6, w * 0.36, len * 0.33);
    oval(coat, mid, y + len * 0.27, w * 0.17, len * 0.17);
    oval(dark, mid, y + len * 0.1, w * 0.15, len * 0.1);
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mid, y + len * 0.9);
    ctx.lineTo(mid + swing * 0.5, y + len + 3);
    ctx.stroke();
}

const THINGS = {
    stones() {
        shadow(25, 24, 24, 20);
        oval('#6f6358', 17, 27, 17, 15, 0.4);
        oval('#8b7e70', 34, 19, 15, 16, -0.3);
        oval('#5d5249', 35, 36, 11, 8);
        oval('#a89a8a', 14, 22, 8, 6, 0.4);
        oval('#b5a796', 32, 13, 7, 5, -0.3);
    },
    cart() {
        shadow(23, 74, 24, 30);
        beast(8, 0, 30, 52, '#8d5b34', '#5a371d', dist / 14);
        ctx.strokeStyle = '#f3e6c8'; // the ox's horns
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(23, -4, 9, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.fillStyle = '#4a2f18';
        ctx.fillRect(21, 40, 4, 20);
        box('#3b2613', 0, 64, 6, 26);
        box('#3b2613', 40, 64, 6, 26);
        box('#7c5128', 5, 54, 36, 48, 3);
        box('#d9b04c', 9, 58, 28, 40, 8);
        ctx.strokeStyle = '#b68a2e';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(12, 64 + i * 9);
            ctx.lineTo(34, 68 + i * 8);
            ctx.stroke();
        }
    },
    flock() {
        for (const [x, y] of [[14, 14], [42, 20], [17, 44], [44, 50]]) {
            const bob = Math.sin(dist / 16 + x) * 1.5;
            shadow(x, y, 11, 13);
            oval('#3a2e26', x, y - 12 + bob, 4.5, 6);
            oval('#f7f1e4', x, y + bob, 11, 12);
            oval('#e3d9c4', x + 3, y + 3 + bob, 6, 6);
        }
    },
    camels() {
        ctx.strokeStyle = '#5b3c1c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(19, 60);
        ctx.lineTo(19, 96);
        ctx.stroke();
        for (const [i, y] of [0, 82].entries()) {
            shadow(19, y + 42, 17, 30);
            beast(1, y, 36, 74, '#b98a50', '#7f5a2d', dist / 18 + i * 2);
            box(i ? '#8d3b3b' : '#3b5a8d', 4, y + 34, 30, 22, 5);
            oval('#d8b27c', 19, y + 45, 7, 8);
        }
    },
    chariot() { // comes down the road, so it is drawn heading that way
        ctx.translate(48, 98);
        ctx.rotate(Math.PI);
        shadow(20, 40, 22, 46);
        beast(0, 0, 25, 62, '#2f2622', '#171210', dist / 7);
        beast(23, 0, 25, 62, '#e8e0d2', '#9a8f7f', dist / 7 + 1.5);
        box('#2b1a0c', 0, 70, 6, 22);
        box('#2b1a0c', 42, 70, 6, 22);
        box('#a3312a', 6, 62, 36, 30, 10);
        box('#e3b04b', 9, 65, 30, 4, 2);
        oval('#c98d5d', 24, 80, 8, 8);
        oval('#22304f', 24, 82, 7, 6);
    },
};

function drawBasket(letter) {
    ctx.save();
    ctx.translate(xOf(letter, dist), topOf(letter, dist));
    if (letter.missed) ctx.globalAlpha = 0.45;
    oval(letter.gain ? 'rgba(240, 185, 90, 0.35)' : 'rgba(255, 246, 214, 0.75)', 20, 20, 25, 25);
    ctx.strokeStyle = '#7b3fa0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(20, 20, 24, 0, Math.PI * 2);
    ctx.stroke();
    oval('#7a4d22', 20, 20, 16, 16);
    oval('#a8733a', 20, 19, 14, 13);
    oval('#4b2d12', 20, 20, 10, 9);
    if (letter.gain) {
        box('#fff6dc', 13, 14, 14, 12, 2);
        oval('#b3261e', 20, 20, 3, 3);
    }
    ctx.restore();
}

function drawPoints(letter) {
    if (!letter.gain) return;
    const age = (dist - letter.givenAt) / POP_UNITS;
    if (age >= 1) return;
    ctx.globalAlpha = 1 - age;
    ctx.font = 'bold 24px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2a1744';
    ctx.fillStyle = '#ffe9a8';
    const x = laneX(letter.lane) + RIDER_W / 2;
    const y = RIDER_Y - 14 - age * 46;
    ctx.strokeText(`+${letter.gain}`, x, y);
    ctx.fillText(`+${letter.gain}`, x, y);
    ctx.globalAlpha = 1;
}

function drawRider(now) {
    const mount = MOUNTS[ROADS[level - 1].mount];
    // After a stumble the rider blinks, or is faint for those who want less motion.
    if (safe) ctx.globalAlpha = calm.matches ? 0.55 : 0.35 + 0.65 * (Math.floor(now / 110) % 2);
    const lean = Math.max(-1, Math.min(1, (laneX(player.lane) - player.x) / 40)) * 0.16;
    ctx.save();
    ctx.translate(player.x + RIDER_W / 2, RIDER_Y + RIDER_H / 2);
    ctx.rotate(lean);
    ctx.translate(-RIDER_W / 2, -RIDER_H / 2);
    shadow(RIDER_W / 2, 42, 17, 28);
    beast(-2, -mount.long, RIDER_W + 4, RIDER_H + mount.long, mount.coat, mount.dark, dist / 11);
    // The king's colours, blue and white (Esther 8:15), and a bag of letters.
    box('#f5f0e4', 6, 33, 24, 24, 6);
    box('#2f5fb3', 9, 30, 18, 24, 7);
    box('#7a4a22', 22, 42, 12, 15, 3);
    box('#fff6dc', 24, 39, 4, 8, 1);
    box('#fff6dc', 29, 40, 4, 7, 1);
    oval('#f5f0e4', 18, 35, 8, 8);
    oval('#d9a13c', 18, 35, 4, 4);
    ctx.restore();
    ctx.globalAlpha = 1;
}

/** The city gate at the end of the road, with its doors open. */
function drawGate() {
    const y = RIDER_Y - (road.length - dist) - 40;
    if (y < -90) return;
    ctx.fillStyle = 'rgba(30, 18, 8, 0.3)';
    ctx.fillRect(0, y + 44, W, 10);
    ctx.fillStyle = '#c9ab78';
    ctx.fillRect(0, y, MARGIN - 8, 44);
    ctx.fillRect(W - MARGIN + 8, y, MARGIN - 8, 44);
    for (const x of [MARGIN - 28, W - MARGIN - 8]) {
        box('#a78654', x, y - 10, 36, 64, 4);
        box('#e2c896', x + 5, y - 5, 26, 54, 3);
    }
    ctx.fillStyle = '#7b3fa0';
    ctx.fillRect(MARGIN + 8, y + 14, W - 2 * MARGIN - 16, 12);
    ctx.fillStyle = '#ffffff';
    for (let x = MARGIN + 8; x < W - MARGIN - 20; x += 32) ctx.fillRect(x, y + 14, 16, 12);
}

function draw(now) {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawGround(ROADS[level - 1]);
    drawGate();
    const seen = (t) => {
        const top = topOf(t, dist);
        return top < H + 20 && top + KINDS[t.kind].len > -20;
    };
    road.letters.filter(seen).forEach(drawBasket);
    for (const t of road.things.filter(seen)) {
        ctx.save();
        ctx.translate(xOf(t, dist), topOf(t, dist));
        THINGS[t.kind]();
        ctx.restore();
    }
    drawRider(now);
    road.letters.forEach(drawPoints);
}
