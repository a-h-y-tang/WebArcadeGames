// Doves to Their Windows: the picture. Reads the state and never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const DANGER = '#ff6b6b';
const LAMP = '#ffd98a';
const FONT = '"Segoe UI", system-ui, sans-serif';

/** Where a point of the field is on the board: on an upright one x and y change over. */
const at = ({ x, y }) => (upright ? { x: y, y: x } : { x, y });
const facing = (heading) => (upright ? Math.PI / 2 - heading : heading);

function disc(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
}

function ring(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
}

function polygon(c, points) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
}

// ---------------------------------------------------------------------------
// The land: drawn once for each evening and size, and kept
// ---------------------------------------------------------------------------

const land = document.createElement('canvas');
let landKey = '';

/** The same numbers every time, so the land does not change between visits. */
function scatter(seed) {
    let s = seed * 7919 + 13;
    return (lo, hi) => {
        s = (s * 48271) % 2147483647;
        return lo + (s / 2147483647) * (hi - lo);
    };
}

function paintLand() {
    const key = [level, canvas.width, canvas.height].join();
    if (key === landKey) return;
    landKey = key;
    land.width = canvas.width;
    land.height = canvas.height;
    const c = land.getContext('2d');
    const k = canvas.width / (upright ? H : W);
    c.scale(k, k);
    const [base, field, trees] = evening().ground;
    const pick = scatter(level);
    const spot = () => ({ x: pick(0, W), y: pick(0, H) });
    c.fillStyle = base;
    c.fillRect(0, 0, W, W);

    // Fields, with furrows.
    for (let i = 0; i < 9; i++) {
        const p = at(spot());
        const [w, h] = [pick(70, 150), pick(50, 110)];
        c.save();
        c.translate(p.x, p.y);
        c.rotate(pick(-0.5, 0.5));
        c.globalAlpha = 0.55;
        c.fillStyle = field;
        c.beginPath();
        c.roundRect(-w / 2, -h / 2, w, h, 10);
        c.fill();
        c.globalAlpha = 0.16;
        c.strokeStyle = '#000';
        c.lineWidth = 1.5;
        c.beginPath();
        for (let y = -h / 2 + 9; y < h / 2 - 4; y += 9) {
            c.moveTo(-w / 2 + 6, y);
            c.lineTo(w / 2 - 6, y);
        }
        c.stroke();
        c.restore();
    }

    // A road from home to home.
    c.strokeStyle = 'rgba(222, 200, 158, 0.17)';
    c.lineWidth = 11;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    for (const h of evening().homes) {
        const p = at(h);
        c.lineTo(p.x, p.y);
    }
    c.stroke();

    for (let i = 0; i < 46; i++) {
        const s = spot();
        const r = pick(6, 13);
        if (evening().homes.some((h) => between(h, s) < 48)) continue;
        const p = at(s);
        c.fillStyle = 'rgba(0, 0, 0, 0.22)';
        disc(c, p.x + 3, p.y + 4, r);
        c.fillStyle = trees;
        disc(c, p.x, p.y, r);
        c.fillStyle = 'rgba(255, 255, 255, 0.07)';
        disc(c, p.x - r * 0.3, p.y - r * 0.3, r * 0.55);
    }
}

// ---------------------------------------------------------------------------
// Homes
// ---------------------------------------------------------------------------

const HOMES = {
    // A round dovecote, with a window for every pair.
    dove() {
        ctx.fillStyle = '#b9a58a';
        disc(ctx, 0, 0, 21);
        ctx.fillStyle = '#d8c6a8';
        disc(ctx, 0, 0, 15);
        ctx.fillStyle = LAMP;
        for (let i = 0; i < 10; i++) disc(ctx, Math.cos((i / 10) * TAU) * 18, Math.sin((i / 10) * TAU) * 18, 2.6);
        ctx.fillStyle = '#4a3a3a';
        disc(ctx, 0, 0, 6);
    },
    // A house with a flat roof, and a nest in the corner.
    sparrow() {
        ctx.fillStyle = '#8e6b4c';
        ctx.fillRect(-19, -17, 38, 34);
        ctx.fillStyle = '#b98f66';
        ctx.fillRect(-15, -13, 30, 26);
        ctx.fillStyle = LAMP;
        ctx.fillRect(-11, 5, 7, 8);
        nest(5, -3, 8);
    },
    // A pillared court.
    swallow() {
        ctx.fillStyle = '#8f8a9c';
        ctx.fillRect(-22, -16, 44, 32);
        ctx.fillStyle = '#5d5a70';
        ctx.fillRect(-13, -8, 26, 16);
        ctx.fillStyle = '#e4e0ea';
        for (let x = -18; x <= 18; x += 9) {
            disc(ctx, x, -12, 2.8);
            disc(ctx, x, 12, 2.8);
        }
        nest(0, 0, 7);
    },
    // A fir seen from above, with a great nest on top.
    stork() {
        for (const [r, colour] of [[24, '#123d2b'], [17, '#1d5a3d'], [11, '#2b7550']]) {
            ctx.fillStyle = colour;
            polygon(ctx, Array.from({ length: 18 }, (_, i) => {
                const reach = i % 2 ? r * 0.72 : r;
                return [Math.cos((i / 18) * TAU) * reach, Math.sin((i / 18) * TAU) * reach];
            }));
        }
        nest(0, 0, 9);
    },
};

