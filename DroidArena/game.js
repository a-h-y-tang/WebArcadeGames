// ---------------------------------------------------------------------------
// The Lion and the Bear — a twin-stick game of guarding the flock.
//
// "Thy servant kept his father's sheep, and there came a lion, and a bear, and
// took a lamb out of the flock: and I went out after him, and smote him, and
// delivered it out of his mouth." — 1 Samuel 17:34-35
//
// David walks one way and slings another. Wolves run at him, thieves throw
// stones, bears carry lambs off and a lion crouches and springs. Raiders are
// driven off, never killed.
//
// One classic (non-module) script, so the Playwright tests can reach the state
// and the rules as plain globals. All movement is per second and goes through
// step(dt), so tests can run the game without waiting for real frames.
// ---------------------------------------------------------------------------

// --- The field, in its own units; fitField() scales it to the window ---
const FIELD_W = 640;
const FIELD_H = 480;
const CANVAS_W = FIELD_W;
const CANVAS_H = FIELD_H;
const WALL = 14;

// --- Sizes (radii) ---
const PLAYER_R = 9;
const WOLF_R = 9;
const BEAR_R = 14;
const THIEF_R = 10;
const LION_R = 14;
const LAMB_R = 7;
const STONE_R = 3;
const THROWN_R = 4;

// --- David ---
const PLAYER_SPEED = 175;           // px/s, the same in every direction
const STONE_SPEED = 520;
const SLING_INTERVAL = 0.13;        // seconds between stones while aiming
const RESPAWN_INVULN = 1.8;
const START_LIVES = 3;
const EXTRA_LIFE_EVERY = 25000;

// --- Raiders ---
const WOLF_BASE_SPEED = 54;
const WOLF_NIGHT_SPEED = 5;         // added each night...
const WOLF_MAX_SPEED = 118;         // ...up to this
const WOLF_WOBBLE = 0.3;            // sideways drift, as a fraction of speed
const BEAR_SPEED = 38;
const BEAR_TURN_MIN = 1.1;
const BEAR_TURN_MAX = 2.6;
const BEAR_KNOCKBACK = 7;           // px a stone shoves a bear
const BEAR_GRIP = 4;                // stones before it drops a lamb
const THIEF_SPEED = 32;
const THIEF_THROW_INTERVAL = 1.9;
const THROWN_SPEED = 165;
const LION_PROWL_SPEED = 62;
const LION_SPRING_SPEED = 330;
const LION_CROUCH = 0.65;           // the warning before a spring
const LION_SPRING = 0.7;
const LION_REST = 0.9;
const LION_REACH = 280;             // springs only from this near

// --- Lambs ---
const LAMB_SPEED = 26;
const LAMB_TURN_MIN = 0.8;
const LAMB_TURN_MAX = 2.0;
const LAMB_SHAKEN = 3;              // seconds bears leave a delivered lamb alone

// --- Scoring ---
const SCORE_WOLF = 100;
const SCORE_THIEF = 200;
const SCORE_LION = 1500;
const SCORE_DELIVER = 500;          // a lamb out of a bear's mouth
const RESCUE_VALUES = [1000, 2000, 3000, 4000, 5000];
const POPUP_LIFE = 0.9;

// --- Pace ---
const MIN_SPAWN_DIST = 110;
const INTRO_DELAY = 1.6;            // raiders wait while the night is named
const CLEAR_DELAY = 1.6;
const MAX_STEP = 1 / 60;            // longest slice of time simulated at once

const BEST_KEY = 'droid-arena-best';        // the game's first name; keeps old scores
const STARS_KEY = 'lion-and-bear-stars';

const rock = (x, y, r) => ({ kind: 'rock', x, y, r });
const pool = (x, y, r) => ({ kind: 'pool', x, y, r });

// Twelve nights, named from the psalm David wrote. `lion` is how many stones
// it takes to drive the lion off.
const NIGHTS = [
    { name: 'The LORD Is My Shepherd', verse: 'Psalm 23:1', wolves: 6, thieves: 0, bears: 0, lambs: 3, features: [] },
    { name: 'I Shall Not Want', verse: 'Psalm 23:1', wolves: 8, thieves: 0, bears: 1, lambs: 4,
        features: [rock(150, 120, 26), rock(490, 360, 26)] },
    { name: 'Beside the Still Waters', verse: 'Psalm 23:2', wolves: 10, thieves: 1, bears: 1, lambs: 4,
        features: [pool(170, 240, 60), pool(470, 240, 60)] },
    { name: 'He Restoreth My Soul', verse: 'Psalm 23:3', wolves: 6, thieves: 0, bears: 1, lambs: 4, lion: 10,
        features: [rock(160, 130, 24), rock(480, 130, 24), rock(160, 350, 24), rock(480, 350, 24)] },
    { name: 'Paths of Righteousness', verse: 'Psalm 23:3', wolves: 12, thieves: 1, bears: 1, lambs: 4,
        features: [130, 260, 380, 510].flatMap((x) => [rock(x, 130, 20), rock(x, 350, 20)]) },
    { name: 'For His Name’s Sake', verse: 'Psalm 23:3', wolves: 13, thieves: 2, bears: 1, lambs: 5,
        features: [pool(320, 100, 38), pool(320, 380, 38), rock(130, 240, 28), rock(510, 240, 28)] },
    { name: 'The Valley of the Shadow', verse: 'Psalm 23:4', wolves: 15, thieves: 2, bears: 2, lambs: 5,
        features: [rock(130, 110, 40), rock(320, 95, 32), rock(510, 110, 40),
            rock(130, 370, 40), rock(320, 385, 32), rock(510, 370, 40)] },
    { name: 'I Will Fear No Evil', verse: 'Psalm 23:4', wolves: 10, thieves: 2, bears: 1, lambs: 5, lion: 14,
        features: [rock(200, 240, 30), rock(440, 240, 30), pool(320, 110, 34), pool(320, 370, 34)] },
    { name: 'Thy Rod and Thy Staff', verse: 'Psalm 23:4', wolves: 17, thieves: 3, bears: 2, lambs: 5,
        features: [rock(130, 110, 24), rock(225, 175, 20), rock(415, 305, 20), rock(510, 370, 24)] },
    { name: 'A Table Prepared', verse: 'Psalm 23:5', wolves: 18, thieves: 3, bears: 2, lambs: 6,
        features: [pool(130, 130, 44), pool(510, 350, 44), rock(510, 130, 30), rock(130, 350, 30)] },
    { name: 'My Cup Runneth Over', verse: 'Psalm 23:5', wolves: 20, thieves: 4, bears: 2, lambs: 6,
        features: [pool(150, 150, 50), pool(490, 150, 50), pool(150, 330, 50), pool(490, 330, 50)] },
    { name: 'The House of the LORD', verse: 'Psalm 23:6', wolves: 14, thieves: 3, bears: 2, lambs: 6, lion: 18,
        features: [rock(170, 240, 22), rock(470, 240, 22), rock(320, 100, 22), rock(320, 380, 22),
            rock(210, 135, 18), rock(430, 135, 18), rock(210, 345, 18), rock(430, 345, 18)] },
];

