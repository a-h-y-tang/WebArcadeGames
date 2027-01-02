// Peg Blast: the rules. Nothing here touches the page or the clock; a run is a
// plain object, and every shot falls the same way each time it is fired.

const W = 640;
const H = 720;
const DT = 1 / 240;           // one step of the simulation, in seconds

const BALL_R = 8;
const PEG_R = 10;
const HORN = { x: W / 2, y: 48 };
const LAUNCH_SPEED = 340;
const GRAVITY = 760;
const MAX_SPEED = 1150;
const PEG_BOUNCE = 0.72;      // how much of its speed into a peg the ball has coming out
const WALL_BOUNCE = 0.85;
const GLANCE = 0.1;           // the least a bounce leans to one side, or a ball could hop on a peg's very top
const AIM_LIMIT = (75 * Math.PI) / 180; // to either side of straight down
const SHOT_LIMIT = 20;        // seconds before a shot is ended whatever happens
const REST = { reach: 24, seconds: 1.2 }; // a ball this long within this reach is stuck

const BUCKET = { y: H - 46, w: 96, h: 24, speed: 150, speedUp: 10 };

const BALLS = 10;
const GOLD = 12;              // gold pegs on every board
const POINTS = { silver: 10, gold: 100 };
const CLEAR_BONUS = 500;      // for each ball still in hand
const MULTIPLIERS = [[GOLD, 10], [11, 5], [8, 3], [4, 2], [0, 1]]; // [gold pegs rung, times]

/** A run at the start of a call (from 0). `ball` is the one in flight, if any. */
function newRun(call = 0, score = 0) {
    return {
        call,
        score,
        balls: BALLS,
        aim: 0,               // radians: 0 is straight down, right is positive
        pegs: CALLS[call].pegs.map((p) => ({ ...p, lit: false })),
        ball: null,           // { x, y, vx, vy, age, rest: { x, y, age } }, rest being where it last got away from
        bucket: { x: W / 2, dir: 1 }, // x is its middle
    };
}

/** Gold pegs not yet rung. */
const goldLeft = (run) => run.pegs.reduce((n, p) => n + (p.type === 'gold' && !p.lit), 0);

const multiplier = (run) => MULTIPLIERS.find(([rung]) => GOLD - goldLeft(run) >= rung)[1];

function setAim(run, angle) {
    run.aim = Math.max(-AIM_LIMIT, Math.min(AIM_LIMIT, angle));
}

/** Where a ball fired at `angle` is after `t` seconds, if it touches nothing. */
function flight(angle, t) {
    return {
        x: HORN.x + Math.sin(angle) * LAUNCH_SPEED * t,
        y: HORN.y + Math.cos(angle) * LAUNCH_SPEED * t + (GRAVITY * t * t) / 2,
    };
}

/** How long a ball fired at `angle` takes to fall to the height `y`. */
function timeTo(angle, y) {
    const vy = Math.cos(angle) * LAUNCH_SPEED;
    return (Math.sqrt(vy * vy + 2 * GRAVITY * (y - HORN.y)) - vy) / GRAVITY;
}

/** Whether a ball can be sent straight through a point, if nothing is in the way. */
const inReach = (x, y) => Math.abs(x - HORN.x) <= flight(AIM_LIMIT, timeTo(AIM_LIMIT, y)).x - HORN.x;

/** Aims so that the ball, curving as it falls, passes through a point. */
function aimAt(run, x, y) {
    const depth = Math.max(y, HORN.y + 1);
    const reach = Math.abs(x - HORN.x);
    let lo = 0;
    let hi = AIM_LIMIT;
    // The wider the angle, the farther out the ball is at that depth.
    for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (flight(mid, timeTo(mid, depth)).x - HORN.x < reach) lo = mid;
        else hi = mid;
    }
    setAim(run, x < HORN.x ? -hi : hi);
}

