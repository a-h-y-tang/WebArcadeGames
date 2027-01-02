// Shield of Faith: the picture. It reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

/** A number from 0 up to 1 that looks like chance but is always the same for the same n. */
const speckle = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function disc(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    c.fill();
}

/** A filled shape through these points. */
function shape(c, colour, ...points) {
    c.fillStyle = colour;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fill();
}

/** Paints the whole picture. `aim` is where the next shield would open, or null to leave it out. */
function draw(run, time, aim) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run.place), 0, 0);
    ctx.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    ctx.lineCap = 'round';

    run.lit.forEach((lit, i) => paintVillage(VILLAGES[i], i, lit, time));
    for (const b of run.beams) paintBeam(b);
    paintTower(run.rays > 0);
    for (const s of run.shields) paintShield(s.x, s.y, shieldRadius(s.age));
    for (const d of run.darts) paintDart(d, time);
    drawEffects(time);
    if (aim) paintAim(aim, run.rays > 0);
    if (!run.rays && dartsLeft(run)) lettering('No rays left', TOWER.x, HEIGHT - 14, 15);
    drawBanner(time);
}

// ---------------------------------------------------------------------------
// Sky and hills: painted once for each place and size
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor(place) {
    const key = [place, canvas.width, canvas.height].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
        paintScenery(c, PLACES[place], place);
    }
    return scenery;
}

function paintScenery(c, { sky, far, hill, ground, stars }, n) {
    const air = c.createLinearGradient(0, 0, 0, GROUND);
    air.addColorStop(0, sky[0]);
    air.addColorStop(1, sky[1]);
    c.fillStyle = air;
    c.fillRect(0, 0, WIDTH, HEIGHT);

    c.fillStyle = '#fff';
    for (let i = 0; i < stars; i++) {
        c.globalAlpha = 0.25 + speckle(i + n * 7.3) * 0.55;
        disc(c, speckle(i * 1.7 + n) * WIDTH, speckle(i * 2.3 + n * 3) * 330, 0.5 + speckle(i * 3.1) * 0.8);
    }
    c.globalAlpha = 1;

    SKYLINES[far](c, hill, n);

    c.fillStyle = ground;
    c.fillRect(0, GROUND - 2, WIDTH, HEIGHT);
    c.fillStyle = 'rgba(255, 255, 255, 0.07)';
    c.fillRect(0, GROUND - 2, WIDTH, 2);
    for (let i = 0; i < 120; i++) {
        c.fillStyle = i % 2 ? 'rgba(0, 0, 0, 0.16)' : 'rgba(255, 240, 210, 0.08)';
        c.fillRect(speckle(i + n) * WIDTH, GROUND + 4 + speckle(i * 1.3) * 26, 4 + speckle(i * 2.1) * 12, 1.5);
    }
}

/** A line of hills. `height(x)` is how far they stand above the ground. */
function ridge(c, colour, height) {
    const points = [[0, GROUND]];
    for (let x = 0; x <= WIDTH; x += 6) points.push([x, GROUND - height(x)]);
    shape(c, colour, ...points, [WIDTH, GROUND]);
}

const rolling = (n, high) => (x) => high * (0.6 + 0.25 * Math.sin(x / 70 + n * 2) + 0.15 * Math.sin(x / 31 + n * 5));

