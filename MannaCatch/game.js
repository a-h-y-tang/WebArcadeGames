// ---------------------------------------------------------------------------
// Manna Catch — a catching reflex game on an HTML5 canvas (Exodus 16).
//
// A cloud drifts across the top of the screen raining manna; the player slides
// a stack of baskets along the bottom to gather it, through twelve mornings.
// Internally the genre's names are kept: the `bomber` is the cloud, `bombs` are
// manna flakes, `buckets` are baskets and a `wave` is a morning.
//
// All logic is in a fixed 600 x 400 world. `fitBoard()` picks the size on
// screen and `draw()` applies it as one transform.
//
// Written as a single classic (non-module) script so the game state and logic
// are reachable from the Playwright tests as plain globals. All motion is
// expressed per-second and advanced through `step(dt)`, and nothing in it is
// random, so the tests can simulate frames deterministically.
// ---------------------------------------------------------------------------

// --- World geometry ---
const CANVAS_W = 600;
const CANVAS_H = 400;
const SAND_Y = CANVAS_H - 32;  // top of the sand
const FLOOR_Y = CANVAS_H - 8;  // a flake that gets this low has melted

// --- Cloud (rains flakes from the top) ---
const BOMBER_Y = 40;
const BOMBER_W = 44;
const BOMBER_H = 24;

// --- Player / basket stack ---
const PADDLE_W = 74;           // horizontal reach of the basket stack
const PADDLE_H = 46;
const CATCH_Y = CANVAS_H - 46; // y of the catch line (top of the baskets)
const RIM = 12;                // depth of the top basket: a flake is caught anywhere in it
const PLAYER_SPEED = 480;      // px/s of keyboard movement

// --- Flakes ---
const BOMB_R = 8;
const SWAY_RATE = 4;           // rad/s of a swaying flake

const OMER = 10;               // flakes in an omer
const BOMBS_PER_WAVE = OMER;   // an ordinary morning's gathering
const START_BUCKETS = 3;
const MAX_BUCKETS = 5;
const RESULT_GRACE_MS = 500;   // keys are ignored this long after a card appears

// --- The twelve mornings: six days of gathering, twice over ---
// fall   speed of the flakes, px/s          cloud  speed of the cloud, px/s
// every  seconds between flakes             need   flakes to gather
// sway   px a flake swings to either side   wind   px/s it drifts sideways
// turns  the cloud also turns back in mid-sky
const DAYS = [
    { name: 'What Is It?', verse: 'Exodus 16:15', note: 'Slow and steady', fall: 120, cloud: 130, every: 1.2 },
    { name: 'An Omer Each', verse: 'Exodus 16:16', note: 'A little quicker', fall: 145, cloud: 150, every: 1.1 },
    { name: 'The Dew Lifts', verse: 'Exodus 16:14', note: 'Flakes sway as they fall', fall: 165, cloud: 165, every: 1.02, sway: 16 },
    { name: 'Morning by Morning', verse: 'Exodus 16:21', note: 'A breeze blows', fall: 185, cloud: 180, every: 0.95, wind: 26 },
    { name: 'Wafers and Honey', verse: 'Exodus 16:31', note: 'The cloud turns back', fall: 205, cloud: 200, every: 0.88, turns: true },
    { name: 'The Double Portion', verse: 'Exodus 16:22', note: 'Gather two omers', fall: 220, cloud: 215, every: 0.82, need: 2 * OMER },
    { name: 'Bread from Heaven', verse: 'Exodus 16:4', note: 'Flakes sway wider', fall: 240, cloud: 230, every: 0.76, sway: 24 },
    { name: 'Nothing Left Over', verse: 'Exodus 16:18', note: 'The breeze shifts', fall: 260, cloud: 245, every: 0.7, wind: -40 },
    { name: 'Before the Sun Is Hot', verse: 'Exodus 16:21', note: 'A restless cloud', fall: 280, cloud: 262, every: 0.65, turns: true },
    { name: 'White as Coriander', verse: 'Exodus 16:31', note: 'Swaying on the breeze', fall: 300, cloud: 278, every: 0.6, sway: 24, wind: 34 },
    { name: 'The Cloud Moves On', verse: 'Exodus 40:36', note: 'A restless cloud and wind', fall: 320, cloud: 294, every: 0.56, wind: -46, turns: true },
    { name: 'A Jar to Remember', verse: 'Exodus 16:33', note: 'Two omers, and everything at once', fall: 340, cloud: 310, every: 0.52, need: 2 * OMER, sway: 20, wind: 30, turns: true },
].map((d) => ({ need: OMER, sway: 0, wind: 0, turns: false, ...d }));
const DAYS_PER_WEEK = 6;       // then the Sabbath, when no manna fell

