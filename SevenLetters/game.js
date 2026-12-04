// Seven Letters — a delivery run down the post road of Asia.
// "Write on a scroll what you see and send it to the seven churches."
//                                                   — Revelation 1:11
//
// The model lives in plain top-level bindings so the Playwright suite can call
// it directly, which is the convention the rest of this collection follows.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const WIDTH = 480;
const HEIGHT = 520;

const ROAD_X0 = 140;              // left kerb
const ROAD_X1 = 340;              // right kerb
const ROAD_MID = (ROAD_X0 + ROAD_X1) / 2;

const BUILDING_H = 90;            // along the road
const DOOR_W = 22;                // doorway depth, measured out from the kerb
const ROWS = 21;                  // building rows per road
const CHURCH_ROWS = [2, 5, 8, 11, 14, 17, 20];
const FIRST_ROW_WY = 360;         // the first row stands this far up the road

const PLAYER_Y = 400;             // the courier never leaves this screen row
const PLAYER_HALF = 14;
const PLAYER_SPEED = 0.30;        // px/ms, held keys

const SCROLL_SPEED = 1.2;         // px/ms, sideways
const START_SCROLLS = 12;
const MAX_SCROLLS = 20;
const BASKET_SCROLLS = 5;

const DELIVER_POINTS = 100;
const ROUTE_BONUS = 200;
const ALL_SEVEN_BONUS = 500;

const START_LIVES = 3;
const GRACE_MS = 1200;

const CHURCHES = [
    'Ephesus', 'Smyrna', 'Pergamum', 'Thyatira', 'Sardis', 'Philadelphia', 'Laodicea',
];

const CLUTTER = [
    { kind: 'cart', w: 42, h: 26, label: 'handcart' },
    { kind: 'jar', w: 28, h: 28, label: 'water jar' },
    { kind: 'sack', w: 32, h: 24, label: 'grain sack' },
    { kind: 'stall', w: 46, h: 22, label: 'market stall' },
];

const BEST_KEY = 'seven-letters-best';

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const lettersEl = document.getElementById('letters');
const scrollsEl = document.getElementById('scrolls');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const statusEl = document.getElementById('status');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let state;                 // 'idle' | 'playing' | 'paused' | 'route-done' | 'over'
let score, best, lives, level, scrolls, delivered, travel, grace;
let player, route, projectiles;
let forcedSeed = null;     // pin the route (the test suite uses this)
let lastTime = null, animId = null;
const keys = { left: false, right: false };

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// px/ms the road comes towards the courier.
function speedFor(lvl) { return Math.min(0.26, 0.09 + (lvl - 1) * 0.025); }

function rectsOverlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// World y -> screen y. The courier sits at PLAYER_Y; the road ahead is above him.
function screenY(wy) { return PLAYER_Y - (wy - travel); }

// The doorway of a building: a strip on its street-facing edge, over the
// middle third of its length along the road.
function doorRect(b) {
    const y0 = b.wy + BUILDING_H / 3;
    const y1 = b.wy + (2 * BUILDING_H) / 3;
    return b.side === 'left'
        ? { x0: ROAD_X0 - DOOR_W, x1: ROAD_X0, y0, y1 }
        : { x0: ROAD_X1, x1: ROAD_X1 + DOOR_W, y0, y1 };
}

// Has a scroll reached this building's doorway? A projectile carries `prevX`
// while it is in flight, so the test is swept and a fast scroll cannot step
// straight over the doorway; without it this is a plain point-in-door test.
function hitsDoor(p, b) {
    const d = doorRect(b);
    if (p.wy < d.y0 || p.wy > d.y1) return false;
    const prev = p.prevX === undefined ? p.x : p.prevX;
    return Math.max(p.x, prev) >= d.x0 && Math.min(p.x, prev) <= d.x1;
}

function playerRect() {
    return {
        x: player.x - PLAYER_HALF,
        y: travel - PLAYER_HALF,
        w: PLAYER_HALF * 2,
        h: PLAYER_HALF * 2,
    };
}

function thingRect(o) {
    return { x: o.x - o.w / 2, y: o.wy - o.h / 2, w: o.w, h: o.h };
}

