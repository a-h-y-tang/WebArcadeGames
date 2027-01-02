// Abundance of Rain: the picture. Reads what game.js keeps and never changes it.
// Everything is drawn in the units of the board, seen from straight above.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const TAU = Math.PI * 2;
const INK = '#3b2a1c';
const ROW = 68;      // units of road between two things beside it
const RAIN_FROM = 6; // the place where the first drops fall
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

/** A number from 0 to 1 that is always the same for the same whole a and b. */
function hash(a, b) {
    let t = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 0x9e37, 0x165667b1);
    t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
    return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
}

// --- shapes ------------------------------------------------------------------

function paint(fill, line, width = 1.2) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = width; ctx.stroke(); }
}

function oval(x, y, rx, ry, fill, line) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    paint(fill, line);
}

function box(x, y, w, h, r, fill, line, width) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h); // Safari before 16
    paint(fill, line, width);
}

function shape(points, fill, line) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    paint(fill, line);
}

function lines(list, colour, width = 1.5) {
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of list) {
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
    }
    ctx.lineCap = 'round';
    paint(null, colour, width);
}

/** Draws something around its own middle. */
function at(x, y, draw, ...rest) {
    ctx.save();
    ctx.translate(x, y);
    draw(...rest);
    ctx.restore();
}

// --- those on the road, all going up the board ---------------------------------
// `beat` goes up with the road, and swings legs and arms.

/** Elijah: a hairy mantle, and a girdle of leather (2 Kings 1:8). */
function elijah(beat) {
    const swing = Math.sin(beat);
    const flap = Math.sin(beat * 0.7) * 3;
    // Legs and sandals, one ahead as the other is behind.
    for (const side of [-1, 1]) {
        const reach = swing * side * 13;
        lines([[side * 6, 4, side * 6, 4 - reach]], '#a8744a', 6);
        oval(side * 6, 3 - reach * 1.25, 3.6, 6, '#6b4423', INK);
    }
    // The mantle streams out behind.
    ctx.beginPath();
    ctx.moveTo(-15, -4);
    ctx.quadraticCurveTo(-15, 16, -11 + flap, 35);
    ctx.quadraticCurveTo(-5 + flap, 29, flap, 36);
    ctx.quadraticCurveTo(6 + flap, 29, 11 + flap, 34);
    ctx.quadraticCurveTo(15, 16, 15, -4);
    ctx.closePath();
    paint('#7a5233', INK);
    lines([[-8, 6, -7 + flap, 28], [0, 6, flap, 30], [8, 6, 7 + flap, 28]], '#5b3a22', 1.6);
    // Arms, bent and pumping against the legs.
    for (const side of [-1, 1]) {
        const reach = swing * side * 9;
        lines([[side * 15, -5, side * 19, -5 + reach]], '#d9c9a3', 7);
        lines([[side * 19, -5 + reach, side * 15, -13 + reach]], '#a8744a', 5);
    }
    oval(0, -4, 17, 9, '#e6d8b5', INK);
    lines([[-11, 2, 11, 2]], '#5b3a22', 3);
    // Head, hair and beard, leaning forward.
    oval(0, -19, 6, 6, '#8e8377');
    oval(0, -13, 8, 9, '#a8744a', INK);
    oval(0, -10, 8.4, 7.5, '#756a5f', INK);
}

function legs(x, y, half, length, beat, colour) {
    const swing = Math.sin(beat) * 4;
    lines([
        [x - half, y - length, x - half - 1, y - length - 4 - swing],
        [x + half, y - length, x + half + 1, y - length - 4 + swing],
        [x - half, y + length, x - half - 1, y + length + 3 - swing],
        [x + half, y + length, x + half + 1, y + length + 3 + swing],
    ], colour, 3);
}

function ox(x, beat) {
    legs(x, -15, 5, 8, beat, '#5d3c22');
    oval(x, -14, 8.5, 13.5, '#a06a3c', INK);
    oval(x, -28.5, 5, 6, '#8d5a31', INK);
    lines([[x - 4, -29, x - 8, -34], [x + 4, -29, x + 8, -34]], '#f0e4c8', 2.2);
}

function wheel(x, beat) {
    box(x - 3, 9, 6, 24, 2.5, '#6b4423', INK);
    for (let s = (beat * 4) % 8; s < 23; s += 8) lines([[x - 2, 33 - s, x + 2, 33 - s]], '#d9a441', 1.2);
}

