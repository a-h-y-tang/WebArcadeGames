// Scribe's Crossword: the twelve scrolls, and how a grid is built from the words.

const SCROLLS = [
    { name: 'Two Tables of Stone', size: 9, words: 8, ref: 'Exodus 31:18', verse: 'Two tables of testimony, tables of stone, written with the finger of God.' },
    { name: 'The Doorposts', size: 9, words: 9, ref: 'Deuteronomy 6:9', verse: 'And thou shalt write them upon the posts of thy house, and on thy gates.' },
    { name: 'The King’s Copy', size: 9, words: 10, ref: 'Deuteronomy 17:18', verse: 'He shall write him a copy of this law in a book.' },
    { name: 'The Stones at Ebal', size: 9, words: 11, ref: 'Joshua 8:32', verse: 'And he wrote there upon the stones a copy of the law of Moses.' },
    { name: 'The Book in the Temple', size: 11, words: 12, ref: '2 Kings 22:8', verse: 'I have found the book of the law in the house of the LORD.' },
    { name: 'Baruch’s Ink', size: 11, words: 13, ref: 'Jeremiah 36:18', verse: 'He pronounced all these words unto me with his mouth, and I wrote them with ink in the book.' },
    { name: 'Ezra’s Desk', size: 11, words: 14, ref: 'Ezra 7:10', verse: 'For Ezra had prepared his heart to seek the law of the LORD, and to do it.' },
    { name: 'The Pulpit of Wood', size: 11, words: 15, ref: 'Nehemiah 8:8', verse: 'So they read in the book in the law of God distinctly, and gave the sense.' },
    { name: 'Habakkuk’s Tables', size: 13, words: 16, ref: 'Habakkuk 2:2', verse: 'Write the vision, and make it plain upon tables, that he may run that readeth it.' },
    { name: 'The Reading at Nazareth', size: 13, words: 17, ref: 'Luke 4:17', verse: 'And when he had opened the book, he found the place where it was written.' },
    { name: 'The Bereans', size: 13, words: 18, ref: 'Acts 17:11', verse: 'They received the word with all readiness of mind, and searched the scriptures daily.' },
    { name: 'The Isle of Patmos', size: 13, words: 20, ref: 'Revelation 1:11', verse: 'What thou seest, write in a book.' },
];

const LONGEST = { 9: 7, 11: 8, 13: 9 }; // letters in the longest answer for each size of grid
const BUILD_ATTEMPTS = 200;             // shuffles tried before the best so far will do

const CLUES = new Map(WORD_BANK);

/** A small seeded random number generator (mulberry32): a seed always gives the same scroll. */
function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const randomOf = (list, rand) => list[Math.floor(rand() * list.length)];

function shuffled(list, rand) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

const emptyGrid = (size, value = null) => Array.from({ length: size }, () => Array(size).fill(value));
const stepOf = (dir) => (dir === 'down' ? [1, 0] : [0, 1]);
const cellsOf = ({ answer, dir, r, c }) => {
    const [dr, dc] = stepOf(dir);
    return [...answer].map((_, i) => ({ r: r + dr * i, c: c + dc * i }));
};
const letterAt = (grid, r, c) => (grid[r] && grid[r][c]) || null;

function layWord(grid, word) {
    cellsOf(word).forEach(({ r, c }, i) => { grid[r][c] = word.answer[i]; });
}

/**
 * How many letters a word would share if it were laid here, or 0 if it may not be. It must
 * stay on the grid, agree with what it covers, not lie along another word, and stand clear of
 * others at both ends and beside each new letter, or letters would run together unclued.
 */
function crossingsAt(grid, word) {
    const { answer, dir, r, c } = word;
    const [dr, dc] = stepOf(dir);
    const len = answer.length;
    if (r < 0 || c < 0 || r + dr * (len - 1) >= grid.length || c + dc * (len - 1) >= grid.length) return 0;
    if (letterAt(grid, r - dr, c - dc) || letterAt(grid, r + dr * len, c + dc * len)) return 0;
    let crossings = 0;
    for (let i = 0; i < len; i++) {
        const [y, x] = [r + dr * i, c + dc * i];
        const here = grid[y][x];
        if (here && here !== answer[i]) return 0;
        if (here) {
            if (i && letterAt(grid, y - dr, x - dc)) return 0; // along another word, not across it
            crossings++;
        } else if (letterAt(grid, y - dc, x - dr) || letterAt(grid, y + dc, x + dr)) return 0;
    }
    return crossings;
}

/** Every place where a word can be laid across those already there. */
function placesFor(grid, answer) {
    const places = [];
    for (const dir of ['across', 'down']) {
        const [dr, dc] = stepOf(dir);
        const tried = new Set(); // a place with two crossings is come upon twice
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid.length; c++) {
                if (!grid[r][c]) continue;
                for (let i = answer.indexOf(grid[r][c]); i >= 0; i = answer.indexOf(grid[r][c], i + 1)) {
                    const word = { answer, dir, r: r - dr * i, c: c - dc * i };
                    const key = word.r * 100 + word.c;
                    if (tried.has(key)) continue;
                    tried.add(key);
                    const crossings = crossingsAt(grid, word);
                    if (crossings) places.push({ word, crossings });
                }
            }
        }
    }
    return places;
}

