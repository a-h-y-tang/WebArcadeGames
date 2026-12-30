// Little Ships: the harbours and the rules. Nothing here touches the page.

const SIZE = 6;
const GATE_ROW = 2;     // the lead ship's row, with the gate at its right-hand end
const LEAD = 'X';

const MOVE_POINTS = 20;     // for each move of the aim
const EXTRA_COST = 5;       // for each move over the aim
const HINT_COST = 15;

// '.' is water, X the ship to bring out, and every other letter one ship. `aim`
// is the fewest moves a harbour can be cleared in; the tests check each one.
const HARBOURS = [
    {
        name: 'Two Ships by the Lake', aim: 3, sky: 'day', ref: 'Luke 5:2',
        verse: 'And saw two ships standing by the lake: but the fishermen were gone out of them, and were washing their nets.',
        rows: ['...EE.', '...D..', 'XX.D..', 'CCCB..', 'A..B..', 'A.....'],
    },
    {
        name: "Simon's Ship", aim: 5, sky: 'day', ref: 'Luke 5:3',
        verse: "And he entered into one of the ships, which was Simon's, and prayed him that he would thrust out a little from the land.",
        rows: ['..CD..', '..CD..', 'XXCDBA', '....BA', 'E.....', 'E.....'],
    },
    {
        name: 'The Deep Water', aim: 7, sky: 'day', ref: 'Luke 5:4',
        verse: 'Launch out into the deep, and let down your nets for a draught.',
        rows: ['E.AAC.', 'E...C.', 'E.XXC.', '......', '..D.BB', '..D...'],
    },
    {
        name: 'The Partners', aim: 9, sky: 'day', ref: 'Luke 5:7',
        verse: 'And they beckoned unto their partners, which were in the other ship, that they should come and help them.',
        rows: ['A...B.', 'A...BC', 'A.XXBC', '......', '..D.EE', 'FFD...'],
    },
    {
        name: 'Mending the Nets', aim: 11, sky: 'day', ref: 'Mark 1:19',
        verse: 'He saw James the son of Zebedee, and John his brother, who also were in the ship mending their nets.',
        rows: ['FFCCCB', '..ADEB', 'XXADEI', '.GH.EI', '.GH..I', '......'],
    },
    {
        name: 'A Small Ship Waiting', aim: 13, sky: 'day', ref: 'Mark 3:9',
        verse: 'And he spake to his disciples, that a small ship should wait on him because of the multitude, lest they should throng him.',
        rows: ['DDD.C.', '..H.C.', 'XXH.C.', '..AGEE', '..AGBB', '..FF..'],
    },
    {
        name: 'Teaching from the Ship', aim: 15, sky: 'dusk', ref: 'Mark 4:1',
        verse: 'He entered into a ship, and sat in the sea; and the whole multitude was by the sea on the land.',
        rows: ['.A..JH', '.AFFJH', 'GDXXJH', 'GDB...', 'IDB.CC', 'IEEE..'],
    },
    {
        name: 'The Coasts of Magdala', aim: 18, sky: 'dusk', ref: 'Matthew 15:39',
        verse: 'And he sent away the multitude, and took ship, and came into the coasts of Magdala.',
        rows: ['...GFF', '..AGDD', 'XXA..J', '..ABBJ', 'III..E', 'HHCCCE'],
    },
    {
        name: 'Boats from Tiberias', aim: 21, sky: 'dusk', ref: 'John 6:23',
        verse: 'There came other boats from Tiberias nigh unto the place where they did eat bread.',
        rows: ['GGHAA.', '..HF..', '.XXF..', '...FI.', '.CEEIB', '.CDDIB'],
    },
    {
        name: 'The Parts of Dalmanutha', aim: 24, sky: 'night', ref: 'Mark 8:10',
        verse: 'And straightway he entered into a ship with his disciples, and came into the parts of Dalmanutha.',
        rows: ['.CAAJJ', '.C.BE.', 'XX.BE.', '.IIIE.', '..FGGH', '..FDDH'],
    },
    {
        name: 'Over toward Capernaum', aim: 28, sky: 'night', ref: 'John 6:17',
        verse: 'And entered into a ship, and went over the sea toward Capernaum.',
        rows: ['AAKG..', '..KGFF', '.XXG.J', 'IICC.J', 'E...BB', 'EDDDHH'],
    },
    {
        name: 'Other Little Ships', aim: 33, sky: 'night', ref: 'Mark 4:36',
        verse: 'They took him even as he was in the ship. And there were also with him other little ships.',
        rows: ['...GFF', '...GJ.', 'XXBIJ.', '..BIHH', 'CAAADK', 'C.EEDK'],
    },
];

