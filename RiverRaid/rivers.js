// Bread upon the Waters: the twelve rivers, as data.
//
// gates:   water gates to open before the river is done.
// speed:   units a second at an even stroke.
// width:   the narrowest and the widest the river gets.
// traffic: the chance of something on each row of the river.
// swift, rocks: their share of that. The rest are rafts and reed boats, half each.
// rest:    the most rows between one resting place and the next.
// current: units a second the water carries the boat aside; below 0 is to the left.
// look:    colours of the land and the water, and what grows there.

const RIVERS = [
    {
        name: 'The Nile', ref: 'Exodus 2:3',
        verse: 'She laid it in the flags by the river’s brink.',
        gates: 4, speed: 105, width: [190, 300], traffic: 0.13, swift: 0, rocks: 0, rest: 24, current: 0,
        look: { land: '#c9a35f', shore: '#7f9a4a', water: '#2d7f94', tree: 'palm' },
    },
    {
        name: 'Arnon', ref: 'Numbers 21:13',
        verse: 'Arnon is the border of Moab, between Moab and the Amorites.',
        gates: 4, speed: 110, width: [180, 290], traffic: 0.14, swift: 0, rocks: 0, rest: 25, current: 0,
        look: { land: '#a8714a', shore: '#c79a6b', water: '#2f7389', tree: 'stone' },
    },
    {
        name: 'Jabbok', ref: 'Genesis 32:24',
        verse: 'And Jacob was left alone; and there wrestled a man with him until the breaking of the day.',
        gates: 4, speed: 115, width: [172, 280], traffic: 0.15, swift: 0.08, rocks: 0, rest: 26, current: 0,
        look: { land: '#4c5a52', shore: '#74806a', water: '#2a4f78', tree: 'cypress' },
    },
    {
        name: 'Kishon', ref: 'Judges 5:21',
        verse: 'The river of Kishon swept them away, that ancient river, the river Kishon.',
        gates: 5, speed: 120, width: [166, 275], traffic: 0.16, swift: 0.1, rocks: 0.12, rest: 27, current: 0,
        look: { land: '#6f8f4e', shore: '#a59a6a', water: '#3a7a8c', tree: 'bush' },
    },
    {
        name: 'Abana', ref: '2 Kings 5:12',
        verse: 'Are not Abana and Pharpar, rivers of Damascus, better than all the waters of Israel?',
        gates: 5, speed: 125, width: [160, 268], traffic: 0.165, swift: 0.12, rocks: 0.12, rest: 28, current: 24,
        look: { land: '#5c8a55', shore: '#93a86a', water: '#2c86a0', tree: 'cypress' },
    },
    {
        name: 'Euphrates', ref: 'Genesis 15:18',
        verse: 'Unto thy seed have I given this land, from the river of Egypt unto the great river, the river Euphrates.',
        gates: 5, speed: 130, width: [156, 300], traffic: 0.17, swift: 0.14, rocks: 0.12, rest: 29, current: 0,
        look: { land: '#bd9a58', shore: '#8a9a52', water: '#33748f', tree: 'palm' },
    },
    {
        name: 'Hiddekel', ref: 'Daniel 10:4',
        verse: 'I was by the side of the great river, which is Hiddekel.',
        gates: 5, speed: 135, width: [152, 260], traffic: 0.175, swift: 0.16, rocks: 0.14, rest: 30, current: -30,
        look: { land: '#a98d5e', shore: '#7d8c4e', water: '#3b6f86', tree: 'bush' },
    },
    {
        name: 'Ulai', ref: 'Daniel 8:2',
        verse: 'And I saw in a vision, and I was by the river of Ulai.',
        gates: 6, speed: 140, width: [148, 252], traffic: 0.18, swift: 0.18, rocks: 0.14, rest: 30, current: 0,
        look: { land: '#6b5a78', shore: '#9a86a0', water: '#35538a', tree: 'cypress' },
    },
    {
        name: 'Chebar', ref: 'Ezekiel 1:1',
        verse: 'I was among the captives by the river of Chebar, that the heavens were opened, and I saw visions of God.',
        gates: 6, speed: 145, width: [144, 246], traffic: 0.185, swift: 0.2, rocks: 0.16, rest: 31, current: 34,
        look: { land: '#b98a52', shore: '#d8b06c', water: '#2f6d9a', tree: 'palm' },
    },
    {
        name: 'Ahava', ref: 'Ezra 8:31',
        verse: 'Then we departed from the river of Ahava on the twelfth day of the first month, to go unto Jerusalem.',
        gates: 6, speed: 150, width: [140, 240], traffic: 0.19, swift: 0.22, rocks: 0.16, rest: 31, current: 0,
        look: { land: '#8d8a62', shore: '#b5a878', water: '#3b7f7c', tree: 'stone' },
    },
    {
        name: 'The river at Philippi', ref: 'Acts 16:13',
        verse: 'And on the sabbath we went out of the city by a river side, where prayer was wont to be made.',
        gates: 6, speed: 155, width: [136, 236], traffic: 0.195, swift: 0.23, rocks: 0.18, rest: 32, current: -38,
        look: { land: '#4f8462', shore: '#8fae7c', water: '#2b7f9c', tree: 'cypress' },
    },
    {
        name: 'Jordan', ref: 'Mark 1:9',
        verse: 'And it came to pass in those days, that Jesus came from Nazareth of Galilee, and was baptized of John in Jordan.',
        gates: 6, speed: 160, width: [132, 230], traffic: 0.2, swift: 0.24, rocks: 0.18, rest: 32, current: 40,
        look: { land: '#7a9a55', shore: '#c2b27a', water: '#2f8fa8', tree: 'bush' },
    },
];
