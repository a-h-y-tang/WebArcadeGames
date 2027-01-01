// Nine Men's Morris: the twelve places in the abbey. `skill` is explained at
// bestTurn() in rules.js. The verses are from the King James Version.

const PLACES = [
    {
        name: 'The Gatehouse', board: 'nine', skill: { nodes: 1, slip: 0.35 },
        verse: 'Enter into his gates with thanksgiving, and into his courts with praise.', ref: 'Psalm 100:4',
        tip: 'Place a stone on any point. Three along a line make a mill.',
    },
    {
        name: 'The Orchard', board: 'six', skill: { nodes: 1, slip: 0.25 },
        verse: 'A word fitly spoken is like apples of gold in pictures of silver.', ref: 'Proverbs 25:11',
        tip: 'Six stones each on a smaller board, and no flying here.',
    },
    {
        name: 'The Kitchen', board: 'nine', skill: { nodes: 60, slip: 0.2 },
        verse: 'Give us this day our daily bread.', ref: 'Matthew 6:11',
        tip: 'The points where four lines meet give a stone the most room.',
    },
    {
        name: 'The Well House', board: 'nine', skill: { nodes: 150, slip: 0.15 },
        verse: 'With joy shall ye draw water out of the wells of salvation.', ref: 'Isaiah 12:3',
        tip: 'Watch for two black stones on a line, and block the third point.',
    },
    {
        name: 'The Mill', board: 'twelve', skill: { nodes: 150, slip: 0.15 },
        verse: 'No man shall take the nether or the upper millstone to pledge.', ref: 'Deuteronomy 24:6',
        tip: 'Twelve stones each, and the corner lines make mills too.',
    },
    {
        name: 'The Refectory', board: 'nine', skill: { nodes: 300, slip: 0.1 },
        verse: 'O taste and see that the LORD is good.', ref: 'Psalm 34:8',
        tip: 'Slide a stone out of a mill and back again to take another stone.',
    },
    {
        name: 'The Guest House', board: 'six', skill: { nodes: 600, slip: 0.07 },
        verse: 'Be not forgetful to entertain strangers.', ref: 'Hebrews 13:2',
        tip: 'Six stones each. Keep room to move: a side shut in has lost.',
    },
    {
        name: 'The Scriptorium', board: 'nine', skill: { nodes: 800, slip: 0.05 },
        verse: 'Write the vision, and make it plain upon tables.', ref: 'Habakkuk 2:2',
        tip: 'Do not fill one corner. Spread your stones over all three squares.',
    },
    {
        name: 'The Bell Tower', board: 'nine', skill: { nodes: 1500, slip: 0.03 },
        verse: 'The name of the LORD is a strong tower.', ref: 'Proverbs 18:10',
        tip: 'One stone that opens one mill as it closes another is hard to stop.',
    },
    {
        name: 'The Garden', board: 'twelve', skill: { nodes: 4000, slip: 0.02 },
        verse: 'Thou shalt be like a watered garden.', ref: 'Isaiah 58:11',
        tip: 'Twelve stones each. The board fills up, so plan where you will move.',
    },
    {
        name: 'The Chapter House', board: 'nine', skill: { nodes: 4000, slip: 0 },
        verse: 'Iron sharpeneth iron; so a man sharpeneth the countenance of his friend.', ref: 'Proverbs 27:17',
        tip: 'With three stones left a side can fly, so finish the game quickly.',
    },
    {
        name: 'The Cloister', board: 'nine', skill: { nodes: 12000, slip: 0 },
        verse: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!', ref: 'Psalm 133:1',
        tip: 'The last board, and the hardest. Take your time.',
    },
];
