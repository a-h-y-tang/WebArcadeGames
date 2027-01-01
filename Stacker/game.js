// Count the Cost: the rules. Nothing here touches the page or the clock; a run
// is a plain object, and everything is in world units, WIDTH of them across.

const WIDTH = 480;         // from wall to wall
const BLOCK_H = 40;        // the height of one course
const BASE_W = 200;        // the first block, and the widest a block may be
const LIVES = 3;
const SPEED_RAMP = 10;     // added to the slide by each course within a storey
const TRUE_WINDOW = 4;     // how far out a drop may be and still count as true
const SLOWEST_FRAME = 1 / 30;
const GROW = 8;            // width won back by a true drop
const STOREY_GROW = 24;    // and by finishing a storey

const COURSE_POINTS = 10;
const TRUE_POINTS = 5;     // for each true drop in a row, up to TRUE_ROW of them
const TRUE_ROW = 5;
const STOREY_POINTS = 50;
const LIFE_POINTS = 100;   // for each life left when the tower is finished

/**
 * A run beginning on a storey (from 0), on a tower already that tall:
 * tower: blocks { x, w } from the ground up; active: the sliding block;
 * placed: courses laid in this storey; streak: true drops in a row.
 */
function newRun(stage = 0) {
    const base = { x: (WIDTH - BASE_W) / 2, w: BASE_W };
    const tower = Array.from({ length: coursesBelow(stage) + 1 }, () => ({ ...base }));
    const run = { tower, active: null, score: 0, lives: LIVES, stage, placed: 0, streak: 0 };
    nextBlock(run);
    return run;
}

const slideSpeed = (run) => STOREYS[run.stage].speed + run.placed * SPEED_RAMP;

/** The next block starts at the left wall, as wide as the one it must land on. */
function nextBlock(run) {
    run.active = { x: 0, w: run.tower.at(-1).w, vx: slideSpeed(run) };
}

function slide(run, dt) {
    const a = run.active;
    a.x += a.vx * dt;
    if (a.x <= 0) {
        a.x = 0;
        a.vx = Math.abs(a.vx);
    } else if (a.x + a.w >= WIDTH) {
        a.x = WIDTH - a.w;
        a.vx = -Math.abs(a.vx);
    }
}

/**
 * How far out a drop may be and still count as true. The block is only ever
 * seen where a frame leaves it, so the window takes in at least half a frame of
 * travel on either side: otherwise a fast block could step right over it.
 */
function trueWindow(run, frame) {
    return Math.max(TRUE_WINDOW, (Math.abs(run.active.vx) * Math.min(frame, SLOWEST_FRAME)) / 2);
}

/** Widens a block about its middle, up to BASE_W and inside the walls. */
function widen(block, by) {
    const w = Math.min(BASE_W, block.w + by);
    const x = Math.max(0, Math.min(WIDTH - w, block.x - (w - block.w) / 2));
    return { x, w };
}

/**
 * Drops the sliding block. `frame` is how long the last frame took, in seconds.
 * Changes the run and says what happened: { kind: 'true' | 'cut' | 'missed',
 * points, cut: the pieces that fell, storeyDone, end: null | 'over' | 'won' }.
 */
function drop(run, frame = 1 / 60) {
    const top = run.tower.at(-1);
    const { x, w } = run.active;
    const left = Math.max(x, top.x);
    const right = Math.min(x + w, top.x + top.w);
    const result = { kind: 'cut', points: 0, cut: [], storeyDone: false, end: null };

    if (right <= left) {
        result.kind = 'missed';
        result.cut.push({ x, w });
        run.streak = 0;
        run.lives--;
        if (run.lives > 0) nextBlock(run);
        else result.end = 'over';
        return result;
    }

    if (Math.abs(x - top.x) <= trueWindow(run, frame)) {
        result.kind = 'true';
        run.streak++;
        run.tower.push(widen(top, GROW));
        result.points = COURSE_POINTS + TRUE_POINTS * Math.min(run.streak, TRUE_ROW);
    } else {
        if (x < left) result.cut.push({ x, w: left - x });
        if (x + w > right) result.cut.push({ x: right, w: x + w - right });
        run.streak = 0;
        run.tower.push({ x: left, w: right - left });
        result.points = COURSE_POINTS;
    }
    run.placed++;

    if (run.placed === STOREYS[run.stage].courses) {
        result.storeyDone = true;
        result.points += STOREY_POINTS;
        run.tower.push(widen(run.tower.pop(), STOREY_GROW));
        if (run.stage === STOREYS.length - 1) {
            result.end = 'won';
            result.points += LIFE_POINTS * run.lives;
        } else {
            run.stage++;
            run.placed = 0;
        }
    }
    run.score += result.points;
    if (!result.end) nextBlock(run);
    return result;
}
