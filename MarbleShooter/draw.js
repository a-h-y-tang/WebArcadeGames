// Marble Shooter: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

/**
 * How the W × H board lies on the canvas, in CSS pixels: the point (x, y) of its
 * middle, its scale, and whether it is turned a quarter to suit a tall window.
 */
const view = { x: 0, y: 0, scale: 1, turned: false, width: 0, height: 0, ratio: 1 };

const PIT_R = 21;
const POP_SECONDS = 0.7;
const LAND_SECONDS = 0.08;
const BANNER_SECONDS = 2.2;

// Each colour has a sign of its own, so nobody has to tell the colours apart.
const MARBLES = [
    { light: '#f08a76', dark: '#a32c24', sign: 'bar' },
    { light: '#ffe08a', dark: '#c78a12', sign: 'ring' },
    { light: '#7fd09a', dark: '#1f7a48', sign: 'triangle' },
    { light: '#8dbcf2', dark: '#2a5fae', sign: 'cross' },
    { light: '#cda6ea', dark: '#6f3d9c', sign: 'square' },
];

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

let now = 0;                    // the time of this frame, in milliseconds
let pops = [];                  // { marbles: [{ x, y, color }], x, y, text, born }
let banner = null;              // { text, born }
let landings = new WeakMap();   // marble: { x, y, born }, to roll in from where it was
let sprites = [];               // the marbles, painted at the size of the moment
let floor = null;               // the paving and the groove, kept until the stage or the size changes

const age = (born) => (now - born) / 1000;

function showStep(run, { landed, pops: popped }) {
    const track = trackOf(run);
    for (const { marble, x, y } of landed) landings.set(marble, { x, y, born: now });
    for (const { marbles, chain, points } of popped) {
        const places = marbles.map(({ color, d }) => ({ ...track.at(d), color }));
        const middle = places[places.length >> 1];
        pops.push({ marbles: places, x: middle.x, y: middle.y, text: `+${points}${chain > 1 ? `  chain ×${chain}` : ''}`, born: now });
    }
}

const showBanner = (text) => { banner = { text, born: now }; };

function clearEffects() {
    pops = [];
    banner = null;
    landings = new WeakMap();
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

/** Matches the canvas to its box and the screen's pixels, and fits the whole board inside. */
function fitCanvas() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    if (!width || !height || (width === view.width && height === view.height && ratio === view.ratio)) return;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const upright = Math.min(width / W, height / H);
    const sideways = Math.min(width / H, height / W);
    const turned = sideways > upright;
    Object.assign(view, { width, height, ratio, turned, scale: Math.max(upright, sideways), x: width / 2, y: height / 2 });
    floor = null;
    sprites = MARBLES.map(paintMarble);
}

/** A point of the board, in CSS pixels from the corner of the canvas. */
function place(x, y) {
    const [across, down] = view.turned ? [H / 2 - y, x - W / 2] : [x - W / 2, y - H / 2];
    return { x: view.x + across * view.scale, y: view.y + down * view.scale };
}

function toPage(x, y) {
    const box = canvas.getBoundingClientRect();
    const p = place(x, y);
    return { x: box.left + p.x, y: box.top + p.y };
}

function toBoard(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    const across = (clientX - box.left - view.x) / view.scale;
    const down = (clientY - box.top - view.y) / view.scale;
    return view.turned ? { x: W / 2 + down, y: H / 2 - across } : { x: W / 2 + across, y: H / 2 + down };
}

/** Draw in board units from here on. */
function useBoard(c) {
    const { x, y, scale, ratio, turned } = view;
    c.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * x, ratio * y);
    if (turned) c.rotate(Math.PI / 2);
    c.translate(-W / 2, -H / 2);
}

/** Draw in CSS pixels, for what must stay upright. */
const usePage = (c) => c.setTransform(view.ratio, 0, 0, view.ratio, 0, 0);

function newCanvas(width, height) {
    const image = document.createElement('canvas');
    image.width = Math.max(1, Math.round(width));
    image.height = Math.max(1, Math.round(height));
    return image;
}

function disc(c, x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
}

// ---------------------------------------------------------------------------
// The marbles
// ---------------------------------------------------------------------------

