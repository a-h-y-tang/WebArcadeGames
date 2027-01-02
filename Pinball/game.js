// Pinball: the table and its physics. Nothing here touches the page.
// Distances are in table units (the table is 400 wide), time is in seconds,
// and y grows downwards.

const W = 400, H = 620;
const DT = 1 / 240;            // one step of the clock: a ball at full speed moves 6, less than its radius
const GRAVITY = 900;
const MAX_SPEED = 1400;
const LAUNCH_SPEED = 1040;     // and up to LAUNCH_SPREAD more, so that no two launches are alike
const LAUNCH_SPREAD = 150;

const BALLS = 3;
const MAX_BALLS = 6;
const BALL_R = 9;
const LAMP_R = 11;
const RAIL_R = 3;              // half the thickness of every wall and rail
const DRAIN_Y = 612;

const LANE = { x: 365, y: 580, wall: 344 };
const ARCH = { r: 110, left: 124, right: 276, y: 124 }; // the two round corners at the top
const EDGE = { left: 14, right: 386, top: 14 };
const WALL_BOUNCE = 0.5;
const QUIET = 45;              // slower than this into a wall or flipper, the ball does not bounce

const BUMPER_KICK = 220;
const SLING_KICK = 260;
const SLING_CORNER = 16;
const SLING_WAKES = 60;        // a ball only leaning on a sling does not set it off

const SLING_POINTS = 10;
const LAMP_POINTS = 250;
const CLEAR_POINTS = 1000;     // times the number of the table
const SPARE_POINTS = 2000;     // for each ball in hand at the very end

const SAVER = 8;               // seconds after a launch in which a lost ball comes back
const STUCK_AFTER = 3;

const FLIPPER = { y: 542, len: 70, r: 7, rest: 25 * Math.PI / 180, raised: -25 * Math.PI / 180, time: 0.055, bounce: 0.3 };
const PIVOT = { left: 90, right: 268 };

const WALLS = [
    [LANE.wall, 140, LANE.wall, 612],         // beside the plunger lane
    [EDGE.left, 470, PIVOT.left, FLIPPER.y],  // down to the flippers
    [LANE.wall, 470, PIVOT.right, FLIPPER.y],
    [PIVOT.left, FLIPPER.y, PIVOT.left, H],   // and the sides of the drain
    [PIVOT.right, FLIPPER.y, PIVOT.right, H],
];
const GATE = [LANE.wall, 32, LANE.wall, 140]; // shuts behind the ball once it is out of the lane

// The slings: a triangle over each flipper. The long side kicks.
const SLINGS = [
    { kick: [54, 388, 96, 486], back: [[54, 388, 54, 446], [54, 446, 96, 486]] },
    { kick: [304, 388, 262, 486], back: [[304, 388, 304, 446], [304, 446, 262, 486]] },
];

// ---------------------------------------------------------------------------
// A run
// ---------------------------------------------------------------------------

const heldBall = () => ({ x: LANE.x, y: LANE.y, vx: 0, vy: 0, held: true, out: false });

function newRun(table, score = 0, balls = BALLS) {
    return {
        table, score, balls,               // `balls` counts the one in play
        lit: TABLES[table].lamps.map(() => false),
        saver: 0,                          // seconds left in which a lost ball comes back
        saved: false,                      // whether this ball has come back once already
        ball: heldBall(),
        lift: { left: 0, right: 0 },       // flippers: 0 at rest, 1 raised
        held: { left: false, right: false }, // the flipper buttons
        still: { x: 0, y: 0, time: 0 },
    };
}

const lampsLeft = (run) => run.lit.filter((on) => !on).length;

/** Sends the ball off. False if it is already on its way. */
function launch(run) {
    const { ball } = run;
    if (!ball.held) return false;
    ball.held = false;
    ball.vy = -(LAUNCH_SPEED + Math.random() * LAUNCH_SPREAD);
    if (!run.saved) run.saver = SAVER;     // one rescue for each ball
    return true;
}

// ---------------------------------------------------------------------------
// Collisions
// ---------------------------------------------------------------------------