/** Lays words, a long one first, until there are enough or nothing else fits. */
function layWords({ size, words: target }, fresh, stale, rand) {
    const grid = emptyGrid(size);
    const pools = [shuffled(fresh, rand), shuffled(stale, rand)];
    // A long word across the middle is a spine for the others to cross.
    const long = (fresh.length ? pools[0] : pools[1]).slice().sort((a, b) => b.length - a.length).slice(0, 5);
    const first = randomOf(long, rand);
    const words = [{ answer: first, dir: 'across', r: Math.floor(size / 2), c: Math.floor((size - first.length) / 2) }];
    layWord(grid, words[0]);

    const used = new Set([first]);
    for (const pool of pools) {
        for (let before = 0; before < words.length;) { // round again, as each word makes new places
            before = words.length;
            for (const answer of pool) {
                if (words.length >= target) return words;
                if (used.has(answer)) continue;
                const places = placesFor(grid, answer);
                if (!places.length) continue;
                const most = Math.max(...places.map((p) => p.crossings));
                const { word } = randomOf(places.filter((p) => p.crossings === most), rand);
                layWord(grid, word);
                words.push(word);
                used.add(answer);
            }
        }
    }
    return words;
}

/** The rows and columns that the words take up. */
function boundsOf(words) {
    const cells = words.flatMap(cellsOf);
    const [rows, cols] = [cells.map((cell) => cell.r), cells.map((cell) => cell.c)];
    const [top, left] = [Math.min(...rows), Math.min(...cols)];
    return { top, left, height: Math.max(...rows) - top + 1, width: Math.max(...cols) - left + 1 };
}

/** Moves the words together so that they sit in the middle of the grid. */
function centred(words, size) {
    const { top, left, height, width } = boundsOf(words);
    const [dr, dc] = [Math.floor((size - height) / 2) - top, Math.floor((size - width) / 2) - left];
    return words.map((word) => ({ ...word, r: word.r + dr, c: word.c + dc }));
}

/** Numbers the words as a newspaper does: in reading order, one number to a cell. */
function makePuzzle(size, words) {
    const grid = emptyGrid(size);
    for (const word of words) layWord(grid, word);
    const numbers = emptyGrid(size, 0);
    const inOrder = words.slice().sort((a, b) => a.r - b.r || a.c - b.c || (a.dir === 'across' ? -1 : 1));
    let next = 1;
    const entries = inOrder.map((word) => {
        const { answer, r, c } = word;
        if (!numbers[r][c]) numbers[r][c] = next++;
        return { ...word, num: numbers[r][c], len: answer.length, clue: CLUES.get(answer), cells: cellsOf(word) };
    });
    return { rows: size, cols: size, grid, numbers, entries, bounds: boundsOf(words) };
}

/**
 * Builds scroll `n`, counted from 1. Words in `avoid` are used only if the others cannot
 * fill it.
 */
function buildPuzzle(n, seed, avoid = []) {
    const config = SCROLLS[n - 1];
    const fits = WORD_BANK.map(([answer]) => answer).filter((answer) => answer.length <= LONGEST[config.size]);
    const old = new Set(avoid);
    const fresh = fits.filter((answer) => !old.has(answer));
    const stale = fits.filter((answer) => old.has(answer));
    let best = [];
    for (let attempt = 0; attempt < BUILD_ATTEMPTS && best.length < config.words; attempt++) {
        const words = layWords(config, fresh, stale, makeRng(seed * 7919 + attempt * 104729 + 1));
        if (words.length > best.length) best = words;
    }
    return makePuzzle(config.size, centred(best, config.size));
}

/** Whether words on a grid agree, hang together, and are the only runs of letters on it. */
function isSound(size, words) {
    const grid = emptyGrid(size);
    for (const word of words) {
        const ok = cellsOf(word).every(({ r, c }, i) => r >= 0 && c >= 0 && r < size && c < size
            && (!grid[r][c] || grid[r][c] === word.answer[i]));
        if (!ok) return false;
        layWord(grid, word);
    }
    const runs = [];
    for (const dir of ['across', 'down']) {
        const [dr, dc] = stepOf(dir);
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (!grid[r][c] || letterAt(grid, r - dr, c - dc)) continue;
                let answer = '';
                for (let i = 0; letterAt(grid, r + dr * i, c + dc * i); i++) answer += grid[r + dr * i][c + dc * i];
                if (answer.length > 1) runs.push([answer, dir, r, c].join());
            }
        }
    }
    const laid = words.map(({ answer, dir, r, c }) => [answer, dir, r, c].join());
    if (runs.sort().join(' ') !== laid.sort().join(' ')) return false;

    const reached = new Set();
    const reach = (r, c) => {
        if (!letterAt(grid, r, c) || reached.has(r * size + c)) return;
        reached.add(r * size + c);
        for (const [y, x] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) reach(y, x);
    };
    reach(words[0].r, words[0].c);
    return reached.size === grid.flat().filter(Boolean).length;
}

/**
 * Lays the words of a saved scroll again, each [answer, dir, r, c]. Returns null unless
 * they make a scroll that could have been built.
 */
function rebuildPuzzle(n, saved) {
    const { size, words: target } = SCROLLS[n - 1];
    if (!Array.isArray(saved) || saved.length !== target) return null;
    const known = saved.every((w) => Array.isArray(w) && CLUES.has(w[0]) && (w[1] === 'across' || w[1] === 'down')
        && Number.isInteger(w[2]) && Number.isInteger(w[3]));
    if (!known || new Set(saved.map(([answer]) => answer)).size !== target) return null;

    const words = saved.map(([answer, dir, r, c]) => ({ answer, dir, r, c }));
    return isSound(size, words) ? makePuzzle(size, words) : null;
}
