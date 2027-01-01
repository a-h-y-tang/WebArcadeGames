// Mini Golf: the rules. Nothing in this file touches the page.
//
// Lengths are in units of the green, which is SIZE by SIZE, and speeds in
// units per millisecond.

const SIZE = 500;
const BALL_R = 6;
const CUP_R = 11;

const TICK = 4;                 // ms; the ball moves at most 3.2 in one, far less than a wall is thick
const FRICTION = 0.0008;        // speed lost per ms on grass
const SAND_FRICTION = 0.003;    // and in sand
const STOP_SPEED = 0.02;        // below this the ball lies still
const CAPTURE_SPEED = 0.28;     // above this it runs over the cup
const BOUNCE = 0.7;             // what is left of the speed into a wall
const MIN_POWER = 0.12;
const MAX_POWER = 0.8;

const game = {
    phase: 'idle',      // 'idle' | 'aiming' | 'rolling' | 'sunk' | 'over'
    practice: false,    // one hole at a time, kept nowhere
    hole: 0,
    card: [],           // the strokes taken on each hole that is done
    strokes: 0,         // on this hole, until it goes on the card
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    from: { x: 0, y: 0 }, // where the last putt was played from
    splash: null,       // where the last putt went into the water
};
let spare = 0;          // time not yet played, less than a tick

const clamp = (v, low, high) => Math.min(Math.max(v, low), high);
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/** All strokes so far, those on a hole not yet done as well. */
function total() {
    return sum(game.card) + (game.phase === 'aiming' || game.phase === 'rolling' ? game.strokes : 0);
}

// ---------------------------------------------------------------------
// The round
// ---------------------------------------------------------------------

function placeBall(x, y) {
    game.ball = { x, y, vx: 0, vy: 0 };
    game.from = { x, y };
    spare = 0;
}

function teeOff(hole) {
    Object.assign(game, { phase: 'aiming', hole, strokes: 0, splash: null });
    placeBall(HOLES[hole].tee.x, HOLES[hole].tee.y);
    saveRound();
}

function newRound() {
    Object.assign(game, { practice: false, card: [] });
    teeOff(0);
}

function practise(hole) {
    Object.assign(game, { practice: true, card: [] });
    teeOff(hole);
}

/** From a hole that is done to the next one. Practice goes round and round. */
function nextHole() {
    if (game.phase !== 'sunk') return;
    if (game.practice) practise((game.hole + 1) % HOLES.length);
    else teeOff(game.hole + 1);
}

function putt(angle, power) {
    if (game.phase !== 'aiming') return;
    const speed = clamp(power, MIN_POWER, MAX_POWER);
    const { ball } = game;
    game.from = { x: ball.x, y: ball.y };
    game.splash = null;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    game.strokes += 1;
    game.phase = 'rolling';
    spare = 0;
    saveRound(); // now, so that closing the page cannot take a bad putt back
}

// ---------------------------------------------------------------------
// The rolling ball
// ---------------------------------------------------------------------

/** Lets `ms` go by. It is cut into ticks, so a slow screen and a fast one give the same roll. */
function advance(ms) {
    if (game.phase !== 'rolling') return;
    spare += ms;
    while (spare >= TICK && game.phase === 'rolling') {
        spare -= TICK;
        tick();
    }
}

const within = (area, { x, y }) => x > area.x && x < area.x + area.w && y > area.y && y < area.y + area.h;

function tick() {
    const { ball } = game;
    const { walls, rocks, sand, water, cup } = HOLES[game.hole];

    const before = Math.hypot(ball.vx, ball.vy);
    const friction = sand.some((area) => within(area, ball)) ? SAND_FRICTION : FRICTION;
    const speed = Math.max(0, before - friction * TICK);
    const keep = before > 0 ? speed / before : 0;
    ball.vx *= keep;
    ball.vy *= keep;
    ball.x += ball.vx * TICK;
    ball.y += ball.vy * TICK;

    for (const wall of walls) {
        bounce(clamp(ball.x, wall.x, wall.x + wall.w), clamp(ball.y, wall.y, wall.y + wall.h), BALL_R);
    }
    for (const rock of rocks) bounce(rock.x, rock.y, rock.r + BALL_R);
    bounceOffEdge('x', 'vx');
    bounceOffEdge('y', 'vy');

    if (water.some((area) => within(area, ball))) return drown();
    if (Math.hypot(ball.x - cup.x, ball.y - cup.y) < CUP_R && speed < CAPTURE_SPEED) return sink();
    if (speed < STOP_SPEED) lieStill();
}

