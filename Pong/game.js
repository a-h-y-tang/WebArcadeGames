// Streets of the City: the rules. Two friends, one at each end of a street, send a
// ball back and forth with their bats. A ball that gets past a bat is a point to the
// other side; seven points win the match.
//
// Nothing here draws. ui.js calls step(ms); this calls showScreen, hideOverlay and
// updateHud, which are in ui.js.

const WIDTH = 700;
const HEIGHT = 500;
const BAT_W = 12;
const BAT_MARGIN = 24;    // between a bat and its end of the street
const YOUR_SPEED = 460;   // pixels a second, with a key held
const BALL_R = 7;
const FASTER = 1.06;      // the ball, each time a bat strikes it
const MAX_ANGLE = 0.72;   // radians, off the very end of a bat
const SERVE_ANGLE = 0.35; // radians, the steepest a serve can be
const LEAST_ACROSS = 0.5; // of its speed the ball keeps along the street
const UNEVEN = 0.06;      // radians, the most a rough surface can turn it aside

const WIN_POINTS = 7;
const POINT_SCORE = 100;
const RETURN_SCORE = 10;  // for each of your returns in a point you win
const MAX_RETURNS = 10;   // that count
const MARGIN_SCORE = 50;  // for each point you win a match by

const SERVE_MS = 1000;    // the ball waits before a serve
const RESUME_MS = 800;    // and after a pause
const SLICE_MS = 4;       // the longest single move: under 3 pixels, so nothing is jumped over

let state = 'idle';       // idle, playing, paused, cleared or over
let won = false;          // the last street is won
let level = 1;
let score = 0;
let points = { yours: 0, theirs: 0 };
let lastPoint = '';       // yours, theirs, or nothing yet
let rally = 0;            // times the ball has gone over since the serve
let returns = 0;          // how many of those were yours
let lastHit = '';         // who struck the ball last
let slip = 0;             // how far out your friend's guess is, this time
let wait = 0;             // ms before the ball moves
let elapsed = 0;          // ms the ball has been in play, which the sheep walk by
let bestRally = loadBestRally();
let best = loadBest();
let reached = loadReached();
const held = { up: false, down: false };
const you = { x: BAT_MARGIN + BAT_W / 2, y: HEIGHT / 2, h: 0 };
const friend = { x: WIDTH - BAT_MARGIN - BAT_W / 2, y: HEIGHT / 2, h: 0 };
const ball = { x: WIDTH / 2, y: HEIGHT / 2, vx: 0, vy: 0 };

const street = () => STREETS[level - 1];
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// Chance, from a seed, so that a match can be played again exactly.
let seed = 1;
function seedRng(n) { seed = (n % 2147483646) + 1; }
function random() {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
}
seedRng(Date.now());
const eitherWay = () => random() * 2 - 1;

// ---------------------------------------------------------------------------
// The street
// ---------------------------------------------------------------------------

/** What stands in the street at this moment, both halves: { kind, x, y, r }. */
function thingsNow() {
    return street().things.flatMap(([kind, x, y, r, walk]) => {
        const at = walk ? y + walk[0] * Math.sin((elapsed / 1000 / walk[1]) * Math.PI * 2) : y;
        return [{ kind, x, y: at, r }, { kind, x: WIDTH - x, y: HEIGHT - at, r }];
    });
}

/** Turns the ball back off something round. True if it was struck. */
function bounceOff({ x, y, r }) {
    const dx = ball.x - x;
    const dy = ball.y - y;
    const gap = Math.hypot(dx, dy);
    if (gap >= r + BALL_R) return false;
    const [nx, ny] = gap ? [dx / gap, dy / gap] : [-Math.sign(ball.vx), 0];
    ball.x = x + nx * (r + BALL_R);
    ball.y = y + ny * (r + BALL_R);
    const into = ball.vx * nx + ball.vy * ny;
    if (into >= 0) return true; // a sheep has walked up behind it
    const speed = Math.hypot(ball.vx, ball.vy);
    // Nothing here is quite smooth, so the ball cannot go round one path for ever.
    const angle = Math.atan2(ball.vy - 2 * into * ny, ball.vx - 2 * into * nx) + eitherWay() * UNEVEN;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    // Or it could go up and down between two walls and never reach a bat.
    const least = (LEAST_ACROSS + random() * UNEVEN) * speed;
    if (Math.abs(ball.vx) < least) {
        ball.vx = (Math.sign(nx) || Math.sign(ball.vx) || 1) * least;
        ball.vy = Math.sign(ball.vy) * Math.sqrt(speed ** 2 - ball.vx ** 2);
    }
    return true;
}

// ---------------------------------------------------------------------------
// Bats
// ---------------------------------------------------------------------------

const keepIn = (bat) => { bat.y = clamp(bat.y, bat.h / 2, HEIGHT - bat.h / 2); };

/** Puts your bat here, for the mouse and the finger. */
function moveTo(y) {
    if (state !== 'playing') return;
    you.y = y;
    keepIn(you);
}

