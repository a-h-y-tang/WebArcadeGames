// Ark Builder: the picture. Draws `game` from game.js in yard units, 400 across.
// What only the eye needs, such as falling offcuts, is kept here and not in the rules.

const ROW_H = 40;             // the height of a timber
const GROUND_H = 26;          // the ground under the stack
const SKY_ROOM = 130;         // kept free above the timber on the move, if the window allows
const FALL = 0.0016;          // units per millisecond per millisecond
const DROP_TIME = 90;         // a laid timber settles in this long
const NOTE_TIME = 800;

// The sky from the first stage to the last, as [top, bottom], while the rain draws near.
const SKIES = [
    [[88, 142, 196], [247, 214, 170]],
    [[74, 137, 199], [205, 228, 240]],
    [[92, 118, 148], [190, 196, 198]],
    [[38, 46, 62], [104, 114, 128]],
];
const WOODS = ['#b98046', '#a8703a', '#c58d52'];

const view = { w: YARD_W, h: 600, scale: 1, camera: 0 };
const scene = { falling: [], note: null, landed: 0, clock: 0 };

const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const rgb = (c) => `rgb(${c.join(',')})`;
// A number from 0 to 1 that is always the same for the same n.
const scatter = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Gives the canvas `w` by `h` page pixels, and the view a height to match. */
function sizeView(canvas, w, h) {
    const sharp = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(w * sharp);
    canvas.height = Math.round(h * sharp);
    view.scale = canvas.width / YARD_W;
    view.h = canvas.height / view.scale;
    view.camera = cameraGoal();
}

/** How far up the view has gone, so that the timber on the move stays in it. */
function cameraGoal() {
    const room = Math.min(SKY_ROOM, view.h * 0.3);
    return Math.max(0, GROUND_H + (game.tower.length + 1) * ROW_H + room - view.h);
}

/** The top of a row of the stack, in the view. */
const rowY = (row) => view.h - GROUND_H - (row + 1) * ROW_H + view.camera;

function clearScene() {
    Object.assign(scene, { falling: [], note: null, landed: 0 });
    view.camera = cameraGoal();
}

/** Shows what came of a drop onto `row`. */
function showDrop(result, row, streak) {
    if (result.off) {
        const { x, w } = result.off;
        const centre = topOf(game.tower).x + topOf(game.tower).w / 2;
        scene.falling.push({ x, w, row, age: 0, drift: x + w / 2 < centre ? -0.05 : 0.05 });
    }
    scene.landed = result.kind === 'miss' ? 0 : DROP_TIME;
    if (result.kind === 'perfect') {
        scene.note = { text: streak > 1 ? `Perfect × ${streak}` : 'Perfect', age: 0 };
    } else scene.note = null;
}

function advanceScene(ms) {
    scene.clock += ms;
    scene.landed = Math.max(0, scene.landed - ms);
    for (const piece of scene.falling) piece.age += ms;
    scene.falling = scene.falling.filter((p) => p.age < 1500);
    if (scene.note && (scene.note.age += ms) > NOTE_TIME) scene.note = null;
    view.camera += (cameraGoal() - view.camera) * (1 - Math.exp(-ms / 120));
}

// ---------------------------------------------------------------------
// The parts of the picture
// ---------------------------------------------------------------------

function drawSky(ctx) {
    const k = (game.stage / (STAGES.length - 1)) * (SKIES.length - 1);
    const i = Math.min(Math.floor(k), SKIES.length - 2);
    const sky = ctx.createLinearGradient(0, 0, 0, view.h);
    sky.addColorStop(0, rgb(mix(SKIES[i][0], SKIES[i + 1][0], k - i)));
    sky.addColorStop(1, rgb(mix(SKIES[i][1], SKIES[i + 1][1], k - i)));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.w, view.h);

    // Clouds: more of them, and darker, with each stage.
    const dark = game.stage / (STAGES.length - 1);
    ctx.fillStyle = `rgba(${mix([255, 255, 255], [44, 50, 62], dark)}, ${0.35 + dark * 0.2})`;
    for (let n = 0; n < 3 + game.stage; n++) {
        const y = scatter(n + 9) * view.h * 0.6 + view.camera * 0.15;
        if (y > view.h) continue;
        const x = ((scatter(n + 1) * 560 + scene.clock * 0.004 * (1 + STAGES[game.stage].wind * 4)) % 560) - 80;
        const r = 14 + scatter(n + 5) * 12;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 2.6, r * 0.7, 0, 0, 2 * Math.PI);
        ctx.ellipse(x - r * 0.5, y - r * 0.5, r * 1.3, r * 0.8, 0, 0, 2 * Math.PI);
        ctx.fill();
    }
}

