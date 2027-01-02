// Ski Slalom: the twelve hills, from first to last.
//
// gates: how many.  half: half the width of a gate.  trees: how many.
// swing: the least and the most the line goes across from one gate to the next.
// room: how far trees keep from that line, besides the space the skier takes up.
// The gates and trees themselves are laid out by buildCourse() in game.js, the same way
// every time.

// snow: top and bottom of the picture.  ink: lettering.  flakes: how much is falling.
const MORNING = { snow: ['#eaf4ff', '#cfe4f7'], ink: '#0d3c61', flakes: 0 };
const SNOWFALL = { snow: ['#dfe7ef', '#c3d0dd'], ink: '#1b3550', flakes: 60 };
const EVENING = { snow: ['#ffe9dc', '#e6c9d6'], ink: '#5a2440', flakes: 0 };
const NIGHT = { snow: ['#a9bbdc', '#8a9fc8'], ink: '#0b1838', flakes: 30 };

const HILLS = [
    { name: 'First Snow', ref: 'Job 37:6', verse: 'For he saith to the snow, Be thou on the earth.', gates: 12, half: 62, trees: 26, swing: [110, 180], room: 30, ...MORNING },
    { name: 'Snow like Wool', ref: 'Psalm 147:16', verse: 'He giveth snow like wool: he scattereth the hoarfrost like ashes.', gates: 12, half: 57, trees: 35, swing: [120, 190], room: 28, ...SNOWFALL },
    { name: 'Summer and Winter', ref: 'Psalm 74:17', verse: 'Thou hast made summer and winter.', gates: 12, half: 52, trees: 44, swing: [130, 200], room: 26, ...EVENING },
    { name: 'White in Salmon', ref: 'Psalm 68:14', verse: 'It was white as snow in Salmon.', gates: 12, half: 47, trees: 53, swing: [140, 205], room: 24, ...NIGHT },
    { name: 'Snow in Harvest', ref: 'Proverbs 25:13', verse: 'As the cold of snow in the time of harvest, so is a faithful messenger to them that send him.', gates: 14, half: 44, trees: 62, swing: [145, 210], room: 22, ...MORNING },
    { name: 'The Snow of Lebanon', ref: 'Jeremiah 18:14', verse: 'Will a man leave the snow of Lebanon which cometh from the rock of the field?', gates: 14, half: 42, trees: 71, swing: [150, 215], room: 20, ...SNOWFALL },
    { name: 'The Breath of Frost', ref: 'Job 37:10', verse: 'By the breath of God frost is given: and the breadth of the waters is straitened.', gates: 14, half: 40, trees: 80, swing: [155, 220], room: 18, ...EVENING },
    { name: 'Strength of the Hills', ref: 'Psalm 95:4', verse: 'The strength of the hills is his also.', gates: 14, half: 38, trees: 89, swing: [160, 220], room: 17, ...NIGHT },
    { name: 'Stormy Wind', ref: 'Psalm 148:8', verse: 'Fire, and hail; snow, and vapour; stormy wind fulfilling his word.', gates: 16, half: 37, trees: 98, swing: [165, 225], room: 16, ...SNOWFALL },
    { name: 'Ice like Morsels', ref: 'Psalm 147:17', verse: 'He casteth forth his ice like morsels: who can stand before his cold?', gates: 16, half: 36, trees: 107, swing: [170, 225], room: 15, ...MORNING },
    { name: 'Treasures of the Snow', ref: 'Job 38:22', verse: 'Hast thou entered into the treasures of the snow?', gates: 16, half: 35, trees: 116, swing: [175, 230], room: 14, ...EVENING },
    { name: 'Whiter than Snow', ref: 'Psalm 51:7', verse: 'Wash me, and I shall be whiter than snow.', gates: 16, half: 34, trees: 125, swing: [180, 230], room: 13, ...NIGHT },
];
