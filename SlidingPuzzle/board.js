// Pitch the Camp: the board, the rules of sliding, and Hobab, who knows the way.
//
// A board is a flat array of cells, row by row: a tent's number, GAP, or WALL for
// a cell where nothing can go (the tabernacle and the rocks). Nothing here keeps
// any state or touches the page.

const GAP = 0;
const WALL = -1;
const DIRS = ['up', 'right', 'down', 'left'];

/** Works out a camp's shape once: its finished board, and the neighbours of each cell. */
function makeCamp({ plan: rows }) {
    const cols = rows[0].length;
    const marks = rows.flat();
    const goal = marks.map((m) => (m === '.' ? GAP : Number(m) || WALL));
    const steps = { up: -cols, right: 1, down: cols, left: -1 };

    /** The cell next to `i` that way, or -1 at a wall or the edge. */
    const next = Object.fromEntries(DIRS.map((dir) => [dir, goal.map((_, i) => {
        const col = i % cols;
        if ((dir === 'left' && col === 0) || (dir === 'right' && col === cols - 1)) return -1;
        const to = i + steps[dir];
        return to < 0 || to >= goal.length || goal[to] === WALL ? -1 : to;
    })]));
    const far = []; // far[tent][cell]: how many steps that cell is from the tent's place
    goal.forEach((v, home) => { if (v > 0) far[v] = distancesFrom(home, next); });
    return { rows: rows.length, cols, marks, goal, next, far };
}

function distancesFrom(home, next) {
    const far = new Array(next.up.length).fill(0);
    const seen = new Set([home]);
    for (const at of seen) {
        for (const dir of DIRS) {
            const to = next[dir][at];
            if (to < 0 || seen.has(to)) continue;
            far[to] = far[at] + 1;
            seen.add(to);
        }
    }
    return far;
}

const isPitched = (camp, board) => board.every((v, i) => v === camp.goal[i]);

/** The gap that the tent at `i` would be pushed towards that way, or -1. */
function gapFrom(camp, board, i, dir) {
    if (!(board[i] > 0)) return -1;
    let at = i;
    while (at >= 0 && board[at] !== GAP) at = camp.next[dir][at];
    return at;
}

/** Pushes the tent at `i`, and all between it and the gap, one step. Returns a new board. */
function push(camp, board, i, dir) {
    const out = board.slice();
    let carried = GAP;
    for (let at = i; ; at = camp.next[dir][at]) {
        [out[at], carried] = [carried, out[at]];
        if (carried === GAP) return out;
    }
}

const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** Every slide there is, as { from, dir }. */
function slides(camp, board) {
    const out = [];
    board.forEach((v, gap) => {
        if (v !== GAP) return;
        for (const dir of DIRS) {
            const back = camp.next[OPPOSITE[dir]];
            for (let at = back[gap]; at >= 0 && board[at] !== GAP; at = back[at]) out.push({ from: at, dir });
        }
    });
    return out;
}

/** Stirs a finished camp with slides, so that it can always be put right again. */
function mixUp(camp, times, random = Math.random) {
    let board = camp.goal;
    do {
        let last = null;
        for (let k = 0; k < times; k++) {
            // Not straight back the way it came, or a short mix would undo itself.
            const choices = slides(camp, board).filter((s) => !last || s.dir !== OPPOSITE[last]);
            const all = choices.length ? choices : slides(camp, board);
            const { from, dir } = all[Math.floor(random() * all.length)];
            board = push(camp, board, from, dir);
            last = dir;
        }
    } while (isPitched(camp, board));
    return board;
}

/**
 * With one empty place, half of all arrangements can never be finished: every step
 * swaps the gap with a tent, and moves it to a cell of the other colour, as on a
 * chessboard. With two or more there is always a way.
 */
function canFinish(camp, board) {
    if (board.filter((v) => v === GAP).length > 1) return true;
    const colour = (i) => (Math.floor(i / camp.cols) + (i % camp.cols)) % 2;
    let odd = colour(board.indexOf(GAP)) !== colour(camp.goal.indexOf(GAP));
    const now = board.slice();
    now.forEach((_, i) => {
        while (now[i] !== camp.goal[i]) { // send whatever is here to its own place
            const home = camp.goal.indexOf(now[i]);
            [now[i], now[home]] = [now[home], now[i]];
            odd = !odd;
        }
    });
    return !odd;
}

// How many boards the search keeps at each step. The narrowest nearly always does;
// the others are for the rare board it cannot do.
const WIDTHS = [300, 1500, 6000];
const DEEPEST = 120;

/**
 * Hobab's way to finish the camp: a list of slides, or null if there is none to be
 * found. It is short, but not always the shortest. This is a beam search: it goes
 * forward a slide at a time and keeps only the boards nearest to done.
 */
function solve(camp, board) {
    if (isPitched(camp, board)) return [];
    if (!canFinish(camp, board)) return null;
    for (const width of WIDTHS) {
        const way = beam(camp, board, width);
        if (way) return way;
    }
    return null;
}

const keyOf = (board) => String.fromCharCode(...board.map((v) => v + 65));

function beam(camp, start, width) {
    let steps = 0;
    start.forEach((v, i) => { if (v > 0) steps += camp.far[v][i]; });
    let layer = [{ board: start, steps, slide: null, before: null }];
    const seen = new Set([keyOf(start)]);
    for (let depth = 0; depth < DEEPEST && layer.length; depth++) {
        const found = [];
        for (const node of layer) {
            for (const slide of slides(camp, node.board)) {
                const board = push(camp, node.board, slide.from, slide.dir);
                const key = keyOf(board);
                if (seen.has(key)) continue;
                seen.add(key);
                let left = node.steps;
                for (let at = slide.from; node.board[at] !== GAP; at = camp.next[slide.dir][at]) {
                    const far = camp.far[node.board[at]];
                    left += far[camp.next[slide.dir][at]] - far[at];
                }
                const child = { board, steps: left, slide, before: node };
                if (left === 0) return trace(child);
                found.push(child);
            }
        }
        layer = found.sort((a, b) => a.steps - b.steps).slice(0, width);
    }
    return null;
}

function trace(node) {
    const way = [];
    for (let n = node; n.slide; n = n.before) way.unshift(n.slide);
    return way;
}
