// ---------------------------------------------------------------------------
// Curling — a turn-based ice sport on an HTML5 canvas.
//
// You and the computer alternate sliding stones up a sheet of ice toward the
// house (the target rings). Stones decelerate under friction, curl sideways
// depending on the handle put on them, and bounce off each other. When all
// eight stones of an end have been thrown, the team with the stone nearest the
// button scores.
//
// Written as a single classic (non-module) script so the game state and logic
// are reachable from the Playwright tests as plain globals, mirroring Kaboom,
// Snake and Tetris in this repo. All motion is expressed per-second and driven
// through `step(dt)` / `advance(list, h)`, so tests can simulate deliveries
// deterministically without depending on requestAnimationFrame wall-clock
// timing. `setAutoPlay(false)` detaches the animation loop entirely.
// ---------------------------------------------------------------------------

// --- Sheet geometry (a tall, narrow sheet: the house is at the top) ---
// These are the sheet's own units, not pixels on the screen. Every position,
// speed and radius below is in sheet units, and `fitSheet()` scales the canvas
// to whatever room the window has, so the same numbers play the same game on a
// laptop and on a phone.
const SHEET_W = 400;
const SHEET_H = 700;
const CANVAS_W = SHEET_W;     // the old names, kept: they mean the sheet
const CANVAS_H = SHEET_H;
const MIN_SHEET_W = 180;      // below this the stones are too small to aim at
const MAX_SHEET_W = 560;      // above this the sheet is just empty ice
const CRAMPED_W = 240;        // a sheet this narrow earns the "turn upright" hint
const HOUSE_X = 200;          // centre line
const HOUSE_Y = 160;          // the button (tee)
const RING_12 = 72;           // twelve-foot (outer) ring
const RING_8 = 48;
const RING_4 = 24;
const BUTTON_R = 10;
const HOG_Y = 380;            // stones must finish beyond (above) this line
const BACK_Y = HOUSE_Y - RING_12;  // stones past this line are out of play
const RELEASE_Y = 640;        // where a delivered stone leaves the hack

// --- Stones ---
const STONE_R = 12;
const FRICTION = 60;          // px/s^2 of deceleration along the direction of travel
const CURL_ACCEL = 6;         // px/s^2 sideways, sign set by the handle
const STOP_SPEED = 2;         // below this a stone is considered at rest
const MIN_SPEED = 140;        // release speed at 0% weight
const MAX_SPEED = 280;        // release speed at 100% weight

// --- Match ---
const STONES_PER_TEAM = 4;
const ENDS = 4;
const MAX_AIM = 0.22;         // radians either side of the centre line
const AIM_STEP = 0.01;
const POWER_STEP = 0.02;
const CPU_DELAY = 0.9;        // seconds the computer "thinks" before throwing

// --- Computer opponent ---
const CPU_POWERS = [0.50, 0.56, 0.62, 0.68, 0.74, 0.80, 0.86];
const CPU_AIMS = [-0.15, -0.10, -0.05, 0, 0.05, 0.10, 0.15];
const CPU_POWER_ERROR = 0.035;   // execution error, +/- this much weight
const CPU_AIM_ERROR = 0.018;     // ... and this much aim
const CPU_DEFAULT_LEVEL = 'club';