function moveYou(dt) {
    you.y += (held.down - held.up) * YOUR_SPEED * dt;
    keepIn(you);
}

/** Your friend goes to meet a ball that is coming, and otherwise back to the middle. */
function moveFriend(dt) {
    const target = ball.vx > 0 && !wait ? ball.y + slip : HEIGHT / 2;
    const most = street().quick * dt;
    friend.y += clamp(target - friend.y, -most, most);
    keepIn(friend);
}

function countHit(side) {
    if (side === lastHit) return; // it came back off something in the street
    lastHit = side;
    rally += 1;
    if (side === 'yours') returns += 1;
    if (rally > bestRally) {
        bestRally = Math.max(rally, loadBestRally()); // another tab may have done better
        store.set(RALLY_KEY, bestRally);
    }
}

/** Sends the ball back, away from the end of the bat that struck it. `way` is 1 or -1. */
function strike(bat, way, side) {
    if (Math.sign(ball.vx) === way) return;
    const dx = ball.x - clamp(ball.x, bat.x - BAT_W / 2, bat.x + BAT_W / 2);
    const dy = ball.y - clamp(ball.y, bat.y - bat.h / 2, bat.y + bat.h / 2);
    if (Math.hypot(dx, dy) > BALL_R) return;
    const angle = clamp((ball.y - bat.y) / (bat.h / 2), -1, 1) * MAX_ANGLE;
    const speed = Math.min(Math.hypot(ball.vx, ball.vy) * FASTER, street().top);
    ball.vx = way * Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.x = bat.x + way * (BAT_W / 2 + BALL_R);
    slip = eitherWay() * street().slip; // a new guess, or a friend and a wall could play for ever
    countHit(side);
}

// ---------------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------------

/** The ball waits in the middle, then goes to whoever lost the last point. */
function serve() {
    const angle = eitherWay() * SERVE_ANGLE;
    const way = lastPoint === 'theirs' ? -1 : 1;
    ball.x = WIDTH / 2;
    ball.y = HEIGHT / 2;
    ball.vx = way * Math.cos(angle) * street().serve;
    ball.vy = Math.sin(angle) * street().serve;
    slip = eitherWay() * street().slip;
    rally = 0;
    returns = 0;
    lastHit = '';
    wait = SERVE_MS;
}

function moveBall(dt) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    thingsNow().forEach(bounceOff);
    if (ball.y < BALL_R) {
        ball.y = BALL_R;
        ball.vy = Math.abs(ball.vy);
    } else if (ball.y > HEIGHT - BALL_R) {
        ball.y = HEIGHT - BALL_R;
        ball.vy = -Math.abs(ball.vy);
    }
    strike(you, 1, 'yours');
    strike(friend, -1, 'theirs');
    if (ball.x > WIDTH + BALL_R) endPoint('yours');
    else if (ball.x < -BALL_R) endPoint('theirs');
}

/** Moves play on by this many ms. */
function step(ms) {
    for (let left = ms; left > 0 && state === 'playing'; left -= SLICE_MS) {
        const slice = Math.min(left, SLICE_MS);
        moveYou(slice / 1000);
        moveFriend(slice / 1000);
        if (wait > 0) {
            wait = Math.max(0, wait - slice);
            if (!wait) updateHud();
        } else {
            elapsed += slice;
            moveBall(slice / 1000);
        }
    }
}

function endPoint(side) {
    points[side] += 1;
    lastPoint = side;
    if (side === 'yours') score += POINT_SCORE + RETURN_SCORE * Math.min(returns, MAX_RETURNS);
    serve();
    if (points.yours >= WIN_POINTS) winStreet();
    else if (points.theirs >= WIN_POINTS) endGame(false);
    updateHud();
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

/** Lays out a street, with the ball waiting to be served. */
function openStreet(n) {
    level = n;
    points = { yours: 0, theirs: 0 };
    lastPoint = '';
    elapsed = 0;
    for (const bat of [you, friend]) {
        bat.y = HEIGHT / 2;
        bat.h = street().bat;
    }
    serve();
}

function play(n) {
    openStreet(n);
    held.up = held.down = false;
    state = 'playing';
    hideOverlay();
    updateHud();
}

function startGame(n) {
    score = 0;
    won = false;
    play(n);
}

function nextStreet() { play(level + 1); }

function winStreet() {
    score += MARGIN_SCORE * (points.yours - points.theirs);
    if (level === STREETS.length) {
        endGame(true);
        return;
    }
    reached = Math.max(reached, loadReached(), level + 1); // another tab may be further on
    store.set(REACHED_KEY, reached);
    state = 'cleared';
    showScreen('cleared');
}

function endGame(victory) {
    won = victory;
    state = 'over';
    showScreen(victory ? 'won' : 'over');
}

function pauseGame() {
    held.up = held.down = false; // a key let go in another window is never heard
    if (state !== 'playing') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    state = 'playing';
    lastPoint = ''; // the banner says Ready
    wait = Math.max(wait, RESUME_MS);
    hideOverlay();
    updateHud();
}
