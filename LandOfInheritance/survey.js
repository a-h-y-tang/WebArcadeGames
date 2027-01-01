// Land of Inheritance: making a land, and reasoning about one.
//
// A field is { r, c, w, h }: its top left square, and how many squares it goes across
// and down. A stone is { r, c, n }: its square, and the size of the field it stands in.
// Nothing here touches the game in play.

const MIN_FIELD = 2; // a field of one square would give itself away

const areaOf = (field) => field.w * field.h;
const holds = (field, r, c) => r >= field.r && r < field.r + field.h && c >= field.c && c < field.c + field.w;
const overlaps = (a, b) => a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h;
const isSame = (a, b) => a.r === b.r && a.c === b.c && a.w === b.w && a.h === b.h;

/** The field between two corners, given in either order. */
function between(a, b) {
    return {
        r: Math.min(a.r, b.r),
        c: Math.min(a.c, b.c),
        w: Math.abs(a.c - b.c) + 1,
        h: Math.abs(a.r - b.r) + 1,
    };
}

// ---------------------------------------------------------------------------
// Reasoning
// ---------------------------------------------------------------------------

/** Every field of the right size that holds this stone and no other. */
function fieldsFor(stone, stones, size) {
    const found = [];
    for (let h = 1; h <= stone.n; h++) {
        const w = stone.n / h;
        if (!Number.isInteger(w)) continue;
        for (let r = Math.max(0, stone.r - h + 1); r <= Math.min(stone.r, size - h); r++) {
            for (let c = Math.max(0, stone.c - w + 1); c <= Math.min(stone.c, size - w); c++) {
                const field = { r, c, w, h };
                if (stones.every((s) => s === stone || !holds(field, s.r, s.c))) found.push(field);
            }
        }
    }
    return found;
}

/** What each stone may still have once one of them has its field: nothing more for that one. */
const afterTaking = (choices, { stone, field }) => choices
    .map((list, i) => (i === stone ? [] : list.filter((f) => !overlaps(f, field))));

/**
 * One field that must be so, from what each stone may still have:
 * { stone, field }, or { stone, field, r, c } if the reason is that nothing else can
 * reach that square. Null if neither rule finds one.
 */
function findField(choices, size) {
    const only = choices.findIndex((list) => list.length === 1);
    if (only >= 0) return { stone: only, field: choices[only][0] };

    const reached = new Array(size * size).fill(null); // the one field that can, or false if more can
    choices.forEach((list, stone) => list.forEach((field) => {
        for (let r = field.r; r < field.r + field.h; r++) {
            for (let c = field.c; c < field.c + field.w; c++) {
                reached[r * size + c] = reached[r * size + c] === null ? { stone, field, r, c } : false;
            }
        }
    }));
    return reached.find(Boolean) || null;
}

/** The field of every stone, in order, or null if reasoning alone does not get there. */
function solveLand(stones, size) {
    const answer = [];
    let choices = stones.map((stone) => fieldsFor(stone, stones, size));
    for (let left = stones.length; left > 0; left--) {
        const found = findField(choices, size);
        if (!found) return null;
        answer[found.stone] = found.field;
        choices = afterTaking(choices, found);
    }
    return answer;
}

// ---------------------------------------------------------------------------
// Making a land
// ---------------------------------------------------------------------------

/** Random numbers from 0 to 1 that are the same every time for the same seed (mulberry32). */
function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Cuts a piece of ground in two, and those again, until each is a fair size for a field. */
function cutUp(piece, most, random) {
    const cuts = [];
    for (let w = 1; w < piece.w; w++) {
        cuts.push([{ ...piece, w }, { ...piece, c: piece.c + w, w: piece.w - w }]);
    }
    for (let h = 1; h < piece.h; h++) {
        cuts.push([{ ...piece, h }, { ...piece, r: piece.r + h, h: piece.h - h }]);
    }
    const sound = cuts.filter((halves) => halves.every((half) => areaOf(half) >= MIN_FIELD));

    // Small fields solve themselves, so a roomy piece is likely to be left as it is.
    const area = areaOf(piece);
    const stop = area >= most * 0.6 ? 0.75 : 0.06;
    if (!sound.length || (area <= most && random() < stop)) return [piece];

    const roomy = sound.filter((halves) => halves.every((half) => areaOf(half) >= 3));
    const pool = roomy.length && random() < 0.85 ? roomy : sound;
    return pool[Math.floor(random() * pool.length)].flatMap((half) => cutUp(half, most, random));
}

/** Sets a stone on some square of each field. */
function placeStones(fields, random) {
    return fields.map((field) => {
        const n = areaOf(field);
        const k = Math.floor(random() * n);
        return { r: field.r + Math.floor(k / field.w), c: field.c + (k % field.w), n };
    });
}

/**
 * A land that can be worked out without a guess: { stones, answer }, where answer[i] is
 * the field of stones[i]. The same seed always makes the same land, and saves rely on it.
 */
function makeLand(size, most, seed) {
    const random = randomFrom(seed);
    const dullness = (fields) => fields.length * 10 + fields.filter((f) => areaOf(f) === MIN_FIELD).length * 7;
    for (;;) {
        // Of many ways to cut the ground, those with the fewest and largest fields come
        // first. Where the stones stand decides what can be worked out, so try a few.
        const ways = Array.from({ length: 64 }, () => cutUp({ r: 0, c: 0, w: size, h: size }, most, random))
            .sort((a, b) => dullness(a) - dullness(b))
            .slice(0, 16);
        for (const fields of ways) {
            fields.sort((a, b) => a.r - b.r || a.c - b.c);
            for (let tries = 0; tries < 6; tries++) {
                const stones = placeStones(fields, random);
                const answer = solveLand(stones, size);
                if (answer) return { stones, answer };
            }
        }
    }
}