function oxcart(beat) {
    ox(-10.5, beat);
    ox(10.5, beat + 2);
    lines([[-17, -21, 17, -21]], '#6b4423', 3.5);
    lines([[0, -21, 0, 6]], '#6b4423', 3);
    wheel(-20, beat);
    wheel(20, beat);
    box(-16, 3, 32, 34, 3, '#8d5f34', INK);
    for (const [x, y] of [[-7.5, 12], [7.5, 12], [-7.5, 28], [7.5, 28]]) {
        oval(x, y, 7, 7, '#d8a65a', INK);
        oval(x, y, 2.6, 2.6, '#9a6a32', INK);
    }
}

function camel(beat) {
    legs(0, 6, 7, 16, beat, '#a87f4c');
    oval(0, 8, 11, 25, '#d3a869', INK);
    lines([[0, -14, 0, -25]], INK, 9.5);
    lines([[0, -14, 0, -25]], '#d3a869', 7);
    oval(0, -30, 4.6, 7, '#d3a869', INK);
    for (const x of [-22, 9]) {
        box(x, -6, 13, 28, 5, '#7d3f5c', INK);
        lines([[x, 2, x + 13, 2], [x, 14, x + 13, 14]], '#f4b942', 2);
    }
    box(-10, -5, 20, 26, 5, '#2f7f86', INK);
    oval(0, 8, 6, 8, '#e4c184', INK);
}

function donkey(beat) {
    legs(0, 0, 5, 16, beat, '#6f675f');
    oval(0, 2, 9, 24, '#a39a90', INK);
    oval(0, -28, 5, 8.5, '#a39a90', INK);
    lines([[-3, -24, -9, -19], [3, -24, 9, -19]], '#6f675f', 3.5);
    lines([[0, 24, 0, 34]], '#6f675f', 2.5);
    box(-9, -12, 18, 26, 3, '#c9473a', INK);
    for (const x of [-14.5, 14.5]) { // jars, for water
        box(x - 7, -12, 14, 28, 5, '#c98a55', INK);
        oval(x, -4, 4, 4, '#6d3d22', INK);
        oval(x, 9, 4, 4, '#6d3d22', INK);
    }
}

function shepherd(beat) {
    const sway = Math.sin(beat * 0.5);
    for (const [x, y, k] of [[-12, 4, 0], [11, 8, 1], [-9, 25, 2], [10, 28, 3]]) {
        const dy = Math.sin(beat * 0.5 + k) * 1.5;
        oval(x, y + dy - 8, 3, 4, '#4f4238');
        oval(x, y + dy, 8.5, 9, '#fbf6ea', '#a99d86');
        oval(x - 2, y + dy + 1, 3, 3, '#e5dcc6');
    }
    lines([[16, -32, 15, -8]], '#6b4423', 2.5);
    oval(0, -19, 14, 9, '#3f6f8f', INK);
    lines([[12, -18, 15, -21 + sway]], '#a8744a', 4.5);
    oval(0, -20, 7, 7.5, '#f0e6cf', INK);
    lines([[-6, -19, 6, -19]], '#b0553a', 2);
}

const TRAVELLERS = { oxcart, camel, donkey, shepherd };

// --- what stands beside the road ----------------------------------------------

function tree() {
    for (const [x, y, r] of [[-7, -5, 11], [8, -3, 10], [0, 8, 11]]) oval(x, y, r, r, '#4c7a3a', '#35592a');
    oval(-3, -3, 7, 6, '#659a4b');
}

function olive() {
    for (const [x, y] of [[-6, -4], [6, -3], [0, 7]]) oval(x, y, 9, 8, '#8a9a66', '#65744a');
    for (const [x, y] of [[-6, -6], [5, 0], [0, 9]]) oval(x, y, 1.8, 1.8, '#4b4a34');
}

function palm() {
    for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i * TAU) / 8);
        oval(9, 0, 9, 3, i % 2 ? '#4e8438' : '#629a45', '#31572a');
        ctx.restore();
    }
    oval(0, 0, 3, 3, '#8a5c2e');
}

function bush() {
    for (const [x, y] of [[-6, 0], [4, -5], [3, 6]]) oval(x, y, 7, 6, '#7c9148', '#5b6e33');
}

function rock() {
    oval(-3, 2, 12, 9, '#a89a84', '#7d7160');
    oval(-5, -1, 7, 4.5, '#c2b6a2');
    oval(10, 9, 5, 4, '#a89a84', '#7d7160');
}

function reeds() {
    lines([-3, -2, -1, 0, 1, 2, 3].map((i) => [i * 2, 10, i * 4, -10 - 2 * (i % 2)]), '#4f7f3a', 2);
    lines([[-4, -9, -5, -13], [4, -9, 5, -13], [0, -9, 0, -14]], '#a8743c', 3);
}

