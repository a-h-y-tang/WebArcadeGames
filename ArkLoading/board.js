// Ark Loading: the rules, and the solver. Nothing here keeps any state.
//
// A room is made once from its plan. A position in it is { noah, crates }: the cell
// Noah stands on, and the cells of the crates in order. A cell is y * w + x.
//
// A plan is rows of equal width:
//   #  wall     (space)  floor     .  mark
//   $  crate    *  crate on a mark     @  Noah    +  Noah on a mark

const DIRS = ['up', 'right', 'down', 'left'];

function makeRoom(plan) {
    const w = plan[0].length;
    const h = plan.length;
    const cells = [...plan.join('')];
    const where = (marks) => cells.flatMap((ch, i) => (marks.includes(ch) ? [i] : []));
    const room = {
        w,
        h,
        step: { up: -w, right: 1, down: w, left: -1 },
        wall: cells.map((ch) => ch === '#'),
        marks: where('.*+'),
        start: { noah: where('@+')[0], crates: where('$*') },
    };
    room.floor = floorOf(room);
    room.dead = deadCells(room);
    return room;
}

/** The cells inside the walls. */
function floorOf({ start, step, wall }) {
    const found = [start.noah];
    const seen = new Set(found);
    for (const cell of found) {
        for (const dir of DIRS) {
            const next = cell + step[dir];
            if (!wall[next] && !seen.has(next)) {
                seen.add(next);
                found.push(next);
            }
        }
    }
    return found.sort((a, b) => a - b);
}

/** The cells from which a crate can never be pushed to any mark, corners above all. */
function deadCells({ floor, marks, step, wall }) {
    const alive = new Set(marks);
    for (const cell of alive) { // grows as it goes
        for (const dir of DIRS) {
            const from = cell - step[dir];
            if (!wall[from] && !wall[from - step[dir]]) alive.add(from);
        }
    }
    return new Set(floor.filter((cell) => !alive.has(cell)));
}

const isLoaded = (room, { crates }) => crates.every((cell) => room.marks.includes(cell));

/** The position after one step, or null if the way is blocked. `pushed` is where a pushed crate went. */
function stepFrom(room, { noah, crates }, dir) {
    const by = room.step[dir];
    const to = noah + by;
    if (room.wall[to]) return null;
    if (!crates.includes(to)) return { noah: to, crates, pushed: null };
    const beyond = to + by;
    if (room.wall[beyond] || crates.includes(beyond)) return null;
    const moved = crates.map((cell) => (cell === to ? beyond : cell)).sort((a, b) => a - b);
    return { noah: to, crates: moved, pushed: beyond };
}

/** The shortest walk to any cell for which `isThere` holds, without pushing, or null. */
function walkTo(room, { noah, crates }, isThere) {
    const cameBy = new Map([[noah, null]]);
    for (const cell of cameBy.keys()) { // grows as it goes
        if (isThere(cell)) {
            const way = [];
            for (let at = cell; cameBy.get(at); at -= room.step[cameBy.get(at)]) way.unshift(cameBy.get(at));
            return way;
        }
        for (const dir of DIRS) {
            const next = cell + room.step[dir];
            if (!room.wall[next] && !crates.includes(next) && !cameBy.has(next)) cameBy.set(next, dir);
        }
    }
    return null;
}

/**
 * The fewest steps that load the room, as directions, or null if it can no longer be
 * done. A breadth-first search over every position. The cells of a floor are numbered
 * from 0 and a set of crates is one bit for each, so a floor has at most 31 cells.
 */
function solve(room, { noah, crates }) {
    const { floor, marks, step, dead } = room;
    const n = floor.length;
    const numberOf = new Map(floor.map((cell, i) => [cell, i]));
    const bitsOf = (cells) => cells.reduce((bits, cell) => bits | (1 << numberOf.get(cell)), 0);
    const next = DIRS.map((dir) => floor.map((cell) => numberOf.get(cell + step[dir]) ?? -1));
    const deadBits = bitsOf([...dead]);
    const goal = bitsOf(marks);

    const setAt = [bitsOf(crates)]; // for each position reached: its crates,
    const noahAt = [numberOf.get(noah)]; // where Noah is,
    const from = [-1]; // the position before it
    const by = [-1]; // and the step between
    const seen = new Set([setAt[0] * 32 + noahAt[0]]);

    for (let i = 0; i < setAt.length; i++) {
        const set = setAt[i];
        if (set === goal) {
            const way = [];
            for (let at = i; from[at] >= 0; at = from[at]) way.unshift(DIRS[by[at]]);
            return way;
        }
        for (let d = 0; d < 4; d++) {
            const to = next[d][noahAt[i]];
            if (to < 0) continue;
            let after = set;
            if (set & (1 << to)) {
                const beyond = next[d][to];
                if (beyond < 0 || (set | deadBits) & (1 << beyond)) continue;
                after = set ^ (1 << to) ^ (1 << beyond);
            }
            const key = after * 32 + to;
            if (seen.has(key)) continue;
            seen.add(key);
            setAt.push(after);
            noahAt.push(to);
            from.push(i);
            by.push(d);
        }
    }
    return null;
}
