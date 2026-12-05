// ---------------------------------------------------------------------------
// Firstfruits — a tumbling-tile arcade puzzle on an HTML5 canvas.
//
// Baskets of produce come down a five-lane chute; the player catches them on a
// wicker tray that holds five, then sets them down in a five-by-five
// storehouse. Three or more of a kind in a line — across, up or slanted — are
// gathered in, and whatever sat above them settles down, which can chain.
//
// Written as a single classic (non-module) script so the state and the logic
// are reachable from the Playwright tests as plain globals, like the other
// arcade games in this repo. All motion is expressed per second and advanced
// through `step(dt)`, so tests can simulate frames deterministically without
// depending on requestAnimationFrame wall-clock timing.
// ---------------------------------------------------------------------------

// --- Board ---
const COLS = 5;              // lanes in the chute / columns in the storehouse
const ROWS = 5;              // bins deep
const TRAY_CAP = 5;          // baskets the tray can hold
const KINDS = 5;             // kinds of produce
const START_TRAYS = 3;       // spare trays (lives)

// --- Geometry ---
const CELL = 56;
const FIELD_W = COLS * CELL;
const CANVAS_W = 340;
const CANVAS_H = 660;
const FIELD_X = (CANVAS_W - FIELD_W) / 2;
const CX = CANVAS_W / 2;
const CHUTE_TOP = 26;
const CHUTE_BOT = 300;       // the catch line, at the foot of the chute
const TRAY_H = 24;
const WELL_TOP = 352;
const WELL_H = ROWS * CELL;
const NEAR = 0.52;           // chute half-width at the top, as a fraction

// --- Difficulty (pure functions of the wave) ---
const FALL_BASE = 0.16, FALL_STEP = 0.035;             // depth units per second
const GAP_BASE = 1.7, GAP_STEP = 0.13, GAP_MIN = 0.45; // seconds between baskets
const MAX_IN_CHUTE = 6;
const THROWN_SPEED = 2.2;    // thrown-back baskets leave quickly
const WAVE_BONUS = 100;

// --- Scoring ---
const LINE_BASE = { 3: 50, 4: 150, 5: 400 };
const DIR_MULT = { across: 1, up: 2, slant: 3 };

const KIND_NAMES = ['barley', 'grapes', 'olives', 'figs', 'pomegranates'];
const KIND_COLOURS = ['#e0b749', '#8b6bc4', '#7d9a4e', '#a9628c', '#cf5b4e'];

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const waveEl = document.getElementById('wave');
const goalEl = document.getElementById('goal');
const traysEl = document.getElementById('trays');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over'
let state = 'idle';
let score = 0;
let best = 0;
let wave = 1;
let trays = START_TRAYS;
let linesGathered = 0;
let goal = 3;
let trayLane = 2;
let spawnTimer = 0;
let message = '';
let messageTimer = 0;
let refusedTimer = 0;
let spillTimer = 0;

const tiles = [];            // baskets in the chute: {lane, depth, kind, dir}
const tray = [];             // kinds on the tray, bottom of the stack first
const well = [[], [], [], [], []]; // storehouse columns, each bottom-up
const flashes = [];          // render-only sparkle for gathered baskets

// ---------------------------------------------------------------------------
// Deterministic randomness (so tests can fix exactly what falls)
// ---------------------------------------------------------------------------
let rngState = (Math.floor(Math.random() * 4294967296) || 1) >>> 0;

function seedRng(seed) {
    rngState = (seed >>> 0) || 1;
}

function rnd() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
}

// ---------------------------------------------------------------------------
// Difficulty
// ---------------------------------------------------------------------------
function goalFor(w) {
    return w + 2;
}

function fallSpeed(w) {
    return FALL_BASE + FALL_STEP * (w - 1);
}

function spawnInterval(w) {
    return Math.max(GAP_MIN, GAP_BASE - GAP_STEP * (w - 1));
}

// ---------------------------------------------------------------------------
// Storehouse rules — pure functions over a well (array of columns, bottom-up)
// ---------------------------------------------------------------------------
function cellAt(w, c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    const col = w[c];
    const v = col ? col[r] : null;
    return v === undefined ? null : v;
}

const DIRECTIONS = [
    { dc: 1, dr: 0, dir: 'across' },
    { dc: 0, dr: 1, dir: 'up' },
    { dc: 1, dr: 1, dir: 'slant' },
    { dc: 1, dr: -1, dir: 'slant' },
];

