// Folds of Gilead: the rules. Nothing here touches the page; every function
// takes the field it works on. See DESIGN.md for the reasoning.

const COLS = 30;
const ROWS = 20;
const TILE = 24;                 // one cell, in the units sheep move in

const GROW_SPEED = 16;           // hurdle cells per second, at each end
const SIM_STEP = 1 / 120;        // seconds; the only size of step the rules see
const FLASH_TIME = 0.6;          // seconds a fallen hurdle stays in sight

const START_LIVES = 3;
const MAX_LIVES = 5;
const TOWNS_PER_LIFE = 3;        // a life back for every third town

const CELL_POINTS = 5;           // each cell closed off
const TOWN_POINTS = 250;         // x town number
const OVER_POINTS = 50;          // each whole percent past the goal
const DAYLIGHT = 90;             // seconds
const DAYLIGHT_POINTS = 10;      // each second left
const LIFE_POINTS = 1000;        // each life left after the last town

// Cell values. `kind` runs alongside the grid and says what to draw.
const OPEN = 0;
const SOLID = 1;
const PENDING = 2;

const KINDS = {
    ewe: { radius: 8, pace: 1 },
    lamb: { radius: 6, pace: 1.35 },
};

// The towns of Numbers 32:34-38. Things standing in a pasture are
// [kind, column, row, width, height]; no hurdle can be set on them, but one
// may end against them.
const TOWNS = [
    {
        name: 'Dibon', goal: 70, speed: 130, ewes: 2, lambs: 0, things: [],
        verse: 'We will build sheepfolds here for our cattle, and cities for our little ones.', ref: 'Numbers 32:16',
    },
    {
        name: 'Ataroth', goal: 75, speed: 140, ewes: 3, lambs: 0, things: [],
        verse: 'Build you cities for your little ones, and folds for your sheep.', ref: 'Numbers 32:24',
    },
    {
        name: 'Aroer', goal: 75, speed: 150, ewes: 3, lambs: 0,
        things: [['rock', 9, 6, 2, 2], ['rock', 19, 12, 2, 2]],
        verse: 'There was not one city too strong for us: the LORD our God delivered all unto us.', ref: 'Deuteronomy 2:36',
    },
    {
        name: 'Atroth-shophan', goal: 75, speed: 155, ewes: 4, lambs: 0, things: [],
        verse: 'But we ourselves will go ready armed before the children of Israel.', ref: 'Numbers 32:17',
    },
    {
        name: 'Jazer', goal: 75, speed: 155, ewes: 3, lambs: 1,
        things: [['rock', 14, 8, 2, 4]],
        verse: 'Behold, the place was a place for cattle.', ref: 'Numbers 32:1',
    },
    {
        name: 'Jogbehah', goal: 75, speed: 160, ewes: 3, lambs: 2,
        things: [['rock', 6, 4, 3, 1], ['rock', 21, 4, 3, 1], ['rock', 6, 15, 3, 1], ['rock', 21, 15, 3, 1]],
        verse: 'The mountains skipped like rams, and the little hills like lambs.', ref: 'Psalm 114:4',
    },
    {
        name: 'Beth-nimrah', goal: 80, speed: 165, ewes: 4, lambs: 1, things: [],
        verse: 'Beth-nimrah, and Beth-haran, fenced cities: and folds for sheep.', ref: 'Numbers 32:36',
    },
    {
        name: 'Beth-haran', goal: 75, speed: 165, ewes: 4, lambs: 2,
        things: [['pool', 12, 9, 6, 2]],
        verse: 'We are his people, and the sheep of his pasture.', ref: 'Psalm 100:3',
    },
    {
        name: 'Heshbon', goal: 75, speed: 170, ewes: 5, lambs: 1,
        things: [['pool', 6, 5, 4, 3], ['pool', 20, 12, 4, 3]],
        verse: 'And the children of Reuben built Heshbon, and Elealeh, and Kirjathaim.', ref: 'Numbers 32:37',
    },
    {
        name: 'Elealeh', goal: 80, speed: 170, ewes: 4, lambs: 2,
        things: [['rock', 10, 1, 1, 6], ['rock', 19, 13, 1, 6]],
        verse: 'We will not return unto our houses, until the children of Israel have inherited every man his inheritance.', ref: 'Numbers 32:18',
    },
    {
        name: 'Kiriathaim', goal: 80, speed: 175, ewes: 5, lambs: 2,
        things: [['rock', 7, 9, 2, 2], ['rock', 21, 9, 2, 2]],
        verse: 'The LORD is my shepherd; I shall not want.', ref: 'Psalm 23:1',
    },
    {
        name: 'Sibmah', goal: 80, speed: 180, ewes: 5, lambs: 3,
        things: [['vine', 5, 5, 5, 1], ['vine', 20, 5, 5, 1], ['vine', 5, 14, 5, 1], ['vine', 20, 14, 5, 1]],
        verse: 'Ye have not left your brethren these many days unto this day.', ref: 'Joshua 22:3',
    },
];