/** Ships as { id, r, c, len, across }, where r and c are the top or left end. */
function parseRows(rows) {
    const ships = new Map();
    rows.forEach((row, r) => [...row].forEach((id, c) => {
        if (id === '.') return;
        const ship = ships.get(id);
        if (!ship) {
            ships.set(id, { id, r, c, len: 1, across: false });
        } else {
            ship.len++;
            ship.across = r === ship.r;
        }
    }));
    return [...ships.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** The squares a ship lies on, as [row, column]. */
const squaresOf = ({ r, c, len, across }) => Array.from({ length: len }, (_, i) => (across ? [r, c + i] : [r + i, c]));

/** How many squares a ship can go back (left or up) and on (right or down). */
function roomFor(ships, ship) {
    const taken = new Set(ships.filter((s) => s !== ship).flatMap(squaresOf).map(([r, c]) => r * SIZE + c));
    const start = ship.across ? ship.c : ship.r;
    const isClear = (i) => i >= 0 && i < SIZE && !taken.has(ship.across ? ship.r * SIZE + i : i * SIZE + ship.c);
    let back = 0;
    let on = 0;
    while (isClear(start - back - 1)) back++;
    while (isClear(start + ship.len + on)) on++;
    return [back, on];
}

const isOut = (ships) => ships.some(({ id, c, len }) => id === LEAD && c + len === SIZE);

/**
 * A harbour in play. `moves` is every move made, as { id, by }. `dropped` holds
 * the moves given up by the last start over, so that it can be taken back.
 * `paid` is whether the hint for this position has been counted.
 */
const newBoard = (level) => ({ level, ships: parseRows(HARBOURS[level].rows), moves: [], dropped: null, hints: 0, paid: false });

function shift(ships, id, by) {
    const ship = ships.find((s) => s.id === id);
    if (ship.across) ship.c += by;
    else ship.r += by;
}

/**
 * Slides a ship `by` squares: less than 0 is left or up. One ship going any
 * distance is one move, however many slides it takes. Returns whether it could.
 */
function slide(board, id, by) {
    const ship = board.ships.find((s) => s.id === id);
    if (!ship || !Number.isInteger(by) || by === 0) return false;
    const [back, on] = roomFor(board.ships, ship);
    if (by < -back || by > on) return false;
    shift(board.ships, id, by);
    const last = board.moves.at(-1);
    if (last && last.id === id) {
        last.by += by;
        if (last.by === 0) board.moves.pop();
    } else {
        board.moves.push({ id, by });
    }
    board.dropped = null;
    board.paid = false;
    return true;
}

const canTakeBack = (board) => board.moves.length > 0 || board.dropped !== null;

/** Takes back the last move, or the last start over. Returns whether there was one. */
function takeBack(board) {
    if (!canTakeBack(board)) return false;
    if (board.moves.length) {
        const { id, by } = board.moves.pop();
        shift(board.ships, id, -by);
    } else {
        board.moves = board.dropped;
        board.moves.forEach(({ id, by }) => shift(board.ships, id, by));
    }
    board.dropped = null;
    board.paid = false;
    return true;
}

function startOver(board) {
    if (!board.moves.length) return false;
    board.dropped = board.moves;
    board.moves = [];
    board.ships = parseRows(HARBOURS[board.level].rows);
    board.paid = false;
    return true;
}

const mostPoints = (level) => HARBOURS[level].aim * MOVE_POINTS;

/** Points for a cleared harbour: at least half of what it is worth. */
function harbourPoints({ level, moves, hints }) {
    const most = mostPoints(level);
    const extra = Math.max(0, moves.length - HARBOURS[level].aim);
    return Math.max(most / 2, most - extra * EXTRA_COST - hints * HINT_COST);
}
