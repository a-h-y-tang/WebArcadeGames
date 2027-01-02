// ---------------------------------------------------------------------------
// Slime Volley — a two-slime physics volleyball match on an HTML5 canvas.
//
// The player controls the left slime (a half-disc that walks and jumps); the
// computer controls the right one. A ball falls under gravity and bounces off
// the walls, the ceiling, the net and the domes of both slimes. Whoever lets
// the ball touch the sand on their own side concedes a point; first to
// WIN_SCORE points takes the match. Twelve rivals make a ladder: each match won
// unlocks the next court.
//
// Every match earns points; the best five are kept with a name (scores.js).
//
// All logic is in a fixed 600 x 400 world. `fitCourt()` picks the size on
// screen and `draw()` applies it as one transform.
//
// Written as a single classic (non-module) script so state and logic are
// reachable from the Playwright tests as plain globals, mirroring Kaboom,
// Dino Run and Tetris in this repo. All motion is expressed per-second and
// advanced through `step(dt)` in fixed sub-steps, so tests can simulate frames
// deterministically without depending on requestAnimationFrame timing.
// ---------------------------------------------------------------------------

// --- Court geometry ---
const CANVAS_W = 600;
const CANVAS_H = 400;
const GROUND_Y = 340;               // the sand line the slimes stand on
const NET_W = 8;
const NET_X = CANVAS_W / 2;         // net post centre
const NET_H = 90;                   // the usual height; some courts raise it
const NET_TOP = GROUND_Y - NET_H;

// --- Slimes ---
const SLIME_R = 32;                 // radius of the dome
const MOVE_SPEED = 300;             // px/s of walking
const JUMP_V = 740;                 // px/s of launch velocity
const SLIME_GRAVITY = 2200;         // px/s² pulling the slimes down
const AI_REST_X = NET_X + (CANVAS_W - NET_X) / 2;

// --- Ball ---
const BALL_R = 11;
const GRAVITY = 1100;               // px/s² on the ball
const MIN_HIT_SPEED = 380;          // a hit never leaves the ball limp
const MAX_BALL_SPEED = 900;         // ...nor uncontrollably fast
const HIT_PUSH_X = 0.45;            // how much slime walking speed is imparted
const HIT_PUSH_Y = 0.35;            // ...and how much of an upward jump
const AIM_MIN_X = 0.32;             // a dead-on hit still carries over the net

// --- Match ---
const WIN_SCORE = 7;
const SERVE_DELAY = 0.7;            // seconds the ball hangs before a serve drops
const TOUCH_GAP = 0.15;             // contacts closer together than this are one hit
const TIRE = 1.2;                   // px a computer slime's misreading grows by, per hit in the rally
const POINT_VALUE = 10;             // a point won earns this times the round, plus its rally
const RESULT_GRACE_MS = 500;        // keys and taps are ignored this long after a match ends

