// Paul's Voyage — a sailing game across the Mediterranean of Acts 27-28.
//
// "Keep up your courage, for I have faith in God that it will happen just as he
//  told me." — Acts 27:25
//
// The whole game is one fixed 1/60 s step (`simStep`) over a handful of plain
// globals, which is what the Playwright specs in tests/ drive directly. No
// randomness is used anywhere in the simulation, so every run of a leg behaves
// exactly the same way.

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const CANVAS_W = 640;
const CANVAS_H = 480;
const TICK = 1 / 60;

const MAX_SPEED = 170;      // px/s, best point of sail under full canvas
const ACCEL = 55;           // px/s^2 gathering way
const BRAKE = 95;           // px/s^2 losing way
const BASE_TURN = 72;       // deg/s at bare poles

const SAIL_STEPS = [0, 0.34, 0.67, 1];
const SAIL_NAMES = ['Bare poles', 'Storm canvas', 'Working sail', 'Full sail'];

const NO_GO = 42;           // degrees either side of the wind: the no-go zone
const CLOSE_HAULED = 70;    // best close-hauled angle
const BROAD = 120;          // past this the wind is behind the ship
const IN_IRONS = 0.1;       // speed factor inside the no-go zone
const CLOSE_FACTOR = 0.45;  // speed factor just outside it
const RUN_FACTOR = 0.62;    // speed factor dead downwind

const PORT_RADIUS = 28;
const PORT_BONUS = 250;
const PORT_TIME = 9;        // seconds of glass for making a port
const TIME_BONUS = 5;       // points per second left when a leg is finished

const CARGO_RADIUS = 16;
const CARGO_BONUS = 50;

const GROUND_PENALTY = 6;   // seconds lost to a reef
const GROUND_TICKS = 45;    // ticks held fast on the reef

const EDGE = 12;            // how close the hull may come to the world's edge
const BEST_KEY = 'paulsVoyage.best';

// ---------------------------------------------------------------------------
// The legs of the voyage (Acts 27 - 28). Hand-authored, never generated.
// ---------------------------------------------------------------------------
const LEGS = [
    {
        name: 'Caesarea to Myra',
        verse: '"We put out to sea ... and landed at Sidon." — Acts 27:2-3',
        world: { w: 2400, h: 1500 },
        time: 34,
        wind: { base: 200, span: 10, rate: 0.3 },
        start: { x: 200, y: 1320, heading: 340 },
        ports: [
            { name: 'Sidon', x: 620, y: 820 },
            { name: 'Lee of Cyprus', x: 1420, y: 980 },
            { name: 'Patara', x: 1900, y: 1150 },
            { name: 'Myra', x: 2180, y: 300 },
        ],
        reefs: [
            { x: 500, y: 1090, r: 66 },
            { x: 960, y: 520, r: 62 },
            { x: 1000, y: 1180, r: 78 },
            { x: 1700, y: 680, r: 86 },
            { x: 1980, y: 560, r: 68 },
            { x: 2240, y: 920, r: 78 },
            { x: 1480, y: 320, r: 60 },
        ],
        cargo: [
            { x: 360, y: 1060 },
            { x: 900, y: 880 },
            { x: 1700, y: 1100 },
            { x: 2060, y: 760 },
        ],
    },
    {
        name: 'Myra to Fair Havens',
        verse: '"We moved along the coast with difficulty and came to Fair Havens." — Acts 27:8',
        world: { w: 2600, h: 1600 },
        time: 36,
        wind: { base: 300, span: 20, rate: 0.45 },
        start: { x: 2380, y: 260, heading: 215 },
        ports: [
            { name: 'Rhodes', x: 2180, y: 820 },
            { name: 'Cnidus', x: 1760, y: 540 },
            { name: 'Cape Salmone', x: 980, y: 900 },
            { name: 'Fair Havens', x: 320, y: 1360 },
        ],
        reefs: [
            { x: 2120, y: 560, r: 76 },
            { x: 1480, y: 760, r: 88 },
            { x: 1220, y: 360, r: 68 },
            { x: 800, y: 1180, r: 78 },
            { x: 540, y: 740, r: 86 },
            { x: 1420, y: 1320, r: 96 },
            { x: 2040, y: 1120, r: 78 },
            { x: 640, y: 1600, r: 70 },
        ],
        cargo: [
            { x: 2180, y: 900 },
            { x: 1700, y: 1060 },
            { x: 1140, y: 640 },
            { x: 700, y: 1000 },
            { x: 320, y: 480 },
        ],
    },
    {
        name: 'Crete to Malta',
        verse: '"A wind of hurricane force, called the Northeaster, swept down." — Acts 27:14',
        world: { w: 2800, h: 1700 },
        time: 38,
        wind: { base: 60, span: 32, rate: 0.65 },
        start: { x: 2600, y: 1480, heading: 300 },
        ports: [
            { name: 'Lee of Cauda', x: 1900, y: 1180 },
            { name: 'Adrift on Adria', x: 1480, y: 1560 },
            { name: 'The soundings', x: 1120, y: 880 },
            { name: "St Paul's Bay, Malta", x: 300, y: 320 },
        ],
        reefs: [
            { x: 2300, y: 1240, r: 78 },
            { x: 2160, y: 760, r: 84 },
            { x: 1560, y: 1400, r: 88 },
            { x: 1540, y: 980, r: 70 },
            { x: 1280, y: 480, r: 76 },
            { x: 820, y: 1180, r: 92 },
            { x: 760, y: 620, r: 74 },
            { x: 420, y: 980, r: 80 },
            { x: 1900, y: 420, r: 72 },
        ],
        cargo: [
            { x: 2480, y: 980 },
            { x: 1860, y: 820 },
            { x: 1320, y: 1220 },
            { x: 980, y: 420 },
            { x: 540, y: 620 },
            { x: 300, y: 1340 },
        ],
    },
];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
var state = 'idle';          // idle | sailing | paused | legDone | won | lost
var legIndex = 0;
var score = 0;
var best = 0;
var timeLeft = 0;
var portIndex = 0;

