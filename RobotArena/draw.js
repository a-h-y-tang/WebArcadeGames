// Dan's Rearguard: drawing only. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const TURN = Math.PI * 2;

/** Calls paint() with the origin moved to (x, y), turned and mirrored as asked. */
function at(c, x, y, paint, { angle = 0, flip = false, size = 1 } = {}) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(flip ? -size : size, size);
    paint(c);
    c.restore();
}

function oval(c, x, y, rx, ry, color, angle = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, TURN);
    c.fill();
}

function line(c, color, width, ...points) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
}

function shape(c, color, ...points) {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.fill();
}

// ---------------------------------------------------------------------------
// The ground, painted once for each place and size
// ---------------------------------------------------------------------------

const ground = document.createElement('canvas');
let groundKey = '';

function paintGround() {
    const { sand, rock } = PLACES[place];
    ground.width = canvas.width;
    ground.height = canvas.height;
    const c = ground.getContext('2d');
    c.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    // The same pebbles each time: a small repeatable sequence of its own.
    let seed = place * 977 + 13;
    const next = (n) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * n; };

    c.fillStyle = sand;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 16; i++) {
        oval(c, next(WIDTH), next(HEIGHT), 60 + next(90), 14 + next(22), i % 2 ? 'rgba(255, 244, 214, 0.13)' : 'rgba(110, 66, 26, 0.07)');
    }
    for (let i = 0; i < 26; i++) { // ripples in the sand
        const [x, y, w] = [next(WIDTH), next(HEIGHT), 16 + next(26)];
        c.strokeStyle = 'rgba(100, 62, 28, 0.16)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + w / 2, y - 6, x + w, y);
        c.stroke();
    }
    for (let i = 0; i < 60; i++) oval(c, next(WIDTH), next(HEIGHT), 1 + next(2), 1 + next(1.2), 'rgba(80, 50, 26, 0.28)');
    for (let i = 0; i < 9; i++) { // tufts of dry grass
        const [x, y] = [40 + next(WIDTH - 80), 40 + next(HEIGHT - 80)];
        for (const lean of [-6, -3, 0, 3, 6]) line(c, 'rgba(94, 104, 48, 0.5)', 1.4, [x, y], [x + lean, y - 8 + Math.abs(lean) / 2]);
    }

    // Rocks along the edge show where the field stops.
    c.fillStyle = rock;
    c.beginPath();
    c.rect(0, 0, WIDTH, HEIGHT);
    c.rect(EDGE - 2, EDGE - 2, WIDTH - EDGE * 2 + 4, HEIGHT - EDGE * 2 + 4);
    c.fill('evenodd');
    const boulder = (x, y) => {
        const r = 7 + next(4);
        oval(c, x, y + 2, r + 1, r * 0.8, 'rgba(40, 22, 10, 0.35)');
        oval(c, x, y, r, r * 0.8, rock);
        oval(c, x - 2, y - 2, r * 0.6, r * 0.4, 'rgba(255, 240, 214, 0.22)');
    };
    for (let x = 4; x < WIDTH; x += 15) { boulder(x, 6); boulder(x, HEIGHT - 7); }
    for (let y = 18; y < HEIGHT - 12; y += 14) { boulder(6, y); boulder(WIDTH - 6, y); }
}

// ---------------------------------------------------------------------------
// Beasts
// ---------------------------------------------------------------------------

