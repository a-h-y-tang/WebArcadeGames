// Doubting Castle: sizes, the kinds of doubt and the twelve chambers.

const CELL = 32;
const COLS = 20;
const ROWS = 15;
const WIDTH = COLS * CELL;
const HEIGHT = ROWS * CELL;

/**
 * speed: how it walks compared with the chamber's own pace (0 keeps its place).
 * wait: the least and most seconds between its darts, or null if it throws none.
 * hits: how many promises answer it.
 */
const DOUBTS = {
    fear: { points: 50, hits: 1, speed: 1, wait: [1.4, 3.4] },
    worry: { points: 70, hits: 1, speed: 1.3, wait: null },
    murmur: { points: 80, hits: 1, speed: 0, wait: [0.9, 2] },
    old: { points: 100, hits: 2, speed: 0.7, wait: [1.4, 3.4] },
};

/**
 * From the dungeon to the outer gate. `giant` is the seconds before Giant Despair
 * comes; in a `dark` chamber only the floor around Christian is lit.
 */
const CHAMBERS = [
    { name: 'The Dungeon Door', doubts: { fear: 3 }, giant: 20,
        verse: 'What time I am afraid, I will trust in thee.', ref: 'Psalm 56:3' },
    { name: 'The Lower Cells', doubts: { fear: 4 }, giant: 20,
        verse: 'I will never leave thee, nor forsake thee.', ref: 'Hebrews 13:5' },
    { name: 'The Long Passage', doubts: { fear: 3, worry: 2 }, giant: 20,
        verse: 'Fear thou not; for I am with thee.', ref: 'Isaiah 41:10' },
    { name: 'The Winding Stair', doubts: { fear: 4, worry: 2 }, giant: 20,
        verse: 'The LORD is my light and my salvation; whom shall I fear?', ref: 'Psalm 27:1' },
    { name: 'The Guardroom', doubts: { fear: 4, murmur: 3 }, giant: 20,
        verse: 'The Lord is my helper, and I will not fear.', ref: 'Hebrews 13:6' },
    { name: 'The Empty Storehouse', doubts: { fear: 4, worry: 2, murmur: 2 }, giant: 20,
        verse: 'My God shall supply all your need.', ref: 'Philippians 4:19' },
    { name: 'The Cold Kitchen', doubts: { fear: 6, old: 2 }, giant: 20,
        verse: 'Casting all your care upon him; for he careth for you.', ref: '1 Peter 5:7' },
    { name: 'The Great Hall', doubts: { fear: 3, worry: 2, murmur: 1, old: 2 }, giant: 18,
        verse: 'If God be for us, who can be against us?', ref: 'Romans 8:31' },
    { name: 'The Unlit Gallery', doubts: { fear: 5, worry: 3 }, giant: 18, dark: true,
        verse: 'When I sit in darkness, the LORD shall be a light unto me.', ref: 'Micah 7:8' },
    { name: 'The Battlements', doubts: { fear: 2, worry: 2, murmur: 4 }, giant: 18,
        verse: 'The name of the LORD is a strong tower.', ref: 'Proverbs 18:10' },
    { name: 'The Castle Yard', doubts: { fear: 2, worry: 3, old: 3 }, giant: 16,
        verse: 'Lo, I am with you alway, even unto the end of the world.', ref: 'Matthew 28:20' },
    { name: 'The Iron Gate', doubts: { fear: 1, worry: 2, murmur: 2, old: 3 }, giant: 14,
        verse: 'Behold, I have set before thee an open door.', ref: 'Revelation 3:8' },
];
