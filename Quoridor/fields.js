// Hedge of Thorns: the twelve fields, in order. Verses are from the King James
// Version.
//
//   size   squares along each side
//   stock  hedges each traveller may plant
//   start  the column you start in, if not the middle
//   old    hedges already there. Each is listed once: its twin, turned about
//          the middle, is added by newPosition(), so neither side is favoured
//   skill  how the other traveller plays: see bestMove() in rules.js

const FIELDS = [
    {
        name: 'The Plain Path', ref: 'Psalm 27:11',
        verse: 'Teach me thy way, O LORD, and lead me in a plain path…',
        tip: 'Walk to the far side before the other traveller reaches yours.',
        size: 7, stock: 4, start: 2, skill: { nodes: 0, slip: 1 },
    },
    {
        name: 'The Field of Boaz', ref: 'Ruth 2:3',
        verse: 'And she went, and came, and gleaned in the field after the reapers…',
        tip: 'A hedge that costs them two steps is worth more than one step of yours.',
        size: 7, stock: 5, start: 2, skill: { nodes: 60, slip: 0.6 },
    },
    {
        name: 'Isaac at Eventide', ref: 'Genesis 24:63',
        verse: 'And Isaac went out to meditate in the field at the eventide…',
        tip: 'Old hedges are already here. Build on to them.',
        size: 7, stock: 5, old: ['h21'], skill: { nodes: 60, slip: 0.45 },
    },
    {
        name: 'The Old Paths', ref: 'Jeremiah 6:16',
        verse: '…ask for the old paths, where is the good way, and walk therein, and ye shall find rest for your souls.',
        tip: 'A wider field, and more hedges. Do not spend them all early.',
        size: 9, stock: 8, start: 3, skill: { nodes: 100, slip: 0.35 },
    },
    {
        name: 'A Path of the Vineyards', ref: 'Numbers 22:24',
        verse: '…a path of the vineyards, a wall being on this side, and a wall on that side.',
        tip: 'The middle is a lane. Think before you walk into it.',
        size: 9, stock: 8, start: 3, old: ['v33', 'v34'], skill: { nodes: 150, slip: 0.25 },
    },
    {
        name: 'Highways and Hedges', ref: 'Luke 14:23',
        verse: 'Go out into the highways and hedges, and compel them to come in, that my house may be filled.',
        tip: 'Leave yourself two ways home, and one hedge cannot close both.',
        size: 9, stock: 10, skill: { nodes: 200, slip: 0.15 },
    },
    {
        name: 'Hedged Round About', ref: 'Matthew 21:33',
        verse: 'There was a certain householder, which planted a vineyard, and hedged it round about…',
        tip: 'Go round the vineyard, or through the gaps.',
        size: 9, stock: 8, start: 3, old: ['h22', 'h24', 'v32'], skill: { nodes: 300, slip: 0.1 },
    },
    {
        name: 'All Grown Over', ref: 'Proverbs 24:31',
        verse: 'And, lo, it was all grown over with thorns, and nettles had covered the face thereof…',
        tip: 'Thorns everywhere. A single hedge can add many steps.',
        size: 9, stock: 6, start: 5, old: ['h11', 'v24', 'h26', 'v31'], skill: { nodes: 400, slip: 0.15 },
    },
    {
        name: 'The Crooked Made Straight', ref: 'Isaiah 40:4',
        verse: '…and the crooked shall be made straight, and the rough places plain.',
        tip: 'Plant a hedge beside your own path, and it cannot be closed there.',
        size: 9, stock: 8, old: ['h13', 'h31'], skill: { nodes: 600, slip: 0 },
    },
    {
        name: 'The Thicket', ref: 'Genesis 22:13',
        verse: '…and behold behind him a ram caught in a thicket by his horns…',
        tip: 'The thicket fills the middle. Choose your side early.',
        size: 9, stock: 8, old: ['h23', 'v32', 'v34'], skill: { nodes: 1000, slip: 0 },
    },
    {
        name: 'The Gap in the Hedge', ref: 'Ezekiel 22:30',
        verse: 'And I sought for a man among them, that should make up the hedge, and stand in the gap before me…',
        tip: 'There are few gaps here. Mind who can close them.',
        size: 9, stock: 7, start: 3, old: ['h30', 'h33'], skill: { nodes: 1800, slip: 0 },
    },
    {
        name: 'A Hedge of Thorns', ref: 'Proverbs 15:19',
        verse: 'The way of the slothful man is as an hedge of thorns: but the way of the righteous is made plain.',
        tip: 'The last field. Every hedge counts.',
        size: 9, stock: 10, skill: { nodes: 6000, slip: 0 },
    },
];

/** The plain field of the classic game: nine squares each way and no hedges. */
const CLASSIC_FIELD = 12;

const HINT_SKILL = { nodes: 6000, slip: 0 };
