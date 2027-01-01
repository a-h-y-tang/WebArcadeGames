// Kakuro: the twelve boards.
//
// Each is written as its answer, with `#` for a black cell, and the sums are worked out
// from that, so a board cannot carry a sum that is wrong. The top row and the first
// column are always black. Every board has exactly one answer, which solver.js can
// reach by reasoning.

const BOARDS = [
    {
        name: 'Warm-up',
        verse: 'Two are better than one; because they have a good reward for their labour.',
        ref: 'Ecclesiastes 4:9',
        rows: ['#####', '#49##', '#132#', '#289#', '##57#'],
    },
    {
        name: 'Crossroads',
        verse: 'Stand ye in the ways, and see, and ask for the old paths, where is the good way, and walk therein.',
        ref: 'Jeremiah 6:16',
        rows: ['######', '##735#', '#73125', '#98#41', '##9173', '###89#'],
    },
    {
        name: 'Lattice',
        verse: 'He looketh forth at the windows, shewing himself through the lattice.',
        ref: 'Song of Solomon 2:9',
        rows: ['#######', '#93#35#', '#653241', '##68#65', '#91#82#', '#628314', '##76#32'],
    },
    {
        name: 'Line upon Line',
        verse: 'For precept must be upon precept, precept upon precept; line upon line, line upon line; here a little, and there a little.',
        ref: 'Isaiah 28:10',
        rows: ['######', '#927##', '#849##', '#61827', '###431', '###612'],
    },
    {
        name: 'Ten Pieces of Silver',
        verse: 'Doth not light a candle, and sweep the house, and seek diligently till she find it?',
        ref: 'Luke 15:8',
        rows: ['######', '###98#', '#95678', '#52361', '#86792', '##98##'],
    },
    {
        name: 'Seven Pillars',
        verse: 'Wisdom hath builded her house, she hath hewn out her seven pillars.',
        ref: 'Proverbs 9:1',
        rows: ['#######', '##947##', '##51624', '#342#13', '#17#879', '#68714#', '###953#'],
    },
    {
        name: 'Twelve Stones',
        verse: 'And Elijah took twelve stones, according to the number of the tribes of the sons of Jacob.',
        ref: '1 Kings 18:31',
        rows: ['#######', '#6379##', '#569134', '##18#21', '#12#41#', '#746853', '###2941'],
    },
    {
        name: 'The Palms of Elim',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        ref: 'Exodus 15:27',
        rows: ['#######', '#71#962', '#64#184', '#1243##', '###9438', '#241#24', '#612#19'],
    },
    {
        name: 'The Wall Joined Together',
        verse: 'And all the wall was joined together unto the half thereof: for the people had a mind to work.',
        ref: 'Nehemiah 4:6',
        rows: ['########', '#14#6298', '#69#1479', '##865###', '##78936#', '####892#', '#5312#15', '#8934#37'],
    },
    {
        name: 'The Full Net',
        verse: 'And for all there were so many, yet was not the net broken.',
        ref: 'John 21:11',
        rows: ['########', '#64##382', '#123#896', '###16#57', '#1459873', '#39#31##', '#685#392', '#251##84'],
    },
    {
        name: 'Every Soul Aboard',
        verse: 'And we were in all in the ship two hundred threescore and sixteen souls.',
        ref: 'Acts 27:37',
        rows: ['########', '###97#98', '###51#86', '#1342#65', '#3586972', '#24#4251', '#49#54##', '#57#31##'],
    },
    {
        name: 'Fitly Framed Together',
        verse: 'In whom all the building fitly framed together groweth unto an holy temple in the Lord.',
        ref: 'Ephesians 2:21',
        rows: ['########', '##46215#', '#512436#', '#83##573', '#791#241', '#986##95', '##796382', '##62413#'],
    },
];

/**
 * Reads a board. Cells are numbered along the rows from 0, black ones too.
 * `squares` lists the white ones. A run is { at, down, squares, sum }, `at` being the
 * black cell its sum is printed on. `across[i]` and `down[i]` are the runs that square
 * i is in, and `peers[i]` the other squares of both. `answer` has 0 for a black cell.
 */
function readBoard({ rows }) {
    const size = rows.length;
    const answer = [...rows.join('')].map((ch) => Number(ch) || 0);
    const squares = answer.flatMap((v, i) => (v ? [i] : []));
    const across = [];
    const down = [];
    const runs = [];
    for (let at = 0; at < answer.length; at++) {
        if (answer[at]) continue;
        for (const isDown of [false, true]) {
            const step = isDown ? size : 1;
            const run = { at, down: isDown, squares: [], sum: 0 };
            for (let i = at + step; answer[i]; i += step) { // the black first column ends a row
                run.squares.push(i);
                run.sum += answer[i];
                (isDown ? down : across)[i] = run;
            }
            if (run.squares.length) runs.push(run);
        }
    }
    const peers = answer.map((v, i) => (v ? [...across[i].squares, ...down[i].squares].filter((j) => j !== i) : []));
    return { size, answer, map: { squares, runs, across, down, peers } };
}