// --- The ladder ---
// speed  walking speed, px/s
// error  how far (px, either way) the rival misreads where a ball will land
// jump   how close (px) the ball must be before it jumps for it
// wind   steady sideways push on the ball, px/s² (negative blows to the left)
// net    net height, px
const RIVALS = [
    { name: 'Pip',       court: 'Home Beach',    speed: 170, error: 52, jump: 30, wind: 0,    net: 90,  body: '#f472b6', sky: ['#0a1a2e', '#173352'], sand: '#c9a227', night: true },
    { name: 'Pebble',    court: 'Shell Cove',    speed: 185, error: 47, jump: 34, wind: 0,    net: 90,  body: '#a3b1c9', sky: ['#1b3a5c', '#c4786a'], sand: '#cfa650', night: false },
    { name: 'Dune',      court: 'Sandy Point',   speed: 200, error: 42, jump: 38, wind: 0,    net: 90,  body: '#fb923c', sky: ['#1f5f96', '#6fb0d2'], sand: '#d6b055', night: false },
    { name: 'Coral',     court: 'Coral Bay',     speed: 215, error: 38, jump: 42, wind: 0,    net: 105, body: '#fb7185', sky: ['#0f5f78', '#4fb3b0'], sand: '#dcb978', night: false },
    { name: 'Breeze',    court: 'Windy Spit',    speed: 228, error: 34, jump: 45, wind: 70,   net: 90,  body: '#7dd3fc', sky: ['#33557c', '#8fa9bd'], sand: '#bfa05a', night: false },
    { name: 'Marsh',     court: 'Reed Shallows', speed: 240, error: 30, jump: 48, wind: 0,    net: 90,  body: '#bef264', sky: ['#24504a', '#86a878'], sand: '#a58d4c', night: false },
    { name: 'Cedar',     court: 'Cedar Shore',   speed: 250, error: 26, jump: 51, wind: 0,    net: 115, body: '#d99a6c', sky: ['#173c3a', '#4f7d62'], sand: '#b08d4a', night: false },
    { name: 'Gale',      court: 'North Cape',    speed: 260, error: 22, jump: 54, wind: -90,  net: 90,  body: '#c4b5fd', sky: ['#2b3350', '#66718f'], sand: '#9c8f6c', night: false },
    { name: 'Ember',     court: 'Sunset Strand', speed: 270, error: 18, jump: 57, wind: 0,    net: 90,  body: '#f87171', sky: ['#3b1d4a', '#d9734a'], sand: '#c98a3c', night: false },
    { name: 'Flint',     court: 'Rocky Ledge',   speed: 280, error: 14, jump: 60, wind: 0,    net: 115, body: '#94a3b8', sky: ['#1a2233', '#44506a'], sand: '#8d8064', night: true },
    { name: 'Storm',     court: 'Storm Point',   speed: 290, error: 10, jump: 63, wind: 110,  net: 105, body: '#818cf8', sky: ['#141a2b', '#3a4664'], sand: '#83754f', night: true },
    { name: 'King Tide', court: 'Lighthouse',    speed: 300, error: 6,  jump: 66, wind: -110, net: 115, body: '#facc15', sky: ['#060b1c', '#1d2f5e'], sand: '#b3923a', night: true },
];

// --- Size on screen ---
const MIN_VIEW_W = 200;
const MAX_VIEW_W = 900;
const MENU_MIN_W = 340;             // a narrower court cannot hold the menus: they take the whole screen

// --- DOM ---
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const scoreP1El = document.getElementById('score-p1');
const scoreP2El = document.getElementById('score-p2');
const rallyEl = document.getElementById('rally');
const bestEl = document.getElementById('best');
const pointsEl = document.getElementById('points');
const liveEl = document.getElementById('live');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const overlaySub = document.getElementById('overlay-sub');
const btnStart = document.getElementById('btn-start');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnScores = document.getElementById('btn-scores');
const btnLeave = document.getElementById('btn-leave');
const btnBack = document.getElementById('btn-back');
const menuPanel = document.getElementById('menu-panel');
const scoresPanel = document.getElementById('scores-panel');
const scoresTable = document.getElementById('scores');
const scoresEmpty = document.getElementById('scores-empty');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const picker = document.getElementById('picker');
const pickName = document.getElementById('pick-name');
const pickNote = document.getElementById('pick-note');
const roundEl = document.getElementById('round');
const rivalNameEl = document.getElementById('rival-name');
const gameEl = document.querySelector('.game');
const boardWrap = document.querySelector('.board-wrap');

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over'
let state, scoreP1, scoreP2, points, rally, bestRally, server, serveTimer;
let level = 0;                      // the rival on court (index into RIVALS)
let chosen = 0;                     // the rival the next match will be against
let unlocked = 0;                   // the furthest rival reached so far
let netTop = NET_TOP;               // rim of this court's net
let clock = 0;                      // seconds of play simulated this match
let flight = 0;                     // goes up whenever the ball is sent somewhere new
let overAt = -Infinity;             // when the last match ended (performance.now)
let rngState = 1;
let unsigned = null;                // a top five entry still waiting for its name
let latest = null;                  // the last entry made, marked in the list
const player = { x: NET_X / 2, y: GROUND_Y, vx: 0, vy: 0, dir: 0, touchedAt: -1 };
const ai = { x: AI_REST_X, y: GROUND_Y, vx: 0, vy: 0, touchedAt: -1 };
const ball = { x: NET_X / 2, y: 120, vx: 0, vy: 0 };
const sparks = [];

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Each slime is confined to its own half: the walls on the outside, the net
// post on the inside.
function clampPlayer(x) {
    return clamp(x, SLIME_R, NET_X - NET_W / 2 - SLIME_R);
}

function clampAi(x) {
    return clamp(x, NET_X + NET_W / 2 + SLIME_R, CANVAS_W - SLIME_R);
}

