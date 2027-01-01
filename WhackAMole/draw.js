// Conies in the Rocks: the picture. Reads a round and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/** sky: top and bottom. rock: its light, middle and dark. far: the hills behind. leaf: what grows on it. */
const LOOKS = {
    meadow: { sky: ['#6db3dc', '#dff1ee'], far: '#8fb08a', rock: ['#d2c5a0', '#b5a57e', '#85764f'], leaf: '#5f8f3c' },
    morning: { sky: ['#86b4dc', '#fdeccb'], far: '#b9b2a0', rock: ['#e2c596', '#c9a573', '#94714a'], leaf: '#7b9440' },
    dusk: { sky: ['#5a5590', '#f2a482'], far: '#7e6a90', rock: ['#b596a0', '#927480', '#5f495a'], leaf: '#66804f' },
    red: { sky: ['#5fa5d6', '#fbe3c4'], far: '#c78f74', rock: ['#dd9a72', '#c07550', '#874a32'], leaf: '#7d8f3f' },
    chalk: { sky: ['#5ba3d8', '#e4f1f4'], far: '#bcc3b4', rock: ['#efe8d6', '#d4cab2', '#9c9078'], leaf: '#869a55' },
    desert: { sky: ['#73b0d8', '#fbeec6'], far: '#dcbf8c', rock: ['#eccd8e', '#d3ab64', '#9b7438'], leaf: '#8f9646' },
    rose: { sky: ['#7a86c4', '#ffd0b4'], far: '#c08a8c', rock: ['#e8a795', '#cd7f72', '#8d4c4b'], leaf: '#77894a' },
    snow: { sky: ['#6c9cc8', '#e9f3fa'], far: '#b5c8d8', rock: ['#b9bcc0', '#969ba3', '#646a75'], leaf: '#4d7350' },
};

const SKY = 62;               // where the sky ends, more or less
const CAVE = { w: 140, h: 118 };

/** The same "random" number for the same n, so that scenery stays where it is. */
const speckle = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function draw(run, time, shown) {
    const scale = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run.rock), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (shown) {
        run.clefts.forEach((cleft, i) => { if (cleft.state !== 'empty') drawCony(cleft, i); });
        drawEffects(time);
    }
}

function disc(c, x, y, rx, ry = rx, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
    c.fill();
}

// ---------------------------------------------------------------------------
// Scenery: painted once for each rock and size
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor(rock) {
    const numbered = !document.documentElement.classList.contains('tc-touch');
    const key = [rock, canvas.width, numbered].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / W, canvas.height / H);
        paintScenery(c, rock, numbered);
    }
    return scenery;
}

function paintScenery(c, index, numbered) {
    const rock = ROCKS[index];
    const look = LOOKS[rock.look];
    paintSky(c, look, index);
    paintFace(c, rock, look, index);
    if (rock.grows) PLANTS[rock.grows](c, look.leaf, index);
    for (let i = 0; i < CLEFTS; i++) {
        const { x, y } = cleftSpot(i);
        if (rock.clefts.includes(i + 1)) paintCleft(c, x, y, look, rock.snow, index * 9 + i, numbered && String(i + 1));
        else paintBoulder(c, x, y, look, index * 9 + i);
    }
}

function paintSky(c, look, seed) {
    const sky = c.createLinearGradient(0, 0, 0, SKY + 30);
    sky.addColorStop(0, look.sky[0]);
    sky.addColorStop(1, look.sky[1]);
    c.fillStyle = sky;
    c.fillRect(0, 0, W, SKY + 40);
    c.fillStyle = look.far;
    c.beginPath();
    c.moveTo(0, SKY + 40);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, 42 + 9 * Math.sin(x / 70 + seed) + 6 * Math.sin(x / 31 + seed * 2));
    c.lineTo(W, SKY + 40);
    c.fill();
}

const ridge = (x, seed) => SKY + 8 * Math.sin(x / 95 + seed * 1.7) + 7 * (speckle(Math.round(x / 24) + seed * 50) - 0.5);

