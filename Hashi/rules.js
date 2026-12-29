// Knit Together: the boards, the rules, the solver and the points. Nothing here
// touches the page.
//
// A board is a list of houses { r, c, need } and the pairs of houses that can be
// joined. What the player has done is an array of cords, one count for each pair.

// Each map is square. A digit is a house and the cords it needs; `most` is how many
// two houses can share. Every board has exactly one answer, which the tests prove.
const LEVELS = [
    {
        name: 'Of One Heart', ref: 'Acts 4:32', most: 2,
        verse: 'And the multitude of them that believed were of one heart and of one soul.',
        tip: 'Click a house, then one it faces, to tie a cord. Each needs as many cords as its number.',
        map: [
            '2...2',
            '.....',
            '.....',
            '.....',
            '2...2',
        ],
    },
    {
        name: 'Dwelling Together', ref: 'Psalm 133:1', most: 2,
        verse: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!',
        tip: 'Click between two houses to add a cord. After two, the next click clears them.',
        map: [
            '2....',
            '....1',
            '4.4..',
            '.....',
            '..3.2',
        ],
    },
    {
        name: 'House to House', ref: 'Acts 2:46', most: 2,
        verse: 'Breaking bread from house to house, did eat their meat with gladness and singleness of heart.',
        tip: 'Cords cannot cross.',
        map: [
            '2..4..',
            '.1...2',
            '......',
            '.4.4.3',
            '......',
            '.2....',
        ],
    },
    {
        name: 'Two Are Better', ref: 'Ecclesiastes 4:9', most: 2,
        verse: 'Two are better than one; because they have a good reward for their labour.',
        tip: 'All the houses must be joined into one.',
        map: [
            '.2.3.1',
            '......',
            '4..5.3',
            '......',
            '2....1',
            '.1.2..',
        ],
    },
    {
        name: 'Love One Another', ref: 'John 13:34', most: 2,
        verse: 'As I have loved you, that ye also love one another.',
        map: [
            '.1...2.',
            '2..1..1',
            '.......',
            '4....4.',
            '.......',
            '.1...2.',
            '2..3..3',
        ],
    },
    {
        name: 'Burdens Shared', ref: 'Galatians 6:2', most: 2,
        verse: 'Bear ye one another’s burdens, and so fulfil the law of Christ.',
        map: [
            '..3...2',
            '1..2.2.',
            '..2.1.3',
            '.......',
            '4..2.1.',
            '.......',
            '4...4.3',
        ],
    },
    {
        name: 'The Bond of Peace', ref: 'Ephesians 4:3', most: 2,
        verse: 'Endeavouring to keep the unity of the Spirit in the bond of peace.',
        map: [
            '.2..3..2',
            '2....2..',
            '........',
            '.2...3..',
            '2.2.4..2',
            '........',
            '1....1..',
            '.2..4..2',
        ],
    },
    {
        name: 'Many Members', ref: 'Romans 12:5', most: 2,
        verse: 'So we, being many, are one body in Christ, and every one members one of another.',
        map: [
            '2.2..2..',
            '.2.1...1',
            '..2..3..',
            '........',
            '2.2..3..',
            '........',
            '.3.4.5.3',
            '2.3.2...',
        ],
    },
    {
        name: 'A Threefold Cord', ref: 'Ecclesiastes 4:12', most: 3,
        verse: 'And a threefold cord is not quickly broken.',
        tip: 'From here on, two houses can share three cords.',
        map: [
            '.1..2..',
            '2..1..2',
            '.3..2..',
            '.......',
            '.3....4',
            '.......',
            '2..4..4',
        ],
    },
    {
        name: 'Every Joint', ref: 'Ephesians 4:16', most: 3,
        verse: 'The whole body fitly joined together and compacted by that which every joint supplieth.',
        map: [
            '.3.4.3.3',
            '1.......',
            '........',
            '.1..2..4',
            '4..4.3..',
            '........',
            '.3...6.2',
            '4...3...',
        ],
    },
    {
        name: 'That They May Be One', ref: 'John 17:21', most: 3,
        verse: 'That they all may be one; as thou, Father, art in me, and I in thee.',
        map: [
            '5..2.....',
            '.3..4.5.4',
            '.........',
            '4.....1..',
            '..2.3...5',
            '.5.3..4..',
            '.........',
            '.3.1....2',
            '2.3...3..',
        ],
    },
    {
        name: 'Knit Together', ref: 'Colossians 2:2', most: 3,
        verse: 'That their hearts might be comforted, being knit together in love.',
        map: [
            '3.3.5..4.',
            '.........',
            '.3..8.3..',
            '4......2.',
            '.3.4..5.3',
            '6......3.',
            '.3..5....',
            '3..3..3.2',
            '.3..5..4.',
        ],
    },
];

const BOARD_POINTS = 100;
const EXTRA_MOVE_COST = 2;
const HINT_COST = 20;
const LEAST_POINTS = 10;