// ---------------------------------------------------------------------------
// Player controls
// ---------------------------------------------------------------------------

function movePlayer(dir) {
    player.dir = dir;
}

function jump() {
    if (state !== 'running') return;
    if (player.y >= GROUND_Y) player.vy = -JUMP_V;
}

// Place the ball and put it straight into play. Used by the tests to set up a
// situation, and by nothing else in the game itself.
function setBall(x, y, vx, vy) {
    ball.x = x;
    ball.y = y;
    ball.vx = vx || 0;
    ball.vy = vy || 0;
    serveTimer = 0;
    flight += 1;
}

// ---------------------------------------------------------------------------
// Serving & scoring
// ---------------------------------------------------------------------------

function serve(who) {
    server = who;
    ball.x = who === 'p1' ? NET_X / 2 : AI_REST_X;
    ball.y = 120;
    ball.vx = 0;
    ball.vy = 0;
    serveTimer = SERVE_DELAY;
    flight += 1;
}

// The ball touched the sand: the side it landed on concedes the point.
function scorePoint() {
    const winner = ball.x < NET_X ? 'p2' : 'p1';
    const worth = POINT_VALUE * (level + 1);
    spawnSparks(ball.x, GROUND_Y);
    if (rally > bestRally) saveBest(rally);
    if (winner === 'p1') {
        scoreP1 += 1;
        points += worth + rally;
        if (scoreP1 >= WIN_SCORE) points += worth * (scoreP1 - scoreP2);    // the margin
    } else {
        scoreP2 += 1;
    }
    rally = 0;
    liveEl.textContent = 'You ' + scoreP1 + ', ' + RIVALS[level].name + ' ' + scoreP2;
    serve(winner);
    if (scoreP1 >= WIN_SCORE || scoreP2 >= WIN_SCORE) endGame(winner);
}

function saveBest(value) {
    bestRally = value;
    store(RALLY_KEY, value);
}

// ---------------------------------------------------------------------------
// The ladder
// ---------------------------------------------------------------------------

// Line up a rival. Its court is shown straight away behind the overlay, and the
// last match, which was against someone else, leaves the scoreboard.
function selectRival(i) {
    chosen = clamp(i, 0, unlocked);
    clearScoreboard();
    setCourt(chosen);
    updateHud();
    updatePicker();
}

function clearScoreboard() {
    scoreP1 = 0;
    scoreP2 = 0;
    points = 0;
    rally = 0;
}

function setCourt(i) {
    level = i;
    netTop = GROUND_Y - RIVALS[i].net;
}

// ---------------------------------------------------------------------------
// Collisions
// ---------------------------------------------------------------------------

// These two work on any ball-like body, so a rival can fly an imaginary ball
// ahead to see where the real one will land.

// Ball against the outer walls and the ceiling.
function collideBounds(b) {
    if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx); }
    else if (b.x > CANVAS_W - BALL_R) { b.x = CANVAS_W - BALL_R; b.vx = -Math.abs(b.vx); }
    if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy); }
}

// Ball against the net (a rectangle standing on the sand). A ball whose centre
// is level with the post is pushed out sideways; one coming down onto the rim
// is reflected off the nearest point of the post, so tape shots are possible.
function collideNet(b) {
    const left = NET_X - NET_W / 2;
    const right = NET_X + NET_W / 2;
    const cx = clamp(b.x, left, right);
    const cy = clamp(b.y, netTop, GROUND_Y);
    const dx = b.x - cx;
    const dy = b.y - cy;
    if (dx * dx + dy * dy >= BALL_R * BALL_R) return;

    if (b.y >= netTop) {
        // Side of the post.
        if (b.x < NET_X) { b.x = left - BALL_R; b.vx = -Math.abs(b.vx); }
        else { b.x = right + BALL_R; b.vx = Math.abs(b.vx); }
        return;
    }

    // Top rim / corner: reflect about the contact normal.
    const dist = Math.hypot(dx, dy);
    const nx = dist > 1e-6 ? dx / dist : 0;
    const ny = dist > 1e-6 ? dy / dist : -1;
    b.x = cx + nx * BALL_R;
    b.y = cy + ny * BALL_R;
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
    }
    // A ball dead-centre on the tape would bounce there for ever: tip it off,
    // away from whoever served.
    if (Math.abs(b.vx) < 15) b.vx = (server === 'p1' ? 1 : -1) * 40;
}

