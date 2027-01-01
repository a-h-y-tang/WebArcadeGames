// Checkers: the twelve tables. `skill` is explained at bestTurn() in rules.js,
// and `wood` is the light and the dark of the board. The verses are from the
// King James Version.

const PINE = ['#ecd9b4', '#8a5a34'], WALNUT = ['#e0c9a6', '#5f3d28'];
const MEADOW = ['#eee6c8', '#54734c'], SLATE = ['#dfe3e0', '#526a80'];

const TABLES = [
    {
        name: 'The Front Porch', wood: PINE, skill: { nodes: 1, slip: 0.45 },
        verse: 'Use hospitality one to another without grudging.', ref: '1 Peter 4:9',
        tip: 'Choose a red man, then a marked square ahead of it.',
    },
    {
        name: 'The Sunday School', wood: MEADOW, skill: { nodes: 1, slip: 0.25 },
        verse: 'Suffer the little children to come unto me, and forbid them not.', ref: 'Mark 10:14',
        tip: 'Black goes first here. If you can jump, you must.',
    },
    {
        name: 'The Picnic Blanket', wood: MEADOW, skill: { nodes: 60, slip: 0.15 },
        verse: 'And they did eat, and were all filled.', ref: 'Luke 9:17',
        tip: 'Before you move, look for what Black could jump next.',
    },
    {
        name: 'The Old Oak', wood: PINE, skill: { nodes: 150, slip: 0.12 },
        verse: 'And he shall be like a tree planted by the rivers of water.', ref: 'Psalm 1:3',
        tip: 'Keep your men together. A man with one behind it is safe.',
    },
    {
        name: 'The Fellowship Hall', wood: SLATE, skill: { nodes: 300, slip: 0.1 },
        verse: 'Bear ye one another’s burdens, and so fulfil the law of Christ.', ref: 'Galatians 6:2',
        tip: 'Leave men on your back row, and Black gets no kings.',
    },
    {
        name: 'The Choir Loft', wood: WALNUT, skill: { nodes: 500, slip: 0.07 },
        verse: 'Make a joyful noise unto the LORD, all ye lands.', ref: 'Psalm 100:1',
        tip: 'Give one man to take two: Black has to jump as well.',
    },
    {
        name: 'The Soup Kitchen', wood: SLATE, skill: { nodes: 800, slip: 0.05 },
        verse: 'For I was an hungred, and ye gave me meat.', ref: 'Matthew 25:35',
        tip: 'Hold the middle. Men at the edge have only one way to go.',
    },
    {
        name: 'The Bell Tower', wood: WALNUT, skill: { nodes: 1400, slip: 0.03 },
        verse: 'Rejoice in the Lord alway: and again I say, Rejoice.', ref: 'Philippians 4:4',
        tip: 'Kings go both ways. The first to get one often wins.',
    },
    {
        name: 'The Harvest Supper', wood: PINE, skill: { nodes: 2700, slip: 0.02 },
        verse: 'In due season we shall reap, if we faint not.', ref: 'Galatians 6:9',
        tip: 'When you are ahead, trade piece for piece.',
    },
    {
        name: 'The Reading Room', wood: MEADOW, skill: { nodes: 5000, slip: 0 },
        verse: 'Study to shew thyself approved unto God.', ref: '2 Timothy 2:15',
        tip: 'Count the jumps through to the end before you trade.',
    },
    {
        name: 'The Pastor’s Study', wood: WALNUT, skill: { nodes: 10000, slip: 0 },
        verse: 'If any of you lack wisdom, let him ask of God, that giveth to all men liberally.', ref: 'James 1:5',
        tip: 'When you are behind, a king in a corner can hold a draw.',
    },
    {
        name: 'The Elders’ Table', wood: SLATE, skill: { nodes: 25000, slip: 0 },
        verse: 'With the ancient is wisdom; and in length of days understanding.', ref: 'Job 12:12',
        tip: 'The last table, and the hardest. Take your time.',
    },
];

/** You go first at the first table, and then turn about. */
const firstAt = (table) => (table % 2 ? RED : BLACK);
