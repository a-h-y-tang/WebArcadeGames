// Unto the Hills: the twelve hills. A shape has rows of 1, 2, 3... places with a
// card at each #, so every card lies under two of the row below. `turns` is how
// many times the pack may be gone through. `deals` are seeds for the shuffle, all
// known to have a way to the top; DESIGN.md says how they were chosen.

const fullHill = (rows) => Array.from({ length: rows }, (_, r) => '#'.repeat(r + 1));

const HILLS = [
    {
        name: 'Ararat', ref: 'Genesis 8:4',
        verse: 'And the ark rested in the seventh month, on the seventeenth day of the month, upon the mountains of Ararat.',
        shape: fullHill(5), turns: 3, deals: [6, 7, 22, 24, 27, 43],
    },
    {
        name: 'Moriah', ref: 'Genesis 22:14',
        verse: 'In the mount of the LORD it shall be seen.',
        shape: ['.', '..', '###', '####', '#####', '######'], turns: 3, deals: [46, 48, 53, 66, 80, 82],
    },
    {
        name: 'Sinai', ref: 'Exodus 19:20',
        verse: 'The LORD called Moses up to the top of the mount; and Moses went up.',
        shape: fullHill(6), turns: 3, deals: [132, 173, 228, 255, 348, 379],
    },
    {
        name: 'Nebo', ref: 'Deuteronomy 34:1',
        verse: 'And Moses went up from the plains of Moab unto the mountain of Nebo, to the top of Pisgah.',
        shape: ['.', '..', '...', '####', '#####', '######', '#######'], turns: 3, deals: [417, 433, 514, 542, 550, 570],
    },
    {
        name: 'Ebal and Gerizim', ref: 'Joshua 8:33',
        verse: 'Half of them over against mount Gerizim, and half of them over against mount Ebal.',
        shape: ['.', '..', '...', '#..#', '##.##', '######', '#######'], turns: 3, deals: [656, 658, 802, 808, 827, 854],
    },
    {
        name: 'Hebron', ref: 'Joshua 14:12',
        verse: 'Now therefore give me this mountain.',
        shape: ['.', '..', '###', '####', '#####', '######', '#######'], turns: 3, deals: [908, 919, 951, 979, 1001, 1118],
    },
    {
        name: 'Tabor', ref: 'Judges 4:14',
        verse: 'So Barak went down from mount Tabor, and ten thousand men after him.',
        shape: fullHill(7), turns: 3, deals: [1222, 1269, 1423, 1427, 1500, 1575],
    },
    {
        name: 'Zion', ref: 'Psalm 48:2',
        verse: 'Beautiful for situation, the joy of the whole earth, is mount Zion.',
        shape: fullHill(7), turns: 3, deals: [2084, 2194, 2503, 2591, 2604, 2816],
    },
    {
        name: 'Carmel', ref: '1 Kings 18:42',
        verse: 'And Elijah went up to the top of Carmel.',
        shape: fullHill(7), turns: 3, deals: [2845, 2898, 3188, 3440, 3462, 3489],
    },
    {
        name: 'Hermon', ref: 'Psalm 133:3',
        verse: 'As the dew of Hermon, and as the dew that descended upon the mountains of Zion.',
        shape: fullHill(7), turns: 2, deals: [3537, 4069, 4189, 4444, 4502, 4758],
    },
    {
        name: 'A Mountain in Galilee', ref: 'Matthew 5:1',
        verse: 'And seeing the multitudes, he went up into a mountain: and when he was set, his disciples came unto him.',
        shape: fullHill(7), turns: 2, deals: [5728, 5933, 6505, 6924, 7617, 8691],
    },
    {
        name: 'Olivet', ref: 'Acts 1:12',
        verse: 'Then returned they unto Jerusalem from the mount called Olivet.',
        shape: fullHill(7), turns: 2, deals: [9525, 9726, 10225, 11310, 11591, 11900],
    },
];
