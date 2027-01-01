// Honey out of the Rock: the picture. It reads the state of the game and never
// changes it. Everything in the air is drawn with its front towards +x.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------------------
// The ground: one square tile for each meadow, repeated in every direction
// ---------------------------------------------------------------------------

const TILE = 1000;              // in units of the world
const MAX_TILE_SCALE = 2;       // a sharper one would take too much memory
const FADE_TIME = 1;            // one meadow turns into the next over this long
const tiles = new Map();        // meadow → { scale, image }, the last two used

/** Random numbers for the ground only, so that drawing never changes the game. */
function groundRandom(seed) {
    let s = seed * 7919 + 17;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function paintTile(number, scale) {
    const { look } = MEADOWS[number];
    const image = document.createElement('canvas');
    image.width = image.height = Math.round(TILE * scale);
    const g = image.getContext('2d');
    g.scale(image.width / TILE, image.height / TILE);
    const rnd = groundRandom(number + 1);
    const pick = (list) => list[Math.floor(rnd() * list.length)];

    /** Calls paint at a point, and again over the far edge if it reaches past this one. */
    const at = (x, y, size, paint) => {
        for (const dx of [-TILE, 0, TILE]) {
            for (const dy of [-TILE, 0, TILE]) {
                const [px, py] = [x + dx, y + dy];
                if (px < -size || py < -size || px > TILE + size || py > TILE + size) continue;
                g.save();
                g.translate(px, py);
                paint();
                g.restore();
            }
        }
    };
    const scatter = (count, size, paint) => {
        for (let i = 0; i < count; i++) {
            const made = paint(rnd());
            at(rnd() * TILE, rnd() * TILE, size, made);
        }
    };
    const disc = (x, y, r, colour) => {
        g.fillStyle = colour;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
    };

    g.fillStyle = look.ground;
    g.fillRect(0, 0, TILE, TILE);
    scatter(26, 130, (r) => () => {
        g.scale(1, 0.7);
        disc(0, 0, 50 + r * 80, look.patch);
    });
    scatter(420, 8, (r) => () => { // blades of grass, or ripples in the dust
        g.strokeStyle = r < 0.5 ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.10)';
        g.lineWidth = 1.5;
        g.rotate(r * 3);
        g.beginPath();
        g.moveTo(-4, 0);
        g.quadraticCurveTo(0, -3, 5, -1);
        g.stroke();
    });

    const flower = (colour, r) => () => {
        for (let i = 0; i < 5; i++) {
            const a = (i * Math.PI * 2) / 5;
            disc(Math.cos(a) * r, Math.sin(a) * r, r * 0.72, colour);
        }
        disc(0, 0, r * 0.6, '#d9a832');
    };
    const blooms = (count, colours) => scatter(count, 12, (r) => flower(pick(colours), 2.2 + r * 2.4));

    const [first, second, third] = look.colours;
    if (look.plants === 'flowers') {
        for (let i = 0; i < 26; i++) { // in drifts, as wild flowers grow
            const [cx, cy, colour] = [rnd() * TILE, rnd() * TILE, pick(look.colours)];
            for (let n = 0; n < 9; n++) {
                at(cx + (rnd() - 0.5) * 130, cy + (rnd() - 0.5) * 90, 12, flower(colour, 2.4 + rnd() * 2.6));
            }
        }
    } else if (look.plants === 'rows') {
        for (let y = 25; y < TILE; y += 50) {
            for (let x = 0; x < TILE; x += 12) {
                const [r, colour] = [6 + rnd() * 5, rnd() < 0.5 ? first : second];
                at(x, y + (rnd() - 0.5) * 7, 14, () => { disc(1, 3, r, 'rgba(0, 0, 0, 0.16)'); disc(0, 0, r, colour); });
            }
        }
        scatter(150, 5, (r) => () => disc(0, 0, 2 + r * 2, third));
    } else if (look.plants === 'trees') {
        scatter(24, 70, (r) => {
            const size = 24 + r * 20;
            const leaves = Array.from({ length: 9 }, (_, i) => [Math.cos(i * 0.7) * size * 0.55, Math.sin(i * 0.7) * size * 0.55, size * (0.4 + rnd() * 0.15)]);
            const fruit = Array.from({ length: 6 }, () => [(rnd() - 0.5) * size * 1.4, (rnd() - 0.5) * size * 1.4]);
            return () => {
                disc(7, 9, size, 'rgba(0, 0, 0, 0.2)');
                for (const [x, y, l] of leaves) disc(x, y, l, first);
                for (const [x, y, l] of leaves) disc(x * 0.7 - 2, y * 0.7 - 3, l * 0.7, second);
                for (const [x, y] of fruit) disc(x, y, 2.6, third);
            };
        });
        blooms(50, ['#e8e2cf', third]);
    } else if (look.plants === 'river') {
        const middle = (y) => 500 + Math.sin((y / TILE) * Math.PI * 4) * 60;
        const bank = (wide, colour) => {
            g.strokeStyle = colour;
            g.lineWidth = wide;
            g.beginPath();
            for (let y = -200; y <= TILE + 200; y += 10) g.lineTo(middle(y), y); // well past the edges, to meet itself
            g.stroke();
        };
        bank(190, second);
        bank(150, first);
        bank(60, 'rgba(255, 255, 255, 0.07)');
        for (let i = 0; i < 90; i++) { // reeds on both banks
            const y = rnd() * TILE;
            const x = middle(y) + (i % 2 ? 86 : -86) + (rnd() - 0.5) * 16;
            const r = 4 + rnd() * 5;
            at(x, y, 12, () => disc(0, 0, r, second));
        }
        for (let i = 0; i < 90; i++) { // flowers on dry land only
            const y = rnd() * TILE;
            at((middle(y) + 120 + rnd() * (TILE - 240)) % TILE, y, 12, flower(pick([third, '#d9c36a']), 2.2 + rnd() * 2.4));
        }
    } else {
        scatter(44, 50, (r) => {
            const size = 12 + r * 30;
            const edge = Array.from({ length: 8 }, (_, i) => [(i * Math.PI) / 4, size * (0.8 + rnd() * 0.3)]);
            const outline = (k, colour) => {
                g.fillStyle = colour;
                g.beginPath();
                for (const [a, d] of edge) g.lineTo(Math.cos(a) * d * k, Math.sin(a) * d * k);
                g.fill();
            };
            return () => {
                g.save();
                g.translate(6, 8);
                outline(1, 'rgba(0, 0, 0, 0.22)');
                g.restore();
                outline(1, second);
                g.translate(-2, -3);
                outline(0.78, first);
                if (r > 0.55) { g.rotate(r * 6); g.fillStyle = third; g.fillRect(-size * 0.5, -2, size, 4); } // honey in a cleft
            };
        });
        blooms(60, [third, '#e9dfc9']);
    }
    return image;
}

