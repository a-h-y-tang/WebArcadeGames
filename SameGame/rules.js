// ---------------------------------------------------------------------------
// Harvest Heaps: the rules. Nothing here touches the page, keeps state or
// changes a board it is given, so the game, the hint and the tests share it.
//
// A board is rows of cells, row 0 at the top. A cell is a crop number (an index
// into KINDS, in game.js) or null.
// ---------------------------------------------------------------------------
'use strict';

const CLEAR_BONUS = 1000;

// `spare` is how many crops may be left for the harvest to count. `mix` is how
// thoroughly the dealer breaks the crops up: see tryDeal().
const STAGES = [
    { name: 'The Garden', ref: 'Genesis 2:9', rows: 5, cols: 5, kinds: 3, mix: 1, spare: 4, seed: 10,
        verse: 'Every tree that is pleasant to the sight, and good for food.' },
    { name: 'Seedtime and Harvest', ref: 'Genesis 8:22', rows: 6, cols: 6, kinds: 3, mix: 3, spare: 4, seed: 16,
        verse: 'While the earth remaineth, seedtime and harvest … shall not cease.' },
    { name: 'Isaac’s Hundredfold', ref: 'Genesis 26:12', rows: 7, cols: 7, kinds: 3, mix: 12, spare: 4, seed: 76,
        verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold.' },
    { name: 'The Cluster of Eshcol', ref: 'Numbers 13:23', rows: 6, cols: 6, kinds: 4, mix: 6, spare: 4, seed: 35,
        verse: 'A branch with one cluster of grapes, and they bare it between two upon a staff.' },
    { name: 'A Good Land', ref: 'Deuteronomy 8:8', rows: 7, cols: 7, kinds: 4, mix: 12, spare: 4, seed: 29,
        verse: 'A land of wheat, and barley, and vines, and fig trees, and pomegranates.' },
    { name: 'The First of All the Fruit', ref: 'Deuteronomy 26:2', rows: 8, cols: 8, kinds: 4, mix: 12, spare: 4, seed: 3,
        verse: 'Thou shalt take of the first of all the fruit of the earth.' },
    { name: 'The Fields of Boaz', ref: 'Ruth 2:23', rows: 9, cols: 9, kinds: 4, mix: 12, spare: 4, seed: 8,
        verse: 'To glean unto the end of barley harvest and of wheat harvest.' },
    { name: 'Loaves for Elisha', ref: '2 Kings 4:42', rows: 10, cols: 10, kinds: 4, mix: 25, spare: 5, seed: 50,
        verse: 'Bread of the firstfruits, twenty loaves of barley, and full ears of corn.' },
    { name: 'Hezekiah’s Heaps', ref: '2 Chronicles 31:6', rows: 8, cols: 8, kinds: 5, mix: 25, spare: 5, seed: 42,
        verse: 'The tithe of holy things … and laid them by heaps.' },
    { name: 'Nehemiah’s Storerooms', ref: 'Nehemiah 10:35', rows: 9, cols: 9, kinds: 5, mix: 25, spare: 6, seed: 42,
        verse: 'The firstfruits of all fruit of all trees, year by year, unto the house of the LORD.' },
    { name: 'Thirty, Sixty, an Hundred', ref: 'Mark 4:8', rows: 10, cols: 10, kinds: 5, mix: 25, spare: 7, seed: 29,
        verse: 'And brought forth, some thirty, and some sixty, and some an hundred.' },
    { name: 'The Tree of Life', ref: 'Revelation 22:2', rows: 10, cols: 10, kinds: 6, mix: 25, spare: 8, seed: 29,
        verse: 'Which bare twelve manner of fruits, and yielded her fruit every month.' },
];

function pointsFor(n) {
    return n * (n - 1);
}

/** 3 for a bare field, 2 for up to half the spare, 1 for up to the spare, else 0. */
function starsFor(left, spare, hinted) {
    if (left > spare) return 0;
    const stars = left === 0 ? 3 : left <= spare / 2 ? 2 : 1;
    return hinted ? Math.min(stars, 2) : stars;
}

function countLeft(b) {
    return b.reduce((n, row) => n + row.reduce((m, v) => m + (v === null ? 0 : 1), 0), 0);
}

/** The cells touching (r, c), through its own kind, as [r, c] pairs. */
function groupAt(b, r, c) {
    const kind = b[r] && b[r][c];
    if (kind === null || kind === undefined) return [];
    const width = b[0].length;
    const seen = new Set([r * width + c]);
    const out = [[r, c]];
    for (let i = 0; i < out.length; i++) {
        const [y, x] = out[i];
        for (const [ny, nx] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) {
            const key = ny * width + nx;
            if (b[ny] && b[ny][nx] === kind && !seen.has(key)) {
                seen.add(key);
                out.push([ny, nx]);
            }
        }
    }
    return out;
}

function hasMoves(b) {
    return b.some((row, r) => row.some((v, c) => v !== null &&
        (row[c + 1] === v || (b[r + 1] !== undefined && b[r + 1][c] === v))));
}

/**
 * The board after picking the heap at (r, c): what is above falls, and empty
 * columns close up to the left. `from[r][c]` says where the crop now at (r, c)
 * was before. Null if there is no heap of two or more there.
 */
function pick(b, r, c) {
    const taken = groupAt(b, r, c);
    if (taken.length < 2) return null;
    const rows = b.length;
    const cols = b[0].length;
    const gone = new Set(taken.map(([y, x]) => y * cols + x));
    const board = b.map(row => row.map(() => null));
    const from = b.map(row => row.map(() => null));
    let to = 0;
    for (let x = 0; x < cols; x++) {
        let y2 = rows - 1;
        for (let y = rows - 1; y >= 0; y--) {
            if (b[y][x] === null || gone.has(y * cols + x)) continue;
            board[y2][to] = b[y][x];
            from[y2][to] = [y, x];
            y2--;
        }
        if (y2 < rows - 1) to++;
    }
    return { board, from, taken };
}

// ---------------------------------------------------------------------------
// Dealing. A random board often cannot be cleared, so a harvest is dealt
// backwards: start with a bare field and keep putting heaps *in*, each placed
// so that picking it gives back exactly the board before. The heaps in reverse
// order are then a way to clear the finished board.
// ---------------------------------------------------------------------------
function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function dealHarvest(stage, seed) {
    const rng = makeRng(seed);
    for (;;) {
        const deal = tryDeal(stage, rng);
        if (deal) return deal;
    }
}

function tryDeal({ rows, cols, kinds, mix }, rng) {
    const int = n => Math.floor(rng() * n);
    let field = []; // columns, each a list of crops from the ground up
    const heaps = []; // { at, before }, `before` being the field without that heap
    let backs = 0;
    while (field.length < cols || field.some(col => col.length < rows)) {
        // Of a few places a heap could go, take the one that breaks up the most
        // others. Without this the board is all ready-made heaps, and any order
        // of picking nearly clears it.
        let next = null;
        for (let tries = 0, found = 0; found < mix && tries < 60 + mix * 8; tries++) {
            const heap = tryHeap(field, rows, cols, kinds, int);
            if (!heap) continue;
            found++;
            heap.lone = loneCrops(heap.field);
            if (!next || heap.lone > next.lone) next = heap;
        }
        if (next) {
            heaps.push({ at: next.at, before: field });
            field = next.field;
        } else {
            // The last gaps cannot be filled: take a few heaps out and go on.
            if (++backs > 60) return null;
            field = heaps.splice(-(2 + int(6)))[0].before;
        }
    }
    const board = Array.from({ length: rows }, (_, r) => field.map(col => col[rows - 1 - r]));
    if (new Set(board.flat()).size < kinds) return null;
    return { board, plan: heaps.reverse().map(({ at: [x, y] }) => [rows - 1 - y, x]) };
}

/** How many crops have none of their own kind beside them. */
function loneCrops(field) {
    let n = 0;
    field.forEach((col, x) => col.forEach((v, y) => {
        if (col[y - 1] !== v && col[y + 1] !== v &&
            !(field[x - 1] && field[x - 1][y] === v) && !(field[x + 1] && field[x + 1][y] === v)) n++;
    }));
    return n;
}

/** Puts one random heap into the field, or gives null if this try does not fit. */
function tryHeap(field, rows, cols, kinds, int) {
    const f = field.map(col => col.slice());
    // Sometimes the heap brings a column of its own, which will close up again.
    let x0;
    if (f.length < cols && (f.length === 0 || int(4) === 0)) {
        x0 = int(f.length + 1);
        f.splice(x0, 0, []);
    } else {
        x0 = int(f.length);
    }
    const wide = 1 + int(Math.min(3, f.length - x0));
    const kind = int(kinds);
    const cells = [];
    let below = null; // the span used in the column to the left
    for (let x = x0; x < x0 + wide; x++) {
        const room = rows - f[x].length;
        if (!room) return null;
        const tall = 1 + int(Math.min(wide === 1 ? 4 : 2, room));
        const y = int(f[x].length + 1);
        if (below && (y >= below[1] || y + tall <= below[0])) return null; // not touching
        f[x].splice(y, 0, ...Array(tall).fill(kind));
        for (let i = 0; i < tall; i++) cells.push([x, y + i]);
        below = [y, y + tall];
    }
    if (cells.length < 2 || cells.length > 5) return null;
    // It must not run into more of the same kind, or picking it would take that too.
    const mine = new Set(cells.map(([x, y]) => x * rows + y));
    for (const [x, y] of cells) {
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
            if (f[nx] && f[nx][ny] === kind && !mine.has(nx * rows + ny)) return null;
        }
    }
    return { field: f, at: cells[0] };
}

