// Doves to Their Windows: the birds and the twelve evenings.
//
// Everything is placed on a field W wide and H high. An upright screen shows the
// same field with x and y changed over: see `at` in draw.js.

const W = 720;
const H = 480;

// The colour is that of the bird's home and path too. `span` is how wide it is drawn.
const KINDS = {
    dove: { speed: 50, color: '#f2f5ff', span: 15 },
    sparrow: { speed: 40, color: '#ffbf5e', span: 12 },
    swallow: { speed: 64, color: '#7fb0ff', span: 15 },
    stork: { speed: 30, color: '#86eba6', span: 20 },
};

/**
 * birds:  how often each kind comes, against the others
 * homes:  where they are let in; a kind may have more than one
 * clouds: rain, and how far (dx, dy) it drifts each way, `period` seconds there and back
 * goal:   how many birds to bring home
 * gap:    seconds between arrivals, at the start of the evening and at its end
 * most:   how many may be in the sky at once
 * ground: the land, its fields and its trees
 */
const EVENINGS = [
    {
        name: 'The Fifth Day', ref: 'Genesis 1:20',
        verse: 'Let the waters bring forth abundantly the moving creature that hath life, and fowl that may fly above the earth in the open firmament of heaven.',
        birds: { dove: 1, sparrow: 1 },
        homes: [{ kind: 'dove', x: 520, y: 320 }, { kind: 'sparrow', x: 200, y: 160 }],
        clouds: [], goal: 8, gap: [4.4, 3.2], most: 4,
        ground: ['#2c4a3c', '#38593f', '#1d382f'],
    },
    {
        name: 'The Olive Leaf', ref: 'Genesis 8:11',
        verse: 'And the dove came in to him in the evening; and, lo, in her mouth was an olive leaf…',
        birds: { dove: 3, sparrow: 2 },
        homes: [{ kind: 'dove', x: 360, y: 240 }, { kind: 'sparrow', x: 600, y: 380 }],
        clouds: [], goal: 10, gap: [3.8, 2.8], most: 5,
        ground: ['#27505a', '#30606a', '#3a5a3c'],
    },
    {
        name: 'The Courts of the Lord', ref: 'Psalm 84:3',
        verse: 'Yea, the sparrow hath found an house, and the swallow a nest for herself, where she may lay her young…',
        birds: { dove: 1, sparrow: 2, swallow: 2 },
        homes: [{ kind: 'sparrow', x: 170, y: 340 }, { kind: 'swallow', x: 360, y: 120 }, { kind: 'dove', x: 560, y: 340 }],
        clouds: [], goal: 12, gap: [3.4, 2.5], most: 6,
        ground: ['#544a3e', '#625744', '#3b4a35'],
    },
    {
        name: 'Among the Branches', ref: 'Psalm 104:12',
        verse: 'By them shall the fowls of the heaven have their habitation, which sing among the branches.',
        birds: { dove: 1, sparrow: 1, swallow: 1 },
        homes: [{ kind: 'sparrow', x: 130, y: 130 }, { kind: 'dove', x: 590, y: 130 }, { kind: 'swallow', x: 360, y: 400 }],
        clouds: [{ x: 360, y: 210, r: 58, dx: 0, dy: 0, period: 1 }], goal: 14, gap: [3.2, 2.3], most: 6,
        ground: ['#264a34', '#2f5839', '#17341f'],
    },
    {
        name: 'The Fir Trees', ref: 'Psalm 104:17',
        verse: 'Where the birds make their nests: as for the stork, the fir trees are her house.',
        birds: { dove: 2, sparrow: 2, stork: 2 },
        homes: [{ kind: 'stork', x: 580, y: 350 }, { kind: 'dove', x: 140, y: 350 }, { kind: 'sparrow', x: 360, y: 120 }],
        clouds: [], goal: 14, gap: [3, 2.2], most: 7,
        ground: ['#1f4540', '#28524a', '#123029'],
    },
    {
        name: 'Wings like a Dove', ref: 'Psalm 55:6',
        verse: 'Oh that I had wings like a dove! for then would I fly away, and be at rest.',
        birds: { dove: 1 },
        homes: [{ kind: 'dove', x: 130, y: 240 }, { kind: 'dove', x: 590, y: 240 }],
        clouds: [{ x: 360, y: 240, r: 62, dx: 0, dy: 130, period: 26 }], goal: 18, gap: [2.4, 1.6], most: 7,
        ground: ['#5a4a3a', '#6a5842', '#473a30'],
    },
    {
        name: 'The Time of Singing', ref: 'Song of Solomon 2:12',
        verse: 'The flowers appear on the earth; the time of the singing of birds is come…',
        birds: { dove: 1, sparrow: 1, swallow: 1, stork: 1 },
        homes: [{ kind: 'dove', x: 150, y: 120 }, { kind: 'sparrow', x: 570, y: 120 }, { kind: 'swallow', x: 150, y: 360 }, { kind: 'stork', x: 570, y: 360 }],
        clouds: [], goal: 18, gap: [2.8, 2], most: 8,
        ground: ['#3b5638', '#4d6a40', '#6a4a62'],
    },
    {
        name: 'Appointed Times', ref: 'Jeremiah 8:7',
        verse: 'Yea, the stork in the heaven knoweth her appointed times; and the turtle and the crane and the swallow observe the time of their coming…',
        birds: { dove: 2, swallow: 2, stork: 3 },
        homes: [{ kind: 'stork', x: 360, y: 240 }, { kind: 'swallow', x: 120, y: 380 }, { kind: 'dove', x: 600, y: 100 }],
        clouds: [{ x: 210, y: 130, r: 52, dx: 60, dy: 0, period: 22 }, { x: 510, y: 350, r: 52, dx: 60, dy: 0, period: 28 }],
        goal: 18, gap: [2.7, 1.9], most: 8,
        ground: ['#4a4436', '#5a513c', '#2f4436'],
    },
    {
        name: 'The Fowls of the Air', ref: 'Matthew 6:26',
        verse: 'Behold the fowls of the air: for they sow not, neither do they reap, nor gather into barns; yet your heavenly Father feedeth them.',
        birds: { dove: 1, sparrow: 2, swallow: 1, stork: 1 },
        homes: [{ kind: 'stork', x: 110, y: 240 }, { kind: 'sparrow', x: 285, y: 240 }, { kind: 'dove', x: 435, y: 240 }, { kind: 'swallow', x: 610, y: 240 }],
        clouds: [], goal: 20, gap: [2.5, 1.8], most: 9,
        ground: ['#5c5434', '#75683a', '#40482c'],
    },
    {
        name: 'Two Sparrows', ref: 'Matthew 10:29',
        verse: 'Are not two sparrows sold for a farthing? and one of them shall not fall on the ground without your Father.',
        birds: { sparrow: 3, swallow: 1, dove: 1 },
        homes: [{ kind: 'sparrow', x: 110, y: 110 }, { kind: 'sparrow', x: 610, y: 370 }, { kind: 'swallow', x: 610, y: 110 }, { kind: 'dove', x: 110, y: 370 }],
        clouds: [{ x: 360, y: 240, r: 64, dx: 110, dy: 0, period: 30 }], goal: 22, gap: [2.2, 1.5], most: 9,
        ground: ['#54443c', '#655146', '#3a3f3a'],
    },
    {
        name: 'The Mustard Tree', ref: 'Matthew 13:32',
        verse: 'But when it is grown, it is the greatest among herbs, and becometh a tree, so that the birds of the air come and lodge in the branches thereof.',
        birds: { dove: 1, sparrow: 1, swallow: 1, stork: 1 },
        homes: [{ kind: 'dove', x: 360, y: 145 }, { kind: 'sparrow', x: 265, y: 240 }, { kind: 'swallow', x: 455, y: 240 }, { kind: 'stork', x: 360, y: 335 }],
        clouds: [], goal: 24, gap: [2.4, 1.7], most: 9,
        ground: ['#2d4c2c', '#3a5c33', '#6b6430'],
    },
    {
        name: 'Doves to Their Windows', ref: 'Isaiah 60:8',
        verse: 'Who are these that fly as a cloud, and as the doves to their windows?',
        birds: { dove: 4, sparrow: 2, swallow: 2, stork: 1 },
        homes: [{ kind: 'dove', x: 110, y: 130 }, { kind: 'dove', x: 610, y: 350 }, { kind: 'sparrow', x: 610, y: 120 }, { kind: 'swallow', x: 110, y: 360 }, { kind: 'stork', x: 360, y: 240 }],
        clouds: [{ x: 360, y: 90, r: 48, dx: 120, dy: 0, period: 26 }, { x: 360, y: 390, r: 48, dx: -120, dy: 0, period: 32 }],
        goal: 30, gap: [2.1, 1.4], most: 10,
        ground: ['#3c3a5a', '#4a466c', '#2a3850'],
    },
];
