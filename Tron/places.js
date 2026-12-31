// Pleasant Places: the twelve places. Verses are from the King James Version.
//
// `pace` is how long one stride takes, in milliseconds. `care` is how often, from
// 0 to 1, the neighbour looks round for room instead of walking straight on, and
// `stray` how often they turn for no reason at all.
// `sides` are the rows, first and last, where the left and right edges are open: a
// line that goes out one side comes in at the other. `ends` are the columns where
// the top and bottom are.
// `lay` lists what is in the way as [kind, x, y, width, height]; each is laid
// again on the other side, so neither walker has the better half.

const PLACES = [
    {
        name: 'Between Bethel and Hai',
        verse: 'If thou wilt take the left hand, then I will go to the right; or if thou depart to the right hand, then I will go to the left.',
        ref: 'Genesis 13:9',
        note: 'Open ground, and a neighbour in no hurry.',
        pace: 95, care: 0, stray: 0.09, land: '#a9b56a',
        lay: [],
    },
    {
        name: 'Elim',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees: and they encamped there by the waters.',
        ref: 'Exodus 15:27',
        note: 'Twelve wells of water. Go round them.',
        pace: 91, care: 0.08, stray: 0.07, land: '#cdb877',
        lay: [['well', 9, 8, 2, 2], ['well', 15, 5, 2, 2], ['well', 15, 12, 2, 2], ['well', 9, 30, 2, 2], ['well', 15, 33, 2, 2], ['well', 15, 26, 2, 2]],
    },
    {
        name: 'Rehoboth',
        verse: 'And he called the name of it Rehoboth; and he said, For now the LORD hath made room for us, and we shall be fruitful in the land.',
        ref: 'Genesis 26:22',
        note: 'Room at last: the sides are open. Go out by one, and you come in at the other.',
        pace: 88, care: 0.12, stray: 0.06, land: '#c4b56c',
        sides: [4, 13],
        lay: [['well', 19, 28, 2, 2]],
    },
    {
        name: 'The Plain of Mamre',
        verse: 'Then Abram removed his tent, and came and dwelt in the plain of Mamre, which is in Hebron, and built there an altar unto the LORD.',
        ref: 'Genesis 13:18',
        note: 'Great oaks stand about the plain.',
        pace: 85, care: 0.18, stray: 0.06, land: '#9fb163',
        lay: [['oak', 6, 7, 2, 2], ['oak', 13, 4, 2, 2], ['oak', 15, 13, 2, 2], ['oak', 4, 28, 2, 2], ['oak', 11, 31, 2, 2], ['oak', 16, 25, 2, 2]],
    },
    {
        name: 'Sharon',
        verse: 'I am the rose of Sharon, and the lily of the valleys.',
        ref: 'Song of Solomon 2:1',
        note: 'Beds of flowers. Leave them as they are.',
        pace: 82, care: 0.24, stray: 0.05, land: '#93b765',
        lay: [['flowers', 8, 6, 6, 2], ['flowers', 17, 11, 6, 2], ['flowers', 17, 27, 6, 2], ['flowers', 8, 32, 6, 2]],
    },
    {
        name: 'Jericho',
        verse: 'And the south, and the plain of the valley of Jericho, the city of palm trees, unto Zoar.',
        ref: 'Deuteronomy 34:3',
        note: 'Palm trees everywhere. Look two turns ahead.',
        pace: 79, care: 0.28, stray: 0.05, land: '#cfb775',
        lay: [
            ['palm', 4, 5, 1, 1], ['palm', 9, 3, 1, 1], ['palm', 14, 6, 1, 1], ['palm', 18, 3, 1, 1], ['palm', 7, 10, 1, 1], ['palm', 12, 12, 1, 1], ['palm', 17, 10, 1, 1], ['palm', 3, 14, 1, 1],
            ['palm', 16, 16, 1, 1], ['palm', 17, 24, 1, 1], ['palm', 4, 26, 1, 1], ['palm', 10, 25, 1, 1], ['palm', 14, 29, 1, 1], ['palm', 7, 31, 1, 1], ['palm', 18, 33, 1, 1], ['palm', 3, 35, 1, 1], ['palm', 12, 36, 1, 1],
        ],
    },
    {
        name: 'The Vineyards of Engedi',
        verse: 'My beloved is unto me as a cluster of camphire in the vineyards of Engedi.',
        ref: 'Song of Solomon 1:14',
        note: 'Rows of vines, with the way open above and below.',
        pace: 76, care: 0.32, stray: 0.04, land: '#b9b06a',
        ends: [14, 25],
        lay: [['vine', 8, 6, 1, 9], ['vine', 12, 6, 1, 9], ['vine', 8, 25, 1, 9], ['vine', 12, 25, 1, 9]],
    },
    {
        name: 'The Plain of Jordan',
        verse: 'And Lot lifted up his eyes, and beheld all the plain of Jordan, that it was well watered every where.',
        ref: 'Genesis 13:10',
        note: 'The river runs down the middle. It can be forded in three places.',
        pace: 73, care: 0.32, stray: 0.04, land: '#8fae5f',
        lay: [['water', 18, 0, 4, 7], ['water', 18, 13, 4, 4], ['water', 18, 23, 4, 4], ['water', 18, 33, 4, 7]],
    },
    {
        name: 'Lebanon',
        verse: 'The trees of the LORD are full of sap; the cedars of Lebanon, which he hath planted.',
        ref: 'Psalm 104:16',
        note: 'Cedars, and rock between them.',
        pace: 70, care: 0.38, stray: 0.03, land: '#8ea271',
        lay: [
            ['cedar', 5, 4, 2, 2], ['cedar', 11, 8, 2, 2], ['cedar', 16, 3, 2, 2], ['stone', 3, 11, 3, 2], ['cedar', 14, 15, 2, 2],
            ['cedar', 14, 23, 2, 2], ['stone', 3, 27, 3, 2], ['cedar', 11, 30, 2, 2], ['cedar', 5, 34, 2, 2], ['cedar', 16, 35, 2, 2],
        ],
    },
    {
        name: 'The Land of Gennesaret',
        verse: 'And when they had passed over, they came into the land of Gennesaret, and drew to the shore.',
        ref: 'Mark 6:53',
        note: 'A lake in the middle, and open sides above it and below.',
        pace: 67, care: 0.42, stray: 0.03, land: '#9ab565',
        sides: [2, 8], ends: [5, 34],
        lay: [['water', 14, 14, 12, 12]],
    },
    {
        name: 'Carmel',
        verse: 'It shall blossom abundantly, and rejoice even with joy and singing: the glory of Lebanon shall be given unto it, the excellency of Carmel and Sharon.',
        ref: 'Isaiah 35:2',
        note: 'Ridges of rock, and a neighbour who looks where they are going.',
        pace: 63, care: 0.5, stray: 0.02, land: '#97ac68',
        lay: [['stone', 5, 9, 10, 1], ['stone', 14, 14, 4, 1], ['stone', 14, 25, 4, 1], ['stone', 5, 30, 10, 1], ['flowers', 18, 4, 4, 2], ['flowers', 18, 34, 4, 2]],
    },
    {
        name: 'Jerusalem',
        verse: 'I lifted up mine eyes again, and looked, and behold a man with a measuring line in his hand.',
        ref: 'Zechariah 2:1',
        note: 'Four corners of the wall, and every road open. The last place of the twelve.',
        pace: 60, care: 0.55, stray: 0.02, land: '#c8b780',
        sides: [17, 22], ends: [17, 22],
        lay: [['wall', 10, 10, 6, 1], ['wall', 10, 11, 1, 5], ['wall', 10, 29, 6, 1], ['wall', 10, 24, 1, 5]],
    },
];