// Every run of three or more baskets of one kind, along any of the four axes.
function findLines(w) {
    const lines = [];
    for (const { dc, dr, dir } of DIRECTIONS) {
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                const kind = cellAt(w, c, r);
                if (kind === null) continue;
                // Only start a run where the run actually begins.
                if (cellAt(w, c - dc, r - dr) === kind) continue;
                const cells = [{ c, r }];
                let cc = c + dc;
                let rr = r + dr;
                while (cellAt(w, cc, rr) === kind) {
                    cells.push({ c: cc, r: rr });
                    cc += dc;
                    rr += dr;
                }
                if (cells.length >= 3) lines.push({ cells, kind, dir, len: cells.length });
            }
        }
    }
    return lines;
}

// Drops every basket down past the gaps left by a gathering.
function collapse(w) {
    return w.map((col) => (col || []).filter((k) => k !== null && k !== undefined));
}

function lineScore(len, dir, chain) {
    const base = LINE_BASE[Math.min(len, 5)] || LINE_BASE[5];
    return base * DIR_MULT[dir] * chain;
}

// Gathers in every line, settles the storehouse, and chains while new lines
// keep appearing. Returns the number of lines gathered.
function gather() {
    let chain = 1;
    let gathered = 0;
    for (;;) {
        const lines = findLines(well);
        if (!lines.length) break;
        const doomed = new Set();
        for (const line of lines) {
            score += lineScore(line.len, line.dir, chain);
            gathered++;
            for (const cell of line.cells) {
                doomed.add(cell.c + ',' + cell.r);
                flashes.push({ c: cell.c, r: cell.r, kind: line.kind, t: 0.45 });
            }
        }
        for (const key of doomed) {
            const [c, r] = key.split(',').map(Number);
            well[c][r] = null;
        }
        const settled = collapse(well);
        for (let c = 0; c < COLS; c++) well[c] = settled[c];
        chain++;
    }
    linesGathered += gathered;
    return gathered;
}

// ---------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------
function moveTray(dir) {
    if (state !== 'running') return;
    trayLane = Math.max(0, Math.min(COLS - 1, trayLane + Math.sign(dir)));
}

function setDown() {
    if (state !== 'running' || !tray.length) return;
    if (well[trayLane].length >= ROWS) {
        refusedTimer = 0.35;          // the bin is full; the basket stays put
        return;
    }
    const kind = tray.shift();        // the bottom of the stack goes down first
    well[trayLane].push(kind);
    if (gather()) checkWave();
    updateHud();
}

