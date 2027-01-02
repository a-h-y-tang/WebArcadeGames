// Calcudoku: the twelve boards.
//
// In `rows`, squares with the same letter are one cage. `clues` gives each letter its
// number and its sign: + add, x multiply, - the difference of two, / one is so many
// times the other. A cage of one square has no sign.
// Every board has exactly one answer, which solver.js can reach by reasoning.

const BOARDS = [
    {
        name: 'Abraham’s Stars',
        verse: 'Look now toward heaven, and tell the stars, if thou be able to number them.',
        ref: 'Genesis 15:5',
        rows: ['abbc', 'addc', 'effg', 'ehfg'],
        clues: 'a2/ b4/ c1- d1- e1- f12x g4/ h1',
    },
    {
        name: 'Joseph’s Corn',
        verse: 'And Joseph gathered corn as the sand of the sea, very much, until he left numbering; for it was without number.',
        ref: 'Genesis 41:49',
        rows: ['abbc', 'adcc', 'edfg', 'hhfg'],
        clues: 'a2- b4/ c9+ d5+ e4 f6x g4/ h1-',
    },
    {
        name: 'An Omer for Every Man',
        verse: 'He that gathered much had nothing over, and he that gathered little had no lack.',
        ref: 'Exodus 16:18',
        rows: ['abbc', 'addc', 'eedd', 'ffgg'],
        clues: 'a1- b2x c1- d12+ e2/ f1- g4/',
    },
    {
        name: 'The Sum of Them',
        verse: 'How precious also are thy thoughts unto me, O God! how great is the sum of them!',
        ref: 'Psalm 139:17',
        rows: ['aabbc', 'deffc', 'deegg', 'dhhgi', 'jjhii'],
        clues: 'a1- b4- c2/ d12x e11+ f7+ g10x h3x i12+ j3-',
    },
    {
        name: 'All by Their Names',
        verse: 'He telleth the number of the stars; he calleth them all by their names.',
        ref: 'Psalm 147:4',
        rows: ['aabcc', 'adbbe', 'fdbee', 'ffgge', 'hhgii'],
        clues: 'a10+ b24x c5/ d2x e14+ f60x g20x h3- i6x',
    },
    {
        name: 'A Just Weight',
        verse: 'A false balance is abomination to the LORD: but a just weight is his delight.',
        ref: 'Proverbs 11:1',
        rows: ['abbcd', 'eeecd', 'ffedd', 'fghhi', 'fgghi'],
        clues: 'a2 b5+ c1- d15+ e12+ f15+ g24x h8+ i3/',
    },
    {
        name: 'The Hollow of His Hand',
        verse: 'Who hath measured the waters in the hollow of his hand, and meted out heaven with the span?',
        ref: 'Isaiah 40:12',
        rows: ['aaabb', 'cddee', 'cddfg', 'hiffg', 'hijjg'],
        clues: 'a12+ b1- c4/ d13+ e5x f9+ g9+ h10x i5+ j6+',
    },
    {
        name: 'The Hairs of Your Head',
        verse: 'But the very hairs of your head are all numbered.',
        ref: 'Matthew 10:30',
        rows: ['aaabcc', 'abbbdd', 'eefggh', 'iifjjh', 'klmmjn', 'kloonn'],
        clues: 'a18+ b12+ c5+ d6x e5- f4/ g5+ h2- i6+ j120x k1- l2- m3- n11+ o5+',
    },
    {
        name: 'An Hundredfold',
        verse: 'But other fell into good ground, and brought forth fruit, some an hundredfold, some sixtyfold, some thirtyfold.',
        ref: 'Matthew 13:8',
        rows: ['aabbbc', 'adefbc', 'ddefgg', 'hhhfgg', 'ijhkll', 'ijkkmm'],
        clues: 'a36x b14+ c2- d8+ e4- f72x g24x h180x i7+ j5/ k6x l1- m4-',
    },
    {
        name: 'Seventy Times Seven',
        verse: 'I say not unto thee, Until seven times: but, Until seventy times seven.',
        ref: 'Matthew 18:22',
        rows: ['abbccd', 'abbefd', 'ageefh', 'ggijkh', 'lgijkm', 'liijmm'],
        clues: 'a9+ b50x c3- d2- e7+ f2- g216x h6/ i288x j15x k3- l6+ m15x',
    },
    {
        name: 'Five Loaves and Two Fishes',
        verse: 'There is a lad here, which hath five barley loaves, and two small fishes: but what are they among so many?',
        ref: 'John 6:9',
        rows: ['aabbcc', 'ddefgc', 'hhefgc', 'heeiii', 'jkllmn', 'jkklmn'],
        clues: 'a2- b3/ c16+ d1- e14+ f10+ g2/ h30x i10+ j10x k6+ l90x m2- n3-',
    },
    {
        name: 'A Great Multitude',
        verse: 'I beheld, and, lo, a great multitude, which no man could number, of all nations, and kindreds, and people, and tongues.',
        ref: 'Revelation 7:9',
        rows: ['aabbbc', 'ddeebc', 'fgheij', 'fghkij', 'llkkim', 'nnnoom'],
        clues: 'a3- b12+ c1- d2- e36x f2- g6/ h2- i12+ j30x k60x l4/ m2/ n14+ o2-',
    },
];

/** Reads a board: its size, and its cages as { squares, op, target }. */
function readBoard({ rows, clues }) {
    const letters = rows.join('');
    const cages = clues.split(' ').map((clue) => {
        const [, letter, target, op] = /^(\w)(\d+)(\D?)$/.exec(clue);
        const squares = [...letters].flatMap((ch, i) => (ch === letter ? [i] : []));
        return { squares, op, target: Number(target) };
    });
    return { size: rows.length, cages };
}
