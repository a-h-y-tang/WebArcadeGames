// Dots and Boxes: the board, the rules and the computer. Nothing here touches
// the page.
//
// A position is { lines, boxes, turn }: who drew each line and who owns each box
// (BLUE, RED or 0), and whose turn it is. Positions are replaced, never changed.

const BLUE = 1;
const RED = -1;

/**
 * Makes a board from a picture, a list of rows in which '.' is a box and '#' is
 * not. Lines are numbered row by row, those going across first.
 *   boxes  [x, y] of each box
 *   sides  the four lines round each box: top, bottom, left, right
 *   lines  { across, x, y, boxes }: the dot it starts from, and the one or two boxes beside it
 */
function makeBoard(picture) {
    const rows = picture.length;
    const cols = picture[0].length;
    const boxes = [];
    const numbers = new Map();
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
            if (picture[y][x] !== '.') continue;
            numbers.set(`${x},${y}`, boxes.length);
            boxes.push([x, y]);
        }
    }
    const sides = boxes.map(() => []);
    const lines = [];
    for (const across of [true, false]) {
        for (let y = 0; y <= rows; y++) {
            for (let x = 0; x <= cols; x++) {
                const beside = [across ? `${x},${y - 1}` : `${x - 1},${y}`, `${x},${y}`]
                    .map((at) => numbers.get(at)).filter((b) => b !== undefined);
                if (!beside.length || (across ? x === cols : y === rows)) continue;
                for (const b of beside) sides[b].push(lines.length);
                lines.push({ across, x, y, boxes: beside });
            }
        }
    }
    return { rows, cols, boxes, sides, lines };
}

const newPosition = (board) => ({
    lines: Array(board.lines.length).fill(0),
    boxes: Array(board.boxes.length).fill(0),
    turn: BLUE,
});

/** How many sides of a box are still to be drawn. */
const openSides = (board, pos, box) => board.sides[box].filter((l) => !pos.lines[l]).length;

/** The position after a line is drawn. Whoever closes a box goes again. */
function play(board, pos, line) {
    const next = { lines: pos.lines.slice(), boxes: pos.boxes.slice(), turn: pos.turn };
    next.lines[line] = pos.turn;
    const closed = board.lines[line].boxes.filter((b) => !openSides(board, next, b));
    for (const b of closed) next.boxes[b] = pos.turn;
    if (!closed.length) next.turn = -pos.turn;
    return next;
}

const countOf = (pos, side) => pos.boxes.filter((owner) => owner === side).length;
const isOver = (pos) => pos.boxes.every(Boolean);

/** Who has more boxes, or 0 if neither has. */
const winnerOf = (pos) => Math.sign(pos.boxes.reduce((sum, owner) => sum + owner, 0));

// ---------------------------------------------------------------------------
// The computer
//
// Most of a game goes by in lines that give nothing away. Once those run out,
// what is left falls into chains: runs of boxes that, once one is opened, can all
// be taken one after another. Whoever must open the first long chain usually
// loses, and a good player who is taking a chain leaves its last two boxes, so
// that the other side must take those and then open the next chain.
// ---------------------------------------------------------------------------

/** A position to try lines on: `open` counts the sides left to draw on each box. */
function sketchOf(board, pos) {
    return {
        board,
        drawn: pos.lines.map(Boolean),
        open: board.boxes.map((_, b) => openSides(board, pos, b)),
        left: countOf(pos, 0),
    };
}

const copyOf = (sketch) => ({ ...sketch, drawn: sketch.drawn.slice(), open: sketch.open.slice() });

/** Draws a line on a sketch. Returns how many boxes that closes. */
function mark(sketch, line) {
    let closed = 0;
    sketch.drawn[line] = true;
    for (const b of sketch.board.lines[line].boxes) if (--sketch.open[b] === 0) closed++;
    sketch.left -= closed;
    return closed;
}

/** Whether a line closes no box and leaves none with one side to go. */
const isSafe = ({ board, drawn, open }, line) => !drawn[line] && board.lines[line].boxes.every((b) => open[b] > 2);

/** An undrawn side of a box, other than `not`. */
const openLine = ({ board, drawn }, box, not) => board.sides[box].find((l) => !drawn[l] && l !== not);

/** The box on the other side of a line, if there is one. */
const beyond = ({ board }, line, box) => board.lines[line].boxes.find((b) => b !== box);

/**
 * For a box with one side left, the line that would leave the last of its chain to
 * the other side rather than take it: two boxes, or four if the chain is open at both
 * ends. Returns { line, cost }, or null if this is not the end of a chain.
 */
function leaveLast(sketch, box) {
    const { open } = sketch;
    const ends = (b) => b === undefined || open[b] > 2;
    const first = openLine(sketch, box);
    const second = beyond(sketch, first, box);
    if (second === undefined || open[second] !== 2) return null;
    const line = openLine(sketch, second, first);
    const third = beyond(sketch, line, second);
    if (ends(third)) return { line, cost: 2 };
    if (open[third] !== 2) return null;
    const fourth = beyond(sketch, openLine(sketch, third, line), third);
    return fourth !== undefined && open[fourth] === 1 ? { line, cost: 4 } : null;
}