/** A polished stone with veins and its sign, on a canvas 2.4 radii across. */
function paintMarble({ light, dark, sign }) {
    const size = 2.4 * R * view.scale * view.ratio;
    const image = newCanvas(size, size);
    const c = image.getContext('2d');
    c.scale(image.width / 2.4, image.height / 2.4);
    c.translate(1.2, 1.2); // one unit is one radius from here

    disc(c, 0.05, 0.12, 1, 'rgba(40, 24, 10, 0.35)');
    const body = c.createRadialGradient(-0.35, -0.4, 0.1, 0, 0, 1);
    body.addColorStop(0, light);
    body.addColorStop(1, dark);
    disc(c, 0, 0, 0.97, body);

    c.save();
    c.clip();
    c.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    c.lineWidth = 0.07;
    for (const [a, b, d, e] of [[-1, -0.3, 0.1, -0.9], [-0.9, 0.7, 0.2, 0.75], [0.3, 1, 1, 0]]) {
        c.beginPath();
        c.moveTo(a, b);
        c.bezierCurveTo(a + 0.5, b + 0.1, d - 0.3, e + 0.3, d, e);
        c.stroke();
    }
    c.restore();

    c.beginPath();
    c.arc(0, 0, 0.95, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(40, 20, 10, 0.55)';
    c.lineWidth = 0.08;
    c.stroke();

    c.lineJoin = 'round';
    const outline = new Path2D();
    if (sign === 'bar') outline.rect(-0.5, -0.14, 1, 0.28);
    if (sign === 'ring') { outline.arc(0, 0, 0.42, 0, Math.PI * 2); outline.closePath(); outline.arc(0, 0, 0.2, 0, Math.PI * 2, true); }
    if (sign === 'triangle') outline.addPath(new Path2D('M0 -0.52L0.5 0.36L-0.5 0.36Z'));
    if (sign === 'cross') outline.addPath(new Path2D('M-0.14 -0.5H0.14V-0.14H0.5V0.14H0.14V0.5H-0.14V0.14H-0.5V-0.14H-0.14Z'));
    if (sign === 'square') outline.rect(-0.36, -0.36, 0.72, 0.72);
    c.strokeStyle = 'rgba(30, 12, 10, 0.75)';
    c.lineWidth = 0.18;
    c.stroke(outline);
    c.fillStyle = '#fffaf0';
    c.fill(outline);
    return image;
}

/** Marbles are drawn upright, whichever way the board lies. */
function drawMarble(x, y, color, size = 1) {
    const p = place(x, y);
    const across = 2.4 * R * view.scale * size;
    ctx.drawImage(sprites[color], p.x - across / 2, p.y - across / 2, across, across);
}

// ---------------------------------------------------------------------------
// The floor
// ---------------------------------------------------------------------------

function groove(c, points) {
    c.beginPath();
    points.forEach((p, i) => { if (i % 3 === 0 || i === points.length - 1) c.lineTo(p.x, p.y); });
}

function paintFloor(stage) {
    const image = newCanvas(canvas.width, canvas.height);
    const c = image.getContext('2d');
    const [stone, cut] = STAGES[stage].floor;
    useBoard(c);

    // Paving all the way to the edges of the canvas, each slab a little lighter or darker.
    const reach = Math.hypot(view.width, view.height) / view.scale / 2;
    c.fillStyle = stone;
    c.fillRect(W / 2 - reach, H / 2 - reach, reach * 2, reach * 2);
    const slab = 64;
    for (let row = Math.floor((H / 2 - reach) / slab); row * slab < H / 2 + reach; row++) {
        for (let col = Math.floor((W / 2 - reach) / slab) - 1; col * slab < W / 2 + reach; col++) {
            const shade = Math.abs(Math.sin(row * 12.9898 + col * 78.233) * 43758.5453) % 1;
            const x = (col + (row % 2 ? 0.5 : 0)) * slab;
            c.fillStyle = shade > 0.5 ? `rgba(255, 255, 255, ${(shade - 0.5) * 0.28})` : `rgba(60, 40, 20, ${(0.5 - shade) * 0.16})`;
            c.fillRect(x, row * slab, slab, slab);
            c.strokeStyle = 'rgba(70, 48, 24, 0.22)';
            c.lineWidth = 1.2;
            c.strokeRect(x, row * slab, slab, slab);
        }
    }

    const { points, length } = trackFor(stage);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    groove(c, points);
    c.strokeStyle = 'rgba(255, 250, 235, 0.55)';
    c.lineWidth = 2 * R + 11;
    c.stroke();
    c.strokeStyle = 'rgba(60, 38, 16, 0.75)';
    c.lineWidth = 2 * R + 7;
    c.stroke();
    c.strokeStyle = cut;
    c.lineWidth = 2 * R + 3;
    c.stroke();
    c.strokeStyle = 'rgba(40, 24, 8, 0.18)';
    c.lineWidth = R;
    c.stroke();

    const pit = trackFor(stage).at(length);
    disc(c, pit.x, pit.y, PIT_R + 4, 'rgba(255, 250, 235, 0.7)');
    disc(c, pit.x, pit.y, PIT_R + 1, '#5b4024');
    const deep = c.createRadialGradient(pit.x, pit.y, 3, pit.x, pit.y, PIT_R);
    deep.addColorStop(0, '#0d0703');
    deep.addColorStop(1, '#38220f');
    disc(c, pit.x, pit.y, PIT_R - 2, deep);
    return image;
}

/** A stone arch over the entrance, which the marbles come out from under. */
function drawEntrance(stage) {
    const { x, y, angle } = trackFor(stage).at(0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#6d5030';
    ctx.strokeStyle = '#3f2b15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-20, -R - 7, 32, 2 * R + 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e6d5ae';
    ctx.fillRect(4, -R - 4, 5, 2 * R + 8);
    ctx.restore();
}

// ---------------------------------------------------------------------------
// The rest
// ---------------------------------------------------------------------------

function drawDanger(run) {
    const { points, length } = trackOf(run);
    const near = (run.head / length - 0.75) / 0.25;
    if (near <= 0) return;
    const beat = calm.matches ? 0.75 : 0.6 + 0.4 * Math.sin(now / 160);
    groove(ctx, points.slice(Math.floor(length * 0.75)));
    ctx.strokeStyle = `rgba(196, 34, 20, ${Math.min(1, near + 0.25) * 0.6 * beat})`;
    ctx.lineWidth = 2 * R + 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
}

function drawSight(run) {
    const end = lookAlong(run, run.aim);
    const dx = Math.cos(run.aim), dy = Math.sin(run.aim);
    const far = Math.hypot(end.x - W / 2, end.y - H / 2);
    for (let d = SHOOTER_R + 26; d < far - 8; d += 15) disc(ctx, W / 2 + dx * d, H / 2 + dy * d, 2.3, 'rgba(50, 28, 10, 0.75)');
    if (end.at === undefined) return;
    ctx.beginPath();
    ctx.arc(end.x, end.y, R - 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
}

function drawShooter(run) {
    disc(ctx, W / 2, H / 2, SHOOTER_R + 9, 'rgba(60, 38, 16, 0.35)');
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(run.aim);
    const bronze = ctx.createLinearGradient(0, -SHOOTER_R, 0, SHOOTER_R);
    bronze.addColorStop(0, '#d9a55b');
    bronze.addColorStop(1, '#7d4f1d');
    ctx.fillStyle = bronze;
    ctx.strokeStyle = '#3f2710';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -SHOOTER_R);
    ctx.lineTo(SHOOTER_R + 14, -11);
    ctx.lineTo(SHOOTER_R + 14, 11);
    ctx.lineTo(0, SHOOTER_R);
    ctx.arc(0, 0, SHOOTER_R, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    disc(ctx, W / 2, H / 2, R + 2, '#3f2710');

    usePage(ctx);
    drawMarble(W / 2, H / 2, run.loaded);
    const back = SHOOTER_R + 9;
    drawMarble(W / 2 - Math.cos(run.aim) * back, H / 2 - Math.sin(run.aim) * back, run.next, 0.68);
}

function drawLine(run) {
    const track = trackOf(run);
    for (let i = run.line.length - 1; i >= 0; i--) {
        const m = run.line[i];
        if (m.d < 0) continue;
        let { x, y } = track.at(m.d);
        const from = landings.get(m);
        const t = from ? age(from.born) / LAND_SECONDS : 1;
        if (t < 1) {
            x = from.x + (x - from.x) * t;
            y = from.y + (y - from.y) * t;
        }
        drawMarble(x, y, m.color);
    }
    for (const { x, y, color } of run.shots) drawMarble(x, y, color);
}

function label(text, x, y, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.font = `600 ${size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(45, 26, 10, 0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6df';
    ctx.fillText(text, x, y);
    ctx.globalAlpha = 1;
}

function drawEffects() {
    pops = pops.filter((p) => age(p.born) < POP_SECONDS);
    for (const { marbles, x, y, text, born } of pops) {
        const t = age(born) / POP_SECONDS;
        if (!calm.matches) {
            for (const m of marbles) {
                const p = place(m.x, m.y);
                for (let i = 0; i < 7; i++) {
                    const a = i / 7 * Math.PI * 2 + m.x;
                    const far = (6 + 30 * Math.sqrt(t)) * view.scale;
                    ctx.globalAlpha = 1 - t;
                    disc(ctx, p.x + Math.cos(a) * far, p.y + Math.sin(a) * far, 3.4 * (1 - t) * view.scale, MARBLES[m.color].light);
                }
            }
        }
        const p = place(x, y);
        const size = Math.max(15, 22 * view.scale);
        // Kept inside the canvas, however near its edge the marbles were.
        label(text, Math.min(Math.max(p.x, 70), view.width - 70), Math.max(p.y - t * 24, size), size, 1 - t * t);
    }
    if (banner && age(banner.born) < BANNER_SECONDS) {
        const t = age(banner.born) / BANNER_SECONDS;
        const size = Math.min(30, view.width / 15);
        label(banner.text, view.x, view.y - 62 * view.scale, size, Math.min(1, 4 * (1 - t)));
    }
}

/** Paints the frame at `time`. The sight line shows only while there is something to aim. */
function draw(run, time, aiming) {
    now = time;
    fitCanvas();
    if (!view.width) return;
    if (floor?.stage !== run.stage) floor = { stage: run.stage, image: paintFloor(run.stage) };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(floor.image, 0, 0);
    useBoard(ctx);
    drawDanger(run);
    if (aiming) drawSight(run);
    usePage(ctx);
    drawLine(run);
    useBoard(ctx);
    drawEntrance(run.stage);
    drawShooter(run);
    drawEffects();
}
