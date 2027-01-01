// Tents of Abraham: the twelve camps. A shape has a card at each #. Its columns are
// half a card wide, and every card but those at the foot lies under one or two of
// the row below. `pack` is how many cards can be turned. `deals` are seeds for the
// shuffle, all known to have a way through; DESIGN.md says how they were chosen.

const THREE_TENTS = ['...#.....#.....#...', '..#.#...#.#...#.#..', '.#.#.#.#.#.#.#.#.#.', '#.#.#.#.#.#.#.#.#.#'];

const CAMPS = [
    {
        name: 'Ur of the Chaldees', ref: 'Genesis 11:31',
        verse: 'And they went forth with them from Ur of the Chaldees, to go into the land of Canaan.',
        shape: ['.#...#...#.', '#.#.#.#.#.#'], pack: 18, deals: [1, 2, 3, 4, 8, 10],
    },
    {
        name: 'Haran', ref: 'Genesis 12:4',
        verse: 'So Abram departed, as the LORD had spoken unto him.',
        shape: ['..#.....#..', '.#.#...#.#.', '#.#.#.#.#.#'], pack: 20, deals: [10065, 10074, 10085, 10128, 10141, 10150],
    },
    {
        name: 'Sichem', ref: 'Genesis 12:6',
        verse: 'And Abram passed through the land unto the place of Sichem, unto the plain of Moreh.',
        shape: ['..#.....#.....#..', '.#.#...#.#...#.#.', '#.#.#.#.#.#.#.#.#'], pack: 20, deals: [20007, 20056, 20059, 20075, 20082, 20145],
    },
    {
        name: 'Bethel', ref: 'Genesis 12:8',
        verse: 'And he removed from thence unto a mountain on the east of Bethel, and pitched his tent.',
        shape: ['..#...#...#...#..', '.#.#.#.#.#.#.#.#.', '#.#.#.#.#.#.#.#.#'], pack: 18, deals: [30020, 30022, 30031, 30051, 30052, 30060],
    },
    {
        name: 'The South', ref: 'Genesis 12:9',
        verse: 'And Abram journeyed, going on still toward the south.',
        shape: ['.......#.......', '......#.#......', '.#...#.#.#...#.', '#.#.#.#.#.#.#.#'], pack: 22, deals: [40019, 40026, 40046, 40096, 40113, 40120],
    },
    {
        name: 'Egypt', ref: 'Genesis 12:10',
        verse: 'And Abram went down into Egypt to sojourn there; for the famine was grievous in the land.',
        shape: ['....#....', '...#.#...', '..#.#.#..', '.#.#.#.#.', '#.#.#.#.#'], pack: 24, deals: [50023, 50069, 50240, 50331, 50388, 50454],
    },
    {
        name: 'The First Altar', ref: 'Genesis 13:4',
        verse: 'Unto the place of the altar, which he had made there at the first: and there Abram called on the name of the LORD.',
        shape: ['...#.......#...', '..#.#.....#.#..', '.#.#.#...#.#.#.', '#.#.#.#.#.#.#.#'], pack: 22, deals: [60001, 60011, 60020, 60026, 60027, 60050],
    },
    {
        name: 'The Plain of Mamre', ref: 'Genesis 13:18',
        verse: 'Then Abram removed his tent, and came and dwelt in the plain of Mamre, which is in Hebron, and built there an altar unto the LORD.',
        shape: THREE_TENTS, pack: 23, deals: [70013, 70025, 70089, 70111, 70117, 70118],
    },
    {
        name: 'The Tent Door', ref: 'Genesis 18:1',
        verse: 'And the LORD appeared unto him in the plains of Mamre: and he sat in the tent door in the heat of the day.',
        shape: ['........#........', '.......#.#.......', '..#...#.#.#...#..', '.#.#.#.#.#.#.#.#.', '#.#.#.#...#.#.#.#'], pack: 22, deals: [80030, 80037, 80093, 80094, 80099, 80100],
    },
    {
        name: 'Gerar', ref: 'Genesis 20:1',
        verse: 'And Abraham journeyed from thence toward the south country, and dwelled between Kadesh and Shur, and sojourned in Gerar.',
        shape: ['...#...........#...', '..#.#.........#.#..', '.#.#.#...#...#.#.#.', '#.#.#.#.#.#.#.#.#.#'], pack: 20, deals: [90022, 90053, 90055, 90081, 90098, 90143],
    },
    {
        name: 'Beersheba', ref: 'Genesis 21:33',
        verse: 'And Abraham planted a grove in Beersheba, and called there on the name of the LORD, the everlasting God.',
        shape: ['....#.......#....', '...#.#.....#.#...', '..#.#.#...#.#.#..', '.#.#.#.#.#.#.#.#.', '#.#.#.#.#.#.#.#.#'], pack: 20, deals: [100004, 100101, 100148, 100175, 100177, 100212],
    },
    {
        name: 'Moriah', ref: 'Genesis 22:14',
        verse: 'And Abraham called the name of that place Jehovahjireh.',
        shape: THREE_TENTS, pack: 16, deals: [110060, 110129, 110151, 110175, 110188, 110191],
    },
];
