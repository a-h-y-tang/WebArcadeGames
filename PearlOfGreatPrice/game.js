// =========================================================================
// Pearl of Great Price
//
// A loop-drawing logic puzzle (the rules of Masyu: run the loop straight
// through the pale pearls and turn it on the dark ones) themed on the parable
// of the merchant seeking goodly pearls, Matthew 13:45-46.
//
// One classic script, like the other puzzle games here, so the pure rules and
// the board state stay reachable from the Playwright suite as plain globals.
// =========================================================================

// ---------------------------------------------------------------- constants
const PAD = 14;             // breathing room between the board and the canvas edge

// keep: the share of pale pearls shown (dark ones are always shown).
// solveTries: how many maps may have their roads counted before settling for
// one, which is what buys the "exactly one road fits" promise on small boards.
const LEVELS = [
    { name: 'Market road', cols: 7, rows: 7, keep: 1, solveTries: 150 },
    { name: 'Trade route', cols: 9, rows: 9, keep: 1, solveTries: 60 },
    { name: 'Merchant’s journey', cols: 11, rows: 11, keep: 0.85, solveTries: 24 },
];

// A map is only worth counting the roads of when most of its loop carries a
// pearl; looser maps almost never have a single answer, and counting is the
// expensive part.
const RICH_ENOUGH = 0.7;

const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
const OPPOSITE = { U: 'D', D: 'U', L: 'R', R: 'L' };
const ALL_DIRS = ['U', 'D', 'L', 'R'];

// Colours: parchment, ink, a gold road, and the pearls themselves.
const COL_BOARD = '#f7eeda';
const COL_GRID = '#e3d2b2';
const COL_DOT = '#cbb68e';
const COL_ROAD = '#c9922c';
const COL_ROAD_EDGE = '#8c6318';
const COL_CURSOR = '#3d6ea8';
const COL_PEARL_LIGHT = '#fffdf7';
const COL_PEARL_DARK = '#2f2a24';
const COL_RING = '#6d5c3f';
const COL_RING_OK = '#2f7d42';
const COL_RING_BAD = '#b23a32';

// ------------------------------------------------------------------- state
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let levelIndex = 0;
let cols = LEVELS[0].cols;
let rows = LEVELS[0].rows;
let cellSize = 0;
let ORIGIN_X = 0;
let ORIGIN_Y = 0;

let puzzle = null;      // { cols, rows, pearls: [{r,c,kind}], loop: [{r,c}], edges: [{r,c,dir}] }
let hEdges = [];        // hEdges[r][c] joins (r,c) to (r,c+1)
let vEdges = [];        // vEdges[r][c] joins (r,c) to (r+1,c)

let cursor = { r: 0, c: 0 };
let keyboardActive = false;     // the cursor box only appears once keys are used
let hintsUsed = 0;
let solved = false;
let drag = null;                // { last: {r,c}, mode: 'draw' | 'erase' }
let seedCounter = 1 + Math.floor(Math.random() * 100000);

// ------------------------------------------------------------- pure helpers
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}

// Small deterministic PRNG (mulberry32), so a seed always builds the same map.
function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function rand() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function inBoard(r, c) {
    return r >= 0 && r < rows && c >= 0 && c < cols;
}

// Which slot of which grid holds the segment leaving (r, c) towards dir?
// Null when that segment would fall outside the board.
function edgeRef(r, c, dir) {
    if (!inBoard(r, c)) return null;
    if (dir === 'R') return c + 1 < cols ? { grid: 'h', r, c } : null;
    if (dir === 'L') return c > 0 ? { grid: 'h', r, c: c - 1 } : null;
    if (dir === 'D') return r + 1 < rows ? { grid: 'v', r, c } : null;
    if (dir === 'U') return r > 0 ? { grid: 'v', r: r - 1, c } : null;
    return null;
}

function hasEdge(r, c, dir) {
    const ref = edgeRef(r, c, dir);
    if (!ref) return false;
    return ref.grid === 'h' ? hEdges[ref.r][ref.c] : vEdges[ref.r][ref.c];
}

function setEdgeAt(r, c, dir, on) {
    if (solved) return false;
    const ref = edgeRef(r, c, dir);
    if (!ref) return false;
    if (ref.grid === 'h') hEdges[ref.r][ref.c] = !!on;
    else vEdges[ref.r][ref.c] = !!on;
    return true;
}

function toggleEdgeAt(r, c, dir) {
    return setEdgeAt(r, c, dir, !hasEdge(r, c, dir));
}

function clearRoute() {
    hEdges = Array.from({ length: rows }, () => new Array(Math.max(cols - 1, 0)).fill(false));
    vEdges = Array.from({ length: Math.max(rows - 1, 0) }, () => new Array(cols).fill(false));
    solved = false;
}

