// Futoshiki: the twelve boards.
//
// A row of squares alternates with the row of signs below it. In a row of squares a
// digit is given, `.` is empty, and `<` or `>` stands between two squares. In a row
// of signs `^` means that the square above is the smaller, and `v` the one below.
// Every board has exactly one answer, which solver.js can reach by reasoning.

const BOARDS = [
    {
        name: 'The Two Lights',
        verse: 'God made two great lights; the greater light to rule the day, and the lesser light to rule the night.',
        ref: 'Genesis 1:16',
        rows: [
            '1 2 .<. 5',
            '      v v',
            '5>. . 1 .',
            '      ^ ^',
            '.>. .>. .',
            '^        ',
            '.<5>. . .',
            '    v   ^',
            '.<.>. . 3',
        ],
    },
    {
        name: 'The Two Brothers',
        verse: 'The one people shall be stronger than the other people; and the elder shall serve the younger.',
        ref: 'Genesis 25:23',
        rows: [
            '. 5 2<. .',
            '^   ^ ^ v',
            '.<. 3<.>.',
            '         ',
            '. .<.>.<.',
            'v v      ',
            '. .<. . .',
            '  ^   v  ',
            '. . .<. .',
        ],
    },
    {
        name: 'Gideon’s House',
        verse: 'Behold, my family is poor in Manasseh, and I am the least in my father’s house.',
        ref: 'Judges 6:15',
        rows: [
            '. . .<.>2',
            'v     v ^',
            '. .>. .<.',
            '^   ^   v',
            '.>. .>.<.',
            'v ^   ^ v',
            '4<.>.<.>.',
            '    ^ v  ',
            '.<. .>. 3',
        ],
    },
    {
        name: 'A Little with Righteousness',
        verse: 'Better is a little with righteousness than great revenues without right.',
        ref: 'Proverbs 16:8',
        rows: [
            '.<. .<.<.',
            '  v ^ v v',
            '.>.>.>.>.',
            'v   ^ v ^',
            '. .<.>. .',
            '  ^ ^   v',
            '.<. .>.>.',
            '  v v   ^',
            '. .<. . .',
        ],
    },
    {
        name: 'Little Bethlehem',
        verse: 'Though thou be little among the thousands of Judah, yet out of thee shall he come forth unto me that is to be ruler in Israel.',
        ref: 'Micah 5:2',
        rows: [
            '2 .>. .>.>.',
            'v          ',
            '. .<. . . .',
            '        v  ',
            '. . .<. 3 .',
            '  ^     ^  ',
            '. 5 .>. . .',
            '  v        ',
            '. . . .>. .',
            '          ^',
            '.>.>. .<. 5',
        ],
    },
    {
        name: 'The Day of Small Things',
        verse: 'For who hath despised the day of small things?',
        ref: 'Zechariah 4:10',
        rows: [
            '. . . . .<3',
            '^     v    ',
            '.<.>. .<. .',
            '           ',
            '.>3 . . . .',
            '    ^ ^    ',
            '. . . . 4<.',
            '           ',
            '. .<. .>.<.',
            '    ^     ^',
            '2<. . . . .',
        ],
    },
    {
        name: 'The Mustard Seed',
        verse: 'Which indeed is the least of all seeds: but when it is grown, it is the greatest among herbs.',
        ref: 'Matthew 13:32',
        rows: [
            '.>. . 2 . .',
            '    v   v  ',
            '.<. . . .>.',
            '  ^ v   v  ',
            '.<. 2 . . .',
            '           ',
            '. . . 1 .>.',
            '  ^   ^ v  ',
            '.<. . . .>.',
            '  v   ^    ',
            '. . 4 . .<.',
        ],
    },
    {
        name: 'The Widow’s Mites',
        verse: 'This poor widow hath cast more in, than all they which have cast into the treasury.',
        ref: 'Mark 12:43',
        rows: [
            '.>. . .<4 .',
            '  ^ v   v  ',
            '. . . . . .',
            '^     v   ^',
            '. . 3 . . .',
            '  v     ^  ',
            '. . . 4 . .',
            '^   ^     ^',
            '. . . . . .',
            '  ^   v v  ',
            '. 3<. . .<.',
        ],
    },
    {
        name: 'The Least Is Great',
        verse: 'He that is least among you all, the same shall be great.',
        ref: 'Luke 9:48',
        rows: [
            '. . . . . . .',
            '  v   ^      ',
            '. . .>.>. . .',
            '^ ^         ^',
            '4 5 . .<. 6 7',
            '             ',
            '. .>.>.>.>. .',
            '             ',
            '3 6 .<. . 5 2',
            'v         ^ v',
            '. . .>.>. . .',
            '      ^   v  ',
            '. . . . . . .',
        ],
    },
    {
        name: 'Faithful in the Least',
        verse: 'He that is faithful in that which is least is faithful also in much.',
        ref: 'Luke 16:10',
        rows: [
            '. 2 . . . 3 .',
            '      ^ v    ',
            '. .>. . . . .',
            '^ ^       v ^',
            '. . . .>. . 7',
            '          ^  ',
            '.<. . 3 . .>.',
            '  ^          ',
            '3 . .>. . . .',
            'v v       v ^',
            '. . . . .<. .',
            '    v ^      ',
            '. 7 . . . 5 .',
        ],
    },
    {
        name: 'The Friend of the Bridegroom',
        verse: 'He must increase, but I must decrease.',
        ref: 'John 3:30',
        rows: [
            '. .<. 4 . .<.',
            '  v     ^   ^',
            '7 . 5 . .>. .',
            '  ^         v',
            '.<. . .>. .<.',
            '             ',
            '.>.<. . .>.<.',
            '             ',
            '.<. .>. . .>.',
            '^         ^  ',
            '. .<. . 1 . 2',
            'v   v     ^  ',
            '.>. . 5 .<. .',
        ],
    },
    {
        name: 'The Greatest of These',
        verse: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.',
        ref: '1 Corinthians 13:13',
        rows: [
            '. .>. . . .>.',
            '  v   ^ ^    ',
            '. . . . . . .',
            '^ v   v   ^  ',
            '. 4 . . 6 . .',
            '    ^        ',
            '.<. 4 3 5 .>.',
            '        v    ',
            '. . 5 . . 3 .',
            '  v   ^   ^ ^',
            '. . . . . . .',
            '    ^ v   ^  ',
            '.<. . . .>. .',
        ],
    },
];

/** Reads a board: its size, the numbers it gives (0 for none), and its signs as [smaller, greater]. */
function readBoard({ rows }) {
    const size = (rows.length + 1) / 2;
    const givens = [];
    const less = [];
    rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
            const square = Math.floor(y / 2) * size + Math.floor(x / 2);
            if (y % 2 === 0 && x % 2 === 0) givens.push(Number(ch) || 0);
            else if (ch === '<') less.push([square, square + 1]);
            else if (ch === '>') less.push([square + 1, square]);
            else if (ch === '^') less.push([square, square + size]);
            else if (ch === 'v') less.push([square + size, square]);
        });
    });
    return { size, givens, less };
}
