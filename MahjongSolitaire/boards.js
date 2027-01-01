// Mahjong Solitaire: the twelve boards, from gentle to hard. Each digit of a plan is the
// number of tiles stacked at that place, and a dot is a gap. Every face is dealt four times,
// so the digits must add up to a multiple of four, and no more than 96.
// The verses are from the King James Version, some of them shortened.
const BOARDS = [
    {
        name: 'Altar of Stones', verse: 'Thou shalt build the altar of the LORD thy God of whole stones.', ref: 'Deuteronomy 27:6',
        plan: ['11111111', '12222221', '13333331', '12222221', '11111111'],
    },
    {
        name: 'Two Tables', verse: 'Hew thee two tables of stone like unto the first.', ref: 'Exodus 34:1',
        plan: ['.11..11.', '122..221', '133..331', '133..331', '122..221'],
    },
    {
        name: 'Tent near Bethel', verse: 'And he removed from thence unto a mountain on the east of Bethel, and pitched his tent.', ref: 'Genesis 12:8',
        plan: ['...22...', '..1331..', '.134431.', '12233221', '11111111'],
    },
    {
        name: 'Unto the Hills', verse: 'I will lift up mine eyes unto the hills, from whence cometh my help.', ref: 'Psalm 121:1',
        plan: ['...3....', '..343.2.', '.1343232', '12343432', '11222221'],
    },
    {
        name: 'Ark of Gopher Wood', verse: 'Make thee an ark of gopher wood.', ref: 'Genesis 6:14',
        plan: ['...22...', '..3333..', '22333322', '12333321', '.122221.'],
    },
    {
        name: 'Springing Water', verse: 'And Isaac’s servants digged in the valley, and found there a well of springing water.', ref: 'Genesis 26:19',
        plan: ['.222222.', '23322332', '23....32', '23....32', '23322332', '.222222.'],
    },
    {
        name: 'Jacob’s Ladder', verse: 'Behold a ladder set up on the earth, and the top of it reached to heaven.', ref: 'Genesis 28:12',
        plan: ['.1....1.', '.233332.', '.1....1.', '.244442.', '.1....1.', '.233332.', '.1....1.'],
    },
    {
        name: 'Star in the East', verse: 'When they saw the star, they rejoiced with exceeding great joy.', ref: 'Matthew 2:10',
        plan: ['...22...', '22344322', '.234432.', '.234432.', '22344322', '...22...'],
    },
    {
        name: 'Strong Tower', verse: 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.', ref: 'Proverbs 18:10',
        plan: ['.3.33.3.', '.333333.', '..3443..', '..3443..', '..3443..', '.222222.'],
    },
    {
        name: 'House Made Ready', verse: 'And the house, when it was in building, was built of stone made ready.', ref: '1 Kings 6:7',
        plan: ['...33...', '..3443..', '.344443.', '.2.33.2.', '.2.44.2.', '22222222'],
    },
    {
        name: 'Everlasting Doors', verse: 'Lift up your heads, O ye gates; and be ye lift up, ye everlasting doors.', ref: 'Psalm 24:7',
        plan: ['23333332', '32222223', '33....33', '32....23', '32....23', '22....22'],
    },
    {
        name: 'City Foursquare', verse: 'And the city lieth foursquare, and the length is as large as the breadth.', ref: 'Revelation 21:16',
        plan: ['43322334', '21111112', '21222212', '21222212', '21111112', '43322334'],
    },
];