function edgeCount() {
    let n = 0;
    for (const row of hEdges) for (const on of row) if (on) n++;
    for (const row of vEdges) for (const on of row) if (on) n++;
    return n;
}

function dirsAt(r, c) {
    return ALL_DIRS.filter((dir) => hasEdge(r, c, dir));
}

function degreeAt(r, c) {
    return dirsAt(r, c).length;
}

// empty | straight | turn | bad (a loose end, a branch or a crossing)
function cellType(r, c) {
    const dirs = dirsAt(r, c);
    if (dirs.length === 0) return 'empty';
    if (dirs.length !== 2) return 'bad';
    return dirs[0] === OPPOSITE[dirs[1]] ? 'straight' : 'turn';
}

function routeCells() {
    const out = [];
    for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++)
            if (degreeAt(r, c) > 0) out.push({ r, c });
    return out;
}

// One closed road: every travelled cell has two segments, and walking from any
// of them comes back round having met them all.
function isSingleLoop() {
    const cells = routeCells();
    if (!cells.length) return false;
    if (cells.some((cell) => degreeAt(cell.r, cell.c) !== 2)) return false;
    const start = cells[0];
    let cur = start;
    let from = null;
    let seen = 0;
    while (seen <= cells.length) {
        seen++;
        const dirs = dirsAt(cur.r, cur.c);
        let next = null;
        for (const dir of dirs) {
            const [dr, dc] = DIRS[dir];
            const n = { r: cur.r + dr, c: cur.c + dc };
            if (from && n.r === from.r && n.c === from.c) continue;
            next = n;
            break;
        }
        if (!next) return false;
        from = cur;
        cur = next;
        if (cur.r === start.r && cur.c === start.c) return seen === cells.length;
    }
    return false;
}

function pearlAt(r, c) {
    if (!puzzle) return null;
    return puzzle.pearls.find((p) => p.r === r && p.c === c) || null;
}

// Does the road pass this pearl the way its kind must be passed?
function pearlSatisfied(r, c) {
    const pearl = pearlAt(r, c);
    if (!pearl) return false;
    const dirs = dirsAt(r, c);
    if (dirs.length !== 2) return false;
    const straight = dirs[0] === OPPOSITE[dirs[1]];
    if (pearl.kind === 'white') {
        if (!straight) return false;
        return dirs.some((dir) => {
            const [dr, dc] = DIRS[dir];
            return cellType(r + dr, c + dc) === 'turn';
        });
    }
    if (straight) return false;
    return dirs.every((dir) => {
        const [dr, dc] = DIRS[dir];
        return hasEdge(r + dr, c + dc, dir);
    });
}

// open | ok | bad — 'bad' only when the segments already laid rule the pearl out.
function pearlStatus(r, c) {
    const pearl = pearlAt(r, c);
    if (!pearl) return 'open';
    if (pearlSatisfied(r, c)) return 'ok';
    const dirs = dirsAt(r, c);
    if (dirs.length < 2) return 'open';
    if (dirs.length > 2) return 'bad';
    const straight = dirs[0] === OPPOSITE[dirs[1]];
    if (pearl.kind === 'white') {
        if (!straight) return 'bad';
        // Straight through, but is a turn beside it still possible?
        const canTurn = dirs.some((dir) => {
            const [dr, dc] = DIRS[dir];
            return degreeAt(r + dr, c + dc) < 2;
        });
        return canTurn ? 'open' : 'bad';
    }
    if (straight) return 'bad';
    for (const dir of dirs) {
        const [dr, dc] = DIRS[dir];
        const nr = r + dr;
        const nc = c + dc;
        if (hasEdge(nr, nc, dir)) continue;
        if (!edgeRef(nr, nc, dir)) return 'bad';   // the board runs out
        if (degreeAt(nr, nc) >= 2) return 'bad';   // that cell already turns
    }
    return 'open';
}

function pearlsStrung() {
    if (!puzzle) return 0;
    return puzzle.pearls.filter((p) => pearlSatisfied(p.r, p.c)).length;
}

function isSolved() {
    if (!puzzle || !puzzle.pearls.length) return false;
    if (!isSingleLoop()) return false;
    return puzzle.pearls.every((p) => degreeAt(p.r, p.c) === 2 && pearlSatisfied(p.r, p.c));
}

