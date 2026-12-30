// Led to Water: the twelve stalls. The verses are from the King James Version.

/**
 * A plan is the stall from above, five rows of four cells. O is the ox, `.` clear
 * floor and `#` a post that never moves. Every other letter is one piece, and its
 * shape says which: one cell is a lamb, two side by side a manger, and two one
 * below the other a hay rack. The gate is below the two middle cells of the last row.
 * `aim` is the fewest moves that lead the ox out; the tests check it with solve().
 */
const STALLS = [
    {
        name: 'Job’s Oxen',
        verse: 'His substance also was seven thousand sheep, and three thousand camels, and five hundred yoke of oxen.',
        ref: 'Job 1:3',
        aim: 4,
        plan: ['.OO.', 'aOOb', 'a..b', '.cc.', '....'],
    },
    {
        name: 'Abram’s Herds',
        verse: 'And the land was not able to bear them, that they might dwell together.',
        ref: 'Genesis 13:6',
        aim: 7,
        plan: ['aOOb', 'aOOb', 'c..d', 'c..d', 'eghf'],
    },
    {
        name: 'Rebekah’s Well',
        verse: 'I will draw water for thy camels also, until they have done drinking.',
        ref: 'Genesis 24:19',
        aim: 10,
        plan: ['aOOb', 'cOOd', 'e..f', 'gijh', '.kl.'],
    },
    {
        name: 'Rehoboth',
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.',
        ref: 'Genesis 26:22',
        aim: 12,
        plan: ['#OO#', '.OO.', 'acdb', 'aefb', '.ef.'],
    },
    {
        name: 'The Well at Haran',
        verse: 'Water ye the sheep, and go and feed them.',
        ref: 'Genesis 29:7',
        aim: 15,
        plan: ['.OO.', '.OO.', 'acdb', 'eggf', 'hjki'],
    },
    {
        name: 'Succoth',
        verse: 'And Jacob journeyed to Succoth, and built him an house, and made booths for his cattle.',
        ref: 'Genesis 33:17',
        aim: 20,
        plan: ['aOOb', 'cOOd', 'c..d', 'eggf', '#..#'],
    },
    {
        name: 'The Well in Midian',
        verse: 'Moses stood up and helped them, and watered their flock.',
        ref: 'Exodus 2:17',
        aim: 26,
        plan: ['aOOb', 'aOOb', 'ceed', '.ff.', '.gg.'],
    },
    {
        name: 'Elim',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        ref: 'Exodus 15:27',
        aim: 33,
        plan: ['aOOb', '.OO.', 'ceed', 'fhig', 'fhig'],
    },
    {
        name: 'The Land of Jazer',
        verse: 'We will build sheepfolds here for our cattle, and cities for our little ones.',
        ref: 'Numbers 32:16',
        aim: 42,
        plan: ['aOOb', 'cOOd', 'e..f', 'giih', 'gjjh'],
    },
    {
        name: 'Bethlehem',
        verse: 'But David went and returned from Saul to feed his father’s sheep at Bethlehem.',
        ref: '1 Samuel 17:15',
        aim: 51,
        plan: ['aOOb', 'cOOd', 'ceed', '.ff.', 'gijh'],
    },
    {
        name: 'Elisha’s Field',
        verse: 'Elisha the son of Shaphat, who was plowing with twelve yoke of oxen before him.',
        ref: '1 Kings 19:19',
        aim: 62,
        plan: ['aOOb', 'cOOd', 'eggf', 'ehhf', '.ii.'],
    },
    {
        name: 'Hezekiah’s Stalls',
        verse: 'And stalls for all manner of beasts, and cotes for flocks.',
        ref: '2 Chronicles 32:28',
        aim: 81,
        plan: ['aOOb', 'aOOb', 'ceed', 'cfgd', 'h..i'], // the classic board of this puzzle
    },
];