function paintFace(c, rock, look, seed) {
    const [light, middle, dark] = look.rock;
    c.save();
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) c.lineTo(x, ridge(x, seed));
    c.lineTo(W, H);
    c.closePath();
    const face = c.createLinearGradient(0, SKY, 0, H);
    face.addColorStop(0, light);
    face.addColorStop(1, middle);
    c.fillStyle = face;
    c.fill();
    c.clip();

    // Beds of stone, with a dark line under each and cracks between them.
    c.lineCap = 'round';
    for (let bed = 0; bed < 12; bed++) {
        const y = 92 + bed * 45 + 14 * speckle(seed * 31 + bed);
        const edge = (x) => y + 5 * Math.sin(x / 60 + bed * 2 + seed) + 4 * Math.sin(x / 23 + bed);
        c.globalAlpha = 0.1 + 0.1 * speckle(seed * 17 + bed);
        c.fillStyle = bed % 2 ? dark : '#fff';
        c.beginPath();
        c.moveTo(0, edge(0));
        for (let x = 15; x <= W; x += 15) c.lineTo(x, edge(x));
        for (let x = W; x >= 0; x -= 15) c.lineTo(x, edge(x) + 22);
        c.fill();
        c.globalAlpha = 0.35;
        c.strokeStyle = dark;
        c.lineWidth = 1.5;
        for (let k = 0; k < 4; k++) {
            const x = W * speckle(seed * 13 + bed * 7 + k);
            c.beginPath();
            c.moveTo(x, edge(x));
            c.lineTo(x + 8 * speckle(k + bed) - 4, edge(x) + 16);
            c.lineTo(x + 14 * speckle(k * 3 + bed) - 7, edge(x) + 34);
            c.stroke();
        }
    }
    c.globalAlpha = 1;

    // The light along the top, or the snow.
    c.strokeStyle = rock.snow ? '#fbfdff' : 'rgba(255, 255, 255, 0.45)';
    c.lineWidth = rock.snow ? 26 : 5;
    c.beginPath();
    for (let x = -24; x <= W + 24; x += 24) c.lineTo(x, ridge(clamp(x, 0, W), seed));
    c.stroke();
    c.restore();
}

/** The opening of a cleft, its lower edge in the middle at x, y. */
function caveShape(c, x, y, grow = 0) {
    const w = CAVE.w / 2 + grow;
    const h = CAVE.h + grow;
    c.beginPath();
    c.moveTo(x - w, y);
    c.bezierCurveTo(x - w - 4, y - h * 0.62, x - w * 0.62, y - h, x - 4, y - h);
    c.bezierCurveTo(x + w * 0.68, y - h, x + w + 3, y - h * 0.58, x + w, y);
    c.quadraticCurveTo(x, y + 14 + grow, x - w, y);
    c.closePath();
}

function paintCleft(c, x, y, look, snow, seed, number) {
    const [light, , dark] = look.rock;
    c.fillStyle = dark;
    caveShape(c, x, y, 8);
    c.fill();
    const deep = c.createLinearGradient(0, y - CAVE.h, 0, y);
    deep.addColorStop(0, '#150e0c');
    deep.addColorStop(1, '#3d2c24');
    c.fillStyle = deep;
    caveShape(c, x, y);
    c.fill();

    // The sill it looks over.
    c.fillStyle = snow ? '#f4f8fc' : light;
    c.beginPath();
    c.moveTo(x - 82, y + 2);
    c.quadraticCurveTo(x, y + 15, x + 82, y + 2);
    c.quadraticCurveTo(x + 74, y + 22, x + 30, y + 24);
    c.lineTo(x - 34, y + 25);
    c.quadraticCurveTo(x - 76, y + 20, x - 82, y + 2);
    c.fill();

    // A tuft to one side.
    const side = speckle(seed + 3) < 0.5 ? -1 : 1;
    c.strokeStyle = look.leaf;
    c.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
        const foot = x + side * 69 + (k - 2.5) * 3;
        c.beginPath();
        c.moveTo(foot, y + 9);
        c.quadraticCurveTo(foot, y - 4, foot + (k - 2.5) * 4, y - 9 - 8 * speckle(seed + k));
        c.stroke();
    }

    if (number) {
        c.fillStyle = 'rgba(30, 18, 10, 0.75)';
        c.font = '600 15px "Segoe UI", system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(number, x, y + 17);
    }
}