// How far left and right the ball's centre can go on the side that aims `aimDir`.
// Below the tape the net is in the way.
function ballRoom(aimDir) {
    const low = ball.y > netTop;
    return aimDir > 0
        ? [BALL_R, low ? NET_X - NET_W / 2 - BALL_R : CANVAS_W - BALL_R]
        : [low ? NET_X + NET_W / 2 + BALL_R : BALL_R, CANVAS_W - BALL_R];
}

// Ball against a slime's dome. Only the upper half of the disc is solid — a
// ball level with the sand can never be scooped from underneath. `aimDir` is
// the direction of the opponent's court (+1 for the left slime, -1 for the
// right one): a ball struck dead-centre is angled that way instead of going
// straight up, so a rally always makes progress across the net.
function collideSlime(slime, aimDir) {
    if (ball.y > slime.y) return false;
    const dx = ball.x - slime.x;
    const dy = ball.y - slime.y;
    const reach = SLIME_R + BALL_R;
    const dist = Math.hypot(dx, dy);
    if (dist >= reach) return false;

    const nx = dist > 1e-6 ? dx / dist : 0;
    const ny = dist > 1e-6 ? dy / dist : -1;

    // Lift the ball clear so it can never be left inside the dome.
    ball.x = slime.x + nx * (reach + 0.01);
    ball.y = slime.y + ny * (reach + 0.01);
    // ...but not into the wall, nor through the net. A ball pinched against
    // either rides up the dome instead.
    const [lo, hi] = ballRoom(aimDir);
    if (ball.x < lo || ball.x > hi) {
        ball.x = clamp(ball.x, lo, hi);
        const across = ball.x - slime.x;
        ball.y = slime.y - Math.sqrt(Math.max(0, reach * reach - across * across)) - 0.01;
    }

    // The ball leaves along the contact normal — angled toward the far court
    // when the contact is nearly vertical — keeping its pace (within limits)
    // and picking up some of the slime's own motion.
    let ax = nx;
    let ay = ny;
    if (Math.abs(ax) < AIM_MIN_X) {
        ax = aimDir * AIM_MIN_X;
        ay = -Math.sqrt(1 - ax * ax);
    }
    const speed = clamp(Math.hypot(ball.vx, ball.vy), MIN_HIT_SPEED, MAX_BALL_SPEED);
    let vx = ax * speed + slime.vx * HIT_PUSH_X;
    let vy = ay * speed + Math.min(0, slime.vy) * HIT_PUSH_Y;
    const out = Math.hypot(vx, vy);
    if (out > MAX_BALL_SPEED) {
        vx = vx / out * MAX_BALL_SPEED;
        vy = vy / out * MAX_BALL_SPEED;
    }
    ball.vx = vx;
    ball.vy = vy;
    flight += 1;
    // A slime jumping as fast as the ball leaves stays in contact for several
    // sub-steps. That is still one hit.
    if (clock - slime.touchedAt > TOUCH_GAP) {
        rally += 1;
        spawnSparks(ball.x, ball.y);
    }
    slime.touchedAt = clock;
    return true;
}

// ---------------------------------------------------------------------------
// Opponent AI
// ---------------------------------------------------------------------------

// Small seeded generator, so a match can be replayed exactly by the tests.
function rand() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
}

// Fly an imaginary ball ahead and return the x at which it comes down to dome
// height on `side`'s half (+1 right, -1 left), or null if it lands elsewhere.
function predictLanding(side) {
    const b = { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy };
    const reach = GROUND_Y - SLIME_R - BALL_R + 6;
    const h = 1 / 120;
    for (let t = 0; t < 4; t += h) {
        flyBall(b, h);
        if (b.vy > 0 && b.y >= reach) return (b.x - NET_X) * side > 0 ? b.x : null;
    }
    return null;
}

const newMind = () => ({ flight: -1, landing: null });

