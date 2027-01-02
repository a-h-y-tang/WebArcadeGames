// 2048: the rules. Nothing here touches the page.
//
// A board is drawn as rows of text: "." is a place for a tile, "#" is a stone.
// The tiles are one flat list, row by row, with 0 for an empty place or a stone.

const DIRECTIONS = ['left', 'right', 'up', 'down'];

/** Reads a board's shape. `lines[dir]` are the runs of places tiles slide along, the far end first. */
function makeBoard(shape) {
    const rows = shape.length;
    const cols = shape[0].length;
    const isOpen = (at) => shape[Math.floor(at / cols)][at % cols] === '.';

    // Cuts one row or column of places into the runs between its stones.
    const cut = (places) => {
        const runs = [[]];
        for (const at of places) {
            if (isOpen(at)) runs[runs.length - 1].push(at);
            else runs.push([]);
        }
        return runs.filter((run) => run.length);
    };
    const count = (n) => Array.from({ length: n }, (_, i) => i);
    const left = count(rows).flatMap((r) => cut(count(cols).map((c) => r * cols + c)));
    const up = count(cols).flatMap((c) => cut(count(rows).map((r) => r * cols + c)));
    const back = (lines) => lines.map((line) => [...line].reverse());

    return {
        rows,
        cols,
        open: count(rows * cols).filter(isOpen),
        lines: { left, right: back(left), up, down: back(up) },
    };
}

/**
 * Slides every tile. Returns the new tiles, the points gained and where each
 * tile went, or null if nothing moved.
 */
function slide(board, cells, dir) {
    const next = cells.map(() => 0);
    const steps = [];
    let gained = 0;
    for (const line of board.lines[dir]) {
        let filled = 0;       // how many places of this line hold a tile now
        let joinable = false; // whether the last of them may still take another
        for (const from of line) {
            const value = cells[from];
            if (!value) continue;
            const joined = joinable && next[line[filled - 1]] === value;
            if (!joined) filled++;
            const to = line[filled - 1];
            next[to] = joined ? value * 2 : value;
            if (joined) gained += value * 2;
            joinable = !joined;
            steps.push({ from, to, value, joined });
        }
    }
    const moved = steps.some((s) => s.from !== s.to);
    return moved ? { cells: next, gained, steps } : null;
}

/** Where a new tile goes and what it is, or null if there is no room. `random` works like Math.random. */
function newTile(board, cells, random) {
    const empty = board.open.filter((at) => !cells[at]);
    if (!empty.length) return null;
    return { at: empty[Math.floor(random() * empty.length)], value: random() < 0.9 ? 2 : 4 };
}

function canMove(board, cells) {
    return DIRECTIONS.some((dir) => slide(board, cells, dir));
}