// --- Levels of play ---
// Three opponents sharing one search and one evaluation. They differ in how
// many deliveries they look at (`powers` x `aims` x two handles), how cleanly
// they execute the one they pick (`powerError`, `aimError`), how often they
// throw a loose stone on purpose (`slip`), and how long they take over it.
const LEVELS = {
    novice: {
        label: 'Novice',
        powers: [0.50, 0.62, 0.74, 0.86],
        aims: [-0.12, -0.06, 0, 0.06, 0.12],
        powerError: 0.075,
        aimError: 0.040,
        slip: 0.35,
        delay: 1.2,
    },
    club: {
        label: 'Club',
        powers: CPU_POWERS,
        aims: CPU_AIMS,
        powerError: CPU_POWER_ERROR,
        aimError: CPU_AIM_ERROR,
        slip: 0,
        delay: CPU_DELAY,
    },
    championship: {
        label: 'Championship',
        powers: [0.50, 0.54, 0.58, 0.62, 0.66, 0.70, 0.74, 0.80, 0.86],
        aims: [-0.16, -0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12, 0.16],
        powerError: 0.012,
        aimError: 0.006,
        slip: 0,
        delay: 0.7,
    },
};
const LEVEL_KEY = 'curling-level';

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const endEl = document.getElementById('end');
const endsTotalEl = document.getElementById('ends-total');
const scoreYouEl = document.getElementById('score-you');
const scoreCpuEl = document.getElementById('score-cpu');
const stonesLeftEl = document.getElementById('stones-left');
const turnEl = document.getElementById('turn');
const powerValueEl = document.getElementById('power-value');
const handleValueEl = document.getElementById('handle-value');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');
const levelSel = document.getElementById('level');
const levelNameEl = document.getElementById('level-name');
const rotateHint = document.getElementById('rotate-hint');

// --- State ---
// state: 'idle' | 'aiming' | 'sliding' | 'end-over' | 'over'
let state = 'idle';
let end = 1;
let stonesThrown = 0;
let firstTeam = 'you';        // team that throws first this end (i.e. without hammer)
let aim = 0;
let power = 0.6;
let handle = 1;               // +1 in-turn (curls right), -1 out-turn (curls left)
let lastResult = { team: null, points: 0 };
let autoPlay = true;
let level = CPU_DEFAULT_LEVEL;
let cpuTimer = CPU_DELAY;
let viewScale = 1;            // canvas pixels per sheet unit; set by fitSheet()
const scores = { you: 0, cpu: 0 };
const stones = [];

// ---------------------------------------------------------------------------
// Layout
//
// The sheet is drawn in its own 400 x 700 units and scaled to whatever room the
// window has. Everything that is not the sheet - body padding, the HUD, the
// readouts, the help line and the on-screen touch buttons - is measured rather
// than guessed, so the house is never pushed off the top of a short window and
// the hack is never hidden behind a phone's thumb bar.
// ---------------------------------------------------------------------------

function px(v) {
    return parseFloat(v) || 0;
}

/**
 * Width of the column of text beside the sheet, or 0 when the page is stacked.
 * The stylesheet owns the decision - it sets `--panel-w` in the media query
 * that switches the layout - so there is one source of truth for both.
 */
function panelWidth() {
    return px(getComputedStyle(document.documentElement).getPropertyValue('--panel-w'));
}

/** Height of everything stacked above and below the sheet. */
function chromeHeight() {
    const bodyStyle = getComputedStyle(document.body);
    const gameStyle = getComputedStyle(gameEl);
    const gap = px(gameStyle.rowGap);
    let h = px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom)
        + px(gameStyle.paddingTop) + px(gameStyle.paddingBottom);
    let items = 0;
    for (const el of gameEl.children) {
        if (getComputedStyle(el).display === 'none') continue;
        items += 1;
        if (el !== boardWrap) h += el.offsetHeight;
    }
    if (items > 1) h += gap * (items - 1);
    return h + 2;   // the canvas's own 1px border, top and bottom
}

/**
 * Reserves room under the game for the shared touch bar. The bar is fixed to
 * the bottom of the screen, so it takes no space in the layout; padding the
 * body keeps the centred game clear of it.
 */
function reserveTouchBar() {
    const bar = document.getElementById('tc-bar');
    if (!bar) return;
    const h = bar.getBoundingClientRect().height;
    const want = h ? Math.ceil(h + 8) + 'px' : '';
    if (document.body.style.paddingBottom !== want) document.body.style.paddingBottom = want;
}

