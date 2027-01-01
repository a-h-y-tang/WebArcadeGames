// Untangle: the geometry, how a net is made, and the search for a hint. Nothing here touches
// the page. Dots are { x, y } in whole units, so every test of a crossing is exact. A line
// is a pair of dot numbers, the lower first.

const SIZE = 600;  // the board is a square this wide
const EDGE = 14;   // the nearest a dot may come to its side
const INSET = 60;  // the nearest one is laid to it

// ---------------------------------------------------------------------------
// Crossings
// ---------------------------------------------------------------------------

/** Which side of the line from a to b the point c is on: above, below or equal to nought. */
const side = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Whether c, known to be in line with a and b, is between them. */
const isBetween = (a, b, c) => c.x >= Math.min(a.x, b.x) && c.x <= Math.max(a.x, b.x)
    && c.y >= Math.min(a.y, b.y) && c.y <= Math.max(a.y, b.y);

/** Whether the line from a to b meets the one from c to d, if only by touching it. */
function segmentsMeet(a, b, c, d) {
    const [s1, s2, s3, s4] = [side(c, d, a), side(c, d, b), side(a, b, c), side(a, b, d)];
    if (s1 * s2 < 0 && s3 * s4 < 0) return true;
    return (!s1 && isBetween(c, d, a)) || (!s2 && isBetween(c, d, b)) || (!s3 && isBetween(a, b, c)) || (!s4 && isBetween(a, b, d));
}

/** Whether two lines cross. Two that share a dot do so only if one lies along the other. */
function isCrossing(dots, [a, b], [c, d]) {
    const shared = a === c || a === d ? a : b === c || b === d ? b : -1;
    if (shared < 0) return segmentsMeet(dots[a], dots[b], dots[c], dots[d]);
    const from = dots[shared];
    const p = dots[a + b - shared];
    const q = dots[c + d - shared];
    return !side(from, p, q) && (p.x - from.x) * (q.x - from.x) + (p.y - from.y) * (q.y - from.y) >= 0;
}

/** How many pairs of lines cross, and for each line how many it is in. */
function countCrossings(dots, lines) {
    const each = lines.map(() => 0);
    let count = 0;
    for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
            if (!isCrossing(dots, lines[i], lines[j])) continue;
            each[i]++;
            each[j]++;
            count++;
        }
    }
    return { count, each };
}

// ---------------------------------------------------------------------------
// Making a net
// ---------------------------------------------------------------------------