// Decide what a computer-run slime does now. `side` is +1 for the right court
// and -1 for the left one (the tests put a scripted player there); `skill` is a
// row of RIVALS. The landing spot is worked out once per flight, together with
// how badly this slime misreads it, and the slime then commits to that reading.
function think(slime, side, skill, mind) {
    if (mind.flight !== flight) {
        mind.flight = flight;
        mind.landing = predictLanding(side);
        // Standing a little behind the ball sends it back over the net.
        if (mind.landing !== null) mind.landing += side * 9 + (rand() * 2 - 1) * (skill.error + rally * TIRE);
    }
    const rest = NET_X + side * (AI_REST_X - NET_X);
    const target = mind.landing === null ? rest : mind.landing;
    const lo = side > 0 ? clampAi(-Infinity) : clampPlayer(-Infinity);
    const hi = side > 0 ? clampAi(Infinity) : clampPlayer(Infinity);
    const dx = clamp(target, lo, hi) - slime.x;

    const mine = (ball.x - NET_X) * side > 0 && serveTimer <= 0;
    const high = GROUND_Y - ball.y;
    const wantsJump = mine && slime.y >= GROUND_Y && ball.vy > 0
        && high > SLIME_R + 40 && high < 165 && Math.abs(ball.x - slime.x) < skill.jump;
    return { dir: Math.abs(dx) > 4 ? Math.sign(dx) : 0, jump: wantsJump };
}

let aiMind = newMind();

function updateAi(h) {
    const rival = RIVALS[level];
    const move = think(ai, 1, rival, aiMind);
    ai.vx = move.dir * rival.speed;
    ai.x = clampAi(ai.x + ai.vx * h);
    if (move.jump) ai.vy = -JUMP_V;
}

