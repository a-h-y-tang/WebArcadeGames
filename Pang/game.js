// Thorns and Thistles: the rules. They work on a plain `run` object and touch
// neither the page nor the clock. x runs right and y runs down, in units of
// which the field is 640 by 480; the ground is at y = H.

const W = 640;
const H = 480;
const DT = 1 / 120;           // seconds in a step

const HAND_W = 28;            // the part of the field hand that can be hurt
const HAND_H = 36;
const WALK = 300;             // units a second

const RADII = [10, 18, 28, 40];           // by tier, as are the bounces
const BOUNCE = [240, 300, 350, 400];
const GRAVITY = 520;
const SPLIT_VX = 130;
const SPLIT_VY = 260;

const CORD_SPEED = 560;

const START_LIVES = 3;
const MAX_LIVES = 5;
const LIFE_EVERY = 4;         // fields
const POP_POINTS = 50;
const CLEAR_POINTS = 200;
const LIGHT_POINTS = 10;      // a second of daylight left
const LIFE_POINTS = 500;      // a life left after the last field

const OPENING_PAUSE = 1.2;    // seconds before the thistles move
const STUNG_PAUSE = 0.9;      // seconds to see what happened

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function newRun(field, score = 0, lives = START_LIVES) {
    const run = { field, score, base: score, lives, light: 0, wait: 0, stung: 0, hand: null, cord: null, thistles: [], walls: [] };
    layField(run);
    return run;
}

/** Puts the field back as it was at first. What was won in it goes too, or losing lives would pay. */
function layField(run) {
    const { thistles, walls, light } = FIELDS[run.field];
    run.score = run.base;
    run.light = light;
    run.wait = OPENING_PAUSE;
    run.stung = 0;
    run.hand = { x: W / 2, move: 0, facing: 1 };
    run.cord = null;
    run.thistles = thistles.map((t) => ({ ...t, vy: 0 }));
    run.walls = walls.map((w) => ({ ...w }));
}

/**
 * Moves everything on by DT. `input` is { move: -1 | 0 | 1, fire }.
 * Returns what happened: thistles popped, brushwood cut, whether the hand was
 * stung, whether a life was given, and `end`: null, 'cleared' or 'over'.
 */
function step(run, input) {
    const now = { popped: [], cut: [], stung: false, gained: false, end: null };
    if (run.stung > 0) {
        run.stung -= DT;
        if (run.stung <= 0) layField(run);
        return now;
    }
    walk(run.hand, input.move);
    if (run.wait > 0) {
        run.wait -= DT;
        return now;
    }
    run.light = Math.max(0, run.light - DT);
    for (const t of run.thistles) drift(t, run.walls);

    if (input.fire && !run.cord) run.cord = { x: run.hand.x, top: H - HAND_H };
    if (run.cord) raiseCord(run, now);
    if (now.popped.length && !run.thistles.length) {
        now.gained = clearField(run);
        now.end = 'cleared';
    } else if (run.thistles.some((t) => touchesHand(t, run.hand))) {
        now.stung = true;
        run.lives -= 1;
        run.stung = STUNG_PAUSE;
        if (run.lives === 0) now.end = 'over';
    }
    return now;
}

function walk(hand, move) {
    hand.move = move;
    if (move) hand.facing = move;
    hand.x = clamp(hand.x + move * WALK * DT, HAND_W / 2, W - HAND_W / 2);
}

function drift(t, walls) {
    const r = RADII[t.tier];
    t.vy += GRAVITY * DT;
    t.x += t.vx * DT;
    t.y += t.vy * DT;
    for (const wall of walls) turnBack(t, r, wall);
    if (t.x < r) { t.x = r; t.vx = Math.abs(t.vx); }
    if (t.x > W - r) { t.x = W - r; t.vx = -Math.abs(t.vx); }
    if (t.y < r) { t.y = r; t.vy = Math.abs(t.vy); }
    if (t.y > H - r) { t.y = H - r; t.vy = -BOUNCE[t.tier]; }
}

/** Sends a thistle that has run into a wall back out the way it came. */
function turnBack(t, r, wall) {
    const dx = t.x - clamp(t.x, wall.x, wall.x + wall.w);
    const dy = t.y - clamp(t.y, wall.y, wall.y + wall.h);
    const gap = Math.hypot(dx, dy);
    if (gap >= r || gap === 0) return;
    t.x += (dx / gap) * (r - gap);
    t.y += (dy / gap) * (r - gap);
    if (Math.abs(dx) > Math.abs(dy)) t.vx = Math.sign(dx) * Math.abs(t.vx);
    else t.vy = dy < 0 ? -BOUNCE[t.tier] : Math.abs(t.vy);
}

/** The lowest point of a thistle on the upright line at x, or -Infinity if the line misses it. */
function lowestAt(t, x) {
    const half = RADII[t.tier] ** 2 - (t.x - x) ** 2;
    return half < 0 ? -Infinity : t.y + Math.sqrt(half);
}

function raiseCord(run, now) {
    const { cord } = run;
    cord.top -= CORD_SPEED * DT;

    let hit = null;
    let low = cord.top;
    for (const t of run.thistles) {
        const y = lowestAt(t, cord.x);
        if (y >= low) { hit = t; low = y; }
    }
    if (hit) {
        pop(run, hit, now);
        return;
    }
    const wall = run.walls.find((w) => cord.x >= w.x && cord.x <= w.x + w.w && cord.top <= w.y + w.h);
    if (wall && wall.kind === 'brush') {
        run.walls = run.walls.filter((w) => w !== wall);
        now.cut.push(wall);
    }
    if (wall || cord.top <= 0) run.cord = null;
}

function pop(run, t, now) {
    run.thistles = run.thistles.filter((other) => other !== t);
    run.cord = null;
    run.score += POP_POINTS;
    now.popped.push({ tier: t.tier, x: t.x, y: t.y, points: POP_POINTS });
    if (t.tier === 0) return;
    for (const side of [-1, 1]) {
        run.thistles.push({ tier: t.tier - 1, x: t.x, y: t.y, vx: side * SPLIT_VX, vy: -SPLIT_VY });
    }
}

function touchesHand(t, hand) {
    const dx = t.x - clamp(t.x, hand.x - HAND_W / 2, hand.x + HAND_W / 2);
    const dy = t.y - clamp(t.y, H - HAND_H, H);
    return Math.hypot(dx, dy) <= RADII[t.tier];
}

const isLast = (field) => field === FIELDS.length - 1;
const lightPoints = (run) => Math.ceil(run.light) * LIGHT_POINTS;

/** Pays for a cleared field. Returns whether it also gave a life. */
function clearField(run) {
    run.score += CLEAR_POINTS + lightPoints(run);
    if (isLast(run.field)) run.score += run.lives * LIFE_POINTS;
    const gained = !isLast(run.field) && (run.field + 1) % LIFE_EVERY === 0 && run.lives < MAX_LIVES;
    if (gained) run.lives += 1;
    return gained;
}