/** The ark far off behind the stack, with a strake more for each stage finished. */
function drawFarArk(ctx) {
    const floor = view.h - GROUND_H + view.camera * 0.5;
    if (floor - 190 > view.h) return;
    ctx.fillStyle = 'rgba(62, 84, 66, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, view.h);
    for (let x = 0; x <= view.w; x += 20) ctx.lineTo(x, floor - 42 - 20 * Math.sin(x / 70 + 1) - 9 * Math.sin(x / 23));
    ctx.lineTo(view.w, view.h);
    ctx.fill();

    const done = game.phase === 'cleared' || game.won ? game.stage + 1 : game.stage;
    const hull = 8; // strakes of the hull; the last four make the house on top
    for (let n = 0; n < STAGES.length; n++) {
        const y = floor - 12 - (n + 1) * 11;
        const half = n < hull ? 118 + n * 5 : 104 - (n - hull) * (n === STAGES.length - 1 ? 9 : 3);
        ctx.fillStyle = `rgba(74, 50, 32, ${n < done ? 0.62 : 0.1})`;
        ctx.fillRect(200 - half, y, half * 2, 10);
    }
}

function drawGround(ctx) {
    const y = rowY(-1);
    if (y > view.h) return;
    ctx.fillStyle = '#6b5334';
    ctx.fillRect(0, y, view.w, view.h - y);
    ctx.fillStyle = '#86a05a';
    ctx.fillRect(0, y, view.w, 5);
}

function drawTimber(ctx, x, y, w, seed) {
    ctx.lineWidth = 1;
    ctx.fillStyle = WOODS[seed % WOODS.length];
    ctx.beginPath();
    ctx.roundRect(x, y + 1, w, ROW_H - 2, Math.min(4, w / 2));
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 238, 205, 0.28)';
    ctx.fillRect(x, y + 1, w, 5);
    ctx.fillStyle = 'rgba(40, 20, 6, 0.28)';
    ctx.fillRect(x, y + ROW_H - 7, w, 6);
    // The grain.
    ctx.strokeStyle = 'rgba(70, 38, 14, 0.35)';
    ctx.beginPath();
    for (let n = 0; n < 3; n++) {
        const gy = y + 11 + n * 8 + scatter(seed * 7 + n) * 4;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + w * 0.3, gy - 3, x + w * 0.6, gy + 4, x + w, gy - 1);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(38, 20, 8, 0.7)';
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 1.5, Math.max(w - 1, 0.5), ROW_H - 3, Math.min(4, w / 2));
    ctx.stroke();
}

/** The timber on the move, on its ropes. */
function drawHanging(ctx) {
    const { x, w } = game.timber;
    const y = rowY(game.tower.length) - 6;
    ctx.strokeStyle = '#e8d6ae';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, y + 2);
    ctx.lineTo(x + w / 2, y - 34);
    ctx.lineTo(x + w * 0.85, y + 2);
    ctx.moveTo(x + w / 2, y - 34);
    ctx.lineTo(x + w / 2, 0);
    ctx.stroke();
    drawTimber(ctx, x, y, w, game.tower.length);
}

/** Streaks as long as the wind is strong just now, or rain in the last stages. */
function drawWeather(ctx) {
    const { wind } = STAGES[game.stage];
    const raining = game.stage >= STAGES.length - 2;
    if (!wind) return;
    const gust = 1 + wind * Math.sin((2 * Math.PI * (game.timber?.t || 0)) / GUST_TIME);
    ctx.strokeStyle = raining ? 'rgba(200, 218, 236, 0.4)' : 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let n = 0; n < (raining ? 40 : 10); n++) {
        if (raining) {
            const x = scatter(n) * 440 - 20;
            const y = ((scatter(n + 50) + scene.clock * 0.0011) % 1) * (view.h + 30) - 30;
            ctx.moveTo(x, y);
            ctx.lineTo(x - 5 * gust, y + 16);
        } else {
            const x = ((scatter(n) + scene.clock * 0.0004) % 1) * 520 - 100;
            const y = scatter(n + 50) * view.h * 0.8;
            ctx.moveTo(x, y);
            ctx.lineTo(x + 60 * gust * gust, y);
        }
    }
    ctx.stroke();
}

function drawNote(ctx) {
    if (!scene.note) return;
    const top = topOf(game.tower);
    const fade = Math.min(1, (NOTE_TIME - scene.note.age) / 300);
    ctx.globalAlpha = Math.max(fade, 0);
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const right = top.x + top.w / 2 < YARD_W / 2; // on the side with more room
    ctx.textAlign = right ? 'left' : 'right';
    const x = right ? top.x + top.w + 10 : top.x - 10;
    const y = rowY(game.tower.length - 1) + ROW_H / 2;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30, 18, 6, 0.85)';
    ctx.strokeText(scene.note.text, x, y);
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText(scene.note.text, x, y);
    ctx.globalAlpha = 1;
}

function drawYard(canvas) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    drawSky(ctx);
    drawFarArk(ctx);
    drawGround(ctx);
    game.tower.forEach(({ x, w }, row) => {
        const settling = row === game.tower.length - 1 ? (-6 * scene.landed) / DROP_TIME : 0;
        const y = rowY(row) + settling;
        if (y < view.h) drawTimber(ctx, x, y, w, row);
    });
    for (const { x, w, row, age, drift } of scene.falling) {
        drawTimber(ctx, x + drift * age, rowY(row) + FALL * age * age, w, row);
    }
    if (game.phase === 'building') drawHanging(ctx);
    drawWeather(ctx);
    drawNote(ctx);
}
