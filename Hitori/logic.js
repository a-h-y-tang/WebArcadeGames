// ---------------------------------------------------------------------------
// Hitori — the rules, the reasoning solver behind the hints, and the puzzles.
//
// Nothing here touches the page. Every function takes a number grid and/or a
// grid of marks and returns a fresh answer, so the tests call them directly.
// ---------------------------------------------------------------------------

// What a cell can be marked as.
const WHITE = 0;    // no mark
const BLACK = 1;    // shaded
const CIRCLE = 2;   // the player is sure it stays white; still white to the rules

const keyOf = (r, c) => r + ',' + c;

function neighbours(n, r, c) {
    return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
        .filter(([y, x]) => y >= 0 && x >= 0 && y < n && x < n);
}

function blankShade(n) {
    return Array.from({ length: n }, () => new Array(n).fill(WHITE));
}

/** The other cells in the same row or column as (r, c), as [row, col, line name]. */
function linemates(n, r, c) {
    const out = [];
    for (let i = 0; i < n; i++) {
        if (i !== c) out.push([r, i, 'row']);
        if (i !== r) out.push([i, c, 'column']);
    }
    return out;
}

// ---------------------------------------------------------------------------
// The three rules
// ---------------------------------------------------------------------------

// Rule 1: among white cells, no number repeats in a row or column.
// Returns the "r,c" keys of the offenders.
function duplicateWhites(grid, shade) {
    const n = grid.length;
    const bad = new Set();
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (shade[r][c] === BLACK) continue;
            if (linemates(n, r, c).some(([y, x]) => shade[y][x] !== BLACK && grid[y][x] === grid[r][c])) {
                bad.add(keyOf(r, c));
            }
        }
    }
    return bad;
}

// Rule 2: no two shaded cells touch side to side.
function adjacentBlacks(shade) {
    const n = shade.length;
    const bad = new Set();
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (shade[r][c] === BLACK && neighbours(n, r, c).some(([y, x]) => shade[y][x] === BLACK)) {
                bad.add(keyOf(r, c));
            }
        }
    }
    return bad;
}

/** The separate groups of white cells, each a list of keys, largest first. */
function whiteGroups(shade) {
    const n = shade.length;
    const seen = blankShade(n);
    const groups = [];
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (shade[r][c] === BLACK || seen[r][c]) continue;
            const group = [];
            const stack = [[r, c]];
            seen[r][c] = 1;
            while (stack.length) {
                const [y, x] = stack.pop();
                group.push(keyOf(y, x));
                for (const [ny, nx] of neighbours(n, y, x)) {
                    if (seen[ny][nx] || shade[ny][nx] === BLACK) continue;
                    seen[ny][nx] = 1;
                    stack.push([ny, nx]);
                }
            }
            groups.push(group);
        }
    }
    return groups.sort((a, b) => b.length - a.length);
}

// Rule 3: the white cells are all joined up.
function whitesConnected(shade) {
    return whiteGroups(shade).length === 1;     // an all-black board has no group at all
}

/** White cells that are walled off from the largest white group. */
function cutOff(shade) {
    return new Set(whiteGroups(shade).slice(1).flat());
}

function isSolved(grid, shade) {
    return duplicateWhites(grid, shade).size === 0 &&
           adjacentBlacks(shade).size === 0 &&
           whitesConnected(shade);
}

// ---------------------------------------------------------------------------
// Reasoning. A step is one mark that must be right, given the marks so far:
//   { r, c, value: BLACK | CIRCLE, rule, why, from: [[r, c], ...] }
// `from` holds the cells that force it. Only CIRCLE means "known white" here;
// WHITE means "not known yet".
// ---------------------------------------------------------------------------