/**
 * What to do about boxes ready to be closed: { take, leave }, or null if there are
 * none. Anything that is not the end of a chain is simply taken, so `leave` is only
 * offered when nothing else can be closed first.
 */
function findTake(sketch) {
    let end = null;
    for (let b = 0; b < sketch.open.length; b++) {
        if (sketch.open[b] !== 1) continue;
        const take = openLine(sketch, b);
        const leave = leaveLast(sketch, b);
        if (!leave) return { take, leave: null };
        end = end || { take, leave };
    }
    return end;
}

/** Closes every box that can be closed. Returns the lines drawn. */
function takeAll(sketch) {
    const lines = [];
    for (let found = findTake(sketch); found; found = findTake(sketch)) {
        lines.push(found.take);
        mark(sketch, found.take);
    }
    return lines;
}

/**
 * With no safe line left, one line to open each chain with: { line, size, ring },
 * the smallest chain first. `ring` is for one that joins up with itself.
 */
function openings(sketch) {
    const seen = new Set();
    const chains = [];
    sketch.board.lines.forEach((_, line) => {
        if (sketch.drawn[line] || seen.has(line)) return;
        const after = copyOf(sketch);
        mark(after, line);
        const lines = [line, ...takeAll(after)];
        for (const l of lines) seen.add(l);
        const size = sketch.left - after.left;
        // Opened in the middle, a chain of two cannot have its boxes left again.
        const middle = size === 2 && lines.find((l) => sketch.board.lines[l].boxes.every((b) => sketch.open[b] === 2)
            && sketch.board.lines[l].boxes.length === 2);
        chains.push({ line: middle || line, size, ring: size > 3 && lines.length === size });
    });
    return chains.sort((a, b) => a.size - b.size);
}

/**
 * About how many boxes ahead the other side ends up when one side must open these
 * chains. Each time it may take the whole chain and open the next, or leave the last
 * of it and never have to.
 */
function worthOf(chains) {
    return chains.reduceRight((rest, { size, ring }) => {
        const cost = ring ? 4 : 2;
        return size > 2 ? Math.max(size - rest, size - 2 * cost + rest) : size - rest;
    }, 0);
}

/** Whether leaving the end of a chain, at this cost, is better than taking it. */
function shouldLeave(sketch, cost) {
    const after = copyOf(sketch);
    takeAll(after);
    return worthOf(openings(after)) > cost;
}

/**
 * Plays a sketch out, trying safe lines in this order. Returns how far ahead whoever
 * is to play ends. If there were safe lines to begin with, it stops when they run out
 * and estimates the rest, which is far quicker and no weaker.
 */
function playOut(sketch, order) {
    let ahead = 0;
    let side = 1;
    let next = 0;
    while (sketch.left) {
        while (next < order.length && !isSafe(sketch, order[next])) next++; // and it never will be again
        const safe = next < order.length;
        const found = findTake(sketch);
        if (found && !(found.leave && !safe && shouldLeave(sketch, found.leave.cost))) {
            ahead += side * mark(sketch, found.take);
            continue;
        }
        if (found || safe) {
            mark(sketch, found ? found.leave.line : order[next]);
        } else {
            const chains = openings(sketch);
            if (order.length) return ahead - side * worthOf(chains);
            mark(sketch, chains[0].line);
        }
        side = -side;
    }
    return ahead;
}

function shuffled(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/**
 * The computer's line. `slip` is the share of turns it draws any line at all. With
 * `playouts` at 0 it takes what it can, avoids giving boxes away and otherwise opens
 * the smallest chain. Above 0 it plays the rest of the game out that many times for
 * each line worth considering, and draws the one that came out best.
 */
function bestLine(board, pos, { slip = 0, playouts = 0 }, random = Math.random) {
    const sketch = sketchOf(board, pos);
    const undrawn = shuffled(board.lines.map((_, l) => l).filter((l) => !sketch.drawn[l]), random);
    if (random() < slip) return undrawn[0];

    const found = findTake(sketch);
    if (found && (!found.leave || !playouts)) return found.take;
    const safe = undrawn.filter((l) => isSafe(sketch, l));
    const choices = found ? [found.take, found.leave.line]
        : safe.length ? safe : openings(sketch).map((chain) => chain.line);
    if (choices.length === 1 || !playouts) return choices[0];

    const rounds = safe.length ? playouts : 1; // without safe lines nothing is left to chance
    const totals = choices.map(() => 0);
    for (let n = 0; n < rounds; n++) {
        const order = shuffled(safe, random);
        choices.forEach((line, i) => {
            const after = copyOf(sketch);
            const closed = mark(after, line);
            totals[i] += closed ? closed + playOut(after, order) : -playOut(after, order);
        });
    }
    return choices[totals.indexOf(Math.max(...totals))];
}