// --------------------------------------------------------------- generation
// A loop through cell centres is the boundary of a region of the dual grid —
// the (rows-1) x (cols-1) squares whose four corners are cell centres. Grow a
// hole-free, pinch-free region of those squares and its boundary is a lawful
// loop in which every travelled cell has exactly two segments.
function generateLoop(gridCols, gridRows, rand) {
    const dR = gridRows - 1;
    const dC = gridCols - 1;
    if (dR < 2 || dC < 2) return null;

    const region = Array.from({ length: dR }, () => new Array(dC).fill(false));
    const ok = (i, j) => i >= 0 && i < dR && j >= 0 && j < dC;
    const has = (i, j) => ok(i, j) && region[i][j];

    // Four segments would meet at a cell centre if the four dual squares round
    // it formed a checkerboard; such a pinch is never allowed.
    function pinches(i, j) {
        for (const [a, b] of [[i - 1, j - 1], [i - 1, j], [i, j - 1], [i, j]]) {
            const tl = has(a, b);
            const tr = has(a, b + 1);
            const bl = has(a + 1, b);
            const br = has(a + 1, b + 1);
            if ((tl && br && !tr && !bl) || (tr && bl && !tl && !br)) return true;
        }
        return false;
    }

    // The complement, reached from the outside, must stay whole: no holes, so
    // the boundary stays a single loop.
    function holeFree() {
        const seen = Array.from({ length: dR }, () => new Array(dC).fill(false));
        const stack = [];
        for (let i = 0; i < dR; i++)
            for (let j = 0; j < dC; j++)
                if ((i === 0 || j === 0 || i === dR - 1 || j === dC - 1) && !region[i][j] && !seen[i][j]) {
                    seen[i][j] = true;
                    stack.push([i, j]);
                }
        while (stack.length) {
            const [i, j] = stack.pop();
            for (const dir of ALL_DIRS) {
                const [di, dj] = DIRS[dir];
                const a = i + di;
                const b = j + dj;
                if (ok(a, b) && !region[a][b] && !seen[a][b]) {
                    seen[a][b] = true;
                    stack.push([a, b]);
                }
            }
        }
        for (let i = 0; i < dR; i++)
            for (let j = 0; j < dC; j++)
                if (!region[i][j] && !seen[i][j]) return false;
        return true;
    }

    const target = Math.round(dR * dC * (0.35 + rand() * 0.25));
    region[1 + Math.floor(rand() * (dR - 2))][1 + Math.floor(rand() * (dC - 2))] = true;
    let size = 1;

    // Grow by small rectangles rather than single squares: blocky growth leaves
    // long straight runs along the boundary, and those are what give a map its
    // dark pearls (a turn with straight road either side).
    let guard = 0;
    while (size < target && guard++ < 400) {
        const w = 1 + Math.floor(rand() * 3);
        const h = 1 + Math.floor(rand() * 3);
        const i0 = Math.floor(rand() * dR);
        const j0 = Math.floor(rand() * dC);
        const added = [];
        let fits = true;
        let touches = false;
        for (let i = i0; i < i0 + h && fits; i++)
            for (let j = j0; j < j0 + w; j++) {
                if (!ok(i, j)) { fits = false; break; }
                if (!region[i][j]) added.push([i, j]);
                if (has(i - 1, j) || has(i + 1, j) || has(i, j - 1) || has(i, j + 1)) touches = true;
            }
        if (!fits || !added.length || !touches) continue;
        for (const [i, j] of added) region[i][j] = true;
        let bad = !holeFree();
        if (!bad) for (const [i, j] of added) if (pinches(i, j)) { bad = true; break; }
        if (bad) {
            for (const [i, j] of added) region[i][j] = false;
            continue;
        }
        size += added.length;
    }

    // A segment lies on the boundary when exactly one of the two dual squares
    // it separates belongs to the region.
    const loopH = Array.from({ length: gridRows }, () => new Array(Math.max(gridCols - 1, 0)).fill(false));
    const loopV = Array.from({ length: Math.max(gridRows - 1, 0) }, () => new Array(gridCols).fill(false));
    for (let r = 0; r < gridRows; r++)
        for (let c = 0; c + 1 < gridCols; c++)
            loopH[r][c] = has(r - 1, c) !== has(r, c);
    for (let r = 0; r + 1 < gridRows; r++)
        for (let c = 0; c < gridCols; c++)
            loopV[r][c] = has(r, c - 1) !== has(r, c);
    return traceLoop(loopH, loopV, gridCols, gridRows);
}