/** A step that follows from marks already made, or null. */
function plainStep(grid, m) {
    const n = grid.length;
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (m[r][c] !== WHITE) continue;
            const black = neighbours(n, r, c).find(([y, x]) => m[y][x] === BLACK);
            if (black) {
                return { r, c, value: CIRCLE, rule: 'beside', from: [black],
                    why: 'It touches a shaded cell, so it must stay white.' };
            }
        }
    }
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (m[r][c] !== WHITE) continue;
            const twin = linemates(n, r, c).find(([y, x]) => m[y][x] === CIRCLE && grid[y][x] === grid[r][c]);
            if (twin) {
                return { r, c, value: BLACK, rule: 'repeat', from: [twin],
                    why: `Its ${twin[2]} already has a ${grid[r][c]} that must stay white, so shade this one.` };
            }
        }
    }
    return null;
}

/** Patterns a player learns to spot: a pair, and a number either side of a cell. */
function patternStep(grid, m) {
    const n = grid.length;
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (m[r][c] !== WHITE) continue;
            for (const [a, b] of [[[r, c - 1], [r, c + 1]], [[r - 1, c], [r + 1, c]]]) {
                if (a[0] < 0 || a[1] < 0 || b[0] >= n || b[1] >= n) continue;
                if (grid[a[0]][a[1]] === grid[b[0]][b[1]]) {
                    return { r, c, value: CIRCLE, rule: 'between', from: [a, b],
                        why: `It sits between two ${grid[a[0]][a[1]]}s. One of them is shaded, so it stays white.` };
                }
            }
            const mates = linemates(n, r, c).filter(([y, x]) => grid[y][x] === grid[r][c]);
            for (const p of mates) {
                const q = mates.find((o) => o[2] === p[2] && Math.abs(o[0] - p[0]) + Math.abs(o[1] - p[1]) === 1);
                // One of a touching pair stays white. (r, c) must not be part of the pair.
                if (q) {
                    return { r, c, value: BLACK, rule: 'pair', from: [p, q],
                        why: `One of the two touching ${grid[r][c]}s in its ${p[2]} stays white, so shade this one.` };
                }
            }
        }
    }
    return null;
}

/** A cell whose shading would split the white cells. */
function joinStep(m) {
    const n = m.length;
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (m[r][c] !== WHITE) continue;
            const t = m.map((row) => row.slice());
            t[r][c] = BLACK;
            if (!whitesConnected(t)) {
                return { r, c, value: CIRCLE, rule: 'join', from: [],
                    why: 'Shading it would cut some white cells off from the rest, so it stays white.' };
            }
        }
    }
    return null;
}

/** What is already wrong with a set of marks, in words, or ''. */
function contradiction(grid, m) {
    const n = grid.length;
    if (adjacentBlacks(m).size) return 'two shaded cells would touch';
    for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
            if (m[r][c] !== CIRCLE) continue;
            const twin = linemates(n, r, c).find(([y, x]) => m[y][x] === CIRCLE && grid[y][x] === grid[r][c]);
            if (twin) return `a ${twin[2]} would keep two ${grid[r][c]}s`;
        }
    }
    return whitesConnected(m) ? '' : 'some white cells would be cut off';
}

/** Looking ahead: try a mark, follow the plain rules, and see whether they break. */
function aheadStep(grid, m) {
    const n = grid.length;
    for (const value of [BLACK, CIRCLE]) {
        for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
                if (m[r][c] !== WHITE) continue;
                const t = m.map((row) => row.slice());
                t[r][c] = value;
                let broken = contradiction(grid, t);
                for (let s; !broken && (s = plainStep(grid, t));) {
                    t[s.r][s.c] = s.value;
                    broken = contradiction(grid, t);
                }
                if (!broken) continue;
                return value === BLACK
                    ? { r, c, value: CIRCLE, rule: 'ahead', from: [],
                        why: `Try shading it and follow the rules: ${broken}. So it stays white.` }
                    : { r, c, value: BLACK, rule: 'ahead', from: [],
                        why: `Try leaving it white and follow the rules: ${broken}. So shade it.` };
            }
        }
    }
    return null;
}

/** The easiest mark that can be proved from the marks so far, or null. */
function nextStep(grid, m) {
    return plainStep(grid, m) || patternStep(grid, m) || joinStep(m) || aheadStep(grid, m);
}