var world = { w: CANVAS_W, h: CANVAS_H };
var camera = { x: 0, y: 0 };
var wind = { from: 200, base: 200, span: 0, rate: 0, t: 0 };
var ship = { x: 0, y: 0, heading: 0, speed: 0, sail: SAIL_STEPS[2], groundTicks: 0 };
var sailIndex = 2;
var ports = [];
var reefs = [];
var cargo = [];
var wake = [];
var wakeTick = 0;
var keys = { left: false, right: false };
var steer = { active: false, sx: 0, sy: 0 };
var autoRun = true;

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------
function norm(deg) {
    return ((deg % 360) + 360) % 360;
}

// The shortest signed turn from bearing `a` to bearing `b`, in (-180, 180].
function angleDiff(a, b) {
    let d = norm(b) - norm(a);
    if (d > 180) d -= 360;
    if (d <= -180) d += 360;
    return d;
}

// Compass bearing from one point to another: 0 = north (up), 90 = east.
function bearingTo(x1, y1, x2, y2) {
    return norm((Math.atan2(x2 - x1, y1 - y2) * 180) / Math.PI);
}

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function compassName(deg) {
    return POINTS[Math.round(norm(deg) / 22.5) % 16];
}

// How far off the wind the ship is sailing, 0 (straight into it) to 180 (dead
// downwind). `windFrom` is the bearing the wind blows from.
function apparentAngle(heading, windFrom) {
    return Math.abs(angleDiff(heading, windFrom));
}