function nest(x, y, r) {
    ctx.fillStyle = '#6b4a2b';
    disc(ctx, x, y, r);
    ctx.fillStyle = '#3a2718';
    disc(ctx, x, y, r * 0.6);
}

function drawHome(home) {
    const p = at(home);
    const { color } = KINDS[home.kind];
    const wanted = drawing && drawing.bird.kind === home.kind;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(8, 10, 24, 0.42)';
    disc(ctx, 0, 0, 31);
    ctx.strokeStyle = color;
    ctx.lineWidth = wanted ? 4 : 2.5;
    ring(0, 0, wanted ? 32 + Math.sin(time * 9) * 2 : 31);
    HOMES[home.kind]();
    // Whose home it is, for those who cannot tell the colours apart.
    ctx.fillStyle = '#141830';
    disc(ctx, 24, -24, 13);
    ctx.lineWidth = 1.5;
    ring(24, -24, 13);
    ctx.translate(24, -24);
    ctx.scale(0.62, 0.62);
    paintBird(home.kind, -Math.PI / 2, 1);
    ctx.restore();
}

// ---------------------------------------------------------------------------
// Birds, from above, flying towards +x. `open` is how far the wings are spread.
// ---------------------------------------------------------------------------

function wings(span, open, front, back) {
    for (const side of [-1, 1]) {
        const tip = side * span * open;
        ctx.beginPath();
        ctx.moveTo(front, 0);
        ctx.quadraticCurveTo(front + 1, tip * 0.6, -1 - back * 0.4, tip);
        ctx.quadraticCurveTo(-back * 0.5, tip * 0.4, -back, 0);
        ctx.fill();
    }
}

const BIRDS = {
    dove(span, open) {
        wings(span, open, 6, 5);
        polygon(ctx, [[-4, 0], [-14, -5], [-12, 0], [-14, 5]]);
        body(8, 3.6);
    },
    sparrow(span, open) {
        wings(span, open, 5, 4);
        polygon(ctx, [[-4, 0], [-11, -2.5], [-11, 2.5]]);
        body(6.5, 3.8);
        ctx.fillStyle = '#7a4a22';
        disc(ctx, 4.5, 0, 2.4);
    },
    swallow(span, open) {
        wings(span, open, 5, 8);
        polygon(ctx, [[-4, -1.5], [-16, -6], [-7, 0], [-16, 6], [-4, 1.5]]);
        body(7.5, 2.8);
    },
    stork(span, open) {
        wings(span, open, 6, 7);
        ctx.fillStyle = '#26303c';
        for (const side of [-1, 1]) polygon(ctx, [[1, side * span * open * 0.62], [-4, side * span * open], [-6, side * span * open * 0.5]]);
        ctx.fillRect(-18, -1.6, 10, 1.1);
        ctx.fillRect(-18, 0.5, 10, 1.1);
        ctx.fillStyle = KINDS.stork.color;
        ctx.fillRect(4, -1.4, 10, 2.8);
        body(8, 3.6);
        ctx.fillStyle = '#ff8a5c';
        polygon(ctx, [[13, -1.4], [21, 0], [13, 1.4]]);
    },
};

function body(length, width) {
    ctx.beginPath();
    ctx.ellipse(0, 0, length, width, 0, 0, TAU);
    ctx.fill();
}

function paintBird(kind, heading, open) {
    ctx.save();
    ctx.rotate(heading);
    ctx.fillStyle = KINDS[kind].color;
    BIRDS[kind](KINDS[kind].span, open);
    ctx.restore();
}

function drawBird(bird) {
    const p = at(bird);
    const heading = facing(bird.heading);
    const { span, speed } = KINDS[bird.kind];
    const open = 0.8 + 0.2 * Math.sin(time * (speed / 6) + bird.id * 2);
    if (bird.near) {
        ctx.strokeStyle = DANGER;
        ctx.lineWidth = 2.5;
        ring(p.x, p.y, 24 + Math.sin(time * 10) * 2);
        ctx.fillStyle = DANGER;
        ctx.font = `700 18px ${FONT}`;
        ctx.fillText('!', p.x, p.y - 30);
    } else if (drawing && drawing.bird === bird) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ring(p.x, p.y, 23);
    }
    ctx.save();
    ctx.translate(p.x + 5, p.y + 8); // its shadow on the ground
    ctx.rotate(heading);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    wings(span * 0.9, open, 5, 5);
    body(8, 3);
    ctx.restore();
    ctx.save();
    ctx.translate(p.x, p.y);
    paintBird(bird.kind, heading, open);
    ctx.restore();
}