// The endless game: the twelve fields in turn, with ever more raiders.
function longWatchNight(n) {
    const lion = n % 4 === 0;
    return {
        name: 'The Long Watch',
        verse: 'Psalm 121:4',
        wolves: Math.min(6 + 2 * n, 26) - (lion ? 6 : 0),
        bears: Math.min(Math.floor(n / 2), 4),
        thieves: n < 2 ? 0 : Math.min(1 + Math.floor((n - 2) / 2), 5),
        lambs: Math.max(3, 5 - Math.floor((n - 1) / 3)),
        lion: lion ? Math.min(8 + n, 30) : 0,
        features: NIGHTS[(n - 1) % NIGHTS.length].features,
    };
}

// --- DOM ---
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const overlay = $('overlay');
const btnStart = $('btn-start');

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state = 'idle';
let score = 0;
let lives = START_LIVES;
let night = 1;
let longWatch = false;
let highScore = 0;
let rescueIndex = 0;
let nextExtraLife = EXTRA_LIFE_EVERY;
let introTimer = 0;
let clearTimer = 0;
let packsLeft = 0;          // packs of wolves still to come tonight
let lambsTotal = 0;
let lambsSaved = 0;
let lambsLost = 0;
let livesLost = 0;          // this night
let starsByNight = new Array(NIGHTS.length).fill(0);
let mouseAim = null;        // field position the mouse is slinging at
let clock = 0;              // drives animation only
const player = { x: FIELD_W / 2, y: FIELD_H / 2, invuln: 0, aimX: 1, aimY: 0, cooldown: 0 };
const move = { x: 0, y: 0 };
const aim = { x: 0, y: 0 };
const stones = [];
const thrown = [];
const enemies = [];
const lambs = [];
const features = [];
const fleeing = [];         // raiders on their way out: only for show
const particles = [];
const popups = [];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

function hits(a, b, ra, rb) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const r = ra + rb;
    return dx * dx + dy * dy <= r * r;
}

const RADIUS = { wolf: WOLF_R, bear: BEAR_R, thief: THIEF_R, lion: LION_R };
const radiusOf = (e) => RADIUS[e.type];

// Keeps a walker inside the wall and out of rocks and water. True if it was
// pushed back. Features are round and well apart, so walkers slide past them.
function confine(e, r) {
    const x = e.x, y = e.y;
    for (const f of features) {
        const dx = e.x - f.x;
        const dy = e.y - f.y;
        const d = Math.hypot(dx, dy);
        const min = f.r + r;
        if (d >= min) continue;
        e.x = f.x + (d ? dx / d : 1) * min;
        e.y = f.y + (d ? dy / d : 0) * min;
    }
    e.x = clamp(e.x, WALL + r, FIELD_W - WALL - r);
    e.y = clamp(e.y, WALL + r, FIELD_H - WALL - r);
    return e.x !== x || e.y !== y;
}

// Has a stone hit the wall or a rock? Stones cross water.
function stoneStopped(s, r) {
    return s.x < WALL + r || s.x > FIELD_W - WALL - r ||
        s.y < WALL + r || s.y > FIELD_H - WALL - r ||
        features.some((f) => f.kind === 'rock' && hits(s, f, r, f.r));
}

function wolfSpeed(n) {
    return Math.min(WOLF_BASE_SPEED + (n - 1) * WOLF_NIGHT_SPEED, WOLF_MAX_SPEED);
}

function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* storage is blocked */ }
}

function recall(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}

function loadStars() {
    let saved = null;
    try { saved = JSON.parse(recall(STARS_KEY)); } catch (e) { /* damaged */ }
    starsByNight = NIGHTS.map((_, i) => {
        const s = Array.isArray(saved) ? saved[i] : 0;
        return Number.isInteger(s) && s >= 0 && s <= 3 ? s : 0;
    });
}

function unlockedNights() {
    let last = 0;
    starsByNight.forEach((s, i) => { if (s > 0) last = i + 1; });
    return Math.min(NIGHTS.length, last + 1);
}

// ---------------------------------------------------------------------------
// Setting out a night
// ---------------------------------------------------------------------------

function spawnWolf(x, y) {
    const e = { type: 'wolf', x, y, face: 1, phase: rand(0, Math.PI * 2), wobble: rand(2.5, 4.5) };
    enemies.push(e);
    return e;
}

function spawnBear(x, y) {
    const e = { type: 'bear', x, y, face: 1, vx: 0, vy: 0, turnTimer: 0, lamb: null, grip: 0 };
    pickBearDirection(e);
    enemies.push(e);
    return e;
}

function spawnThief(x, y) {
    const e = {
        type: 'thief', x, y, face: 1, anchorX: x, anchorY: y, anchorTimer: rand(1, 3),
        fireTimer: rand(THIEF_THROW_INTERVAL * 0.4, THIEF_THROW_INTERVAL),
    };
    enemies.push(e);
    return e;
}

function spawnLion(x, y, hp) {
    const e = {
        type: 'lion', x, y, face: 1, hp, maxHp: hp, mode: 'prowl', modeTimer: rand(1.4, 2.2),
        side: Math.random() < 0.5 ? -1 : 1, vx: 0, vy: 0, flash: 0,
    };
    enemies.push(e);
    return e;
}

function spawnLamb(x, y) {
    const l = { x, y, vx: 0, vy: 0, face: 1, turnTimer: 0, bob: rand(0, Math.PI * 2), shaken: 0 };
    pickLambDirection(l);
    lambs.push(l);
    return l;
}

// A random clear spot a safe distance from David.
function safeSpawnPoint(r) {
    for (let attempt = 0; attempt < 400; attempt++) {
        const p = {
            x: rand(WALL + r + 2, FIELD_W - WALL - r - 2),
            y: rand(WALL + r + 2, FIELD_H - WALL - r - 2),
        };
        if (Math.hypot(p.x - player.x, p.y - player.y) < MIN_SPAWN_DIST) continue;
        if (features.some((f) => hits(p, f, r + 2, f.r))) continue;
        return p;
    }
    // All but impossible; the corner furthest from David is always clear.
    return {
        x: player.x > FIELD_W / 2 ? WALL + r + 2 : FIELD_W - WALL - r - 2,
        y: player.y > FIELD_H / 2 ? WALL + r + 2 : FIELD_H - WALL - r - 2,
    };
}

// A spot against one of the walls, for raiders that arrive during the night.
function edgePoint(r) {
    const near = WALL + r + 2;
    for (let attempt = 0; attempt < 200; attempt++) {
        const p = Math.random() < 0.5
            ? { x: rand(near, FIELD_W - near), y: Math.random() < 0.5 ? near : FIELD_H - near }
            : { x: Math.random() < 0.5 ? near : FIELD_W - near, y: rand(near, FIELD_H - near) };
        if (Math.hypot(p.x - player.x, p.y - player.y) >= MIN_SPAWN_DIST * 1.4) return p;
    }
    return safeSpawnPoint(r);
}

// An empty field, raiders awake. Tests build exact scenes on top of this.
function clearEntities() {
    for (const list of [enemies, lambs, stones, thrown, features, fleeing, particles, popups]) list.length = 0;
    introTimer = 0;
    packsLeft = 0;
}