/** The point of a segment nearest to (x, y). */
function nearest(x, y, [x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    return { x: x1 + t * dx, y: y1 + t * dy };
}

/** Turns the ball back from a surface facing (nx, ny) and moving at (sx, sy). Returns how hard they met. */
function bounce(ball, nx, ny, restitution, sx = 0, sy = 0) {
    const into = -((ball.vx - sx) * nx + (ball.vy - sy) * ny);
    if (into <= 0) return 0;
    const back = into * (1 + (into < QUIET ? 0 : restitution));
    ball.vx += back * nx;
    ball.vy += back * ny;
    return into;
}

/** If the ball touches a round-ended bar, moves it clear and returns the way out. */
function touch(ball, segment, radius) {
    const c = nearest(ball.x, ball.y, segment);
    const dx = ball.x - c.x, dy = ball.y - c.y;
    const dist = Math.hypot(dx, dy);
    const reach = BALL_R + radius;
    if (dist >= reach || dist === 0) return null;
    const nx = dx / dist, ny = dy / dist;
    ball.x = c.x + nx * reach;
    ball.y = c.y + ny * reach;
    return { nx, ny, x: c.x, y: c.y };
}

function hitWall(ball, segment) {
    const hit = touch(ball, segment, RAIL_R);
    return hit ? { ...hit, force: bounce(ball, hit.nx, hit.ny, WALL_BOUNCE) } : null;
}

/** The outside of the table: two straight sides, the top, and its round corners. */
function hitEdge(ball) {
    if (ball.y < ARCH.y && (ball.x < ARCH.left || ball.x > ARCH.right)) {
        const cx = ball.x < ARCH.left ? ARCH.left : ARCH.right;
        const dx = cx - ball.x, dy = ARCH.y - ball.y;
        const dist = Math.hypot(dx, dy);
        const room = ARCH.r - BALL_R;
        if (dist <= room) return;
        const nx = dx / dist, ny = dy / dist;
        ball.x = cx - nx * room;
        ball.y = ARCH.y - ny * room;
        bounce(ball, nx, ny, 0.1);         // smooth: the ball runs round it
        return;
    }
    if (ball.y < EDGE.top + BALL_R) {
        ball.y = EDGE.top + BALL_R;
        bounce(ball, 0, 1, WALL_BOUNCE);
    }
    if (ball.x < EDGE.left + BALL_R) {
        ball.x = EDGE.left + BALL_R;
        bounce(ball, 1, 0, WALL_BOUNCE);
    } else if (ball.x > EDGE.right - BALL_R) {
        ball.x = EDGE.right - BALL_R;
        bounce(ball, -1, 0, WALL_BOUNCE);
    }
}

/** A direction a shade off true, so the ball cannot bounce in the same track for ever. */
function askew(nx, ny) {
    const way = Math.atan2(ny, nx) + (Math.random() - 0.5) * 0.16;
    return { nx: Math.cos(way), ny: Math.sin(way) };
}

function hitBumper(ball, [bx, by, r]) {
    const dx = ball.x - bx, dy = ball.y - by;
    const dist = Math.hypot(dx, dy);
    if (dist >= r + BALL_R || dist === 0) return false;
    const { nx, ny } = askew(dx / dist, dy / dist);
    ball.x = bx + nx * (r + BALL_R);
    ball.y = by + ny * (r + BALL_R);
    bounce(ball, nx, ny, 1);
    ball.vx += nx * BUMPER_KICK;
    ball.vy += ny * BUMPER_KICK;
    return true;
}

/** A flipper as a segment from its pivot to its tip. */
function flipperLine(side, lift) {
    const angle = FLIPPER.rest + (FLIPPER.raised - FLIPPER.rest) * lift;
    const way = side === 'left' ? 1 : -1;
    return [
        PIVOT[side], FLIPPER.y,
        PIVOT[side] + way * FLIPPER.len * Math.cos(angle), FLIPPER.y + FLIPPER.len * Math.sin(angle),
    ];
}

/** Swings a flipper for one step, and lets it strike the ball with the speed it has where they meet. */
function moveFlipper(run, side) {
    const before = run.lift[side];
    const by = (run.held[side] ? 1 : -1) * DT / FLIPPER.time;
    const lift = run.lift[side] = Math.max(0, Math.min(1, before + by));
    const hit = touch(run.ball, flipperLine(side, lift), FLIPPER.r);
    if (!hit) return;
    const turn = (lift - before) / DT * (FLIPPER.raised - FLIPPER.rest) * (side === 'left' ? 1 : -1);
    bounce(run.ball, hit.nx, hit.ny, FLIPPER.bounce, -turn * (hit.y - FLIPPER.y), turn * (hit.x - PIVOT[side]));
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** A ball wedged or balanced somewhere gets a tap. One cradled on a raised flipper is left alone. */
function freeIfStuck(run) {
    const { ball, still } = run;
    if (run.held.left || run.held.right || Math.hypot(ball.x - still.x, ball.y - still.y) > BALL_R) {
        Object.assign(still, { x: ball.x, y: ball.y, time: 0 });
        return;
    }
    still.time += DT;
    if (still.time < STUCK_AFTER) return;
    still.time = 0;
    ball.vx += (Math.random() < 0.5 ? -1 : 1) * 180;
    ball.vy -= 320;
}

/**
 * One step. Returns what happened: { bumpers, slings, lamps } as lists of
 * indexes, `lost` or `saved` if the ball went down, and `end` ('cleared',
 * 'won' or 'over') if that finished the table or the game.
 */
function step(run) {
    const { ball } = run;
    const table = TABLES[run.table];
    const did = { bumpers: [], slings: [], lamps: [] };

    if (ball.held) {
        for (const side of ['left', 'right']) moveFlipper(run, side);
        return did;
    }
    run.saver = Math.max(0, run.saver - DT);

    ball.vy += GRAVITY * DT;
    ball.x += ball.vx * DT;
    ball.y += ball.vy * DT;

    hitEdge(ball);
    for (const w of WALLS) hitWall(ball, w);
    for (const w of table.rails || []) hitWall(ball, w);
    if (ball.out) hitWall(ball, GATE);
    else if (ball.x < LANE.wall - BALL_R - RAIL_R) ball.out = true;

    SLINGS.forEach(({ kick, back }, i) => {
        for (const w of back) hitWall(ball, w);
        const hit = hitWall(ball, kick);
        // The corners are plain posts. Were they live, a ball could rally between the two slings for ever.
        const middle = hit && hit.y > kick[1] + SLING_CORNER && hit.y < kick[3] - SLING_CORNER;
        if (!middle || hit.force < SLING_WAKES) return;
        const way = askew(hit.nx, hit.ny);
        ball.vx += way.nx * SLING_KICK;
        ball.vy += way.ny * SLING_KICK;
        run.score += SLING_POINTS;
        did.slings.push(i);
    });
    table.bumpers.forEach((b, i) => {
        if (!hitBumper(ball, b)) return;
        run.score += b[3];
        did.bumpers.push(i);
    });
    for (const side of ['left', 'right']) moveFlipper(run, side);

    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > MAX_SPEED) {
        ball.vx *= MAX_SPEED / speed;
        ball.vy *= MAX_SPEED / speed;
    }

    table.lamps.forEach(([x, y], i) => {
        if (run.lit[i] || Math.hypot(ball.x - x, ball.y - y) > LAMP_R + BALL_R / 2) return;
        run.lit[i] = true;
        run.score += LAMP_POINTS;
        did.lamps.push(i);
    });

    if (did.lamps.length && !lampsLeft(run)) {
        run.score += CLEAR_POINTS * (run.table + 1);
        if (run.table === TABLES.length - 1) {
            run.score += SPARE_POINTS * run.balls;
            did.end = 'won';
        } else {
            did.end = 'cleared';
        }
    } else if (ball.out && ball.y > DRAIN_Y) {
        loseBall(run, did);
    } else if (!ball.out && ball.y > LANE.y && ball.vy > 0) {
        run.ball = heldBall();             // it never got out of the lane: launch it again
    } else {
        freeIfStuck(run);
    }
    return did;
}

function loseBall(run, did) {
    if (run.saver > 0) {
        did.saved = true;
        run.saved = true;
    } else {
        did.lost = true;
        run.saved = false;
        run.balls--;
        if (!run.balls) did.end = 'over';
    }
    run.saver = 0;
    run.ball = heldBall();
}

/** The next table, with the score and one ball more. */
const nextRun = (run) => newRun(run.table + 1, run.score, Math.min(MAX_BALLS, run.balls + 1));