/** Sizes the canvas to the biggest 400 x 700 sheet that fits the window. */
function fitSheet() {
    reserveTouchBar();

    const bodyStyle = getComputedStyle(document.body);
    const gameStyle = getComputedStyle(gameEl);
    const panel = panelWidth();
    const side = panel > 0 ? panel + px(gameStyle.columnGap) : 0;

    const availW = window.innerWidth
        - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight) - side - 2;
    // Stacked, the sheet gets what the scoreboard and readouts leave it; beside
    // them, it gets the whole window height.
    const availH = window.innerHeight
        - (side ? px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom) + 2 : chromeHeight())
        - 4;   // slack for rounding

    const fitted = Math.floor(Math.min(availW, availH * (SHEET_W / SHEET_H)));
    const w = Math.max(MIN_SHEET_W, Math.min(MAX_SHEET_W, fitted));
    const h = Math.round((w * SHEET_H) / SHEET_W);

    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    viewScale = w / SHEET_W;

    // The overlay sizes its text from the sheet, so it never spills out of it.
    boardWrap.style.setProperty('--board-w', w + 'px');

    // A phone held sideways has no height to give, and the same screen upright
    // makes a far bigger sheet, so say so. It is a hint only: the game still
    // plays either way round.
    if (rotateHint) {
        const touch = !!(window.TouchControls && window.TouchControls.enabled);
        rotateHint.hidden = !(touch && window.innerWidth > window.innerHeight && w < CRAMPED_W);
    }

    draw();
}

// ---------------------------------------------------------------------------
// Deterministic RNG — the computer's execution error is seedable so the tests
// (and any replay) can reproduce a delivery exactly.
// ---------------------------------------------------------------------------

let rngState = 123456789;

function setSeed(n) {
    rngState = (n >>> 0) || 1;
}

function rand() {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
}

// ---------------------------------------------------------------------------
// Aim / weight / handle
// ---------------------------------------------------------------------------

function setAim(a) {
    aim = Math.max(-MAX_AIM, Math.min(MAX_AIM, a));
    updateHud();
    return aim;
}

function setPower(p) {
    power = Math.max(0, Math.min(1, p));
    updateHud();
    return power;
}

function setHandle(h) {
    handle = h < 0 ? -1 : 1;
    updateHud();
    return handle;
}

function toggleHandle() {
    return setHandle(-handle);
}

function releaseSpeed(p) {
    return MIN_SPEED + p * (MAX_SPEED - MIN_SPEED);
}

// ---------------------------------------------------------------------------
// Stones
// ---------------------------------------------------------------------------

function makeStone(team, x, y, vx, vy, h) {
    return { team, x, y, vx: vx || 0, vy: vy || 0, handle: h === undefined ? 1 : h };
}

// Drop a motionless stone onto the sheet. Used by the tests to build up a
// position, and never by normal play.
function placeStone(team, x, y) {
    const s = makeStone(team, x, y, 0, 0, 1);
    stones.push(s);
    return s;
}

// Put a stone in motion with an explicit velocity and start the slide.
function launchStone(team, x, y, vx, vy, h) {
    const s = makeStone(team, x, y, vx, vy, h);
    stones.push(s);
    state = 'sliding';
    return s;
}

// Deliver the next stone using the current aim / weight / handle.
function throwStone() {
    if (state !== 'aiming') return null;
    const v = releaseSpeed(power);
    return launchStone(currentTeam(), CANVAS_W / 2, RELEASE_Y,
        Math.sin(aim) * v, -Math.cos(aim) * v, handle);
}

function currentTeam() {
    const other = firstTeam === 'you' ? 'cpu' : 'you';
    return stonesThrown % 2 === 0 ? firstTeam : other;
}

function stonesRemaining() {
    return Math.max(0, STONES_PER_TEAM * 2 - stonesThrown);
}

function distanceToButton(s) {
    return Math.hypot(s.x - HOUSE_X, s.y - HOUSE_Y);
}

// A stone counts if any part of it overlaps the twelve-foot ring.
function isInHouse(s) {
    return distanceToButton(s) - STONE_R < RING_12;
}

// ---------------------------------------------------------------------------
// Physics — pure over a list of stones so the computer can simulate candidate
// deliveries on a throwaway copy of the sheet.
// ---------------------------------------------------------------------------

