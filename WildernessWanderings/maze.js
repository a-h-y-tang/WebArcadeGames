// Wilderness Wanderings: carving mazes and finding the way through them.
//
// A maze is an array of rows of cells, each { walls: [top, right, bottom, left] }.
// Nothing here knows about the game in hand.

let random = Math.random; // the tests put a seeded one here

const MOVES = {
    ArrowUp: { dx: 0, dy: -1, wall: 0 },
    ArrowRight: { dx: 1, dy: 0, wall: 1 },
    ArrowDown: { dx: 0, dy: 1, wall: 2 },
    ArrowLeft: { dx: -1, dy: 0, wall: 3 },
};
const WAYS = Object.keys(MOVES);
const OPPOSITE = { ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp', ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' };

function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

const cellBeside = ({ x, y }, way) => ({ x: x + MOVES[way].dx, y: y + MOVES[way].dy });

function openWall(grid, from, way) {
    const to = cellBeside(from, way);
    grid[from.y][from.x].walls[MOVES[way].wall] = false;
    grid[to.y][to.x].walls[MOVES[OPPOSITE[way]].wall] = false;
}

/** The ways out of a cell. The outer walls are never opened, so all lead inside. */
const waysFrom = (grid, { x, y }) => WAYS.filter((way) => !grid[y][x].walls[MOVES[way].wall]);

/** A maze in which every cell can be reached. `loops` is the share of dead ends opened up. */
function makeMaze(cols, rows, loops = 0) {
    const grid = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ walls: [true, true, true, true] })));
    const inside = ({ x, y }) => x >= 0 && x < cols && y >= 0 && y < rows;

    const isNew = (c) => inside(c) && grid[c.y][c.x].walls.every(Boolean);
    const path = [{ x: 0, y: 0 }];
    while (path.length) {
        const here = path[path.length - 1];
        const way = shuffle(WAYS).find((w) => isNew(cellBeside(here, w)));
        if (way) {
            openWall(grid, here, way);
            path.push(cellBeside(here, way));
        } else {
            path.pop();
        }
    }

    for (const end of deadEnds(grid)) {
        if (random() >= loops) continue;
        const [known] = waysFrom(grid, end);
        const way = shuffle(WAYS).find((w) => w !== known && inside(cellBeside(end, w)));
        if (way) openWall(grid, end, way);
    }
    return grid;
}

function deadEnds(grid) {
    const ends = [];
    grid.forEach((row, y) => row.forEach((_, x) => {
        if (waysFrom(grid, { x, y }).length === 1) ends.push({ x, y });
    }));
    return ends;
}

/** Steps from one cell to every other, as rows of numbers; -1 where there is no way. */
function distances(grid, from) {
    const steps = grid.map((row) => row.map(() => -1));
    steps[from.y][from.x] = 0;
    const queue = [from];
    for (const here of queue) { // it grows as it is read
        for (const way of waysFrom(grid, here)) {
            const next = cellBeside(here, way);
            if (steps[next.y][next.x] >= 0) continue;
            steps[next.y][next.x] = steps[here.y][here.x] + 1;
            queue.push(next);
        }
    }
    return steps;
}

/** The shortest route between two cells, as a list of ways. */
function routeBetween(grid, from, to) {
    const steps = distances(grid, to);
    const route = [];
    let here = from;
    while (steps[here.y][here.x] > 0) {
        const left = steps[here.y][here.x];
        const way = waysFrom(grid, here).find((w) => {
            const next = cellBeside(here, w);
            return steps[next.y][next.x] === left - 1;
        });
        route.push(way);
        here = cellBeside(here, way);
    }
    return route;
}
