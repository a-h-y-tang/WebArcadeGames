// Dots and Boxes: the twelve fields. In a picture '.' is a box and '#' is not;
// `gap` says what is there instead, a tree unless given. `skill` is explained at
// bestLine() in rules.js. Each field has an odd number of boxes, so that none can
// end in a draw. The verses are from the King James Version.

const FIELDS = [
    {
        name: 'The Home Pasture', skill: { slip: 0.45, playouts: 0 },
        picture: ['...', '...', '...'],
        verse: 'Let there be no strife, I pray thee, between me and thee.', ref: 'Genesis 13:8',
        tip: 'Draw a line between any two dots. Close a box and it is yours.',
    },
    {
        name: 'The Sheep of His Pasture', skill: { slip: 0.35, playouts: 0 },
        picture: ['...', '...', '...', '...', '...'],
        verse: 'We are his people, and the sheep of his pasture.', ref: 'Psalm 100:3',
        tip: 'A box with three sides drawn is there for the taking. Leave none for red.',
    },
    {
        name: 'Still Waters', gap: 'water', skill: { slip: 0.25, playouts: 0 },
        picture: ['.....', '..#..', '.....', '.....'],
        verse: 'He leadeth me beside the still waters.', ref: 'Psalm 23:2',
        tip: 'There is no box on the water, but the lines round it count.',
    },
    {
        name: 'In and Out', skill: { slip: 0.17, playouts: 0 },
        picture: ['.....', '.....', '##.##', '.....', '.....'],
        verse: 'He shall be saved, and shall go in and out, and find pasture.', ref: 'John 10:9',
        tip: 'Two meadows with a gate between them.',
    },
    {
        name: 'The Good Pasture', skill: { slip: 0.1, playouts: 0 },
        picture: ['.....', '.....', '.....', '.....', '.....'],
        verse: 'I will feed them in a good pasture.', ref: 'Ezekiel 34:14',
        tip: 'When every line gives something away, give away the fewest boxes.',
    },
    {
        name: 'Room for Us', gap: 'well', skill: { slip: 0.06, playouts: 0 },
        picture: ['.....', '.....', '..#..', '.....', '.....', '.....'],
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.', ref: 'Genesis 26:22',
        tip: 'Boxes in a row, each open at both ends, will all be taken in one turn.',
    },
    {
        name: 'The Youngest Son', skill: { slip: 0.02, playouts: 0 },
        picture: ['#...#', '.....', '.....', '.....', '#...#'],
        verse: 'There remaineth yet the youngest, and, behold, he keepeth the sheep.', ref: '1 Samuel 16:11',
        tip: 'Try to make red the first to run out of harmless lines.',
    },
    {
        name: 'Booths for the Cattle', gap: 'tent', skill: { slip: 0.12, playouts: 1 },
        picture: ['......', '.#....', '......', '...#..', '......', '....#.'],
        verse: 'Jacob journeyed to Succoth… and made booths for his cattle.', ref: 'Genesis 33:17',
        tip: 'You need not take every box. Leaving the last two can win the next row.',
    },
    {
        name: 'A Thousand Hills', gap: 'stone', skill: { slip: 0.08, playouts: 2 },
        picture: ['......', '......', '..#...', '......', '......', '......'],
        verse: 'For every beast of the forest is mine, and the cattle upon a thousand hills.', ref: 'Psalm 50:10',
        tip: 'Count the long rows before the harmless lines run out.',
    },
    {
        name: 'The Midst of the Fold', gap: 'water', skill: { slip: 0.05, playouts: 3 },
        picture: ['.....', '.....', '.....', '.#.#.', '.....', '.....', '.....'],
        verse: 'As the flock in the midst of their fold.', ref: 'Micah 2:12',
        tip: 'One harmless line more or less decides who must open the first row.',
    },
    {
        name: 'Sheepfolds of Gad', gap: 'stone', skill: { slip: 0.04, playouts: 4 },
        picture: ['..#..', '..#..', '.....', '.....', '.....', '..#..', '..#..'],
        verse: 'We will build sheepfolds here for our cattle, and cities for our little ones.', ref: 'Numbers 32:16',
        tip: 'The arms make long rows. Who will have to open one?',
    },
    {
        name: 'One Fold', skill: { slip: 0.03, playouts: 6 },
        picture: ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
        verse: 'There shall be one fold, and one shepherd.', ref: 'John 10:16',
        tip: 'The last field, and the hardest. Take your time.',
    },
];
for (const field of FIELDS) field.board = makeBoard(field.picture);

// Two people at one screen play on the square board the game began with.
const PAIR_BOARD = makeBoard(Array(4).fill('....'));
