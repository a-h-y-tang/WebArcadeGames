// Ice Like Morsels: the twelve waters, from the first frost to the thaw.
//
//   floes  how many large floes of each kind are there at the start
//   pace   how fast they drift, against the first water
//   wind   where the wind pushes the boat: [right, down], or 'turning'
//   water  the colours of the water, top and bottom
//
// Verses are from the King James Version.

const WATERS = [
    {
        name: 'Hoarfrost', ref: 'Psalm 147:16',
        verse: 'He giveth snow like wool: he scattereth the hoarfrost like ashes.',
        floes: { white: 3 }, pace: 1, water: ['#2d6f8f', '#1c4a68'],
    },
    {
        name: 'Narrow Water', ref: 'Job 37:10',
        verse: 'By the breath of God frost is given: and the breadth of the waters is straitened.',
        floes: { white: 4 }, pace: 1.05, water: ['#2b6b93', '#1a4568'],
    },
    {
        name: 'Hoary Frost', ref: 'Job 38:29',
        verse: 'Out of whose womb came the ice? and the hoary frost of heaven, who hath gendered it?',
        floes: { white: 5 }, pace: 1.1, water: ['#28628f', '#183e63'],
    },
    {
        name: 'Waters Like Stone', ref: 'Job 38:30',
        verse: 'The waters are hid as with a stone, and the face of the deep is frozen.',
        floes: { white: 3, blue: 1 }, pace: 1.1, water: ['#27577f', '#163656'],
    },
    {
        name: 'Treasures of the Snow', ref: 'Job 38:22',
        verse: 'Hast thou entered into the treasures of the snow? or hast thou seen the treasures of the hail,',
        floes: { white: 3, blue: 2 }, pace: 1.15, water: ['#315a83', '#1b3557'],
    },
    {
        name: 'Ice Like Morsels', ref: 'Psalm 147:17',
        verse: 'He casteth forth his ice like morsels: who can stand before his cold?',
        floes: { white: 3, green: 2 }, pace: 1.15, water: ['#2f5279', '#182f50'],
    },
    {
        name: 'Cold out of the North', ref: 'Job 37:9',
        verse: 'Out of the south cometh the whirlwind: and cold out of the north.',
        floes: { white: 4, green: 1 }, pace: 1.2, wind: [0, 1], water: ['#2c4a70', '#162a49'],
    },
    {
        name: 'Stormy Wind', ref: 'Psalm 148:8',
        verse: 'Fire, and hail; snow, and vapour; stormy wind fulfilling his word:',
        floes: { white: 3, blue: 1, green: 2 }, pace: 1.2, wind: 'turning', water: ['#35476a', '#1b2743'],
    },
    {
        name: 'Blackish Brooks', ref: 'Job 6:16',
        verse: 'Which are blackish by reason of the ice, and wherein the snow is hid:',
        floes: { white: 2, blue: 4 }, pace: 1.25, water: ['#26344d', '#121b2d'],
    },
    {
        name: 'Summer and Winter', ref: 'Psalm 74:17',
        verse: 'Thou hast set all the borders of the earth: thou hast made summer and winter.',
        floes: { white: 3, blue: 2, green: 2 }, pace: 1.3, water: ['#2b5a78', '#1a3a4e'],
    },
    {
        name: 'The Winter Is Past', ref: 'Song of Solomon 2:11',
        verse: 'For, lo, the winter is past, the rain is over and gone;',
        floes: { white: 4, blue: 2, green: 2 }, pace: 1.35, wind: [0, -1], water: ['#2c7484', '#1a4c59'],
    },
    {
        name: 'The Waters Flow', ref: 'Psalm 147:18',
        verse: 'He sendeth out his word, and melteth them: he causeth his wind to blow, and the waters flow.',
        floes: { white: 4, blue: 2, green: 3 }, pace: 1.4, wind: 'turning', water: ['#2f8a8a', '#1b5a60'],
    },
];
