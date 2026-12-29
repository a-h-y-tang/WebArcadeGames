// Stone upon Stone: the rules, the solver and the points. Nothing here touches
// the page. A building is an array of places, each a stack of stone sizes from
// the bottom up: [[3, 2, 1], [], []].

/** Is there a road from one place to another, of `places` in a row? */
const ROADS = {
    open: () => true,
    next: (from, to) => Math.abs(from - to) === 1,
    round: (from, to, places) => to === (from + 1) % places,
};

function hasRoad(road, places, from, to) {
    const onBoard = (i) => Number.isInteger(i) && i >= 0 && i < places;
    return onBoard(from) && onBoard(to) && from !== to && ROADS[road](from, to, places);
}

const topOf = (stack) => (stack && stack.length ? stack[stack.length - 1] : null);

/** May the top stone of `from` be carried to `to`? */
function isLegal(pegs, from, to, road) {
    if (!hasRoad(road, pegs.length, from, to)) return false;
    const stone = topOf(pegs[from]);
    const under = topOf(pegs[to]);
    return stone !== null && (under === null || stone < under);
}

/** The stacks a course begins with. */
function startPegs({ stones, places, start }) {
    const pegs = Array.from({ length: places }, () => []);
    for (let s = stones; s >= 1; s--) pegs[start ? start[s - 1] : 0].push(s);
    return pegs;
}

/**
 * Knows the fewest moves from every possible building of a course.
 *
 * A building is one number: digit s-1, in base `places`, is the place of stone
 * s. A breadth-first search walks the roads backwards from the finished temple,
 * so one search answers every later question. The largest course has 4^8 =
 * 65,536 buildings.
 */
function createSolver({ stones, places, road }) {
    const UNSEEN = 0xffff;
    const weight = Array.from({ length: stones }, (_, i) => places ** i);
    const dist = new Uint16Array(places ** stones).fill(UNSEEN);
    const queue = new Uint32Array(dist.length);
    const goal = weight.reduce((sum, w) => sum + w * (places - 1), 0);
    let tail = 0;
    dist[goal] = 0;
    queue[tail++] = goal;

    const top = new Array(places);
    for (let head = 0; head < tail; head++) {
        const code = queue[head];
        top.fill(0); // 0: an empty place
        for (let s = stones; s >= 1; s--) top[Math.floor(code / weight[s - 1]) % places] = s;
        for (let to = 0; to < places; to++) {
            const stone = top[to];
            if (!stone) continue;
            for (let from = 0; from < places; from++) {
                // Could this stone have just come along the road from -> to?
                if (!hasRoad(road, places, from, to) || (top[from] && top[from] < stone)) continue;
                const before = code + (from - to) * weight[stone - 1];
                if (dist[before] !== UNSEEN) continue;
                dist[before] = dist[code] + 1;
                queue[tail++] = before;
            }
        }
    }

    const encode = (pegs) => pegs.reduce((sum, stack, i) => stack.reduce((n, s) => n + i * weight[s - 1], sum), 0);
    const distance = (pegs) => dist[encode(pegs)];

    /** A move [from, to] on a shortest way, or null when finished. */
    function next(pegs) {
        const code = encode(pegs);
        for (let from = 0; from < places; from++) {
            for (let to = places - 1; to >= 0; to--) {
                if (!isLegal(pegs, from, to, road)) continue;
                if (dist[code + (to - from) * weight[topOf(pegs[from]) - 1]] === dist[code] - 1) return [from, to];
            }
        }
        return null;
    }

    return { distance, next };
}

const COURSE_POINTS = 1000;
const LEAST_POINTS = 100;
const HINT_COST = 50;
const RESTART_COST = 100;

/** 1000 for the fewest moves, less in proportion for more. */
function coursePoints({ par, moves, hints, restarts }) {
    const earned = Math.round((COURSE_POINTS * par) / moves) - HINT_COST * hints - RESTART_COST * restarts;
    return Math.max(LEAST_POINTS, earned);
}
