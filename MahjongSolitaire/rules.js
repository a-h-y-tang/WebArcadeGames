// Mahjong Solitaire: the rules. Nothing here knows about the page or keeps any state.
//
// A board is a list of tiles, each { layer, r, c, over, left, right }, where the last three
// are the numbers of the tiles beside it, or -1. A position is an array with true for each
// tile that has been taken away.

// Things God made, each with its name for screen readers and the status line, and its plural
// where that is not just an s.
// They are chosen to look unlike each other when they are small.
const FACES = [
    ['☀️', 'sun'], ['🌙', 'moon'], ['⭐', 'star'], ['🌈', 'rainbow'], ['🌊', 'wave'], ['🔥', 'fire'],
    ['🌳', 'tree'], ['🌾', 'wheat sheaf', 'wheat sheaves'], ['🌷', 'flower'], ['🍇', 'bunch of grapes', 'bunches of grapes'], ['🍎', 'apple'], ['🍋', 'lemon'],
    ['🐟', 'fish', 'fish'], ['🐋', 'whale'], ['🐢', 'tortoise'], ['🦀', 'crab'], ['🦋', 'butterfly', 'butterflies'], ['🐝', 'bee'],
    ['🐑', 'sheep', 'sheep'], ['🦁', 'lion'], ['🐘', 'elephant'], ['🐫', 'camel'], ['🕊️', 'dove'], ['🦉', 'owl'],
];

/** Builds a board from its plan: a row of digits for each row, each the number of tiles in the stack there. */
function buildBoard(plan) {
    const height = (r, c) => Number((plan[r] || '')[c]) || 0;
    const tiles = [];
    const numbers = new Map();
    for (let layer = 0; layer < 9; layer++) {
        plan.forEach((row, r) => [...row].forEach((_, c) => {
            if (height(r, c) <= layer) return;
            numbers.set(`${layer},${r},${c}`, tiles.length);
            tiles.push({ layer, r, c });
        }));
    }
    const at = (layer, r, c) => numbers.get(`${layer},${r},${c}`) ?? -1;
    for (const t of tiles) {
        t.over = at(t.layer + 1, t.r, t.c);
        t.left = at(t.layer, t.r, t.c - 1);
        t.right = at(t.layer, t.r, t.c + 1);
    }
    return tiles;
}

const isThere = (gone, i) => i >= 0 && !gone[i];
const isCovered = (tiles, gone, i) => isThere(gone, tiles[i].over);

/** A tile is free when nothing lies on it and its left or right side is open. */
const isFree = (tiles, gone, i) => !gone[i] && !isCovered(tiles, gone, i)
    && !(isThere(gone, tiles[i].left) && isThere(gone, tiles[i].right));

const freeTiles = (tiles, gone) => tiles.map((_, i) => i).filter((i) => isFree(tiles, gone, i));

/** Every pair that can be taken now. */
function findPairs(tiles, faces, gone) {
    const free = freeTiles(tiles, gone);
    return free.flatMap((a, k) => free.slice(k + 1).filter((b) => faces[a] === faces[b]).map((b) => [a, b]));
}

/** The position once a pair is taken, or null if the rules forbid it. */
function takePair(tiles, faces, gone, [a, b]) {
    if (a === b || !tiles[a] || !tiles[b] || faces[a] !== faces[b]) return null;
    if (!isFree(tiles, gone, a) || !isFree(tiles, gone, b)) return null;
    const next = gone.slice();
    next[a] = next[b] = true;
    return next;
}

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------

/** A repeatable stream of numbers from 0 to 1 (mulberry32). */
function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), a | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const MAX_DEAL = 999999;
const randomDeal = () => 1 + Math.floor(Math.random() * MAX_DEAL);

/** Takes two free tiles at a time until none is left. Returns the pairs, or null if it cannot go on. */
function peel(tiles, random) {
    const gone = tiles.map(() => false);
    const pairs = [];
    while (pairs.length * 2 < tiles.length) {
        const free = freeTiles(tiles, gone);
        if (free.length < 2) return null;
        const pair = [0, 1].map(() => free.splice(Math.floor(random() * free.length), 1)[0]);
        pairs.push(pair);
        for (const i of pair) gone[i] = true;
    }
    return pairs;
}

/**
 * Deals faces to a board. The same number always gives the same deal. The faces are laid on
 * pairs in an order they can be taken away in, so `way` always clears the board. Two pairs in
 * a row get the same face, which makes four of each.
 */
function dealFaces(tiles, number) {
    const random = randomFrom(number);
    let way = null;
    while (!way) way = peel(tiles, random);
    const order = FACES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    const faces = [];
    way.forEach((pair, k) => { for (const i of pair) faces[i] = order[k >> 1]; });
    return { faces, way };
}

// ---------------------------------------------------------------------------
// Looking for a way to clear the board
// ---------------------------------------------------------------------------

/**
 * Looks for a way to clear the board from a position. Returns { way, sure }: a list of pairs,
 * or null. When way is null, sure says whether every line was tried, or the search gave up
 * after `limit` positions.
 */
function findWay(tiles, faces, start, limit = 8000) {
    const gone = start.slice();
    const way = [];
    const seen = new Set();
    let sure = true;

    const take = (pair) => { way.push(pair); for (const i of pair) gone[i] = true; };
    const back = (length) => { while (way.length > length) for (const i of way.pop()) gone[i] = false; };
    const key = () => {
        let text = '';
        for (let i = 0; i < gone.length; i += 15) {
            let bits = 0;
            for (let k = i; k < i + 15 && k < gone.length; k++) bits = bits * 2 + (gone[k] ? 1 : 0);
            text += String.fromCharCode(bits);
        }
        return text;
    };

    function search() {
        const from = way.length;
        let free;
        let left;
        // When every tile left of a face is free, taking them can only help.
        for (let again = true; again;) {
            again = false;
            free = FACES.map(() => []);
            left = FACES.map(() => 0);
            for (let i = 0; i < tiles.length; i++) {
                if (gone[i]) continue;
                left[faces[i]]++;
                if (isFree(tiles, gone, i)) free[faces[i]].push(i);
            }
            free.forEach((list, face) => {
                if (!list.length || list.length !== left[face] || list.length % 2) return;
                for (let k = 0; k < list.length; k += 2) take([list[k], list[k + 1]]);
                again = true;
            });
        }
        if (way.length * 2 === tiles.length - taken) return true;
        const now = key();
        if (!seen.has(now)) {
            if (seen.size >= limit) sure = false;
            else {
                seen.add(now);
                const opens = (i) => [tiles[i].left, tiles[i].right].filter((n) => isThere(gone, n)).length + (tiles[i].layer ? 1 : 0);
                const pairs = free.flatMap((list) => list.flatMap((a, k) => list.slice(k + 1).map((b) => [a, b])))
                    .sort((x, y) => opens(y[0]) + opens(y[1]) - opens(x[0]) - opens(x[1]));
                for (const pair of pairs) {
                    const before = way.length;
                    take(pair);
                    if (search()) return true;
                    back(before);
                    if (!sure) break;
                }
            }
        }
        back(from);
        return false;
    }

    const taken = start.filter(Boolean).length;
    return search() ? { way, sure: true } : { way: null, sure };
}