const BEASTS = {
    scorpion(c, beast, now) {
        const step = Math.sin(now / 60 + beast.sway) * 1.6;
        const dark = '#5a2412';
        for (const side of [-1, 1]) {
            for (const [i, x] of [-4, 0, 4].entries()) line(c, dark, 1.8, [x, 0], [x + (i % 2 ? step : -step), side * 10]);
            line(c, dark, 2.4, [6, side * 3], [11, side * 7]);
            oval(c, 13, side * 7, 4, 2.6, '#8c3a1b', side * -0.4);
        }
        oval(c, 0, 0, 9, 5.5, '#8c3a1b');
        line(c, 'rgba(255, 214, 170, 0.45)', 1, [-3, -4], [-3, 4]);
        line(c, 'rgba(255, 214, 170, 0.45)', 1, [1, -4.5], [1, 4.5]);
        line(c, '#8c3a1b', 3.6, [-8, 0], [-13, -2], [-14, -7], [-9, -10]);
        oval(c, -8, -10, 2.4, 2, dark);
    },
    adder(c, beast, now) {
        const hurt = beast.hits < KINDS.adder.hits;
        const [skin, back] = hurt ? ['#a9b08a', '#6d7455'] : ['#5f7d36', '#2f4218'];
        oval(c, 0, 0, 12, 11, back);
        oval(c, 0, 0, 10, 9, skin);
        oval(c, 0, 0, 7, 6, back);
        oval(c, 0, 0, 5, 4.4, skin);
        const reach = 15 + Math.sin(now / 200 + beast.sway) * 1.5;
        line(c, back, 7.5, [2, 0], [reach, 0]);
        line(c, skin, 5, [2, 0], [reach, 0]);
        oval(c, reach, 0, 5.5, 4.2, skin);
        for (const side of [-1, 1]) oval(c, reach + 2, side * 2.2, 1, 1, '#1a1208');
        line(c, '#b3202a', 1.2, [reach + 5, 0], [reach + 9, 0]);
    },
    ostrich(c, beast, now) {
        const step = Math.sin(now / 55 + beast.sway) * 6;
        line(c, '#b87a62', 2.4, [-2, 4], [-3 + step, 10], [-1 + step, 16]);
        line(c, '#b87a62', 2.4, [2, 4], [3 - step, 10], [5 - step, 16]);
        oval(c, -11, -3, 5, 4, '#f6f1e4');
        oval(c, 0, 0, 11, 8, '#2c2628');
        oval(c, -3, 1, 6, 4, '#4a4144');
        line(c, '#cf937b', 3.6, [8, -3], [12, -10], [12, -18]);
        oval(c, 13, -20, 3.6, 2.8, '#cf937b');
        shape(c, '#8a5a38', [16, -21], [21, -19], [16, -18]);
        oval(c, 14, -20.5, 0.9, 0.9, '#111');
    },
    wolf(c, beast, now) {
        const step = Math.sin(now / 60 + beast.sway) * 4;
        const [fur, dark] = ['#5b616d', '#383d47'];
        for (const [x, way] of [[-7, 1], [-4, -1], [5, -1], [8, 1]]) line(c, dark, 2.8, [x, 2], [x + step * way, 11]);
        line(c, fur, 5, [-10, -1], [-17, -5]);
        oval(c, 0, -1, 12, 6.5, fur);
        oval(c, 2, 2, 8, 3, '#8f95a0');
        oval(c, 12, -6, 6, 5, fur);
        shape(c, fur, [15, -8], [22, -4], [14, -2]);
        shape(c, dark, [8, -9], [9, -15], [13, -10]);
        shape(c, dark, [12, -10], [14, -15], [16, -9]);
        oval(c, 14, -7, 1.3, 1.3, '#ffd23f');
    },
};
/** Seen from above, these two turn to face their way. The others are seen from the side. */
const FROM_ABOVE = { scorpion: true, adder: true };

function drawBeast(beast, now) {
    oval(ctx, beast.x, beast.y + (FROM_ABOVE[beast.kind] ? 3 : 13), beast.r + 2, FROM_ABOVE[beast.kind] ? beast.r : 4, 'rgba(50, 28, 10, 0.25)');
    const paint = (c) => BEASTS[beast.kind](c, beast, now);
    if (!FROM_ABOVE[beast.kind]) at(ctx, beast.x, beast.y, paint, { flip: beast.vx < 0 });
    else {
        const looking = beast.kind === 'adder' && !('life' in beast) ? [watchman.y - beast.y, watchman.x - beast.x] : [beast.vy, beast.vx];
        at(ctx, beast.x, beast.y, paint, { angle: Math.atan2(...looking) });
    }
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const ROBES = [['#7b5a8c', '#e8e2d6'], ['#2f7d86', '#f0c9a0'], ['#c2573a', '#5a3420']]; // robe and hair: elder, mother, child

function drawStraggler(one) {
    const bob = Math.sin(one.stride) * 1.2;
    ctx.strokeStyle = '#fff3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(one.x, one.y, 15, 0, TURN);
    ctx.stroke();
    ctx.setLineDash([]);
    at(ctx, one.x, one.y + bob, (c) => {
        if (one.look === 3) { // a lamb
            line(c, '#4b3a30', 2, [-4, 3], [-4, 8]);
            line(c, '#4b3a30', 2, [4, 3], [4, 8]);
            oval(c, 0, 0, 8, 5.5, '#fffaf0');
            oval(c, 8, -3, 3.4, 3, '#4b3a30');
            return;
        }
        const [robe, hair] = ROBES[one.look];
        shape(c, robe, [-3, -4], [3, -4], [7, 9], [-7, 9]);
        oval(c, 0, -7, 4.4, 4.6, hair);
        oval(c, 1, -6.6, 3, 3.3, '#c98d63');
        if (one.look === 0) {
            oval(c, 1.5, -3.6, 2.4, 2.4, hair);
            line(c, '#5d3b1c', 1.8, [8, -8], [8, 9]);
        }
        if (one.look === 1) shape(c, robe, [-5, -8], [0, -13], [4, -10], [-3, -2]);
    }, { flip: one.vx < 0, size: one.look === 2 ? 0.8 : 1 });
}

function drawWatchman(now) {
    const { x, y, aimX, aimY, safe } = watchman;
    oval(ctx, x, y + 11, 10, 4, 'rgba(50, 28, 10, 0.3)');
    if (safe > 0) { // a steady ring that shrinks away, not a flicker
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + TURN * Math.min(1, safe / SAFE_AFTER_FALL));
        ctx.stroke();
    }
    const walking = watchman.vx || watchman.vy;
    const step = walking ? Math.sin(now / 70) * 3 : 0;
    at(ctx, x, y, (c) => {
        line(c, '#5a3420', 3, [-3, 8], [-3 + step, 13]);
        line(c, '#5a3420', 3, [3, 8], [3 - step, 13]);
        shape(c, '#1d4f8f', [-4, -4], [4, -4], [8, 10], [-8, 10]);
        shape(c, '#ffffff', [-1.5, -4], [1.5, -4], [2.5, 10], [-2.5, 10]);
        line(c, '#d8a53a', 2, [-6, 3], [6, 3]);
        oval(c, 0, -8, 5.4, 5.6, '#ffffff');
        oval(c, 1.4, -7.4, 3.6, 4, '#b97a50');
        line(c, '#d8a53a', 1.8, [-5, -10], [5, -10]);
    }, { flip: aimX < 0 });
    line(ctx, '#b97a50', 3, [x, y - 1], [x + aimX * 10, y - 1 + aimY * 10]);
    line(ctx, '#3b2412', 1.6, [x + aimX * 10, y - 1 + aimY * 10], [x + aimX * 20, y - 1 + aimY * 20]);
    oval(ctx, x + aimX * 20, y - 1 + aimY * 20, 2.8, 2.8, '#3b2412');
}

