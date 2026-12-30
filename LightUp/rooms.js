// Light Up: the twelve rooms, in the order the Bible comes to them. The verses are
// from the King James Version, some of them shortened.
//
// Each board is written as its answer: o is a lamp and . the floor it lights, a
// digit is a numbered stone and # a plain one. To add a room, add its board; the
// tests say whether it has exactly one answer.

const ROOMS = [
    {
        name: 'Goshen',
        verse: 'All the children of Israel had light in their dwellings.',
        ref: 'Exodus 10:23',
        board: ['1o3o..1', '1.o3o2o', 'o......', '...o...', '0...10.', '0...o..', '0....0.'],
    },
    {
        name: 'The tabernacle',
        verse: 'Pure oil olive beaten for the light, to cause the lamp to burn always.',
        ref: 'Exodus 27:20',
        board: ['o2o3o.0', '.1.o...', '.o...2o', '...1.o3', '...o.2o', '.....1.', '...0.o.'],
    },
    {
        name: 'Shiloh',
        verse: 'Ere the lamp of God went out in the temple of the LORD, Samuel was laid down to sleep.',
        ref: '1 Samuel 3:3',
        board: ['o3o2o..', '3o..2o.', 'o3.o12o', '.o.....', '....2o.', '....o..', '.0.....'],
    },
    {
        name: 'Solomon’s temple',
        verse: 'The candlesticks of pure gold, five on the right side, and five on the left.',
        ref: '1 Kings 7:49',
        board: ['o3o.1o.', '.o.....', '1.11o..', 'o3o....', '.o.1..o', '1..o2..', 'o1..o.0'],
    },
    {
        name: 'Elisha’s chamber',
        verse: 'Let us set for him there a bed, and a table, and a stool, and a candlestick.',
        ref: '2 Kings 4:10',
        board: ['#......o', 'o2o1....', '.0#..o.0', '....o3o.', '..0....o', '1o...#0.', '...o1.0.', '.....o.#'],
    },
    {
        name: 'The house of the lost coin',
        verse: 'Doth not light a candle, and sweep the house, and seek diligently till she find it?',
        ref: 'Luke 15:8',
        board: ['#..o.#.o', '1o..0.o2', '.....o.0', 'o2o....#', '#...o.1o', '1o......', '1..1..o1', 'o.#o...#'],
    },
    {
        name: 'The wedding house',
        verse: 'Then all those virgins arose, and trimmed their lamps.',
        ref: 'Matthew 25:7',
        board: ['o.....1#', '.1....o.', '.o2.o..#', '#2o.....', '.....o2#', '#..o.2o.', '.o....1.', '#1.....o'],
    },
    {
        name: 'Peter’s prison',
        verse: 'The angel of the Lord came upon him, and a light shined in the prison.',
        ref: 'Acts 12:7',
        board: ['..o.1o.##', '.o3....o.', 'o3o.1.o4o', '....o.#o#', '..0...1..', '#o#...o..', 'o2.o2..1.', '....o.1o.', '##o.1...o'],
    },
    {
        name: 'The jail at Philippi',
        verse: 'Then he called for a light, and sprang in, and came trembling.',
        ref: 'Acts 16:29',
        board: ['o..1..1o.', '.0.o.....', '.....o.#o', '#2o#..o..', '.o31o12o.', '..o..#.1#', '.#.o.....', '......o3o', 'o.0..0.o.'],
    },
    {
        name: 'The upper chamber at Troas',
        verse: 'There were many lights in the upper chamber, where they were gathered together.',
        ref: 'Acts 20:8',
        board: ['o........', '3o2o.....', 'o...0...o', '##o..#o.2', '.o31o21.o', '0.o#.o.##', '...o1...o', 'o.....1o2', '....o....'],
    },
    {
        name: 'The seven churches',
        verse: 'The seven candlesticks which thou sawest are the seven churches.',
        ref: 'Revelation 1:20',
        board: ['.o..1o1.o.', '...o#..o.1', 'o....0.#.o', '.0.00.o.11', '.0......o.', '..o.....2o', '10..o11o2.', 'o.#.1...o.', '1..o.#o...', '.o.2o1....'],
    },
    {
        name: 'The holy city',
        verse: 'The glory of God did lighten it, and the Lamb is the light thereof.',
        ref: 'Revelation 21:23',
        board: ['o.0..o.1o.', '.0..o#o.#.', '..o21....o', '#..o#o2o.2', '.o1......o', 'o......1o.', '2.o2o#o..#', 'o....01...', '.#.o#..o1.', '.o1...o2.o'],
    },
];

/** A room as the rules need it: { size, stones, answer }. See solver.js for stones. */
function readRoom({ board }) {
    const cells = [...board.join('')];
    return {
        size: board.length,
        stones: cells.map((ch) => ('.o'.includes(ch) ? null : ch === '#' ? -1 : Number(ch))),
        answer: cells.flatMap((ch, i) => (ch === 'o' ? [i] : [])),
    };
}
