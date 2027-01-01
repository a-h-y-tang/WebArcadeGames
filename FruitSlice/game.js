// Fruit Slice: the rules. Nothing here touches the page, and all chance comes from run.rng.

const W = 600;
const H = 600;
const GRAVITY = 900;
const DT = 1 / 120;
const MAX_LIVES = 3;

const STONE_R = 26;
const STONE_REACH = 0.8;      // of a stone's size: brushing its edge is forgiven
const FRUIT_REACH = 4;        // past a fruit's edge, and it is still cut

const COMBO_GAP = 0.5;        // the longest time between two fruit of one combo, in seconds
const COMBO_POINTS = 2;       // on top of the one point that every fruit is worth
const CLEAR_POINTS = 10;
const LIFE_POINTS = 5;

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const isLast = (orchard) => orchard === ORCHARDS.length - 1;

function newRun(orchard, score = 0, lives = MAX_LIVES, rng = Math.random) {
    return {
        orchard, score, lives, rng,
        base: score,          // what it was when the orchard began
        cut: 0,               // fruit in the basket
        things: [],           // in the air: { kind, x, y, vx, vy, r, angle, spin }
        due: [],              // about to be thrown up: the same, with `after` in seconds
        nextWave: 0.6,
        time: 0,
        combo: { count: 0, last: -Infinity },
    };
}

// ---------------------------------------------------------------------------
// Waves
// ---------------------------------------------------------------------------

const between = (rng, [low, high]) => low + rng() * (high - low);
const countBetween = (rng, [low, high]) => low + Math.floor(rng() * (high - low + 1));
const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];

const EDGE = 60;              // everything goes up, and comes down, at least this far inside

/** Thrown from `x` at `speed`, so as to come down `reach` units along, whatever the wind. */
function throwUp(orchard, rng, { kind, x, reach, speed, after = 0 }) {
    const r = kind === 'stone' ? STONE_R : FRUITS[kind].r;
    const air = (2 * speed) / GRAVITY;
    const land = clamp(x + reach, EDGE, W - EDGE);
    return {
        kind, x, r, after,
        y: H + r,
        vx: (land - x) / air - (orchard.wind * air) / 2,
        vy: -speed,
        angle: rng() * Math.PI * 2,
        spin: between(rng, [-3, 3]),
    };
}

