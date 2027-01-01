// Jonathan's Arrows: the target, the twelve fields and the arithmetic of the
// game. Nothing here touches the page or keeps any state.

const CX = 250;                  // the middle of the target, on a 500 x 500 canvas
const CY = 250;
const R = 190;                   // outer edge of the double ring

// Ring radii as fractions of R, in the proportions of a tournament board (170 mm)
const BULL_R = 6.35 / 170;
const OUTER_BULL_R = 15.9 / 170;
const TRIPLE_IN = 99 / 170;
const TRIPLE_OUT = 107 / 170;
const DOUBLE_IN = 162 / 170;

// Sector numbers clockwise from the top
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

const TURN = 3;                  // "I will shoot three arrows"
const QUIVERS = 3;               // quivers carried on a run
const FIELD_POINTS = 100;
const ARROW_POINTS = 10;

const CLASSIC = { start: 501, arrows: Infinity, speed: 360, size: 1, wind: 0, stones: [] };

/*
 * start   the count to bring to nothing      size    how large the target looks
 * arrows  arrows in one quiver               wind    furthest it carries an arrow, in pixels
 * speed   of the aiming line, pixels/second  stones  numbers covered by rock; never 1,
 *                                                  or a count of 3 could not be finished
 */
const FIELDS = [
    { name: 'The Pass of Michmash', start: 61, arrows: 12, speed: 170, size: 1, wind: 0, stones: [],
        ref: '1 Samuel 14:6', verse: 'There is no restraint to the LORD to save by many or by few.' },
    { name: 'Honey in the Wood', start: 81, arrows: 12, speed: 190, size: 1, wind: 0, stones: [],
        ref: '1 Samuel 14:27', verse: 'And his eyes were enlightened.' },
    { name: 'The Covenant', start: 101, arrows: 12, speed: 200, size: 1, wind: 10, stones: [],
        ref: '1 Samuel 18:3', verse: 'Then Jonathan and David made a covenant, because he loved him as his own soul.' },
    { name: 'A Good Word', start: 121, arrows: 12, speed: 210, size: 1, wind: 14, stones: [],
        ref: '1 Samuel 19:4', verse: 'And Jonathan spake good of David unto Saul his father.' },
    { name: 'The New Moon', start: 141, arrows: 12, speed: 220, size: 0.85, wind: 0, stones: [],
        ref: '1 Samuel 20:4', verse: 'Whatsoever thy soul desireth, I will even do it for thee.' },
    { name: 'The Stone Ezel', start: 121, arrows: 12, speed: 240, size: 1, wind: 0, stones: [20, 5, 12],
        ref: '1 Samuel 20:20', verse: 'And I will shoot three arrows on the side thereof, as though I shot at a mark.' },
    { name: 'The Arrow Beyond', start: 161, arrows: 18, speed: 240, size: 0.8, wind: 10, stones: [],
        ref: '1 Samuel 20:37', verse: 'Is not the arrow beyond thee?' },
    { name: 'The Cave of Adullam', start: 181, arrows: 15, speed: 260, size: 1, wind: 0, stones: [19, 7, 16, 8],
        ref: 'Psalm 57:1', verse: 'In the shadow of thy wings will I make my refuge.' },
    { name: 'The Wood of Ziph', start: 201, arrows: 18, speed: 270, size: 1, wind: 18, stones: [20, 5],
        ref: '1 Samuel 23:16', verse: 'And Jonathan Saul’s son arose, and went to David into the wood, and strengthened his hand in God.' },
    { name: 'The Rocks of En-gedi', start: 241, arrows: 24, speed: 290, size: 0.9, wind: 0, stones: [20, 18, 19, 17],
        ref: 'Psalm 18:2', verse: 'The LORD is my rock, and my fortress, and my deliverer.' },
    { name: 'The Song of the Bow', start: 301, arrows: 27, speed: 300, size: 0.85, wind: 14, stones: [],
        ref: '2 Samuel 1:23', verse: 'They were swifter than eagles, they were stronger than lions.' },
    { name: 'The King’s Table', start: 501, arrows: 42, speed: 320, size: 0.9, wind: 14, stones: [20, 3],
        ref: '2 Samuel 9:7', verse: 'Fear not: for I will surely shew thee kindness for Jonathan thy father’s sake.' },
];

// --- Where an arrow lands ----------------------------------------------------