// Speed as a fraction of the ship's best, purely as a function of that angle.
function speedFactor(angle) {
    const a = Math.min(180, Math.abs(angle));
    if (a < NO_GO) return IN_IRONS;
    if (a < CLOSE_HAULED) {
        return CLOSE_FACTOR + ((a - NO_GO) / (CLOSE_HAULED - NO_GO)) * (1 - CLOSE_FACTOR);
    }
    if (a <= BROAD) return 1;
    return 1 + ((a - BROAD) / (180 - BROAD)) * (RUN_FACTOR - 1);
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

// Degrees per second the helm can turn the ship: more canvas makes her lazier,
// and a ship with no way on hardly answers at all.
function helmRate() {
    const laden = BASE_TURN * (1.35 - 0.45 * ship.sail);
    const way = ship.speed < 30 ? 0.35 + 0.65 * (ship.speed / 30) : 1;
    return laden * way;
}

function setSail(index) {
    sailIndex = clamp(Math.round(index), 0, SAIL_STEPS.length - 1);
    ship.sail = SAIL_STEPS[sailIndex];
    updateHud();
}

function hoistSail() {
    setSail(sailIndex + 1);
}

function takeInSail() {
    setSail(sailIndex - 1);
}

// ---------------------------------------------------------------------------
// Starting, finishing and losing
// ---------------------------------------------------------------------------
function startGame() {
    score = 0;
    startLeg(0);
}

function startLeg(index) {
    legIndex = clamp(index, 0, LEGS.length - 1);
    const leg = LEGS[legIndex];
    world = { w: leg.world.w, h: leg.world.h };
    wind = { from: leg.wind.base, base: leg.wind.base, span: leg.wind.span, rate: leg.wind.rate, t: 0 };
    ports = leg.ports.map((p) => ({ name: p.name, x: p.x, y: p.y, banked: false }));
    reefs = leg.reefs.map((r) => ({ x: r.x, y: r.y, r: r.r }));
    cargo = leg.cargo.map((c) => ({ x: c.x, y: c.y, taken: false }));
    portIndex = 0;
    timeLeft = leg.time;
    ship = { x: leg.start.x, y: leg.start.y, heading: leg.start.heading, speed: 0, sail: 0, groundTicks: 0 };
    setSail(2);
    wake = [];
    keys.left = false;
    keys.right = false;
    steer.active = false;
    state = 'sailing';
    hideOverlay();
    markLegButton();
    setStatus('Make ' + ports[0].name + '. The wind is ' + compassName(wind.from) + '.');
    updateCamera();
    updateHud();
    draw();
}

function restartLeg() {
    startLeg(legIndex);
}

function nextLeg() {
    if (legIndex + 1 < LEGS.length) startLeg(legIndex + 1);
    else startGame();
}

function finishLeg() {
    score += Math.round(timeLeft) * TIME_BONUS;
    recordBest();
    if (legIndex + 1 >= LEGS.length) {
        state = 'won';
        showOverlay('The whole voyage is yours!',
            'Malta at last, and every soul aboard safe — just as Paul was told. ' +
            'Final score ' + score + '.', 'Sail again');
        setStatus('Safe ashore on Malta. "And so we all reached land safely." — Acts 27:44');
    } else {
        state = 'legDone';
        showOverlay('Leg made good: ' + LEGS[legIndex].name,
            'Every port called at, with ' + Math.ceil(timeLeft) + 's of glass left over. ' +
            'Score ' + score + '.', 'Sail on to ' + LEGS[legIndex + 1].name);
        setStatus('Leg complete. Press Space to sail on.');
    }
    updateHud();
    draw();
}

function loseVoyage() {
    timeLeft = 0;
    state = 'lost';
    recordBest();
    showOverlay('The glass has run out',
        'The season closed before you made ' + (ports[portIndex] ? ports[portIndex].name : 'port') +
        '. Score ' + score + '.', 'Try this leg again');
    setStatus('Out of time. Press Space or R to try the leg again.');
    updateHud();
    draw();
}

function togglePause() {
    if (state === 'sailing') {
        state = 'paused';
        setStatus('Paused. Press P to carry on.');
    } else if (state === 'paused') {
        state = 'sailing';
        setStatus('Make ' + (ports[portIndex] ? ports[portIndex].name : 'port') + '.');
    }
    draw();
}

function recordBest() {
    if (score > best) {
        best = score;
        try {
            window.localStorage.setItem(BEST_KEY, String(best));
        } catch (e) {
            /* file:// or private browsing — the best score simply is not kept */
        }
    }
    updateHud();
}

function loadBest() {
    try {
        const raw = window.localStorage.getItem(BEST_KEY);
        if (raw !== null && !Number.isNaN(Number(raw))) best = Number(raw);
    } catch (e) {
        best = 0;
    }
}

// ---------------------------------------------------------------------------
// The simulation: one 1/60 s tick
// ---------------------------------------------------------------------------
function driftWind() {
    if (!wind.span) return;
    wind.t += TICK;
    wind.from = norm(wind.base + wind.span * Math.sin(wind.t * wind.rate));
}

function steerShip() {
    const rate = helmRate() * TICK;
    if (keys.left && !keys.right) {
        ship.heading = norm(ship.heading - rate);
    } else if (keys.right && !keys.left) {
        ship.heading = norm(ship.heading + rate);
    } else if (steer.active) {
        const target = bearingTo(ship.x, ship.y, camera.x + steer.sx, camera.y + steer.sy);
        const off = angleDiff(ship.heading, target);
        if (Math.abs(off) > 0.5) {
            ship.heading = norm(ship.heading + clamp(off, -rate, rate));
        }
    }
}

function sailShip() {
    const target = MAX_SPEED * speedFactor(apparentAngle(ship.heading, wind.from)) * ship.sail;
    if (ship.speed < target) ship.speed = Math.min(target, ship.speed + ACCEL * TICK);
    else if (ship.speed > target) ship.speed = Math.max(target, ship.speed - BRAKE * TICK);
}

function moveShip() {
    const rad = (ship.heading * Math.PI) / 180;
    ship.x += Math.sin(rad) * ship.speed * TICK;
    ship.y -= Math.cos(rad) * ship.speed * TICK;

    const cx = clamp(ship.x, EDGE, world.w - EDGE);
    const cy = clamp(ship.y, EDGE, world.h - EDGE);
    if (cx !== ship.x || cy !== ship.y) {
        ship.x = cx;
        ship.y = cy;
        ship.speed *= 0.5;   // she comes up short against the open-sea limit
    }

    wakeTick++;
    if (ship.speed > 8 && wakeTick % 7 === 0) {
        // A V of foam either side of the stern, not a rope of dots.
        const rad2 = (ship.heading * Math.PI) / 180;
        const bx = ship.x - Math.sin(rad2) * 12;
        const by = ship.y + Math.cos(rad2) * 12;
        const side = Math.cos(rad2) * 5;
        const side2 = Math.sin(rad2) * 5;
        wake.push({ x: bx + side, y: by + side2, life: 1 });
        wake.push({ x: bx - side, y: by - side2, life: 1 });
        if (wake.length > 60) wake.splice(0, wake.length - 60);
    }
    for (let i = wake.length - 1; i >= 0; i--) {
        wake[i].life -= TICK * 1.3;
        if (wake[i].life <= 0) wake.splice(i, 1);
    }
}

function checkCargo() {
    for (const c of cargo) {
        if (!c.taken && dist(ship.x, ship.y, c.x, c.y) <= CARGO_RADIUS) {
            c.taken = true;
            score += CARGO_BONUS;
            setStatus('Crate of grain aboard. +' + CARGO_BONUS);
        }
    }
}

function checkReefs() {
    for (const r of reefs) {
        const d = dist(ship.x, ship.y, r.x, r.y);
        if (d <= r.r) {
            // Shove the hull back out of the shoal and swing her bow outward, so
            // that when she floats off she is not pointing straight back onto it.
            const bearing = d > 0.001 ? Math.atan2(ship.y - r.y, ship.x - r.x) : -Math.PI / 2;
            ship.x = r.x + Math.cos(bearing) * (r.r + 14);
            ship.y = r.y + Math.sin(bearing) * (r.r + 14);
            ship.heading = norm(bearingTo(r.x, r.y, ship.x, ship.y));
            ship.x = clamp(ship.x, EDGE, world.w - EDGE);
            ship.y = clamp(ship.y, EDGE, world.h - EDGE);
            ship.speed = 0;
            ship.groundTicks = GROUND_TICKS;
            timeLeft = Math.max(0, timeLeft - GROUND_PENALTY);
            setStatus('Aground on a reef! ' + GROUND_PENALTY + 's of glass lost.');
            return;
        }
    }
}

function checkPorts() {
    const p = ports[portIndex];
    if (!p) return;
    if (dist(ship.x, ship.y, p.x, p.y) <= PORT_RADIUS) {
        p.banked = true;
        portIndex++;
        score += PORT_BONUS;
        timeLeft += PORT_TIME;
        if (portIndex >= ports.length) {
            finishLeg();
        } else {
            setStatus('Called at ' + p.name + '. Now make ' + ports[portIndex].name + '.');
        }
    }
}

function updateCamera() {
    camera.x = clamp(ship.x - CANVAS_W / 2, 0, Math.max(0, world.w - CANVAS_W));
    camera.y = clamp(ship.y - CANVAS_H / 2, 0, Math.max(0, world.h - CANVAS_H));
}

function simStep() {
    if (state !== 'sailing') return;
    driftWind();
    if (ship.groundTicks > 0) {
        ship.groundTicks--;
        ship.speed = 0;
    } else {
        steerShip();
        sailShip();
        moveShip();
        checkCargo();
        checkReefs();
        checkPorts();
    }
    updateCamera();
    if (state !== 'sailing') return;     // the leg may have just been finished
    timeLeft -= TICK;
    if (timeLeft <= 0) loseVoyage();
}

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const elLeg = document.getElementById('leg-label');
const elGlass = document.getElementById('glass');
const elPorts = document.getElementById('ports');
const elScore = document.getElementById('score');
const elBest = document.getElementById('best');
const elWind = document.getElementById('wind-label');
const elSail = document.getElementById('sail-label');
const elStatus = document.getElementById('status');
const elOverlay = document.getElementById('overlay');
const elOverlayTitle = document.getElementById('overlay-title');
const elOverlaySub = document.getElementById('overlay-sub');
const elNext = document.getElementById('btn-next');

function updateHud() {
    elLeg.textContent = LEGS[legIndex].name;
    elGlass.textContent = Math.max(0, Math.ceil(timeLeft)) + 's';
    elPorts.textContent = portIndex + ' / ' + ports.length;
    elScore.textContent = String(score);
    elBest.textContent = String(best);
    elWind.textContent = compassName(wind.from) + ' ' + Math.round(norm(wind.from)) + '°';
    elSail.textContent = SAIL_NAMES[sailIndex];
}

function setStatus(text) {
    elStatus.textContent = text;
}

function showOverlay(title, sub, button) {
    elOverlayTitle.textContent = title;
    elOverlaySub.textContent = sub;
    elNext.textContent = button;
    elOverlay.classList.add('visible');
}

function hideOverlay() {
    elOverlay.classList.remove('visible');
}

function markLegButton() {
    document.querySelectorAll('.leg-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.leg) === legIndex);
    });
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function drawSea() {
    const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, '#0d3d5c');
    g.addColorStop(1, '#07293f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Swell: a lattice of short strokes that scrolls with the camera, so the
    // ship visibly makes way across the sea.
    ctx.strokeStyle = 'rgba(146, 198, 224, 0.13)';
    ctx.lineWidth = 1.5;
    const gap = 64;
    const ox = -(camera.x % gap);
    const oy = -(camera.y % gap);
    // The streaks lie along the way the wind is blowing, so the sea itself
    // shows which way it is going.
    const blow = ((norm(wind.from) + 180) * Math.PI) / 180;
    const dx = Math.sin(blow) * 20;
    const dy = -Math.cos(blow) * 20;
    ctx.beginPath();
    for (let y = oy; y < CANVAS_H + gap; y += gap) {
        for (let x = ox; x < CANVAS_W + gap; x += gap) {
            const phase = ((x + camera.x) * 0.01 + (y + camera.y) * 0.013) % 2;
            ctx.moveTo(x, y + phase * 4);
            ctx.lineTo(x + dx, y + phase * 4 + dy);
        }
    }
    ctx.stroke();
}

function drawEdges() {
    // A band of haze where the world ends, so the limit of the sea reads.
    ctx.save();
    ctx.fillStyle = 'rgba(8, 24, 36, 0.75)';
    const left = -camera.x;
    const top = -camera.y;
    const right = world.w - camera.x;
    const bottom = world.h - camera.y;
    if (left > 0) ctx.fillRect(0, 0, left, CANVAS_H);
    if (top > 0) ctx.fillRect(0, 0, CANVAS_W, top);
    if (right < CANVAS_W) ctx.fillRect(right, 0, CANVAS_W - right, CANVAS_H);
    if (bottom < CANVAS_H) ctx.fillRect(0, bottom, CANVAS_W, CANVAS_H - bottom);
    ctx.restore();
}

function drawReefs() {
    for (const r of reefs) {
        const x = r.x - camera.x;
        const y = r.y - camera.y;
        if (x < -r.r - 20 || x > CANVAS_W + r.r + 20 || y < -r.r - 20 || y > CANVAS_H + r.r + 20) continue;

        // Foam ring.
        ctx.strokeStyle = 'rgba(214, 240, 252, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, r.r, 0, Math.PI * 2);
        ctx.stroke();

        // Shoal: a ragged outline derived from the reef's own coordinates, so it
        // is stable from frame to frame without any randomness.
        ctx.fillStyle = '#17465e';
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            const wobble = 0.82 + 0.16 * Math.sin(i * 2.3 + r.x * 0.01 + r.y * 0.013);
            const px = x + Math.cos(a) * r.r * wobble;
            const py = y + Math.sin(a) * r.r * wobble;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#2a6a86';
        for (let i = 0; i < 5; i++) {
            const a = i * 1.7 + r.x * 0.01;
            const rr = r.r * 0.45;
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, r.r * 0.16, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function drawPorts() {
    ports.forEach((p, i) => {
        const x = p.x - camera.x;
        const y = p.y - camera.y;
        const margin = PORT_RADIUS + 6;
        if (x < -margin || x > CANVAS_W + margin || y < -margin || y > CANVAS_H + margin) return;
        const isNext = i === portIndex;

        ctx.strokeStyle = p.banked ? 'rgba(126, 196, 140, 0.9)' : isNext ? '#f0c86a' : 'rgba(240, 200, 106, 0.4)';
        ctx.lineWidth = isNext ? 3 : 2;
        ctx.beginPath();
        ctx.arc(x, y, PORT_RADIUS, 0, Math.PI * 2);
        ctx.stroke();

        // Quay and a little warehouse.
        ctx.fillStyle = p.banked ? '#7ec48c' : '#f0c86a';
        ctx.fillRect(x - 10, y - 2, 20, 5);
        ctx.beginPath();
        ctx.moveTo(x - 9, y - 3);
        ctx.lineTo(x, y - 13);
        ctx.lineTo(x + 9, y - 3);
        ctx.closePath();
        ctx.fill();

        // Only name a port whose marker is wholly on the chart, so half a word
        // never hangs off the edge of the sea.
        if (x > 60 && x < CANVAS_W - 60 && y > 10 && y < CANVAS_H - 24) {
            ctx.fillStyle = p.banked ? 'rgba(170, 224, 182, 0.95)' : '#ffe6ab';
            ctx.font = 'bold 11px Segoe UI, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText((p.banked ? '✓ ' : i + 1 + '. ') + p.name, x, y + PORT_RADIUS + 15);
            ctx.textAlign = 'left';
        }
    });
}

function drawCargo() {
    for (const c of cargo) {
        if (c.taken) continue;
        const x = c.x - camera.x;
        const y = c.y - camera.y;
        if (x < -30 || x > CANVAS_W + 30 || y < -30 || y > CANVAS_H + 30) continue;
        ctx.fillStyle = '#c98f4e';
        ctx.fillRect(x - 8, y - 8, 16, 16);
        ctx.strokeStyle = '#8c5a28';
        ctx.lineWidth = 2;
        ctx.strokeRect(x - 8, y - 8, 16, 16);
        ctx.beginPath();
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x + 8, y);
        ctx.moveTo(x, y - 8);
        ctx.lineTo(x, y + 8);
        ctx.stroke();
    }
}

function drawWake() {
    ctx.fillStyle = 'rgba(226, 244, 252, 0.45)';
    for (const w of wake) {
        ctx.globalAlpha = Math.max(0, w.life) * 0.35;
        ctx.beginPath();
        ctx.arc(w.x - camera.x, w.y - camera.y, 2 + (1 - w.life) * 7, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

function drawShip() {
    const x = ship.x - camera.x;
    const y = ship.y - camera.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((ship.heading * Math.PI) / 180);
    ctx.scale(1.15, 1.15);

    if (ship.groundTicks > 0) {
        ctx.strokeStyle = 'rgba(255, 150, 120, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Hull.
    ctx.fillStyle = '#6b4523';
    ctx.strokeStyle = '#2d1c0d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.quadraticCurveTo(9, -2, 7, 14);
    ctx.lineTo(-7, 14);
    ctx.quadraticCurveTo(-9, -2, 0, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deck planking, so the hull reads as a ship from above.
    ctx.strokeStyle = 'rgba(45, 28, 13, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 13);
    ctx.stroke();

    // The square sail: a yard across the ship with the canvas bellying away
    // from the wind and further aft the more the wind is behind her.
    const off = angleDiff(ship.heading, wind.from);   // + : wind on the starboard bow
    const ang = Math.abs(off);
    const spread = 6 + 7 * ship.sail;
    if (ship.sail > 0) {
        const bellyY = 2 + 11 * (ang / 180);
        const bellyX = -Math.sin((off * Math.PI) / 180) * 7;
        ctx.strokeStyle = '#3a2512';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-spread, -3);
        ctx.lineTo(spread, -3);
        ctx.stroke();

        ctx.fillStyle = '#f5ead2';
        ctx.strokeStyle = '#c0ae88';
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.55 + 0.45 * ship.sail;
        ctx.beginPath();
        ctx.moveTo(-spread, -3);
        ctx.quadraticCurveTo(bellyX, -3 + bellyY * 1.6, spread, -3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // Mast.
    ctx.fillStyle = '#3a2512';
    ctx.beginPath();
    ctx.arc(0, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawWindRose() {
    const cx = CANVAS_W - 58;
    const cy = 58;
    ctx.fillStyle = 'rgba(5, 20, 31, 0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(146, 198, 224, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(190, 220, 236, 0.8)';
    ctx.font = '9px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - 28);

    // The no-go zone, drawn as a wedge pointing into the wind.
    const toWind = (norm(wind.from) * Math.PI) / 180;
    ctx.fillStyle = 'rgba(255, 120, 110, 0.22)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 38, toWind - Math.PI / 2 - (NO_GO * Math.PI) / 180,
            toWind - Math.PI / 2 + (NO_GO * Math.PI) / 180);
    ctx.closePath();
    ctx.fill();

    // The wind arrow: it flies with the wind, from its source to the centre.
    const sx = cx + Math.sin(toWind) * 32;
    const sy = cy - Math.cos(toWind) * 32;
    ctx.strokeStyle = '#8fd6f5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.fillStyle = '#8fd6f5';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - Math.sin(toWind - 0.4) * 11, cy + Math.cos(toWind - 0.4) * 11);
    ctx.lineTo(cx - Math.sin(toWind + 0.4) * 11, cy + Math.cos(toWind + 0.4) * 11);
    ctx.closePath();
    ctx.fill();

    // The ship's own heading, as a thin needle.
    const hr = (ship.heading * Math.PI) / 180;
    ctx.strokeStyle = '#f0c86a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(hr) * 24, cy - Math.cos(hr) * 24);
    ctx.stroke();
    ctx.textAlign = 'left';
}

function drawCoursePointer() {
    const p = ports[portIndex];
    if (!p) return;
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    if (sx > 20 && sx < CANVAS_W - 20 && sy > 20 && sy < CANVAS_H - 20) return;

    const b = bearingTo(ship.x, ship.y, p.x, p.y);
    const rad = (b * Math.PI) / 180;

    // Walk out from the middle of the chart along that bearing until we meet
    // the border, so the pointer always sits on the edge nearest the port.
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    const inset = 34;
    const tx = dx > 0.0001 ? (CANVAS_W - inset - CANVAS_W / 2) / dx
        : dx < -0.0001 ? (inset - CANVAS_W / 2) / dx : Infinity;
    const ty = dy > 0.0001 ? (CANVAS_H - inset - CANVAS_H / 2) / dy
        : dy < -0.0001 ? (inset - CANVAS_H / 2) / dy : Infinity;
    const t = Math.min(tx, ty);
    const cx = CANVAS_W / 2 + dx * t;
    const cy = CANVAS_H / 2 + dy * t;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.fillStyle = 'rgba(240, 200, 106, 0.9)';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(8, 8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const label = p.name + ' ' + Math.round(dist(ship.x, ship.y, p.x, p.y) / 10) + ' leagues';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    // Clear of the arrow itself: inboard of it, and below or above as the
    // edge allows.
    const lx = clamp(cx, 78, CANVAS_W - 78);
    const ly = cy < CANVAS_H / 2 ? Math.min(cy + 30, CANVAS_H - 10) : Math.max(cy - 20, 16);
    const w = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(5, 20, 31, 0.72)';
    ctx.fillRect(lx - w / 2 - 5, ly - 11, w + 10, 15);
    ctx.fillStyle = 'rgba(255, 230, 171, 0.95)';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly);
    ctx.textAlign = 'left';
}

function drawSailGauge() {
    const x = 16;
    const y = CANVAS_H - 26;
    ctx.fillStyle = 'rgba(5, 20, 31, 0.72)';
    ctx.fillRect(x - 6, y - 16, 150, 30);
    ctx.fillStyle = 'rgba(190, 220, 236, 0.85)';
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.fillText(SAIL_NAMES[sailIndex], x, y - 3);
    for (let i = 1; i < SAIL_STEPS.length; i++) {
        ctx.fillStyle = i <= sailIndex ? '#f0c86a' : 'rgba(146, 198, 224, 0.3)';
        ctx.fillRect(x + (i - 1) * 16, y + 3, 12, 7);
    }
    const angle = apparentAngle(ship.heading, wind.from);
    ctx.fillStyle = angle < NO_GO ? '#ff8a7a' : 'rgba(190, 220, 236, 0.85)';
    ctx.fillText(angle < NO_GO ? 'In irons!' : Math.round(angle) + '° off the wind', x + 62, y + 10);
}

function draw() {
    drawSea();
    drawWake();
    drawReefs();
    drawCargo();
    drawPorts();
    drawEdges();
    drawShip();
    drawCoursePointer();
    drawWindRose();
    drawSailGauge();

    if (state === 'paused') {
        ctx.fillStyle = 'rgba(4, 17, 28, 0.6)';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.fillStyle = '#f0c86a';
        ctx.font = 'bold 26px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Paused', CANVAS_W / 2, CANVAS_H / 2);
        ctx.textAlign = 'left';
    }
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
function advanceFromOverlay() {
    if (state === 'idle' || state === 'won') startGame();
    else if (state === 'legDone') nextLeg();
    else if (state === 'lost') restartLeg();
}

document.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true;
        e.preventDefault();
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true;
        e.preventDefault();
    } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        hoistSail();
        e.preventDefault();
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        takeInSail();
        e.preventDefault();
    } else if (k === ' ' || k === 'Enter') {
        if (state === 'paused') togglePause();
        else if (state !== 'sailing') advanceFromOverlay();
        e.preventDefault();
    } else if (k === 'p' || k === 'P') {
        togglePause();
    } else if (k === 'r' || k === 'R') {
        restartLeg();
    }
});

document.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});

function pointerPosition(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        sx: ((e.clientX - rect.left) * canvas.width) / rect.width,
        sy: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
}

canvas.addEventListener('pointerdown', (e) => {
    const p = pointerPosition(e);
    steer.active = true;
    steer.sx = p.sx;
    steer.sy = p.sy;
    if (canvas.setPointerCapture) {
        try {
            canvas.setPointerCapture(e.pointerId);
        } catch (err) {
            /* capture is a nicety, not a requirement */
        }
    }
    e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
    if (!steer.active) return;
    const p = pointerPosition(e);
    steer.sx = p.sx;
    steer.sy = p.sy;
});

function releasePointer() {
    steer.active = false;
}
canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('pointerleave', releasePointer);

elNext.addEventListener('click', advanceFromOverlay);
document.getElementById('btn-more-sail').addEventListener('click', hoistSail);
document.getElementById('btn-less-sail').addEventListener('click', takeInSail);
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', restartLeg);
document.querySelectorAll('.leg-btn').forEach((b) => {
    b.addEventListener('click', () => {
        score = 0;
        startLeg(Number(b.dataset.leg));
    });
});

// ---------------------------------------------------------------------------
// Boot and the render loop
// ---------------------------------------------------------------------------
function idleScene() {
    const leg = LEGS[0];
    world = { w: leg.world.w, h: leg.world.h };
    wind = { from: leg.wind.base, base: leg.wind.base, span: leg.wind.span, rate: leg.wind.rate, t: 0 };
    ports = leg.ports.map((p) => ({ name: p.name, x: p.x, y: p.y, banked: false }));
    reefs = leg.reefs.map((r) => ({ x: r.x, y: r.y, r: r.r }));
    cargo = leg.cargo.map((c) => ({ x: c.x, y: c.y, taken: false }));
    ship = { x: leg.start.x, y: leg.start.y, heading: leg.start.heading, speed: 0, sail: SAIL_STEPS[2], groundTicks: 0 };
    timeLeft = leg.time;
    portIndex = 0;
    updateCamera();
}

let lastFrame = 0;
let carry = 0;

function frame(now) {
    if (autoRun) {
        if (!lastFrame) lastFrame = now;
        carry += Math.min(0.25, (now - lastFrame) / 1000);
        lastFrame = now;
        let guard = 0;
        while (carry >= TICK && guard < 240) {
            simStep();
            carry -= TICK;
            guard++;
        }
        updateHud();
        draw();
    } else {
        lastFrame = 0;
        carry = 0;
    }
    requestAnimationFrame(frame);
}

loadBest();
idleScene();
updateHud();
draw();
requestAnimationFrame(frame);
