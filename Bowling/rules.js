// Bowling: the pins, the scoring and the ten frames. Nothing here reads the
// clock, draws or rolls dice: the same ball at the same rack fells the same pins.
//
// Lengths are in pin spacings. x = 0 is the middle of the lane.

const ROW_DEPTH = Math.sqrt(3) / 2;
const PINS = [
    { id: 1, x: 0, row: 0 },
    { id: 2, x: -0.5, row: 1 }, { id: 3, x: 0.5, row: 1 },
    { id: 4, x: -1, row: 2 }, { id: 5, x: 0, row: 2 }, { id: 6, x: 1, row: 2 },
    { id: 7, x: -1.5, row: 3 }, { id: 8, x: -0.5, row: 3 }, { id: 9, x: 0.5, row: 3 }, { id: 10, x: 1.5, row: 3 },
];

const FRAMES = 10;
const BALL_R = 0.62;      // half the width of the biggest ball's path
const NEIGHBOR_R = 1.1;   // how far a falling pin reaches; the nearest stand 1 apart
const AIM_RANGE = 1.9;    // aim -1..1 is x -1.9..1.9
const LANE_HALF = 3;      // from the middle to the gutter
const MARKER_EDGE = 2.6;  // the ball is never held past this
const WOBBLE = 2.7;       // the quicker of the two waves of the sway

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Whether falling pin `f` takes `p` with it: only backwards, or outwards in its own row. */
function topples(f, p) {
    if (Math.hypot(p.x - f.x, (p.row - f.row) * ROW_DEPTH) > NEIGHBOR_R) return false;
    return p.row > f.row || (p.row === f.row && Math.abs(p.x) > Math.abs(f.x));
}

/** The ids of the standing pins that a ball arriving at x fells. */
function knockPins(x, up, ballR = BALL_R) {
    const falling = PINS.filter((p) => up.has(p.id) && Math.abs(p.x - x) <= ballR);
    const knocked = new Set(falling.map((p) => p.id));
    while (falling.length) {
        const f = falling.pop();
        for (const p of PINS) {
            if (!up.has(p.id) || knocked.has(p.id) || !topples(f, p)) continue;
            knocked.add(p.id);
            falling.push(p);
        }
    }
    return knocked;
}

/** Splits a list of balls into the ten frames, some of them perhaps empty or unfinished. */
function splitFrames(balls) {
    const frames = [];
    let i = 0;
    for (let f = 1; f < FRAMES; f++) {
        const size = balls[i] === 10 ? 1 : 2;
        frames.push(balls.slice(i, i + size));
        i += size;
    }
    frames.push(balls.slice(i));
    return frames;
}

/** The running total after each frame, or null while a bonus is still to come. */
function frameScores(balls) {
    let first = 0; // where the frame begins in `balls`
    let sum = 0;
    return splitFrames(balls).map((frameBalls) => {
        const [a, b, c] = balls.slice(first, first + 3);
        first += frameBalls.length;
        const counted = a === 10 || a + b === 10 ? [a, b, c] : [a, b];
        // Once one frame waits, so do the rest: undefined makes the sum NaN for good.
        sum = counted.reduce((total, n) => total + n, sum);
        return Number.isNaN(sum) ? null : sum;
    });
}

/** What the scorecard shows for each ball, frame by frame: X, /, - or a number. */
function marks(balls) {
    return splitFrames(balls).map((frameBalls) => {
        let left = 10;
        let fresh = true; // the first ball at this rack
        return frameBalls.map((n) => {
            left -= n;
            const mark = left === 0 ? (fresh ? 'X' : '/') : String(n || '-');
            fresh = left === 0; // the tenth frame goes on with a new rack
            if (fresh) left = 10;
            return mark;
        });
    });
}

// ---------------------------------------------------------------------------
// The game in hand
// ---------------------------------------------------------------------------

let lane = 1;              // 1..12
let rolls = [];            // the pins each ball felled
let standing = new Set();  // the ids of the pins now up
let frame = 1;
let ballInFrame = 1;
let pinsLeft = 10;         // as many as `standing`, except when a test calls roll()
let over = false;

const fullRack = () => new Set(PINS.map((p) => p.id));

function newGame(n = lane) {
    lane = n;
    rolls = [];
    frame = 1;
    ballInFrame = 1;
    pinsLeft = 10;
    over = false;
    standing = fullRack();
}

/** Counts one ball that felled `count` pins. False if no such ball can be bowled now. */
function roll(count) {
    if (over || !Number.isInteger(count) || count < 0 || count > pinsLeft) return false;
    rolls.push(count);
    pinsLeft -= count;
    const cleared = pinsLeft === 0;

    if (frame < FRAMES) {
        if (cleared || ballInFrame === 2) {
            frame++;
            ballInFrame = 1;
            pinsLeft = 10;
        } else {
            ballInFrame = 2;
        }
    } else {
        // Strikes and spares in the tenth bring a third ball.
        const [first, second] = splitFrames(rolls)[FRAMES - 1];
        over = ballInFrame === 3 || (ballInFrame === 2 && first + second < 10);
        if (!over) ballInFrame++;
        if (!over && cleared) pinsLeft = 10;
    }
    if (pinsLeft === 10 && !over) standing = fullRack();
    return true;
}

function totalScore() {
    return frameScores(rolls).findLast((n) => n !== null) || 0;
}

/** Bowls from x = aim * AIM_RANGE, plus the sway at time t. Returns the ids of the pins felled. */
function bowl(aim, t = 0) {
    if (over) return new Set();
    const knocked = knockPins(landing(markerX(aim, t)), standing, LANES[lane - 1].ball);
    for (const id of knocked) standing.delete(id);
    roll(knocked.size);
    return knocked;
}

// ---------------------------------------------------------------------------
// What the lane does to the ball
// ---------------------------------------------------------------------------

/** How far the ball will drift in this frame. */
function slopeNow() {
    const { slope, turns } = LANES[lane - 1];
    return turns && frame % 2 === 0 ? -slope : slope;
}

/** How far the hand has wandered at time t. Two waves, so that it does not become a drumbeat. */
function swayAt(t) {
    const { sway, period } = LANES[lane - 1];
    if (!sway) return 0;
    const turn = (2 * Math.PI * t) / period;
    return sway * (0.7 * Math.sin(turn) + 0.3 * Math.sin(WOBBLE * turn));
}

/** Where the ball is held. */
function markerX(aim, t) {
    return clamp(aim * AIM_RANGE + swayAt(t), -MARKER_EDGE, MARKER_EDGE);
}

/** Where a ball let go at x reaches the pins. */
const landing = (x) => x + slopeNow();

// Each ball is set down away from the middle, on a slope at the lower side, so that
// a strike has to be aimed.
const START_AIMS = [-0.8, 0.7, -0.6, 0.85, -0.7, 0.6, 0.8];
let startAim = () => { // `let`, for the tests
    const start = START_AIMS[rolls.length % START_AIMS.length];
    return slopeNow() ? Math.sign(slopeNow()) * Math.abs(start) : start;
};

newGame();
