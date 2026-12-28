// Lamp unto My Feet (Psalm 119:105): the boards and the rules of light. Nothing
// in this file touches the page. See DESIGN.md.
//
// The genre's names are kept in the code: the `emitter` is the great lamp, the
// `beam` its light, a `target` is a clay lamp to be lit, a `mine` a dark pit.

const COLS = 10;
const ROWS = 8;
const TILE = 60;

// Direction indices: 0 = East, 1 = South, 2 = West, 3 = North.
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// A diagonal mirror maps each incoming direction to an outgoing one.
const SLASH = [3, 2, 1, 0];      // '/'  : E->N  S->W  W->S  N->E
const BACKSLASH = [1, 0, 3, 2];  // '\'  : E->S  S->E  W->N  N->W

// Board rows, one character per cell:
//   .  empty          #  wall             T  clay lamp        *  dark pit
//   >  < ^ v  the great lamp, shining that way
//   /  \  a mirror that can be turned
//   A  B  a splitter that can be turned, standing like '/' or '\'
//   (  )  a fixed mirror, standing like '/' or '\'
//
// `par` is the fewest turns that solve the board; the tests check every one.
// Verses are from the King James Version.
const LEVELS = [
    { name: 'A Lamp to My Feet', ref: 'Psalm 119:105', par: 1,
      verse: 'Thy word is a lamp unto my feet, and a light unto my path.',
      tip: 'Click the mirror to turn it, and send the light to the clay lamp.',
      rows: [
          '..........',
          '..........',
          '..>..../..',
          '..........',
          '..........',
          '.......T..',
          '..........',
          '..........',
      ] },
    { name: 'Turn Again', ref: 'Psalm 80:3', par: 2,
      verse: 'Turn us again, O God, and cause thy face to shine; and we shall be saved.',
      tip: 'A lamp lets the light pass on. Walls stop it.',
      rows: [
          '..........',
          '>......./.',
          '..........',
          '..........',
          '....##....',
          '..........',
          '..T.....\\.',
          '..........',
      ] },
    { name: 'The Narrow Way', ref: 'Matthew 7:14', par: 2,
      verse: 'Strait is the gate, and narrow is the way, which leadeth unto life, and few there be that find it.',
      tip: 'Keep the light out of the dark pits, even once every lamp is lit.',
      rows: [
          '..........',
          '.......*..',
          '..........',
          '>..T.../..',
          '..........',
          '..........',
          '..T....\\..',
          '..........',
      ] },
    { name: 'Two Paths', ref: 'Psalm 1:6', par: 2,
      verse: 'For the LORD knoweth the way of the righteous: but the way of the ungodly shall perish.',
      tip: 'Dashed blue glass parts the light: some goes on, some turns aside.',
      rows: [
          '....T.....',
          '..........',
          '..........',
          '>...B.../.',
          '..........',
          '..........',
          '....*...T.',
          '..........',
      ] },
    { name: 'The Winding Road', ref: 'Isaiah 42:16', par: 3,
      verse: 'I will make darkness light before them, and crooked things straight.',
      rows: [
          '>......./.',
          '.T........',
          '....##....',
          '..........',
          './...T..\\.',
          '..........',
          '.*........',
          '..........',
      ] },
    { name: 'Three Lamps', ref: 'Judges 7:20', par: 2,
      verse: 'And the three companies blew the trumpets, and brake the pitchers, and held the lamps in their left hands.',
      rows: [
          '......T...',
          '...T......',
          '..........',
          '>..B..B..T',
          '..........',
          '..........',
          '...*..*...',
          '..........',
      ] },
    { name: 'The Wilderness', ref: 'Nehemiah 9:19', par: 3,
      verse: 'The pillar of fire by night, to shew them light, and the way wherein they should go.',
      tip: 'Amber mirrors are fixed and cannot be turned.',
      rows: [
          '..........',
          '...T..)...',
          '..........',
          '......T...',
          '*.\\..T..#.',
          '..........',
          '>.B...\\...',
          '......*...',
      ] },
    { name: 'Let Your Light Shine', ref: 'Matthew 5:16', par: 3,
      verse: 'Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.',
      rows: [
          '>...A.../.',
          '..........',
          '....T.....',
          '.*......T.',
          '..........',
          '....A..T(.',
          '.*........',
          '..../..T#.',
      ] },
    { name: 'A City on a Hill', ref: 'Matthew 5:14', par: 3,
      verse: 'Ye are the light of the world. A city that is set on an hill cannot be hid.',
      rows: [
          'v....#....',
          '..........',
          '.........*',
          '....T.../.',
          '...#......',
          './T.....\\.',
          '.T.......*',
          '//........',
      ] },
    { name: 'Oil in Their Vessels', ref: 'Matthew 25:4', par: 4,
      verse: 'But the wise took oil in their vessels with their lamps.',
      rows: [
          '......*...',
          '......*...',
          '>A..../...',
          '......T#..',
          '...#T...T.',
          '..../T\\...',
          '.\\....../.',
          '..........',
      ] },
    { name: 'The Lamp of God', ref: '1 Samuel 3:3', par: 4,
      verse: 'And ere the lamp of God went out in the temple of the LORD, where the ark of God was, and Samuel was laid down to sleep.',
      rows: [
          '..........',
          '\\......\\..',
          '.T/*......',
          '....#.....',
          '..T....T..',
          '..\\....A.<',
          '..*......#',
          '/........T',
      ] },
    { name: 'Light in the Darkness', ref: 'Psalm 112:4', par: 4,
      verse: 'Unto the upright there ariseth light in the darkness.',
      rows: [
          '.....A../.',
          '.......*..',
          '....\\T../.',
          '.#........',
          '....T..*..',
          '>...A../..',
          '..T..\\....',
          '#......T..',
      ] },
    { name: 'The Shining Path', ref: 'Proverbs 4:18', par: 5,
      verse: 'But the path of the just is as the shining light, that shineth more and more unto the perfect day.',
      rows: [
          '...v..#...',
          '.\\...\\*...',
          '*.......\\T',
          '.........#',
          '..#.....T.',
          '..\\/TBT./.',
          './.....T..',
          '........*.',
      ] },
    { name: 'Walk in the Light', ref: '1 John 1:7', par: 5,
      verse: 'But if we walk in the light, as he is in the light, we have fellowship one with another.',
      rows: [
          '...v...*..',
          '#T........',
          '*..B...\\..',
          '......#...',
          '..../....#',
          '..*/T.T./.',
          './.....BT.',
          '....T...\\.',
      ] },
    { name: 'Until the Day Dawn', ref: '2 Peter 1:19', par: 6,
      verse: 'As unto a light that shineth in a dark place, until the day dawn, and the day star arise in your hearts.',
      rows: [
          '...T./*...',
          '.....T....',
          '.T.\\...\\..',
          '....#T....',
          '#/...A...*',
          '......./T.',
          '>..A.\\..\\.',
          '..#..*....',
      ] },
    { name: 'No Night There', ref: 'Revelation 22:5', par: 6,
      verse: 'And there shall be no night there; and they need no candle, neither light of the sun; for the Lord God giveth them light.',
      rows: [
          'T..*......',
          '\\.TBT.T\\##',
          '......#T..',
          '..\\\\.../.<',
          '.B../....T',
          '.......*..',
          '..A.\\..*..',
          '.......*..',
      ] },
];