function bounceOffEdge(at, v) {
    const { ball } = game;
    const edge = clamp(ball[at], BALL_R, SIZE - BALL_R);
    if (edge === ball[at]) return;
    ball[at] = edge;
    ball[v] *= -BOUNCE;
}

/** Keeps the ball `gap` from a point, and turns back the part of its speed that goes towards it. */
function bounce(x, y, gap) {
    const { ball } = game;
    const dx = ball.x - x;
    const dy = ball.y - y;
    const away = Math.hypot(dx, dy);
    if (away >= gap || away === 0) return;
    const nx = dx / away;
    const ny = dy / away;
    ball.x = x + nx * gap;
    ball.y = y + ny * gap;
    const into = ball.vx * nx + ball.vy * ny;
    if (into >= 0) return;
    ball.vx -= (1 + BOUNCE) * into * nx;
    ball.vy -= (1 + BOUNCE) * into * ny;
}

function lieStill() {
    game.phase = 'aiming';
    game.ball.vx = game.ball.vy = 0;
    saveRound();
}

/** Into the water: one stroke more, and back to where the putt was played from. */
function drown() {
    game.splash = { x: game.ball.x, y: game.ball.y };
    game.strokes += 1;
    placeBall(game.from.x, game.from.y);
    lieStill();
}

function sink() {
    const last = !game.practice && game.hole === HOLES.length - 1;
    game.card.push(game.strokes);
    placeBall(HOLES[game.hole].cup.x, HOLES[game.hole].cup.y);
    game.phase = last ? 'over' : 'sunk';
    saveRound();
}

// ---------------------------------------------------------------------
// Keeping the round
// ---------------------------------------------------------------------

function saveRound() {
    if (game.practice) return;
    const { phase, hole, card, strokes, ball, from } = game;
    store.set(ROUND_KEY, JSON.stringify({ phase, hole, card, strokes, ball, from }));
}

function isRound(r) {
    if (!r || !['aiming', 'rolling', 'sunk', 'over'].includes(r.phase)) return false;
    const onGreen = (p) => p && [p.x, p.y].every((v) => Number.isFinite(v) && v >= BALL_R && v <= SIZE - BALL_R);
    const done = r.phase === 'sunk' || r.phase === 'over';
    return Number.isInteger(r.hole) && r.hole >= 0 && r.hole < HOLES.length
        && (r.phase === 'over') === (done && r.hole === HOLES.length - 1)
        && Array.isArray(r.card) && r.card.length === r.hole + (done ? 1 : 0) && r.card.every((n) => isStrokes(n))
        && isStrokes(r.strokes, r.phase === 'aiming' ? 0 : 1)
        && onGreen(r.ball) && onGreen(r.from)
        && Math.hypot(r.ball.vx, r.ball.vy) <= MAX_POWER + 0.001;
}

/** Takes up the round the browser kept, or none if there is none that makes sense. */
function restoreRound() {
    const saved = store.getJSON(ROUND_KEY);
    spare = 0;
    if (isRound(saved)) {
        const { phase, hole, card, strokes, ball, from } = saved;
        Object.assign(game, { phase, hole, card, strokes, ball, from, practice: false, splash: null });
    } else closeRound();
}

/** No round in hand, here or in the browser. */
function closeRound() {
    Object.assign(game, { phase: 'idle', practice: false, hole: 0, card: [], strokes: 0, splash: null });
    placeBall(HOLES[0].tee.x, HOLES[0].tee.y);
    store.remove(ROUND_KEY);
}
