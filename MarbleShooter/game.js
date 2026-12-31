// Marble Shooter: the rules. They work on a plain `run` object and know nothing
// of the page or the clock, so a run can be saved, loaded and tested as it is.

const DT = 1 / 120;          // the clock moves in steps of this many seconds
const MATCH = 3;             // alike in a row to pop
const POINTS = 10;           // for each marble, times the stage, times its place in the chain
const COLORS = 5;
const HIT = R * 1.5;         // how near a shot comes to a marble before it joins the line
const SHOT_SPEED = 620;
const CLOSE_SPEED = 700;     // marbles closing a gap or making room
const HURRY_SPEED = 170;     // the line coming in ...
const OPENING = 0.2;         // ... until it has covered this much of the track

/**
 * stage: from 0. queue: marbles still to come. head: where the first marble belongs.
 * line: { color, d, link }, first marble first; d is where it is on the track.
 * link, of a marble or of the next to come: the place in the chain of the pop it may set off when it
 * catches up with the marble ahead, or 0.
 * shots: { x, y, vx, vy, color }. seed: the state of the random numbers.
 */
function newRun(stage, score = 0, seed = Math.floor(Math.random() * 2 ** 32)) {
    const run = { stage, score, queue: STAGES[stage].marbles, head: 0, line: [], link: 0, shots: [], loaded: 0, next: 0, aim: -Math.PI / 2, seed };
    run.loaded = anyColor(run);
    run.next = anyColor(run);
    return run;
}

const trackOf = (run) => trackFor(run.stage);
const marblesLeft = (run) => run.queue + run.line.length;

/** A whole number from 0 up to n, not counting n (mulberry32). */
function random(run, n) {
    run.seed = (run.seed + 0x6d2b79f5) >>> 0;
    let t = run.seed;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor(((t ^ (t >>> 14)) >>> 0) / 2 ** 32 * n);
}

const anyColor = (run) => random(run, STAGES[run.stage].colors);

/** A colour that is on the track now, if there is one. */
function usefulColor(run) {
    const colors = [...new Set(run.line.map((m) => m.color))];
    return colors.length ? colors[random(run, colors.length)] : anyColor(run);
}

// ---------------------------------------------------------------------------
// The shooter
// ---------------------------------------------------------------------------

function aimAt(run, x, y) {
    run.aim = Math.atan2(y - H / 2, x - W / 2);
}

function fire(run) {
    const x = Math.cos(run.aim), y = Math.sin(run.aim);
    run.shots.push({
        x: W / 2 + x * SHOOTER_R, y: H / 2 + y * SHOOTER_R, vx: x * SHOT_SPEED, vy: y * SHOT_SPEED, color: run.loaded,
    });
    run.loaded = run.next;
    run.next = usefulColor(run);
}

function swap(run) {
    [run.loaded, run.next] = [run.next, run.loaded];
}

/** Whether something that touches marble i at (x, y) goes in ahead of it or behind: its place in the line. */
function placeBeside(run, i, x, y) {
    const m = trackOf(run).at(run.line[i].d);
    const ahead = (x - m.x) * Math.cos(m.angle) + (y - m.y) * Math.sin(m.angle) > 0;
    return ahead ? i : i + 1;
}

/** Where a marble fired this way would stop, and `at`, its place in the line, if it meets the line at all. */
function lookAlong(run, aim) {
    const track = trackOf(run);
    const dx = Math.cos(aim), dy = Math.sin(aim);
    // As far as the edge of the board...
    let far = Math.min(
        dx ? (W / 2) / Math.abs(dx) : Infinity,
        dy ? (H / 2) / Math.abs(dy) : Infinity,
    );
    let met = -1;
    run.line.forEach((m, i) => {
        if (m.d < 0) return;
        const p = track.at(m.d);
        const x = p.x - W / 2, y = p.y - H / 2;
        const along = x * dx + y * dy;
        const aside = x * dy - y * dx;
        if (along <= 0 || Math.abs(aside) >= HIT) return;
        const reach = along - Math.sqrt(HIT * HIT - aside * aside);
        if (reach < far) { far = reach; met = i; } // ... or the first marble in the way
    });
    const x = W / 2 + dx * far, y = H / 2 + dy * far;
    return met < 0 ? { x, y } : { x, y, at: placeBeside(run, met, x, y) };
}