// Walk the segments of a boundary into an ordered ring of cells, or null if
// they do not form exactly one.
function traceLoop(loopH, loopV, gridCols, gridRows) {
    const dirsOf = (r, c) => {
        const out = [];
        if (r > 0 && loopV[r - 1][c]) out.push('U');
        if (r + 1 < gridRows && loopV[r][c]) out.push('D');
        if (c > 0 && loopH[r][c - 1]) out.push('L');
        if (c + 1 < gridCols && loopH[r][c]) out.push('R');
        return out;
    };
    let start = null;
    let travelled = 0;
    for (let r = 0; r < gridRows; r++)
        for (let c = 0; c < gridCols; c++) {
            const d = dirsOf(r, c).length;
            if (d === 1 || d === 3 || d === 4) return null;
            if (d === 2) {
                travelled++;
                if (!start) start = { r, c };
            }
        }
    if (!start) return null;

    const loop = [];
    let cur = start;
    let from = null;
    while (loop.length <= travelled) {
        loop.push(cur);
        let next = null;
        for (const dir of dirsOf(cur.r, cur.c)) {
            const [dr, dc] = DIRS[dir];
            const n = { r: cur.r + dr, c: cur.c + dc };
            if (from && n.r === from.r && n.c === from.c) continue;
            next = n;
            break;
        }
        if (!next) return null;
        from = cur;
        cur = next;
        if (cur.r === start.r && cur.c === start.c) break;
    }
    return loop.length === travelled ? loop : null;
}

// Straight or a turn, cell by cell along the loop.
function loopShapes(loop) {
    const n = loop.length;
    return loop.map((cell, i) => {
        const prev = loop[(i - 1 + n) % n];
        const next = loop[(i + 1) % n];
        const straight = (prev.r === cell.r && cell.r === next.r) ||
            (prev.c === cell.c && cell.c === next.c);
        return straight ? 'straight' : 'turn';
    });
}

// The cells whose clue this loop would satisfy: a straight next to a turn can
// carry a pale pearl, a turn with straight road both sides a dark one.
function eligiblePearls(loop) {
    const shapes = loopShapes(loop);
    const n = loop.length;
    const out = [];
    for (let i = 0; i < n; i++) {
        const before = shapes[(i - 1 + n) % n];
        const after = shapes[(i + 1) % n];
        if (shapes[i] === 'straight' && (before === 'turn' || after === 'turn'))
            out.push({ r: loop[i].r, c: loop[i].c, kind: 'white' });
        else if (shapes[i] === 'turn' && before === 'straight' && after === 'straight')
            out.push({ r: loop[i].r, c: loop[i].c, kind: 'black' });
    }
    return out;
}

// The loop's segments, in travel order, each named from its upper-left cell.
function loopEdges(loop) {
    const out = [];
    for (let i = 0; i < loop.length; i++) {
        const a = loop[i];
        const b = loop[(i + 1) % loop.length];
        if (b.c === a.c + 1) out.push({ r: a.r, c: a.c, dir: 'R' });
        else if (b.c === a.c - 1) out.push({ r: b.r, c: b.c, dir: 'R' });
        else if (b.r === a.r + 1) out.push({ r: a.r, c: a.c, dir: 'D' });
        else out.push({ r: b.r, c: b.c, dir: 'D' });
    }
    return out;
}

// Is this map worth playing: a long enough road, pearls of both kinds, and
// pearls spread over the board rather than huddled in one corner?
function mapIsWorthy(gridCols, gridRows, loop, pearls) {
    if (pearls.length < Math.max(8, Math.round(0.22 * loop.length))) return false;
    if (loop.length < Math.round(0.35 * gridCols * gridRows)) return false;
    if (pearls.filter((p) => p.kind === 'white').length < 4) return false;
    if (pearls.filter((p) => p.kind === 'black').length < 2) return false;
    const rs = pearls.map((p) => p.r);
    const cs = pearls.map((p) => p.c);
    if (Math.max(...rs) - Math.min(...rs) + 1 < Math.ceil(0.7 * gridRows)) return false;
    if (Math.max(...cs) - Math.min(...cs) + 1 < Math.ceil(0.7 * gridCols)) return false;
    return true;
}

