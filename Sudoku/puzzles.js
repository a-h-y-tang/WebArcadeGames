// Sudoku: the twelve puzzles, four of each grade, each harder than the last.
//
// The 81 squares are written along the rows, with 0 for an empty one. Every puzzle was
// made for this game and can be finished by the reasoning in solver.js, so it has one
// answer and never needs a guess. The verses are from the King James Version.

const PER_GRADE = 4;

// `worth` is what a puzzle of the grade pays, and `pace` the seconds after which
// there is nothing more to add for speed.
const GRADES = [
    { name: 'Easy', worth: 1000, pace: 20 * 60 },
    { name: 'Medium', worth: 2000, pace: 40 * 60 },
    { name: 'Hard', worth: 3000, pace: 60 * 60 },
];

const PUZZLES = [
    {
        squares: '095042017030500002000007560342670159009000300516023784078200000100009030250160970',
        verse: 'Seek, and ye shall find; knock, and it shall be opened unto you.',
        ref: 'Matthew 7:7',
    },
    {
        squares: '200006917006207300050000028920608070460302091070401086380000050002105800615800004',
        verse: 'Line upon line, line upon line; here a little, and there a little.',
        ref: 'Isaiah 28:10',
    },
    {
        squares: '600100000800029405540870061910040080065000170020010049250067014706490003000002007',
        verse: 'The very hairs of your head are all numbered.',
        ref: 'Matthew 10:30',
    },
    {
        squares: '042780350800200000000690402091064000006907800000130690705016000000009004064028130',
        verse: 'Through wisdom is an house builded; and by understanding it is established.',
        ref: 'Proverbs 24:3',
    },
    {
        squares: '130070004802040010094030070200004001005000700900300002020050140050020803400060027',
        verse: 'To every thing there is a season, and a time to every purpose under the heaven.',
        ref: 'Ecclesiastes 3:1',
    },
    {
        squares: '006050300090200050071003002000065790000908000049320000900500230010002040004090600',
        verse: 'He telleth the number of the stars; he calleth them all by their names.',
        ref: 'Psalm 147:4',
    },
    {
        squares: '000008003001700640000005190040097050703000209060350010037900000016003900900400000',
        verse: 'Get wisdom: and with all thy getting get understanding.',
        ref: 'Proverbs 4:7',
    },
    {
        squares: '010003060007000003030560900001002090059000410040600200004086070100000600090200080',
        verse: 'Let us not be weary in well doing: for in due season we shall reap, if we faint not.',
        ref: 'Galatians 6:9',
    },
    {
        squares: '060000000500007902020908067000700010030402080040009000690501020201800003000000090',
        verse: 'It is the glory of God to conceal a thing: but the honour of kings is to search out a matter.',
        ref: 'Proverbs 25:2',
    },
    {
        squares: '400060000006400700502000030003008040700506001020100500080000109005002800000090002',
        verse: 'So teach us to number our days, that we may apply our hearts unto wisdom.',
        ref: 'Psalm 90:12',
    },
    {
        squares: '600500000030860000002074000850000090390000051070000064000410700000036080000005009',
        verse: 'Let patience have her perfect work, that ye may be perfect and entire, wanting nothing.',
        ref: 'James 1:4',
    },
    {
        squares: '000307009850400032070000000001000000907060803000000400000000020590003068600905000',
        verse: 'Better is the end of a thing than the beginning thereof.',
        ref: 'Ecclesiastes 7:8',
    },
];