// ---------------------------------------------------------------------------
// Night, wind and words
// ---------------------------------------------------------------------------

const dark = document.createElement('canvas');
dark.width = WIDTH; // its edges are soft, so it need not be sharp
dark.height = HEIGHT;

const LIGHT = 135; // how far he can see at night

function drawNight() {
    const c = dark.getContext('2d');
    c.globalCompositeOperation = 'copy';
    c.fillStyle = 'rgba(8, 10, 30, 0.86)';
    c.fillRect(0, 0, WIDTH, HEIGHT);
    c.globalCompositeOperation = 'destination-out';
    for (const [{ x, y }, r] of [[watchman, LIGHT], ...stragglers.map((s) => [s, 42])]) {
        const glow = c.createRadialGradient(x, y, r * 0.35, x, y, r);
        glow.addColorStop(0, 'rgba(0, 0, 0, 1)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = glow;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.drawImage(dark, 0, 0);
    for (const beast of beasts) { // eyes in the dark
        if (distance(beast, watchman) < LIGHT * 0.7) continue;
        const { x, y } = beast;
        oval(ctx, x - 3, y - 4, 1.8, 1.8, '#ffd23f');
        oval(ctx, x + 3, y - 4, 1.8, 1.8, '#ffd23f');
    }
}

function drawWind(now) {
    for (let i = 0; i < 14; i++) {
        const x = ((now * 0.22 + i * 211) % (WIDTH + 80)) - 80;
        const y = 30 + ((i * 97) % (HEIGHT - 60));
        line(ctx, 'rgba(255, 250, 232, 0.4)', 1.5, [x, y], [x + 34 + (i % 3) * 12, y]);
    }
}

function words(text, x, y, size, color, align = 'center') {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(38, 22, 10, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawWords() {
    if (noteFor > 0) {
        ctx.globalAlpha = Math.min(1, noteFor / 0.5);
        words(`${place + 1}. ${PLACES[place].name}`, WIDTH / 2, 62, 30, '#ffe39a');
        words(PLACES[place].note, WIDTH / 2, 90, 21, '#ffffff');
        ctx.globalAlpha = 1;
    }
    if (chain > 0) {
        const more = stragglers.length ? `. The next is worth ${GATHER_POINTS * Math.min(chain + 1, MAX_CHAIN)}` : '';
        words(`Brought in: ${chain}${more}`, EDGE + 12, HEIGHT - EDGE - 12, 19, '#fff3b8', 'left');
    }
}

function draw(now) {
    const key = [place, canvas.width, canvas.height].join();
    if (key !== groundKey) {
        groundKey = key;
        paintGround();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);

    for (const d of dust) {
        ctx.globalAlpha = Math.min(1, d.life * 2);
        oval(ctx, d.x, d.y, 3, 3, d.color);
    }
    for (const beast of fleeing) {
        ctx.globalAlpha = Math.max(0, beast.life);
        drawBeast(beast, now);
    }
    ctx.globalAlpha = 1;
    for (const one of stragglers) drawStraggler(one);
    for (const beast of beasts) drawBeast(beast, now);
    const playing = state !== 'idle';
    if (playing) drawWatchman(now);

    const { night, wind } = PLACES[place];
    if (night) drawNight();
    if (wind) drawWind(now);
    for (const { x, y } of venom) {
        oval(ctx, x, y, VENOM_R + 2, VENOM_R + 2, '#33114a');
        oval(ctx, x, y, VENOM_R, VENOM_R, '#d65cff');
    }
    for (const { x, y } of stones) {
        oval(ctx, x, y, STONE_R + 1.5, STONE_R + 1.5, '#2a1c10');
        oval(ctx, x, y, STONE_R, STONE_R, '#fff6e0');
    }
    if (state === 'running' || state === 'paused') drawWords();
    updateHud();
}