// ------------------------------------------------------------------ counting
// How many roads fit a map? Cells are settled in reading order; at each one the
// segments above and to the left are already fixed, so only the two below and to
// the right are chosen, and every cell must end with no segments or with two.
// A pearl is read as soon as its cell can take no more segments, a road may
// close only once every pearl is on it, and nothing may be laid after it closes.
// Counting stops at `limit`; `nodeCap` keeps a hard map from running away, and
// `capped` then says the answer is only "at least this many".
function countRoads(map, limit, nodeCap) {
    limit = limit || 2;
    nodeCap = nodeCap || 400000;
    const gridCols = map.cols;
    const gridRows = map.rows;
    const kindAt = Array.from({ length: gridRows }, () => new Array(gridCols).fill(null));
    for (const p of map.pearls) kindAt[p.r][p.c] = p.kind;
    const h = Array.from({ length: gridRows }, () => new Array(Math.max(gridCols - 1, 0)).fill(false));
    const v = Array.from({ length: Math.max(gridRows - 1, 0) }, () => new Array(gridCols).fill(false));

    const at = (r, c, dir) => {
        if (r < 0 || c < 0 || r >= gridRows || c >= gridCols) return false;
        if (dir === 'R') return c + 1 < gridCols && h[r][c];
        if (dir === 'L') return c > 0 && h[r][c - 1];
        if (dir === 'D') return r + 1 < gridRows && v[r][c];
        return r > 0 && v[r - 1][c];
    };
    const dirsOf = (r, c) => ALL_DIRS.filter((dir) => at(r, c, dir));
    const typeOf = (r, c) => {
        const ds = dirsOf(r, c);
        if (ds.length !== 2) return ds.length === 0 ? 'empty' : 'bad';
        return ds[0] === OPPOSITE[ds[1]] ? 'straight' : 'turn';
    };
    const pearlOk = (r, c) => {
        const kind = kindAt[r][c];
        if (!kind) return true;
        const ds = dirsOf(r, c);
        if (ds.length !== 2) return false;
        const straight = ds[0] === OPPOSITE[ds[1]];
        if (kind === 'white')
            return straight && ds.some((dir) => typeOf(r + DIRS[dir][0], c + DIRS[dir][1]) === 'turn');
        return !straight && ds.every((dir) => at(r + DIRS[dir][0], c + DIRS[dir][1], dir));
    };

    // How many pearls are still to come, cell by cell, for the closing check.
    const pearlsLeft = new Array(gridRows * gridCols + 1).fill(0);
    for (let i = gridRows * gridCols - 1; i >= 0; i--)
        pearlsLeft[i] = pearlsLeft[i + 1] + (kindAt[Math.floor(i / gridCols)][i % gridCols] ? 1 : 0);

    const parent = new Int32Array(gridRows * gridCols).fill(-1);
    const find = (x) => {
        while (parent[x] !== x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    };

    let roads = 0;
    let nodes = 0;
    let capped = false;

    function walk(idx, closed, pearlsOnRoad) {
        if (roads >= limit || capped) return;
        if (++nodes > nodeCap) { capped = true; return; }
        if (idx === gridRows * gridCols) {
            if (!closed) return;
            for (const p of map.pearls) if (!pearlOk(p.r, p.c)) return;
            roads++;
            return;
        }
        const r = Math.floor(idx / gridCols);
        const c = idx % gridCols;
        const already = (at(r, c, 'U') ? 1 : 0) + (at(r, c, 'L') ? 1 : 0);
        const canD = r + 1 < gridRows;
        const canR = c + 1 < gridCols;
        let options;
        if (already === 0) options = canD && canR && !closed ? [[false, false], [true, true]] : [[false, false]];
        else if (already === 1) options = [canD ? [true, false] : null, canR ? [false, true] : null].filter(Boolean);
        else options = [[false, false]];

        for (const [down, right] of options) {
            if (canD) v[r][c] = down;
            if (canR) h[r][c] = right;
            const degree = already + (down ? 1 : 0) + (right ? 1 : 0);
            let ok = degree === 0 || degree === 2;
            if (ok && closed && degree > 0) ok = false;                 // never a second road
            if (ok && kindAt[r][c]) {
                const shape = typeOf(r, c);
                ok = degree === 2 &&
                    (kindAt[r][c] === 'white' ? shape === 'straight' : shape === 'turn');
            }
            // Cells that can take no more segments can have their pearl read in full.
            if (ok && r > 0 && kindAt[r - 1][c]) ok = pearlOk(r - 1, c);
            if (ok && r > 0 && c > 0 && kindAt[r - 1][c - 1]) ok = pearlOk(r - 1, c - 1);
            if (ok && c > 0 && r === gridRows - 1 && kindAt[r][c - 1]) ok = pearlOk(r, c - 1);

            let nowClosed = closed;
            const onRoad = pearlsOnRoad + (degree === 2 && kindAt[r][c] ? 1 : 0);
            const merged = [];
            if (ok) {
                parent[idx] = idx;
                for (const [dir, nr, nc] of [['U', r - 1, c], ['L', r, c - 1]]) {
                    if (!at(r, c, dir)) continue;
                    const a = find(idx);
                    const b = find(nr * gridCols + nc);
                    if (a !== b) {
                        merged.push(b);
                        parent[b] = a;
                    } else if (pearlsLeft[idx + 1] === 0 && onRoad === map.pearls.length) {
                        nowClosed = true;                               // the road may close here
                    } else {
                        ok = false;                                     // too early to close
                        break;
                    }
                }
            }
            if (ok) walk(idx + 1, nowClosed, onRoad);
            for (const b of merged) parent[b] = b;
            parent[idx] = -1;
            if (canD) v[r][c] = false;
            if (canR) h[r][c] = false;
            if (roads >= limit || capped) return;
        }
    }

    walk(0, false, 0);
    return { roads, capped, nodes };
}

// Build a map from a seed: draw a loop, read the pearls off it, thin them out,
// and keep the first map worth playing. With `solveTries` above zero, keep
// looking for a map that exactly one road fits — counting roads is the slow
// part, so only pearl-rich maps are counted and the search is bounded. The map
// records `roads: 1` when that was proved, and null when it was not.
function buildPuzzle(gridCols, gridRows, keep, seed, solveTries) {
    solveTries = solveTries || 0;
    const attempts = solveTries ? solveTries * 20 : 150;
    let fallback = null;
    let counted = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
        const rand = makeRng(seed * 7919 + attempt * 104729 + 1);
        const loop = generateLoop(gridCols, gridRows, rand);
        if (!loop || loop.length < 8) continue;
        const eligible = eligiblePearls(loop);
        // Dark pearls carry the most information, so they are always kept; pale
        // ones are thinned, and bigger boards keep fewer of them.
        const pearls = eligible.filter((p) => p.kind === 'black' || rand() < keep);
        if (!pearls.length) continue;
        const map = {
            cols: gridCols, rows: gridRows, seed, keep, roads: null,
            pearls, loop, edges: loopEdges(loop),
        };
        if (!mapIsWorthy(gridCols, gridRows, loop, pearls)) continue;
        if (!solveTries) return map;
        const richness = pearls.length / loop.length;
        if (!fallback || richness > fallback.pearls.length / fallback.loop.length) fallback = map;
        if (richness < RICH_ENOUGH) continue;
        if (counted++ >= solveTries) break;
        const count = countRoads(map, 2, 400000);
        if (count.roads === 1 && !count.capped) {
            map.roads = 1;
            return map;
        }
    }
    return fallback;
}

