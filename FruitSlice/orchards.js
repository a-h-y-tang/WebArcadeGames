// Fruit Slice: the fruit, and the twelve orchards it comes from.

/** `r` is the size in board units; `juice` and `flesh` are what a cut shows. */
const FRUITS = {
    grape: { r: 30, juice: '#8e4fc0', flesh: '#dcefa8' },
    fig: { r: 26, juice: '#c2476b', flesh: '#e98a86' },
    pomegranate: { r: 32, juice: '#d3203f', flesh: '#b3152f' },
    olive: { r: 20, juice: '#b4bf4a', flesh: '#e4e9ae' },
    date: { r: 21, juice: '#a8682c', flesh: '#dba35f' },
    sycomore: { r: 23, juice: '#e58a5b', flesh: '#f6c3a0' },
    apple: { r: 28, juice: '#f0e3a6', flesh: '#fff5d8' },
    melon: { r: 42, juice: '#f0574f', flesh: '#f4746a' },
};

/**
 * goal: fruit to cut. every: seconds between waves. size: fewest and most fruit in a wave.
 * stones: the chance of a first stone in a wave, and of a second after it.
 * rise: slowest and fastest launch. wind: sideways pull, in units per second squared.
 */
const ORCHARDS = [
    { name: 'The Good Land', ref: 'Deuteronomy 8:8', verse: 'A land of wheat, and barley, and vines, and fig trees, and pomegranates.',
        fruits: ['grape', 'fig', 'pomegranate'], look: 'morning', trees: 'round',
        goal: 20, every: 1.6, size: [1, 2], stones: [0.1, 0], rise: [780, 880], waves: ['scatter'], wind: 0 },
    { name: 'Jericho', ref: 'Deuteronomy 34:3', verse: 'The valley of Jericho, the city of palm trees.',
        fruits: ['date'], look: 'day', trees: 'palm',
        goal: 24, every: 1.65, size: [1, 3], stones: [0.15, 0], rise: [780, 900], waves: ['scatter', 'row'], wind: 0 },
    { name: 'The Mount of Olives', ref: 'Psalm 52:8', verse: 'I am like a green olive tree in the house of God.',
        fruits: ['olive'], look: 'evening', trees: 'olive',
        goal: 26, every: 1.7, size: [1, 3], stones: [0.2, 0], rise: [780, 920], waves: ['scatter', 'row'], wind: 0 },
    { name: 'The Brook of Eshcol', ref: 'Numbers 13:23', verse: 'They brought of the pomegranates, and of the figs.',
        fruits: ['grape', 'pomegranate', 'fig'], look: 'morning', trees: 'vine',
        goal: 30, every: 1.6, size: [2, 3], stones: [0.25, 0], rise: [780, 920], waves: ['scatter', 'stream'], wind: 0 },
    { name: 'Tekoa', ref: 'Amos 7:14', verse: 'I was an herdman, and a gatherer of sycomore fruit.',
        fruits: ['sycomore'], look: 'day', trees: 'round',
        goal: 32, every: 1.6, size: [2, 3], stones: [0.3, 0], rise: [820, 960], waves: ['scatter', 'stream', 'row'], wind: 0 },
    { name: 'Nathanael’s Fig Tree', ref: 'John 1:48', verse: 'When thou wast under the fig tree, I saw thee.',
        fruits: ['fig'], look: 'evening', trees: 'round',
        goal: 34, every: 1.6, size: [2, 3], stones: [0.35, 0], rise: [800, 940], waves: ['scatter', 'cross'], wind: 0 },
    { name: 'The Melons of Egypt', ref: 'Numbers 11:5', verse: 'We remember … the cucumbers, and the melons.',
        fruits: ['melon'], look: 'day', trees: 'palm',
        goal: 36, every: 1.5, size: [2, 3], stones: [0.45, 0], rise: [800, 920], waves: ['scatter', 'cross', 'stream'], wind: 50 },
    { name: 'Migron', ref: '1 Samuel 14:2', verse: 'Under a pomegranate tree which is in Migron.',
        fruits: ['pomegranate'], look: 'dusk', trees: 'round',
        goal: 38, every: 1.55, size: [2, 3], stones: [0.45, 0.1], rise: [780, 940], waves: ['scatter', 'row', 'stream'], wind: 0 },
    { name: 'Naboth’s Vineyard', ref: '1 Kings 21:1', verse: 'Naboth the Jezreelite had a vineyard, which was in Jezreel.',
        fruits: ['grape'], look: 'morning', trees: 'vine',
        goal: 40, every: 1.5, size: [2, 4], stones: [0.5, 0.15], rise: [780, 940], waves: ['scatter', 'row', 'cross'], wind: 0 },
    { name: 'Solomon’s Orchards', ref: 'Ecclesiastes 2:5', verse: 'I planted trees in them of all kind of fruits.',
        fruits: ['apple', 'fig', 'pomegranate', 'date', 'olive', 'melon'], look: 'day', trees: 'round',
        goal: 42, every: 1.45, size: [2, 4], stones: [0.5, 0.2], rise: [800, 960], waves: ['scatter', 'row', 'cross', 'stream'], wind: 0 },
    { name: 'Carmel', ref: '2 Chronicles 26:10', verse: 'Vine dressers in the mountains, and in Carmel: for he loved husbandry.',
        fruits: ['grape', 'olive'], look: 'evening', trees: 'olive',
        goal: 44, every: 1.45, size: [2, 4], stones: [0.5, 0.25], rise: [800, 960], waves: ['scatter', 'row', 'cross', 'stream'], wind: -80 },
    { name: 'The Mountains of Samaria', ref: 'Jeremiah 31:5', verse: 'Thou shalt yet plant vines upon the mountains of Samaria.',
        fruits: ['grape', 'fig', 'pomegranate', 'olive', 'date', 'sycomore', 'apple'], look: 'dusk', trees: 'vine',
        goal: 48, every: 1.4, size: [3, 4], stones: [0.6, 0.3], rise: [800, 980], waves: ['scatter', 'row', 'cross', 'stream'], wind: 0 },
];