/** So many places across the board, in any order, too far apart for two things to overlap. */
function lanes(rng, count) {
    const width = (W - 2 * EDGE) / count;
    const play = Math.max(0, (width - 76) / 2);
    const list = Array.from({ length: count }, (_, i) => EDGE + width * (i + 0.5) + between(rng, [-play, play]));
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

const towardsMiddle = (rng, x) => Math.sign(W / 2 - x) * between(rng, [20, 170]);

/** Each takes the kinds of the fruit and the number of stones, and says how they are thrown. */
const WAVES = {
    /** Each from its own place, at its own speed. */
    scatter(rng, speed, fruit, stones) {
        const places = lanes(rng, fruit.length + stones);
        return [...fruit, ...Array(stones).fill('stone')].map((kind, i) => (
            { kind, x: places[i], reach: towardsMiddle(rng, places[i]), speed: speed(), after: rng() * 0.3 }));
    },
    /** Straight up side by side: one level stroke takes them all, unless there is a stone. */
    row(rng, speed, fruit, stones) {
        const places = lanes(rng, fruit.length + stones);
        const same = speed();
        return [...fruit, ...Array(stones).fill('stone')].map((kind, i) => ({ kind, x: places[i], reach: 0, speed: same }));
    },
    /** One after another along the same path, with any stones from the other side. */
    stream(rng, speed, fruit, stones) {
        const side = rng() < 0.5 ? -1 : 1;
        const x = W / 2 + side * between(rng, [90, 200]);
        const reach = towardsMiddle(rng, x);
        const same = speed();
        return [
            ...fruit.map((kind, i) => ({ kind, x, reach, speed: same, after: i * 0.2 })),
            ...Array.from({ length: stones }, (_, i) => ({ kind: 'stone', x: W / 2 - side * (60 + i * 120), reach: 0, speed: speed(), after: i * 0.3 })),
        ];
    },
    /** From both sides, crossing in the middle, with any stones up the middle. */
    cross(rng, speed, fruit, stones) {
        const same = speed();
        return [
            ...fruit.map((kind, i) => {
                const side = i % 2 ? 1 : -1;
                const x = W / 2 + side * (230 - Math.floor(i / 2) * 70);
                return { kind, x, reach: -side * between(rng, [240, 330]), speed: same };
            }),
            ...Array.from({ length: stones }, (_, i) => ({ kind: 'stone', x: W / 2 + (i ? 45 : -45), reach: 0, speed: speed(), after: 0.15 + i * 0.3 })),
        ];
    },
};

function makeWave(orchard, rng) {
    const fruit = Array.from({ length: countBetween(rng, orchard.size) }, () => pickOne(rng, orchard.fruits));
    const [first, second] = orchard.stones;
    const stones = rng() < first ? (rng() < second ? 2 : 1) : 0;
    const wave = WAVES[pickOne(rng, orchard.waves)];
    return wave(rng, () => between(rng, orchard.rise), fruit, stones).map((t) => throwUp(orchard, rng, t));
}

// ---------------------------------------------------------------------------
// Time and the blade
// ---------------------------------------------------------------------------

/** Moves everything on by DT. Returns what was dropped, and `end: 'over'` if that was the last life. */
function step(run) {
    const orchard = ORCHARDS[run.orchard];
    run.time += DT;

    run.nextWave -= DT;
    if (run.nextWave <= 0) {
        run.due.push(...makeWave(orchard, run.rng));
        run.nextWave = orchard.every;
    }
    for (const t of run.due) t.after -= DT;
    run.things.push(...run.due.filter((t) => t.after <= 0));
    run.due = run.due.filter((t) => t.after > 0);

    for (const t of run.things) {
        t.x += t.vx * DT + (orchard.wind * DT * DT) / 2;
        t.y += t.vy * DT + (GRAVITY * DT * DT) / 2;
        t.vx += orchard.wind * DT;
        t.vy += GRAVITY * DT;
        t.angle += t.spin * DT;
    }

    const gone = (t) => t.vy > 0 && t.y - t.r > H;
    const dropped = run.things.filter((t) => gone(t) && t.kind !== 'stone').slice(0, run.lives);
    run.things = run.things.filter((t) => !gone(t));
    run.lives -= dropped.length;
    return { dropped, end: run.lives > 0 ? null : 'over' };
}

/** How far a point is from a line between two others. */
function gapTo(x1, y1, x2, y2, px, py) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

/** How far along the line, from 0 to 1, it first comes within `reach` of a point; null if it never does. */
function meets(x1, y1, x2, y2, px, py, reach) {
    const long = Math.hypot(x2 - x1, y2 - y1);
    if (!long || gapTo(x1, y1, x2, y2, px, py) > reach) return null;
    const along = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / long;
    const aside = ((px - x1) * (y2 - y1) - (py - y1) * (x2 - x1)) / long;
    return Math.max(0, along - Math.sqrt(Math.max(0, reach * reach - aside * aside))) / long;
}

/**
 * One movement of the blade. Things are met in the order the blade comes to them, and a
 * stone or a full basket ends it there. Returns the fruit cut, each with its points and
 * its place in the combo; the stone struck, if any; whether a life came back; and how
 * the orchard ended, if it did.
 */
function slice(run, x1, y1, x2, y2) {
    const out = { cut: [], stone: null, healed: false, end: null };
    const met = [];
    for (const t of run.things) {
        if (t.y - t.r >= H) continue; // still below the board, out of sight
        const reach = t.kind === 'stone' ? t.r * STONE_REACH : t.r + FRUIT_REACH;
        const at = meets(x1, y1, x2, y2, t.x, t.y, reach);
        if (at !== null) met.push({ t, at });
    }
    met.sort((a, b) => a.at - b.at);

    for (const { t } of met) {
        if (t.kind === 'stone') {
            out.stone = t;
            out.end = 'over';
            return out;
        }
        const { combo } = run;
        combo.count = run.time - combo.last <= COMBO_GAP ? combo.count + 1 : 1;
        combo.last = run.time;
        const points = combo.count > 1 ? 1 + COMBO_POINTS : 1;
        run.score += points;
        run.cut += 1;
        run.things.splice(run.things.indexOf(t), 1);
        out.cut.push({ ...t, points, combo: combo.count });
        if (run.cut >= ORCHARDS[run.orchard].goal) {
            run.score += CLEAR_POINTS + run.lives * LIFE_POINTS;
            out.healed = run.lives < MAX_LIVES;
            if (out.healed) run.lives += 1;
            out.end = 'cleared';
            return out;
        }
    }
    return out;
}

/** The blade is lifted: the next fruit begins a new combo. */
function endStroke(run) {
    run.combo = { count: 0, last: -Infinity };
}
