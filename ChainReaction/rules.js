// Chain Reaction: the board, the rules and the computer player. Nothing here
// touches the page, so all of it can be tested on its own.

const RED = 1;
const BLUE = -1;

/**
 * A board from its picture: '.' is a plot and '#' is not. Plots are numbered in
 * reading order. `near[i]` lists the plots beside plot i, above and below it, and
 * a plot bursts when it holds one flower for each of them.
 */
function makeBoard(picture) {
    const plots = [];
    picture.forEach((row, y) => [...row].forEach((c, x) => { if (c === '.') plots.push([x, y]); }));
    const near = plots.map(([x, y]) => plots
        .map((_, j) => j)
        .filter((j) => Math.abs(plots[j][0] - x) + Math.abs(plots[j][1] - y) === 1));
    return { cols: picture[0].length, rows: picture.length, plots, near };
}

// A position is one number for each plot: how many flowers it holds, above zero
// for red and below zero for blue. A turn adds one flower and bursting only moves
// them, so the total is also the number of turns played, and tells whose turn it is.

const newPosition = (board) => board.plots.map(() => 0);
const turnsPlayed = (pos) => pos.reduce((n, v) => n + Math.abs(v), 0);
const sideToMove = (pos) => (turnsPlayed(pos) % 2 ? BLUE : RED);
function plotsOf(pos, side) {
    let n = 0;
    for (const v of pos) if (v * side > 0) n++;
    return n;
}
const canPlay = (pos, i, side) => pos[i] !== undefined && pos[i] * side >= 0;

/** The side that has taken every flower, or 0. Nobody has until both have played. */
function winnerOf(pos) {
    if (turnsPlayed(pos) < 2) return 0;
    if (!plotsOf(pos, BLUE)) return RED;
    return plotsOf(pos, RED) ? 0 : BLUE;
}

/**
 * The position after `side` plants in plot i and every burst has settled. If
 * `waves` is given, each round of bursts is added to it: { burst, pos }.
 *
 * It always ends. A field too full to settle keeps bursting until each plot has
 * burst, and by then the other side has nothing left, which stops it.
 */
function play(board, pos, i, side, waves) {
    const { near } = board;
    const next = pos.slice();
    let foes = plotsOf(pos, -side);
    next[i] += side;
    let burst = next[i] * side >= near[i].length ? [i] : [];
    while (burst.length) {
        for (const b of burst) next[b] -= side * near[b].length;
        const ripe = new Set();
        for (const b of burst) {
            for (const n of near[b]) {
                if (next[n] * side < 0) {
                    next[n] = -next[n];
                    foes--;
                }
                next[n] += side;
                if (next[n] * side >= near[n].length) ripe.add(n);
            }
        }
        if (waves) waves.push({ burst, pos: next.slice() });
        if (!foes) break;
        burst = [...ripe];
    }
    return next;
}

// ---------------------------------------------------------------------------
// The computer
// ---------------------------------------------------------------------------

const WIN = 100000;

/** How good a position is for `side`, which is about to move. */
function judge({ near }, pos, side) {
    let total = 0;
    for (let i = 0; i < pos.length; i++) {
        if (!pos[i]) continue;
        const own = pos[i] > 0 ? RED : BLUE;
        const count = pos[i] * own;
        const beside = near[i];
        let threats = 0;
        for (const j of beside) if (pos[j] * own === 1 - near[j].length) threats++;
        // Plots with few neighbours are quick to fill and hard to take.
        const worth = threats ? (beside.length - 5) * threats : 4 - beside.length + (count === beside.length - 1 ? 2 : 0);
        total += own * (count + worth);
    }
    return total * side;
}

/**
 * The plot the computer plants in. It looks one turn further ahead each time until
 * it has seen `nodes` positions; counting them, not seconds, makes it as strong on
 * a slow phone as anywhere. `slip` is the share of turns it plays at random.
 */
function bestPlot(board, pos, { nodes, slip = 0 }, random = Math.random) {
    const side = sideToMove(pos);
    const choices = pos.map((_, i) => i).filter((i) => canPlay(pos, i, side));
    for (let i = choices.length - 1; i > 0; i--) { // shuffled, so equal turns take their turn
        const j = Math.floor(random() * (i + 1));
        [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    if (random() < slip) return choices[0];

    let seen = 0;
    const search = (from, mover, depth, alpha, beta) => {
        if (!depth) return judge(board, from, mover);
        // Plots about to burst change the most, so they are looked at first.
        const ready = [], rest = [];
        from.forEach((v, i) => {
            if (v * mover >= 0) (Math.abs(v) === board.near[i].length - 1 ? ready : rest).push(i);
        });
        for (const i of ready.concat(rest)) {
            alpha = Math.max(alpha, scoreOf(from, i, mover, depth, alpha, beta));
            if (alpha >= beta || (seen > nodes && depth > 1)) break;
        }
        return alpha;
    };
    const scoreOf = (from, i, mover, depth, alpha, beta) => {
        seen++;
        const after = play(board, from, i, mover);
        if (winnerOf(after)) return WIN + depth; // the sooner the better
        return -search(after, -mover, depth - 1, -beta, -alpha);
    };

    let ranked = choices;
    for (let depth = 1; depth <= 12; depth++) {
        let alpha = -Infinity;
        const scores = new Map();
        for (const i of ranked) {
            const score = scoreOf(pos, i, side, depth, alpha, Infinity);
            if (seen > nodes && depth > 1) return ranked[0]; // cut short: keep the last full look
            scores.set(i, score);
            alpha = Math.max(alpha, score);
        }
        ranked = [...ranked].sort((a, b) => scores.get(b) - scores.get(a));
        if (Math.abs(alpha) >= WIN) break;
    }
    return ranked[0];
}