/** Works out the houses, the pairs that face each other and which pairs cross. */
function parseLevel({ map, most }) {
    const size = map.length;
    const houses = [];
    const at = map.map((row, r) => [...row].map((ch, c) => (ch === '.' ? -1 : houses.push({ r, c, need: Number(ch) }) - 1)));

    const pairs = []; // { a, b, across, cells }: a is left of b, or above it
    houses.forEach(({ r, c }, a) => {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const cells = [];
            let [y, x] = [r + dr, c + dc];
            while (y < size && x < size && at[y][x] < 0) {
                cells.push(y * size + x);
                y += dr;
                x += dc;
            }
            if (y < size && x < size) pairs.push({ a, b: at[y][x], across: dc === 1, cells });
        }
    });
    const crossings = pairs.map((p) => pairs.flatMap((q, i) => (
        p.across !== q.across && p.cells.some((cell) => q.cells.includes(cell)) ? [i] : [])));
    const pairsOf = houses.map((_, h) => pairs.flatMap((p, i) => (p.a === h || p.b === h ? [i] : [])));
    return { size, most, houses, at, pairs, crossings, pairsOf };
}

const noCords = (board) => board.pairs.map(() => 0);
const cordsAt = (board, cords, house) => board.pairsOf[house].reduce((sum, p) => sum + cords[p], 0);
const isCrossed = (board, cords, pair) => board.crossings[pair].some((q) => cords[q] > 0);

/** The pair that joins two houses, or -1 if they do not face each other. */
const pairBetween = (board, a, b) => board.pairs.findIndex((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));

/** Whether every house can be reached from the first along pairs that have a count. */
function allJoined(board, counts) {
    const seen = new Set([0]);
    for (const h of seen) {
        for (const p of board.pairsOf[h]) if (counts[p] > 0) seen.add(board.pairs[p].a).add(board.pairs[p].b);
    }
    return seen.size === board.houses.length;
}

const allFilled = (board, cords) => board.houses.every((house, h) => cordsAt(board, cords, h) === house.need);
const isSolved = (board, cords) => allFilled(board, cords) && allJoined(board, cords);

/** Every cord ends at two houses, so the fewest moves are half of all the numbers. */
const parOf = (board) => board.houses.reduce((sum, { need }) => sum + need, 0) / 2;

/**
 * The answers to a board, up to `limit` of them. Each pair has a least and a most;
 * the numbers and the crossings narrow them until they meet, and where they do not,
 * each count is tried in turn.
 */
function solutions(board, limit = 1) {
    const found = [];

    const narrow = (lo, hi) => {
        for (let changed = true; changed;) {
            changed = false;
            for (let h = 0; h < board.houses.length; h++) {
                const { need } = board.houses[h];
                const least = cordsAt(board, lo, h);
                const greatest = cordsAt(board, hi, h);
                if (least > need || greatest < need) return false;
                for (const p of board.pairsOf[h]) {
                    const atLeast = need - (greatest - hi[p]);
                    const atMost = need - (least - lo[p]);
                    if (atLeast > lo[p]) { lo[p] = atLeast; changed = true; break; }
                    if (atMost < hi[p]) { hi[p] = atMost; changed = true; break; }
                }
            }
            for (let p = 0; p < lo.length; p++) {
                if (lo[p] > hi[p]) return false;
                if (!lo[p]) continue;
                for (const q of board.crossings[p]) if (hi[q] > 0) { hi[q] = 0; changed = true; }
            }
        }
        return allJoined(board, hi);
    };

    const search = (lo, hi) => {
        if (!narrow(lo, hi)) return;
        const open = lo.findIndex((n, p) => n < hi[p]);
        if (open < 0) {
            found.push(lo);
            return;
        }
        for (let n = hi[open]; n >= lo[open] && found.length < limit; n--) {
            const [nextLo, nextHi] = [[...lo], [...hi]];
            nextLo[open] = nextHi[open] = n;
            search(nextLo, nextHi);
        }
    };

    search(noCords(board), board.pairs.map(() => board.most));
    return found;
}

/**
 * The next thing to do on a board that is not solved: { pair, change, house }.
 * A cord too many comes first. Then a cord some house plainly needs, because its
 * other neighbours cannot take all it has left; `house` is that house. Failing
 * that, any cord of the answer, with `house` -1.
 */
function nextHint(board, cords, answer) {
    const wrong = cords.findIndex((n, p) => n > answer[p]);
    if (wrong >= 0) return { pair: wrong, change: -1, house: -1 };

    const left = board.houses.map(({ need }, h) => need - cordsAt(board, cords, h));
    const room = board.pairs.map(({ a, b }, p) => (
        isCrossed(board, cords, p) ? 0 : Math.min(board.most - cords[p], left[a], left[b])));
    for (let house = 0; house < board.houses.length; house++) {
        const all = cordsAt(board, room, house);
        const pair = board.pairsOf[house].find((p) => left[house] > all - room[p]);
        if (pair !== undefined) return { pair, change: 1, house };
    }
    const pair = cords.findIndex((n, p) => n < answer[p]);
    return pair < 0 ? null : { pair, change: 1, house: -1 };
}

function boardPoints(moves, par, hints) {
    const over = Math.max(0, moves - par);
    return Math.max(LEAST_POINTS, BOARD_POINTS - over * EXTRA_MOVE_COST - hints * HINT_COST);
}