function cellFromChar(ch) {
    switch (ch) {
        case '#': return { kind: 'wall' };
        case '>': return { kind: 'emitter', dir: 0 };
        case 'v': return { kind: 'emitter', dir: 1 };
        case '<': return { kind: 'emitter', dir: 2 };
        case '^': return { kind: 'emitter', dir: 3 };
        case '/': return { kind: 'mirror', state: 0 };
        case '\\': return { kind: 'mirror', state: 1 };
        case 'A': return { kind: 'splitter', state: 0 };
        case 'B': return { kind: 'splitter', state: 1 };
        case '(': return { kind: 'mirror', state: 0, fixed: true };
        case ')': return { kind: 'mirror', state: 1, fixed: true };
        case 'T': return { kind: 'target', lit: false };
        case '*': return { kind: 'mine' };
        default: return { kind: 'empty' };
    }
}

const parseLevel = (lv) => lv.rows.map((row) => [...row].map(cellFromChar));

const isTurnable = (cell) => Boolean(cell) && (cell.kind === 'mirror' || cell.kind === 'splitter') && !cell.fixed;

/** [c, r] of every mirror and splitter that can be turned, in reading order. */
function devicesOf(board) {
    const list = [];
    board.forEach((row, r) => row.forEach((cell, c) => { if (isTurnable(cell)) list.push([c, r]); }));
    return list;
}