function currentNight() {
    return longWatch ? longWatchNight(night) : NIGHTS[night - 1];
}

function loadNight(n) {
    night = n;
    const plan = currentNight();
    clearEntities();
    features.push(...plan.features);
    const place = (count, r, spawn) => {
        for (let i = 0; i < count; i++) {
            const p = safeSpawnPoint(r);
            spawn(p.x, p.y);
        }
    };
    place(plan.lambs, LAMB_R, spawnLamb);
    place(plan.wolves, WOLF_R, spawnWolf);
    place(plan.bears, BEAR_R, spawnBear);
    place(plan.thieves, THIEF_R, spawnThief);
    if (plan.lion) place(1, LION_R, (x, y) => spawnLion(x, y, plan.lion));
    rescueIndex = 0;
    clearTimer = 0;
    introTimer = INTRO_DELAY;
    packsLeft = longWatch ? 0 : extraPacks(n);
    lambsTotal = plan.lambs;
    lambsSaved = lambsLost = livesLost = 0;
    updateHud();
}

// Packs that follow the first one: none on nights 1-2, then one, then two.
const extraPacks = (n) => (n < 3 ? 0 : n < 9 ? 1 : 2);

function nextPack() {
    packsLeft -= 1;
    const count = Math.ceil(currentNight().wolves * 0.6);
    for (let i = 0; i < count; i++) {
        const p = edgePoint(WOLF_R);
        spawnWolf(p.x, p.y);
    }
    popup(FIELD_W / 2, 60, 'another pack!', '#ffd34d');
}

// Bears cannot be driven off, so they do not hold a night open.
function raidersLeft() {
    return enemies.reduce((n, e) => n + (e.type === 'bear' ? 0 : 1), 0);
}

function centrePlayer() {
    player.x = FIELD_W / 2;
    player.y = FIELD_H / 2;
}

// ---------------------------------------------------------------------------
// How everything moves
// ---------------------------------------------------------------------------

// Bears walk along one axis at a time, more often than not toward a lamb.
function pickBearDirection(b) {
    let dx = rand(-1, 1);
    let dy = rand(-1, 1);
    if (lambs.length && Math.random() < 0.6) {
        const near = lambs.reduce((a, l) => (
            Math.hypot(l.x - b.x, l.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? l : a));
        dx = near.x - b.x;
        dy = near.y - b.y;
    }
    const alongX = Math.abs(dx) > Math.abs(dy);
    b.vx = alongX ? Math.sign(dx) * BEAR_SPEED : 0;
    b.vy = alongX ? 0 : (Math.sign(dy) || 1) * BEAR_SPEED;
    b.turnTimer = rand(BEAR_TURN_MIN, BEAR_TURN_MAX);
}

function pickLambDirection(l) {
    const a = rand(0, Math.PI * 2);
    l.vx = Math.cos(a) * LAMB_SPEED;
    l.vy = Math.sin(a) * LAMB_SPEED;
    l.turnTimer = rand(LAMB_TURN_MIN, LAMB_TURN_MAX);
}

function updateWolf(e, dt) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = wolfSpeed(night);
    e.phase += dt * e.wobble;
    e.face = dx < 0 ? -1 : 1;
    // Straight at David, with a sway so that a pack spreads out.
    const sway = Math.sin(e.phase) * WOLF_WOBBLE;
    e.x += ((dx / d) + (-dy / d) * sway) * speed * dt;
    e.y += ((dy / d) + (dx / d) * sway) * speed * dt;
    confine(e, WOLF_R);
}

function updateBear(e, dt) {
    if (e.lamb) {
        carryOff(e, dt);
        return;
    }
    e.turnTimer -= dt;
    if (e.turnTimer <= 0) pickBearDirection(e);
    if (e.vx) e.face = Math.sign(e.vx);
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (confine(e, BEAR_R)) {
        // Turn back from whatever is ahead, but keep the timer running, or a
        // bear against a wall would walk along it for ever.
        e.vx = -e.vx;
        e.vy = -e.vy;
    }
    for (let i = lambs.length - 1; i >= 0; i--) {
        if (lambs[i].shaken > 0 || !hits(lambs[i], e, LAMB_R, BEAR_R)) continue;
        e.lamb = lambs[i];
        e.grip = BEAR_GRIP;
        lambs.splice(i, 1);
        break;
    }
}

// With a lamb in its mouth, a bear makes for the nearest edge of the field.
function carryOff(e, dt) {
    const edges = [
        [e.x - WALL, -1, 0], [FIELD_W - WALL - e.x, 1, 0],
        [e.y - WALL, 0, -1], [FIELD_H - WALL - e.y, 0, 1],
    ].sort((a, b) => a[0] - b[0]);
    const [gap, dx, dy] = edges[0];
    if (gap <= BEAR_R + 0.5) {
        e.lamb = null;
        lambsLost += 1;
        popup(e.x, e.y - 16, 'a lamb is lost', '#ffb4a2');
        pickBearDirection(e);
        return;
    }
    if (dx) e.face = dx;
    // The slight drift takes it round a rock that is dead ahead.
    e.x += (dx + dy * 0.15) * BEAR_SPEED * dt;
    e.y += (dy + dx * 0.15) * BEAR_SPEED * dt;
    confine(e, BEAR_R);
}

function dropLamb(e) {
    const l = e.lamb;
    e.lamb = null;
    l.x = e.x;
    l.y = e.y;
    l.shaken = LAMB_SHAKEN;
    lambs.push(l);
    pickLambDirection(l);
    addScore(SCORE_DELIVER);
    popup(e.x, e.y - 18, 'delivered +' + SCORE_DELIVER, '#ffe08a');
}

function updateThief(e, dt) {
    e.anchorTimer -= dt;
    const dx = e.anchorX - e.x;
    const dy = e.anchorY - e.y;
    const d = Math.hypot(dx, dy);
    if (e.anchorTimer <= 0 || d < 6) {
        const p = safeSpawnPoint(THIEF_R);
        e.anchorX = p.x;
        e.anchorY = p.y;
        e.anchorTimer = rand(1.5, 3.5);
    } else {
        e.x += (dx / d) * THIEF_SPEED * dt;
        e.y += (dy / d) * THIEF_SPEED * dt;
    }
    confine(e, THIEF_R);
    e.face = player.x < e.x ? -1 : 1;

    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
        e.fireTimer = THIEF_THROW_INTERVAL;
        const ax = player.x - e.x;
        const ay = player.y - e.y;
        const ad = Math.hypot(ax, ay) || 1;
        thrown.push({ x: e.x, y: e.y, vx: (ax / ad) * THROWN_SPEED, vy: (ay / ad) * THROWN_SPEED });
    }
}