function integrate(list, h) {
    for (const s of list) {
        const sp = Math.hypot(s.vx, s.vy);
        if (sp === 0) continue;
        const ux = s.vx / sp, uy = s.vy / sp;
        const ns = sp - FRICTION * h;
        if (ns <= STOP_SPEED) {
            s.vx = 0;
            s.vy = 0;
            continue;
        }
        // Curl: a sideways acceleration perpendicular to the direction of
        // travel. +1 (in-turn) pushes the stone to the right of its path.
        s.vx = ux * ns + (-uy) * CURL_ACCEL * s.handle * h;
        s.vy = uy * ns + ux * CURL_ACCEL * s.handle * h;
        s.x += s.vx * h;
        s.y += s.vy * h;
    }
}

// Equal-mass elastic collisions: the stones swap the components of their
// velocity along the line of centres, which is what granite on ice does closely
// enough to feel right.
function resolveCollisions(list) {
    const minDist = STONE_R * 2;
    for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
            const a = list[i], b = list[j];
            let dx = b.x - a.x, dy = b.y - a.y;
            let d = Math.hypot(dx, dy);
            if (d >= minDist) continue;
            if (d === 0) { dx = 0; dy = minDist; d = minDist; }
            const nx = dx / d, ny = dy / d;
            const overlap = (minDist - d) / 2;
            a.x -= nx * overlap; a.y -= ny * overlap;
            b.x += nx * overlap; b.y += ny * overlap;
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn >= 0) continue;   // already separating
            a.vx += vn * nx; a.vy += vn * ny;
            b.vx -= vn * nx; b.vy -= vn * ny;
        }
    }
}

// Side lines and the back line take stones out of play the instant they cross.
function removeOutOfBounds(list) {
    for (let i = list.length - 1; i >= 0; i--) {
        const s = list[i];
        if (s.x - STONE_R <= 0 || s.x + STONE_R >= CANVAS_W || s.y < BACK_Y) {
            list.splice(i, 1);
        }
    }
}

// Anything that has not crossed the far hog line once the sheet is still is
// swept off. (Simplification: real curling applies this only to the delivered
// stone — see DESIGN.md.)
function sweepHogged(list) {
    for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].y > HOG_Y) list.splice(i, 1);
    }
}

function allStopped(list) {
    return list.every((s) => s.vx === 0 && s.vy === 0);
}

function advance(list, h) {
    integrate(list, h);
    resolveCollisions(list);
    removeOutOfBounds(list);
}

// Advance the live sheet by `dt` seconds in small fixed sub-steps so fast
// stones can never tunnel through a stationary one.
function step(dt) {
    if (state !== 'sliding') return;
    const SUB = 1 / 240;
    let remaining = dt;
    while (remaining > 1e-6) {
        const h = Math.min(SUB, remaining);
        advance(stones, h);
        remaining -= h;
    }
    if (allStopped(stones)) endDelivery();
    updateHud();
}