/**
 * Solves a grid by reasoning alone. Every step is proved, so finishing also
 * proves the answer is the only one. Returns null if it gets stuck, otherwise
 * the answer and how many steps needed looking ahead.
 */
function solve(grid) {
    const m = blankShade(grid.length);
    let ahead = 0;
    for (let s; (s = nextStep(grid, m));) {
        m[s.r][s.c] = s.value;
        if (s.rule === 'ahead') ahead++;
    }
    if (m.some((row) => row.includes(WHITE))) return null;
    const shade = m.map((row) => row.map((v) => (v === BLACK ? BLACK : WHITE)));
    return isSolved(grid, shade) ? { shade, ahead } : null;
}

// ---------------------------------------------------------------------------
// The puzzles, easiest first. One digit per cell, rows split by spaces, and
// `a` is 10. In `answer` a 1 is a shaded cell. Each has exactly one answer.
// ---------------------------------------------------------------------------
const PUZZLES = [
    {
        level: 'Easy',
        grid: '24315 55525 33542 43251 55154',
        answer: '00000 10101 01000 00000 01010',
    },
    {
        level: 'Easy',
        grid: '32324 45132 31344 34531 43415',
        answer: '10010 00000 10101 00010 10000',
    },
    {
        level: 'Easy',
        grid: '135513 251663 214325 523651 564651 145236',
        answer: '101001 000100 101000 000010 100101 000000',
    },
    {
        level: 'Easy',
        grid: '123321 245163 111332 354516 412661 221134',
        answer: '010101 000000 101010 000100 010010 100100',
    },
    {
        level: 'Medium',
        grid: '6515642 6632256 7355261 7423773 2551713 4176125 5165433',
        answer: '1001000 0100101 0010000 1000101 0101000 0000100 0101001',
    },
    {
        level: 'Medium',
        grid: '7366175 4531674 3117626 4354227 1476353 5711763 5725134',
        answer: '0001010 1000000 0010100 0101010 0000001 0101000 1000101',
    },
    {
        level: 'Medium',
        grid: '61114352 51748613 72476871 73314416 47365218 14277868 24627835 26354343',
        answer: '01010100 00000010 10010100 00101010 00000000 01001001 10000100 00101001',
    },
    {
        level: 'Medium',
        grid: '78231834 57553842 43878216 67748121 41381744 52234387 76542423 34427258',
        answer: '00010100 10100010 00001000 01000100 10001001 00100100 10010010 00100100',
    },
    {
        level: 'Hard',
        grid: '368551227 295735276 644883112 243516745 437254659 456672393 799368468 985621134 918439368',
        answer: '000010100 101000010 010010100 000100010 100010000 000100100 010010001 000001000 101010010',
    },
    {
        level: 'Hard',
        grid: '151842968 968836741 911714276 811466395 537515658 369196951 245583179 744697586 695778112',
        answer: '001000001 100101000 010010010 001001000 100100010 010010101 001000000 010001001 000100100',
    },
    {
        level: 'Hard',
        grid: '692a73285a 3a92974113 549134a997 36746a7917 a199656728 7416a6323a 732687547a 4693917a87 97591423a6 8577981aa1',
        answer: '0010001001 1000100010 0010010100 0100001001 0010100000 0101001001 1000010000 0010100101 0001000000 1010001010',
    },
    {
        level: 'Hard',
        grid: '65a3413867 9255311a17 6538693715 53549a8471 a862579399 a775a26838 1741868526 81276a5aa2 721aa83254 298271a176',
        answer: '1000001001 0001010010 0100101000 0010000100 1001001001 0100100100 0001001001 0010010100 0101000000 1000010010',
    },
].map(({ level, grid, answer }) => {
    const parse = (text) => text.split(' ').map((row) => [...row].map((ch) => parseInt(ch, 36)));
    return { level, grid: parse(grid), solution: parse(answer) };
});
