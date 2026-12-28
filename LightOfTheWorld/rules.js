// ---------------------------------------------------------------------------
// Light of the World: the boards and the rules of light. Nothing in this file
// touches the screen. See DESIGN.md.
// ---------------------------------------------------------------------------

// Board rows:
//   .  empty        #  wall        > < ^ v  a lamp, shining that way
//   / \  a mirror (the only piece that can be turned)
//   ( )  a prism, standing like / or \
//   r g b y c m  coloured glass    R G B Y C M W  a lampstand
// `par` is the fewest turns that solve the board (checked by the tests).
const LEVELS = [
    { name: 'Let There Be Light', ref: 'Genesis 1:3', par: 1,
      verse: 'Let there be light: and there was light.',
      tip: 'Turn the mirror so the light reaches the lampstand.',
      rows: [
          '......',
          '......',
          '>../..',
          '......',
          '...W..',
          '......',
      ] },
    { name: 'The Rainbow', ref: 'Genesis 9:13', par: 2,
      verse: 'I do set my bow in the cloud.',
      tip: 'A prism (gold) lets the light through and also turns it aside.',
      rows: [
          'W.....',
          '...W..',
          '......',
          '(../.<',
          '......',
          '/..\\..',
      ] },
    { name: 'The Pillar of Fire', ref: 'Exodus 13:21', par: 3,
      verse: 'By night in a pillar of fire, to give them light.',
      tip: 'Red glass makes the light red. A red lampstand needs red light.',
      rows: [
          'v.....',
          '...\\./',
          '..#...',
          '.....r',
          '...R..',
          '/..../',
      ] },
    { name: 'The Golden Lampstand', ref: 'Exodus 25:31', par: 3,
      verse: 'And thou shalt make a candlestick of pure gold.',
      tip: 'Glass keeps only its own colours. C is cyan: green and blue together.',
      rows: [
          '..B....',
          '..b....',
          'C..c../',
          '.....#.',
          '>.\\...)',
          '.......',
          '../...\\',
      ] },
    { name: 'The LORD Is My Light', ref: 'Psalm 27:1', par: 3,
      verse: 'The LORD is my light and my salvation; whom shall I fear?',
      tip: 'Not every mirror needs turning, and one is never used at all.',
      rows: [
          '...\\../',
          '....#..',
          '.Gy./..',
          '>...../',
          '....c..',
          '.......',
          '/..\\(.W',
      ] },
    { name: 'A Great Light', ref: 'Isaiah 9:2', par: 4,
      verse: 'The people that walked in darkness have seen a great light.',
      tip: 'Two lamps. Either one may light any lampstand.',
      rows: [
          '...Y\\./',
          '....m..',
          '......M',
          '\\...\\.<',
          '.#.y...',
          '\\.....<',
          '/..(W#.',
      ] },
    { name: 'Arise, Shine', ref: 'Isaiah 60:1', par: 4,
      verse: 'Arise, shine; for thy light is come.',
      tip: '',
      rows: [
          '...\\./..',
          '..#...#R',
          '.....r..',
          '\\..)m./.',
          './...\\./',
          ')....c.B',
          '........',
          'M.....^.',
      ] },
    { name: 'The Star in the East', ref: 'Matthew 2:9', par: 5,
      verse: 'And, lo, the star, which they saw in the east, went before them.',
      tip: '',
      rows: [
          '#GM..v..',
          '.gm.....',
          'W.)..../',
          '.y.#\\./.',
          '........',
          './../...',
          '../../(/',
          '........',
      ] },
    { name: 'A City on a Hill', ref: 'Matthew 5:14', par: 5,
      verse: 'A city that is set on an hill cannot be hid.',
      tip: '',
      rows: [
          '>.../..B',
          '.....R..',
          '.\\...\\..',
          '..#../.b',
          '....)..\\',
          '>..\\.#..',
          '.r..).bB',
          '././W...',
      ] },
    { name: 'Light of the World', ref: 'John 8:12', par: 6,
      verse: 'I am the light of the world.',
      tip: '',
      rows: [
          '\\y/...#.',
          '.Y..(./.',
          'm./../.#',
          '...\\./..',
          '....c.y.',
          '../....W',
          'R.....(/',
          '...^G.^.',
      ] },
    { name: 'The Damascus Road', ref: 'Acts 9:3', par: 6,
      verse: 'Suddenly there shined round about him a light from heaven.',
      tip: '',
      rows: [
          '#../.vR.',
          '......r.',
          '...\\.\\.R',
          '..M./..y',
          '#.......',
          'W./.\\.(\\',
          '/../....',
          'Bb).)m.<',
      ] },
    { name: 'No Need of the Sun', ref: 'Revelation 21:23', par: 7,
      verse: 'And the city had no need of the sun.',
      tip: '',
      rows: [
          'G.v.W../',
          'g..\\...\\',
          'y.......',
          '...\\...<',
          '(....cC.',
          '/..(.../',
          '..\\./...',
          'Bb.\\W..^',
      ] },
];

// Colours are 3-bit masks: red 1, green 2, blue 4.
const MASKS = { r: 1, g: 2, b: 4, y: 3, m: 5, c: 6, w: 7 };
const WHITE = MASKS.w;
const LETTER = { 1: 'R', 2: 'G', 3: 'Y', 4: 'B', 5: 'M', 6: 'C', 7: 'W' };