// ------------------------------------------------------------------- layout
function layout() {
    cellSize = Math.floor((Math.min(canvas.width, canvas.height) - 2 * PAD) / Math.max(cols, rows));
    ORIGIN_X = Math.floor((canvas.width - cols * cellSize) / 2);
    ORIGIN_Y = Math.floor((canvas.height - rows * cellSize) / 2);
}

function cellCentre(r, c) {
    return { x: ORIGIN_X + (c + 0.5) * cellSize, y: ORIGIN_Y + (r + 0.5) * cellSize };
}

function cellFromPixel(x, y) {
    const c = Math.floor((x - ORIGIN_X) / cellSize);
    const r = Math.floor((y - ORIGIN_Y) / cellSize);
    return inBoard(r, c) ? { r, c } : null;
}

function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    return cellFromPixel(x, y);
}

// -------------------------------------------------------------- the puzzle
function installPuzzle(map) {
    puzzle = map;
    cols = map.cols;
    rows = map.rows;
    layout();
    clearRoute();
    cursor = { r: 0, c: 0 };
    drag = null;
    hideOverlay();
    updateHud();
    draw();
}

function newPuzzle(index, seed) {
    levelIndex = clamp(index, 0, LEVELS.length - 1);
    const level = LEVELS[levelIndex];
    hintsUsed = 0;
    keyboardActive = false;
    installPuzzle(buildPuzzle(level.cols, level.rows, level.keep, seed || ++seedCounter, level.solveTries));
    updateLevelButtons();
    setStatus(puzzle.roads === 1
        ? 'Draw one closed road through every pearl — exactly one road fits this map.'
        : 'Draw one closed road through every pearl.');
    updateHud();
    draw();
}

function resetBoard() {
    clearRoute();
    hideOverlay();
    setStatus('Road cleared. The pearls are still waiting.');
    updateHud();
    draw();
}

function setLevel(index) {
    newPuzzle(index);
}

function nextLevel() {
    if (levelIndex < LEVELS.length - 1) newPuzzle(levelIndex + 1);
    else newPuzzle(levelIndex);
}

// The next segment of the generator's own road that is not laid yet.
function nextHintEdge() {
    if (!puzzle) return null;
    for (const e of puzzle.edges) if (!hasEdge(e.r, e.c, e.dir)) return e;
    return null;
}

function hint() {
    if (solved || !puzzle) return false;
    const e = nextHintEdge();
    if (!e) return false;
    const inSolution = new Set(puzzle.edges.map((x) => `${x.r},${x.c},${x.dir}`));
    // Lift the player's own segments at either end that are not on this road,
    // so a hint can never leave a branch or a crossing behind.
    const ends = [{ r: e.r, c: e.c }];
    ends.push(e.dir === 'R' ? { r: e.r, c: e.c + 1 } : { r: e.r + 1, c: e.c });
    for (const cell of ends)
        for (const dir of dirsAt(cell.r, cell.c)) {
            const ref = dir === 'R' || dir === 'D'
                ? { r: cell.r, c: cell.c, dir }
                : { r: cell.r + DIRS[dir][0], c: cell.c + DIRS[dir][1], dir: OPPOSITE[dir] };
            if (!inSolution.has(`${ref.r},${ref.c},${ref.dir}`)) setEdgeAt(cell.r, cell.c, dir, false);
        }
    setEdgeAt(e.r, e.c, e.dir, true);
    hintsUsed++;
    finishMove();
    if (!solved) setStatus('A stretch of the merchant’s road is marked for you.');
    return true;
}