// prowl (circle in) -> crouch (hold still: the warning) -> spring (straight) -> rest
function updateLion(e, dt) {
    e.modeTimer -= dt;
    e.flash = Math.max(0, e.flash - dt);
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (e.mode !== 'spring') e.face = dx < 0 ? -1 : 1;

    if (e.mode === 'prowl') {
        const pull = d > 170 ? 1 : d < 120 ? -0.6 : 0;
        const ux = (dx / d) * pull + (-dy / d) * e.side;
        const uy = (dy / d) * pull + (dx / d) * e.side;
        const u = Math.hypot(ux, uy) || 1;
        e.x += (ux / u) * LION_PROWL_SPEED * dt;
        e.y += (uy / u) * LION_PROWL_SPEED * dt;
        if (confine(e, LION_R)) e.side = -e.side;
        if (e.modeTimer <= 0 && d < LION_REACH) {
            e.mode = 'crouch';
            e.modeTimer = LION_CROUCH;
        }
    } else if (e.mode === 'crouch') {
        if (e.modeTimer <= 0) {
            e.mode = 'spring';
            e.modeTimer = LION_SPRING;
            e.vx = (dx / d) * LION_SPRING_SPEED;
            e.vy = (dy / d) * LION_SPRING_SPEED;
        }
    } else if (e.mode === 'spring') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (confine(e, LION_R) || e.modeTimer <= 0) {
            e.mode = 'rest';
            e.modeTimer = LION_REST;
        }
    } else if (e.modeTimer <= 0) {
        e.mode = 'prowl';
        e.modeTimer = rand(1.4, 2.4);
    }
}

function updateLamb(l, dt) {
    l.turnTimer -= dt;
    l.shaken = Math.max(0, l.shaken - dt);
    l.bob += dt * 8;
    if (l.turnTimer <= 0) pickLambDirection(l);
    l.x += l.vx * dt;
    l.y += l.vy * dt;
    if (confine(l, LAMB_R)) {
        l.vx = -l.vx;
        l.vy = -l.vy;
    }
    l.face = l.vx < 0 ? -1 : 1;
}

const UPDATE = { wolf: updateWolf, bear: updateBear, thief: updateThief, lion: updateLion };

function setMove(x, y) {
    move.x = x;
    move.y = y;
}

function setAim(x, y) {
    aim.x = x;
    aim.y = y;
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

function addScore(points) {
    score += points;
    while (score >= nextExtraLife) {
        lives += 1;
        nextExtraLife += EXTRA_LIFE_EVERY;
        popup(player.x, player.y - 24, 'extra life', '#9be7ff');
    }
}

function rescueValue() {
    return RESCUE_VALUES[Math.min(rescueIndex, RESCUE_VALUES.length - 1)];
}

function saveBest() {
    if (score <= highScore) return;
    highScore = score;
    store(BEST_KEY, String(highScore));
}

// ---------------------------------------------------------------------------
// Effects
// ---------------------------------------------------------------------------

function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(speed * 0.3, speed);
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.25, 0.6), colour });
    }
}

function popup(x, y, text, colour) {
    popups.push({ x: clamp(x, 60, FIELD_W - 60), y: Math.max(y, 28), text, colour, life: POPUP_LIFE });
}

function runAway(e) {
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    fleeing.push({ ...e, vx: (dx / d) * 230, vy: (dy / d) * 230, face: dx < 0 ? -1 : 1, life: 0.7 });
}

function updateEffects(dt) {
    const age = (list, each) => {
        for (let i = list.length - 1; i >= 0; i--) {
            list[i].life -= dt;
            if (list[i].life <= 0) list.splice(i, 1);
            else each(list[i]);
        }
    };
    const drag = Math.pow(0.025, dt);
    age(particles, (p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= drag;
        p.vy *= drag;
    });
    age(popups, (p) => { p.y -= 26 * dt; });
    age(fleeing, (e) => {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
    });
}

// ---------------------------------------------------------------------------
// Life cycle
// ---------------------------------------------------------------------------

// `from` is a night (1-12) or 'long'; without it, whatever the picker shows.
function startGame(from = picks()[pickIndex]) {
    if (state === 'running' || state === 'paused') saveBest();
    longWatch = from === 'long';
    state = 'running';
    score = 0;
    lives = START_LIVES;
    nextExtraLife = EXTRA_LIFE_EVERY;
    Object.assign(player, { invuln: 0, cooldown: 0, aimX: 1, aimY: 0 });
    centrePlayer();
    loadNight(longWatch ? 1 : from);
    hideOverlay();
}

// The night goes on as it was: lambs that are safe stay safe. Raiders near the
// middle are moved back so David has room to stand up.
function loseLife() {
    burst(player.x, player.y, '#ffd9a0', 22, 200);
    lives -= 1;
    livesLost += 1;
    thrown.length = 0;
    if (lives <= 0) {
        lives = 0;
        gameOver();
        return;
    }
    centrePlayer();
    player.invuln = RESPAWN_INVULN;
    player.cooldown = 0;
    rescueIndex = 0;
    for (const e of enemies) {
        if (Math.hypot(e.x - player.x, e.y - player.y) < MIN_SPAWN_DIST) {
            Object.assign(e, safeSpawnPoint(radiusOf(e)));
        }
        if (e.type === 'lion') Object.assign(e, { mode: 'prowl', modeTimer: 2 });
    }
    updateHud();
}

function clearNight() {
    clearTimer = CLEAR_DELAY;
    thrown.length = 0;
    for (const e of enemies) {
        if (e.lamb) lambs.push(Object.assign(e.lamb, { x: e.x, y: e.y }));
        runAway(e);
    }
    enemies.length = 0;
    for (const l of lambs) {
        lambsSaved += 1;
        addScore(RESCUE_VALUES[0]);
        popup(l.x, l.y - 12, 'safe +' + RESCUE_VALUES[0], '#fff3c4');
    }
    lambs.length = 0;
    if (!longWatch) {
        starsByNight[night - 1] = Math.max(starsByNight[night - 1], starsNow());
        store(STARS_KEY, JSON.stringify(starsByNight));
    }
    saveBest();
}

function starsNow() {
    return 1 + (lambsLost === 0 ? 1 : 0) + (livesLost === 0 ? 1 : 0);
}

const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function nextNight() {
    if (!longWatch && night >= NIGHTS.length) {
        win();
        return;
    }
    centrePlayer();
    loadNight(night + 1);
}

function win() {
    state = 'won';
    letGo();
    const total = starsByNight.reduce((a, b) => a + b, 0);
    showOverlay('THE FLOCK IS SAFE', 'Score ' + score + ' · ' + total + ' of 36 stars',
        '“The LORD that delivered me out of the paw of the lion, and out of the paw of the bear, he will deliver me.” 1 Samuel 17:37',
        'Play Again');
}