// A slime under gravity, landing back on the sand.
function integrateSlime(slime, h) {
    slime.vy += SLIME_GRAVITY * h;
    slime.y += slime.vy * h;
    if (slime.y >= GROUND_Y) {
        slime.y = GROUND_Y;
        slime.vy = 0;
    }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

// Free flight: gravity, wind, walls and net.
function flyBall(b, h) {
    b.vy += GRAVITY * h;
    b.vx += RIVALS[level].wind * h;
    b.x += b.vx * h;
    b.y += b.vy * h;
    collideBounds(b);
    collideNet(b);
}

function substep(h) {
    clock += h;
    // Player.
    player.vx = player.dir * MOVE_SPEED;
    player.x = clampPlayer(player.x + player.vx * h);
    integrateSlime(player, h);

    // Rival.
    updateAi(h);
    integrateSlime(ai, h);

    // The ball hangs still for a beat at the start of each point.
    if (serveTimer > 0) {
        serveTimer -= h;
        return;
    }

    // Ball.
    flyBall(ball, h);
    if (!collideSlime(player, 1)) collideSlime(ai, -1);

    if (ball.y + BALL_R >= GROUND_Y) scorePoint();
}

// Advance the simulation by `dt` seconds in small fixed sub-steps so fast balls
// can never tunnel through the net or a slime, and so the integration is
// resolution-independent.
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
// Match flow
// ---------------------------------------------------------------------------

function startGame() {
    sign();                         // going on without saving still signs the list
    state = 'running';
    setCourt(chosen);
    clock = 0;
    rngState = (Math.random() * 4294967296) >>> 0;
    aiMind = newMind();
    clearScoreboard();
    player.x = NET_X / 2;
    player.y = GROUND_Y;
    player.vx = 0;
    player.vy = 0;
    player.touchedAt = -1;
    refreshKeyDir();                // a direction already held counts at once
    ai.x = AI_REST_X;
    ai.y = GROUND_Y;
    ai.vx = 0;
    ai.vy = 0;
    ai.touchedAt = -1;
    sparks.length = 0;
    serve('p1');
    hideOverlay();
    updateHud();
}

// `winner` is 'p1', 'p2', or null when the player leaves the match.
function endGame(winner) {
    if (state === 'over') return;
    state = 'over';
    if (rally > bestRally) saveBest(rally);
    overAt = performance.now();
    const won = winner === 'p1';
    const last = level === RIVALS.length - 1;
    if (won && !last) {
        chosen = level + 1;
        if (chosen > unlocked) {
            unlocked = chosen;
            store(UNLOCKED_KEY, unlocked);
        }
    } else {
        chosen = won ? 0 : level;
    }

    // The entry goes in the list at once, under the last name used, so closing
    // the page here loses nothing. Signing only changes the name.
    const name = load(NAME_KEY) || '';
    unsigned = addScore(name, points, level + 1);
    latest = unsigned;
    nameInput.value = name && cleanName(name);

    const score = scoreP1 + ' – ' + scoreP2 + ' against ' + RIVALS[level].name + ' · ' + points + ' points';
    if (won && last) {
        showOverlay('Beach Champion!', score, 'All twelve rivals beaten. Press Space to play again', 'Play Again');
    } else if (won) {
        showOverlay('You Win!', score, 'Press Space to meet ' + RIVALS[chosen].name, 'Next Rival');
    } else {
        showOverlay(winner ? 'You Lose!' : 'Match Ended', score, 'Press Space to try again', 'Try Again');
    }
    // A tap meant as a jump must not land on a button that has just appeared.
    overlay.classList.add('settling');
    setTimeout(() => overlay.classList.remove('settling'), RESULT_GRACE_MS);
    liveEl.textContent = overlayTitle.textContent + ' ' + score;
    updateHud();
}

function leaveMatch() {
    if (state === 'paused') endGame(null);
}

// Put the name in the box to the waiting entry.
function sign() {
    if (!unsigned) return;
    if (nameInput.value.trim()) store(NAME_KEY, cleanName(nameInput.value));
    latest = renameScore(unsigned, nameInput.value);
    unsigned = null;
    nameInput.blur();               // at once: a hidden box can hold the keyboard for a moment
    updateMenu();
}

function togglePause() {
    if (state === 'running') {
        state = 'paused';
        showOverlay('Paused', scoreP1 + ' – ' + scoreP2, 'Press P to resume', 'Resume');
    } else if (state === 'paused') {
        state = 'running';
        hideOverlay();
    }
}

// ---------------------------------------------------------------------------
// HUD & overlay
// ---------------------------------------------------------------------------

function updateHud() {
    scoreP1El.textContent = String(scoreP1);
    scoreP2El.textContent = String(scoreP2);
    pointsEl.textContent = String(points);
    rallyEl.textContent = String(rally);
    bestEl.textContent = String(bestRally);
    roundEl.textContent = (level + 1) + '/' + RIVALS.length;
    rivalNameEl.textContent = RIVALS[level].name;
    gameEl.style.setProperty('--rival', RIVALS[level].body);
}

function updatePicker() {
    const r = RIVALS[chosen];
    const notes = [];
    if (r.wind) notes.push(r.wind > 0 ? 'wind →' : 'wind ←');
    if (r.net > NET_H) notes.push('tall net');
    pickName.textContent = (chosen + 1) + '. ' + r.name;
    pickNote.textContent = [r.court].concat(notes).join(' · ');
    btnPrev.disabled = chosen <= 0;
    btnNext.disabled = chosen >= unlocked;
}

function showOverlay(title, scoreText, sub, buttonText) {
    overlayTitle.textContent = title;
    overlayScore.textContent = scoreText;
    overlaySub.textContent = sub;
    btnStart.textContent = buttonText;
    updatePicker();
    updateMenu();
    closeScores();
    overlay.classList.add('visible');
}

// Which parts of the menu belong to the moment. While a name is being asked
// for, the form stands in for the rest.
function updateMenu() {
    const paused = state === 'paused';
    nameForm.hidden = !unsigned;
    overlaySub.hidden = !!unsigned;
    picker.hidden = paused || !!unsigned;
    btnScores.hidden = paused || !!unsigned;
    btnLeave.hidden = !paused;
}

const scoresOpen = () => !scoresPanel.hidden;

function openScores() {
    const list = loadScores();
    const mark = indexOfEntry(list, latest);
    scoresTable.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        if (i === mark) row.className = 'new';
        for (const text of [i + 1, s.name, s.score, RIVALS[s.round - 1].name]) {
            row.insertCell().textContent = String(text);
        }
        return row;
    }));
    scoresTable.hidden = list.length === 0;
    scoresEmpty.hidden = list.length > 0;
    menuPanel.hidden = true;
    scoresPanel.hidden = false;
    btnBack.focus();
}

function closeScores() {
    scoresPanel.hidden = true;
    menuPanel.hidden = false;
}

function hideOverlay() {
    overlay.classList.remove('visible');
}

// ---------------------------------------------------------------------------
// Impact sparks (purely cosmetic)
// ---------------------------------------------------------------------------

function spawnSparks(x, y) {
    for (let i = 0; i < 7; i++) {
        sparks.push({
            x, y,
            vx: (Math.random() - 0.5) * 180,
            vy: (Math.random() - 0.5) * 180,
            life: 0.35,
        });
    }
}