// Run the current delivery out to rest. Used by the tests, and by nothing in
// normal play (where the animation loop does the stepping).
function settle() {
    let guard = 0;
    while (state === 'sliding' && guard++ < 8000) step(1 / 120);
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

// Score a list of stones: the team holding the stone nearest the button counts
// one point for every stone it has closer than the opponent's best.
function scoreList(list) {
    const inHouse = list.filter(isInHouse)
        .slice()
        .sort((a, b) => distanceToButton(a) - distanceToButton(b));
    if (inHouse.length === 0) return { team: null, points: 0 };
    const team = inHouse[0].team;
    const rival = inHouse.find((s) => s.team !== team);
    const limit = rival ? distanceToButton(rival) : Infinity;
    const points = inHouse.filter((s) => s.team === team && distanceToButton(s) < limit).length;
    return { team, points };
}

function scoreEnd() {
    return scoreList(stones);
}

// The stone currently lying closest to the button — "shot rock" — or null when
// nothing is in the house.
function shotStone() {
    let best = null;
    let bestDist = Infinity;
    for (const s of stones) {
        if (!isInHouse(s)) continue;
        const d = distanceToButton(s);
        if (d < bestDist) { bestDist = d; best = s; }
    }
    return best;
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

function startGame() {
    state = 'aiming';
    end = 1;
    stonesThrown = 0;
    scores.you = 0;
    scores.cpu = 0;
    firstTeam = 'you';           // the computer holds the hammer in end 1
    stones.length = 0;
    lastResult = { team: null, points: 0 };
    aim = 0;
    power = 0.6;
    handle = 1;
    cpuTimer = levelConfig().delay;
    hideOverlay();
    updateHud();
}

// Called once every stone on the sheet has come to rest.
function endDelivery() {
    sweepHogged(stones);
    state = 'aiming';
    stonesThrown += 1;
    aim = 0;
    cpuTimer = levelConfig().delay;
    if (stonesThrown >= STONES_PER_TEAM * 2) finishEnd();
    updateHud();
}

function finishEnd() {
    lastResult = scoreEnd();
    if (lastResult.team) {
        scores[lastResult.team] += lastResult.points;
        // The team that scores throws first (and so loses the hammer) next end.
        firstTeam = lastResult.team;
    }
    state = 'end-over';
    const label = lastResult.team === 'you' ? 'You score ' + lastResult.points
        : lastResult.team === 'cpu' ? 'CPU scores ' + lastResult.points
            : 'Blank end';
    const last = end >= ENDS;
    showOverlay(
        'End ' + end + ' — ' + label,
        'You ' + scores.you + ' · CPU ' + scores.cpu,
        last ? 'Press Space for the final score' : 'Press Space for the next end',
        last ? 'Final Score' : 'Next End');
    updateHud();
}

function nextEnd() {
    if (state !== 'end-over') return;
    if (end >= ENDS) {
        gameOver();
        return;
    }
    end += 1;
    stonesThrown = 0;
    stones.length = 0;
    aim = 0;
    cpuTimer = levelConfig().delay;
    state = 'aiming';
    hideOverlay();
    updateHud();
}

function gameOver() {
    state = 'over';
    const title = scores.you > scores.cpu ? 'You Win!'
        : scores.cpu > scores.you ? 'CPU Wins'
            : 'Tied Game';
    showOverlay(title, 'You ' + scores.you + ' · CPU ' + scores.cpu,
        'Press Space to play again', 'Play Again');
    updateHud();
}

// ---------------------------------------------------------------------------
// Computer opponent
//
// The physics are pure, so the computer can just try a grid of deliveries on a
// copy of the sheet and keep the one with the best outcome — then throw it with
// a little execution error so it is beatable.
// ---------------------------------------------------------------------------

function simulateThrow(p, a, h) {
    const sim = stones.map((s) => ({ team: s.team, x: s.x, y: s.y, vx: s.vx, vy: s.vy, handle: s.handle }));
    const v = releaseSpeed(p);
    sim.push(makeStone('cpu', CANVAS_W / 2, RELEASE_Y, Math.sin(a) * v, -Math.cos(a) * v, h));
    let guard = 0;
    while (!allStopped(sim) && guard++ < 4000) advance(sim, 1 / 120);
    sweepHogged(sim);
    return sim;
}

function evaluatePosition(list) {
    const r = scoreList(list);
    let value = r.team === 'cpu' ? r.points * 10 : r.team === 'you' ? -r.points * 10 : 0;
    // Prefer being close to the button, and prefer keeping stones in play.
    let best = Infinity;
    let own = 0;
    for (const s of list) {
        if (s.team !== 'cpu') continue;
        own += 1;
        best = Math.min(best, distanceToButton(s));
    }
    value -= Math.min(best, 400) / 100;
    value += own * 0.4;
    return value;
}

function planCpuThrow() {
    const lv = levelConfig();
    const candidates = [];
    let bestPlan = { power: 0.62, aim: -0.07, handle: 1 };
    let bestValue = -Infinity;
    for (const h of [1, -1]) {
        for (const p of lv.powers) {
            for (const a of lv.aims) {
                candidates.push({ power: p, aim: a, handle: h });
                const value = evaluatePosition(simulateThrow(p, a, h));
                if (value > bestValue) {
                    bestValue = value;
                    bestPlan = { power: p, aim: a, handle: h };
                }
            }
        }
    }
    // A novice sometimes plays a stone it had no business playing. The roll is
    // only taken when the level slips at all, so a club or championship plan
    // consumes the RNG exactly as it always did.
    let plan = bestPlan;
    if (lv.slip > 0 && rand() < lv.slip) {
        plan = candidates[Math.min(candidates.length - 1, Math.floor(rand() * candidates.length))];
    }
    return {
        power: Math.max(0, Math.min(1, plan.power + (rand() - 0.5) * 2 * lv.powerError)),
        aim: Math.max(-MAX_AIM, Math.min(MAX_AIM, plan.aim + (rand() - 0.5) * 2 * lv.aimError)),
        handle: plan.handle,
    };
}

function cpuThrow() {
    if (state !== 'aiming') return null;
    const plan = planCpuThrow();
    const v = releaseSpeed(plan.power);
    return launchStone('cpu', CANVAS_W / 2, RELEASE_Y,
        Math.sin(plan.aim) * v, -Math.cos(plan.aim) * v, plan.handle);
}

// ---------------------------------------------------------------------------
// Levels of play
// ---------------------------------------------------------------------------

function levelConfig() {
    return LEVELS[level] || LEVELS[CPU_DEFAULT_LEVEL];
}

function setLevel(name) {
    if (!LEVELS[name]) return level;
    level = name;
    try {
        localStorage.setItem(LEVEL_KEY, name);
    } catch (e) {
        /* private mode: the choice just lasts for this visit */
    }
    if (levelSel && levelSel.value !== name) levelSel.value = name;
    if (levelNameEl) levelNameEl.textContent = LEVELS[name].label;
    return level;
}

function loadLevel() {
    let saved = null;
    try {
        saved = localStorage.getItem(LEVEL_KEY);
    } catch (e) {
        /* private mode */
    }
    setLevel(LEVELS[saved] ? saved : CPU_DEFAULT_LEVEL);
}

// ---------------------------------------------------------------------------
// HUD & overlay
// ---------------------------------------------------------------------------

function updateHud() {
    endEl.textContent = String(end);
    endsTotalEl.textContent = String(ENDS);
    scoreYouEl.textContent = String(scores.you);
    scoreCpuEl.textContent = String(scores.cpu);
    stonesLeftEl.textContent = String(stonesRemaining());
    const throwing = state === 'over' ? null : currentTeam();
    turnEl.textContent = throwing === null ? '—' : throwing === 'you' ? 'You' : 'CPU';
    // Highlight the scoreboard of whoever is about to throw: on a phone the
    // readout above is hidden, so this is how the turn shows.
    scoreYouEl.parentElement.classList.toggle('active', throwing === 'you');
    scoreCpuEl.parentElement.classList.toggle('active', throwing === 'cpu');
    powerValueEl.textContent = Math.round(power * 100) + '%';
    handleValueEl.textContent = handle === 1 ? 'In-turn' : 'Out-turn';
}

function showOverlay(title, scoreText, sub, buttonText) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonText;
    overlay.classList.add('visible');
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

// The dashed guide the player aims with: a lone stone integrated forward with
// no other stones on the sheet, so it shows the curl but not the carnage.
function predictPath(p, a, h) {
    const v = releaseSpeed(p);
    const ghost = [makeStone('you', CANVAS_W / 2, RELEASE_Y, Math.sin(a) * v, -Math.cos(a) * v, h)];
    const pts = [{ x: ghost[0].x, y: ghost[0].y }];
    let guard = 0;
    while (ghost.length && !allStopped(ghost) && guard++ < 4000) {
        advance(ghost, 1 / 120);
        if (ghost.length && guard % 12 === 0) pts.push({ x: ghost[0].x, y: ghost[0].y });
    }
    if (ghost.length) pts.push({ x: ghost[0].x, y: ghost[0].y });
    return pts;
}

// ---------------------------------------------------------------------------
// The weight guide.
//
// A stone thrown too light is swept off at the hog line and one thrown too
// heavy runs out the back, so only a band of weights in the middle leaves a
// stone in play at all. Rather than hard-code that band, work it out from the
// physics once, the first time it is wanted, by throwing a lone stone at forty
// weights and seeing where each one finishes. The power meter then shows the
// band and marks draw weight - the weight that sits on the button.
// ---------------------------------------------------------------------------

let weightGuideCache = null;

function weightGuide() {
    if (weightGuideCache) return weightGuideCache;
    let min = null;
    let max = null;
    let draw = 0.6;
    let best = Infinity;
    for (let i = 0; i <= 40; i++) {
        const p = i / 40;
        const v = releaseSpeed(p);
        const list = [makeStone('you', SHEET_W / 2, RELEASE_Y, 0, -v, 1)];
        let guard = 0;
        while (list.length && !allStopped(list) && guard++ < 4000) advance(list, 1 / 120);
        sweepHogged(list);
        if (!list.length) continue;      // swept off, or through the back line
        if (min === null) min = p;
        max = p;
        const d = distanceToButton(list[0]);
        if (d < best) { best = d; draw = p; }
    }
    weightGuideCache = { min: min === null ? 0 : min, max: max === null ? 1 : max, draw };
    return weightGuideCache;
}

function drawSheet() {
    ctx.fillStyle = '#eaf2fb';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // The delivery lane below the hog line, shaded a shade darker.
    ctx.fillStyle = '#e0eaf6';
    ctx.fillRect(0, HOG_Y, CANVAS_W, CANVAS_H - HOG_Y);

    // House rings.
    const rings = [[RING_12, '#3b82f6'], [RING_8, '#f8fbff'], [RING_4, '#dc2626'], [BUTTON_R, '#f8fbff']];
    for (const [r, colour] of rings) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(HOUSE_X, HOUSE_Y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // Centre line and tee line.
    ctx.strokeStyle = '#9db4cd';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(HOUSE_X, 0); ctx.lineTo(HOUSE_X, CANVAS_H);
    ctx.moveTo(HOUSE_X - RING_12 - 20, HOUSE_Y); ctx.lineTo(HOUSE_X + RING_12 + 20, HOUSE_Y);
    ctx.stroke();

    // Back line and hog line.
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, BACK_Y); ctx.lineTo(CANVAS_W, BACK_Y);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, HOG_Y); ctx.lineTo(CANVAS_W, HOG_Y);
    ctx.stroke();
    ctx.lineWidth = 1;

    // The hack the player throws from.
    ctx.fillStyle = '#c2d3e6';
    ctx.fillRect(HOUSE_X - 16, RELEASE_Y + 22, 32, 10);
}

function drawStone(s) {
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5b6673';
    ctx.stroke();
    ctx.fillStyle = s.team === 'you' ? '#c0392b' : '#e0a021';
    ctx.beginPath();
    ctx.arc(s.x, s.y, STONE_R - 5, 0, Math.PI * 2);
    ctx.fill();
}

function drawAimGuide() {
    if (state !== 'aiming' || currentTeam() !== 'you') return;
    const pts = predictPath(power, aim, handle);
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    // Where that weight would leave the stone.
    const last = pts[pts.length - 1];
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.75)';
    ctx.beginPath();
    ctx.arc(last.x, last.y, STONE_R, 0, Math.PI * 2);
    ctx.stroke();
}

