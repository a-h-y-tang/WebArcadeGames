// Peg Pop: the rules. Nothing here touches the page or the clock; a run is a
// plain object, and every shot falls the same way each time it is fired.

const W = 480;
const H = 640;
const DT = 1 / 120;           // one step of the simulation, in seconds

const BALL_R = 6;
const PEG_R = 9;
const LAUNCHER = { x: W / 2, y: 40, length: 22 };
const LAUNCH_SPEED = 230;
const GRAVITY = 520;
const PEG_BOUNCE = 0.72;      // how much speed a bounce keeps
const WALL_BOUNCE = 0.85;
const AIM_LIMIT = 1.2;        // radians to either side of straight down
const SHOT_LIMIT = 20;        // seconds before a shot is ended whatever happens

const BASKET = { y: H - 24, w: 70, h: 18, speed: 110, speedUp: 6 };

const BALLS = 10;
const POINTS = { wood: 10, blue: 50, brass: 100 };
const CLEAR_BONUS = 250;      // for each ball still in hand

/** A run at the start of a camp (from 0). `ball` is the one in flight, if any. */
function newRun(camp = 0, score = 0) {
    return {
        camp,
        score,
        balls: BALLS,
        aim: 0,               // radians: 0 is straight down, right is positive
        pegs: [...CAMPS[camp].pegs],
        ball: null,           // { x, y, vx, vy, age }
        basket: { x: (W - BASKET.w) / 2, dir: 1 },
    };
}

const brassLeft = (run) => run.pegs.reduce((n, p) => n + (p.type === 'brass'), 0);

function setAim(run, angle) {
    run.aim = Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, angle));
}

/** Where a ball fired at `angle` is after `t` seconds, if it touches nothing. */
function flight(angle, t) {
    const dx = Math.sin(angle);
    const dy = Math.cos(angle);
    return {
        x: LAUNCHER.x + dx * (LAUNCHER.length + LAUNCH_SPEED * t),
        y: LAUNCHER.y + dy * (LAUNCHER.length + LAUNCH_SPEED * t) + (GRAVITY * t * t) / 2,
    };
}

/** How long a ball fired at `angle` takes to fall to the height `y`. */
function timeTo(angle, y) {
    const vy = Math.cos(angle) * LAUNCH_SPEED;
    const drop = y - flight(angle, 0).y;
    return (Math.sqrt(vy * vy + 2 * GRAVITY * drop) - vy) / GRAVITY;
}

/** Aims so that the ball, curving as it falls, passes through a point. */
function aimAt(run, x, y) {
    const depth = Math.max(y, LAUNCHER.y + LAUNCHER.length);
    const reach = Math.abs(x - LAUNCHER.x);
    let lo = 0;
    let hi = AIM_LIMIT;
    // The wider the angle, the farther out the ball is at that depth.
    for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (flight(mid, timeTo(mid, depth)).x - LAUNCHER.x < reach) lo = mid;
        else hi = mid;
    }
    setAim(run, x < LAUNCHER.x ? -hi : hi);
}

/** Fires a ball. Returns whether there was one to fire. */
function fire(run) {
    if (run.ball || run.balls <= 0) return false;
    run.balls--;
    run.ball = {
        ...flight(run.aim, 0),
        vx: Math.sin(run.aim) * LAUNCH_SPEED,
        vy: Math.cos(run.aim) * LAUNCH_SPEED,
        age: 0,
    };
    return true;
}

function moveBasket(run) {
    const b = run.basket;
    b.x += b.dir * (BASKET.speed + run.camp * BASKET.speedUp) * DT;
    if (b.x <= 0) {
        b.x = 0;
        b.dir = 1;
    } else if (b.x >= W - BASKET.w) {
        b.x = W - BASKET.w;
        b.dir = -1;
    }
}

function moveBall(ball) {
    ball.age += DT;
    ball.vy += GRAVITY * DT;
    ball.x += ball.vx * DT;
    ball.y += ball.vy * DT;
    if (ball.x < BALL_R) {
        ball.x = BALL_R;
        ball.vx = Math.abs(ball.vx) * WALL_BOUNCE;
    } else if (ball.x > W - BALL_R) {
        ball.x = W - BALL_R;
        ball.vx = -Math.abs(ball.vx) * WALL_BOUNCE;
    }
    if (ball.y < BALL_R) {
        ball.y = BALL_R;
        ball.vy = Math.abs(ball.vy) * WALL_BOUNCE;
    }
}

/** Bounces the ball off every peg it touches, and takes those pegs away. Returns them. */
function hitPegs(run) {
    const { ball } = run;
    const reach = BALL_R + PEG_R;
    const hits = [];
    for (const p of run.pegs) {
        const dx = ball.x - p.x;
        const dy = ball.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= reach) continue;
        hits.push(p);
        const nx = dist > 0 ? dx / dist : 0;
        const ny = dist > 0 ? dy / dist : -1;
        ball.x = p.x + nx * reach;
        ball.y = p.y + ny * reach;
        const along = ball.vx * nx + ball.vy * ny;
        if (along < 0) {
            ball.vx = (ball.vx - 2 * along * nx) * PEG_BOUNCE;
            ball.vy = (ball.vy - 2 * along * ny) * PEG_BOUNCE;
        }
    }
    if (hits.length) run.pegs = run.pegs.filter((p) => !hits.includes(p));
    for (const p of hits) {
        run.score += POINTS[p.type];
        if (p.type === 'blue') run.balls++;
    }
    return hits;
}

/** What the end of a shot means: 'cleared', 'won', 'over', or null to aim again. */
function judge(run) {
    if (brassLeft(run) === 0) {
        run.score += CLEAR_BONUS * run.balls;
        return run.camp === CAMPS.length - 1 ? 'won' : 'cleared';
    }
    return run.balls > 0 ? null : 'over';
}

/**
 * Moves everything on by DT. Returns null, or what happened:
 * { hits: pegs popped, shot: null | 'caught' | 'lost', end: see judge() }.
 */
function step(run) {
    moveBasket(run);
    const { ball, basket } = run;
    if (!ball) return null;

    moveBall(ball);
    const hits = hitPegs(run);
    const caught = ball.y + BALL_R >= BASKET.y && ball.x > basket.x && ball.x < basket.x + BASKET.w;
    const lost = ball.y - BALL_R > H || ball.age >= SHOT_LIMIT;
    if (!caught && !lost) return hits.length ? { hits, shot: null, end: null } : null;

    run.ball = null;
    if (caught) run.balls++;
    return { hits, shot: caught ? 'caught' : 'lost', end: judge(run) };
}
