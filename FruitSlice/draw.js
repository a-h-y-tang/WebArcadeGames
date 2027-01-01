// Fruit Slice: the picture. Reads a run and never changes one.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const LOOKS = {
    morning: { sky: ['#6f9fce', '#fbe6c2'], sun: [110, 190, '#fff4d0'], hills: ['#a3adb0', '#93a577'], ground: '#5f7d3a' },
    day: { sky: ['#3f8ccb', '#d3ecf0'], sun: [500, 90, '#fffbe0'], hills: ['#94b6ad', '#8fab68'], ground: '#64863a' },
    evening: { sky: ['#547fb2', '#ffd497'], sun: [490, 230, '#fff0b8'], hills: ['#a1949a', '#99925c'], ground: '#6b7436' },
    dusk: { sky: ['#484c86', '#ef9f82'], sun: [120, 290, '#ffe0a6'], hills: ['#77648a', '#6d6b5c'], ground: '#4f6038' },
};

/** The same "random" number for the same n, so that scenery stays where it is. */
const speckle = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function draw(run, time) {
    const scale = canvas.width / W;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sceneryFor(run.orchard), 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBanner(run, time);
    for (const t of run.things) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.angle);
        drawThing(t.kind, t.r);
        ctx.restore();
    }
    drawEffects(time);
    drawBlade(time);
}

function disc(c, x, y, rx, ry = rx, turn = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
}

// ---------------------------------------------------------------------------
// Scenery: painted once for each orchard and size
// ---------------------------------------------------------------------------

const scenery = document.createElement('canvas');
let sceneryKey = '';

function sceneryFor(orchard) {
    const key = [orchard, canvas.width].join();
    if (key !== sceneryKey) {
        sceneryKey = key;
        scenery.width = canvas.width;
        scenery.height = canvas.height;
        const c = scenery.getContext('2d');
        c.scale(canvas.width / W, canvas.width / W);
        paintScenery(c, ORCHARDS[orchard]);
    }
    return scenery;
}

function paintScenery(c, { look, trees, fruits }) {
    const { sky, sun: [sunX, sunY, light], hills, ground } = LOOKS[look];
    const fade = c.createLinearGradient(0, 0, 0, H - 80);
    fade.addColorStop(0, sky[0]);
    fade.addColorStop(1, sky[1]);
    c.fillStyle = fade;
    c.fillRect(0, 0, W, H);
    c.fillStyle = light;
    for (const [r, alpha] of [[70, 0.15], [46, 0.2], [26, 1]]) {
        c.globalAlpha = alpha;
        disc(c, sunX, sunY, r);
    }
    c.globalAlpha = 1;
    hills.forEach((colour, i) => {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(0, H);
        for (let x = 0; x <= W; x += 10) c.lineTo(x, 430 + i * 40 + Math.sin(x / 95 + i * 2) * 22 + Math.sin(x / 37 + i) * 6);
        c.lineTo(W, H);
        c.fill();
    });
    // Two rows of trees, and the grass in front that the fruit comes up from.
    for (const [row, size, count] of [[520, 0.7, 9], [558, 1, 6]]) {
        for (let i = 0; i <= count; i++) {
            c.save();
            c.translate((i + (row > 530 ? 0.5 : 0)) * (W / count) + (speckle(i + row) - 0.5) * 14, row);
            c.scale(size, size);
            TREES[trees](c, FRUITS[fruits[i % fruits.length]].juice, i + row);
            c.restore();
        }
    }
    c.fillStyle = ground;
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) c.lineTo(x, 560 + Math.sin(x / 70) * 5);
    c.lineTo(W, H);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 210, 0.25)';
    c.lineWidth = 1.5;
    for (let i = 0; i < 90; i++) {
        const x = speckle(i) * W;
        const y = 574 + speckle(i + 0.5) * 24;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + (speckle(i + 0.2) - 0.5) * 6, y - 8);
        c.stroke();
    }
}

/** Fruit among the leaves, always in the same places. */
function dots(c, colour, n, wide, top, tall) {
    c.fillStyle = colour;
    for (let i = 0; i < 7; i++) disc(c, (speckle(n * 9 + i) - 0.5) * wide, top + speckle(n * 9 + i + 0.5) * tall, 3.2);
}