// ---------------------------------------------------------------------------
// The field
// ---------------------------------------------------------------------------

const inBounds = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS;
const isBorder = (c, r) => c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;

/** A town's pasture before any sheep are let in. `number` counts from 1. */
function emptyField(number) {
    const town = TOWNS[number - 1];
    const grid = [];
    const kind = [];
    for (let r = 0; r < ROWS; r++) {
        grid.push(Array.from({ length: COLS }, (_, c) => (isBorder(c, r) ? SOLID : OPEN)));
        kind.push(Array.from({ length: COLS }, (_, c) => (isBorder(c, r) ? 'border' : '')));
    }
    let size = (COLS - 2) * (ROWS - 2);
    for (const [what, c0, r0, w, h] of town.things) {
        for (let r = r0; r < r0 + h; r++) {
            for (let c = c0; c < c0 + w; c++) {
                grid[r][c] = SOLID;
                kind[r][c] = what;
                size -= 1;
            }
        }
    }
    return {
        number, goal: town.goal, grid, kind,
        size,                    // cells that were open at the start
        closed: 0,               // of those, how many are solid now
        sheep: [],
        wall: null,              // the hurdle going up, one at a time
        fallen: [],              // hurdles knocked down a moment ago
        time: 0,
        changes: 0,              // goes up whenever a cell changes
    };
}

function addSheep(field, kind, x, y, vx, vy) {
    const one = { kind, radius: KINDS[kind].radius, x, y, vx, vy };
    field.sheep.push(one);
    return one;
}

/** The pasture with its flock let in at random places, each in a cell of its own. */
function newField(number, random = Math.random) {
    const field = emptyField(number);
    const town = TOWNS[number - 1];
    const free = [];
    for (let r = 2; r < ROWS - 2; r++) {
        for (let c = 2; c < COLS - 2; c++) if (field.grid[r][c] === OPEN) free.push([c, r]);
    }
    const flock = [...Array(town.ewes).fill('ewe'), ...Array(town.lambs).fill('lamb')];
    for (const kind of flock) {
        const [[c, r]] = free.splice(Math.floor(random() * free.length), 1);
        const v = (town.speed * KINDS[kind].pace) / Math.SQRT2;
        addSheep(field, kind, (c + 0.5) * TILE, (r + 0.5) * TILE,
            random() < 0.5 ? -v : v, random() < 0.5 ? -v : v);
    }
    return field;
}

const percentClosed = (field) => (field.closed / field.size) * 100;

/** Every cell a sheep standing at (x, y) touches: at most four. */
function cellsUnder(x, y, radius) {
    const out = [];
    for (let r = Math.floor((y - radius) / TILE); r <= Math.floor((y + radius) / TILE); r++) {
        for (let c = Math.floor((x - radius) / TILE); c <= Math.floor((x + radius) / TILE); c++) out.push([c, r]);
    }
    return out;
}

const touches = (field, x, y, radius, value) =>
    cellsUnder(x, y, radius).some(([c, r]) => inBounds(c, r) && field.grid[r][c] === value);

// Each axis is tried by itself. A move into something solid is not made; the
// sheep turns instead, so it can never end up inside a wall.
function moveSheep(field, one, dt) {
    const x = one.x + one.vx * dt;
    if (touches(field, x, one.y, one.radius, SOLID)) one.vx = -one.vx;
    else one.x = x;
    const y = one.y + one.vy * dt;
    if (touches(field, one.x, y, one.radius, SOLID)) one.vy = -one.vy;
    else one.y = y;
}

// ---------------------------------------------------------------------------
// Hurdles
// ---------------------------------------------------------------------------

const isOpen = (field, c, r) => inBounds(c, r) && field.grid[r][c] === OPEN;

/** The cells a hurdle set here would cover, from end to end; none if it cannot be set. */
function reach(field, c, r, axis) {
    if (!isOpen(field, c, r)) return [];
    const [dc, dr] = axis === 'v' ? [0, 1] : [1, 0];
    let n = 0;
    while (isOpen(field, c - dc * (n + 1), r - dr * (n + 1))) n++;
    const cells = [];
    for (let i = -n; isOpen(field, c + dc * i, r + dr * i); i++) cells.push([c + dc * i, r + dr * i]);
    return cells;
}

