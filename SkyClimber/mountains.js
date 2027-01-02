// Clefts of the Rock: the twelve mountains, in the order the Bible comes to them.
//
// `face` is a piece of the rock, top row first, laid over itself from the third row
// up to just below the summit: '.' is a cleft to hold, '#' is bare rock. The two rows
// at the foot and the summit are always all clefts. Going sideways takes two open rows
// together, as the hands must be staggered to pass. `colours` are the sky at the top
// and at the bottom, the rock, and its shaded parts.

const MOUNTAINS = [
    {
        name: 'Ararat', ref: 'Genesis 8:4', colours: ['#5f93c4', '#dfeaf0', '#8d8a86', '#67635f'],
        verse: 'And the ark rested in the seventh month, on the seventeenth day of the month, upon the mountains of Ararat.',
        face: ['.......'],
    },
    {
        name: 'Moriah', ref: 'Genesis 22:14', colours: ['#6fa3cf', '#f7e6c4', '#b39a74', '#8a7352'],
        verse: 'In the mount of the LORD it shall be seen.',
        face: [
            '#.....#',
            '.......',
            '...#...',
            '.......',
        ],
    },
    {
        name: 'Sinai', ref: 'Exodus 19:20', colours: ['#4a4f74', '#e9a86f', '#a5654a', '#7a4533'],
        verse: 'And the LORD called Moses up to the top of the mount; and Moses went up.',
        face: [
            '.......',
            '.#...#.',
            '.......',
            '..#.#..',
            '.......',
            '...#...',
        ],
    },
    {
        name: 'Hor', ref: 'Numbers 20:27', colours: ['#7fa7cc', '#f3d9b8', '#b5785a', '#8a563f'],
        verse: 'And Moses did as the LORD commanded: and they went up into mount Hor in the sight of all the congregation.',
        face: [
            '##.....',
            '##.....',
            '.......',
            '.....##',
            '.....##',
            '.......',
        ],
    },
    {
        name: 'Nebo', ref: 'Deuteronomy 34:1', colours: ['#6d8fc0', '#f5cfa0', '#a98c63', '#7f6645'],
        verse: 'And Moses went up from the plains of Moab unto the mountain of Nebo, to the top of Pisgah, that is over against Jericho.',
        face: [
            '..###..',
            '.......',
            '#.....#',
            '.......',
            '...#...',
            '.......',
        ],
    },
    {
        name: 'Hebron', ref: 'Joshua 14:12', colours: ['#5b9bd0', '#e3f0dd', '#9a9478', '#716c54'],
        verse: 'Now therefore give me this mountain, whereof the LORD spake in that day.',
        face: [
            '###....',
            '##.....',
            '.......',
            '....###',
            '.....##',
            '.......',
            '...#...',
            '.......',
        ],
    },
    {
        name: 'Tabor', ref: 'Psalm 89:12', colours: ['#4f93cc', '#d9efe0', '#82906c', '#5f6b4d'],
        verse: 'The north and the south thou hast created them: Tabor and Hermon shall rejoice in thy name.',
        face: [
            '#.....#',
            '##...##',
            '#.....#',
            '.......',
            '..#.#..',
            '.......',
        ],
    },
    {
        name: 'Bozez', ref: '1 Samuel 14:13', colours: ['#73a5d6', '#fdf0cf', '#c9b48d', '#9c8763'],
        verse: 'And Jonathan climbed up upon his hands and upon his feet, and his armourbearer after him.',
        face: [
            '###....',
            '##.....',
            '.......',
            '.......',
            '.....##',
            '....###',
            '.......',
            '.......',
        ],
    },
    {
        name: 'Carmel', ref: '1 Kings 18:42', colours: ['#47657f', '#bccbd2', '#7d8576', '#586052'],
        verse: 'And Elijah went up to the top of Carmel; and he cast himself down upon the earth, and put his face between his knees.',
        face: [
            '..#.#..',
            '..#.#..',
            '.......',
            '.......',
            '#..#..#',
            '.......',
            '.......',
        ],
    },
    {
        name: 'Zion', ref: 'Psalm 24:3', colours: ['#5f86c6', '#fbdcae', '#c2a06e', '#957648'],
        verse: 'Who shall ascend into the hill of the LORD? or who shall stand in his holy place?',
        face: [
            '##...##',
            '##...##',
            '.......',
            '...#...',
            '..###..',
            '...#...',
            '.......',
        ],
    },
    {
        name: 'The Mount', ref: 'Matthew 5:1', colours: ['#63a8dc', '#f3f3d2', '#91986b', '#6a7049'],
        verse: 'And seeing the multitudes, he went up into a mountain: and when he was set, his disciples came unto him.',
        face: [
            '####...',
            '###....',
            '.......',
            '.......',
            '....###',
            '...####',
            '.......',
            '.......',
        ],
    },
    {
        name: 'The High Mountain', ref: 'Revelation 21:10', colours: ['#8a7fc4', '#ffe9b8', '#b59ab0', '#87708a'],
        verse: 'And he carried me away in the spirit to a great and high mountain, and shewed me that great city, the holy Jerusalem, descending out of heaven from God.',
        face: [
            '##..###',
            '##..###',
            '.......',
            '.......',
            '###..##',
            '###..##',
            '.......',
            '.......',
        ],
    },
];
