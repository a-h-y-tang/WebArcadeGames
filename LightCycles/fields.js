// Hand to the Plough: the twelve fields, one for each yoke of oxen Elisha was
// ploughing with (1 Kings 19:19). Verses are from the King James Version.
//
// `pace` is how long one stride takes, in milliseconds. `care` is how often, from
// 0 to 1, a neighbour looks round for room instead of ploughing straight on, and
// `stray` how often one turns for no reason at all.
// `lay` lists what is in the way as [kind, x, y, width, height]; each is laid
// again on the other side, so neither team has the better half.

const FIELDS = [
    {
        name: 'Abelmeholah',
        verse: 'Elisha the son of Shaphat, who was plowing with twelve yoke of oxen before him, and he with the twelfth.',
        ref: '1 Kings 19:19',
        note: 'Open ground, and a neighbour in no hurry.',
        pace: 105, care: 0, stray: 0.1, neighbours: 1, soil: '#c9a45c',
        lay: [],
    },
    {
        name: 'The Valley of Gerar',
        verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold: and the LORD blessed him.',
        ref: 'Genesis 26:12',
        note: 'Isaac’s servants have dug wells here. Plough round them.',
        pace: 100, care: 0.06, stray: 0.08, neighbours: 1, soil: '#d2ac68',
        lay: [['well', 9, 6, 2, 2], ['well', 9, 22, 2, 2]],
    },
    {
        name: 'Machpelah',
        verse: 'The field, and the cave which was therein, and all the trees that were in the field.',
        ref: 'Genesis 23:17',
        note: 'Trees stand along the borders.',
        pace: 96, care: 0.1, stray: 0.07, neighbours: 1, soil: '#b99a58',
        lay: [['tree', 3, 3, 1, 1], ['tree', 8, 2, 1, 1], ['tree', 12, 4, 1, 1], ['tree', 2, 9, 1, 1], ['tree', 3, 21, 1, 1], ['tree', 7, 26, 1, 1], ['tree', 12, 24, 1, 1], ['tree', 2, 26, 1, 1]],
    },
    {
        name: 'The Field of Boaz',
        verse: 'She went, and came, and gleaned in the field after the reapers: and her hap was to light on a part of the field belonging unto Boaz.',
        ref: 'Ruth 2:3',
        note: 'The sheaves are still out. Leave them standing.',
        pace: 92, care: 0.14, stray: 0.06, neighbours: 1, soil: '#d8b45f',
        lay: [['sheaf', 6, 7, 1, 1], ['sheaf', 10, 7, 1, 1], ['sheaf', 14, 7, 1, 1], ['sheaf', 8, 11, 1, 1], ['sheaf', 8, 19, 1, 1], ['sheaf', 6, 23, 1, 1], ['sheaf', 10, 23, 1, 1], ['sheaf', 14, 23, 1, 1]],
    },
    {
        name: 'Bethshemesh',
        verse: 'They of Bethshemesh were reaping their wheat harvest in the valley: and they lifted up their eyes, and saw the ark, and rejoiced to see it.',
        ref: '1 Samuel 6:13',
        note: 'Great stones lie in the valley, above and below.',
        pace: 89, care: 0.2, stray: 0.05, neighbours: 1, soil: '#c4a05a',
        lay: [['stone', 13, 6, 4, 4], ['stone', 13, 21, 4, 4]],
    },
    {
        name: 'Araunah’s Threshing Floor',
        verse: 'So David bought the threshingfloor and the oxen for fifty shekels of silver.',
        ref: '2 Samuel 24:24',
        note: 'Two neighbours now. The threshing floor lies in the middle.',
        pace: 87, care: 0.05, stray: 0.09, neighbours: 2, soil: '#bf9d63',
        lay: [['floor', 12, 12, 6, 6]],
    },
    {
        name: 'The Tower in the Vineyard',
        verse: 'He fenced it, and gathered out the stones thereof, and planted it with the choicest vine, and built a tower in the midst of it.',
        ref: 'Isaiah 5:2',
        note: 'One neighbour, who looks where they are going. Mind the fences.',
        pace: 84, care: 0.4, stray: 0.03, neighbours: 1, soil: '#b08a52',
        lay: [['tower', 14, 14, 2, 2], ['fence', 9, 4, 1, 8], ['fence', 9, 18, 1, 8]],
    },
    {
        name: 'The Watered Ridges',
        verse: 'Thou waterest the ridges thereof abundantly: thou settlest the furrows thereof: thou makest it soft with showers.',
        ref: 'Psalm 65:10',
        note: 'The rain has left pools between the ridges.',
        pace: 81, care: 0.12, stray: 0.06, neighbours: 2, soil: '#a98a54',
        lay: [['pool', 7, 4, 4, 3], ['pool', 12, 11, 2, 2], ['pool', 7, 23, 4, 3], ['pool', 12, 17, 2, 2]],
    },
    {
        name: 'Stony Ground',
        verse: 'And some fell on stony ground, where it had not much earth.',
        ref: 'Mark 4:5',
        note: 'Stones everywhere. Look two turns ahead.',
        pace: 78, care: 0.12, stray: 0.05, neighbours: 2, soil: '#b7a17a',
        lay: [['stone', 4, 4, 1, 1], ['stone', 9, 3, 1, 1], ['stone', 13, 6, 1, 1], ['stone', 7, 8, 1, 1], ['stone', 2, 11, 1, 1], ['stone', 11, 11, 1, 1], ['stone', 13, 14, 1, 1], ['stone', 8, 18, 1, 1], ['stone', 12, 19, 1, 1], ['stone', 3, 20, 1, 1], ['stone', 6, 24, 1, 1], ['stone', 13, 24, 1, 1], ['stone', 10, 27, 1, 1]],
    },
    {
        name: 'The Fallow Ground',
        verse: 'Sow to yourselves in righteousness, reap in mercy; break up your fallow ground: for it is time to seek the LORD.',
        ref: 'Hosea 10:12',
        note: 'Old fences run across it. One neighbour, and a careful one.',
        pace: 75, care: 0.45, stray: 0.02, neighbours: 1, soil: '#9f8a58',
        lay: [['fence', 4, 5, 8, 1], ['fence', 6, 10, 6, 1], ['fence', 6, 20, 6, 1], ['fence', 4, 25, 8, 1]],
    },
    {
        name: 'Between the Seas at Corinth',
        verse: 'He that ploweth should plow in hope.',
        ref: '1 Corinthians 9:10',
        note: 'The sea comes in on both sides. There is one way through.',
        pace: 72, care: 0.15, stray: 0.06, neighbours: 2, soil: '#cdb27a',
        lay: [['pool', 13, 0, 4, 9], ['pool', 13, 21, 4, 9]],
    },
    {
        name: 'Mount Zion',
        verse: 'They shall beat their swords into plowshares, and their spears into pruninghooks.',
        ref: 'Isaiah 2:4',
        note: 'Three neighbours, and four gates. The last field of the twelve.',
        pace: 70, care: 0.25, stray: 0.03, neighbours: 3, soil: '#d6b56a',
        lay: [['wall', 7, 7, 4, 1], ['wall', 7, 8, 1, 3], ['wall', 7, 22, 4, 1], ['wall', 7, 19, 1, 3]],
    },
];
