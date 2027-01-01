// Gideon's Few: the boards and the rules of peg solitaire. Nothing here touches
// the page. A hole is known by its number in HOLES, counted along the rows.

const JAR_POINTS = 20;          // for each jar sent home
const CENTRE_POINTS = 100;      // if the last jar stands in the centre
const BACK_COST = 5;            // for each jump taken back
const HINT_COST = 15;

const HOLES = [];               // [row, column] of the 33 holes of the cross
const holeNumbers = new Map();
for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
        if ((r < 2 || r > 4) && (c < 2 || c > 4)) continue;
        holeNumbers.set(r * 7 + c, HOLES.length);
        HOLES.push([r, c]);
    }
}

/** The number of the hole at a row and column, or -1 if there is none. */
function holeAt(r, c) {
    if (r < 0 || r > 6 || c < 0 || c > 6) return -1;
    return holeNumbers.get(r * 7 + c) ?? -1;
}

const CENTRE = holeAt(3, 3);

/** Every jump the cross has room for: { from, over, to }. */
const JUMPS = HOLES.flatMap(([r, c], from) => [[0, 1], [1, 0], [0, -1], [-1, 0]]
    .map(([dr, dc]) => ({ from, over: holeAt(r + dr, c + dc), to: holeAt(r + 2 * dr, c + 2 * dc) }))
    .filter(({ to }) => to >= 0));

// The story of Gideon in order, Judges 6:11 to 7:3 (KJV). An o is a jar. The
// tests show that each board can be brought down to one jar in the centre.
const BOARDS = [
    {
        name: 'The Winepress', sky: 'day', ref: 'Judges 6:11',
        verse: 'Gideon threshed wheat by the winepress, to hide it from the Midianites.',
        rows: ['  ...  ', '  .o.  ', '..ooo..', '...o...', '...o...', '  ...  ', '  ...  '],
    },
    {
        name: 'Mighty Man of Valour', sky: 'day', ref: 'Judges 6:12',
        verse: 'The LORD is with thee, thou mighty man of valour.',
        rows: ['  ...  ', '  .o.  ', '...o...', '.ooooo.', '...o...', '  .o.  ', '  ...  '],
    },
    {
        name: 'The Oak in Ophrah', sky: 'day', ref: 'Judges 6:19',
        verse: 'And brought it out unto him under the oak, and presented it.',
        rows: ['  .o.  ', '  ooo  ', '.ooooo.', '...o...', '...o...', '  ...  ', '  ...  '],
    },
    {
        name: 'The LORD Is Peace', sky: 'dusk', ref: 'Judges 6:24',
        verse: 'Then Gideon built an altar there unto the LORD, and called it Jehovah-shalom.',
        rows: ['  ...  ', '  ...  ', '.......', '.ooooo.', '..ooo..', '  ooo  ', '  ooo  '],
    },
    {
        name: 'The Trumpet', sky: 'dusk', ref: 'Judges 6:34',
        verse: 'But the Spirit of the LORD came upon Gideon, and he blew a trumpet.',
        rows: ['  ...  ', '  ...  ', '....oo.', '.oooooo', '....oo.', '  ...  ', '  ...  '],
    },
    {
        name: 'Messengers', sky: 'dusk', ref: 'Judges 6:35',
        verse: 'And he sent messengers throughout all Manasseh.',
        rows: ['  .o.  ', '  .o.  ', '..ooo..', 'ooo.ooo', '..ooo..', '  .o.  ', '  .o.  '],
    },
    {
        name: 'The Fleece', sky: 'night', ref: 'Judges 6:37',
        verse: 'Behold, I will put a fleece of wool in the floor.',
        rows: ['  ...  ', '  ...  ', '.ooooo.', '.oo.oo.', '.ooooo.', '  ooo  ', '  ...  '],
    },
    {
        name: 'Dew on the Ground', sky: 'night', ref: 'Judges 6:40',
        verse: 'It was dry upon the fleece only, and there was dew on all the ground.',
        rows: ['  ...  ', '  ooo  ', '.ooooo.', '.oo.oo.', '.ooooo.', '  ooo  ', '  ...  '],
    },
    {
        name: 'The Hill of Moreh', sky: 'dawn', ref: 'Judges 7:1',
        verse: 'By the hill of Moreh, in the valley.',
        rows: ['  ...  ', '  .o.  ', '..ooo..', '.ooooo.', 'ooooooo', '  ...  ', '  ...  '],
    },
    {
        name: 'The Well of Harod', sky: 'dawn', ref: 'Judges 7:1',
        verse: 'Gideon, and all the people that were with him, rose up early, and pitched beside the well of Harod.',
        rows: ['  .o.  ', '  ooo  ', '.ooooo.', 'ooo.ooo', '.ooooo.', '  ooo  ', '  .o.  '],
    },
    {
        name: 'Too Many', sky: 'dawn', ref: 'Judges 7:2',
        verse: 'The people that are with thee are too many for me to give the Midianites into their hands.',
        rows: ['  .o.  ', '  ooo  ', 'ooooooo', 'ooo.ooo', 'ooooooo', '  ooo  ', '  .o.  '],
    },
    {
        name: 'The Whole Camp', sky: 'day', ref: 'Judges 7:3',
        verse: 'And there returned of the people twenty and two thousand; and there remained ten thousand.',
        rows: ['  ooo  ', '  ooo  ', 'ooooooo', 'ooo.ooo', 'ooooooo', '  ooo  ', '  ooo  '],
    },
];

const jarsOf = (level) => HOLES.map(([r, c]) => BOARDS[level].rows[r][c] === 'o');
const count = (jars) => jars.filter(Boolean).length;
const JAR_COUNTS = BOARDS.map((_, level) => count(jarsOf(level)));

/** `back` and `hints` count towards the score. `paid`: this position's hint is counted already. */
const newBoard = (level) => ({ level, jars: jarsOf(level), jumps: [], back: 0, hints: 0, paid: false });

const jarsLeft = (board) => count(board.jars);
const canJump = ({ jars }, { from, over, to }) => jars[from] && jars[over] && !jars[to];
const allJumps = (board) => JUMPS.filter((jump) => canJump(board, jump));

/** Jumps if the rules allow it. Returns the jump, or null. */
function makeJump(board, from, to) {
    const jump = JUMPS.find((j) => j.from === from && j.to === to);
    if (!jump || !canJump(board, jump)) return null;
    board.jars[jump.from] = board.jars[jump.over] = false;
    board.jars[jump.to] = true;
    board.jumps.push(jump);
    return jump;
}

function undoLast(board) {
    const jump = board.jumps.pop();
    if (!jump) return null;
    board.jars[jump.from] = board.jars[jump.over] = true;
    board.jars[jump.to] = false;
    return jump;
}

/** Undoes the last jump and counts it. Returns the jump, or null. */
function takeBack(board) {
    const jump = undoLast(board);
    if (jump) board.back++;
    return jump;
}

function startOver(board) {
    while (takeBack(board));
}

/** What a cleared board earns. However much help, the jars give at least half. */
function boardPoints({ level, jars, back, hints }) {
    const full = (JAR_COUNTS[level] - 1) * JAR_POINTS;
    return Math.max(full / 2, full - back * BACK_COST - hints * HINT_COST) + (jars[CENTRE] ? CENTRE_POINTS : 0);
}

const mostPoints = (level) => (JAR_COUNTS[level] - 1) * JAR_POINTS + CENTRE_POINTS;