// ---------------------------------------------------------------------------
// The line
// ---------------------------------------------------------------------------

// Marble i belongs at `head - i * D`. Popping and landing change where marbles
// belong at once; the marbles themselves then roll there.
const placeOf = (run, i) => run.head - i * D;

function moveLine(run) {
    const { length } = trackOf(run);
    run.head += (run.head < length * OPENING ? HURRY_SPEED : STAGES[run.stage].speed) * DT;

    while (run.queue > 0 && placeOf(run, run.line.length) > -D) {
        const last = run.line.at(-1);
        const entrance = Math.min(0, last ? last.d - D : 0);
        run.line.push({ color: anyColor(run), d: Math.min(entrance, placeOf(run, run.line.length)), link: run.link });
        run.link = 0;
        run.queue--;
    }

    run.line.forEach((m, i) => {
        const off = placeOf(run, i) - m.d;
        m.d += Math.sign(off) * Math.min(Math.abs(off), CLOSE_SPEED * DT);
    });
}

/** Pops the marbles alike around place i, if they are enough. `chain` is 1 for a shot, 2 for the pop it sets off... */
function popAt(run, i, chain, out) {
    const { color } = run.line[i];
    let from = i, to = i;
    while (from > 0 && run.line[from - 1].color === color) from--;
    while (to + 1 < run.line.length && run.line[to + 1].color === color) to++;
    const count = to - from + 1;
    if (count < MATCH) return;

    const popped = run.line.splice(from, count);
    const place = Math.max(chain, ...popped.map((m) => m.link)); // a shot into a closing gap keeps its chain
    const points = count * POINTS * (run.stage + 1) * place;
    run.score += points;
    out.pops.push({ marbles: popped, chain: place, points });

    if (!run.line.length) run.head = 0;               // the rest come in from the entrance
    else if (from === 0) run.head -= count * D;       // the new first marble stays where it is
    const behind = run.line[from] ?? run; // if the end of the line went, the next to come
    behind.link = from > 0 ? place + 1 : 0;
}

/** Once no more are to come, a colour that is not on the track, or on its way there, is no use in hand. */
function replaceUseless(run) {
    if (run.queue || !run.line.length) return;
    const useful = (color) => [...run.line, ...run.shots].some((m) => m.color === color);
    if (!useful(run.loaded)) run.loaded = usefulColor(run);
    if (!useful(run.next)) run.next = usefulColor(run);
}

/** When a gap has closed, the ends that meet may pop as well. */
function closeGaps(run, out) {
    for (let i = 1; i < run.line.length; i++) {
        const m = run.line[i];
        const ahead = run.line[i - 1];
        if (!m.link || ahead.d - m.d > D + 0.5) continue;
        const chain = m.link;
        m.link = 0;
        if (ahead.color === m.color) popAt(run, i, chain, out);
    }
}

function moveShots(run, out) {
    if (!run.shots.length) return;
    const track = trackOf(run);
    run.shots = run.shots.filter((shot) => {
        shot.x += shot.vx * DT;
        shot.y += shot.vy * DT;
        let near = HIT;
        let met = -1;
        run.line.forEach((m, i) => {
            if (m.d < 0) return;
            const p = track.at(m.d);
            const far = Math.hypot(p.x - shot.x, p.y - shot.y);
            if (far < near) { near = far; met = i; }
        });
        if (met < 0) return shot.x > -R && shot.x < W + R && shot.y > -R && shot.y < H + R;

        const at = placeBeside(run, met, shot.x, shot.y);
        const marble = { color: shot.color, d: run.line[met].d + (at === met ? D : 0), link: 0 };
        run.line.splice(at, 0, marble);
        run.head += D; // those ahead move on to make room
        out.landed.push({ marble, x: shot.x, y: shot.y });
        popAt(run, at, 1, out);
        return false;
    });
}

/** One step of the clock. Returns what happened: marbles that landed, pops, and 'cleared' or 'over' at the end. */
function step(run) {
    const out = { landed: [], pops: [], end: null };
    moveLine(run);
    closeGaps(run, out);
    moveShots(run, out);
    replaceUseless(run);
    if (!marblesLeft(run)) out.end = 'cleared';
    else if (run.head >= trackOf(run).length) out.end = 'over';
    return out;
}