const SKYLINES = {
    hills(c, colour, n) {
        c.globalAlpha = 0.5;
        ridge(c, colour, rolling(n + 3, 120));
        c.globalAlpha = 1;
        ridge(c, colour, rolling(n, 72));
    },
    dunes(c, colour, n) {
        c.globalAlpha = 0.55;
        ridge(c, colour, (x) => 40 + 45 * Math.abs(Math.sin(x / 150 + n)));
        c.globalAlpha = 1;
        ridge(c, colour, (x) => 18 + 34 * Math.abs(Math.sin(x / 105 + n * 2)));
    },
    mountains(c, colour, n) {
        for (const [alpha, high, wide] of [[0.5, 170, 150], [1, 105, 110]]) {
            c.globalAlpha = alpha;
            for (let i = -1; i * wide < WIDTH + wide; i++) {
                const x = (i + speckle(i + n + high) * 0.7) * wide;
                const top = high * (0.6 + speckle(i * 3 + n + high) * 0.4);
                shape(c, colour, [x - wide * 0.85, GROUND], [x - wide * 0.2, GROUND - top * 0.72], [x, GROUND - top], [x + wide * 0.3, GROUND - top * 0.6], [x + wide * 0.85, GROUND]);
            }
        }
        c.globalAlpha = 1;
    },
    pyramids(c, colour) {
        for (const [x, high] of [[130, 96], [300, 128], [455, 84]]) {
            shape(c, colour, [x - high * 1.1, GROUND], [x, GROUND - high], [x + high * 1.1, GROUND]);
            shape(c, 'rgba(0, 0, 0, 0.25)', [x + high * 0.25, GROUND], [x, GROUND - high], [x + high * 1.1, GROUND]);
        }
    },
    water(c, colour, n) {
        c.globalAlpha = 0.7;
        ridge(c, colour, rolling(n, 105));
        c.globalAlpha = 1;
        c.fillStyle = colour;
        c.fillRect(0, GROUND - 40, WIDTH, 40);
        c.fillStyle = 'rgba(220, 245, 255, 0.28)';
        for (let i = 0; i < 46; i++) c.fillRect(speckle(i + n) * WIDTH, GROUND - 37 + speckle(i * 1.9) * 30, 10 + speckle(i * 2.7) * 34, 1.2);
    },
    walls(c, colour, n) {
        c.globalAlpha = 0.6;
        ridge(c, colour, rolling(n, 130));
        c.globalAlpha = 1;
        c.fillStyle = colour;
        c.fillRect(0, GROUND - 62, WIDTH, 62);
        for (let x = 0; x < WIDTH; x += 20) c.fillRect(x, GROUND - 71, 12, 10);
        for (const x of [90, 255, 345, 500]) {
            c.fillRect(x - 20, GROUND - 96, 40, 96);
            for (const dx of [-20, -5, 10]) c.fillRect(x + dx, GROUND - 105, 10, 10);
        }
    },
    columns(c, colour, n) {
        c.globalAlpha = 0.6;
        ridge(c, colour, rolling(n, 105));
        c.globalAlpha = 1;
        c.fillStyle = colour;
        c.fillRect(150, GROUND - 42, 300, 42);
        for (let x = 166; x <= 434; x += 38.3) c.fillRect(x - 5, GROUND - 112, 10, 72);
        c.fillRect(152, GROUND - 122, 296, 11);
        shape(c, colour, [148, GROUND - 121], [300, GROUND - 158], [452, GROUND - 121]);
    },
};

// ---------------------------------------------------------------------------
// Villages and tower
// ---------------------------------------------------------------------------

/** Flat-roofed houses about a middle x: how far to the side, how wide, how high. */
const HOUSES = [[-23, 13, 17], [-12, 14, 24], [1, 11, 19], [11, 12, 14]];

function paintVillage(x, n, lit, time) {
    if (lit) {
        const glow = ctx.createRadialGradient(x, GROUND - 8, 2, x, GROUND - 8, 42);
        glow.addColorStop(0, 'rgba(255, 205, 110, 0.38)');
        glow.addColorStop(1, 'rgba(255, 205, 110, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 42, GROUND - 50, 84, 50);
    }
    HOUSES.forEach(([dx, wide, high], i) => {
        const left = x + dx;
        const top = GROUND - high - (lit ? 0 : -4);
        ctx.fillStyle = lit ? ['#dcc49a', '#ead6ae', '#d0b688', '#e2cda4'][i] : '#34333f';
        ctx.fillRect(left, top, wide, GROUND - top);
        ctx.fillStyle = lit ? 'rgba(90, 60, 30, 0.35)' : 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(left, top, wide, 2);
        ctx.fillRect(left + wide - 3, top, 3, GROUND - top);
        const flicker = lit && !still.matches ? 0.8 + 0.2 * Math.sin(time / 260 + n * 2 + i * 1.7) : 1;
        ctx.fillStyle = lit ? `rgba(255, 176, 46, ${flicker})` : '#15141c';
        ctx.fillRect(left + wide / 2 - 2.5, top + 5, 4, 5);
    });
    if (lit) return;
    // A little smoke where the dart came in.
    for (let i = 0; i < 3; i++) {
        const t = still.matches ? 0.3 + i * 0.2 : (time / 2600 + i / 3 + n * 0.17) % 1;
        ctx.fillStyle = `rgba(150, 150, 165, ${0.28 * (1 - t)})`;
        disc(ctx, x - 5 + Math.sin(t * 5 + n + i) * 5, GROUND - 20 - t * 34, 3 + t * 6);
    }
}

/** The watchtower, with a shield and a cross at the top of it. */
function paintTower(ready) {
    const { x, y } = TOWER;
    shape(ctx, '#8d7552', [x - 15, GROUND], [x - 11, y + 2], [x + 11, y + 2], [x + 15, GROUND]);
    shape(ctx, 'rgba(0, 0, 0, 0.2)', [x + 4, GROUND], [x + 3, y + 2], [x + 11, y + 2], [x + 15, GROUND]);
    ctx.fillStyle = '#a58a62';
    ctx.fillRect(x - 15, y - 2, 30, 6);

    ctx.fillStyle = ready ? '#e9b32c' : '#857a5c';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 16);
    ctx.lineTo(x + 10, y - 16);
    ctx.lineTo(x + 10, y - 6);
    ctx.quadraticCurveTo(x + 9, y + 2, x, y + 6);
    ctx.quadraticCurveTo(x - 9, y + 2, x - 10, y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(x - 1.25, y - 14, 2.5, 16);
    ctx.fillRect(x - 5, y - 10, 10, 2.5);
}

// ---------------------------------------------------------------------------
// Darts, rays and shields
// ---------------------------------------------------------------------------

function paintDart(d, time) {
    const speed = Math.hypot(d.vx, d.vy);
    const [ux, uy] = [d.vx / speed, d.vy / speed];
    const far = Math.min(150, Math.hypot(d.x - d.fromX, d.y));
    const trail = ctx.createLinearGradient(d.x, d.y, d.x - ux * far, d.y - uy * far);
    trail.addColorStop(0, 'rgba(255, 140, 50, 0.9)');
    trail.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(d.x - ux * far, d.y - uy * far);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();

    const beat = still.matches ? 1 : 0.85 + 0.15 * Math.sin(time / 45 + d.fromX);
    ctx.fillStyle = 'rgba(255, 110, 40, 0.35)';
    disc(ctx, d.x, d.y, 8 * beat);
    ctx.fillStyle = '#ffb43c';
    disc(ctx, d.x, d.y, 4.2 * beat);
    ctx.fillStyle = '#fff3c4';
    disc(ctx, d.x, d.y, 2);
}

function paintBeam(b) {
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(TOWER.x, TOWER.y - 6);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    disc(ctx, b.x, b.y, 2.8);
    // Where it is going, so that the next one can be sent elsewhere.
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(b.toX - 4, b.toY - 4);
    ctx.lineTo(b.toX + 4, b.toY + 4);
    ctx.moveTo(b.toX + 4, b.toY - 4);
    ctx.lineTo(b.toX - 4, b.toY + 4);
    ctx.stroke();
}

function paintShield(x, y, r) {
    if (r < 0.5) return;
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    light.addColorStop(0.55, 'rgba(255, 236, 160, 0.8)');
    light.addColorStop(1, 'rgba(244, 190, 60, 0.55)');
    ctx.fillStyle = light;
    disc(ctx, x, y, r);
    ctx.strokeStyle = 'rgba(255, 246, 210, 0.95)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
}

/** The ring is as large as the shield will be. */
function paintAim({ x, y }, ready) {
    ctx.strokeStyle = ready ? 'rgba(253, 230, 138, 0.45)' : 'rgba(200, 200, 210, 0.3)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, SHIELD_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ready ? '#fde68a' : '#c8c8d2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 8, y);
    ctx.lineTo(x + 8, y);
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y + 8);
    ctx.stroke();
}