/** Dashed while it leads nowhere yet, whole once it ends at home. */
function drawPath(bird) {
    if (!bird.path.length) return;
    const { color } = KINDS[bird.kind];
    const done = goingHome(bird);
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (const point of [bird, ...bird.path]) {
        const p = at(point);
        ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(8, 10, 24, 0.4)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.globalAlpha = done ? 0.85 : 0.75;
    ctx.lineWidth = 2.5;
    if (!done) ctx.setLineDash([6, 7]);
    ctx.stroke();
    ctx.restore();
}

/** An arrow at the edge, where a bird is about to come in. */
function drawComing(c) {
    const p = at({ x: clamp(c.x, 26, W - 26), y: clamp(c.y, 26, H - 26) });
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 9);
    ctx.fillStyle = '#141830';
    disc(ctx, 0, 0, 17);
    ctx.strokeStyle = KINDS[c.kind].color;
    ctx.lineWidth = 2;
    ring(0, 0, 17);
    const heading = facing(c.heading);
    ctx.save();
    ctx.rotate(heading);
    ctx.fillStyle = KINDS[c.kind].color;
    polygon(ctx, [[20, -6], [28, 0], [20, 6]]);
    ctx.restore();
    ctx.scale(0.75, 0.75);
    paintBird(c.kind, heading, 1);
    ctx.restore();
}

function drawCloud(cloud) {
    const p = at(cloud);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = 'rgba(170, 200, 235, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
        const x = Math.cos(i * 2.4) * cloud.r * 0.85;
        const y = Math.sin(i * 2.4) * cloud.r * 0.6 + ((time * 60 + i * 17) % 34) - 8;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y + 9);
    }
    ctx.stroke();
    // Round, and as wide as it is in the rules.
    for (const [size, colour] of [[1, 'rgba(150, 164, 192, 0.55)'], [0.78, 'rgba(206, 215, 232, 0.4)']]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const [x, y] = [Math.cos((i / 8) * TAU) * cloud.r * size * 0.62, Math.sin((i / 8) * TAU) * cloud.r * size * 0.62];
            ctx.moveTo(x, y);
            ctx.arc(x, y, cloud.r * size * 0.38, 0, TAU);
        }
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, cloud.r * size * 0.66, 0, TAU);
        ctx.fill();
    }
    ctx.restore();
}

const EFFECTS = {
    ring(e, k) {
        ctx.strokeStyle = KINDS[e.kind].color;
        ctx.lineWidth = 3;
        ring(0, 0, 30 + k * 26);
    },
    text(e, k) {
        ctx.font = `700 17px ${FONT}`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(8, 10, 24, 0.7)';
        ctx.fillStyle = '#fff';
        ctx.strokeText(e.text, 0, -38 - k * 18);
        ctx.fillText(e.text, 0, -38 - k * 18);
    },
    flee(e) {
        const heading = facing(e.heading);
        ctx.translate(Math.cos(heading) * e.t * 190, Math.sin(heading) * e.t * 190);
        ctx.scale(1 + e.t, 1 + e.t); // up and away
        paintBird(e.kind, heading, 0.7 + 0.3 * Math.sin(e.t * 40));
    },
    fright(e, k) {
        ctx.strokeStyle = DANGER;
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const [x, y] = [Math.cos((i / 10) * TAU), Math.sin((i / 10) * TAU)];
            ctx.moveTo(x * (14 + k * 16), y * (14 + k * 16));
            ctx.lineTo(x * (24 + k * 26), y * (24 + k * 26));
        }
        ctx.stroke();
    },
};

function drawEffect(e) {
    const k = e.t / e.life;
    const p = at(e);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = 1 - k * k;
    EFFECTS[e.type](e, k);
    ctx.restore();
}

function draw() {
    paintLand();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(land, 0, 0);
    // Night comes on as the birds come home.
    ctx.fillStyle = `rgba(10, 12, 46, ${0.4 * (homed / evening().goal)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const k = canvas.width / (upright ? H : W);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    evening().homes.forEach(drawHome);
    birds.forEach(drawPath);
    birds.forEach(drawBird);
    cloudsAt(time).forEach(drawCloud); // see-through, so no bird is lost to sight
    coming.forEach(drawComing);
    effects.forEach(drawEffect);
}