function gameOver() {
    state = 'over';
    letGo();
    saveBest();
    // Offer the night David had reached.
    const list = picks();
    pickIndex = longWatch ? list.length - 1 : Math.min(night, unlockedNights()) - 1;
    showOverlay('GAME OVER', 'Score ' + score + ' · Night ' + night, 'Press Space to try again', 'Try Again');
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        letGo();
        saveBest();
        showOverlay('PAUSED', 'Score ' + score + ' · Night ' + night, 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// One slice of time. The frame loop and the tests share this.
// ---------------------------------------------------------------------------

function step(dt) {
    if (state !== 'running') return;
    const waiting = introTimer > 0;
    introTimer = Math.max(0, introTimer - dt);
    if (!waiting) player.invuln = Math.max(0, player.invuln - dt);

    const md = Math.hypot(move.x, move.y);
    if (md > 0) {
        player.x += (move.x / md) * PLAYER_SPEED * dt;
        player.y += (move.y / md) * PLAYER_SPEED * dt;
        confine(player, PLAYER_R);
    }

    if (!waiting) {
        sling(dt);
        for (const e of enemies) UPDATE[e.type](e, dt);
        for (const l of lambs) updateLamb(l, dt);
        updateStones(dt);
    }
    updateEffects(dt);
    rescueLambs();

    if (clearTimer > 0) {
        clearTimer -= dt;
        if (clearTimer <= 0) nextNight();
    } else if (raidersLeft() === 0) {
        if (packsLeft > 0) nextPack();
        else clearNight();
    } else if (player.invuln <= 0 && !waiting && (
        enemies.some((e) => hits(player, e, PLAYER_R, radiusOf(e))) ||
        thrown.some((s) => hits(player, s, PLAYER_R, THROWN_R)))) {
        loseLife();
    }
    updateHud();
}

// Cuts a long frame into short slices, so fast stones cannot skip over things.
function advance(dt) {
    const n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
    for (let i = 0; i < n; i++) step(dt / n);
}

// Aiming *is* slinging: there is no separate button.
function sling(dt) {
    if (player.cooldown > 0) player.cooldown -= dt;
    const ax = mouseAim ? mouseAim.x - player.x : aim.x;
    const ay = mouseAim ? mouseAim.y - player.y : aim.y;
    const d = Math.hypot(ax, ay);
    if (d === 0) return;
    player.aimX = ax / d;
    player.aimY = ay / d;
    if (player.cooldown > 0) return;
    stones.push({
        x: player.x + player.aimX * (PLAYER_R + 2),
        y: player.y + player.aimY * (PLAYER_R + 2),
        vx: player.aimX * STONE_SPEED,
        vy: player.aimY * STONE_SPEED,
    });
    player.cooldown = SLING_INTERVAL;
}

function updateStones(dt) {
    for (let i = stones.length - 1; i >= 0; i--) {
        const s = stones[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (stoneStopped(s, STONE_R)) {
            burst(s.x, s.y, '#cfc6b0', 3, 80);
            stones.splice(i, 1);
            continue;
        }
        const j = enemies.findIndex((e) => hits(s, e, STONE_R, radiusOf(e)));
        if (j >= 0) {
            stones.splice(i, 1);
            struck(j, s);
        }
    }
    for (let i = thrown.length - 1; i >= 0; i--) {
        const s = thrown[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (stoneStopped(s, THROWN_R)) thrown.splice(i, 1);
    }
}

function struck(j, s) {
    const e = enemies[j];
    burst(s.x, s.y, '#e8dcc0', 4, 110);
    if (e.type === 'bear') {
        const d = Math.hypot(s.vx, s.vy) || 1;
        e.x += (s.vx / d) * BEAR_KNOCKBACK;
        e.y += (s.vy / d) * BEAR_KNOCKBACK;
        confine(e, BEAR_R);
        if (e.lamb) {
            e.grip -= 1;
            if (e.grip <= 0) dropLamb(e);
        }
        return;
    }
    if (e.type === 'lion') {
        e.hp -= 1;
        e.flash = 0.1;
        if (e.hp > 0) return;
        popup(e.x, e.y - 18, String(SCORE_LION), '#ffe08a');
    }
    addScore({ wolf: SCORE_WOLF, thief: SCORE_THIEF, lion: SCORE_LION }[e.type]);
    enemies.splice(j, 1);
    runAway(e);
}

function rescueLambs() {
    for (let i = lambs.length - 1; i >= 0; i--) {
        const l = lambs[i];
        if (!hits(player, l, PLAYER_R, LAMB_R)) continue;
        lambs.splice(i, 1);
        popup(l.x, l.y - 12, String(rescueValue()), '#fff3c4');
        addScore(rescueValue());
        rescueIndex = Math.min(rescueIndex + 1, RESCUE_VALUES.length - 1);
        lambsSaved += 1;
        burst(l.x, l.y, '#fff3c4', 10, 120);
    }
}

// ---------------------------------------------------------------------------
// HUD, overlay and the night picker
// ---------------------------------------------------------------------------

function setText(id, text) {
    const el = $(id);
    if (el.textContent !== text) el.textContent = text;
}

function updateHud() {
    setText('score', String(score));
    setText('best', String(Math.max(highScore, score)));
    setText('night', longWatch ? String(night) : night + '/' + NIGHTS.length);
    setText('lives', String(lives));
    setText('lambs', lambsSaved + '/' + lambsTotal);
}

function showOverlay(title, line, sub, button) {
    setText('overlay-title', title);
    setText('overlay-score', line);
    setText('overlay-sub', sub);
    setText('btn-start', button);
    $('picker').hidden = state === 'paused';
    $('btn-pause').disabled = state !== 'paused';
    updatePicker();
    updateHud();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
    $('btn-pause').disabled = false;
    // Space must not press a button that was clicked earlier.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}

// Every night reached so far, then the Long Watch.
function picks() {
    return [...NIGHTS.keys()].map((i) => i + 1).slice(0, unlockedNights()).concat('long');
}

let pickIndex = 0;

function changePick(by) {
    const n = picks().length;
    pickIndex = (pickIndex + by + n) % n;
    updatePicker();
}

function updatePicker() {
    const pick = picks()[pickIndex];
    if (pick === 'long') {
        setText('pick-name', 'The Long Watch');
        setText('pick-note', 'Night after night, without end');
    } else {
        setText('pick-name', NIGHTS[pick - 1].name);
        setText('pick-note', 'Night ' + pick + ' · ' + starText(starsByNight[pick - 1]));
    }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const GROUND = [
    ['#1d3a2b', '#2f5a3d'], ['#1b3634', '#2c5650'], ['#22382a', '#3d5a36'], ['#1c2f3a', '#2b4c58'],
];

let scale = 1;              // canvas pixels per field unit
let groundKey = '';
const ground = document.createElement('canvas');

function ellipse(c, x, y, rx, ry, colour) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
}

// The field itself does not change during a night, so it is painted once.
function paintGround() {
    const key = [night, longWatch, canvas.width, features.length].join();
    if (key === groundKey) return;
    groundKey = key;
    ground.width = canvas.width;
    ground.height = canvas.height;
    const g = ground.getContext('2d');
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const [base, tuft] = GROUND[(night - 1) % GROUND.length];
    g.fillStyle = base;
    g.fillRect(0, 0, FIELD_W, FIELD_H);
    const moon = g.createRadialGradient(FIELD_W * 0.7, 60, 20, FIELD_W * 0.7, 60, 560);
    moon.addColorStop(0, 'rgba(210, 226, 255, 0.20)');
    moon.addColorStop(1, 'rgba(0, 0, 20, 0.30)');
    g.fillStyle = moon;
    g.fillRect(0, 0, FIELD_W, FIELD_H);

    // A fixed scatter of grass and small flowers, the same each time.
    let seed = night * 7919;
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    g.lineWidth = 1.3;
    g.strokeStyle = tuft;
    for (let i = 0; i < 190; i++) {
        const x = 20 + next() * (FIELD_W - 40);
        const y = 24 + next() * (FIELD_H - 44);
        g.beginPath();
        g.moveTo(x - 3, y - 4); g.lineTo(x - 1, y);
        g.moveTo(x, y - 6); g.lineTo(x, y);
        g.moveTo(x + 3, y - 4); g.lineTo(x + 1, y);
        g.stroke();
        if (i % 9 === 0) ellipse(g, x + 6, y - 2, 1.5, 1.5, 'rgba(255, 246, 214, 0.55)');
    }
    for (const f of features) {
        if (f.kind === 'pool') {
            ellipse(g, f.x, f.y, f.r, f.r, '#6d7f63');
            ellipse(g, f.x, f.y, f.r - 3, f.r - 3, '#27567a');
            ellipse(g, f.x + f.r * 0.15, f.y - f.r * 0.15, f.r * 0.62, f.r * 0.55, '#33698f');
            ellipse(g, f.x + f.r * 0.3, f.y - f.r * 0.35, f.r * 0.2, f.r * 0.09, 'rgba(235, 244, 255, 0.75)');
        } else {
            ellipse(g, f.x + 3, f.y + 5, f.r, f.r * 0.95, 'rgba(0, 0, 0, 0.32)');
            ellipse(g, f.x, f.y, f.r, f.r, '#6f7480');
            ellipse(g, f.x + f.r * 0.1, f.y - f.r * 0.16, f.r * 0.8, f.r * 0.72, '#8b909c');
            ellipse(g, f.x + f.r * 0.24, f.y - f.r * 0.36, f.r * 0.42, f.r * 0.3, '#a9aeb9');
        }
    }
    // A dry stone wall all round.
    g.fillStyle = '#2b2a2c';
    for (const [x, y, w, h] of [[0, 0, FIELD_W, WALL - 1], [0, FIELD_H - WALL + 1, FIELD_W, WALL - 1],
        [0, 0, WALL - 1, FIELD_H], [FIELD_W - WALL + 1, 0, WALL - 1, FIELD_H]]) g.fillRect(x, y, w, h);
    const block = (x, y) => {
        const v = 92 + Math.floor(next() * 34);
        ellipse(g, x, y, 7.4, 5.6, `rgb(${v}, ${v - 5}, ${v - 14})`);
    };
    for (let x = 7; x < FIELD_W; x += 13.9) { block(x, 6.5); block(x, FIELD_H - 6.5); }
    for (let y = 18; y < FIELD_H - 10; y += 11.7) { block(6.5, y); block(FIELD_W - 6.5, y); }
}

function shadow(x, y, r) {
    ellipse(ctx, x, y, r, r * 0.4, 'rgba(0, 0, 0, 0.32)');
}

// Draws with the origin at the creature's feet line, facing right.
function sprite(e, paint) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.face || 1, 1);
    paint();
    ctx.restore();
}

function legs(colour, xs, top, bottom, gait, width) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    xs.forEach((x, i) => {
        ctx.moveTo(x, top);
        ctx.lineTo(x + (i % 2 ? gait : -gait), bottom);
    });
    ctx.stroke();
}

function drawLambShape() {
    ellipse(ctx, 0, 0, 7, 5.2, '#f6f1e4');
    ellipse(ctx, -3, -2.5, 3.4, 3, '#fffdf6');
    ellipse(ctx, 2, -3, 3.2, 2.8, '#fffdf6');
    ellipse(ctx, 7, -3, 3, 2.6, '#4a3f3a');
    ellipse(ctx, 5.4, -5, 1.8, 1.1, '#4a3f3a');
    ellipse(ctx, 7.8, -3.4, 0.6, 0.6, '#fff');
}

function drawLamb(l) {
    ellipse(ctx, l.x, l.y, 15, 13, 'rgba(255, 243, 196, 0.16)');
    shadow(l.x, l.y + 7, 7);
    sprite(l, () => {
        legs('#4a3f3a', [-4, -2, 2, 4], 3, 7.5, Math.sin(l.bob) * 1.2, 1.5);
        drawLambShape();
    });
}

function drawWolf(e) {
    shadow(e.x, e.y + 8, 10);
    sprite(e, () => {
        legs('#4d5566', [-6, -4, 4, 6], 2, 8, Math.sin(clock * 11 + e.wobble * 9) * 2.4, 2);
        ctx.strokeStyle = '#7d8699';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-8, -1); ctx.quadraticCurveTo(-13, -2, -14, 3);
        ctx.stroke();
        ellipse(ctx, 0, 0, 9, 4.6, '#8f98ab');
        ellipse(ctx, 0, -2, 7.5, 2.6, '#a7b0c2');
        ctx.fillStyle = '#a7b0c2';
        ctx.beginPath();                                   // head, ears and muzzle
        ctx.moveTo(5, 0); ctx.lineTo(5.5, -9); ctx.lineTo(8, -6.4); ctx.lineTo(10, -9);
        ctx.lineTo(11, -5); ctx.lineTo(16, -2.6); ctx.lineTo(15, -0.6); ctx.lineTo(9, 1.4);
        ctx.closePath();
        ctx.fill();
        ellipse(ctx, 15.5, -2, 1.1, 1, '#23262e');
        ellipse(ctx, 10.4, -3.8, 1.2, 1.1, '#ffd34d');
    });
}

function drawThief(e) {
    shadow(e.x, e.y + 10, 9);
    const wind = 1 - clamp(e.fireTimer / THIEF_THROW_INTERVAL, 0, 1);
    sprite(e, () => {
        ctx.fillStyle = '#5b3f73';
        ctx.beginPath();
        ctx.moveTo(-7, 10); ctx.quadraticCurveTo(-7, -4, 0, -11); ctx.quadraticCurveTo(7, -4, 7, 10);
        ctx.closePath();
        ctx.fill();
        ellipse(ctx, 0, -6, 5.4, 5.4, '#745391');
        ellipse(ctx, 1.4, -5.4, 3.6, 3.8, '#1f1528');
        ellipse(ctx, 0.6, -5.8, 0.8, 0.8, '#f4dcc0');
        ellipse(ctx, 3.2, -5.8, 0.8, 0.8, '#f4dcc0');
        // The arm goes up and back as the next throw comes due.
        const a = 0.5 - wind * 2.4;
        const hx = 3 + Math.cos(a) * 9;
        const hy = 0 + Math.sin(a) * 9;
        ctx.strokeStyle = '#745391';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(hx, hy); ctx.stroke();
        ellipse(ctx, hx, hy, 2 + wind * 2, 2 + wind * 2, '#ffb27a');
    });
}

function drawBear(e) {
    shadow(e.x, e.y + 13, 16);
    sprite(e, () => {
        legs('#4a2f1e', [-9, -5, 6, 10], 5, 13, Math.sin(clock * 5) * 2, 5);
        ellipse(ctx, -1, 0, 15, 10.5, '#6b4429');
        ellipse(ctx, -3, -4, 10, 6, '#7f5434');
        ellipse(ctx, 8, -10, 3, 3, '#6b4429');
        ellipse(ctx, 14, -9, 2.6, 2.6, '#6b4429');
        ellipse(ctx, 11, -4.5, 7, 6.4, '#7f5434');
        ellipse(ctx, 16.4, -2.6, 3.6, 2.8, '#b98a61');
        ellipse(ctx, 19, -3.4, 1.4, 1.1, '#20140d');
        ellipse(ctx, 12.6, -6.4, 1.1, 1.1, '#20140d');
        if (e.lamb) {
            ctx.translate(18, 3);
            ctx.rotate(0.25);
            drawLambShape();
        }
    });
    if (e.lamb) drawBar(e, e.grip / BEAR_GRIP, '#ffe08a');
}

function drawLion(e) {
    const crouch = e.mode === 'crouch';
    if (crouch) {
        // Show where the spring will go.
        const d = Math.hypot(player.x - e.x, player.y - e.y) || 1;
        ctx.strokeStyle = 'rgba(255, 170, 90, 0.55)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 8]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + ((player.x - e.x) / d) * 230, e.y + ((player.y - e.y) / d) * 230);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    shadow(e.x, e.y + 13, 17);
    sprite(e, () => {
        if (crouch) ctx.translate(Math.sin(clock * 60) * 0.8, 4);
        const stretch = e.mode === 'spring' ? 6 : crouch ? 0 : Math.sin(clock * 7) * 2;
        legs('#b57f2e', [-10, -7, 6, 9], 3, crouch ? 8 : 13, stretch, 4);
        ctx.strokeStyle = '#c98f36';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-12, -1); ctx.quadraticCurveTo(-21, -4, -20, -12); ctx.stroke();
        ellipse(ctx, -20, -13, 2.8, 3.2, '#6d3f16');
        const coat = e.flash > 0 ? '#fff4d6' : '#d9a145';
        ellipse(ctx, -2, 0, 13, 7.5, coat);
        ellipse(ctx, 9, -5, 10.5, 11, '#6d3f16');
        ellipse(ctx, 10, -5, 8.4, 9, '#8f5620');
        ellipse(ctx, 11.5, -5, 6, 6, coat);
        ellipse(ctx, 14.6, -3, 3.4, 2.8, '#f0cf8d');
        ellipse(ctx, 16.6, -4.2, 1.4, 1.1, '#2a180a');
        ellipse(ctx, 12.4, -7, 1.2, 1.2, '#2a180a');
    });
    if (e.maxHp) drawBar(e, e.hp / e.maxHp, '#ff9d5c');
}

function drawBar(e, part, colour) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(e.x - 15, e.y - 25, 30, 4);
    ctx.fillStyle = colour;
    ctx.fillRect(e.x - 14, e.y - 24, 28 * clamp(part, 0, 1), 2);
}