/** What a point of the full-sized target is worth. */
function scoreDart(x, y, stones = []) {
    const dx = x - CX;
    const dy = y - CY;
    const r = Math.hypot(dx, dy) / R;

    if (r > 1) return { value: 0, mult: 0, label: 'Miss' };
    if (r <= BULL_R) return { value: 50, mult: 2, label: 'Bull' };
    if (r <= OUTER_BULL_R) return { value: 25, mult: 1, label: '25' };

    const degrees = (Math.atan2(dx, -dy) * 180 / Math.PI + 360 + 9) % 360;
    const number = ORDER[Math.floor(degrees / 18)];
    if (stones.includes(number)) return { value: 0, mult: 0, label: 'Stone' };
    if (r >= TRIPLE_IN && r <= TRIPLE_OUT) return { value: number * 3, mult: 3, label: `T${number}` };
    if (r >= DOUBLE_IN) return { value: number * 2, mult: 2, label: `D${number}` };
    return { value: number, mult: 1, label: `${number}` };
}

/** The same drift for the same turn of the same field, so a field can be learnt. */
function windFor(field, turn) {
    if (!field.wind) return { x: 0, y: 0 };
    const roll = (salt) => {
        const n = Math.sin(field.start * 12.9898 + turn * 78.233 + salt * 37.719) * 43758.5453;
        return n - Math.floor(n);
    };
    const angle = Math.floor(roll(1) * 8) * Math.PI / 4;
    const strength = field.wind * (0.5 + 0.5 * roll(2));
    return { x: Math.round(Math.cos(angle) * strength), y: Math.round(Math.sin(angle) * strength) };
}

/** Where on the full-sized target an arrow lands when shot at a canvas point. */
function landing(aimX, aimY, size, wind) {
    return { x: CX + (aimX + wind.x - CX) / size, y: CY + (aimY + wind.y - CY) / size };
}

/** What an arrow does to the count: 'on', 'out' (finished) or 'bust'. */
function outcome(remaining, shot) {
    const left = remaining - shot.value;
    if (left === 0 && shot.mult === 2) return 'out';
    return left < 2 ? 'bust' : 'on';
}

// --- What to aim at -----------------------------------------------------------

// Easiest first: where two beds do equally well, the advice is the larger one.
const EASE = [
    ...ORDER.map((n) => ({ label: `${n}`, value: n, mult: 1, number: n })),
    { label: '25', value: 25, mult: 1 },
    ...ORDER.map((n) => ({ label: `D${n}`, value: 2 * n, mult: 2, number: n })),
    ...ORDER.map((n) => ({ label: `T${n}`, value: 3 * n, mult: 3, number: n })),
    { label: 'Bull', value: 50, mult: 2 },
];

const adviceCache = new Map();

/** advice[n] = { bed, arrows }: what to aim at with n to go, on a shortest way out. */
function adviceFor(stones) {
    const key = stones.join();
    if (adviceCache.has(key)) return adviceCache.get(key);
    const beds = EASE.filter((bed) => !stones.includes(bed.number));
    const advice = [];
    for (let left = 2; left <= CLASSIC.start; left++) {
        let best = null;
        for (const bed of beds) {
            const result = outcome(left, bed);
            if (result === 'bust') continue;
            const next = result === 'out' ? { arrows: 0 } : advice[left - bed.value];
            if (next && (!best || next.arrows + 1 < best.arrows)) best = { bed, arrows: next.arrows + 1 };
        }
        advice[left] = best;
    }
    adviceCache.set(key, advice);
    return advice;
}

/** The middle of a bed, on the full-sized target. */
function bedCentre(bed) {
    if (bed.label === 'Bull') return { x: CX, y: CY };
    if (bed.label === '25') return { x: CX, y: CY - R * (BULL_R + OUTER_BULL_R) / 2 };
    const rings = { 1: TRIPLE_OUT + DOUBLE_IN, 2: DOUBLE_IN + 1, 3: TRIPLE_IN + TRIPLE_OUT };
    const r = R * rings[bed.mult] / 2;
    const angle = ORDER.indexOf(bed.number) * Math.PI / 10;
    return { x: CX + r * Math.sin(angle), y: CY - r * Math.cos(angle) };
}

const fieldPoints = (arrowsLeft) => FIELD_POINTS + ARROW_POINTS * arrowsLeft;