/** What stands where there is no cleft: three fallen stones, none of them round. */
function paintBoulder(c, x, y, look, seed) {
    const [light, middle, dark] = look.rock;
    const stones = [[-38, 0, 34], [34, 2, 40], [-2, -30, 32]];
    c.lineJoin = 'round';
    stones.forEach(([dx, dy, size], n) => {
        const jut = (k) => size * (0.8 + 0.3 * speckle(seed * 5 + n * 11 + k));
        const corners = [[-1, 0.1], [-0.75, -0.75], [0.1, -1], [0.85, -0.6], [1, 0.1]]
            .map(([a, b], k) => [x + dx + a * jut(k), y + dy + b * jut(k) * 0.8]);
        c.beginPath();
        for (const [px, py] of corners) c.lineTo(px, py);
        c.closePath();
        c.fillStyle = middle;
        c.strokeStyle = dark;
        c.lineWidth = 4;
        c.fill();
        c.stroke();
        c.fillStyle = light; // the side that takes the sun
        c.beginPath();
        for (const [px, py] of [corners[1], corners[2], [x + dx, y + dy - size * 0.35], [x + dx - size * 0.5, y + dy - size * 0.2]]) c.lineTo(px, py);
        c.fill();
    });
}

/** What grows along the top, clear of the clefts. */
const PLANTS = {
    oak(c, leaf, seed) {
        for (const x of [14, 196, 404, 588]) {
            const y = ridge(x, seed);
            c.fillStyle = '#6b4a2c';
            c.fillRect(x - 3, y - 20, 6, 24);
            c.fillStyle = leaf;
            for (const [dx, dy, r] of [[-11, -22, 11], [11, -23, 11], [0, -33, 13]]) disc(c, x + dx, y + dy, r);
        }
    },
    bush(c, leaf, seed) {
        c.fillStyle = leaf;
        for (const x of [18, 198, 398, 580]) {
            const y = ridge(x, seed);
            for (const [dx, r] of [[-12, 8], [0, 12], [12, 9]]) disc(c, x + dx, y - r * 0.5, r, r * 0.8);
        }
    },
    palm(c, leaf, seed) {
        for (const x of [20, 200, 402, 578]) {
            const y = ridge(x, seed);
            c.strokeStyle = '#7d5c38';
            c.lineWidth = 5;
            c.beginPath();
            c.moveTo(x, y + 4);
            c.quadraticCurveTo(x + 5, y - 16, x, y - 34);
            c.stroke();
            c.strokeStyle = leaf;
            c.lineWidth = 4;
            for (const a of [-1, -0.55, 0.55, 1]) {
                c.beginPath();
                c.moveTo(x, y - 34);
                c.quadraticCurveTo(x + a * 14, y - 50 + Math.abs(a) * 8, x + a * 25, y - 46 + Math.abs(a) * 22);
                c.stroke();
            }
        }
    },
    cedar(c, leaf, seed) {
        for (const x of [18, 200, 400, 582]) {
            const y = ridge(x, seed) - 6;
            c.fillStyle = '#5a4330';
            c.fillRect(x - 3, y - 14, 6, 18);
            for (const [dy, w] of [[-10, 24], [-22, 18], [-33, 11]]) {
                c.fillStyle = leaf;
                disc(c, x, y + dy, w, 6);
                c.fillStyle = '#f7fbff';
                disc(c, x, y + dy - 4, w * 0.75, 2.5);
            }
        }
    },
};

// ---------------------------------------------------------------------------
// Conies: rock badgers, round and brown, with small ears and no tail to speak of
// ---------------------------------------------------------------------------

const RISE = 0.13;            // seconds to come up, and to go in
const COATS = [['#a57f58', '#82603f'], ['#94704f', '#704f35'], ['#b58e62', '#8f6c47']];

/** How far out it is, from 0 to 1. */
function shownPart({ state, age, stay }) {
    if (calm.matches) return 1;
    const going = clamp((stay - age) / RISE, 0, 1);
    return state === 'fed' ? going : Math.min(going, clamp(age / RISE, 0, 1));
}