function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
    }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function drawSlime(slime, body, eyeSide) {
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(slime.x, slime.y, SLIME_R, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    // Glossy highlight across the top of the dome.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.ellipse(slime.x - eyeSide * 8, slime.y - SLIME_R * 0.55, 11, 5, -eyeSide * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye, looking toward the ball.
    const ex = slime.x + eyeSide * 12;
    const ey = slime.y - 16;
    ctx.fillStyle = '#f8fbff';
    ctx.beginPath();
    ctx.arc(ex, ey, 6, 0, Math.PI * 2);
    ctx.fill();
    const a = Math.atan2(ball.y - ey, ball.x - ex);
    ctx.fillStyle = '#0b1424';
    ctx.beginPath();
    ctx.arc(ex + Math.cos(a) * 2.4, ey + Math.sin(a) * 2.4, 2.8, 0, Math.PI * 2);
    ctx.fill();
}

// Fixed star field — laid out once so the night sky never flickers.
const STARS = [
    [38, 42], [92, 78], [140, 30], [214, 62], [268, 26], [352, 54],
    [408, 34], [462, 84], [516, 46], [568, 70], [176, 104], [330, 96],
];

function drawShadow(x, y, radius) {
    const height = clamp((GROUND_Y - y) / 140, 0, 1);
    ctx.fillStyle = 'rgba(90, 60, 5, ' + (0.28 - height * 0.16).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, GROUND_Y + 5, radius * (1 - height * 0.35), 5, 0, 0, Math.PI * 2);
    ctx.fill();
}

function draw() {
    const court = RIVALS[level];
    ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);

    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, court.sky[0]);
    sky.addColorStop(1, court.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    if (court.night) {
        ctx.fillStyle = 'rgba(226, 236, 250, 0.55)';
        for (const [sx, sy] of STARS) ctx.fillRect(sx, sy, 2, 2);
        // A crescent moon, drawn as one shape so any sky shows through.
        ctx.fillStyle = 'rgba(238, 245, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(72, 62, 18, -1.1, 2.54);
        ctx.arc(64, 55, 18.5, 1.95, -0.51, true);
        ctx.closePath();
        ctx.fill();
    } else {
        ctx.fillStyle = 'rgba(255, 236, 170, 0.25)';
        ctx.beginPath();
        ctx.arc(72, 66, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 240, 190, 0.95)';
        ctx.beginPath();
        ctx.arc(72, 66, 20, 0, Math.PI * 2);
        ctx.fill();
    }
    if (court.wind) drawWind(court.wind);

    // The sea along the horizon.
    ctx.fillStyle = 'rgba(20, 60, 95, 0.45)';
    ctx.fillRect(0, GROUND_Y - 34, CANVAS_W, 34);

    // Sand.
    ctx.fillStyle = court.sand;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, GROUND_Y, CANVAS_W, 3);
    ctx.fillStyle = 'rgba(120, 84, 12, 0.25)';
    ctx.fillRect(0, CANVAS_H - 14, CANVAS_W, 14);

    // Shadows on the sand.
    drawShadow(player.x, player.y, SLIME_R);
    drawShadow(ai.x, ai.y, SLIME_R);
    drawShadow(ball.x, ball.y, BALL_R * 1.3);

    // Net: a taped post with a woven mesh.
    const netLeft = NET_X - NET_W / 2;
    ctx.fillStyle = 'rgba(226, 236, 250, 0.18)';
    ctx.fillRect(netLeft, netTop, NET_W, GROUND_Y - netTop);
    ctx.strokeStyle = 'rgba(226, 236, 250, 0.5)';
    ctx.lineWidth = 1;
    for (let y = netTop + 5; y < GROUND_Y; y += 7) {
        ctx.beginPath();
        ctx.moveTo(netLeft, y);
        ctx.lineTo(netLeft + NET_W, y);
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(NET_X, netTop);
    ctx.lineTo(NET_X, GROUND_Y);
    ctx.stroke();
    ctx.fillStyle = '#e6edf7';
    ctx.fillRect(netLeft - 1, netTop, NET_W + 2, 5);

    // Slimes.
    drawSlime(player, '#38e0a0', 1);
    drawSlime(ai, court.body, -1);

    // Ball.
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 80, 10, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R * 0.55, 0, Math.PI * 2);
    ctx.stroke();

    // Sparks.
    for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life * 2.6);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Serving hint, never smaller than 12 real pixels.
    if (state === 'running' && serveTimer > 0) {
        const px = Math.max(14, 12 / viewScale);
        const near = Math.max(scoreP1, scoreP2) === WIN_SCORE - 1;
        ctx.fillStyle = 'rgba(240, 245, 252, 0.9)';
        ctx.font = '600 ' + px.toFixed(1) + 'px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText((server === 'p1' ? 'Your serve' : court.name + ' serves') + (near ? ' · match point' : ''), NET_X, 20 + px);
        ctx.textAlign = 'left';
    }
}

