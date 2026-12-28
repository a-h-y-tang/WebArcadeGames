// ---------------------------------------------------------------------------
// The Little Foxes: the rules of Fox and Hounds, and a complete solution of the
// game. Nothing here touches the screen.
//
// A position is { fox: {r, c}, hounds: [{r, c} x4], turn: 'fox' | 'hounds' }.
// Row 0 is the vineyard at the top. Only dark squares, (r + c) odd, are used.
// ---------------------------------------------------------------------------

const N = 8;
const FOX_STEPS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const HOUND_STEPS = [[1, -1], [1, 1]];     // hounds only ever go forward

function inBounds(r, c) {
    return r >= 0 && r < N && c >= 0 && c < N;
}

function isDark(r, c) {
    return (r + c) % 2 === 1;
}

function startPosition() {
    return {
        fox: { r: 7, c: 4 },
        hounds: [1, 3, 5, 7].map(c => ({ r: 0, c })),
        turn: 'fox',
    };
}

function whoIsAt(pos, r, c) {
    if (pos.fox.r === r && pos.fox.c === c) return 'fox';
    return pos.hounds.some(h => h.r === r && h.c === c) ? 'hound' : null;
}

/** Squares the piece on (r, c) can step to, whoever's turn it is. */
function stepsFrom(pos, r, c) {
    const who = whoIsAt(pos, r, c);
    if (!who) return [];
    return (who === 'fox' ? FOX_STEPS : HOUND_STEPS)
        .map(([dr, dc]) => ({ r: r + dr, c: c + dc }))
        .filter(s => inBounds(s.r, s.c) && !whoIsAt(pos, s.r, s.c));
}

/** Every move for one side, as { from, to }. */
function movesFor(pos, side = pos.turn) {
    const pieces = side === 'fox' ? [pos.fox] : pos.hounds;
    return pieces.flatMap(p => stepsFrom(pos, p.r, p.c).map(to => ({ from: { r: p.r, c: p.c }, to })));
}

/** Level with the last hound, or above it: no hound can ever get in front again. */
function foxIsPast(pos) {
    return pos.hounds.every(h => h.r >= pos.fox.r);
}

/** 'fox' or 'hounds' once the game is decided, otherwise null. */
function winnerOf(pos) {
    if (foxIsPast(pos)) return 'fox';
    if (pos.turn === 'fox' && !movesFor(pos, 'fox').length) return 'hounds';
    return null;
}

/** The position after a legal move. Hounds with no move miss their turn. */
function afterMove(pos, { from, to }) {
    const same = p => p.r === from.r && p.c === from.c;
    const next = {
        fox: same(pos.fox) ? { r: to.r, c: to.c } : { ...pos.fox },
        hounds: pos.hounds.map(h => (same(h) ? { r: to.r, c: to.c } : { ...h })),
        turn: pos.turn === 'fox' ? 'hounds' : 'fox',
    };
    if (next.turn === 'hounds' && !movesFor(next).length) next.turn = 'fox';
    return next;
}

// ---------------------------------------------------------------------------
// The solution. The 32 dark squares are numbered row by row. The hounds are a
// set of four of them, 35,960 in all, ranked so that a hound's move always
// leads to a higher rank. Working down from the highest rank, every position a
// move can lead to is already known.
//
// Table values: +n the fox gets through, -n the hounds close it in, where n is
// smaller the sooner it happens. 0 means the square is taken.
// ---------------------------------------------------------------------------

const HOUND_SETS = 35960;
const foxToMove = new Int8Array(HOUND_SETS * 32);
const houndsToMove = new Int8Array(HOUND_SETS * 32);

const squareNo = (r, c) => r * 4 + (c >> 1);
const FOX_LINKS = [], HOUND_LINKS = [];
for (let s = 0; s < 32; s++) {
    const r = s >> 2, c = (s % 4) * 2 + (r % 2 ? 0 : 1);
    const link = steps => steps.filter(([dr, dc]) => inBounds(r + dr, c + dc)).map(([dr, dc]) => squareNo(r + dr, c + dc));
    FOX_LINKS.push(link(FOX_STEPS));
    HOUND_LINKS.push(link(HOUND_STEPS));
}

/** Rank of four squares given lowest first. */
function rankOf(a, b, c, d) {
    return a + b * (b - 1) / 2 + c * (c - 1) * (c - 2) / 6 + d * (d - 1) * (d - 2) * (d - 3) / 24;
}

function rankOfSet(squares) {
    return rankOf(...squares.slice().sort((x, y) => x - y));
}