const TREES = {
    round(c, colour, n) {
        c.fillStyle = '#6a4a2c';
        c.fillRect(-5, -42, 10, 50);
        c.fillStyle = '#41662f';
        for (const [x, y, r] of [[-20, -52, 22], [20, -52, 22], [0, -72, 27]]) disc(c, x, y, r);
        c.fillStyle = '#54803b';
        for (const [x, y, r] of [[-18, -58, 15], [14, -60, 14], [-2, -80, 17]]) disc(c, x, y, r);
        dots(c, colour, n, 62, -84, 44);
    },
    olive(c, colour, n) {
        c.strokeStyle = '#6b5a45';
        c.lineCap = 'round';
        for (const [x, width] of [[-14, 6], [0, 9], [15, 6]]) {
            c.lineWidth = width;
            c.beginPath();
            c.moveTo(0, 6);
            c.quadraticCurveTo(-5, -22, x, -48);
            c.stroke();
        }
        c.fillStyle = '#71855e';
        for (const [x, y, r] of [[-26, -52, 17], [0, -64, 21], [26, -52, 17]]) disc(c, x, y, r * 1.2, r * 0.9);
        c.fillStyle = '#8fa379';
        for (const [x, y, r] of [[-28, -57, 9], [-2, -71, 12], [23, -57, 9]]) disc(c, x, y, r * 1.3, r * 0.8);
        dots(c, colour, n, 66, -74, 30);
    },
    palm(c, colour) {
        c.strokeStyle = '#7d6142';
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(0, 8);
        c.quadraticCurveTo(6, -40, 0, -88);
        c.stroke();
        c.lineCap = 'round';
        c.lineWidth = 5;
        for (let i = 0; i < 7; i++) {
            const a = Math.PI + (i * Math.PI) / 6;
            c.strokeStyle = i % 2 ? '#4d7838' : '#3d6430';
            c.beginPath();
            c.moveTo(0, -88);
            c.quadraticCurveTo(Math.cos(a) * 26, -94 + Math.sin(a) * 30, Math.cos(a) * 46, -72 + Math.sin(a) * 30);
            c.stroke();
        }
        c.fillStyle = colour;
        for (const [x, y] of [[-7, -80], [7, -80], [-4, -73], [5, -72], [0, -66]]) disc(c, x, y, 3.4);
    },
    vine(c, colour, n) {
        c.fillStyle = '#6a4a2c';
        c.fillRect(-3, -40, 6, 48);
        c.fillRect(-46, -42, 92, 4);
        for (let i = 0; i < 9; i++) {
            c.fillStyle = i % 2 ? '#4f7c39' : '#41692f';
            disc(c, -42 + i * 10.5, -44 + (speckle(n + i) - 0.5) * 12, 11);
        }
        c.fillStyle = colour;
        for (const x of [-26, 0, 26]) for (const [dx, dy] of [[-4, 0], [4, 0], [0, 6]]) disc(c, x + dx, -32 + dy, 4);
    },
};

// ---------------------------------------------------------------------------
// The fruit and the stones, each about its own middle
// ---------------------------------------------------------------------------

/** A colour lit from the upper left. */
function lit(r, light, dark) {
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    return g;
}

function stalk(r, long = 8) {
    ctx.strokeStyle = '#5b4222';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r + 3);
    ctx.lineTo(3, -r - long + 3);
    ctx.stroke();
}

function leaf(x, y, size, turn) {
    ctx.fillStyle = '#4f8a3a';
    disc(ctx, x, y, size, size * 0.45, turn);
}

const BUNCH = [[-0.55, -0.4], [0, -0.48], [0.55, -0.4], [-0.3, 0], [0.3, 0], [0, 0.35], [-0.62, 0.02], [0.62, 0.02], [0, 0.7]];