const DRAW = { wolf: drawWolf, bear: drawBear, thief: drawThief, lion: drawLion };

function drawPlayer() {
    const p = player;
    const guarded = p.invuln > 0;
    const walking = move.x || move.y;
    ellipse(ctx, p.x, p.y, 27, 25, 'rgba(255, 214, 140, 0.13)');
    shadow(p.x, p.y + 10, 9);
    ctx.globalAlpha = guarded && Math.floor(clock * 7) % 2 ? 0.55 : 1;
    sprite({ x: p.x, y: p.y, face: p.aimX < 0 ? -1 : 1 }, () => {
        legs('#e0ac7c', [-2.5, 2.5], 5, 11, walking ? Math.sin(clock * 14) * 2.5 : 0, 2.6);
        ctx.fillStyle = '#c8553d';
        ctx.beginPath();
        ctx.moveTo(-5, -4); ctx.lineTo(5, -4); ctx.lineTo(7, 7); ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f0d9a8';
        ctx.fillRect(-5.8, 1, 11.6, 2.2);
        ellipse(ctx, 0, -8, 4.8, 4.8, '#e0ac7c');
        ellipse(ctx, -0.8, -10.4, 5, 3.2, '#5b2f18');
        ellipse(ctx, 2.6, -7.8, 0.8, 0.9, '#2a180a');
    });
    // The sling, pointing where the stones go.
    const a = Math.atan2(p.aimY, p.aimX);
    const swing = p.cooldown > 0 ? (p.cooldown / SLING_INTERVAL) * 1.4 : 0;
    const hx = p.x + p.aimX * 6;
    const hy = p.y - 1 + p.aimY * 6;
    ctx.strokeStyle = '#fbe8bd';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(a - swing) * 12, hy + Math.sin(a - swing) * 12);
    ctx.stroke();
    if (guarded) {
        ctx.strokeStyle = 'rgba(255, 233, 170, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function drawBanner(title, sub) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8, 14, 20, 0.62)';
    ctx.fillRect(WALL, 62, FIELD_W - WALL * 2, 82);
    ctx.fillStyle = '#ffe6ad';
    ctx.font = 'bold 28px ' + FONT;
    ctx.fillText(title, FIELD_W / 2, 101);
    ctx.fillStyle = '#e8ecf2';
    ctx.font = '18px ' + FONT;
    ctx.fillText(sub, FIELD_W / 2, 128);
    ctx.textAlign = 'left';
}