function drawPowerMeter() {
    const x = 14, y = CANVAS_H - 160, w = 14, h = 140;
    const at = (p) => y + h * (1 - p);     // where a weight sits on the meter
    const guide = weightGuide();

    ctx.fillStyle = '#c7d6e6';
    ctx.fillRect(x, y, w, h);

    // The band of weights that leaves a stone on the sheet at all: below it the
    // stone is swept off at the hog line, above it it runs out the back.
    ctx.fillStyle = '#b7e2c1';
    ctx.fillRect(x, at(guide.max), w, at(guide.min) - at(guide.max));

    // The weight now chosen, as a narrow column so the band shows either side.
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(x + 4, at(power), w - 8, h * power);

    // Draw weight: the one that sits on the button.
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, at(guide.draw));
    ctx.lineTo(x + w + 4, at(guide.draw));
    ctx.stroke();

    // ... and a bar at the weight now chosen, so it reads against the band.
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(x - 4, at(power) - 1.5, w + 8, 3);

    ctx.lineWidth = 1;
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(x, y, w, h);
}

function draw() {
    // One transform turns the sheet's own units into canvas pixels, so every
    // drawing routine below is written in sheet units at any screen size.
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    drawSheet();
    drawAimGuide();
    for (const s of stones) drawStone(s);

    // Mark the stone currently counting as shot rock.
    const shot = shotStone();
    if (shot && state !== 'sliding') {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, STONE_R + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
    }

    if (state !== 'idle' && state !== 'over') drawPowerMeter();

    // Which stones are still to come.
    for (let i = 0; i < stonesRemaining(); i++) {
        const team = (stonesThrown + i) % 2 === 0 ? firstTeam : (firstTeam === 'you' ? 'cpu' : 'you');
        ctx.fillStyle = team === 'you' ? '#c0392b' : '#e0a021';
        ctx.beginPath();
        ctx.arc(CANVAS_W - 22, CANVAS_H - 24 - i * 22, 8, 0, Math.PI * 2);
        ctx.fill();
    }
}