// ---------------------------------------------------------------- the moves
function stepFrom(cell, dir) {
    const [dr, dc] = DIRS[dir];
    return { r: cell.r + dr, c: cell.c + dc };
}

function dirBetween(a, b) {
    if (a.r === b.r && b.c === a.c + 1) return 'R';
    if (a.r === b.r && b.c === a.c - 1) return 'L';
    if (a.c === b.c && b.r === a.r + 1) return 'D';
    if (a.c === b.c && b.r === a.r - 1) return 'U';
    return null;            // diagonal, or a jump that skips a cell
}

function finishMove() {
    updateHud();
    if (!solved && isSolved()) {
        solved = true;
        drag = null;
        showOverlay();
        setStatus('One road, every pearl — the pearl of great price is yours!', 'good');
    } else if (!solved) {
        const broken = puzzle ? puzzle.pearls.filter((p) => pearlStatus(p.r, p.c) === 'bad').length : 0;
        const crossings = routeCells().filter((cell) => degreeAt(cell.r, cell.c) > 2).length;
        if (crossings) setStatus('The road may never cross or branch.', 'bad');
        else if (broken === 1) setStatus('One pearl is passed the wrong way.', 'bad');
        else if (broken > 1) setStatus(`${broken} pearls are passed the wrong way.`, 'bad');
        else if (edgeCount() === 0) setStatus('Draw one closed road through every pearl.');
        else setStatus('Keep going — one closed road through every pearl.');
    }
    draw();
}

// -------------------------------------------------------------------- input
function beginDrag(cell, erase) {
    drag = { last: cell, mode: erase ? 'erase' : null };
}

function dragTo(cell) {
    if (!drag || solved) return;
    const dir = dirBetween(drag.last, cell);
    if (!dir) return;
    if (!drag.mode) drag.mode = hasEdge(drag.last.r, drag.last.c, dir) ? 'erase' : 'draw';
    setEdgeAt(drag.last.r, drag.last.c, dir, drag.mode === 'draw');
    drag.last = cell;
    finishMove();
}

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
    if (solved) return;
    const cell = cellFromEvent(e);
    if (!cell) return;
    e.preventDefault();
    beginDrag(cell, e.button === 2);
    draw();
});

window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const cell = cellFromEvent(e);
    if (cell) dragTo(cell);
});

window.addEventListener('mouseup', () => {
    if (!drag) return;
    drag = null;
    draw();
});

// Touch play: the same strokes, one finger at a time.
canvas.addEventListener('touchstart', (e) => {
    if (solved) return;
    const touch = e.touches[0];
    if (!touch) return;
    const cell = cellFromEvent(touch);
    if (!cell) return;
    e.preventDefault();
    beginDrag(cell, false);
    draw();
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const touch = e.touches[0];
    if (!touch) return;
    e.preventDefault();
    const cell = cellFromEvent(touch);
    if (cell) dragTo(cell);
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
    if (!drag) return;
    e.preventDefault();
    drag = null;
    draw();
}, { passive: false });

const ARROWS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };

window.addEventListener('keydown', (e) => {
    const dir = ARROWS[e.key];
    if (dir) {
        e.preventDefault();
        keyboardActive = true;
        const target = stepFrom(cursor, dir);
        if (e.shiftKey) {
            if (!solved && inBoard(target.r, target.c)) {
                toggleEdgeAt(cursor.r, cursor.c, dir);
                cursor = target;
                finishMove();
            }
        } else if (inBoard(target.r, target.c)) {
            cursor = target;
            draw();
        }
        return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        keyboardActive = true;
        if (!solved) {
            for (const d of dirsAt(cursor.r, cursor.c)) setEdgeAt(cursor.r, cursor.c, d, false);
            finishMove();
        }
        return;
    }
    const key = e.key.toLowerCase();
    if (key === 'h') hint();
    else if (key === 'n') newPuzzle(levelIndex);
    else if (key === 'r') resetBoard();
});

document.getElementById('btn-reset').addEventListener('click', resetBoard);
document.getElementById('btn-new').addEventListener('click', () => newPuzzle(levelIndex));
document.getElementById('btn-hint').addEventListener('click', hint);
document.getElementById('btn-next').addEventListener('click', nextLevel);
for (const btn of document.querySelectorAll('.level-btn'))
    btn.addEventListener('click', () => setLevel(Number(btn.dataset.level)));