function tileFor(number) {
    const scale = Math.min(canvas.width / view.w, MAX_TILE_SCALE);
    let tile = tiles.get(number);
    if (!tile || Math.abs(tile.scale - scale) > 0.01) tile = { scale, image: paintTile(number, scale) };
    tiles.delete(number);
    tiles.set(number, tile); // the newest last
    while (tiles.size > 2) tiles.delete(tiles.keys().next().value);
    return tile.image;
}

function drawGround(number) {
    const image = tileFor(number);
    const mod = (v) => ((v % TILE) + TILE) % TILE;
    for (let x = -mod(bee.x - view.w / 2); x < view.w; x += TILE) {
        // A little too large, or hairlines show where tiles meet.
        for (let y = -mod(bee.y - view.h / 2); y < view.h; y += TILE) ctx.drawImage(image, x, y, TILE + 0.6, TILE + 0.6);
    }
}

// ---------------------------------------------------------------------------
// Wings
// ---------------------------------------------------------------------------

const OUTLINE = 'rgba(28, 18, 8, 0.85)';

function oval(x, y, rx, ry, fill, tilt = 0, outline = OUTLINE) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (!outline) return;
    ctx.strokeStyle = outline;
    ctx.stroke();
}

/** A pair of wings with their roots at x, swept back, beating with flap from 0 to 1. */
function wings(x, long, wide, sweep, flap, fill = 'rgba(240, 248, 255, 0.72)') {
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(x, side * 2);
        ctx.rotate(side * (Math.PI / 2 + sweep + flap * 0.3));
        oval(long / 2, 0, long / 2, wide * (0.75 + flap * 0.25), fill, 0, 'rgba(40, 50, 60, 0.55)');
        ctx.restore();
    }
}

/** A tail with bands across it, from x back to x - long. */
function banded(x, long, wide, fill, band, count) {
    oval(x - long / 2, 0, long / 2, wide, fill);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = band;
    for (let i = 0; i < count; i++) ctx.fillRect(x - (long * (i + 0.75)) / count, -wide, long / count / 2.2, wide * 2);
    ctx.restore();
}

function feelers(x, long) {
    ctx.strokeStyle = OUTLINE;
    ctx.beginPath();
    for (const side of [-1, 1]) {
        ctx.moveTo(x, side * 1.5);
        ctx.quadraticCurveTo(x + long * 0.6, side * 2, x + long, side * long * 0.7);
    }
    ctx.stroke();
}

function drawHoneybee(size, flap) {
    ctx.save();
    ctx.scale(size / 16, size / 16);
    ctx.lineWidth = 1.2;
    banded(0, 17, 7, '#f6b526', '#4a2c10', 3);
    wings(2, 17, 5, 0.35, flap);
    oval(4, 0, 6.5, 6.5, '#d9962a');
    oval(11, 0, 4, 4.5, '#5a3714');
    feelers(13, 6);
    ctx.restore();
}