// ---------------------------------------------------------------------------
// Main loop. Physics runs through the same `step()` the tests use; setting
// `setAutoPlay(false)` detaches it so tests can drive the clock themselves.
// ---------------------------------------------------------------------------

function setAutoPlay(v) {
    autoPlay = !!v;
}

let lastTime = null;
function frame(t) {
    if (lastTime === null) lastTime = t;
    let dt = (t - lastTime) / 1000;
    lastTime = t;
    if (dt > 0.05) dt = 0.05;   // clamp after tab switches / long frames

    if (autoPlay) {
        if (state === 'sliding') {
            step(dt);
        } else if (state === 'aiming' && currentTeam() === 'cpu') {
            cpuTimer -= dt;
            if (cpuTimer <= 0) cpuThrow();
        }
    }
    draw();
    requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function playerReady() {
    return state === 'aiming' && currentTeam() === 'you';
}

window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Spacebar') {
        if (state === 'idle' || state === 'over') startGame();
        else if (state === 'end-over') nextEnd();
        else if (playerReady()) throwStone();
        e.preventDefault();
        return;
    }
    if (e.key === 'h' || e.key === 'H') {
        if (playerReady()) toggleHandle();
        e.preventDefault();
        return;
    }
    if (!playerReady()) return;
    switch (e.key) {
        case 'ArrowLeft': setAim(aim - AIM_STEP); e.preventDefault(); break;
        case 'ArrowRight': setAim(aim + AIM_STEP); e.preventDefault(); break;
        case 'ArrowUp': setPower(power + POWER_STEP); e.preventDefault(); break;
        case 'ArrowDown': setPower(power - POWER_STEP); e.preventDefault(); break;
        default: break;
    }
});

