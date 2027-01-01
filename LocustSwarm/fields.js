// Locust Swarm: the twelve fields, in the order they are played.
//
// swarm      up to five rows of eleven places:
//            . nobody   a b c locusts, worth more the higher they fly
//            H hardy: takes two puffs   L leaper: leaps down at the pot
// speed      how fast the swarm marches, against the first field
// huskEvery  ms between husks; huskSpeed, how fast they fall, in units a ms
// leapEvery  ms between leaps, or 0 where nobody leaps
// crop       how the field is drawn: grain, vine, tree or palm; fruit, its colour
// Verses are from the King James Version.

const FIELDS = [
    {
        name: 'Barley Field', crop: 'grain', leaf: '#b59a3c', fruit: '#ecd27a', sky: ['#27406b', '#e2b777'],
        verse: 'That which the palmerworm hath left hath the locust eaten.', ref: 'Joel 1:4',
        speed: 1, huskEvery: 1250, huskSpeed: 0.17, leapEvery: 0,
        swarm: [
            '..ccccccc..',
            '..bbbbbbb..',
            '..aaaaaaa..',
        ],
    },
    {
        name: 'Wheat Field', crop: 'grain', leaf: '#c08a2e', fruit: '#f6c44f', sky: ['#1f4a6e', '#edc987'],
        verse: 'For the wheat and for the barley; because the harvest of the field is perished.', ref: 'Joel 1:11',
        speed: 1.06, huskEvery: 1080, huskSpeed: 0.18, leapEvery: 0,
        swarm: [
            '.ccccccccc.',
            '.bbbbbbbbb.',
            '.bbbbbbbbb.',
            '.aaaaaaaaa.',
        ],
    },
    {
        name: 'Vineyard', crop: 'vine', leaf: '#4f8a3c', fruit: '#8b5fd0', sky: ['#33305f', '#d98f7b'],
        verse: 'The vine is dried up, and the fig tree languisheth.', ref: 'Joel 1:12',
        speed: 1.12, huskEvery: 980, huskSpeed: 0.185, leapEvery: 0,
        swarm: [
            'c.c.c.c.c.c',
            '.b.b.b.b.b.',
            'b.b.b.b.b.b',
            '.a.a.a.a.a.',
            'a.a.a.a.a.a',
        ],
    },
    {
        name: 'Fig Grove', crop: 'tree', leaf: '#3f7d46', fruit: '#a0527e', sky: ['#1d3a52', '#c9a06a'],
        verse: 'For a nation is come up upon my land, strong, and without number.', ref: 'Joel 1:6',
        speed: 1.18, huskEvery: 880, huskSpeed: 0.19, leapEvery: 0,
        swarm: [
            '..HHHHHHH..',
            '.bbbbbbbbb.',
            '.bbbbbbbbb.',
            '.aaaaaaaaa.',
        ],
    },
    {
        name: 'Pomegranate Garden', crop: 'tree', leaf: '#397a4c', fruit: '#e2485a', sky: ['#3b2a52', '#e08d6a'],
        verse: 'O LORD, to thee will I cry.', ref: 'Joel 1:19',
        speed: 1.25, huskEvery: 840, huskSpeed: 0.195, leapEvery: 0,
        swarm: [
            '...ccccc...',
            '.ccbbbbbcc.',
            'cbb.HHH.bbc',
            '.aabbbbbaa.',
            '...aaaaa...',
        ],
    },
    {
        name: 'Palm Grove', crop: 'palm', leaf: '#3c8a5a', fruit: '#d98a35', sky: ['#17455a', '#f0c07c'],
        verse: 'Like the noise of chariots on the tops of mountains shall they leap.', ref: 'Joel 2:5',
        speed: 1.25, huskEvery: 840, huskSpeed: 0.2, leapEvery: 3400,
        swarm: [
            '..L..L..L..',
            '.ccccccccc.',
            '.bbbbbbbbb.',
            '.aaaaaaaaa.',
        ],
    },
    {
        name: 'Apple Orchard', crop: 'tree', leaf: '#4b8b3b', fruit: '#e0503c', sky: ['#24365f', '#c7a58e'],
        verse: 'Turn ye even to me with all your heart.', ref: 'Joel 2:12',
        speed: 1.32, huskEvery: 800, huskSpeed: 0.2, leapEvery: 3200,
        swarm: [
            'LccL...LccL',
            'cbbc...cbbc',
            'bHHb...bHHb',
            'baab...baab',
            'aaaa...aaaa',
        ],
    },
    {
        name: 'Olive Terrace', crop: 'tree', leaf: '#6b8b5a', fruit: '#39492f', sky: ['#1c4152', '#b9c08a'],
        verse: 'Fear not, O land; be glad and rejoice: for the LORD will do great things.', ref: 'Joel 2:21',
        speed: 1.4, huskEvery: 760, huskSpeed: 0.21, leapEvery: 3000,
        swarm: [
            'LL.......LL',
            'cccc...cccc',
            '.bbbb.bbbb.',
            '...bbHbb...',
            '....HHH....',
        ],
    },
    {
        name: 'High Pasture', crop: 'grain', leaf: '#4f9a4a', fruit: '#a9d86a', sky: ['#1b5170', '#a9d3b0'],
        verse: 'Be not afraid, ye beasts of the field: for the pastures of the wilderness do spring.', ref: 'Joel 2:22',
        speed: 1.48, huskEvery: 720, huskSpeed: 0.215, leapEvery: 2900,
        swarm: [
            'L.cc.L.cc.L',
            'c.bb.c.bb.c',
            'b.HH.b.HH.b',
            'b.aa.b.aa.b',
            'a.aa.a.aa.a',
        ],
    },
    {
        name: 'Threshing Floor', crop: 'grain', leaf: '#c99a3a', fruit: '#ffdc7c', sky: ['#41305a', '#f0a765'],
        verse: 'And the floors shall be full of wheat.', ref: 'Joel 2:24',
        speed: 1.5, huskEvery: 710, huskSpeed: 0.215, leapEvery: 3200,
        swarm: [
            'cccLcccLccc',
            'bbbbbbbbbbb',
            'bbbbbbbbbbb',
            'aaaaaaaaaaa',
            'HHHHHHHHHHH',
        ],
    },
    {
        name: 'Garden of Zion', crop: 'vine', leaf: '#3f9150', fruit: '#f08fb0', sky: ['#20386b', '#f2b9a0'],
        verse: 'Be glad then, ye children of Zion, and rejoice in the LORD your God.', ref: 'Joel 2:23',
        speed: 1.55, huskEvery: 700, huskSpeed: 0.22, leapEvery: 2900,
        swarm: [
            'L....L....L',
            'cL..ccc..Lc',
            'bcLbbbbbLcb',
            'HbbbHHHbbbH',
            '.aaaaaaaaa.',
        ],
    },
    {
        name: 'Restored Field', crop: 'grain', leaf: '#d0a03a', fruit: '#ffe9a0', sky: ['#1f5a8a', '#ffd88a'],
        verse: 'And I will restore to you the years that the locust hath eaten.', ref: 'Joel 2:25',
        speed: 1.6, huskEvery: 680, huskSpeed: 0.22, leapEvery: 2900,
        swarm: [
            'LcLcLcLcLcL',
            'HbbbbHbbbbH',
            'bHbbHbHbbHb',
            'aaHHaaaHHaa',
            'aaaaaaaaaaa',
        ],
    },
];