const centre = (c, r) => ({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE });

function countTargets(board) {
    let total = 0;
    for (const row of board) for (const cell of row) if (cell.kind === 'target') total++;
    return total;
}

// Walk the beam from the emitter, collecting the segments to draw and the
// targets it passes through. Splitters push a second beam onto the stack; the
// `seen` set makes a mirror loop terminate instead of spinning forever. Pure:
// it reads the board but never changes it.
function traceBeam(board = grid) {
    const segments = [];
    const lit = new Set();
    const seen = new Set();
    let hitMine = false;
    const stack = [];

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const cell = board[r][c];
            if (cell.kind !== 'emitter') continue;
            const [dx, dy] = DIRS[cell.dir];
            stack.push({ c: c + dx, r: r + dy, d: cell.dir, from: centre(c, r) });
        }
    }

    while (stack.length) {
        const branch = stack.pop();
        let { c, r, d } = branch;
        let start = branch.from;   // where the current straight run began
        let last = branch.from;    // last point the beam actually reached
        const flush = (to) => {
            if (to.x !== start.x || to.y !== start.y) {
                segments.push({ x1: start.x, y1: start.y, x2: to.x, y2: to.y });
            }
        };

        for (;;) {
            const [dx, dy] = DIRS[d];
            if (c < 0 || r < 0 || c >= COLS || r >= ROWS) {
                // Run half a cell past the edge so the beam visibly leaves.
                flush({ x: last.x + dx * TILE / 2, y: last.y + dy * TILE / 2 });
                break;
            }
            const key = `${c},${r},${d}`;
            if (seen.has(key)) {
                flush(last);
                break;
            }
            seen.add(key);

            const cell = board[r][c];
            const mid = centre(c, r);

            if (cell.kind === 'wall' || cell.kind === 'emitter') {
                flush({ x: mid.x - dx * TILE / 2, y: mid.y - dy * TILE / 2 });
                break;
            }

            last = mid;

            if (cell.kind === 'mine') {
                flush(mid);
                hitMine = true;
                break;
            }
            if (cell.kind === 'target') lit.add(`${c},${r}`);

            if (cell.kind === 'mirror') {
                const turned = (cell.state === 0 ? SLASH : BACKSLASH)[d];
                if (turned !== d) {
                    flush(mid);
                    start = mid;
                }
                d = turned;
            } else if (cell.kind === 'splitter') {
                const rd = (cell.state === 0 ? SLASH : BACKSLASH)[d];
                stack.push({ c: c + DIRS[rd][0], r: r + DIRS[rd][1], d: rd, from: mid });
            }

            c += DIRS[d][0];
            r += DIRS[d][1];
        }
    }

    const targets = countTargets(board);
    return { segments, lit, litCount: lit.size, targets, hitMine };
}

const isSolved = (traced) => traced.targets > 0 && traced.litCount === traced.targets && !traced.hitMine;

/**
 * The shortest way to solve a board as it stands: [c, r] of each device to turn.
 * No board has more than ten devices, so every combination can be tried, those
 * with the fewest turns first. Null if nothing works. The board is not changed.
 */
function fewestTurns(board) {
    const copy = board.map((row) => row.map((cell) => ({ ...cell })));
    const devices = devicesOf(copy);
    const flip = ([c, r]) => { copy[r][c].state = 1 - copy[r][c].state; };

    /** Turns `left` more devices, starting at `from`; returns those turned. */
    const search = (from, left) => {
        if (left === 0) return isSolved(traceBeam(copy)) ? [] : null;
        for (let i = from; i <= devices.length - left; i++) {
            flip(devices[i]);
            const rest = search(i + 1, left - 1);
            flip(devices[i]);
            if (rest) return [devices[i], ...rest];
        }
        return null;
    };
    for (let turns = 0; turns <= devices.length; turns++) {
        const found = search(0, turns);
        if (found) return found;
    }
    return null;
}

/** What a board adds to a journey. */
const boardPoints = (moves, par, hints) => Math.max(10, 100 - 10 * Math.max(0, moves - par) - 20 * hints);