const LAMP_DIRS = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };

function makeCell(ch) {
    if (ch === '#') return { type: 'wall' };
    if (LAMP_DIRS[ch]) return { type: 'emitter', dir: LAMP_DIRS[ch] };
    if (ch === '/' || ch === '\\') return { type: 'mirror', orient: ch };
    if (ch === '(') return { type: 'splitter', orient: '/' };
    if (ch === ')') return { type: 'splitter', orient: '\\' };
    if (MASKS[ch]) return { type: 'filter', mask: MASKS[ch] };
    const mask = MASKS[ch.toLowerCase()];
    return mask ? { type: 'target', mask } : { type: 'empty' };
}

const parseBoard = rows => rows.map(row => [...row].map(makeCell));
const flip = orient => (orient === '/' ? '\\' : '/');

/** [x, y] of every cell of one type, in reading order. */
function cellsOf(g, type) {
    const out = [];
    g.forEach((row, y) => row.forEach((c, x) => { if (c.type === type) out.push([x, y]); }));
    return out;
}
const mirrorsOf = g => cellsOf(g, 'mirror');

/** The way light leaves a mirror. '/' runs bottom left to top right. */
const bounce = (orient, dx, dy) => (orient === '/' ? [-dy, -dx] : [dy, dx]);

/**
 * Follows the light from every lamp, one cell at a time and breadth first.
 *   segs  one piece per step: from cell (x, y) towards (x + dx, y + dy), with
 *         its colour, its `depth` (steps from the lamp), what it `hits` ('' for
 *         an open cell) and its `lane` (see below)
 *   lit   Map from "x,y" of each lit lampstand to the depth the light arrives
 * A ray already seen in the same cell, direction and colour is dropped, so a
 * ring of mirrors cannot go on for ever.
 */
function traceLight(g) {
    const segs = [];
    const lit = new Map();
    const seen = new Set();
    let rays = cellsOf(g, 'emitter').map(([x, y]) => [x, y, ...g[y][x].dir, WHITE]);
    for (let depth = 0; rays.length; depth++) {
        const next = [];
        for (const [x, y, dx, dy, color] of rays) {
            const key = ((((y * 64 + x) * 3 + dx + 1) * 3 + dy + 1) * 8) + color;
            if (seen.has(key)) continue;
            seen.add(key);
            const nx = x + dx;
            const ny = y + dy;
            const cell = g[ny] && g[ny][nx];
            const type = cell ? cell.type : 'edge';
            segs.push({ x, y, dx, dy, color, depth, hits: type === 'empty' ? '' : type, lane: 0 });
            if (type === 'empty') {
                next.push([nx, ny, dx, dy, color]);
            } else if (type === 'mirror') {
                next.push([nx, ny, ...bounce(cell.orient, dx, dy), color]);
            } else if (type === 'splitter') {
                next.push([nx, ny, dx, dy, color], [nx, ny, ...bounce(cell.orient, dx, dy), color]);
            } else if (type === 'filter') {
                if (color & cell.mask) next.push([nx, ny, dx, dy, color & cell.mask]);
            } else if (type === 'target' && cell.mask === color && !lit.has(`${nx},${ny}`)) {
                lit.set(`${nx},${ny}`, depth);
            }
        }
        rays = next;
    }
    setLanes(segs);
    return { segs, lit };
}

/** Different colours sharing one step get lanes -1..1, to be drawn side by side. */
function setLanes(segs) {
    const shared = new Map();
    for (const s of segs) {
        const key = `${2 * s.x + s.dx},${2 * s.y + s.dy}`;
        if (!shared.has(key)) shared.set(key, []);
        shared.get(key).push(s);
    }
    for (const group of shared.values()) {
        const colors = [...new Set(group.map(s => s.color))].sort((a, b) => a - b);
        if (colors.length < 2) continue;
        for (const s of group) s.lane = colors.indexOf(s.color) / (colors.length - 1) * 2 - 1;
    }
}

const isSolved = (g, light) => light.lit.size === cellsOf(g, 'target').length;

/**
 * The fewest mirrors to turn to solve board `g`, as a list of [x, y], or null
 * if nothing does. Tries every arrangement, those with fewer turns first; no
 * board has more than ten mirrors, so that is 1,024 at the very most.
 */
function solveBoard(g) {
    const mirrors = mirrorsOf(g);
    const work = g.map(row => row.map(c => ({ ...c })));
    const count = k => { let n = 0; for (; k; k >>= 1) n += k & 1; return n; };
    const sets = Array.from({ length: 1 << mirrors.length }, (_, k) => k).sort((a, b) => count(a) - count(b));
    for (const k of sets) {
        mirrors.forEach(([x, y], i) => {
            work[y][x].orient = k >> i & 1 ? flip(g[y][x].orient) : g[y][x].orient;
        });
        if (isSolved(work, traceLight(work))) return mirrors.filter((_, i) => k >> i & 1);
    }
    return null;
}

/** Three stars for par, two up to one and a half times par, one for solving it. */
function starsFor(used, par, usedHint) {
    const n = used <= par ? 3 : used <= Math.ceil(par * 1.5) ? 2 : 1;
    return usedHint ? Math.min(n, 2) : n;
}