// ---------------------------------------------------------------------------
// What just happened, shown for a moment
// ---------------------------------------------------------------------------

let effects = [];             // { from, last, paint(t), t going from 0 to 1 }
let banner = null;            // the name of the place as it begins

function clearEffects() {
    effects = [];
    banner = null;
}

const showBanner = (text, time) => { banner = { text, from: time }; };

/** Turns what a step returned into things to see. */
function showStep(now, time) {
    const add = (last, paint) => effects.push({ from: time, last, paint });
    for (const { x, y } of now.quenched) {
        add(700, (t) => {
            ctx.globalAlpha = 1 - t;
            lettering(`+${DART_POINTS}`, clamp(x, 18, WIDTH - 18), Math.max(12, y - 8 - t * 16), 14);
        });
    }
    for (const village of now.struck) add(650, (t) => sparks(VILLAGES[village], ROOF, t));
}

function drawEffects(time) {
    effects = effects.filter((e) => time - e.from < e.last);
    for (const e of effects) {
        ctx.save();
        e.paint(clamp((time - e.from) / e.last, 0, 1));
        ctx.restore();
    }
}

function sparks(x, y, t) {
    const out = still.matches ? 0.5 : 1 - (1 - t) ** 2;
    ctx.globalAlpha = 1 - t;
    for (let i = 0; i < 14; i++) {
        const turn = Math.PI * (1 + (i + 0.5) / 14);
        const far = 44 * out * (0.5 + speckle(i) * 0.6);
        ctx.fillStyle = i % 2 ? '#ffb43c' : '#ff7a3c';
        disc(ctx, x + Math.cos(turn) * far, y + Math.sin(turn) * far, 2.6 * (1 - t * 0.5));
    }
}

function lettering(text, x, y, size) {
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 4;
    ctx.strokeStyle = 'rgba(10, 10, 30, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff6dc';
    ctx.fillText(text, x, y);
}

function drawBanner(time) {
    if (!banner) return;
    const t = (time - banner.from) / 2000;
    if (t >= 1) {
        banner = null;
        return;
    }
    ctx.globalAlpha = Math.min(1, 3 - t * 3);
    lettering(banner.text, WIDTH / 2, HEIGHT / 2, 28);
    ctx.globalAlpha = 1;
}