/** The best the side to move can do, given what each of its moves leads to. */
function bestValue(values, side) {
    const sign = side === 'fox' ? 1 : -1;
    let win = 0, loss = 0;
    for (const v of values) {
        const n = v * sign;
        if (n > 0) { if (!win || n < win) win = n; } else if (-n > loss) loss = -n;
    }
    return sign * (win ? win + 1 : -(loss + 1));
}

function solveSet(a, b, c, d) {
    const set = [a, b, c, d];
    const base = rankOf(a, b, c, d) * 32;
    const topRow = a >> 2;                  // the row of the last hound
    const nexts = [];                       // table offsets after each hound move, and the square moved to
    for (let i = 0; i < 4; i++) {
        for (const to of HOUND_LINKS[set[i]]) {
            if (set.includes(to)) continue;
            const moved = set.slice();
            moved[i] = to;
            nexts.push([rankOfSet(moved) * 32, to]);
        }
    }
    const stuck = [];                       // fox squares that leave the hounds no move
    for (let f = 0; f < 32; f++) {
        if (set.includes(f)) continue;
        if (f >> 2 <= topRow) { houndsToMove[base + f] = foxToMove[base + f] = 1; continue; }
        const values = nexts.filter(([, to]) => to !== f).map(([offset]) => foxToMove[offset + f]);
        if (values.length) houndsToMove[base + f] = bestValue(values, 'hounds');
        else stuck.push(f);
    }
    const foxValue = f => {
        const to = FOX_LINKS[f].filter(s => !set.includes(s)).map(s => houndsToMove[base + s]);
        if (!to.length) return -1;
        const known = to.filter(Boolean);
        return known.length === to.length || known.some(v => v > 0) ? bestValue(known, 'fox') : 0;
    };
    // The hounds miss their turn here, so it is worth whatever the fox can do next.
    for (let again = stuck.length > 0; again;) {
        again = false;
        for (const f of stuck) {
            if (houndsToMove[base + f]) continue;
            const v = foxValue(f);
            if (v) { houndsToMove[base + f] = v; again = true; }
        }
    }
    for (let f = topRow * 4 + 4; f < 32; f++) if (!set.includes(f)) foxToMove[base + f] = foxValue(f);
}

const nextSet = [28, 29, 30, 31];           // the next set to solve, highest rank first
let solved = false;

/** Solves for up to `ms` milliseconds. Returns true once everything is solved. */
function solveSome(ms = Infinity) {
    const end = performance.now() + ms;
    while (!solved) {
        for (let i = 0; i < 64 && !solved; i++) {
            solveSet(...nextSet);
            let k = 0;
            while (k < 4 && nextSet[k] === k) k++;
            if (k === 4) { solved = true; break; }
            nextSet[k]--;
            for (let j = k - 1; j >= 0; j--) nextSet[j] = nextSet[j + 1] - 1;
        }
        if (performance.now() > end) break;
    }
    return solved;
}

/** What a position is worth with best play: +n fox gets through, -n hounds win. */
function valueOf(pos) {
    solveSome();
    const table = pos.turn === 'fox' ? foxToMove : houndsToMove;
    return table[rankOfSet(pos.hounds.map(h => squareNo(h.r, h.c))) * 32 + squareNo(pos.fox.r, pos.fox.c)];
}

function favours(pos) {
    return valueOf(pos) > 0 ? 'fox' : 'hounds';
}

// ---------------------------------------------------------------------------
// Choosing a move
// ---------------------------------------------------------------------------

/**
 * The best move for the side to move. When the position is lost, the move that
 * leaves the other side the smallest share of right answers, so it is still a
 * test. Ties go to `random`.
 */
function bestMove(pos, random = Math.random) {
    const side = pos.turn;
    let best = [], bestScore = -Infinity;
    for (const move of movesFor(pos)) {
        const next = afterMove(pos, move);
        const v = valueOf(next);
        let score;
        if ((v > 0) === (side === 'fox')) {
            score = 1000 - Math.abs(v);
        } else {
            const replies = next.turn === side ? [] : movesFor(next);
            const right = replies.filter(m => favours(afterMove(next, m)) !== side).length;
            score = -100 * (replies.length ? right / replies.length : 1) + Math.abs(v) / 10;
        }
        if (score > bestScore + 1e-9) { best = [move]; bestScore = score; } else if (score > bestScore - 1e-9) best.push(move);
    }
    return best.length ? best[Math.floor(random() * best.length)] : null;
}