// ------------------------------------------------------------- HUD and text
function setStatus(text, kind) {
    const el = document.getElementById('status');
    el.textContent = text;
    el.className = kind || '';
}

function updateHud() {
    document.getElementById('level-label').textContent = LEVELS[levelIndex].name;
    document.getElementById('pearls').textContent =
        `${pearlsStrung()} / ${puzzle ? puzzle.pearls.length : 0}`;
    document.getElementById('road').textContent = String(edgeCount());
    document.getElementById('hints').textContent = String(hintsUsed);
}

function updateLevelButtons() {
    for (const btn of document.querySelectorAll('.level-btn'))
        btn.classList.toggle('active', Number(btn.dataset.level) === levelIndex);
}

function showOverlay() {
    const last = levelIndex === LEVELS.length - 1;
    document.getElementById('overlay-sub').textContent =
        `${LEVELS[levelIndex].name}: ${edgeCount()} stretches of road, ` +
        `${puzzle.pearls.length} pearls strung, ${hintsUsed} hint${hintsUsed === 1 ? '' : 's'}.`;
    document.getElementById('btn-next').textContent = last ? 'Another journey' : 'On to the next road';
    document.getElementById('overlay').classList.add('visible');
}

function hideOverlay() {
    document.getElementById('overlay').classList.remove('visible');
}

// ------------------------------------------------------------------ drawing
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Parchment board
    ctx.fillStyle = COL_BOARD;
    ctx.fillRect(ORIGIN_X, ORIGIN_Y, cols * cellSize, rows * cellSize);
    ctx.strokeStyle = COL_GRID;
    ctx.lineWidth = 1;
    for (let r = 0; r <= rows; r++) {
        ctx.beginPath();
        ctx.moveTo(ORIGIN_X + 0.5, ORIGIN_Y + r * cellSize + 0.5);
        ctx.lineTo(ORIGIN_X + cols * cellSize + 0.5, ORIGIN_Y + r * cellSize + 0.5);
        ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
        ctx.beginPath();
        ctx.moveTo(ORIGIN_X + c * cellSize + 0.5, ORIGIN_Y + 0.5);
        ctx.lineTo(ORIGIN_X + c * cellSize + 0.5, ORIGIN_Y + rows * cellSize + 0.5);
        ctx.stroke();
    }

    // A faint waymark at every cell centre
    ctx.fillStyle = COL_DOT;
    for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
            const p = cellCentre(r, c);
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
            ctx.fill();
        }

    // The road
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const roadWidth = Math.max(5, Math.round(cellSize * 0.2));
    for (const pass of [{ colour: COL_ROAD_EDGE, width: roadWidth + 3 }, { colour: COL_ROAD, width: roadWidth }]) {
        ctx.strokeStyle = pass.colour;
        ctx.lineWidth = pass.width;
        for (let r = 0; r < rows; r++)
            for (let c = 0; c < cols; c++) {
                for (const dir of ['R', 'D']) {
                    if (!hasEdge(r, c, dir)) continue;
                    const a = cellCentre(r, c);
                    const b = cellCentre(r + (dir === 'D' ? 1 : 0), c + (dir === 'R' ? 1 : 0));
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }
    }

    // Crossings and loose ends, called out in red
    for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
            if (degreeAt(r, c) <= 2) continue;
            const p = cellCentre(r, c);
            ctx.strokeStyle = COL_RING_BAD;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, cellSize * 0.3, 0, Math.PI * 2);
            ctx.stroke();
        }

    // The pearls
    const radius = cellSize * 0.3;
    for (const pearl of puzzle ? puzzle.pearls : []) {
        const p = cellCentre(pearl.r, pearl.c);
        const status = pearlStatus(pearl.r, pearl.c);
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = pearl.kind === 'white' ? COL_PEARL_LIGHT : COL_PEARL_DARK;
        ctx.fill();
        ctx.strokeStyle = status === 'ok' ? COL_RING_OK : status === 'bad' ? COL_RING_BAD : COL_RING;
        ctx.lineWidth = status === 'open' ? 2 : 3;
        ctx.stroke();
        // A pearl's sheen
        ctx.beginPath();
        ctx.arc(p.x - radius * 0.3, p.y - radius * 0.35, radius * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = pearl.kind === 'white' ? 'rgba(160,150,130,0.45)' : 'rgba(255,255,255,0.5)';
        ctx.fill();
    }

    // The keyboard cursor
    if (keyboardActive && !solved) {
        const p = cellCentre(cursor.r, cursor.c);
        ctx.strokeStyle = COL_CURSOR;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(p.x - cellSize / 2 + 2, p.y - cellSize / 2 + 2, cellSize - 4, cellSize - 4);
        ctx.setLineDash([]);
    }
}

// --------------------------------------------------------------------- init
newPuzzle(0);