function throwBack() {
    if (state !== 'running' || !tray.length) return;
    const kind = tray.pop();          // the top of the stack goes back up
    tiles.push({ lane: trayLane, depth: 1, kind, dir: -1 });
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('PAUSED', '', 'Press P to carry on');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// Waves, spilling, game over
// ---------------------------------------------------------------------------
function checkWave() {
    if (linesGathered < goal) return;
    score += WAVE_BONUS * wave;
    wave += 1;
    goal = goalFor(wave);
    linesGathered = 0;
    tiles.length = 0;
    tray.length = 0;
    for (let c = 0; c < COLS; c++) well[c] = [];
    spawnTimer = Math.min(1, spawnInterval(wave));
    message = `WAVE ${wave} — BRING IN ${goal}`;
    messageTimer = 1.8;
}

function spill() {
    trays -= 1;
    spillTimer = 0.4;
    if (trays <= 0) {
        trays = 0;
        gameOver();
    }
}

function gameOver() {
    state = 'over';
    if (score > best) {
        best = score;
        try {
            window.localStorage.setItem('firstfruits-best', String(best));
        } catch (e) {
            /* storage unavailable — the run simply is not remembered */
        }
    }
    updateHud();
    showOverlay(
        'HARVEST OVER',
        `You brought in ${score} — wave ${wave}`,
        'Press Space to begin again'
    );
}

function startGame() {
    state = 'running';
    score = 0;
    wave = 1;
    trays = START_TRAYS;
    linesGathered = 0;
    goal = goalFor(1);
    trayLane = Math.floor(COLS / 2);
    tiles.length = 0;
    tray.length = 0;
    flashes.length = 0;
    for (let c = 0; c < COLS; c++) well[c] = [];
    spawnTimer = 0.6;
    message = 'WAVE 1 — BRING IN 3';
    messageTimer = 1.6;
    refusedTimer = 0;
    spillTimer = 0;
    hideOverlay();
    updateHud();
}

// ---------------------------------------------------------------------------
// The chute
// ---------------------------------------------------------------------------
function spawnTile(lane, kind) {
    const l = lane === undefined ? Math.floor(rnd() * COLS) : lane;
    const k = kind === undefined ? Math.floor(rnd() * KINDS) : kind;
    tiles.push({ lane: l, depth: 0, kind: k, dir: 1 });
}

function step(dt) {
    if (state !== 'running') return;

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
        const falling = tiles.reduce((n, t) => n + (t.dir > 0 ? 1 : 0), 0);
        if (falling < MAX_IN_CHUTE) {
            spawnTile();
            spawnTimer = spawnInterval(wave);
        } else {
            spawnTimer = 0.25;
        }
    }

    const speed = fallSpeed(wave);
    for (let i = tiles.length - 1; i >= 0; i--) {
        const t = tiles[i];
        if (t.dir < 0) {
            t.depth -= speed * THROWN_SPEED * dt;
            if (t.depth <= -0.06) tiles.splice(i, 1);
            continue;
        }
        t.depth += speed * dt;
        if (t.depth < 1) continue;
        if (t.lane === trayLane && tray.length < TRAY_CAP) {
            tray.push(t.kind);
        } else {
            spill();
        }
        tiles.splice(i, 1);
        if (state !== 'running') break;
    }

    if (messageTimer > 0) messageTimer = Math.max(0, messageTimer - dt);
    if (refusedTimer > 0) refusedTimer = Math.max(0, refusedTimer - dt);
    if (spillTimer > 0) spillTimer = Math.max(0, spillTimer - dt);
    for (let i = flashes.length - 1; i >= 0; i--) {
        flashes[i].t -= dt;
        if (flashes[i].t <= 0) flashes.splice(i, 1);
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// HUD / overlay
// ---------------------------------------------------------------------------
function updateHud() {
    scoreEl.textContent = String(score);
    waveEl.textContent = String(wave);
    goalEl.textContent = `${linesGathered} / ${goal}`;
    traysEl.textContent = String(trays);
    bestEl.textContent = String(best);
}

function showOverlay(title, sub1, sub2) {
    overlayTitle.textContent = title;
    overlayScore.textContent = sub1;
    overlaySub.textContent = sub2;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function chuteScale(depth) {
    return NEAR + (1 - NEAR) * Math.max(0, Math.min(1, depth));
}

function laneX(lane, depth) {
    const bottom = FIELD_X + lane * CELL + CELL / 2;
    return CX + (bottom - CX) * chuteScale(depth);
}

function chuteY(depth) {
    const d = Math.max(-0.1, Math.min(1, depth));
    return CHUTE_TOP + (CHUTE_BOT - CHUTE_TOP) * d;
}

function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
}

// A basket of produce, centred on (x, y) and `size` across.
function drawBasket(x, y, size, kind) {
    const h = size * 0.86;
    ctx.save();
    ctx.translate(x, y);

    // the wicker basket
    ctx.fillStyle = '#5b3f22';
    roundRect(-size / 2, -h / 2, size, h, size * 0.18);
    ctx.fill();
    ctx.strokeStyle = '#2d1e0e';
    ctx.lineWidth = Math.max(1, size * 0.05);
    ctx.stroke();

    // the produce heaped in it
    ctx.fillStyle = KIND_COLOURS[kind];
    roundRect(-size * 0.4, -h * 0.4, size * 0.8, h * 0.62, size * 0.14);
    ctx.fill();

    const s = size;
    ctx.fillStyle = 'rgba(255, 246, 225, 0.65)';
    if (kind === 0) {                       // barley — upright ears
        for (let i = -1; i <= 1; i++) {
            ctx.fillRect(i * s * 0.2 - s * 0.025, -h * 0.3, s * 0.05, h * 0.42);
        }
    } else if (kind === 1) {                // grapes — a cluster
        const pts = [[-0.16, -0.18], [0.16, -0.18], [0, -0.02], [-0.16, 0.14], [0.16, 0.14]];
        for (const [dx, dy] of pts) {
            ctx.beginPath();
            ctx.arc(dx * s, dy * h, s * 0.085, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (kind === 2) {                // olives — two ovals
        for (const dx of [-0.17, 0.17]) {
            ctx.beginPath();
            ctx.ellipse(dx * s, 0, s * 0.1, h * 0.19, 0, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (kind === 3) {                // figs — a teardrop pair
        for (const dx of [-0.16, 0.16]) {
            ctx.beginPath();
            ctx.moveTo(dx * s, -h * 0.26);
            ctx.quadraticCurveTo(dx * s + s * 0.14, h * 0.1, dx * s, h * 0.2);
            ctx.quadraticCurveTo(dx * s - s * 0.14, h * 0.1, dx * s, -h * 0.26);
            ctx.fill();
        }
    } else {                                // pomegranate — crowned fruit
        ctx.beginPath();
        ctx.arc(0, h * 0.03, s * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-s * 0.05, -h * 0.26, s * 0.1, h * 0.12);
    }
    ctx.restore();
}

function drawChute() {
    const topL = laneX(0, 0) - (CELL / 2) * chuteScale(0);
    const topR = laneX(COLS - 1, 0) + (CELL / 2) * chuteScale(0);
    const botL = FIELD_X;
    const botR = FIELD_X + FIELD_W;

    // the chute floor
    const grad = ctx.createLinearGradient(0, CHUTE_TOP, 0, CHUTE_BOT);
    grad.addColorStop(0, '#2a1d0e');
    grad.addColorStop(1, '#4b3519');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(topL, CHUTE_TOP);
    ctx.lineTo(topR, CHUTE_TOP);
    ctx.lineTo(botR, CHUTE_BOT);
    ctx.lineTo(botL, CHUTE_BOT);
    ctx.closePath();
    ctx.fill();

    // lane dividers
    ctx.strokeStyle = 'rgba(20, 13, 5, 0.75)';
    ctx.lineWidth = 2;
    for (let i = 1; i < COLS; i++) {
        const t = laneX(i, 0) - (CELL / 2) * chuteScale(0);
        const b = FIELD_X + i * CELL;
        ctx.beginPath();
        ctx.moveTo(t, CHUTE_TOP);
        ctx.lineTo(b, CHUTE_BOT);
        ctx.stroke();
    }

    // the lane the tray is standing under
    if (state !== 'idle') {
        const tl = laneX(trayLane, 0) - (CELL / 2) * chuteScale(0);
        const tr = laneX(trayLane, 0) + (CELL / 2) * chuteScale(0);
        const bl = FIELD_X + trayLane * CELL;
        const wash = ctx.createLinearGradient(0, CHUTE_TOP, 0, CHUTE_BOT);
        wash.addColorStop(0, 'rgba(227, 178, 60, 0.04)');
        wash.addColorStop(1, 'rgba(227, 178, 60, 0.16)');
        ctx.fillStyle = wash;
        ctx.beginPath();
        ctx.moveTo(tl, CHUTE_TOP);
        ctx.lineTo(tr, CHUTE_TOP);
        ctx.lineTo(bl + CELL, CHUTE_BOT);
        ctx.lineTo(bl, CHUTE_BOT);
        ctx.closePath();
        ctx.fill();
    }

    // rails
    ctx.strokeStyle = '#6d4e24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(topL, CHUTE_TOP);
    ctx.lineTo(botL, CHUTE_BOT);
    ctx.moveTo(topR, CHUTE_TOP);
    ctx.lineTo(botR, CHUTE_BOT);
    ctx.stroke();

    // the threshing floor at the head of the chute
    ctx.fillStyle = '#6b4c22';
    ctx.fillRect(topL - 6, CHUTE_TOP - 12, topR - topL + 12, 12);
    ctx.fillStyle = 'rgba(243, 232, 212, 0.5)';
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THRESHING FLOOR', CX, CHUTE_TOP - 16);
}

function drawTiles() {
    const sorted = [...tiles].sort((a, b) => a.depth - b.depth);
    for (const t of sorted) {
        const scale = chuteScale(t.depth);
        drawBasket(laneX(t.lane, t.depth), chuteY(t.depth), CELL * 0.78 * scale, t.kind);
    }
}

function drawTray() {
    const x = FIELD_X + trayLane * CELL;

    // the stack the tray is carrying, newest on top
    for (let i = 0; i < tray.length; i++) {
        drawBasket(x + CELL / 2, CHUTE_BOT - 14 - i * 22, CELL * 0.72, tray[i]);
    }

    // the basket that goes down next
    if (tray.length) {
        const y = CHUTE_BOT - 14;
        ctx.fillStyle = refusedTimer > 0 ? '#e07a5f' : '#e3b23c';
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 6);
        ctx.lineTo(x - 4, y + 6);
        ctx.lineTo(x + 4, y);
        ctx.closePath();
        ctx.fill();
    }

    // the tray itself
    ctx.fillStyle = refusedTimer > 0 ? '#e07a5f' : '#c79a4e';
    roundRect(x + 2, CHUTE_BOT, CELL - 4, TRAY_H, 6);
    ctx.fill();
    ctx.strokeStyle = '#6b4c22';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(80, 55, 20, 0.6)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
        const lx = x + 2 + ((CELL - 4) * i) / 4;
        ctx.beginPath();
        ctx.moveTo(lx, CHUTE_BOT + 2);
        ctx.lineTo(lx, CHUTE_BOT + TRAY_H - 2);
        ctx.stroke();
    }

    // which bin the tray is standing over
    ctx.strokeStyle = 'rgba(227, 178, 60, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, WELL_TOP, CELL - 2, WELL_H);
    ctx.setLineDash([]);
}

function drawWell() {
    // the storehouse shell
    ctx.fillStyle = '#241a0e';
    roundRect(FIELD_X - 8, WELL_TOP - 10, FIELD_W + 16, WELL_H + 18, 8);
    ctx.fill();
    ctx.strokeStyle = '#6d4e24';
    ctx.lineWidth = 3;
    ctx.stroke();

    // bins
    ctx.strokeStyle = 'rgba(109, 78, 36, 0.5)';
    ctx.lineWidth = 1;
    for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
            ctx.strokeRect(FIELD_X + c * CELL, WELL_TOP + (ROWS - 1 - r) * CELL, CELL, CELL);
        }
    }

    // what is in them
    for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < well[c].length; r++) {
            const kind = well[c][r];
            if (kind === null || kind === undefined) continue;
            drawBasket(
                FIELD_X + c * CELL + CELL / 2,
                WELL_TOP + (ROWS - 1 - r) * CELL + CELL / 2,
                CELL * 0.84,
                kind
            );
        }
    }

    // baskets being carried away
    for (const f of flashes) {
        const k = f.t / 0.45;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, k));
        ctx.strokeStyle = '#f6e3b0';
        ctx.lineWidth = 3;
        const grow = (1 - k) * 10;
        ctx.strokeRect(
            FIELD_X + f.c * CELL - grow,
            WELL_TOP + (ROWS - 1 - f.r) * CELL - grow,
            CELL + grow * 2,
            CELL + grow * 2
        );
        ctx.restore();
    }

    ctx.fillStyle = 'rgba(160, 138, 104, 0.75)';
    ctx.font = '9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STOREHOUSE', CX, WELL_TOP + WELL_H + 18);
}