function drawCony(cleft, i) {
    const { x, y } = cleftSpot(i);
    const part = shownPart(cleft);
    const fed = cleft.state === 'fed';
    const chew = fed && !calm.matches ? 1.5 * Math.sin(cleft.age * 50) : 0;
    const [coat, shade] = COATS[i % COATS.length];
    ctx.save();
    caveShape(ctx, x, y);
    ctx.clip();
    ctx.translate(x, y + (1 - part) * 112);

    ctx.fillStyle = shade;                                   // shoulders
    disc(ctx, 0, 12, 58, 52);
    for (const side of [-1, 1]) {                            // ears
        ctx.fillStyle = shade;
        disc(ctx, side * 33, -87, 12, 13);
        ctx.fillStyle = '#e0b295';
        disc(ctx, side * 33, -85, 6.5, 7.5);
    }
    ctx.fillStyle = coat;                                    // head
    disc(ctx, 0, -56, 46, 42);
    ctx.fillStyle = 'rgba(255, 236, 205, 0.55)';             // pale brows
    for (const side of [-1, 1]) disc(ctx, side * 19, -76, 11, 5, side * 0.25);
    ctx.fillStyle = '#edd9b9';                               // muzzle
    disc(ctx, 0, -38 + chew, 24, 18);

    ctx.fillStyle = ctx.strokeStyle = '#21150f';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.5;
    for (const side of [-1, 1]) {
        if (fed) {                                           // shut, and glad of it
            ctx.beginPath();
            ctx.arc(side * 20, -58, 7, Math.PI * 1.1, Math.PI * 1.9);
            ctx.stroke();
        } else {
            disc(ctx, side * 20, -61, 7, 8);
        }
    }
    if (!fed) {
        ctx.fillStyle = '#fff';
        for (const side of [-1, 1]) disc(ctx, side * 20 + 2.5, -64, 2.4);
        ctx.fillStyle = '#21150f';
    }
    disc(ctx, 0, -47 + chew, 7, 5);                          // nose
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8, -35 + chew);
    ctx.quadraticCurveTo(-4, -30 + chew, 0, -35 + chew);
    ctx.quadraticCurveTo(4, -30 + chew, 8, -35 + chew);
    ctx.stroke();
    ctx.lineWidth = 1.2;                                     // whiskers
    for (const side of [-1, 1]) {
        for (const dy of [-4, 1, 6]) {
            ctx.beginPath();
            ctx.moveTo(side * 20, -40 + dy * 0.6);
            ctx.lineTo(side * 46, -42 + dy * 1.8);
            ctx.stroke();
        }
    }
    if (fed) {
        for (const a of [-0.9, -0.2, 0.6]) drawLeaf(a * 16, -24 + chew, a, 11);
    }
    ctx.fillStyle = coat;                                    // paws on the sill
    for (const side of [-1, 1]) disc(ctx, side * 30, 2, 13, 9);
    ctx.restore();
}

function drawLeaf(x, y, tilt, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillStyle = '#7cc242';
    disc(ctx, 0, 0, size * 0.42, size);
    ctx.strokeStyle = '#3f7a22';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.8);
    ctx.lineTo(0, size * 0.9);
    ctx.stroke();
    ctx.restore();
}

// ---------------------------------------------------------------------------
// What shows for a moment
// ---------------------------------------------------------------------------

let effects = [];             // { from, lasts, paint(part) }, with part going from 0 to 1

const show = (from, lasts, paint) => effects.push({ from, lasts, paint });
const clearEffects = () => { effects = []; };

function drawEffects(time) {
    effects = effects.filter((e) => time - e.from < e.lasts);
    for (const e of effects) {
        ctx.save();
        e.paint(clamp((time - e.from) / e.lasts, 0, 1));
        ctx.restore();
    }
}

function label(text, x, y, size, colour) {
    ctx.font = `700 ${size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = '#2b1a10';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

/** Green scattered over a cleft, and the points if it was taken. */
function showToss(i, taken, now) {
    const { x, y } = cleftSpot(i);
    show(now, taken ? 650 : 380, (part) => {
        const far = calm.matches ? 0.5 : part;
        ctx.globalAlpha = 1 - part * part;
        for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + 0.4;
            drawLeaf(x + Math.cos(a) * (24 + 46 * far), y - 42 + Math.sin(a) * (16 + 26 * far) + 34 * far * far, a + far * 3, 8);
        }
        if (taken) label(`+${FEED_POINTS}`, x, y - 84 - 26 * far, 28, '#fff2c4');
    });
}

/** A small sigh where one went in with nothing. */
function showHungry(i, now) {
    const { x, y } = cleftSpot(i);
    show(now, 600, (part) => {
        ctx.globalAlpha = 0.8 * (1 - part);
        label('…', x, y - 60 - (calm.matches ? 0 : 14 * part), 34, '#e8dccb');
    });
}

function showGoal(now) {
    show(now, 1600, (part) => {
        ctx.globalAlpha = Math.min(1, 3 * (1 - part));
        label('Enough are fed!', W / 2, 32, 34, '#d4f29a');
    });
}