/** Fires a ball. Returns whether there was one to fire. */
function fire(run) {
    if (run.ball || run.balls <= 0) return false;
    run.balls--;
    run.ball = {
        ...HORN,
        vx: Math.sin(run.aim) * LAUNCH_SPEED,
        vy: Math.cos(run.aim) * LAUNCH_SPEED,
        age: 0,
        rest: { ...HORN, age: 0 },
    };
    return true;
}

function moveBucket({ bucket, call }) {
    bucket.x += bucket.dir * (BUCKET.speed + call * BUCKET.speedUp) * DT;
    if (bucket.x <= BUCKET.w / 2) {
        bucket.x = BUCKET.w / 2;
        bucket.dir = 1;
    } else if (bucket.x >= W - BUCKET.w / 2) {
        bucket.x = W - BUCKET.w / 2;
        bucket.dir = -1;
    }
}

function moveBall(ball) {
    ball.age += DT;
    ball.vy += GRAVITY * DT;
    const over = Math.hypot(ball.vx, ball.vy) / MAX_SPEED;
    if (over > 1) {
        ball.vx /= over;
        ball.vy /= over;
    }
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

/** Bounces the ball off every peg it touches. Lights and scores the new ones, and returns them. */
function hitPegs(run) {
    const { ball } = run;
    const reach = BALL_R + PEG_R;
    const hits = [];
    for (const p of run.pegs) {
        const dx = ball.x - p.x;
        const dy = ball.y - p.y;
        if (dx * dx + dy * dy >= reach * reach) continue;
        const dist = Math.hypot(dx, dy);
        let nx = dist > 0 ? dx / dist : 0;
        let ny = dist > 0 ? dy / dist : -1;
        if (Math.abs(nx) < GLANCE) { // struck dead centre
            nx = GLANCE * (Math.sign(nx) || (p.id % 2 ? 1 : -1));
            ny = Math.sign(ny) * Math.sqrt(1 - nx * nx);
        }
        ball.x = p.x + nx * reach;
        ball.y = p.y + ny * reach;
        const along = ball.vx * nx + ball.vy * ny;
        if (along < 0) {
            ball.vx -= (1 + PEG_BOUNCE) * along * nx;
            ball.vy -= (1 + PEG_BOUNCE) * along * ny;
        }
        if (p.lit) continue;
        p.lit = true;
        const points = POINTS[p.type] * multiplier(run);
        run.score += points;
        hits.push({ ...p, points });
    }
    return hits;
}

/** Takes the lit pegs away. */
function clearLit(run) {
    run.pegs = run.pegs.filter((p) => !p.lit);
}

/** Lets a ball that has come to rest on lit pegs through them. */
function freeBall(run) {
    const { x, y, age, rest } = run.ball;
    const away = Math.hypot(x - rest.x, y - rest.y) > REST.reach;
    const stuck = !away && age - rest.age >= REST.seconds;
    if (stuck) clearLit(run);
    if (away || stuck) run.ball.rest = { x, y, age };
}

/** What the end of a shot means: 'cleared', 'won', 'over', or null to aim again. */
function judge(run) {
    if (goldLeft(run) === 0) {
        run.score += CLEAR_BONUS * run.balls;
        return run.call === CALLS.length - 1 ? 'won' : 'cleared';
    }
    return run.balls > 0 ? null : 'over';
}

/**
 * Moves everything on by DT. Returns null, or what happened:
 * { hits: pegs just lit, with their points, shot: null | 'caught' | 'lost', end: see judge() }.
 */
function step(run) {
    moveBucket(run);
    const { ball, bucket } = run;
    if (!ball) return null;

    const above = ball.y + BALL_R < BUCKET.y;
    moveBall(ball);
    const hits = hitPegs(run);
    const caught = above && ball.y + BALL_R >= BUCKET.y && Math.abs(ball.x - bucket.x) <= BUCKET.w / 2;
    const lost = ball.y - BALL_R > H || ball.age >= SHOT_LIMIT;
    if (!caught && !lost) {
        freeBall(run);
        return hits.length ? { hits, shot: null, end: null } : null;
    }

    run.ball = null;
    clearLit(run);
    if (caught) run.balls++;
    return { hits, shot: caught ? 'caught' : 'lost', end: judge(run) };
}