function draw() {
    paintGround();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(ground, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    for (const e of fleeing) {
        ctx.globalAlpha = clamp(e.life / 0.7, 0, 1);
        DRAW[e.type]({ ...e, lamb: null, maxHp: 0, mode: 'run', flash: 0 });
    }
    ctx.globalAlpha = 1;
    for (const l of lambs) drawLamb(l);
    for (const e of enemies) DRAW[e.type](e);

    ctx.strokeStyle = 'rgba(244, 238, 222, 0.45)';
    ctx.lineWidth = 2;
    for (const s of stones) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.018, s.y - s.vy * 0.018);
        ctx.stroke();
        ellipse(ctx, s.x, s.y, STONE_R, STONE_R, '#f4eede');
    }
    for (const s of thrown) {
        ellipse(ctx, s.x, s.y, THROWN_R + 3, THROWN_R + 3, 'rgba(255, 140, 80, 0.35)');
        ellipse(ctx, s.x, s.y, THROWN_R, THROWN_R, '#ffb27a');
    }
    if (state !== 'idle') drawPlayer();

    for (const p of particles) {
        ctx.globalAlpha = clamp(p.life * 2.4, 0, 1);
        ellipse(ctx, p.x, p.y, 2, 2, p.colour);
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px ' + FONT;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8, 14, 20, 0.7)';
    for (const p of popups) {
        ctx.globalAlpha = clamp((p.life / POPUP_LIFE) * 1.6, 0, 1);
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.colour;
        ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    if (state !== 'running') return;
    if (clearTimer > 0) {
        drawBanner('The field is clear', longWatch ? 'Night ' + night + ' is over'
            : starText(starsNow()) + '   ' + lambsSaved + ' of ' + lambsTotal + ' lambs safe');
    } else if (introTimer > 0) {
        const plan = currentNight();
        drawBanner(longWatch ? 'Night ' + night : 'Night ' + night + ': ' + plan.name,
            plan.lion ? plan.verse + ' · Beware the lion' : plan.verse);
    }
}

// ---------------------------------------------------------------------------
// Fitting the field to the window
// ---------------------------------------------------------------------------

// The style sheet keeps room for the thumb sticks as body padding; everything
// that is left, less the heading and the help line, goes to the field.
function fitField() {
    const game = document.querySelector('.game');
    const wrap = document.querySelector('.board-wrap');
    const body = getComputedStyle(document.body);
    const px = (s, ...names) => names.reduce((a, n) => a + parseFloat(s[n]), 0);
    const box = getComputedStyle(game);
    const w = window.innerWidth - px(body, 'paddingLeft', 'paddingRight') -
        px(box, 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth');
    // The heading may wrap as the field narrows, so settle in a few passes.
    let width = 0;
    for (let i = 0; i < 4; i++) {
        const h = window.innerHeight - px(body, 'paddingTop', 'paddingBottom') -
            (game.offsetHeight - wrap.offsetHeight);
        const next = Math.floor(clamp(Math.min(w, (h * FIELD_W) / FIELD_H), 200, 1200));
        if (next === width) break;
        width = next;
        wrap.style.width = width + 'px';
        wrap.style.height = Math.floor((width * FIELD_H) / FIELD_W) + 'px';
        wrap.style.setProperty('--view-w', width + 'px');
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round((canvas.width * FIELD_H) / FIELD_W);
    scale = canvas.width / FIELD_W;
}

// A phone's address bar, and the touch layer switching on, do not always send
// a resize event, so a cheap key is compared on every frame instead.
let fitKey = '';
function refitIfNeeded() {
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio,
        document.documentElement.className].join();
    if (key === fitKey) return;
    fitKey = key;
    fitField();
}

let lastTime = null;
function frame(t) {
    const dt = lastTime === null ? 0 : Math.min((t - lastTime) / 1000, 0.1);
    lastTime = t;
    if (state === 'running') clock += dt;
    refitIfNeeded();
    if (dt > 0) advance(dt);
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------

// Letters go by their place on the keyboard, so the layout does not matter.
const MOVE_KEYS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
const AIM_KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const held = new Set();

function refreshKeys() {
    const sum = (keys) => [...held].reduce((v, k) => (
        keys[k] ? [v[0] + keys[k][0], v[1] + keys[k][1]] : v), [0, 0]);
    setMove(...sum(MOVE_KEYS));
    setAim(...sum(AIM_KEYS));
}

// Forgets every key, finger and mouse button that was down.
function letGo() {
    held.clear();
    for (const s of Object.values(sticks)) releaseStick(s);
    mouseAim = null;
    setMove(0, 0);
    setAim(0, 0);
}

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = e.code || e.key;
    const go = code === 'Space' || code === 'Enter' || code === 'NumpadEnter' || e.key === ' ';
    // Let a focused button answer its own Space and Enter.
    if (go && e.target.closest && e.target.closest('button')) return;

    if (e.key === 'p' || e.key === 'P' || code === 'Escape') {
        if (!e.repeat) togglePause();
    } else if (go) {
        if (!e.repeat && state === 'paused') togglePause();
        else if (!e.repeat && state !== 'running') startGame();
    } else if (MOVE_KEYS[code] || AIM_KEYS[code]) {
        if (state === 'running') {
            held.add(code);
            refreshKeys();
        } else if (state !== 'paused' && !e.repeat && AIM_KEYS[code] && AIM_KEYS[code][0]) {
            changePick(AIM_KEYS[code][0]);
        }
    } else {
        return;
    }
    e.preventDefault();
});

window.addEventListener('keyup', (e) => {
    if (held.delete(e.code || e.key)) refreshKeys();
});

// ---------------------------------------------------------------------------
// Mouse: hold the button to sling at the pointer
// ---------------------------------------------------------------------------

function fieldPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * FIELD_W, y: ((e.clientY - r.top) / r.height) * FIELD_H };
}

canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || state !== 'running') return;
    mouseAim = fieldPoint(e);
    e.preventDefault();
});

// ---------------------------------------------------------------------------
// Touch: a thumb on the left half moves, a thumb on the right half slings.
// The stick jumps to wherever the thumb lands, and gives every angle.
// ---------------------------------------------------------------------------

const STICK_REACH = 42;     // px from the centre to the rim
const STICK_DEAD = 7;
const sticks = {
    move: { el: $('stick-move'), id: null, x: 0, y: 0, set: setMove },
    aim: { el: $('stick-aim'), id: null, x: 0, y: 0, set: setAim },
};

function placeStick(s, dx, dy) {
    s.el.style.left = s.x + 'px';
    s.el.style.top = s.y + 'px';
    s.el.firstElementChild.style.transform = `translate(${dx}px, ${dy}px)`;
}

function releaseStick(s) {
    if (s.id === null) return;
    s.id = null;
    s.el.classList.remove('held');
    s.el.style.left = s.el.style.top = s.el.firstElementChild.style.transform = '';
    s.set(0, 0);
}

window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || state !== 'running' || e.target.closest('button')) return;
    const s = e.clientX < window.innerWidth / 2 ? sticks.move : sticks.aim;
    if (s.id !== null) return;
    s.id = e.pointerId;
    s.x = e.clientX;
    s.y = e.clientY;
    s.el.classList.add('held');
    placeStick(s, 0, 0);
});

// The browser must not read a thumb on a stick as a gesture of its own: after a
// quick flick it would swallow the next tap, on Resume for instance.
window.addEventListener('touchstart', (e) => {
    if (state === 'running' && !e.target.closest('button')) e.preventDefault();
}, { passive: false });

window.addEventListener('pointermove', (e) => {
    if (mouseAim && e.pointerType === 'mouse') mouseAim = fieldPoint(e);
    for (const s of Object.values(sticks)) {
        if (s.id !== e.pointerId) continue;
        let dx = e.clientX - s.x;
        let dy = e.clientY - s.y;
        const d = Math.hypot(dx, dy);
        if (d > STICK_REACH) {
            // Past the rim the stick follows, so turning back answers at once.
            s.x += dx * (1 - STICK_REACH / d);
            s.y += dy * (1 - STICK_REACH / d);
            dx *= STICK_REACH / d;
            dy *= STICK_REACH / d;
        }
        placeStick(s, dx, dy);
        if (d < STICK_DEAD) s.set(0, 0);
        else s.set(dx / STICK_REACH, dy / STICK_REACH);
    }
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
        if (e.pointerType === 'mouse') mouseAim = null;
        for (const s of Object.values(sticks)) if (s.id === e.pointerId) releaseStick(s);
    });
}

// ---------------------------------------------------------------------------
// Buttons, and leaving the page
// ---------------------------------------------------------------------------

btnStart.addEventListener('click', () => {
    if (state === 'paused') togglePause();
    else startGame();
});
$('btn-pause').addEventListener('click', () => {
    togglePause();
    $('btn-pause').blur();
});
$('btn-prev').addEventListener('click', () => changePick(-1));
$('btn-next').addEventListener('click', () => changePick(1));

function stepAway() {
    if (state === 'running') togglePause();
}
window.addEventListener('blur', stepAway);
document.addEventListener('visibilitychange', () => { if (document.hidden) stepAway(); });
window.addEventListener('pagehide', saveBest);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

highScore = parseInt(recall(BEST_KEY), 10) || 0;
loadStars();
pickIndex = unlockedNights() - 1;
night = pickIndex + 1;
lambsTotal = NIGHTS[pickIndex].lambs;
updatePicker();
updateHud();
refitIfNeeded();
requestAnimationFrame(frame);
