// Hex: twelve crossings in the Bible, where people found a way through to the
// other side. `size` is the board, `first` the side that opens, and `skill` is
// explained at bestMove() in think.js. The verses are from the King James Version.

/** Cells on and near the edge, where Blue can open without giving away too strong a stone. */
const quietOpenings = (size) => [2, size + 3, size - 2];

const PLACES = [
    {
        name: 'Sichem', size: 5, first: RED, skill: { playouts: 20, slip: 0.4 },
        verse: 'And Abram passed through the land unto the place of Sichem.', ref: 'Genesis 12:6',
        tip: 'Join the red top to the red bottom with a chain of red stones.',
    },
    {
        name: 'The Ford of Jabbok', size: 6, first: RED, skill: { playouts: 40, slip: 0.3 },
        verse: 'And he rose up that night … and passed over the ford Jabbok.', ref: 'Genesis 32:22',
        tip: 'Every cell touches six others, so a chain can lean either way.',
    },
    {
        name: 'The Red Sea', size: 7, first: RED, skill: { playouts: 80, slip: 0.2 },
        verse: 'And the children of Israel went into the midst of the sea upon the dry ground.', ref: 'Exodus 14:22',
        tip: 'Leave a bridge: two stones with two empty cells between them.',
    },
    {
        name: 'The Brook Zered', size: 7, first: RED, skill: { playouts: 150, slip: 0.12, swap: true },
        verse: 'Now rise up, said I, and get you over the brook Zered.', ref: 'Deuteronomy 2:13',
        tip: 'From here Blue may take your first stone. Start away from the middle.',
    },
    {
        name: 'The River Arnon', size: 8, first: BLUE, skill: { playouts: 150, slip: 0.1, open: quietOpenings(8) },
        verse: 'Rise ye up, take your journey, and pass over the river Arnon.', ref: 'Deuteronomy 2:24',
        tip: 'Blue opens here. Answer its stone, or press Swap to take it.',
    },
    {
        name: 'The Jordan', size: 8, first: RED, skill: { playouts: 300, slip: 0.08, swap: true },
        verse: 'And all the Israelites passed over on dry ground.', ref: 'Joshua 3:17',
        tip: 'If Blue steps into your bridge, play the other cell of it.',
    },
    {
        name: 'The Passage of Michmash', size: 9, first: RED, skill: { playouts: 400, slip: 0.05, swap: true },
        verse: 'There is no restraint to the LORD to save by many or by few.', ref: '1 Samuel 14:6',
        tip: 'To block a chain, stand a few cells ahead of it, not next to it.',
    },
    {
        name: 'The Brook Besor', size: 9, first: BLUE, skill: { playouts: 600, slip: 0.04, open: quietOpenings(9) },
        verse: 'And David recovered all that the Amalekites had carried away.', ref: '1 Samuel 30:18',
        tip: 'Blue opens. The best block is also a step of your own.',
    },
    {
        name: 'The Brook Kidron', size: 10, first: RED, skill: { playouts: 900, slip: 0.02, swap: true },
        verse: 'The king also himself passed over the brook Kidron.', ref: '2 Samuel 15:23',
        tip: 'A chain is only as strong as its weakest gap. Mend that one first.',
    },
    {
        name: 'Jordan by Jericho', size: 10, first: BLUE, skill: { playouts: 1400, open: quietOpenings(10) },
        verse: 'So that they two went over on dry ground.', ref: '2 Kings 2:8',
        tip: 'Blue opens. Stones near the middle can turn to either side.',
    },
    {
        name: 'The River of Ahava', size: 11, first: RED, skill: { playouts: 2200, swap: true },
        verse: 'I proclaimed a fast there, at the river of Ahava … to seek of him a right way for us.', ref: 'Ezra 8:21',
        tip: 'The full board. Make one stone threaten two ways at once.',
    },
    {
        name: 'The Other Side', size: 11, first: RED, skill: { playouts: 3200, swap: true },
        verse: 'Let us pass over unto the other side.', ref: 'Mark 4:35',
        tip: 'The last crossing. Take your time.',
    },
];