// Streaks drifting the way the wind blows.
function drawWind(wind) {
    const dir = Math.sign(wind);
    const t = performance.now() / 1000;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
        const span = CANVAS_W + 80;
        const at = (i * 137 + t * Math.abs(wind) * 1.6) % span;
        const x = dir > 0 ? at - 40 : CANVAS_W + 40 - at;
        const y = 40 + (i * 53) % 210;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dir * 34, y);
        ctx.stroke();
    }
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------

let viewScale = 1;                  // CSS pixels per world unit

// Give the court the largest 3:2 rectangle the window has room for. On a phone
// held upright the touch buttons get a strip along the bottom; held sideways
// they sit in the corners and the court goes between them.
function fitCourt() {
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
    viewScale = w / CANVAS_W;
    boardWrap.style.setProperty('--view-w', w + 'px');
    overlay.classList.toggle('full', w < MENU_MIN_W);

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
let fitWidth = 0;
function maybeFit() {
    const bar = document.getElementById('tc-bar');
    const key = [window.innerWidth, window.innerHeight, window.devicePixelRatio, bar ? bar.offsetHeight : 0].join();
    if (key === fitKey) return;
    // A phone's keyboard shortens the window (and can shift its width by a pixel).
    // Hold still while a name is typed, unless the phone is turned.
    if (document.activeElement === nameInput && Math.abs(window.innerWidth - fitWidth) < 40) return;
    fitWidth = window.innerWidth;
    fitKey = key;
    fitCourt();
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
    updateSparks(dt);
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

// Between matches: the start screen, or a result that has been up long enough
// that a key still being mashed from the last rally cannot dismiss it.
function menuReady(e) {
    if (e.repeat) return false;
    return state === 'idle' || (state === 'over' && performance.now() - overAt > RESULT_GRACE_MS);
}

window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : document.body;
    if (target === nameInput) return;           // typing a name, not playing
    const key = keyName(e);
    if (scoresOpen()) {
        if (key === 'Escape') { closeScores(); btnScores.focus(); }
        return;
    }
    if (key === 'p') {
        if (e.repeat) return;
        if (state === 'running' || state === 'paused') { togglePause(); e.preventDefault(); }
        return;
    }
    if (key === ' ' || key === 'Spacebar') {
        // Any other button reached with Tab keeps its own Space.
        if (state !== 'running' && target !== btnStart && target.closest('#overlay button')) return;
        if (!menuReady(e)) jump();
        else if (unsigned) nameInput.select();  // the name first, then the next match
        else startGame();
        e.preventDefault();
        return;
    }
    if (key === 'ArrowUp' || key === 'w') {
        jump();
        e.preventDefault();
        return;
    }
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(key)) {
        if (menuReady(e) && !unsigned) selectRival(chosen + (key === 'ArrowLeft' || key === 'a' ? -1 : 1));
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

btnStart.addEventListener('click', () => {
    btnStart.blur();
    if (state === 'paused') togglePause();
    else startGame();
});

for (const [btn, by] of [[btnPrev, -1], [btnNext, 1]]) {
    btn.addEventListener('click', (e) => {
        selectRival(chosen + by);
        if (e.detail > 0) btn.blur();       // clicked, not pressed: Space starts the match again
    });
}

btnLeave.addEventListener('click', leaveMatch);
btnScores.addEventListener('click', openScores);
btnBack.addEventListener('click', (e) => {
    closeScores();
    if (e.detail === 0) btnScores.focus();  // pressed, not clicked: keep the keyboard's place
});

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sign();
});
// The touch buttons would sit on top of the box once a phone's keyboard is up.
nameInput.addEventListener('focus', () => document.body.classList.add('typing'));
nameInput.addEventListener('blur', () => document.body.classList.remove('typing'));

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

bestRally = loadCount(RALLY_KEY);
unlocked = clamp(loadCount(UNLOCKED_KEY), 0, RIVALS.length - 1);
state = 'idle';
server = 'p1';
serveTimer = 0;
selectRival(unlocked);
updateMenu();
requestAnimationFrame(frame);