// ---------------------------------------------------------------------------
// Route generation — same seed, same road.
// ---------------------------------------------------------------------------
function buildRoute(lvl, seed) {
    const rnd = mulberry32(seed);
    const buildings = [];
    let wy = FIRST_ROW_WY;
    let churchIndex = 0;

    for (let row = 0; row < ROWS; row++) {
        const isChurchRow = CHURCH_ROWS.includes(row);
        const churchSide = rnd() < 0.5 ? 'left' : 'right';
        for (const side of ['left', 'right']) {
            const church = isChurchRow && side === churchSide;
            buildings.push({
                side,
                wy,
                kind: church ? 'church' : 'house',
                name: church ? CHURCHES[churchIndex] : null,
                shade: Math.floor(rnd() * 4),
                delivered: false,
                missed: false,
            });
        }
        if (isChurchRow) churchIndex++;
        wy += BUILDING_H + 26 + Math.floor(rnd() * 40);
    }

    const length = wy + 260;

    // Clutter sits in bands down the road, one piece to a band, so there is
    // always a way past it.
    const obstacles = [];
    const bands = 9 + (lvl - 1) * 4;
    const first = FIRST_ROW_WY + 120;
    const span = length - 200 - first;
    for (let i = 0; i < bands; i++) {
        const shape = CLUTTER[Math.floor(rnd() * CLUTTER.length)];
        const bandWy = first + (span * (i + 0.5)) / bands + (rnd() - 0.5) * 36;
        const room = ROAD_X1 - ROAD_X0 - shape.w - 8;
        obstacles.push({
            ...shape,
            wy: bandWy,
            x: ROAD_X0 + 4 + shape.w / 2 + rnd() * room,
        });
    }

    // Scroll baskets, kept clear of the clutter.
    const baskets = [];
    for (let i = 0; i < 5; i++) {
        const w = 26, h = 26;
        const bandWy = first + (span * (i + 0.2)) / 5 + (rnd() - 0.5) * 30;
        let x = ROAD_X0 + 4 + w / 2 + rnd() * (ROAD_X1 - ROAD_X0 - w - 8);
        const basket = { wy: bandWy, x, w, h, taken: false };
        let tries = 0;
        while (tries++ < 12 && obstacles.some((o) => rectsOverlap(thingRect(basket), thingRect(o)))) {
            basket.wy += 46;
            basket.x = ROAD_X0 + 4 + w / 2 + rnd() * (ROAD_X1 - ROAD_X0 - w - 8);
        }
        baskets.push(basket);
    }

    return { buildings, obstacles, baskets, length };
}

function pickSeed() {
    return forcedSeed === null ? Math.floor(Math.random() * 1e9) : forcedSeed + level;
}

// ---------------------------------------------------------------------------
// HUD and overlay
// ---------------------------------------------------------------------------
function updateHud() {
    scoreEl.textContent = score;
    bestEl.textContent = best;
    lettersEl.textContent = `${delivered} / 7`;
    scrollsEl.textContent = scrolls;
    livesEl.textContent = lives;
    levelEl.textContent = level;
}

function setStatus(text) { statusEl.textContent = text; }

function showOverlay(title, sub, scoreLine, button) {
    overlayTitle.textContent = title;
    overlaySub.textContent = sub;
    overlayScore.textContent = scoreLine || '';
    btnStart.textContent = button;
    overlay.classList.add('visible');
}

function hideOverlay() { overlay.classList.remove('visible'); }

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------
function layRoute() {
    route = buildRoute(level, pickSeed());
    travel = 0;
    delivered = 0;
    scrolls = START_SCROLLS;
    projectiles = [];
    grace = 0;
    keys.left = false;
    keys.right = false;
    player = { x: ROAD_MID, lean: 0 };
}

function startGame() {
    score = 0;
    lives = START_LIVES;
    level = 1;
    layRoute();
    state = 'playing';
    hideOverlay();
    setStatus('Out of Patmos — seven churches are waiting.');
    updateHud();
    runLoop();
}

function nextLevel() {
    level++;
    layRoute();
    state = 'playing';
    hideOverlay();
    setStatus(`Road ${level}: the same seven churches, a longer day.`);
    updateHud();
    runLoop();
}

