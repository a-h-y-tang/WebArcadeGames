// Chain Reaction: the twelve fields. In a picture '.' is a plot and '#' is not;
// `gap` says what is there instead, a stone unless given. `skill` is explained at
// bestPlot() in rules.js. The verses are from the King James Version.

const FIELDS = [
    {
        name: 'The Garden Plot', skill: { nodes: 1, slip: 0.45 },
        picture: ['.....', '.....', '.....', '.....', '.....'],
        verse: 'And the earth brought forth grass, and herb yielding seed after his kind.', ref: 'Genesis 1:12',
        tip: 'Plant in any empty plot. The dots show how many flowers make it burst.',
    },
    {
        name: 'The Lilies', skill: { nodes: 1, slip: 0.3 },
        picture: ['......', '......', '......', '......', '......', '......'],
        verse: 'Consider the lilies of the field, how they grow.', ref: 'Matthew 6:28',
        tip: 'Corners burst with only two flowers, so they are strong places to start.',
    },
    {
        name: 'The Spring', gap: 'water', skill: { nodes: 1, slip: 0.15 },
        picture: ['......', '......', '..##..', '..##..', '......', '......'],
        verse: 'Thou shalt be like a watered garden, and like a spring of water.', ref: 'Isaiah 58:11',
        tip: 'Nothing grows on water. The plots beside it burst sooner.',
    },
    {
        name: 'The Long Furrow', skill: { nodes: 1, slip: 0 },
        picture: ['....', '....', '....', '....', '....', '....', '....', '....'],
        verse: 'He that ploweth should plow in hope.', ref: '1 Corinthians 9:10',
        tip: 'A long, narrow field: half of it is edge.',
    },
    {
        name: 'Stony Places', skill: { nodes: 150, slip: 0.12 },
        picture: ['.......', '..#....', '.......', '...#...', '.......', '....#..', '.......'],
        verse: 'Some fell upon stony places, where they had not much earth.', ref: 'Matthew 13:5',
        tip: 'Do not plant beside a blue plot that is ready to burst.',
    },
    {
        name: 'The Olive Yard', gap: 'tree', skill: { nodes: 200, slip: 0.08 },
        picture: ['......', '.#..#.', '......', '......', '......', '......', '.#..#.', '......'],
        verse: 'I am like a green olive tree in the house of God.', ref: 'Psalm 52:8',
        tip: 'Look for a ready red plot beside a ready blue one, and burst yours first.',
    },
    {
        name: 'The Crossroads', gap: 'grass', skill: { nodes: 300, slip: 0.06 },
        picture: ['##...##', '##...##', '.......', '.......', '.......', '##...##', '##...##'],
        verse: 'Stand ye in the ways, and see, and ask for the old paths.', ref: 'Jeremiah 6:16',
        tip: 'Four arms and one middle. Hold an arm before you reach for more.',
    },
    {
        name: 'Two Meadows', gap: 'tree', skill: { nodes: 400, slip: 0.05 },
        picture: ['.......', '.......', '.......', '###.###', '.......', '.......', '.......'],
        verse: 'The pastures are clothed with flocks; the valleys also are covered over with corn.', ref: 'Psalm 65:13',
        tip: 'The one plot between the meadows bursts with two, and opens both.',
    },
    {
        name: 'The Vineyard', skill: { nodes: 600, slip: 0.04 },
        picture: ['.......', '.#.#.#.', '.......', '.......', '.......', '.#.#.#.', '.......'],
        verse: 'My wellbeloved hath a vineyard in a very fruitful hill.', ref: 'Isaiah 5:1',
        tip: 'Rows of plots that are all ready will burst one after another.',
    },
    {
        name: 'Round the Hill', gap: 'grass', skill: { nodes: 800, slip: 0.03 },
        picture: ['.......', '.......', '..###..', '..###..', '..###..', '.......', '.......'],
        verse: 'As the mountains are round about Jerusalem, so the LORD is round about his people.', ref: 'Psalm 125:2',
        tip: 'A burst can run right round the hill and come back to you.',
    },
    {
        name: 'Green Pastures', gap: 'grass', skill: { nodes: 1200, slip: 0.02 },
        picture: ['#......#', '........', '........', '........', '........', '........', '........', '#......#'],
        verse: 'He maketh me to lie down in green pastures.', ref: 'Psalm 23:2',
        tip: 'Count the flowers: the side that must break the peace often loses by it.',
    },
    {
        name: 'White to Harvest', skill: { nodes: 2500, slip: 0 },
        picture: ['........', '........', '........', '........', '........', '........', '........', '........'],
        verse: 'Lift up your eyes, and look on the fields; for they are white already to harvest.', ref: 'John 4:35',
        tip: 'The last field, and the hardest. Take your time.',
    },
];
for (const field of FIELDS) field.board = makeBoard(field.picture);

// Two people at one screen play on the square board the game began with.
const PAIR_BOARD = makeBoard(Array(6).fill('......'));