function house() {
    box(-17, -15, 34, 30, 2, '#e6d3a8', '#96774a');
    box(-13, -11, 26, 22, 1, '#d6bd88');
    box(3, -7, 7, 8, 1, '#6b4a2b');
}

function tower() {
    box(-16, -16, 32, 32, 1, '#cdbb97', '#857250');
    box(-9, -9, 18, 18, 1, '#9a8661', '#857250');
    for (const x of [-16, -4, 8]) for (const y of [-18, 11]) box(x, y, 8, 7, 1, '#e2d3b2', '#857250');
}

function field() {
    box(-18, -24, 36, 48, 2, '#cfae4a', '#9a7b27');
    lines([-12, -4, 4, 12].map((x) => [x, -20, x, 20]), '#a88630', 2);
}

function vine() {
    for (const x of [-11, 0, 11]) {
        box(x - 3.5, -22, 7, 44, 3, '#5f8f3f', '#416a2b');
        for (const y of [-14, -2, 10]) oval(x + 1, y + x / 4, 2.2, 2.6, '#6d3f7a');
    }
}

function flowers() {
    for (let i = 0; i < 9; i++) oval(32 * hash(i, 51) - 16, 32 * hash(i, 52) - 16, 2.6, 2.6, ['#d8433b', '#f6e27a', '#f5f0ff'][i % 3]);
}

function well() {
    oval(0, 0, 13, 13, '#b5a88f', '#7d7160');
    oval(0, 0, 8, 8, '#35606f', '#7d7160');
    lines([[-14, 0, 14, 0]], '#7a4a22', 3);
}

function pool() {
    oval(0, 0, 20, 16, '#b9b184');
    oval(0, 0, 17, 13, '#4f9fb0', '#3a7f90');
    oval(-4, -3, 7, 3, '#8cc8d2');
}

function tent() {
    box(-16, -13, 32, 26, 3, '#5a4338', INK);
    lines([[0, -13, 0, 13]], '#8d705d', 2);
    lines([[-16, -13, -20, -17], [16, -13, 20, -17], [-16, 13, -20, 17], [16, 13, 20, 17]], '#cbb48d');
}

function sheep() {
    for (const [x, y] of [[-8, -10], [7, 0], [-6, 12]]) {
        oval(x, y - 7, 2.8, 3.6, '#4f4238');
        oval(x, y, 6.5, 7.5, '#fbf6ea', '#b7ab95');
    }
}

const SCENERY = {
    tree, olive, palm, bush, rock, reeds, house, tower, field, vine, flowers, well, pool, tent, sheep,
};

// --- the road ------------------------------------------------------------------
// A point of the road is known by how far it is from Carmel. The top of the board is
// at roadNow(), and a point that far back from it is as far down the board.

/** The ground of one place, between two heights on the board. */
function drawGround(p, top, bottom) {
    const strip = (x, w, colour) => {
        ctx.fillStyle = colour;
        ctx.fillRect(x, top, w, bottom - top);
    };
    strip(0, WIDTH, p.ground);
    if (p.river) {
        strip(ROAD_RIGHT + 10, WIDTH, '#c9c08c');
        strip(ROAD_RIGHT + 14, WIDTH, '#4a93a6');
    }
    strip(ROAD_LEFT - 4, ROAD_RIGHT - ROAD_LEFT + 8, 'rgba(90, 65, 35, 0.35)');
    strip(ROAD_LEFT, ROAD_RIGHT - ROAD_LEFT, p.road);
    for (let lane = 0; lane < LANE_COUNT; lane++) {
        for (const side of [-20, 15]) strip(laneCenter(lane) + side, 5, 'rgba(120, 90, 50, 0.13)');
    }
}

/** Calls `each(row, y)` for every row of things, this far apart, now on the board. */
function rows(apart, margin, each) {
    const road = roadNow();
    for (let r = Math.floor((road - HEIGHT - margin) / apart); r * apart < road + margin; r++) {
        each(r, road - r * apart);
    }
}