const FOE_ART = {
    wasp(flap) {
        banded(-3, 18, 5, '#f4e04a', '#1d1a14', 4);
        wings(1, 19, 3.6, 0.6, flap);
        oval(2, 0, 5.5, 5, '#26221a');
        oval(9.5, 0, 3.4, 4.2, '#f4e04a');
        feelers(11, 6);
    },
    hornet(flap) {
        banded(-3, 21, 7.5, '#a3401c', '#f0c53c', 2);
        wings(2, 22, 4.6, 0.6, flap, 'rgba(232, 190, 130, 0.75)');
        oval(4, 0, 7, 6.5, '#7c2e14');
        oval(12.5, 0, 4.6, 5.6, '#d9822e');
        feelers(15, 7);
    },
    robberfly(flap) {
        ctx.beginPath(); // long legs
        for (const side of [-1, 1]) {
            for (const x of [-2, 3, 8]) { ctx.moveTo(x, side * 4); ctx.lineTo(x + 4, side * 11); ctx.lineTo(x, side * 15); }
        }
        ctx.strokeStyle = OUTLINE;
        ctx.stroke();
        banded(-3, 24, 4, '#b9b3a6', '#4a463f', 5);
        wings(1, 20, 3.8, 0.95, flap, 'rgba(210, 205, 195, 0.75)');
        oval(4, 0, 7, 6, '#6a655b');
        oval(12, 0, 4, 5.8, '#a4332a');
    },
    dragonfly(flap) {
        banded(-2, 30, 2.8, '#2fb5d8', '#14506a', 6);
        wings(6, 27, 3.8, -0.1, flap, 'rgba(206, 242, 250, 0.72)');
        wings(1, 25, 4.4, 0.22, 1 - flap, 'rgba(206, 242, 250, 0.72)');
        oval(4, 0, 7, 4.8, '#1f86a8');
        oval(12.5, 0, 4.2, 5.6, '#7ed6a4');
    },
    beeeater(flap) {
        ctx.fillStyle = '#1f8f86'; // tail
        ctx.strokeStyle = OUTLINE;
        ctx.beginPath();
        ctx.moveTo(-8, -4); ctx.lineTo(-26, -5); ctx.lineTo(-32, 0); ctx.lineTo(-26, 5); ctx.lineTo(-8, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        const span = 20 + flap * 9;
        for (const side of [-1, 1]) {
            ctx.fillStyle = '#b5582a';
            ctx.beginPath();
            ctx.moveTo(9, side * 3);
            ctx.quadraticCurveTo(8, side * span * 0.7, -4, side * span);
            ctx.quadraticCurveTo(-6, side * span * 0.5, -8, side * 3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
        oval(0, 0, 13, 6, '#2aa79c');
        ctx.fillStyle = '#1b1a18'; // beak
        ctx.beginPath();
        ctx.moveTo(16, -2); ctx.lineTo(29, 0); ctx.lineTo(16, 2);
        ctx.fill();
        oval(13, 0, 5.4, 5, '#f3cf45');
        oval(14, 0, 1.6, 4.8, '#1b1a18', 0, null);
    },
};

function shadow(x, y, size) {
    oval(x + 10, y + 16, size, size * 0.6, 'rgba(10, 14, 6, 0.26)', 0, null);
}

/** Draws something that flies, at its place in the world. */
function flying(o, heading, paint) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(heading);
    paint();
    ctx.restore();
}

// ---------------------------------------------------------------------------
// Markers and words
// ---------------------------------------------------------------------------

/** An arrow at the edge of the board, pointing at something out of sight. */
function edgeArrow(o, colour) {
    const [dx, dy] = [o.x - bee.x, o.y - bee.y];
    const k = Math.min((view.w / 2 - 16) / Math.abs(dx || 1e-6), (view.h / 2 - 16) / Math.abs(dy || 1e-6));
    ctx.save();
    ctx.translate(bee.x + dx * k, bee.y + dy * k);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.beginPath();
    ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.strokeStyle = 'rgba(20, 16, 8, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
}

function words(text, x, y, size, colour) {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size / 5;
    ctx.strokeStyle = 'rgba(24, 18, 8, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
}

// ---------------------------------------------------------------------------
// The young bees already found fly behind, along the way the bee has come
// ---------------------------------------------------------------------------

const TRAIL_GAP = 4;            // units between the points kept
const FOLLOW_GAP = 5;           // points between one young bee and the next
let trail = [];

function keepTrail() {
    const last = trail[trail.length - 1];
    const moved = last ? Math.hypot(bee.x - last.x, bee.y - last.y) : Infinity;
    if (moved > 60) trail = []; // a new game
    if (moved < TRAIL_GAP) return;
    trail.push({ x: bee.x, y: bee.y, heading: bee.heading });
    if (trail.length > FOLLOW_GAP * (YOUNG_PER_MEADOW + 2)) trail.shift();
}

// ---------------------------------------------------------------------------

/** now is in milliseconds, for the beating of wings. */
function draw(now) {
    const scale = canvas.width / view.w;
    const flap = (rate, shift = 0) => 0.5 + 0.5 * Math.sin(now * rate + shift);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    const fading = state !== 'idle' && banner > BANNER_TIME - FADE_TIME && tiles.has(meadow - 1);
    if (fading) {
        drawGround(meadow - 1);
        ctx.globalAlpha = (BANNER_TIME - banner) / FADE_TIME;
    }
    drawGround(meadow);
    ctx.globalAlpha = 1;

    // From here on, in the units and places of the world.
    ctx.translate(view.w / 2 - bee.x, view.h / 2 - bee.y);
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';

    const around = [];
    for (const y of young) {
        if (!inView(y, 20)) { around.push([y, '#fff6cf']); continue; }
        const grow = Math.min(1, y.age / 0.4);
        shadow(y.x, y.y, 9 * grow);
        const ring = 15 + flap(0.005) * 4;
        ctx.strokeStyle = 'rgba(255, 246, 207, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(y.x, y.y, ring * grow, 0, Math.PI * 2);
        ctx.stroke();
        flying(y, Math.sin(y.age * 1.6) * 0.5 + Math.PI / 2, () => drawHoneybee(11 * grow, flap(0.05)));
    }

    for (const f of foes) {
        if (!inView(f, 36)) {
            if (!f.leaving) around.push([f, '#ff8a70']);
            continue;
        }
        shadow(f.x, f.y, 15);
        flying(f, f.heading, () => {
            ctx.lineWidth = 1.2;
            ctx.scale(1.1, 1.1);
            FOE_ART[f.kind](flap(f.kind === 'beeeater' ? 0.014 : 0.06, f.x));
            if (!f.leaving) return;
            for (let i = 0; i < 7; i++) oval(6 - i * 4, ((i * 5) % 9) - 4, 2, 2, '#ffd84a', 0, null); // dusted
        });
    }

    for (const g of gusts) {
        ctx.save();
        ctx.translate(g.x, g.y);
        oval(0, 0, 8, 8, 'rgba(30, 40, 60, 0.45)', 0, null);
        ctx.rotate(g.age * 9);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 5.5, 0, Math.PI * 1.2);
        ctx.arc(1, 1, 2, Math.PI * 1.2, Math.PI * 2.1);
        ctx.stroke();
        ctx.restore();
    }

    for (const p of pollen) {
        for (let i = 3; i >= 0; i--) {
            oval(p.x - p.vx * 0.012 * i, p.y - p.vy * 0.012 * i, 4.4 - i * 0.9, 4.4 - i * 0.9, '#ffe062', 0, i ? null : '#7a5208');
        }
    }

    keepTrail();
    if (state !== 'over') {
        for (let i = Math.min(brought, YOUNG_PER_MEADOW); i > 0; i--) {
            const spot = trail[trail.length - 1 - FOLLOW_GAP * (i + 1)];
            if (spot) flying(spot, spot.heading, () => drawHoneybee(7.5, flap(0.05, i)));
        }
        shadow(bee.x, bee.y, 14);
        if (bee.safe > 0) { // a ring that runs out with the time left
            ctx.strokeStyle = '#fff6cf';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(bee.x, bee.y, 28, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * bee.safe) / SAFE_TIME);
            ctx.stroke();
        }
        oval(bee.x, bee.y, 24, 24, 'rgba(255, 250, 225, 0.22)', 0, null);
        flying(bee, bee.heading, () => drawHoneybee(20, flap(0.06)));
    }

    for (const p of puffs) {
        const t = p.age / PUFF_TIME;
        ctx.globalAlpha = 1 - t * t;
        if (p.text) words(p.text, p.x, p.y - 20 - t * 20, 22, '#fff0a8');
        ctx.strokeStyle = p.big ? '#ffffff' : '#ffe062';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6 + (p.big ? 40 : 22) * t, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    for (const [o, colour] of around) edgeArrow(o, colour);

    if (state !== 'idle' && banner > 0) {
        ctx.globalAlpha = Math.min(1, banner / 0.6);
        words(MEADOWS[meadow].name, bee.x, bee.y - view.h * 0.3, 38, '#ffe9a3');
        words(`Send ${MEADOWS[meadow].quota} away to fly on`, bee.x, bee.y - view.h * 0.3 + 34, 19, '#ffffff');
        ctx.globalAlpha = 1;
    }
}
