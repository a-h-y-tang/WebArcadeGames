// Gomoku: twelve places in the life of David, who chose five smooth stones out
// of the brook. `size` is the board, `first` the side that opens, and `skill` is
// explained at bestPoint() in rules.js. The verses are from the King James Version.

const PLACES = [
    {
        name: 'Bethlehem', size: 15, first: BLACK, skill: { nodes: 1, slip: 0.45 },
        verse: 'The LORD is my shepherd; I shall not want.', ref: 'Psalm 23:1',
        tip: 'Place a stone on any point. Five in a row wins.',
    },
    {
        name: 'The Brook of Elah', size: 15, first: BLACK, skill: { nodes: 1, slip: 0.35 },
        verse: 'And he took his staff in his hand, and chose him five smooth stones out of the brook.', ref: '1 Samuel 17:40',
        tip: 'Three in a row with both ends open must be answered.',
    },
    {
        name: 'Gibeah', size: 11, first: BLACK, skill: { nodes: 1, slip: 0.25 },
        verse: 'The soul of Jonathan was knit with the soul of David.', ref: '1 Samuel 18:1',
        tip: 'A smaller board. The edges are close, so stay near the middle.',
    },
    {
        name: 'The Cave of Adullam', size: 15, first: BLACK, skill: { nodes: 1, slip: 0.18 },
        verse: 'In the shadow of thy wings will I make my refuge, until these calamities be overpast.', ref: 'Psalm 57:1',
        tip: 'Block a row of three early. A row of four may be too late.',
    },
    {
        name: 'Keilah', size: 13, first: BLACK, skill: { nodes: 1, slip: 0.12 },
        verse: 'So David saved the inhabitants of Keilah.', ref: '1 Samuel 23:5',
        tip: 'The best block also adds to a row of your own.',
    },
    {
        name: 'En-gedi', size: 15, first: WHITE, skill: { nodes: 1, slip: 0.12 },
        verse: 'Behold, David is in the wilderness of En-gedi.', ref: '1 Samuel 24:1',
        tip: 'White opens here. Stay close and break up its rows.',
    },
    {
        name: 'Carmel', size: 11, first: BLACK, skill: { nodes: 30, slip: 0.06 },
        verse: 'Blessed be thy advice, and blessed be thou.', ref: '1 Samuel 25:33',
        tip: 'Make two threats with one stone: only one can be blocked.',
    },
    {
        name: 'Ziklag', size: 15, first: BLACK, skill: { nodes: 60, slip: 0.04 },
        verse: 'But David encouraged himself in the LORD his God.', ref: '1 Samuel 30:6',
        tip: 'Stones on slanting lines are easy to miss. Look for them.',
    },
    {
        name: 'Hebron', size: 13, first: WHITE, skill: { nodes: 60, slip: 0.04 },
        verse: 'There they anointed David king over the house of Judah.', ref: '2 Samuel 2:4',
        tip: 'White opens. Four in a row with one gap is still a four.',
    },
    {
        name: 'Zion', size: 15, first: BLACK, skill: { nodes: 300, slip: 0.03 },
        verse: 'Nevertheless David took the strong hold of Zion: the same is the city of David.', ref: '2 Samuel 5:7',
        tip: 'Keep your fours until they help you win. Each can be used once.',
    },
    {
        name: 'The House of Obed-edom', size: 15, first: BLACK, skill: { nodes: 1000, slip: 0 },
        verse: 'And the LORD blessed Obededom, and all his household.', ref: '2 Samuel 6:11',
        tip: 'You open, so make White answer you and not the other way about.',
    },
    {
        name: 'The Threshingfloor of Araunah', size: 15, first: WHITE, skill: { nodes: 1000, slip: 0 },
        verse: 'And David built there an altar unto the LORD.', ref: '2 Samuel 24:25',
        tip: 'The last place, and White opens. Take your time.',
    },
];