function drawBanner() {
    if (messageTimer <= 0 || !message) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, messageTimer / 0.5);
    ctx.fillStyle = 'rgba(18, 13, 7, 0.8)';
    ctx.fillRect(0, CHUTE_BOT - 92, CANVAS_W, 34);
    ctx.fillStyle = '#e3b23c';
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(message, CX, CHUTE_BOT - 69);
    ctx.restore();
}

function draw() {
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    sky.addColorStop(0, '#2d2211');
    sky.addColorStop(0.5, '#191109');
    sky.addColorStop(1, '#0d0a06');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (spillTimer > 0) {
        ctx.fillStyle = `rgba(224, 122, 95, ${0.22 * (spillTimer / 0.4)})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    drawChute();
    drawWell();
    drawTiles();
    drawTray();
    drawBanner();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
document.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === ' ' || key === 'Spacebar' || key.startsWith('Arrow')) event.preventDefault();

    if (state === 'idle' || state === 'over') {
        if (key === ' ' || key === 'Spacebar' || key === 'Enter') startGame();
        return;
    }
    if (key === 'p' || key === 'P') {
        togglePause();
        return;
    }
    if (state !== 'running') return;

    switch (key) {
        case 'ArrowLeft': case 'a': case 'A': moveTray(-1); break;
        case 'ArrowRight': case 'd': case 'D': moveTray(1); break;
        case 'ArrowDown': case 's': case 'S': case ' ': case 'Spacebar': setDown(); break;
        case 'ArrowUp': case 'w': case 'W': throwBack(); break;
        default: break;
    }
});

function laneFromClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CANVAS_W;
    return Math.max(0, Math.min(COLS - 1, Math.floor((x - FIELD_X) / CELL)));
}

canvas.addEventListener('pointermove', (event) => {
    if (state !== 'running') return;
    trayLane = laneFromClientX(event.clientX);
});

canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (state === 'idle' || state === 'over') {
        startGame();
        return;
    }
    if (state !== 'running') return;
    trayLane = laneFromClientX(event.clientX);
    if (event.button === 2) throwBack();
    else setDown();
});

canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (state === 'running') throwBack();
});

btnStart.addEventListener('click', startGame);

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
try {
    best = Number(window.localStorage.getItem('firstfruits-best')) || 0;
} catch (e) {
    best = 0;
}
updateHud();

let lastFrame = 0;
function frame(now) {
    const dt = lastFrame ? Math.min(0.05, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    if (state === 'running') step(dt);
    draw();
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
draw();