/** The computer's move. `slips` is how often it moves without thinking, 0 to 1. */
function computerMove(pos, slips, random = Math.random) {
    const moves = movesFor(pos);
    const winning = moves.find(m => winnerOf(afterMove(pos, m)) === pos.turn);
    if (winning) return winning;            // nobody overlooks this
    if (random() < slips) return moves[Math.floor(random() * moves.length)];
    return bestMove(pos, random);
}

// ---------------------------------------------------------------------------
// The twelve nights. The fox always moves first, and best play always wins for
// `you`. Every position can come up in a real game. Quotations are from the
// King James Version.
// ---------------------------------------------------------------------------

const NIGHTS = [
    { name: 'Take Us the Foxes', ref: 'Song of Solomon 2:15', you: 'hounds', slips: 0,
      verse: 'Take us the foxes, the little foxes, that spoil the vines: for our vines have tender grapes.',
      tip: 'Hounds only step down the board. Close the fox in.',
      fox: [7, 2], hounds: [[3, 2], [4, 3], [5, 4], [4, 7]] },
    { name: 'If a Fox Go Up', ref: 'Nehemiah 4:3', you: 'fox', slips: 0,
      verse: 'If a fox go up, he shall even break down their stone wall.',
      tip: 'Now you are the fox. Get level with the last hound.',
      fox: [4, 1], hounds: [[1, 0], [2, 1], [0, 5], [4, 3]] },
    { name: 'A Vine out of Egypt', ref: 'Psalm 80:8', you: 'hounds', slips: 0.5,
      verse: 'Thou hast brought a vine out of Egypt.',
      tip: 'A whole hunt. Keep the four hounds in a line.',
      fox: [7, 4], hounds: [[0, 1], [0, 3], [0, 5], [0, 7]] },
    { name: 'The Broken Hedge', ref: 'Psalm 80:12', you: 'fox', slips: 0,
      verse: 'Why hast thou then broken down her hedges?',
      tip: 'Hounds cannot turn back. Draw them down one side.',
      fox: [6, 5], hounds: [[3, 0], [3, 2], [1, 6], [0, 7]] },
    { name: 'Foxes Have Holes', ref: 'Matthew 8:20', you: 'fox', slips: 0,
      verse: 'The foxes have holes, and the birds of the air have nests.',
      fox: [5, 2], hounds: [[3, 2], [3, 4], [0, 5], [2, 5]] },
    { name: 'The Choicest Vine', ref: 'Isaiah 5:2', you: 'hounds', slips: 0,
      verse: 'And he fenced it, and gathered out the stones thereof, and planted it with the choicest vine.',
      fox: [7, 4], hounds: [[4, 5], [3, 0], [3, 2], [2, 5]] },
    { name: 'Vineyards of En-gedi', ref: 'Song of Solomon 1:14', you: 'fox', slips: 0,
      verse: 'A cluster of camphire in the vineyards of En-gedi.',
      fox: [5, 2], hounds: [[0, 1], [2, 1], [2, 3], [0, 7]] },
    { name: 'Early in the Morning', ref: 'Matthew 20:1', you: 'hounds', slips: 0,
      verse: 'Which went out early in the morning to hire labourers into his vineyard.',
      fox: [5, 2], hounds: [[2, 1], [1, 4], [3, 4], [2, 7]] },
    { name: 'The Brook of Eshcol', ref: 'Numbers 13:23', you: 'fox', slips: 0,
      verse: 'And cut down from thence a branch with one cluster of grapes.',
      fox: [6, 5], hounds: [[0, 1], [1, 4], [0, 5], [2, 7]] },
    { name: 'What of the Night?', ref: 'Isaiah 21:11', you: 'hounds', slips: 0,
      verse: 'Watchman, what of the night?',
      fox: [4, 3], hounds: [[0, 1], [2, 1], [1, 4], [0, 7]] },
    { name: 'A Path of the Vineyards', ref: 'Numbers 22:24', you: 'fox', slips: 0,
      verse: 'In a path of the vineyards, a wall being on this side, and a wall on that side.',
      fox: [3, 6], hounds: [[3, 4], [1, 4], [2, 5], [0, 7]] },
    { name: 'Night and Day', ref: 'Isaiah 27:3', you: 'hounds', slips: 0,
      verse: 'I the LORD do keep it; I will water it every moment: lest any hurt it, I will keep it night and day.',
      fox: [7, 4], hounds: [[0, 1], [0, 3], [0, 5], [0, 7]] },
];

function nightPosition(n) {
    const { fox: f, hounds: h } = NIGHTS[n - 1];
    return { fox: { r: f[0], c: f[1] }, hounds: h.map(([r, c]) => ({ r, c })), turn: 'fox' };
}