function pointerAim(e) {
    // The canvas is drawn at whatever size fits, so the pointer is mapped back
    // into sheet units from the element's measured box, not from a fixed size.
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (SHEET_W / rect.width);
    const y = (e.clientY - rect.top) * (SHEET_H / rect.height);
    const dy = Math.max(40, RELEASE_Y - y);
    setAim(Math.atan2(x - CANVAS_W / 2, dy));
}

canvas.addEventListener('mousemove', (e) => {
    if (playerReady()) pointerAim(e);
});

canvas.addEventListener('click', (e) => {
    if (!playerReady()) return;
    pointerAim(e);
    throwStone();
});

btnStart.addEventListener('click', () => {
    if (state === 'end-over') nextEnd();
    else startGame();
});

if (levelSel) {
    levelSel.addEventListener('change', () => setLevel(levelSel.value));
}

// ---------------------------------------------------------------------------
// Keeping the sheet the right size
// ---------------------------------------------------------------------------

window.addEventListener('resize', fitSheet);
window.addEventListener('orientationchange', () => setTimeout(fitSheet, 250));
window.addEventListener('load', fitSheet);
if (window.visualViewport) window.visualViewport.addEventListener('resize', fitSheet);

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

loadLevel();
updateHud();
fitSheet();
requestAnimationFrame(frame);
