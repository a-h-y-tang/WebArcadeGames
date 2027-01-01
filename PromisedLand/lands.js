// Promised Land: the twelve lands, in the order the book of Joshua tells of them.
//
// `ground` is what nobody can fence: water and rock, as blocks of cells
// [x0, x1, y0, y1], counted from 0 and with both ends in. Every block must touch the
// border or another block, so that the field keeps a single edge to walk round;
// rules.spec.js checks that. `crops` is what grows once the land is claimed, and
// `soil` is the colour of the wilderness before.
//
// The whirlwind and the foxes are not set here: they grow by the land's number, as
// they always have. See whirlwindSpeed() and foxCount() in game.js.

const water = (...rect) => ({ kind: 'water', rect });
const rock = (...rect) => ({ kind: 'rock', rect });

const LANDS = [
    {
        name: 'The Jordan',
        verse: 'And all the Israelites passed over on dry ground, until all the people were passed clean over Jordan.',
        ref: 'Joshua 3:17',
        ground: [],
        crops: ['pasture', 'palms', 'wheat'],
        soil: '#59412a',
    },
    {
        name: 'Gilgal',
        verse: 'And they did eat of the old corn of the land on the morrow after the passover.',
        ref: 'Joshua 5:11',
        ground: [water(53, 58, 1, 58), water(50, 52, 1, 14), water(50, 52, 38, 58)],
        crops: ['wheat', 'pasture', 'wheat', 'palms'],
        soil: '#5f4528',
    },
    {
        name: 'Mount Ebal',
        verse: 'Then Joshua built an altar unto the LORD God of Israel in mount Ebal.',
        ref: 'Joshua 8:30',
        ground: [rock(1, 16, 1, 9), rock(1, 9, 10, 16), rock(43, 58, 50, 58), rock(50, 58, 43, 49)],
        crops: ['pasture', 'olives', 'pasture', 'vines'],
        soil: '#54432f',
    },
    {
        name: 'The Valley of Ajalon',
        verse: 'Sun, stand thou still upon Gibeon; and thou, Moon, in the valley of Ajalon.',
        ref: 'Joshua 10:12',
        ground: [rock(1, 58, 1, 5), rock(1, 20, 6, 10), rock(40, 58, 6, 10), rock(1, 58, 54, 58), rock(14, 30, 49, 53)],
        crops: ['wheat', 'vines', 'olives'],
        soil: '#5a3f33',
    },
    {
        name: 'Hebron',
        verse: 'Now therefore give me this mountain, whereof the LORD spake in that day.',
        ref: 'Joshua 14:12',
        ground: [rock(18, 41, 1, 7), rock(23, 36, 8, 14)],
        crops: ['vines', 'olives', 'vines', 'pasture'],
        soil: '#553a29',
    },
    {
        name: 'The Springs of Debir',
        verse: 'Thou hast given me a south land; give me also springs of water. And he gave her the upper springs, and the nether springs.',
        ref: 'Joshua 15:19',
        ground: [water(8, 19, 1, 8), water(12, 15, 9, 17), water(40, 51, 51, 58), water(44, 47, 42, 50)],
        crops: ['palms', 'pasture', 'vines'],
        soil: '#694a2a',
    },
    {
        name: 'The Hill Country of Ephraim',
        verse: 'But the mountain shall be thine; for it is a wood, and thou shalt cut it down.',
        ref: 'Joshua 17:18',
        ground: [rock(1, 24, 51, 58), rock(1, 17, 43, 50), rock(1, 10, 35, 42), rock(1, 4, 27, 34)],
        crops: ['olives', 'pasture', 'olives', 'vines'],
        soil: '#4b402c',
    },
    {
        name: 'Shiloh',
        verse: 'The whole congregation of the children of Israel assembled together at Shiloh, and set up the tabernacle of the congregation there.',
        ref: 'Joshua 18:1',
        ground: [
            rock(1, 12, 1, 6), rock(1, 6, 7, 12), rock(47, 58, 1, 6), rock(53, 58, 7, 12),
            rock(1, 12, 53, 58), rock(1, 6, 47, 52), rock(47, 58, 53, 58), rock(53, 58, 47, 52),
        ],
        crops: ['pasture', 'wheat', 'pasture', 'olives'],
        soil: '#57442d',
    },
    {
        name: 'Timnath-serah',
        verse: 'They gave him the city which he asked, even Timnath-serah in mount Ephraim: and he built the city, and dwelt therein.',
        ref: 'Joshua 19:50',
        ground: [rock(1, 15, 24, 35), rock(16, 19, 27, 32), rock(50, 58, 1, 12)],
        crops: ['olives', 'vines', 'wheat'],
        soil: '#5c3c2a',
    },
    {
        name: 'Kedesh in Galilee',
        verse: 'And they appointed Kedesh in Galilee in mount Naphtali.',
        ref: 'Joshua 20:7',
        ground: [water(38, 58, 34, 50), water(43, 58, 28, 33), water(44, 58, 51, 54), rock(1, 14, 1, 7)],
        crops: ['pasture', 'wheat', 'olives', 'pasture'],
        soil: '#4e4630',
    },
    {
        name: 'The Great Sea',
        verse: 'Unto the great sea toward the going down of the sun, shall be your coast.',
        ref: 'Joshua 1:4',
        ground: [water(1, 6, 1, 58), water(7, 10, 1, 11), water(7, 8, 12, 20), water(7, 10, 36, 44), water(7, 16, 45, 58)],
        crops: ['palms', 'wheat', 'pasture'],
        soil: '#6b5130',
    },
    {
        name: 'Shechem',
        verse: 'Choose you this day whom ye will serve … but as for me and my house, we will serve the LORD.',
        ref: 'Joshua 24:15',
        ground: [rock(1, 9, 20, 39), rock(10, 17, 24, 35), rock(50, 58, 20, 39), rock(42, 49, 24, 35)],
        crops: ['vines', 'olives', 'wheat', 'pasture'],
        soil: '#573a30',
    },
];