// ---------------------------------------------------------------------------
// Finding a way to gather everything, for the hint. A beam search: at each step
// keep only the boards that look easiest to finish. It can miss a way that is
// there, so "none found" is not proof that there is none.
// ---------------------------------------------------------------------------
const BEAMS = [6, 40];

function boardKey(b) {
    return b.map(row => row.map(v => (v === null ? '.' : v)).join('')).join('/');
}

/** Cells to pick, in order, that leave nothing; or null if no way was found. */
function findRoute(start) {
    // This looks at thousands of boards, so it keeps each one as a string:
    // columns side by side, from the ground up, with spaces for gaps.
    const rows = start.length;
    const cols = start[0].length;
    let first = '';
    for (let x = 0; x < cols; x++) {
        for (let y = rows - 1; y >= 0; y--) first += start[y][x] === null ? ' ' : start[y][x];
    }

    const mark = new Int16Array(rows * cols);
    const list = new Int16Array(rows * cols);
    /** The heaps on a board, and how far it looks from done (lower is better). */
    function survey(b) {
        mark.fill(-1);
        const heaps = [];
        const counts = {};
        let cost = 0;
        for (let i = 0; i < b.length; i++) {
            const v = b[i];
            if (v === ' ' || mark[i] >= 0) continue;
            let n = 1;
            list[0] = i;
            mark[i] = i;
            const reach = j => { if (mark[j] < 0 && b[j] === v) { mark[j] = i; list[n++] = j; } };
            for (let k = 0; k < n; k++) {
                const j = list[k];
                if (j % rows) reach(j - 1);
                if (j % rows < rows - 1) reach(j + 1);
                if (j >= rows) reach(j - rows);
                if (j + rows < b.length) reach(j + rows);
            }
            counts[v] = (counts[v] || 0) + n;
            cost += n === 1 ? 2 : 1; // lone crops are worse than another heap
            if (n > 1) heaps.push(Array.from(list.subarray(0, n)));
        }
        // The last crop of a kind can never be picked.
        if (Object.values(counts).includes(1)) cost = Infinity;
        return { heaps, cost };
    }

    function take(b, heap) {
        const cells = b.split('');
        for (const i of heap) cells[i] = '';
        let out = '';
        for (let i = 0; i < cells.length; i += rows) {
            const col = cells.slice(i, i + rows).join('');
            if (col.trim()) out += col.padEnd(rows);
        }
        return out.padEnd(b.length);
    }

    for (const width of BEAMS) {
        let beam = [{ b: first, way: null, ...survey(first) }];
        if (beam[0].cost === Infinity) return null;
        while (beam.length) {
            const seen = new Set();
            const next = [];
            for (const node of beam) {
                for (const heap of node.heaps) {
                    const b = take(node.b, heap);
                    if (seen.has(b)) continue;
                    seen.add(b);
                    const found = survey(b);
                    if (found.cost === Infinity) continue;
                    const way = { at: heap[0], prev: node.way };
                    if (found.cost === 0) {
                        const out = [];
                        for (let w = way; w; w = w.prev) out.push([rows - 1 - w.at % rows, Math.floor(w.at / rows)]);
                        return out.reverse();
                    }
                    next.push({ b, way, ...found });
                }
            }
            beam = next.sort((p, q) => p.cost - q.cost).slice(0, width);
        }
    }
    return null;
}