/** Random numbers from 0 to 1 that are the same every time for the same seed (mulberry32). */
function makeRng(seed) {
    let a = seed;
    return () => {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Not Math.hypot, whose last digit differs between browsers, and so might a net.
const distance = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const whole = ({ x, y }) => ({ x: Math.round(x), y: Math.round(y) });
const anywhere = (rng) => ({ x: INSET + rng() * (SIZE - 2 * INSET), y: INSET + rng() * (SIZE - 2 * INSET) });

/** How far a point is from the nearest part of the line from a to b. */
function distanceToLine(p, a, b) {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(1, Math.max(0, along));
    return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/** Dots laid at random, no two nearer than `gap`, which is eased if they will not fit. */
function scatter(count, rng, gap) {
    const dots = [];
    for (let space = gap; dots.length < count; space *= 0.995) {
        const dot = whole(anywhere(rng));
        if (dots.every((other) => distance(dot, other) >= space)) dots.push(dot);
    }
    return dots;
}

/**
 * A net of triangles: each new dot goes inside a triangle and is joined to its three
 * corners, so nothing crosses where the dots are first put.
 */
function stackNet(count, rng) {
    const answer = [{ x: SIZE / 2, y: INSET }, { x: INSET, y: SIZE - INSET }, { x: SIZE - INSET, y: SIZE - INSET }];
    const lines = [[0, 1], [1, 2], [0, 2]];
    const faces = [[0, 1, 2]];
    while (answer.length < count) {
        const k = answer.length;
        const [[a, b, c]] = faces.splice(Math.floor(rng() * faces.length), 1);
        const corners = [answer[a], answer[b], answer[c]];
        answer.push({ x: corners.reduce((sum, p) => sum + p.x, 0) / 3, y: corners.reduce((sum, p) => sum + p.y, 0) / 3 });
        lines.push([a, k], [b, k], [c, k]);
        faces.push([a, b, k], [b, c, k], [a, c, k]);
    }
    return { answer, lines };
}

/** An open net: the shortest lines that do not cross, thinned out at random until `count` are left. */
function openNet(dotCount, count, rng) {
    const answer = scatter(dotCount, rng, 400 / Math.sqrt(dotCount));
    const all = answer.flatMap((_, b) => answer.slice(0, b).map((_, a) => [a, b]));
    const length = ([a, b]) => distance(answer[a], answer[b]);
    let lines = [];
    for (const line of all.sort((p, q) => length(p) - length(q))) {
        const isNear = answer.some((dot, i) => !line.includes(i) && distanceToLine(dot, answer[line[0]], answer[line[1]]) < 20);
        if (!isNear && !lines.some((other) => isCrossing(answer, line, other))) lines.push(line);
    }
    const order = lines.map((line) => [rng(), line]).sort(([p], [q]) => p - q).map(([, line]) => line);
    for (const line of order) {
        if (lines.length <= count) break;
        const rest = lines.filter((other) => other !== line);
        if (isJoined(dotCount, rest) && line.every((dot) => rest.filter((other) => other.includes(dot)).length > 1)) lines = rest;
    }
    return { answer, lines };
}

/** Whether every dot can be reached from the first. */
function isJoined(dotCount, lines) {
    const reached = new Set([0]);
    for (const dot of reached) {
        for (const line of lines) if (line.includes(dot)) line.forEach((end) => reached.add(end));
    }
    return reached.size === dotCount;
}

/**
 * How much room a dot and its lines have: the distance to the nearest thing not joined to
 * it, or -1 if one of its lines is in a crossing.
 */
function roomFor(dots, lines, i) {
    const mine = lines.filter((line) => line.includes(i));
    if (mine.some((own) => lines.some((line) => line !== own && isCrossing(dots, own, line)))) return -1;
    let room = Infinity;
    for (const [a, b] of lines) if (a !== i && b !== i) room = Math.min(room, distanceToLine(dots[i], dots[a], dots[b]));
    dots.forEach((dot, k) => {
        if (k === i) return;
        room = Math.min(room, distance(dot, dots[i]));
        for (const line of mine) if (!line.includes(k)) room = Math.min(room, distanceToLine(dot, dots[line[0]], dots[line[1]]));
    });
    return room;
}

const put = (dots, i, spot) => dots.map((dot, k) => (k === i ? spot : dot));

/** Nudges the dots of an answer apart, so that none is crammed against a line. */
function spread(answer, lines, rng) {
    let dots = answer.map(whole);
    const inside = (v) => Math.min(SIZE - INSET, Math.max(INSET, v));
    for (let n = 0; n < 2500; n++) {
        const i = Math.floor(rng() * dots.length);
        const reach = 80 * rng();
        const spot = { x: inside(dots[i].x + (rng() - 0.5) * reach), y: inside(dots[i].y + (rng() - 0.5) * reach) };
        const next = put(dots, i, whole(spot));
        if (roomFor(next, lines, i) > roomFor(dots, lines, i)) dots = next;
    }
    return dots;
}

/** The net of a plan in nets.js: its lines, where the dots start, and one place for them where nothing crosses. */
function buildNet({ dots, lines: count, seed }) {
    const rng = makeRng(seed);
    const { answer, lines } = count ? openNet(dots, count, rng) : stackNet(dots, rng);
    const start = count ? scatter(dots, rng, 60) : Array.from({ length: dots }, () => whole(anywhere(rng)));
    return { lines, start, answer: spread(answer, lines, rng) };
}

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------

/** The answer turned and mirrored every way a square can be. */
function waysRound(answer) {
    const ways = [answer];
    for (let n = 0; n < 3; n++) ways.push(ways.at(-1).map(({ x, y }) => ({ x: SIZE - y, y: x })));
    return ways.flatMap((way) => [way, way.map(({ x, y }) => ({ x: SIZE - x, y }))]);
}

/** One move that leaves nothing crossing, with as much room as can be had, or null. */
function findLastMove(lines, dots) {
    const crossed = lines.filter((line) => lines.some((other) => other !== line && isCrossing(dots, line, other)));
    let best = null;
    let most = 0;
    dots.forEach((_, i) => {
        // The others must be clear of each other already.
        const left = crossed.filter((line) => !line.includes(i));
        if (left.some((line) => left.some((other) => other !== line && isCrossing(dots, line, other)))) return;
        for (let x = INSET; x <= SIZE - INSET; x += 24) {
            for (let y = INSET; y <= SIZE - INSET; y += 24) {
                const room = roomFor(put(dots, i, { x, y }), lines, i);
                if (room > most) [best, most] = [{ dot: i, x, y, isLast: true }, room];
            }
        }
    });
    return most >= 15 ? best : null;
}

/**
 * The next move to make: { dot, x, y, isLast }. If no one move ends it, a dot is sent to its
 * place in the answer, taken whichever way round most dots are in place already. So each
 * hint followed puts one more dot in place, and the net must come clear.
 */
function findHint({ lines, answer }, dots) {
    const last = findLastMove(lines, dots);
    if (last) return last;
    const isPlaced = (way, i) => distance(way[i], dots[i]) === 0;
    const fit = (way) => way.reduce((sum, spot, i) => sum + (isPlaced(way, i) ? 1e6 : -distance(spot, dots[i])), 0);
    const way = waysRound(answer).reduce((best, other) => (fit(other) > fit(best) ? other : best));
    let best = null;
    let fewest = Infinity;
    way.forEach((spot, i) => {
        if (isPlaced(way, i)) return;
        const { count } = countCrossings(put(dots, i, spot), lines);
        if (count < fewest) [best, fewest] = [{ dot: i, ...spot, isLast: false }, count];
    });
    return best;
}