function drawRoad() {
    const road = roadNow();
    for (const p of PLACES) { // the first also lies behind its own start
        const bottom = p.at ? road - p.at : HEIGHT;
        if (bottom > 0 && road - p.at - p.dist < HEIGHT) drawGround(p, Math.max(0, road - p.at - p.dist), Math.min(HEIGHT, bottom));
    }
    rows(50, 20, (r, y) => {
        for (let lane = 1; lane < LANE_COUNT; lane++) {
            oval(ROAD_LEFT + LANE_WIDTH * lane, y, 3, 7 + 4 * hash(r, lane), 'rgba(110, 82, 45, 0.5)');
        }
        for (let i = 0; i < 4; i++) oval(WIDTH * hash(r, 20 + i), y + 50 * hash(r, 30 + i), 1.6, 1.6, 'rgba(90, 65, 35, 0.3)');
    });
    rows(ROW, 30, (r, y) => {
        const p = PLACES[placeAt(r * ROW) - 1];
        for (const side of [0, 1]) {
            const x = side ? WIDTH - 26 : 26;
            if (side && p.river) lines([[x - 8, y, x, y - 3], [x + 4, y + 24, x + 14, y + 21]], '#9fd0d8', 1.8);
            else if (hash(r, side) < 0.85) at(x + 6 * hash(r, 4 + side) - 3, y, SCENERY[p.sides[Math.floor(hash(r, 2 + side) * p.sides.length)]]);
        }
    });
    for (const p of PLACES) { // a stone on either side where a place begins
        const y = road - p.at;
        if (!p.at || y < -20 || y > HEIGHT + 20) continue;
        for (const x of [ROAD_LEFT - 9, ROAD_RIGHT + 9]) box(x - 7, y - 11, 14, 22, 6, '#efe9dc', '#7d6f58');
    }
}

// --- the storm -------------------------------------------------------------------

/** How near the storm is, from 0 on Carmel to 1 at Jezreel. */
const storm = () => Math.min(1, roadNow() / PLACES.at(-1).at);

/** The shadow of the cloud, which comes up the board from behind. Under everyone on the road. */
function drawShade() {
    const near = storm();
    const shade = ctx.createLinearGradient(0, HEIGHT, 0, HEIGHT * (0.75 - 1.2 * near));
    shade.addColorStop(0, `rgba(24, 36, 58, ${0.25 + 0.27 * near})`);
    shade.addColorStop(1, `rgba(24, 36, 58, ${0.14 * near})`);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawRain() {
    const near = clamp((roadNow() - PLACES[RAIN_FROM - 1].at) / (PLACES.at(-1).at - PLACES[RAIN_FROM - 1].at), 0, 1);
    if (!near || calm.matches) return;
    const drops = [];
    const top = HEIGHT * (1 - near); // it too comes from behind
    for (let i = 0; i < 20 + 50 * near; i++) {
        const fall = (hash(i, 61) * HEIGHT + distance * (1.6 + 0.8 * hash(i, 62))) % HEIGHT;
        const y = top + (fall * (HEIGHT - top)) / HEIGHT;
        const x = WIDTH * hash(i, 63);
        drops.push([x, y, x - 2, y + 11]);
    }
    lines(drops, 'rgba(225, 238, 250, 0.5)', 1.2);
}

// --- words -----------------------------------------------------------------------

function drawNote() {
    if (!note) return;
    ctx.save();
    ctx.globalAlpha = clamp(note.t / 400, 0, 1);
    const cssPixel = WIDTH / (canvas.clientWidth || WIDTH); // in units of the board
    ctx.font = `600 ${Math.max(20, 14 * cssPixel)}px "Segoe UI", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = Math.min(WIDTH - 40, ctx.measureText(note.text).width) + 32;
    box((WIDTH - width) / 2, 40, width, 46, 10, 'rgba(23, 33, 43, 0.88)', '#f2c14e');
    ctx.fillStyle = '#f6f2e6';
    ctx.fillText(note.text, WIDTH / 2, 64, WIDTH - 40);
    ctx.restore();
}

/** How much of this place is behind, along the top. */
function drawProgress() {
    const { at: begin, dist } = PLACES[level - 1];
    if (dist === Infinity) return;
    ctx.fillStyle = 'rgba(23, 33, 43, 0.55)';
    ctx.fillRect(0, 0, WIDTH, 7);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(0, 0, (WIDTH * (roadNow() - begin)) / dist, 7);
}

function draw() {
    // Real pixels of the screen, so that the board is sharp at any size.
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    ctx.setTransform(w / WIDTH, 0, 0, h / HEIGHT, 0, 0);

    drawRoad();
    drawShade();
    drawNote(); // under the travellers, so that it hides none of them
    for (const c of [...carts, player]) oval(c.x + c.w / 2 + 4, c.y + c.h / 2 + 4, c.w / 2, c.h / 2 - 2, 'rgba(40, 25, 10, 0.22)');
    for (const c of carts) at(c.x + c.w / 2, c.y + c.h / 2, TRAVELLERS[c.kind], (distance * (1 - c.pace)) / 9 + c.x);
    at(player.x + player.w / 2, player.y + player.h / 2, elijah, distance / 22);
    drawRain();
    drawProgress();
}
