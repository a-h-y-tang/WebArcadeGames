// Golf Solitaire: the twelve holes, easiest first. DESIGN.md says how they were ranked.
// Each number is a deal in rules.js. The verse is shown when the hole is over.

const HOLES = [
    { name: 'Green Pastures', number: 642, verse: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.', ref: 'Psalm 23:2' },
    { name: 'Straight Paths', number: 384, verse: 'In all thy ways acknowledge him, and he shall direct thy paths.', ref: 'Proverbs 3:6' },
    { name: 'Lilies of the Field', number: 1098, verse: 'Consider the lilies of the field, how they grow; they toil not, neither do they spin.', ref: 'Matthew 6:28' },
    { name: 'Rivers of Water', number: 984, verse: 'And he shall be like a tree planted by the rivers of water, that bringeth forth his fruit in his season.', ref: 'Psalm 1:3' },
    { name: 'The Plain of Jordan', number: 1028, verse: 'And Lot lifted up his eyes, and beheld all the plain of Jordan, that it was well watered every where.', ref: 'Genesis 13:10' },
    { name: 'Unto the Hills', number: 577, verse: 'I will lift up mine eyes unto the hills, from whence cometh my help.', ref: 'Psalm 121:1' },
    { name: 'Every Valley', number: 828, verse: 'Every valley shall be exalted, and every mountain and hill shall be made low.', ref: 'Isaiah 40:4' },
    { name: 'Desert Streams', number: 526, verse: 'For in the wilderness shall waters break out, and streams in the desert.', ref: 'Isaiah 35:6' },
    { name: 'Cedars of Lebanon', number: 2155, verse: 'The righteous shall flourish like the palm tree: he shall grow like a cedar in Lebanon.', ref: 'Psalm 92:12' },
    { name: 'Sand of the Sea', number: 468, verse: 'How precious also are thy thoughts unto me, O God! If I should count them, they are more in number than the sand.', ref: 'Psalm 139:17–18' },
    { name: 'The Narrow Way', number: 763, verse: 'Narrow is the way, which leadeth unto life, and few there be that find it.', ref: 'Matthew 7:14' },
    { name: 'The Finished Course', number: 550, verse: 'I have fought a good fight, I have finished my course, I have kept the faith.', ref: '2 Timothy 4:7' },
];
const RANDOM = { name: 'Random deal', verse: 'This is the day which the LORD hath made; we will rejoice and be glad in it.', ref: 'Psalm 118:24' };
const RANDOM_DEALS = 1000000;

/** A hole by its number from 1. 0 is a random deal. */
const holeInfo = (hole) => (hole ? HOLES[hole - 1] : RANDOM);

/** The number of a random deal that can be cleared. About half of them can. */
function randomNumber() {
    for (;;) {
        const number = 1 + Math.floor(Math.random() * RANDOM_DEALS);
        if (findWay(dealCards(number))) return number;
    }
}