const SHAPES = {
    grape(r) {
        stalk(r, 4);
        leaf(r * 0.35, -r * 0.85, r * 0.42, -0.4);
        for (const [x, y] of BUNCH) {
            ctx.save();
            ctx.translate(x * r, y * r);
            ctx.fillStyle = lit(r * 0.33, '#c79bea', '#642f94');
            disc(ctx, 0, 0, r * 0.33);
            ctx.restore();
        }
    },
    fig(r) {
        stalk(r);
        ctx.fillStyle = lit(r, '#a46fae', '#4a2456');
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.bezierCurveTo(r * 0.35, -r * 0.6, r, -r * 0.35, r * 0.95, r * 0.25);
        ctx.bezierCurveTo(r * 0.9, r * 1.15, -r * 0.9, r * 1.15, -r * 0.95, r * 0.25);
        ctx.bezierCurveTo(-r, -r * 0.35, -r * 0.35, -r * 0.6, 0, -r);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 230, 255, 0.25)';
        ctx.lineWidth = 1.5;
        for (const x of [-0.45, 0, 0.45]) {
            ctx.beginPath();
            ctx.moveTo(x * r * 0.3, -r * 0.7);
            ctx.quadraticCurveTo(x * r * 1.5, 0, x * r, r * 0.8);
            ctx.stroke();
        }
    },
    pomegranate(r) {
        ctx.fillStyle = '#a5261f';
        ctx.beginPath(); // the crown
        ctx.moveTo(-r * 0.3, -r * 0.8);
        for (const [x, y] of [[-0.34, -1.2], [-0.12, -1.02], [0, -1.24], [0.12, -1.02], [0.34, -1.2], [0.3, -0.8]]) ctx.lineTo(x * r, y * r);
        ctx.fill();
        ctx.fillStyle = lit(r, '#f58a6a', '#b0202a');
        disc(ctx, 0, 0, r, r * 0.95);
    },
    olive(r) {
        stalk(r, 5);
        ctx.fillStyle = lit(r, '#d3dd86', '#68792c');
        disc(ctx, 0, 0, r * 0.82, r);
    },
    date(r) {
        ctx.fillStyle = '#d9b36a';
        disc(ctx, 0, -r * 0.92, r * 0.36, r * 0.2);
        ctx.fillStyle = lit(r, '#c98646', '#5f2f12');
        disc(ctx, 0, 0, r * 0.68, r);
        ctx.strokeStyle = 'rgba(50, 20, 5, 0.35)';
        ctx.lineWidth = 1.5;
        for (const x of [-0.25, 0.2]) {
            ctx.beginPath();
            ctx.moveTo(x * r, -r * 0.6);
            ctx.quadraticCurveTo(x * r * 2, 0, x * r, r * 0.65);
            ctx.stroke();
        }
    },
    sycomore(r) {
        stalk(r, 6);
        ctx.fillStyle = lit(r, '#ffd0a0', '#cf6c3c');
        disc(ctx, 0, 0, r, r * 0.92);
        ctx.fillStyle = '#8c4022';
        disc(ctx, 0, r * 0.7, r * 0.16, r * 0.1);
    },
    apple(r) {
        stalk(r * 0.85);
        leaf(r * 0.34, -r * 0.95, r * 0.34, -0.5);
        ctx.fillStyle = lit(r, '#ffe08a', '#dd9a1f');
        disc(ctx, -r * 0.3, 0, r * 0.7, r * 0.92);
        disc(ctx, r * 0.3, 0, r * 0.7, r * 0.92);
    },
    melon(r) {
        ctx.fillStyle = lit(r, '#86c05a', '#2f6b2f');
        disc(ctx, 0, 0, r, r * 0.92);
        ctx.strokeStyle = 'rgba(20, 60, 25, 0.55)';
        ctx.lineWidth = 4;
        for (const x of [-0.66, -0.24, 0.24, 0.66]) {
            ctx.beginPath();
            ctx.moveTo(x * r * 0.4, -r * 0.84);
            ctx.quadraticCurveTo(x * r * 1.7, 0, x * r * 0.4, r * 0.84);
            ctx.stroke();
        }
    },
};

const ROCK = [1, 0.9, 1.02, 0.88, 1, 0.94, 0.86, 1.03, 0.92];

/** Grey and angular with a pale rim, so that it is never taken for a fruit, even without colour. */
function drawStone(r) {
    const corner = (i, size) => {
        const a = (i / ROCK.length) * Math.PI * 2;
        return [Math.cos(a) * r * ROCK[i % ROCK.length] * size, Math.sin(a) * r * ROCK[i % ROCK.length] * size];
    };
    ctx.beginPath();
    ROCK.forEach((_, i) => ctx.lineTo(...corner(i, 1)));
    ctx.closePath();
    ctx.fillStyle = lit(r, '#8b8f96', '#3a3d44');
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f3efe4';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 20, 26, 0.6)';
    ctx.lineWidth = 2;
    for (const [a, b] of [[1, 5], [3, 7]]) {
        ctx.beginPath();
        ctx.moveTo(...corner(a, 0.8));
        ctx.lineTo(r * 0.1, -r * 0.05);
        ctx.lineTo(...corner(b, 0.55));
        ctx.stroke();
    }
}

function drawThing(kind, r) {
    if (kind === 'stone') drawStone(r);
    else SHAPES[kind](r);
}

// ---------------------------------------------------------------------------
// What happened just now: each effect is drawn from its age, and then forgotten
// ---------------------------------------------------------------------------

const HALVES_MS = 900;
const DROPS_MS = 500;
const WORDS_MS = 800;
const BLADE_MS = 160;
const BANNER_MS = 1800;

let effects = [];             // { type, from, lasts, ... }
let bladePath = [];           // { x, y, from, first }
let banner = null;            // { text, from }

function clearEffects() {
    effects = [];
    bladePath = [];
    banner = null;
}

function showBanner(text, time) {
    banner = { text, from: time };
}

function showBlade({ x, y }, time, first = false) {
    bladePath.push({ x, y, from: time, first });
}