// --- DOM ---
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const waveEl = document.getElementById('wave');
const omerEl = document.getElementById('omer');
const bucketsEl = document.getElementById('buckets');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const picker = document.getElementById('picker');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'cleared' | 'over' | 'won'
let state, score, best, wave, buckets, caughtThisWave, dropTimer;
let unlocked;                  // the furthest morning reached, 1..12
let chosen;                    // the morning the picker is showing, 1..12
let cardAt = 0;                // when the last result card appeared
let turnTimer = 0, turnCount = 0;
let catchGlow = 0;             // seconds left of the basket's nod after a catch
const player = { x: CANVAS_W / 2, dir: 0 };
const bomber = { x: CANVAS_W / 2, dir: 1 };
const bombs = [];
const particles = [];
const floaters = [];           // short words that rise and fade

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Storage can be blocked (private windows, embedded pages): play on without it.
function load(key) {
    try { return parseInt(localStorage.getItem(key), 10) || 0; } catch (e) { return 0; }
}
function save(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Difficulty helpers
// ---------------------------------------------------------------------------

function today() { return DAYS[wave - 1]; }
function bombSpeed() { return today().fall; }
function bomberSpeed() { return today().cloud; }
function dropInterval() { return today().every; }
function pointsPerBomb() { return wave; }
function catchLineY() { return CATCH_Y; }

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

function clampPlayer(x) {
    return clamp(x, PADDLE_W / 2, CANVAS_W - PADDLE_W / 2);
}

function setPlayerX(x) {
    player.x = clampPlayer(x);
}

function movePlayer(dir) {
    player.dir = dir;
}

// ---------------------------------------------------------------------------
// Bombs
// ---------------------------------------------------------------------------

function spawnBomb(opts) {
    opts = opts || {};
    const x = opts.x != null ? opts.x : bomber.x;
    const y = opts.y != null ? opts.y : BOMBER_Y + BOMBER_H;
    bombs.push({ x, y, x0: x, age: 0 });
    return bombs[bombs.length - 1];
}

// Where a flake is `age` seconds after it left the cloud. It never drifts past
// the walls, so the baskets can always get under it.
function flakeXAt(b, age) {
    const { sway, wind } = today();
    return clamp(b.x0 + wind * age + sway * Math.sin(SWAY_RATE * age), BOMB_R, CANVAS_W - BOMB_R);
}

function catchBomb(index) {
    const b = bombs[index];
    bombs.splice(index, 1);
    score += pointsPerBomb();
    caughtThisWave += 1;
    catchGlow = 0.15;
    addFloater('+' + pointsPerBomb(), b.x, CATCH_Y - 12);
    if (caughtThisWave >= today().need) completeWave();
}

// A flake that reaches the sand costs a basket and melts every flake in the
// air. Full omers already gathered are safe; the one being filled starts again.
function missBomb() {
    spawnExplosion();
    bombs.length = 0;
    caughtThisWave -= caughtThisWave % OMER;
    dropTimer = dropInterval();
    buckets -= 1;
    addFloater('Melted!', player.x, CATCH_Y - 30);
    if (buckets <= 0) {
        buckets = 0;
        endGame();
    }
}

function completeWave() {
    const done = wave;
    bombs.length = 0;
    if (done === DAYS.length) { winGame(); return; }
    caughtThisWave = 0;
    wave += 1;
    unlocked = Math.max(unlocked, wave);
    save('manna-catch-day', unlocked);
    chosen = wave;
    const sabbath = done % DAYS_PER_WEEK === 0;
    buckets = sabbath ? MAX_BUCKETS : Math.min(MAX_BUCKETS, buckets + 1);
    state = 'cleared';
    const next = 'Next: ' + today().name + ' · ' + today().note;
    showOverlay('Morning ' + done + ' gathered',
        sabbath ? 'The seventh day is a day of rest, and every basket is mended (Exodus 16:30). ' + next : next,
        'Next Morning', 'Score ' + score);
    updateHud();
}

function beginDay() {
    state = 'running';
    caughtThisWave = 0;
    bombs.length = 0;
    bomber.x = CANVAS_W / 2;
    bomber.dir = 1;
    dropTimer = dropInterval();
    turnCount = 0;
    turnTimer = nextTurn();
    hideOverlay();
    refreshKeyDir();           // a direction may already be held
    updateHud();
}

// Seconds until a restless cloud next turns back: uneven, but the same every
// time a morning is played.
function nextTurn() {
    turnCount += 1;
    return 0.7 + 1.3 * ((turnCount * 0.618 + wave * 0.37) % 1);
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function substep(h) {
    // Player.
    if (player.dir !== 0) {
        player.x = clampPlayer(player.x + player.dir * PLAYER_SPEED * h);
    }

    // Bomber paces and bounces off the walls.
    const min = BOMBER_W / 2, max = CANVAS_W - BOMBER_W / 2;
    bomber.x += bomber.dir * bomberSpeed() * h;
    if (bomber.x <= min) { bomber.x = min; bomber.dir = 1; }
    else if (bomber.x >= max) { bomber.x = max; bomber.dir = -1; }

    if (today().turns) {
        turnTimer -= h;
        if (turnTimer <= 0) {
            bomber.dir = -bomber.dir;
            turnTimer += nextTurn();
        }
    }

    // Drop timer.
    dropTimer -= h;
    if (dropTimer <= 0) {
        spawnBomb();
        dropTimer += dropInterval();
    }

    // Bombs fall; resolve catches and misses.
    const v = bombSpeed();
    for (let i = bombs.length - 1; i >= 0; i--) {
        const b = bombs[i];
        b.y += v * h;
        b.age += h;
        b.x = flakeXAt(b, b.age);
        if (b.y >= CATCH_Y && b.y <= CATCH_Y + RIM && Math.abs(b.x - player.x) <= PADDLE_W / 2 + BOMB_R) {
            catchBomb(i);
            if (state !== 'running') return;    // the morning is over
            continue;
        }
        if (b.y > FLOOR_Y) {
            missBomb();     // clears every flake, so stop scanning this step
            return;
        }
    }
}

// Advance the simulation by `dt` seconds in small fixed sub-steps so flake/basket
// crossings are never skipped and the integration is resolution-independent.
function step(dt) {
    if (state !== 'running') return;
    const SUB = 1 / 240;
    let remaining = dt;
    while (remaining > 1e-6) {
        const h = Math.min(SUB, remaining);
        substep(h);
        remaining -= h;
        if (state !== 'running') break;
    }
    updateHud();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function startGame(from = 1) {
    score = 0;
    wave = from;
    chosen = from;
    buckets = START_BUCKETS;
    particles.length = 0;
    floaters.length = 0;
    player.x = CANVAS_W / 2;
    beginDay();
}

function saveBest() {
    if (score <= best) return;
    best = score;
    save('kaboom-best', best);
}

function endGame() {
    if (state === 'over') return;
    state = 'over';
    saveBest();
    chosen = wave;
    showOverlay('Game Over', 'Press Space to play again', 'Play Again', 'Score ' + score + ' · Morning ' + wave);
    updateHud();
}

function winGame() {
    state = 'won';
    saveBest();
    chosen = 1;
    showOverlay('Every omer gathered', 'Israel ate manna forty years, until they came to the border of Canaan (Exodus 16:35)',
        'Play Again', 'Score ' + score);
    updateHud();
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// What the big button (and Space) does on whatever card is showing.
function goOn() {
    if (state === 'paused') togglePause();
    else if (state === 'cleared') beginDay();
    else if (state !== 'running') startGame(chosen);
}

function atMenu() { return state === 'idle' || state === 'over' || state === 'won'; }

function selectDay(day) {
    chosen = clamp(day, 1, unlocked);
    pickName.textContent = DAYS[chosen - 1].name;
    pickNote.textContent = 'Morning ' + chosen + ' · ' + DAYS[chosen - 1].verse;
    btnPrev.disabled = chosen <= 1;
    btnNext.disabled = chosen >= unlocked;
    if (state === 'idle') { wave = chosen; updateHud(); }   // show the morning about to be played
}

// ---------------------------------------------------------------------------
// HUD & overlay
// ---------------------------------------------------------------------------

function updateHud() {
    scoreEl.textContent = String(score);
    waveEl.textContent = wave + '/' + DAYS.length;
    omerEl.textContent = caughtThisWave + '/' + today().need;
    bucketsEl.textContent = String(buckets);
    bestEl.textContent = String(best);
}

function showOverlay(title, sub, buttonText, scoreText = '') {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonText;
    picker.hidden = !atMenu();
    if (atMenu()) selectDay(chosen);
    cardAt = performance.now();
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Melting flakes and rising words (purely cosmetic)
// ---------------------------------------------------------------------------

function spawnExplosion() {
    for (const b of bombs) {
        for (let i = 0; i < 6; i++) {
            particles.push({
                x: b.x, y: b.y,
                vx: (Math.random() - 0.5) * 220,
                vy: (Math.random() - 0.5) * 220,
                life: 0.5,
            });
        }
    }
}

function addFloater(text, x, y) {
    floaters.push({ text, x: clamp(x, 40, CANVAS_W - 40), y, life: 0.8 });
}

function updateParticles(dt) {
    catchGlow = Math.max(0, catchGlow - dt);
    for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].y -= 40 * dt;
        floaters[i].life -= dt;
        if (floaters[i].life <= 0) floaters.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

// The sky warms from first light to full morning as the days go by.
const SKIES = [['#5b7fb5', '#f3d9a4'], ['#6a78b8', '#f6c9a8'], ['#4f8fc4', '#f2e3b8']];

function drawTent(x, y, w, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x, y - w * 0.55);
    ctx.lineTo(x + w / 2, y);
    ctx.fill();
    ctx.fillStyle = 'rgba(60, 35, 15, 0.55)';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.09, y);
    ctx.lineTo(x, y - w * 0.36);
    ctx.lineTo(x + w * 0.09, y);
    ctx.fill();
}

function drawScene() {
    const [top, low] = SKIES[(wave - 1) % SKIES.length];
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    sky.addColorStop(0, top);
    sky.addColorStop(1, low);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // The sun climbs a little each morning.
    ctx.fillStyle = 'rgba(255, 244, 205, 0.7)';
    ctx.beginPath();
    ctx.arc(505, 290 - wave * 9, 24, 0, Math.PI * 2);
    ctx.fill();

    // Dunes, and the camp of Israel in front of them.
    ctx.fillStyle = '#dcb988';
    ctx.beginPath();
    ctx.moveTo(0, SAND_Y);
    ctx.quadraticCurveTo(110, 300, 250, 350);
    ctx.quadraticCurveTo(420, 290, CANVAS_W, 340);
    ctx.lineTo(CANVAS_W, SAND_Y);
    ctx.fill();
    drawTent(70, SAND_Y, 62, '#a8754a');
    drawTent(128, SAND_Y, 44, '#8f6444');
    drawTent(470, SAND_Y, 48, '#94694a');
    drawTent(532, SAND_Y, 66, '#a8754a');

    ctx.fillStyle = '#c9a46a';
    ctx.fillRect(0, SAND_Y, CANVAS_W, CANVAS_H - SAND_Y);

    // On a windy morning, streaks show which way the flakes will drift.
    const { wind } = today();
    if (wind) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 2;
        const t = state === 'running' ? performance.now() / 1000 : 0;
        for (let i = 0; i < 6; i++) {
            const x = (((i * 137 + t * wind * 3) % 680) + 680) % 680 - 40;
            const y = 90 + i * 37;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 34, y);
            ctx.stroke();
        }
    }
}

function draw() {
    ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);
    drawScene();

    // The cloud that rains down manna.
    ctx.fillStyle = '#f8fafc';
    for (const [dx, dy, r] of [[-18, 4, 13], [0, -4, 17], [18, 4, 13], [-8, 8, 12], [9, 8, 12]]) {
        ctx.beginPath();
        ctx.arc(bomber.x + dx, BOMBER_Y + dy, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Manna: thin white flakes like coriander seed (Exodus 16:31).
    for (const b of bombs) {
        ctx.fillStyle = '#fffbeb';
        ctx.strokeStyle = '#e5c07b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, BOMB_R, BOMB_R * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    // Manna melting in the sun (Exodus 16:21).
    for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Basket stack (one woven basket per remaining life).
    const bw = PADDLE_W;
    for (let i = 0; i < buckets; i++) {
        const nod = i === 0 && catchGlow > 0 ? 3 : 0;
        const y = CATCH_Y + nod + i * ((PADDLE_H - 6) / Math.max(1, MAX_BUCKETS)) * 0.9;
        const w = bw * (1 - i * 0.06);
        ctx.fillStyle = i === 0 ? (catchGlow > 0 ? '#ca8a04' : '#a16207') : '#78350f';
        ctx.strokeStyle = 'rgba(40, 20, 5, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(player.x - w / 2, y);
        ctx.lineTo(player.x + w / 2, y);
        ctx.lineTo(player.x + w / 2 - 8, y + 12);
        ctx.lineTo(player.x - w / 2 + 8, y + 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#4a2c0a';
    for (const f of floaters) {
        ctx.globalAlpha = clamp(f.life * 2, 0, 1);
        ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// Fitting the window
// ---------------------------------------------------------------------------

const MAX_VIEW_W = 1200;
const MIN_VIEW_W = 200;

// Makes the board as large as the window allows, clear of the touch buttons:
// they go below it on an upright phone and beside it on a sideways one.
function fitBoard() {
    const bar = document.getElementById('tc-bar');
    const wide = window.innerWidth > window.innerHeight;
    let sideW = 0;
    let below = 0;
    if (bar) {
        if (wide) {
            const l = bar.querySelector('.tc-left').getBoundingClientRect();
            const r = bar.querySelector('.tc-right').getBoundingClientRect();
            sideW = Math.max(l.right, window.innerWidth - r.left) + 6;
        } else {
            below = bar.getBoundingClientRect().height;
        }
    }
    document.body.style.paddingBottom = below ? Math.ceil(below) + 'px' : '';

    const body = getComputedStyle(document.body);
    const num = (v) => parseFloat(v) || 0;
    const roomH = window.innerHeight - num(body.paddingTop) - num(body.paddingBottom);
    const roomW = window.innerWidth - num(body.paddingLeft) - num(body.paddingRight);
    // The heading wraps differently at different widths, so its height depends
    // on the answer: settle in a few passes, only ever shrinking.
    let w = MAX_VIEW_W;
    for (let pass = 0; pass < 4; pass++) {
        const chromeW = gameEl.offsetWidth - boardWrap.offsetWidth;
        const chromeH = gameEl.offsetHeight - boardWrap.offsetHeight;
        const fits = Math.min(w, roomW - chromeW, window.innerWidth - 2 * sideW, (roomH - chromeH) * CANVAS_W / CANVAS_H);
        w = Math.max(MIN_VIEW_W, Math.floor(fits));
        boardWrap.style.width = w + 'px';
        boardWrap.style.height = Math.round(w * CANVAS_H / CANVAS_W) + 'px';
    }
    boardWrap.style.setProperty('--view-w', w + 'px');

    // Back the canvas with real device pixels so it stays sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const bw = Math.round(w * dpr);
    const bh = Math.round(w * dpr * CANVAS_H / CANVAS_W);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
}

// The touch buttons appear, and a phone's address bar slides away, without a
// resize event. Compare a cheap key each frame and refit when it changes.
let fitKey = '';
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    fitKey = key;
    fitBoard();
}

// ---------------------------------------------------------------------------
// Main loop (real-time). Physics runs through the same `step()` the tests use.
// ---------------------------------------------------------------------------

let lastTime = null;
function frame(t) {
    if (lastTime === null) lastTime = t;
    let dt = (t - lastTime) / 1000;
    lastTime = t;
    if (dt > 0.05) dt = 0.05; // clamp after tab switches / long frames
    maybeFit();
    if (state === 'running') step(dt);
    updateParticles(dt);
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

const heldKeys = new Set();

// Letters are stored in lower case: pressing "a" and letting go of "A" (Shift
// or Caps Lock changed in between) must be the same key.
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);

function refreshKeyDir() {
    const left = heldKeys.has('ArrowLeft') || heldKeys.has('a');
    const right = heldKeys.has('ArrowRight') || heldKeys.has('d');
    movePlayer((right ? 1 : 0) - (left ? 1 : 0));
}

function releaseKeys() {
    heldKeys.clear();
    refreshKeyDir();
}

// A result card ignores keys for a moment, so one still being mashed from play
// cannot dismiss it unseen.
function cardReady(e) {
    if (e.repeat) return false;
    return state === 'idle' || state === 'paused' || performance.now() - cardAt > RESULT_GRACE_MS;
}

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = keyName(e);
    if (key === 'p') {
        if (e.repeat) return;
        if (state === 'running' || state === 'paused') { togglePause(); e.preventDefault(); }
        return;
    }
    if (key === ' ' || key === 'Spacebar') {
        // A picker arrow reached with Tab keeps its own Space.
        if (atMenu() && picker.contains(e.target)) return;
        if (state !== 'running' && cardReady(e)) goOn();
        e.preventDefault();
        return;
    }
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(key)) {
        if (atMenu() && cardReady(e)) selectDay(chosen + (key === 'ArrowLeft' || key === 'a' ? -1 : 1));
        heldKeys.add(key);
        refreshKeyDir();
        e.preventDefault();
    }
});

window.addEventListener('keyup', (e) => {
    if (heldKeys.delete(keyName(e))) refreshKeyDir();
});

// The keyup never arrives if focus is lost while a key is down.
window.addEventListener('blur', releaseKeys);

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    releaseKeys();
    if (state === 'running') togglePause();
});

// The baskets follow the mouse, or a finger dragged anywhere on the page. That
// lets a thumb steer from below the board instead of covering the baskets, and
// a quick mouse still reaches the wall when it overshoots the board's edge.
let steering = null;           // pointerId of the finger that is steering

function steerTo(clientX) {
    if (state !== 'running' || heldKeys.size) return;
    const rect = canvas.getBoundingClientRect();
    setPlayerX((clientX - rect.left) * (CANVAS_W / rect.width));
}

window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || steering !== null) return;
    if (e.target.closest && e.target.closest('button, #tc-bar .tc-btn')) return;
    steering = e.pointerId;
    steerTo(e.clientX);
});

window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.pointerId === steering) steerTo(e.clientX);
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => { if (e.pointerId === steering) steering = null; });
}

btnStart.addEventListener('click', () => {
    btnStart.blur();
    goOn();
});

for (const [btn, by] of [[btnPrev, -1], [btnNext, 1]]) {
    btn.addEventListener('click', (e) => {
        selectDay(chosen + by);
        if (e.detail > 0) btn.blur();       // clicked, not pressed: Space starts the game again
    });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

best = load('kaboom-best');
unlocked = clamp(load('manna-catch-day'), 1, DAYS.length);
state = 'idle';
score = 0;
wave = 1;
buckets = START_BUCKETS;
caughtThisWave = 0;
dropTimer = 0;                 // set when a morning begins
selectDay(unlocked);
requestAnimationFrame(frame);
