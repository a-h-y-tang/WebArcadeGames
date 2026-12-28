// ---------------------------------------------------------------------------
// The twelve stones of Exodus 28:17-20 and the twelve stages they name.
// Data only: game.js holds the rules.
// ---------------------------------------------------------------------------

// Each stone has a colour and a cut. Two stones share each cut, and those two
// are never on the board together, so stones can be told apart by shape alone.
const STONES = {
    'carnelian':    { color: '#ef4b3a', cut: 'round' },
    'jacinth':      { color: '#ff8b2e', cut: 'round' },
    'beryl':        { color: '#8ce8d0', cut: 'triangle' },
    'turquoise':    { color: '#22c3d6', cut: 'triangle' },
    'chrysolite':   { color: '#b9d63a', cut: 'diamond' },
    'topaz':        { color: '#ffd13d', cut: 'diamond' },
    'emerald':      { color: '#18b566', cut: 'octagon' },
    'jasper':       { color: '#4d8a4a', cut: 'octagon' },
    'lapis lazuli': { color: '#3565ea', cut: 'square' },
    'onyx':         { color: '#3b3b48', cut: 'square' },
    'amethyst':     { color: '#a062f0', cut: 'hexagon' },
    'agate':        { color: '#e59ab0', cut: 'hexagon' },
};

const FREE_POOL = ['carnelian', 'topaz', 'emerald', 'lapis lazuli', 'amethyst', 'turquoise'];

const ROW_TEXT = [
    '“The first row shall be carnelian, chrysolite and beryl” — Exodus 28:17',
    '“The second row shall be turquoise, lapis lazuli and emerald” — Exodus 28:18',
    '“The third row shall be jacinth, agate and amethyst” — Exodus 28:19',
    '“The fourth row shall be topaz, onyx and jasper” — Exodus 28:20',
];

// stone    the stone this stage sets in the breastplate; always on its board
// pool     the stones on the board (five make lines easier to find than six)
// moves    swaps allowed
// collect  how many of each stone to clear
// score    points to reach
// gold     gold settings: clear a line over each one (2 = twice)
const STAGES = [
    { stone: 'carnelian', moves: 18, collect: { 'carnelian': 15 },
        pool: ['carnelian', 'topaz', 'emerald', 'lapis lazuli', 'amethyst'] },
    { stone: 'chrysolite', moves: 18, score: 900,
        pool: ['chrysolite', 'jacinth', 'turquoise', 'lapis lazuli', 'agate'] },
    { stone: 'beryl', moves: 20,
        pool: ['beryl', 'carnelian', 'topaz', 'onyx', 'amethyst'],
        gold: [
            '........',
            '........',
            '..1111..',
            '..1111..',
            '..1111..',
            '..1111..',
            '........',
            '........',
        ] },
    { stone: 'turquoise', moves: 22, collect: { 'turquoise': 18, 'topaz': 12 },
        pool: ['turquoise', 'topaz', 'carnelian', 'lapis lazuli', 'agate'] },
    { stone: 'lapis lazuli', moves: 30,
        pool: ['lapis lazuli', 'jacinth', 'chrysolite', 'beryl', 'amethyst'],
        gold: [
            '........',
            '.111111.',
            '.1....1.',
            '.1....1.',
            '.1....1.',
            '.1....1.',
            '.111111.',
            '........',
        ] },
    { stone: 'emerald', moves: 24, collect: { 'emerald': 21 }, score: 1100,
        pool: ['emerald', 'carnelian', 'topaz', 'turquoise', 'amethyst'] },
    { stone: 'jacinth', moves: 26, collect: { 'jacinth': 18 },
        pool: ['jacinth', 'turquoise', 'topaz', 'emerald', 'lapis lazuli', 'amethyst'] },
    { stone: 'agate', moves: 34,
        pool: ['agate', 'carnelian', 'beryl', 'chrysolite', 'jasper', 'lapis lazuli'],
        gold: [
            '........',
            '.111111.',
            '........',
            '...11...',
            '...11...',
            '........',
            '.111111.',
            '........',
        ] },
    { stone: 'amethyst', moves: 27, collect: { 'amethyst': 15, 'emerald': 12, 'topaz': 12 },
        pool: ['amethyst', 'emerald', 'topaz', 'jacinth', 'turquoise', 'lapis lazuli'] },
    { stone: 'topaz', moves: 34, collect: { 'topaz': 15 },
        pool: ['topaz', 'carnelian', 'turquoise', 'emerald', 'onyx', 'agate'],
        gold: [
            '........',
            '.11..11.',
            '.11..11.',
            '........',
            '........',
            '.11..11.',
            '.11..11.',
            '........',
        ] },
    { stone: 'onyx', moves: 34, collect: { 'onyx': 15 },
        pool: ['onyx', 'jacinth', 'beryl', 'topaz', 'emerald', 'amethyst'],
        gold: [
            '........',
            '........',
            '..2222..',
            '..2222..',
            '..2222..',
            '..2222..',
            '........',
            '........',
        ] },
    // four rows of three, like the breastplate itself
    { stone: 'jasper', moves: 38, collect: { 'jasper': 15 },
        pool: ['jasper', 'carnelian', 'turquoise', 'chrysolite', 'lapis lazuli', 'agate'],
        gold: [
            '.1.22.1.',
            '........',
            '.1.22.1.',
            '........',
            '.1.22.1.',
            '........',
            '.1.22.1.',
            '........',
        ] },
];