/** `way` is the direction of the stroke. */
function showCut({ cut, stone }, way, time) {
    for (const t of cut) {
        effects.push({ type: 'halves', from: time, lasts: HALVES_MS, way, ...t });
        if (!calm.matches) effects.push({ type: 'drops', from: time, lasts: DROPS_MS, x: t.x, y: t.y, r: t.r, colour: FRUITS[t.kind].juice });
        effects.push({ type: 'words', from: time, lasts: WORDS_MS, x: t.x, y: t.y - t.r, text: `+${t.points}`, colour: '#fff' });
        if (t.combo > 1) {
            effects = effects.filter((e) => e.type !== 'combo'); // the count goes up in one place, not in many
            effects.push({ type: 'combo', from: time, lasts: WORDS_MS, text: `${t.combo} in one stroke!` });
        }
    }
    if (stone) effects.push({ type: 'drops', from: time, lasts: DROPS_MS, x: stone.x, y: stone.y, r: stone.r, colour: '#fff3c0' });
}

function showDropped(dropped, time) {
    for (const t of dropped) effects.push({ type: 'words', from: time, lasts: WORDS_MS * 1.5, x: clamp(t.x, 60, W - 60), y: H - 30, text: 'Dropped!', colour: '#ffb3a1' });
}

const EFFECTS = {
    /** The two halves go on as the fruit was going, a little apart. */
    halves({ kind, r, x, y, vx, vy, angle, way }, age) {
        const s = age * (HALVES_MS / 1000);
        ctx.globalAlpha = clamp(3 - age * 3, 0, 1);
        for (const side of [-1, 1]) {
            const apart = side * (4 + 90 * s);
            ctx.save();
            ctx.translate(x + vx * s - Math.sin(way) * apart, y + vy * 0.4 * s + (GRAVITY * s * s) / 2 + Math.cos(way) * apart);
            ctx.rotate(way + side * s * 2);
            ctx.beginPath();
            ctx.rect(-r * 1.5, side > 0 ? 0 : -r * 1.5, r * 3, r * 1.5);
            ctx.clip();
            ctx.save();
            ctx.rotate(angle - way);
            drawThing(kind, r);
            ctx.restore();
            ctx.fillStyle = FRUITS[kind].flesh;
            disc(ctx, 0, 0, r * 0.86, r * 0.28);
            ctx.restore();
        }
    },
    drops({ x, y, r, colour }, age) {
        const s = age * (DROPS_MS / 1000);
        ctx.globalAlpha = 1 - age;
        ctx.fillStyle = colour;
        for (let i = 0; i < 12; i++) {
            const a = (i + speckle(i + x)) * (Math.PI / 6);
            const speed = 90 + speckle(i + y) * 190;
            disc(ctx, x + Math.cos(a) * (r * 0.4 + speed * s), y + Math.sin(a) * (r * 0.4 + speed * s) + 300 * s * s, 2 + speckle(i) * 3);
        }
    },
    words({ x, y, text, colour }, age) {
        ctx.globalAlpha = clamp(2 - age * 2, 0, 1);
        ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
        const half = ctx.measureText(text).width / 2;
        label(text, clamp(x, half + 8, W - half - 8), Math.max(24, y) - (calm.matches ? 0 : age * 30), colour);
    },
    combo({ text }, age) {
        ctx.globalAlpha = clamp(2 - age * 2, 0, 1);
        ctx.font = '700 30px Georgia, serif';
        label(text, W / 2, 50, '#ffe27a');
    },
};

function label(text, x, y, colour) {
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(24, 30, 14, 0.75)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

function drawEffects(time) {
    effects = effects.filter((e) => time - e.from < e.lasts);
    for (const e of effects) {
        ctx.save();
        EFFECTS[e.type](e, (time - e.from) / e.lasts);
        ctx.restore();
    }
}

/** A streak that is widest at the blade and thins out behind it. */
function drawBlade(time) {
    bladePath = bladePath.filter((p) => time - p.from < BLADE_MS);
    ctx.lineCap = 'round';
    for (const [colour, width] of [['rgba(40, 60, 30, 0.45)', 12], ['#fdfbe9', 7]]) {
        ctx.strokeStyle = colour;
        for (let i = 1; i < bladePath.length; i++) {
            if (bladePath[i].first) continue;
            ctx.lineWidth = Math.max(1, width * (1 - (time - bladePath[i].from) / BLADE_MS));
            ctx.beginPath();
            ctx.moveTo(bladePath[i - 1].x, bladePath[i - 1].y);
            ctx.lineTo(bladePath[i].x, bladePath[i].y);
            ctx.stroke();
        }
    }
}

function drawBanner(run, time) {
    if (!banner) return;
    const age = (time - banner.from) / BANNER_MS;
    if (age >= 1) { banner = null; return; }
    ctx.save();
    ctx.globalAlpha = clamp(4 - age * 4, 0, 1);
    ctx.font = '700 34px Georgia, serif';
    label(banner.text, W / 2, 210, '#fffbe6');
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    label(`Cut ${ORCHARDS[run.orchard].goal} to fill the basket`, W / 2, 244, '#fffbe6');
    ctx.restore();
}