/** Starts a hurdle. Refused while another is going up, off the grass, or on top of a sheep. */
function setHurdle(field, c, r, axis) {
    if (field.wall || !isOpen(field, c, r)) return false;
    const underfoot = field.sheep.some((s) => cellsUnder(s.x, s.y, s.radius).some(([a, b]) => a === c && b === r));
    if (underfoot) return false;
    const ways = axis === 'v' ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    field.grid[r][c] = PENDING;
    field.wall = { axis, wait: 0, cells: [[c, r]], ends: ways.map(([dc, dr]) => ({ c, r, dc, dr })) };
    return true;
}

const wallDone = (field) =>
    field.wall.ends.every((e) => !isOpen(field, e.c + e.dc, e.r + e.dr));

function growWall(field, dt) {
    const { wall } = field;
    wall.wait += dt;
    while (wall.wait >= 1 / GROW_SPEED) {
        wall.wait -= 1 / GROW_SPEED;
        for (const end of wall.ends) {
            if (!isOpen(field, end.c + end.dc, end.r + end.dr)) continue;
            end.c += end.dc;
            end.r += end.dr;
            field.grid[end.r][end.c] = PENDING;
            wall.cells.push([end.c, end.r]);
        }
    }
}

function dropWall(field) {
    for (const [c, r] of field.wall.cells) field.grid[r][c] = OPEN;
    field.fallen.push({ cells: field.wall.cells, axis: field.wall.axis, life: FLASH_TIME });
    field.wall = null;
}

/** Makes the hurdle solid and closes off every piece of pasture with no sheep in it. */
function finishWall(field) {
    const { cells, axis } = field.wall;
    for (const [c, r] of cells) {
        field.grid[r][c] = SOLID;
        field.kind[r][c] = axis === 'v' ? 'hurdle-v' : 'hurdle-h';
    }
    field.wall = null;
    const shut = emptyRegions(field);
    for (const [c, r] of shut) {
        field.grid[r][c] = SOLID;
        field.kind[r][c] = 'town';
    }
    field.closed += cells.length + shut.length;
    field.changes += 1;
    return shut;
}

/** The open cells that no sheep can walk to. */
function emptyRegions(field) {
    const reached = new Set();
    const queue = [];
    const visit = (c, r) => {
        const key = r * COLS + c;
        if (!isOpen(field, c, r) || reached.has(key)) return;
        reached.add(key);
        queue.push([c, r]);
    };
    for (const s of field.sheep) for (const [c, r] of cellsUnder(s.x, s.y, s.radius)) visit(c, r);
    while (queue.length) {
        const [c, r] = queue.pop();
        visit(c - 1, r);
        visit(c + 1, r);
        visit(c, r - 1);
        visit(c, r + 1);
    }
    const out = [];
    for (let r = 1; r < ROWS - 1; r++) {
        for (let c = 1; c < COLS - 1; c++) if (isOpen(field, c, r) && !reached.has(r * COLS + c)) out.push([c, r]);
    }
    return out;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/**
 * One step of the simulation. Returns null, or what happened to the hurdle:
 * { type: 'fell' } or { type: 'stood', shut: cells closed off, cleared }.
 */
function stepField(field, dt = SIM_STEP) {
    field.time += dt;
    for (const f of field.fallen) f.life -= dt;
    field.fallen = field.fallen.filter((f) => f.life > 0);
    for (const s of field.sheep) moveSheep(field, s, dt);
    if (!field.wall) return null;

    growWall(field, dt);
    // The hit is looked for after the growth, so a hurdle that grows into a
    // sheep falls just as one a sheep runs into does.
    if (field.sheep.some((s) => touches(field, s.x, s.y, s.radius, PENDING))) {
        dropWall(field);
        return { type: 'fell' };
    }
    if (!wallDone(field)) return null;
    const shut = finishWall(field);
    return { type: 'stood', shut, cleared: percentClosed(field) >= field.goal };
}

// ---------------------------------------------------------------------------
// Points
// ---------------------------------------------------------------------------

const daylightPoints = (field) => Math.max(0, Math.ceil(DAYLIGHT - field.time)) * DAYLIGHT_POINTS;

/** The points for finishing a town, part by part. */
function townPoints(field) {
    return {
        town: TOWN_POINTS * field.number,
        over: Math.floor(percentClosed(field) - field.goal) * OVER_POINTS,
        daylight: daylightPoints(field),
    };
}