function finishRoute() {
    const all = delivered === 7;
    score += ROUTE_BONUS + (all ? ALL_SEVEN_BONUS : 0);
    state = 'route-done';
    updateHud();
    showOverlay(
        all ? 'Every letter delivered!' : 'End of the road',
        all
            ? 'All seven churches have their letter. The next road runs faster.'
            : `${delivered} of the seven churches had a letter. The next road runs faster.`,
        `Score ${score}`,
        'Next road'
    );
}

function loseLife(obstacle) {
    lives--;
    grace = GRACE_MS;
    player.x = ROAD_MID;
    setStatus(`A stumble over the ${obstacle ? obstacle.label : 'clutter'}!`);
    updateHud();
    if (lives <= 0) endGame();
}

function endGame() {
    state = 'over';
    if (score > best) {
        best = score;
        try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* storage off */ }
    }
    updateHud();
    showOverlay(
        'The journey is over',
        'Rest, and set out again — the letters still have to go round.',
        `Score ${score}   Best ${best}`,
        'Set out again'
    );
}

function togglePause() {
    if (state === 'playing') {
        state = 'paused';
        showOverlay('Resting at the milestone', 'Press P to take up the road again.', `Score ${score}`, 'Carry on');
    } else if (state === 'paused') {
        state = 'playing';
        hideOverlay();
        runLoop();
    }
}

function deliver(b) {
    b.delivered = true;
    delivered++;
    score += DELIVER_POINTS;
    setStatus(`${b.name} has the letter!`);
    updateHud();
}

function throwScroll(side) {
    if (state !== 'playing') return false;
    if (scrolls <= 0) {
        setStatus('The satchel is empty — find a basket of scrolls.');
        return false;
    }
    scrolls--;
    projectiles.push({
        x: player.x,
        prevX: player.x,
        wy: travel,
        vx: side === 'left' ? -SCROLL_SPEED : SCROLL_SPEED,
        side,
        alive: true,
    });
    updateHud();
    return true;
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
function update(dt) {
    if (state !== 'playing') return;

    if (grace > 0) grace = Math.max(0, grace - dt);
    travel += speedFor(level) * dt;

    // The courier
    let move = 0;
    if (keys.left) move -= 1;
    if (keys.right) move += 1;
    player.x += move * PLAYER_SPEED * dt;
    player.x = clamp(player.x, ROAD_X0 + PLAYER_HALF, ROAD_X1 - PLAYER_HALF);
    player.lean = move;

    // Scrolls in flight
    for (const p of projectiles) {
        p.prevX = p.x;
        p.x += p.vx * dt;
        for (const b of route.buildings) {
            if (b.side !== p.side) continue;
            if (!hitsDoor(p, b)) continue;
            p.alive = false;
            if (b.kind === 'church' && !b.delivered) deliver(b);
            else if (b.kind === 'house') setStatus('That door is a neighbour, not a church.');
            break;
        }
        if (p.x < -24 || p.x > WIDTH + 24) p.alive = false;
    }
    projectiles = projectiles.filter((p) => p.alive);

    // Churches left behind
    for (const b of route.buildings) {
        if (b.kind !== 'church' || b.delivered || b.missed) continue;
        if (b.wy + BUILDING_H < travel) {
            b.missed = true;
            setStatus(`A letter never reached ${b.name}.`);
        }
    }

    // Baskets of scrolls
    for (const basket of route.baskets) {
        if (basket.taken) continue;
        if (!rectsOverlap(playerRect(), thingRect(basket))) continue;
        basket.taken = true;
        scrolls = Math.min(MAX_SCROLLS, scrolls + BASKET_SCROLLS);
        setStatus('A basket of fresh scrolls!');
        updateHud();
    }

    // Clutter on the road
    if (grace <= 0) {
        for (const o of route.obstacles) {
            if (rectsOverlap(playerRect(), thingRect(o))) { loseLife(o); break; }
        }
    }

    if (state === 'playing' && travel >= route.length) finishRoute();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function draw() {
    // Verge on both sides
    ctx.fillStyle = '#6a6336';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawVerge();

    // The road itself
    ctx.fillStyle = '#8a7152';
    ctx.fillRect(ROAD_X0, 0, ROAD_X1 - ROAD_X0, HEIGHT);
    drawCobbles();

    ctx.fillStyle = '#5d4b35';
    ctx.fillRect(ROAD_X0 - 4, 0, 4, HEIGHT);
    ctx.fillRect(ROAD_X1, 0, 4, HEIGHT);

    if (route) {
        for (const b of route.buildings) drawBuilding(b);
        for (const basket of route.baskets) drawBasket(basket);
        for (const o of route.obstacles) drawClutter(o);
        for (const p of projectiles) drawFlyingScroll(p);
        drawProgress();
    }
    drawCourier();
}

function drawVerge() {
    ctx.fillStyle = '#5c5530';
    const step = 40;
    const off = route ? -(travel % step) : 0;
    for (let y = off - step; y < HEIGHT + step; y += step) {
        ctx.fillRect(8, y + 10, 6, 14);
        ctx.fillRect(WIDTH - 14, y + 26, 6, 14);
    }
}

function drawCobbles() {
    ctx.strokeStyle = 'rgba(70, 54, 36, 0.55)';
    ctx.lineWidth = 2;
    const step = 46;
    const off = route ? -(travel % step) : 0;
    for (let y = off - step; y < HEIGHT + step; y += step) {
        ctx.beginPath();
        ctx.moveTo(ROAD_X0 + 6, y);
        ctx.lineTo(ROAD_X1 - 6, y);
        ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120, 99, 72, 0.5)';
    ctx.beginPath();
    ctx.moveTo(ROAD_MID, 0);
    ctx.lineTo(ROAD_MID, HEIGHT);
    ctx.stroke();
}

const HOUSE_WALLS = ['#b08d63', '#a57f5b', '#c0a077', '#99785a'];

function drawBuilding(b) {
    const top = screenY(b.wy + BUILDING_H);
    const bottom = screenY(b.wy);
    if (bottom < -40 || top > HEIGHT + 40) return;

    const h = bottom - top;
    const outer = b.side === 'left' ? 12 : ROAD_X1 + 4;
    const inner = b.side === 'left' ? ROAD_X0 - 4 : WIDTH - 12;
    const x = Math.min(outer, inner);
    const w = Math.abs(inner - outer);

    const church = b.kind === 'church';
    ctx.fillStyle = church ? '#d9cdb4' : HOUSE_WALLS[b.shade % HOUSE_WALLS.length];
    ctx.fillRect(x, top, w, h);

    // Roof line towards the street
    ctx.fillStyle = church ? '#8c6b3f' : '#7a5235';
    if (b.side === 'left') ctx.fillRect(x + w - 10, top, 10, h);
    else ctx.fillRect(x, top, 10, h);

    ctx.strokeStyle = 'rgba(50, 36, 24, 0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, top + 1, w - 2, h - 2);

    // Windows
    ctx.fillStyle = church ? '#f0c76a' : 'rgba(60, 44, 30, 0.55)';
    const winX = b.side === 'left' ? x + 16 : x + w - 26;
    ctx.fillRect(winX, top + 12, 12, 12);
    ctx.fillRect(winX, bottom - 26, 12, 12);

    drawDoorway(b, church);

    if (church) {
        drawCross(b, x, w, top, h);
        ctx.fillStyle = '#453121';
        ctx.font = 'bold 11px Segoe UI, sans-serif';
        ctx.textAlign = b.side === 'left' ? 'left' : 'right';
        const labelX = b.side === 'left' ? x + 8 : x + w - 8;
        ctx.fillText(b.name, labelX, top + h / 2 - 16);
        ctx.textAlign = 'left';
    }
}

function drawDoorway(b, church) {
    const d = doorRect(b);
    const yTop = screenY(d.y1);
    const yBottom = screenY(d.y0);
    const alongside = Math.abs((d.y0 + d.y1) / 2 - travel) < BUILDING_H / 6;

    if (church && b.delivered) ctx.fillStyle = '#5f9a5f';
    else if (church && alongside) ctx.fillStyle = '#ffd766';
    else if (church) ctx.fillStyle = '#c08b3c';
    else ctx.fillStyle = '#6d4a2e';
    ctx.fillRect(d.x0, yTop, d.x1 - d.x0, yBottom - yTop);

    if (church && alongside && !b.delivered) {
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 2;
        ctx.strokeRect(d.x0 + 1, yTop + 1, d.x1 - d.x0 - 2, yBottom - yTop - 2);
    }
    if (church && b.delivered) {
        ctx.fillStyle = '#f7efe1';
        ctx.fillRect(d.x0 + 6, yTop + (yBottom - yTop) / 2 - 2, 10, 4);
    }
}

function drawCross(b, x, w, top, h) {
    const cx = b.side === 'left' ? x + 24 : x + w - 24;
    const cy = top + h / 2 + 18;
    ctx.strokeStyle = '#8c6b3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx, cy + 11);
    ctx.moveTo(cx - 7, cy - 4);
    ctx.lineTo(cx + 7, cy - 4);
    ctx.stroke();
}

function drawBasket(basket) {
    if (basket.taken) return;
    const y = screenY(basket.wy);
    if (y < -30 || y > HEIGHT + 30) return;
    ctx.fillStyle = '#c98b3a';
    ctx.fillRect(basket.x - basket.w / 2, y - basket.h / 2, basket.w, basket.h);
    ctx.fillStyle = '#f7efe1';
    for (let i = 0; i < 3; i++) {
        ctx.fillRect(basket.x - 9 + i * 7, y - basket.h / 2 - 5, 5, 10);
    }
    ctx.strokeStyle = '#7c5520';
    ctx.lineWidth = 2;
    ctx.strokeRect(basket.x - basket.w / 2, y - basket.h / 2, basket.w, basket.h);
}

function drawClutter(o) {
    const y = screenY(o.wy);
    if (y < -40 || y > HEIGHT + 40) return;
    const x = o.x - o.w / 2;
    const top = y - o.h / 2;
    if (o.kind === 'jar') {
        ctx.fillStyle = '#9c5f3c';
        ctx.beginPath();
        ctx.ellipse(o.x, y, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6f402a';
        ctx.fillRect(o.x - 4, top - 4, 8, 7);
    } else if (o.kind === 'sack') {
        ctx.fillStyle = '#b8a06a';
        ctx.fillRect(x, top, o.w, o.h);
        ctx.fillStyle = '#8d7748';
        ctx.fillRect(x + o.w / 2 - 5, top - 4, 10, 6);
    } else if (o.kind === 'stall') {
        ctx.fillStyle = '#a3452f';
        ctx.fillRect(x, top, o.w, o.h);
        ctx.fillStyle = '#e8dcc0';
        for (let i = 0; i < 4; i++) ctx.fillRect(x + 3 + i * 11, top + 3, 7, o.h - 6);
    } else {
        ctx.fillStyle = '#7b5733';
        ctx.fillRect(x, top, o.w, o.h);
        ctx.fillStyle = '#3f2c1a';
        ctx.beginPath();
        ctx.arc(x + 9, top + o.h, 7, 0, Math.PI * 2);
        ctx.arc(x + o.w - 9, top + o.h, 7, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawFlyingScroll(p) {
    const y = screenY(p.wy);
    ctx.fillStyle = '#fdf4de';
    ctx.fillRect(p.x - 7, y - 3, 14, 6);
    ctx.fillStyle = '#c98b3a';
    ctx.fillRect(p.x - 8, y - 4, 3, 8);
    ctx.fillRect(p.x + 5, y - 4, 3, 8);
}

function drawCourier() {
    if (!player) return;
    const flash = grace > 0 && Math.floor(grace / 120) % 2 === 0;
    ctx.globalAlpha = flash ? 0.45 : 1;

    const x = player.x;
    const y = PLAYER_Y;
    // Shadow
    ctx.fillStyle = 'rgba(40, 28, 16, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tunic
    ctx.fillStyle = '#4a73b8';
    ctx.fillRect(x - 9, y - 10, 18, 22);
    // Satchel
    ctx.fillStyle = '#c98b3a';
    ctx.fillRect(x + (player.lean >= 0 ? 6 : -14), y - 2, 8, 12);
    // Head
    ctx.fillStyle = '#e8c39a';
    ctx.beginPath();
    ctx.arc(x, y - 17, 8, 0, Math.PI * 2);
    ctx.fill();
    // Hood
    ctx.fillStyle = '#35538a';
    ctx.fillRect(x - 8, y - 25, 16, 6);
    // Legs
    ctx.fillStyle = '#2f2419';
    ctx.fillRect(x - 7, y + 12, 5, 7);
    ctx.fillRect(x + 2, y + 12, 5, 7);

    ctx.globalAlpha = 1;
}

function drawProgress() {
    const done = clamp(travel / route.length, 0, 1);
    ctx.fillStyle = 'rgba(20, 15, 11, 0.55)';
    ctx.fillRect(ROAD_X0, 8, ROAD_X1 - ROAD_X0, 8);
    ctx.fillStyle = '#e9b949';
    ctx.fillRect(ROAD_X0, 8, (ROAD_X1 - ROAD_X0) * done, 8);
    ctx.fillStyle = '#f7efe1';
    for (const b of route.buildings) {
        if (b.kind !== 'church') continue;
        const at = ROAD_X0 + (ROAD_X1 - ROAD_X0) * clamp(b.wy / route.length, 0, 1);
        ctx.fillStyle = b.delivered ? '#5f9a5f' : b.missed ? '#a3452f' : '#f7efe1';
        ctx.fillRect(at - 1, 5, 3, 14);
    }
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
function loop(ts) {
    if (state !== 'playing') { animId = null; return; }
    if (lastTime === null) lastTime = ts;
    let dt = ts - lastTime;
    lastTime = ts;
    if (dt > 50) dt = 50;            // a backgrounded tab must not teleport the road
    update(dt);
    draw();
    animId = requestAnimationFrame(loop);
}

function runLoop() {
    lastTime = null;
    if (animId === null) animId = requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function advanceFromOverlay() {
    if (state === 'route-done') nextLevel();
    else if (state === 'paused') togglePause();
    else startGame();
}

document.addEventListener('keydown', (e) => {
    const k = e.key;

    if (k === 'p' || k === 'P' || k === 'Escape') {
        if (state === 'playing' || state === 'paused') { togglePause(); e.preventDefault(); }
        return;
    }

    const start = k === ' ' || k === 'Spacebar' || k === 'Enter';
    if (state !== 'playing') {
        if (start) { advanceFromOverlay(); e.preventDefault(); }
        return;
    }

    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; e.preventDefault(); }
    else if (k === 'z' || k === 'Z' || k === 'q' || k === 'Q' || k === ',') { throwScroll('left'); e.preventDefault(); }
    else if (k === 'x' || k === 'X' || k === 'e' || k === 'E' || k === '.') { throwScroll('right'); e.preventDefault(); }
    else if (start) e.preventDefault();
});

document.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});

btnStart.addEventListener('click', advanceFromOverlay);

// A key let go while the page is not focused never reaches the keyup handler.
window.addEventListener('blur', () => { keys.left = false; keys.right = false; });

function holdButton(id, side) {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', (e) => {
        if (state === 'playing') keys[side] = true;
        else advanceFromOverlay();
        e.preventDefault();
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
        el.addEventListener(ev, () => { keys[side] = false; });
    }
}
holdButton('btn-left', 'left');
holdButton('btn-right', 'right');

for (const [id, side] of [['btn-throw-left', 'left'], ['btn-throw-right', 'right']]) {
    document.getElementById(id).addEventListener('pointerdown', (e) => {
        if (state === 'playing') throwScroll(side);
        else advanceFromOverlay();
        e.preventDefault();
    });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
best = 0;
try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { best = 0; }
state = 'idle';
score = 0;
lives = START_LIVES;
level = 1;
scrolls = START_SCROLLS;
delivered = 0;
travel = 0;
grace = 0;
projectiles = [];
player = { x: ROAD_MID, lean: 0 };
route = buildRoute(1, forcedSeed === null ? 1 : forcedSeed);
updateHud();
draw();
